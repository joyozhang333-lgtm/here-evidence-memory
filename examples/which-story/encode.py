"""Research fixture only. E5 encodes public fictional text on the local CPU."""
from pathlib import Path
import hashlib,json,os,sys,time
os.environ["TOKENIZERS_PARALLELISM"]="false"
os.environ["OPENBLAS_NUM_THREADS"]="1"
os.environ["VECLIB_MAXIMUM_THREADS"]="1"
import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

def verify(filename,digest):
    with filename.open("rb") as f:
        assert hashlib.file_digest(f,"sha256").hexdigest()==digest,filename
    return str(filename)

def load(directory):
    tokenizer=Tokenizer.from_file(verify(directory/"tokenizer.json","0b44a9d7b51c3c62626640cda0e2c2f70fdacdc25bbbd68038369d14ebdf4c39"))
    tokenizer.enable_padding(pad_id=tokenizer.token_to_id("<pad>"),pad_token="<pad>")
    tokenizer.enable_truncation(max_length=256)
    cfg=ort.SessionOptions()
    cfg.intra_op_num_threads=2
    cfg.inter_op_num_threads=1
    cfg.add_session_config_entry("session.intra_op.allow_spinning","0")
    model=ort.InferenceSession(verify(directory/"onnx/model_quantized.onnx","f80102d3f2a1229f387d3c81909990d8945513e347b0eab049f7de3c6f98c193"),cfg,providers=["CPUExecutionProvider"])
    def embed(texts):
        enc=tokenizer.encode_batch(texts)
        feed={"input_ids":np.array([e.ids for e in enc],dtype=np.int64),
              "attention_mask":np.array([e.attention_mask for e in enc],dtype=np.int64),
              "token_type_ids":np.array([e.type_ids for e in enc],dtype=np.int64)}
        h=model.run(["last_hidden_state"],feed)[0]
        mask=feed["attention_mask"][:,:,None].astype("float32")
        v=(h*mask).sum(axis=1)/mask.sum(axis=1).clip(min=1)
        return v/np.linalg.norm(v,axis=1,keepdims=True).clip(min=1e-8),int(mask.sum())
    return embed

def encode(data,embed,dest):
    assert not dest.exists()
    meta={}
    for label,prefix,bs in [("passages","passage: ",32),("questions","query: ",1)]:
        texts=data[label]
        values=[];times=[];tokens=0
        for offset in range(0,len(texts),bs):
            start=time.perf_counter()
            out,num=embed([prefix+s for s in texts[offset:offset+bs]])
            times.append((time.perf_counter()-start)*1000)
            tokens+=num;values.append(out)
            if offset%1024==0:print(label,offset,"/",len(texts),flush=True)
        v=np.concatenate(values)
        assert v.shape==(len(texts),384) and np.isfinite(v).all()
        meta[label]={"rows":len(texts),"tokens":tokens,"batchSize":bs,"medianMs":float(np.median(times)),"p95Ms":float(np.percentile(times,95)),"totalMs":sum(times)}
        meta[label]["matrix"]=v.astype("<f4")
    arrays={k:d.pop("matrix") for k,d in meta.items()}
    meta["dataSha"]=hashlib.sha256(json.dumps(data,sort_keys=True).encode()).hexdigest()
    with dest.open("xb") as f:np.savez(f,**arrays,metadata=json.dumps(meta))
    print(json.dumps(meta))

if __name__=="__main__":
    model=Path(sys.argv[1])
    payload=json.load(sys.stdin)
    encode(payload,load(model),Path(sys.argv[2]))
