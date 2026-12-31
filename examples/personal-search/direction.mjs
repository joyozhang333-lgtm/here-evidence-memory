// Experimental local adapter for explicit first-person "what changed?" lookups.
// Its only training inputs are the project's fictional development examples.
// Never calibrate on the current user's archive or customer conversations.
const width=512;
const model="bge-small-zh-v1.5/75c43b0/onnx_q8/trunc256/cls/plain/v1";
function check(vector,unit=false) {
  if(!(vector instanceof Float32Array)||vector.length!==width||!vector.every(Number.isFinite))
    throw new Error("Expected a finite local vector from the pinned encoder");
  if(unit&&Math.abs(vector.reduce((n,x)=>n+x*x,0)-1)>.001)
    throw new Error("Expected a unit length encoder result");
}

// Compute the difference between two pairs of centroids with equal weight
// per story. This maintenance step is independent of ingestion and login.
//   (follow-up - question) + (both self reports - other person's version)
export async function calibrate({encoderId,encode}) {
  if(encoderId!==model)throw new Error("Unexpected encoder");
  const {readFileSync}=await import("node:fs");
  const read=name=>JSON.parse(readFileSync(new URL(name,import.meta.url)));
  const stories=read("../which-story/cases.json");
  const cases=read("../replies/cases.json");
  const vignettes=read("../next-original/vignettes.json");
  const examples=[
    ...stories.map(([a,b,c,q,,r])=>[a,b,c,q,r]),
    ...cases.map(([a,b,c,q,r])=>[a,b,c,q,r]),
    ...vignettes.map(([a,,b,c,q,r])=>[a,b,c,q,r])
  ];
  const sum=new Float64Array(width);
  const weights=[.5,1.5,-1,-.5,-.5];
  for(const group of examples){
    for(const [i,text] of group.entries()){
      const [v]=await encode({kind:i<3?"passage":"query",texts:[text]});
      check(v,true);
      for(let j=0;j<width;j++)sum[j]+=weights[i]*v[j];
    }
  }
  return Float32Array.from(sum,x=>x/examples.length);
}

// Use only for a search the owner explicitly scopes to a change in their own
// account. Keep the original encoder for other searches. The SDK normalizes the
// returned query and still enforces its own policy, expiry and read budgets.
export function personalEncoder({encoderId,encode},direction) {
  if(encoderId!==model||typeof encode!=="function")throw new Error("Unexpected encoder");
  check(direction);
  const delta=Float32Array.from(direction);
  return async function encodePersonal(batch) {
    if(batch.kind!=="query")return encode(batch);
    const vectors=await encode(batch);
    return vectors.map(v=>{
      check(v,true);
      return Float32Array.from(v,(x,i)=>x+delta[i]);
    });
  };
}
