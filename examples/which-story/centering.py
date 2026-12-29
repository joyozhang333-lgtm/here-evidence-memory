"""Optional local research replay. Synthetic and pinned public experiments only."""
from compare import *
from collections import defaultdict,Counter
import sqlite3

def methods(v,qs):
    for bits in (32,8,4,2,1):
        k=unpack(pack(v,bits),bits)
        mu=k.mean(axis=0)
        for alpha in (0,0.5,1):
            yield str(bits)+"/"+str(alpha),(qs-alpha*mu)@k.T

def rank(s,sessions):
    selected=[];seen=set()
    for i in np.argsort(-s,kind="stable").tolist():
        if sessions[i] in seen:continue
        selected.append(i);seen.add(sessions[i])
        if len(selected)==5:break
    return selected

def fictional(bundle):
    d=np.load(bundle,allow_pickle=False)
    out={}
    for n in [1000,5000]:
        sessions=np.arange(n)//10
        for name,matrix in methods(d["passages"][:n],d["questions"]):
            slots=[rank(scores,sessions) for scores in matrix]
            out[f"{n}/{name}"]=dict(summary=score(slots,n),ids=slots,unanswerableWithCandidates=sum(bool(x) for x in slots[48:]))
    return out
def public(scratch,cache):
    # This is the public, already-filtered input and separate labels from the
    # original source comparison. No data or question text is exported.
    db=sqlite3.connect(Path(cache,"public-e5-v1.sqlite").resolve().as_uri()+"?mode=ro",uri=True)
    def vec(t):
        row=db.execute("SELECT embedding FROM v WHERE key=?",(hashlib.sha256(t.encode()).digest(),)).fetchone()
        assert row is not None
        return np.frombuffer(row[0],"<f4")
    table=defaultdict(Counter)
    base=Path(scratch)
    with (base/"input.jsonl").open() as raw,(base/"labels.jsonl").open() as label:
        for row,truth in zip(raw,label,strict=True):
            case=json.loads(row)
            keys=[a[0] for a in case["rows"]]
            sessions=[key.split(":")[0] for key in keys]
            v=np.stack([vec("passage: "+t) for _,t in case["rows"]])
            q=vec("query: "+case["question"])
            rankings={name:[keys[i] for i in rank(scores[0],sessions)] for name,scores in methods(v,q[None,:])}
            target=json.loads(truth)
            assert case["n"]==target["n"]
            required=set(target["target"])
            gold=set(target["gold"])
            for method,got in rankings.items():
                c=table[method];c["questions"]+=1
                if target["abs"]:
                    c["unanswerable"]+=1;c["noCandidate"]+=int(not got);continue
                c["supported"]+=1
                g=[a.split(":")[0] for a in got]
                c["all5"]+=int(bool(required) and required.issubset(g))
                c["first"]+=int(bool(g) and g[0] in required)
                if gold:
                    c["labeledQuestions"]+=1
                    c["turn5"]+=int(bool(gold.intersection(got)))
    db.close()
    return table
if __name__=="__main__":
    mode=sys.argv[1]
    if mode=='synthetic':result=fictional(sys.argv[2])
    elif mode=='public':result=public(sys.argv[2],sys.argv[3])
    else:raise ValueError("Choose synthetic or public")
    with Path(sys.argv[-1]).open("x") as f:json.dump(result,f,indent=2)
