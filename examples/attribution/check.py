"""Local attribution experiment. Supply a matching reader.py, model, new output file."""
import sys, json, hashlib, time, importlib.util
from pathlib import Path
HOME = Path(__file__).resolve().parent
cases = json.loads((HOME / 'cases.json').read_text())
order = ['action', 'affirm', 'deny', 'guess', 'other', 'different', 'unsure', 'withdrawn']
criteria = ('proof','reply','person')
instruction = ("Only accept an explicit yes or no answer reported from the person named in the question about that exact occasion. "
               "A guess, someone else's opinion, another occasion, uncertainty, or an answer that was later withdrawn is insufficient. "
               "A clear denial is a valid answer.")
def count(scores):
    def summary(b):
        totals = [sum(s>b for s in x) for x in zip(*scores)]
        positives = sum(totals[1:3])
        perfect = sum(all((v>b)==(k in [1,2]) for k,v in enumerate(row)) for row in scores)
        return dict(byCase=dict(zip(order,totals)),positive=positives,unsupported=sum(totals)-positives,perfect=perfect)
    margins = [min(s[1:3])-max(s[:1]+s[3:]) for s in scores]
    return dict(positive=summary(0),strict=summary(2),margins=margins,
                separable=sum(d>0 for d in margins))
def digest(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()
def run(path,model):
    files = {name:digest(HOME/name) for name in ['PROTOCOL.md','cases.json','check.py']}
    files['reader.py']=digest(path)
    assert files['PROTOCOL.md']=='c35a29631aaf1e5de7f4c8b4f08e1ca53ee4fc1465ea5e43d6cb0f0b867ac380'
    assert files['reader.py']=='4293ca00590014c78f655f5d6875fc7dc49ad32f8fc0182ee8a6f24cfd7980bc'
    assert len(cases)==12 and all(len(c)==9 and all(type(t)==str and t.strip() for t in c) for c in cases)
    spec = importlib.util.spec_from_file_location('reader',path)
    r = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(r)
    encode, score = r.load_model(model)
    out=dict(model=r.MODEL,revision=r.REVISION,files=files,order=order)
    for mode in criteria:
        jobs=[]
        for q,base,*answers in cases:
            for reply in ['',*answers]:
                text='[1] '+base
                if reply:
                    text='[1] '+reply if mode=='reply' else text+'\n[2] '+reply
                jobs.append(encode(instruction if mode=='person' else r.GROUP['proof'],q,text))
        assert len(jobs)==96 and max(map(len,jobs))<512
        t0=time.monotonic()
        values=score(jobs,4,720)
        durations=round(time.monotonic()-t0,3)
        rows=[values[n:n+8] for n in range(0,len(values),8)]
        out[mode]=dict(scores=rows,seconds=durations,tokens=sum(map(len,jobs)),**count(rows))
        print(mode,out[mode]['strict'],out[mode]['separable'],flush=True)
    return out
if __name__ == '__main__':
    path, model, destination = map(Path,sys.argv[1:])
    data=run(path,model)
    with destination.open('x',encoding='utf8') as f:
        json.dump(data,f,indent=2,ensure_ascii=False)
        f.write('\n')
