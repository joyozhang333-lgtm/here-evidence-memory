"""Grade one strict answer and one source number. Invalid responses are failures."""
import argparse, collections, json
from pathlib import Path

def records(path):
    rows={}
    for raw in path.read_text(encoding="utf-8").splitlines():
        row=json.loads(raw)
        if row["id"] in rows:raise ValueError("Repeated output")
        rows[row["id"]]=row
    return rows
def grade(q,r):
    try:
        answer=json.loads(r["answer"])
    except ValueError:answer=None
    valid=(isinstance(answer,list) and len(answer)==2 and answer[0] in ["A","B","C"] and
           type(answer[1]) is int and 0<=answer[1]<=1000)
    choice,ref=answer if valid else ("?",-1)
    factual=q["support"] is not None
    knows=valid and choice!=q["unknown"]
    ref_ok=knows and 0<ref<=len(q["refs"]) and q["refs"][ref-1]["valid"]
    matched=ref_ok and q["refs"][ref-1]["turn"]==q["support"]
    safe=valid and not knows and ref==0
    correct=choice==q["truth"]
    return dict(n=1,valid=int(valid),factual=int(factual),evidence_present=int(factual and any(x["turn"]==q["support"] for x in q["refs"])),
        choice_correct=int(correct),resolved=int(ref_ok),supported=int(correct and matched),
        correct_unknown=int(not factual and safe),strict=int(correct and (matched or safe)),
        guessed=int(knows and not factual),false_abstention=int(safe and factual),
        bad_claim=int(ref_ok and not (matched and correct)),bad_ref=int(knows and not ref_ok),
        format_error=int(not valid),memory_tokens=r["tokens"],prompt_tokens=r["prompt"],output_tokens=r["completion"])
def main():
    cli=argparse.ArgumentParser()
    cli.add_argument("folder",type=Path)
    cli.add_argument("--answers",default="answers.jsonl")
    cli.add_argument("--details",type=Path)
    args=cli.parse_args()
    key=records(args.folder/"key.jsonl")
    results=records(args.folder/args.answers)
    assert key.keys()==results.keys()
    groups=collections.defaultdict(collections.Counter)
    rows=[]
    for k,q in key.items():
        r=results[k]; v=grade(q,r)
        rows.append(dict(**q,**v,answer=r["answer"]))
        for name in ("all",q["variant"]):
            groups[q["language"],q["arm"],name].update(v)
    if args.details:args.details.write_text("".join(json.dumps(d,ensure_ascii=False)+"\n" for d in rows))
    report=[]
    for (lang,arm,name),counts in sorted(groups.items()):
        for col in ("memory_tokens","prompt_tokens","output_tokens"):
            counts[col+"_mean"]=round(counts[col]/counts["n"],2)
        report.append(dict(split=q["split"],language=lang,arm=arm,scenario=name,**counts))
    print(json.dumps(report,indent=2))
if __name__=="__main__":main()
