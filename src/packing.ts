/** Process-local candidate index. The host store owns every original.
 * Each entry is a store pointer, two floats and two or four coordinates per byte.
 * There are no questions, source strings, identity strings or ML weights here.
 * Embeddings are sensitive nevertheless. Never expose these arrays as receipts.
 */
export type LocalVector = Float32Array | readonly number[];
export type Similarity = "cosine" | "adaptive";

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

// The first snapshot sets the coordinate system. Incremental additions use
// that same system, so adding a turn never requires decoding old embeddings.
function fit(vs:Float32Array[],width:number,mode:Similarity) {
  const center=new Float32Array(width);
  // For tiny sets there is no useful common direction.
  if(vs.length<64)return {center,penalty:1};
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
      b.bias[pos]=.5*penalty*sq;
      b.refs[pos]=refs[i];
      this.length++;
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
      if(!Number.isSafeInteger(ref)||ref<=prev||ref>last||!(gain>=0&&gain<=2&&bias>=0&&bias<=2.001))return fail();
      b.refs[i]=prev=ref;b.gains[i]=gain;b.bias[i]=bias;at+=16;
      const levels=bytes.subarray(at,at+step);
      if(this.bits===4)for(const pair of levels)if((pair&15)===15||pair>=240)return fail();
      b.codes.set(levels,i*step);at+=step;
    }
    this.length=n;
    return {total,last,latest};
  }
  /** Top k by dot(q - center, residual) - penalty * squaredLength/2.
   * With penalty 1 this is cosine up to quantization and a query constant.
   * The adjusted value is NOT a probability. Ties use ingestion order. */
  nearest(q:Float32Array,k:number){
    if(!this.model)return [];
    const {center}=this.model;
    for(let j=0;j<q.length;j++)q[j]-=center[j];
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
        const score=sum*b.gains[i]-b.bias[i];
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
