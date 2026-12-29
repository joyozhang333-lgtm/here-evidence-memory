"""Validate a complete local run and export only aggregate counts, never quotes."""
import argparse
import hashlib
import json
import statistics
import sys
from collections import Counter
from pathlib import Path

sys.dont_write_bytecode=True
from score import grade, records

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[2]
PROTOCOL="4e9c35eb19f5df9226fbf7ad8f71f4b0afc79392"
CELLS=("same","change","open","early","revoked")
ARMS=("first","latest","history","routed")
STYLES=("picks","json","illustrated")

def digest(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()

def check(ok,message):
    if not ok:raise ValueError(message)

def read(folder,split,families):
    inputs=records(folder/"inputs.jsonl")
    key=records(folder/"key.jsonl")
    check(key.keys()==inputs.keys(),"Mismatched experiment and scoring IDs")
    grid=Counter()
    for k,q in key.items():
        item=inputs[k]
        check(q["split"]==split and q["language"]==item["language"],"Unexpected split or language")
        check(q["truth"] in "ABC" and q["unknown"] in "ABC","Invalid key")
        check((q["support"] is None)==(q["variant"] in ("open","revoked")),"Invalid support")
        check(item["choices"]["ABC".index(q["unknown"])] in ("没有足够依据","Insufficient evidence"),"Mislabeled unknown")
        check(len(item["memory"].encode("utf-8"))==q["bytes"]<=512,"Mismatched payload")
        check(q["reservations"]<=8,"Read budget")
        check(q["variant"]!="revoked" or not item["memory"],"Source after revocation")
        check((len(item["memory"].splitlines())-1 if item["memory"] else 0)==len(q["refs"]),"Reference boundary")
        # In the two-quote condition an old statement alone is insufficient
        # for a current question. cite([older]) must then fail closed.
        for ref in q["refs"]:
            stale_alone=(q["arm"]=="history" and len(q["refs"])>1 and
                         q["action"]!="history-only" and ref["turn"]=="m0")
            check(ref["valid"] is not stale_alone,"Unexpected citation status")
        check(q["arm"]=="history" or len(q["refs"])<=1,"Singleton policy")
        grid[(q["language"],q["arm"],q["variant"],q["family"])]+=1
    names={q["family"] for q in key.values()}
    expected=Counter((lang,a,v,f) for lang in ("zh","en") for a in ARMS for v in CELLS for f in names)
    check(len(names)==families and grid==expected,"Missing or repeated case")
    return inputs,key,names

def measure(inputs,key,folder,split,styles=STYLES):
    sizes={}
    for style in styles:
        output=records(folder/(style+".jsonl"))
        check(key.keys()==output.keys(),"Missing answers")
        for k,r in output.items():
            empty=not inputs[k]["memory"]
            check(all(isinstance(r[x],int) and r[x]>=0 for x in ("tokens","completion","prompt")),"Token counts")
            check((r["tokens"]==0)==empty and sizes.setdefault(k,r["tokens"])==r["tokens"],"Inconsistent text cost")
            check((r["prompt"]==0)==(empty and style=="picks"),"Invalid model skip")
            if style=="picks":
                choice,ref=json.loads(r["answer"])
                expected=int(choice!=key[k]["unknown"] and len(key[k]["refs"])==1)
                check(ref==expected and (not empty or choice==key[k]["unknown"]),"Reference assignment")
        for lang in ("zh","en"):
            for arm in ARMS:
                subset={k:q for k,q in key.items() if q["language"]==lang and q["arm"]==arm}
                totals=Counter()
                scenarios={v:Counter() for v in CELLS}
                costs=[]
                for k,q in subset.items():
                    r=output[k]
                    one=grade(q,r)
                    one["sent"]=int(r["prompt"]>0)
                    one["delivered"]=int(r["tokens"]>0)
                    one["read_budget_used"]=q["reservations"]
                    one["bytes"]=q["bytes"]
                    totals.update(one)
                    scenarios[q["variant"]].update(one)
                    if r["tokens"]:costs.append(r["tokens"])
                check(totals["strict"]==totals["supported"]+totals["correct_unknown"],"Accounting")
                if style=="picks" and arm=="history":
                    # No way to bind a single reference if two turns were sent.
                    # Avoid making this an artificially weak strict baseline.
                    totals={k:v for k,v in totals.items() if k not in
                        ("strict","supported","resolved","bad_claim","bad_ref")}
                counts={v:{k:c[k] for k in ("n","evidence_present","delivered","choice_correct","strict","guessed")
                        if k in totals} for v,c in scenarios.items()}
                yield dict(split=split,style=style,language=lang,arm=arm,**totals,
                    memory_tokens_mean=round(totals["memory_tokens"]/totals["n"],2),
                    memory_tokens_nonempty_mean=round(statistics.mean(costs),2) if costs else None,
                    memory_tokens_max=max(costs,default=0),
                    prompt_tokens_mean=round(totals["prompt_tokens"]/totals["n"],2),
                    by_scenario=counts)

def main():
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("run",type=Path,help="parent of final-dev/ and final-test/")
    cli.add_argument("--source",type=Path,default=ROOT,help="checkout of the protocol revision")
    cli.add_argument("--replay",type=Path,help="post-diagnosis picks run with the final source")
    args=cli.parse_args()
    pins=HERE/"protocol.sha256"
    checked={}
    for line in pins.read_text().splitlines():
        wanted,file=line.split("  ")
        check(digest(args.source/file)==wanted,"Check protocol revision for "+file)
        checked[file]=digest(ROOT/file)
        if file!="src/trace.ts":check(checked[file]==wanted,"Unexpected change outside the perspective rule")
    replay=[]
    post_hashes={}
    results=[]
    names=set()
    hashes={}
    for split,count in [("dev",4),("test",8)]:
        folder=args.run/("final-"+split)
        inputs,key,used=read(folder,split,count)
        check(not names.intersection(used),"Family leakage")
        names.update(used)
        hashes[split]={name:digest(folder/(name+".jsonl")) for name in ("inputs","key")}
        results.extend(measure(inputs,key,folder,split))
        if args.replay:
            new=args.replay/("final-"+split)
            requests,labels,new_families=read(new,split,count)
            check(names.issuperset(new_families) and inputs.keys()==requests.keys(),"New replay dataset")
            for i in inputs:
                for field in ("question","choices","language"):
                    check(inputs[i][field]==requests[i][field],"Question changed")
                for field in ("truth","unknown","support","variant","arm","family"):
                    check(key[i][field]==labels[i][field],"Answer key changed")
            post_hashes[split]={k:digest(new/(k+".jsonl")) for k in hashes[split]}
            replay.extend(measure(requests,labels,new,split,("picks",)))
    check(len(results)==48,"Wrong number of cells")
    print(json.dumps(dict(sdk="0.6.2",protocol=PROTOCOL,pins_sha256=digest(pins),input_sha256=hashes,
        model="mlx-community/Qwen3-1.7B-4bit",revision="3b1b1768f8f8cf8351c712464f906e86c2b8269e",
        weights_sha256="0e86d9677e519323849eac1bc272caae88567a481ff188c431f70be543d9995f",
        design="Synthetic, known topic. 4 development and 8 evaluation families, 5 variants each. Translations and ablations are paired.",
        unit="One three-option response per condition. Not free-form QA. History in picks has no strict comparison.",
        turns=5000,products=3,max_reads=8,max_bytes=512,
        memory_tokens="Qwen tokenizer, memory string alone including headers. Means per question include zeros unless marked nonempty.",
        results=results,diagnostic_replay=(dict(note="After reviewing the errors. Same cases, picks only. Not an independent estimate.",
            trace_sha256=checked["src/trace.ts"],input_sha256=post_hashes,results=replay) if replay else None)),
        ensure_ascii=False,indent=2))

if __name__=="__main__":main()
