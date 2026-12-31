/** Process-local candidate index. The host store owns every original.
 * Each entry is a store pointer, two floats and two or four coordinates per byte.
 * There are no questions, source strings, identity strings or ML weights here.
 * Embeddings are sensitive nevertheless. Never expose these arrays as receipts.
 */
export type LocalVector = Float32Array | readonly number[];
export type Similarity = "cosine" | "adaptive" | "streaming";

export function normalized(input:LocalVector, width:number) {
  if(!(input instanceof Float32Array || Array.isArray(input)) || input.length!==width)
    throw new Error("INVALID_LOCAL_VECTOR");
  const v=new Float32Array(width);
  let squared=0;
  for(let i=0;i<width;i++) {
    const x=input[i];
    if(!Number.isFinite(x))throw new Error("INVALID_LOCAL_VECTOR");
    v[i]=x;
    squared+=v[i]*v[i];
  }
  if(!(squared>0&&Number.isFinite(squared)))throw new Error("INVALID_LOCAL_VECTOR");
  const gain=1/Math.sqrt(squared);
  for(let i=0;i<width;i++)v[i]*=gain;
  return v;
}

// Cosine and adaptive use the first snapshot as a fixed reference. Streaming
// starts at zero and updates its reference after every packed vector.
function fit(vs:Float32Array[],width:number,mode:Similarity) {
  const center=new Float32Array(width);
  // For tiny sets there is no useful common direction.
  if(mode==="streaming"||vs.length<64)return {center,penalty:1};
  for(let j=0;j<width;j++){
    let sum=0;
    for(const v of vs)sum+=v[j];
    center[j]=sum/vs.length;
  }
  if(mode==="cosine")return {center,penalty:1};
  // Experimental. Estimate repetition from the mean squared direction
  // overlap of up to 128 residuals. No query or relevance labels are used.
  const sample:Float32Array[]=[];
  let sum=0;
  const n=Math.min(vs.length,128);
  for(let i=0;i<n;i++){
    const v=vs[Math.floor(i*(vs.length-1)/(n-1))];
    const u=new Float32Array(width);
    let sq=0;
    for(let j=0;j<width;j++){u[j]=v[j]-center[j];sq+=u[j]*u[j];}
    if(sq<1e-12)continue;
    for(let j=0;j<width;j++)u[j]/=Math.sqrt(sq);
    for(const prev of sample){
      let dot=0;
      for(let j=0;j<width;j++)dot+=prev[j]*u[j];
      sum+=dot*dot;
    }
    sample.push(u);
  }
  const overlap=2*sum/(n*n);
  for(const u of sample)u.fill(0);
  // Reuse the E5 constants unchanged for the optional 512-wide experiment.
  const fraction=Math.min(1,Math.max(0,(overlap-.008)/.016));
  return {center,penalty:.7-.5*fraction};
}

// The table contains only coordinate products of quantizer levels. No
// history, source identifiers or question-dependent data. Built on demand.
const dotsByBits=new Map<2|4,Int8Array>();
function byteDots(bits:2|4){
  let table=dotsByBits.get(bits);
  if(table)return table;
  table=new Int8Array(65536);
  for(let a=0;a<256;a++)for(let b=0;b<256;b++){
    let dot=0;
    const mask=(1<<bits)-1;
    for(let shift=0;shift<8;shift+=bits){
      const x=(a>>shift)&mask,y=(b>>shift)&mask;
      // Four-bit codes are 0..14. 15 is reserved and rejected on restore.
      dot+=bits===2?(2*x-3)*(2*y-3):(x-7)*(y-7);
    }
    table[(a<<8)|b]=dot;
  }
  dotsByBits.set(bits,table);
  return table;
}
const chunkSize=64;
function block(step:number) {
  const codes=new Uint8Array(chunkSize*step);
  const gains=new Float32Array(chunkSize),bias=new Float32Array(chunkSize);
  const refs=new Float64Array(chunkSize);
  return {codes,gains,bias,refs};
}

export class PackedPassages {
  private blocks:ReturnType<typeof block>[]=[];
  private model?:ReturnType<typeof fit>;
  length=0;
  private readonly step:number;
  constructor(private width:number,private mode:Similarity,private bits:2|4=4){
    this.step=width*bits/8;
  }
  get bytes(){
    return (this.model?.center.byteLength??0)+this.blocks.length*chunkSize*(this.step+16);
  }
  clear(){
    for(const b of this.blocks){
      b.codes.fill(0);b.gains.fill(0);b.bias.fill(0);b.refs.fill(0);
    }
    this.model?.center.fill(0);
    this.blocks=[];this.length=0;this.model=undefined;
  }
  /** Start an exclusive multi-batch append. The caller must end the
   * transaction before looking up or saving anything. No old block is copied.
   * A failed later encoder call must also restore the mean and penalty. */
  startAppend(){
    if(this.mode!=="streaming")throw new Error("INVALID_LOCAL_INDEX");
    const count=this.length,model=this.model,penalty=model?.penalty;
    const mean=model?.center.slice();
    return (commit:boolean)=>{
      try{
        if(commit)return;
        // Wipe the suffix even if it starts in a partially occupied block.
        for(let j=Math.floor(count/chunkSize);j<this.blocks.length;j++){
          const start=Math.max(0,count-j*chunkSize),b=this.blocks[j];
          b.codes.fill(0,start*this.step);b.refs.fill(0,start);
          b.gains.fill(0,start);b.bias.fill(0,start);
        }
        this.blocks.length=Math.ceil(count/chunkSize);
        this.length=count;
        if(model&&mean){
          model.center.set(mean);model.penalty=penalty!;
        }else{
          this.model?.center.fill(0);this.model=undefined;
        }
      }finally{mean?.fill(0);}
    };
  }
  /** Read one residual, using exactly the rounded gain stored on disk.
   * Reuse a disposable buffer. The caller clears it even if a check throws. */
  private residual(pos:number,tmp:Float32Array) {
    const i=pos%chunkSize,b=this.blocks[Math.floor(pos/chunkSize)];
    const gain=b.gains[i];
    let p=i*this.step;
    if(this.bits===2){
      for(let j=0;j<this.width;j+=4){
        const x=b.codes[p++];
        tmp[j]=((x&3)*2-3)*gain;tmp[j+1]=((x>>2&3)*2-3)*gain;
        tmp[j+2]=((x>>4&3)*2-3)*gain;tmp[j+3]=((x>>6)*2-3)*gain;
      }
    }else{
      for(let j=0;j<this.width;j+=2){
        const x=b.codes[p++];
        tmp[j]=((x&15)-7)*gain;tmp[j+1]=((x>>4)-7)*gain;
      }
    }
  }
  /** Encode against the running mean of RECONSTRUCTED unit vectors. Each
   * previous error is already reflected in the basis for the next residual.
   * The old bias slot holds the inverse length, so no per-turn bytes are added. */
  private advance(pos:number,tmp:Float32Array) {
    this.residual(pos,tmp);
    const mean=this.model!.center;
    let sq=0;
    for(let j=0;j<mean.length;j++){
      const value=mean[j]+tmp[j];
      sq+=value*value;
    }
    const multiplier=Math.fround(1/Math.sqrt(sq));
    if(!(multiplier>=.3&&multiplier<=256))throw new Error("INVALID_LOCAL_VECTOR");
    for(let j=0;j<mean.length;j++){
      const prior=mean[j];
      mean[j]+=((prior+tmp[j])*multiplier-prior)/(pos+1);
    }
    return multiplier;
  }
  /** Reassess repetition on a prefix schedule, independent of prepare()
   * boundaries. Only the compact codes are inspected, never the originals. */
  private refreshPenalty() {
    const sample:Float32Array[]=[];
    const n=Math.min(128,this.length);
    let sum=0;
    try{
      for(let i=0;i<n;i++){
        const u=new Float32Array(this.width);
        this.residual(Math.floor(i*(this.length-1)/(n-1)),u);
        let sq=0;
        for(const x of u)sq+=x*x;
        if(sq<1e-12){u.fill(0);continue;}
        const gain=1/Math.sqrt(sq);
        for(let j=0;j<u.length;j++)u[j]*=gain;
        for(const v of sample){
          let dot=0;
          for(let j=0;j<u.length;j++)dot+=u[j]*v[j];
          sum+=dot*dot;
        }
        sample.push(u);
      }
      // For the four-level Gaussian quantizer, correlation is ~.93867.
      // Two independent vectors and a squared dot give rho^4. This is a
      // heuristic around the isotropic floor, not a calibrated probability.
      const measured=2*sum/(n*n),floor=1/this.width;
      const overlap=this.bits===2?floor+(measured-floor)/.77635479:measured;
      const fraction=Math.min(1,Math.max(0,(overlap-.008)/.016));
      this.model!.penalty=.7-.5*fraction;
    }finally{for(const u of sample)u.fill(0);}
  }
  append(refs:number[],vs:Float32Array[]){
    if(!vs.length)return;
    const width=this.width;
    const {center,penalty}=this.model??=fit(vs,width,this.mode);
    for(let i=0;i<vs.length;i++){
      const pos=this.length%chunkSize;
      if(!pos)this.blocks.push(block(this.step));
      const b=this.blocks[this.blocks.length-1],v=vs[i];
      let sq=0,peak=0;
      for(let j=0;j<width;j++){
        v[j]-=center[j];sq+=v[j]*v[j];peak=Math.max(peak,Math.abs(v[j]));
      }
      let norm=0,offset=pos*this.step;
      if(this.bits===2){
        // Four signed levels (-3,-1,1,3) for dense, centered residuals.
        // Preserve the original vector length in the per-row gain.
        const cutoff=.9816*Math.sqrt(sq/width);
        for(let j=0;j<width;j+=4){
          let byte=0;
          for(let k=0;k<4;k++){
            const x=v[j+k],outer=Math.abs(x)>cutoff;
            const level=x<0?(outer?0:1):(outer?3:2);
            norm+=outer?9:1;
            byte|=level<<(2*k);
          }
          b.codes[offset++]=byte;
        }
      }else{
        const inv=peak?7/peak:0;
        for(let j=0;j<width;j+=2){
          const a=Math.round(v[j]*inv),c=Math.round(v[j+1]*inv);
          norm+=a*a+c*c;
          b.codes[offset++]=(a+7)|((c+7)<<4);
        }
      }
      b.gains[pos]=norm?Math.sqrt(sq/norm):0;
      b.bias[pos]=this.mode==="streaming"?this.advance(this.length,v):.5*penalty*sq;
      b.refs[pos]=refs[i];
      this.length++;
      if(this.mode==="streaming"&&(this.length===64||this.length===128||this.length%256===0))
        this.refreshPenalty();
    }
  }
  // A host opting into persistence seals this binary payload in the same
  // authenticated store as the originals. Every integer must round trip on
  // both endian orders. Only occupied rows are checkpointed.
  get savedBytes(){return 48+this.width*4+this.length*(this.step+16);}
  serialize(total:number,last:number,latest:number){
    if(!this.model||!this.length)throw new Error("EMPTY_LOCAL_INDEX");
    const bytes=new Uint8Array(this.savedBytes),view=new DataView(bytes.buffer);
    const {center,penalty}=this.model;
    [total,last,latest,this.length,penalty,this.width].forEach((x,i)=>view.setFloat64(i*8,x,true));
    let at=48;
    for(const x of center){view.setFloat32(at,x,true);at+=4;}
    const step=this.step;
    for(let n=0;n<this.length;n++){
      const b=this.blocks[Math.floor(n/chunkSize)],i=n%chunkSize;
      view.setFloat64(at,b.refs[i],true);view.setFloat32(at+8,b.gains[i],true);
      view.setFloat32(at+12,b.bias[i],true);at+=16;
      bytes.set(b.codes.subarray(i*step,(i+1)*step),at);at+=step;
    }
    return bytes;
  }
  restore(bytes:Uint8Array){
    const fail=():never=>{this.clear();throw new Error("INVALID_LOCAL_INDEX");};
    if(this.length||bytes.length<48)return fail();
    const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    const [total,last,latest,n,penalty,width]=[0,1,2,3,4,5].map(i=>view.getFloat64(8*i,true));
    if(![total,last,latest,n].every(Number.isSafeInteger)||n<1||n>total||last<total||
       latest<0||latest>8640000000000000||width!==this.width||
       !Number.isFinite(penalty)||penalty<=0||penalty>1||this.mode==="cosine"&&penalty!==1||
       bytes.length!==48+4*width+(this.step+16)*n)return fail();
    const center=new Float32Array(width),step=this.step;
    this.model={center,penalty};
    let at=48,prev=0;
    for(let j=0;j<width;j++){
      const x=view.getFloat32(at,true);
      if(!Number.isFinite(x)||Math.abs(x)>1)return fail();
      center[j]=x;at+=4;
    }
    for(let row=0;row<n;row++){
      const i=row%chunkSize;
      if(!i)this.blocks.push(block(this.step));
      const b=this.blocks[this.blocks.length-1];
      const ref=view.getFloat64(at,true),gain=view.getFloat32(at+8,true),bias=view.getFloat32(at+12,true);
      const validBias=this.mode==="streaming"?bias>=.3&&bias<=256:bias>=0&&bias<=2.001;
      if(!Number.isSafeInteger(ref)||ref<=prev||ref>last||!(gain>=0&&gain<=2)||!validBias)return fail();
      b.refs[i]=prev=ref;b.gains[i]=gain;b.bias[i]=bias;at+=16;
      const levels=bytes.subarray(at,at+step);
      if(this.bits===4)for(const pair of levels)if((pair&15)===15||pair>=240)return fail();
      b.codes.set(levels,i*step);at+=step;
    }
    this.length=n;
    return {total,last,latest};
  }
  /** Optional candidate diversification for repetitive streaming histories.
   * Score a bounded neighborhood of compact residuals only. The fourth
   * neighbor leaves room for a small cluster (e.g. plan + two revisions).
   * A distinct passage is a retrieval lead, never proof of a connection.
   * Do not change existing snapshots, access originals or re-encode.
   */
  diverse(q:Float32Array,k:number) {
    const pool=192;
    if(this.mode!=="streaming")throw new RangeError("Diversification requires a streaming index");
    const strength=Math.min(1,Math.max(0,(.60-(this.model?.penalty??1))/.25));
    if(!strength||this.length<pool||k>=pool)return this.nearest(q,k);
    // Unit vectors have mean squared deviation 1 - ||mean||². On an
    // almost constant collection the residual directions are mostly
    // quantization noise. Leave the original tie-breaking order alone.
    let normSquared=0;
    for(const x of this.model!.center)normSquared+=x*x;
    if(normSquared>=.99)return this.nearest(q,k);
    const leads=this.nearest(q,pool);
    // Pointers are strictly increasing. Resolve only our candidate offsets.
    const nearest=new Float32Array(pool*4),step=this.step;
    const codes=new Uint8Array(pool*step),scales=new Float64Array(pool);
    const dots=byteDots(this.bits);
    const offer=(i:number,value:number)=>{
      const a=i*4;
      if(value<=nearest[a])return;
      let at=a;
      while(at<a+3&&value>nearest[at+1]){nearest[at]=nearest[at+1];at++;}
      nearest[at]=value;
    };
    try{
      for(let i=0;i<leads.length;i++){
        const ptr=leads[i].ref;
        let lo=0,hi=this.length-1;
        while(lo<hi){
          const mid=Math.floor((lo+hi)/2);
          if(this.blocks[Math.floor(mid/chunkSize)].refs[mid%chunkSize]<ptr)lo=mid+1;
          else hi=mid;
        }
        if(this.blocks[Math.floor(lo/chunkSize)].refs[lo%chunkSize]!==ptr)throw new Error("INVALID_LOCAL_INDEX");
        const block=this.blocks[Math.floor(lo/chunkSize)],slot=lo%chunkSize;
        const offset=i*step;
        codes.set(block.codes.subarray(slot*step,(slot+1)*step),offset);
        // Normalization cancels the per-record gain. Count a zero residual
        // as orthogonal and never divide by zero.
        let norm=0;
        for(let n=offset;n<offset+step;n++)norm+=dots[codes[n]*257];
        const scale=block.gains[slot]>0&&norm>0?1/Math.sqrt(norm):0;
        scales[i]=scale;
        for(let j=0;j<i;j++){
          const start=j*step;
          let sum=0;
          for(let n=0;n<step;n++)sum+=dots[(codes[offset+n]<<8)|codes[start+n]];
          const dot=sum*scale*scales[j];
          offer(i,dot);offer(j,dot);
        }
      }
      for(let i=0;i<leads.length;i++)leads[i].score-=.32*strength*Math.max(0,nearest[4*i]-.24);
      return leads.sort((a,b)=>b.score-a.score||a.ref-b.ref).slice(0,k);
    }finally{
      codes.fill(0);scales.fill(0);nearest.fill(0);
    }
  }
  /** Top k by dot(q - center, residual) - penalty * squaredLength/2.
   * With penalty 1 this is cosine up to quantization and a query constant.
   * The adjusted value is NOT a probability. Ties use ingestion order. */
  nearest(q:Float32Array,k:number){
    if(!this.model)return [];
    const {center,penalty}=this.model;
    // For unit vectors, centered scoring is equivalent up to a constant to
    // dot(q - (1 - penalty) * mean, v). To project each streaming vector,
    // keep a scalar projection of the prefix mean instead of decoding rows.
    const streaming=this.mode==="streaming";
    let prefix=0;
    for(let j=0;j<q.length;j++)q[j]-=streaming?(1-penalty)*center[j]:center[j];
    const keep=Math.min(k,this.length);
    const best:{score:number;ref:number}[]=[];
    // A bounded min-heap. Keep the worst retained result at the root.
    const worse=(a:typeof best[number],b:typeof best[number])=>a.score<b.score||a.score===b.score&&a.ref>b.ref;
    let n=0;
    for(const b of this.blocks){
      let p=0;
      for(let i=0;i<chunkSize&&n<this.length;i++,n++){
        let sum=0;
        if(this.bits===2){
          for(let j=0;j<q.length;j+=4){
            const code=b.codes[p++];
            sum+=q[j]*((code&3)*2-3)+q[j+1]*((code>>2&3)*2-3)
              +q[j+2]*((code>>4&3)*2-3)+q[j+3]*((code>>6)*2-3);
          }
        }else{
          for(let j=0;j<q.length;j+=2){
            const code=b.codes[p++];
            sum+=q[j]*((code&15)-7)+q[j+1]*((code>>4)-7);
          }
        }
        const score=streaming?(sum*b.gains[i]+prefix)*b.bias[i]:sum*b.gains[i]-b.bias[i];
        if(streaming)prefix+=(score-prefix)/(n+1);
        if(best.length===keep&&score<=best[0].score)continue;
        const item={score,ref:b.refs[i]};
        if(best.length<keep){
          let pos=best.length;
          while(pos){
            const parent=(pos-1)>>1;
            if(!worse(item,best[parent]))break;
            best[pos]=best[parent];pos=parent;
          }
          best[pos]=item;
        }else{
          let pos=0;
          for(;;){
            let child=2*pos+1;
            if(child>=keep)break;
            if(child+1<keep&&worse(best[child+1],best[child]))child++;
            if(!worse(best[child],item))break;
            best[pos]=best[child];pos=child;
          }
          best[pos]=item;
        }
      }
    }
    return best.sort((a,b)=>b.score-a.score||a.ref-b.ref);
  }
}
