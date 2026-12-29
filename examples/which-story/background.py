"""Retain the exact questions and three source turns per story, vary other text.
Use previously admitted, public Chinese LongMemEval-S translation benchmark input only.
Never serialize source turns here, even to the report. No answer labels are read.
"""
from centering import *
def varied(scratch,cache,bundle):
    d=np.load(bundle,allow_pickle=False)
    fixed=d["passages"]
    from hashlib import sha256
    seen=set()
    with (Path(scratch)/"input.jsonl").open() as f:
        for line in f:
            for _,t in json.loads(line)["rows"]:
                seen.add(sha256(("passage: "+t).encode()).digest())
    db=sqlite3.connect((Path(cache)/"public-e5-v1.sqlite").resolve().as_uri()+"?mode=ro",uri=True)
    def vec(key):
        return np.frombuffer(db.execute("SELECT embedding FROM v WHERE key=?",(key,)).fetchone()[0],"<f4")
    loc={6+10*j+offset for j in range(24) for offset in (0,490,740)}
    slots=np.array([i for i in range(5000) if i not in loc])
    result={}
    # Three non-overlapping backgrounds. The stories and questions are identical.
    order=sorted(seen)
    assert len(order)>=3*len(slots)
    for repeat in range(3):
        vv=fixed.copy()
        vv[slots]=np.stack([vec(key) for key in order[len(slots)*repeat:len(slots)*(repeat+1)]])
        for name,matrix in methods(vv,d["questions"]):
            sessions=np.arange(len(fixed))//10
            choices=[rank(scores,sessions) for scores in matrix]
            result[str(repeat)+"/"+name]=score(choices,len(vv))
    db.close()
    return result
if __name__=="__main__":
    result=varied(*sys.argv[1:4])
    with Path(sys.argv[4]).open("x") as f:json.dump(result,f,indent=2)
    for name in ("32/0","32/1","4/0","4/0.5","4/1"):
        print(name,[(s["cue"]["any5"],s["paraphrase"]["any5"],s["all"]["first"],s["all"]["both5"]) for k,s in result.items() if k.split("/",1)[1]==name])
