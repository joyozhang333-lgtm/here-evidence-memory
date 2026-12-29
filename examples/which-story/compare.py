"""Offline exploratory storage and candidate coverage on the fixed fictional fixture."""
import os,sys,json,time,hashlib
from pathlib import Path
os.environ["OPENBLAS_NUM_THREADS"]="1"
os.environ["VECLIB_MAXIMUM_THREADS"]="1"
import numpy as np

def unit(x):
    return x / np.linalg.norm(x,axis=-1,keepdims=True).clip(min=1e-8)
def pack(x,bits):
    # Symmetric per-row scaling drops out of cosine after renormalization.
    if bits==32:return x.astype("<f4").tobytes()
    if bits==8:return np.rint(x*127/np.abs(x).max(axis=1,keepdims=True)).astype("i1").tobytes()
    if bits==4:
        a=np.rint(x*7/np.abs(x).max(axis=1,keepdims=True)).astype("i1")
        b=(a+7).astype("u1")
        return (b[:,::2]|(b[:,1::2]<<4)).tobytes()
    if bits==2:
        # Four equal-spaced levels at -3, -1, 1, 3 after quantization.
        b=np.digitize(x*np.sqrt(x.shape[1]),[-1.0,0,1.0]).astype("u1")
        return (b[:,::4]|(b[:,1::4]<<2)|(b[:,2::4]<<4)|(b[:,3::4]<<6)).tobytes()
    if bits==1:return np.packbits(x>=0,axis=1,bitorder="little").tobytes()
    raise ValueError("unknown bit width")
def unpack(b,bits):
    if bits==32:out=np.frombuffer(b,"<f4")
    elif bits==8:out=np.frombuffer(b,"i1")
    else:
        words=np.frombuffer(b,"u1")[:,None]
        levels=((words>>np.arange(0,8,bits))&((1<<bits)-1)).astype("f4")
        out=levels-7 if bits==4 else 2*levels-((1<<bits)-1)
    return unit(out.reshape(-1,384).astype("f4"))
def score(z,n):
    sums=[]
    for which in (0,1,None):
        first=firstWrong=any5=both5=latest=decoy=0
        for i,ranked in enumerate(z[:48]):
            if which is not None and i%2!=which:continue
            case=i//2
            early,later,other=[x+10*case for x in [6,496,746]]
            first+=int(ranked[0] in (early,later))
            firstWrong+=int(ranked[0] not in (early,later))
            any5+=int(early in ranked or later in ranked)
            both5+=int(early in ranked and later in ranked)
            latest+=int(later in ranked)
            decoy+=int(ranked[0]==other)
        sums.append(dict(first=first,wrongFirst=firstWrong,any5=any5,both5=both5,later5=latest,otherFirst=decoy))
    return dict(zip(["cue","paraphrase","all"],sums))

def run(bundle):
    raw=np.load(bundle,allow_pickle=False)
    meta=json.loads(str(raw["metadata"]))
    data=json.load(sys.stdin)
    assert meta["dataSha"]==hashlib.sha256(json.dumps(data,sort_keys=True).encode()).hexdigest()
    result={"encoder":meta,"trials":[]}
    assert raw["passages"].shape==(5000,384) and raw["questions"].shape==(60,384)
    for n in (1000,5000):
        for bits in [32,8,4,2,1]:
            packed=pack(raw["passages"][:n],bits)
            assert len(packed)==n*384*bits//8
            v=unpack(packed,bits)
            ranks=[];firstScores=[]
            # Control: same ten turns per chat and one suggestion per chat.
            for q in raw["questions"]:
                scores=(v@q).reshape(-1,10)
                order=np.argsort(-scores.max(axis=1),kind="stable")[:5]
                ids=order*10+np.argmax(scores[order],axis=1)
                ranks.append(ids.tolist())
                firstScores.append(float(scores.max()))
            report=dict(rows=n,bits=bits,bytes=len(packed),scores=score(ranks,n),unanswerableWithCandidates=sum(bool(x) for x in ranks[48:]))
            print(json.dumps(report))
            result["trials"].append({**report,"candidates":ranks,"firstScores":firstScores})
    return result

if __name__=="__main__":
    answers=run(Path(sys.argv[1]))
    with Path(sys.argv[2]).open("x") as f:json.dump(answers,f,indent=2)
