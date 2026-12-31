import {test} from "node:test";
import assert from "node:assert/strict";
import {createMemoryStore,createAgentMemory} from "here-evidence-memory/agent";

test("a named story is bounded independently of unrelated messages, yet all appends expire it",()=>{
  assert.throws(()=>createMemoryStore({topicIndex:1}),/Invalid/);
  assert.equal(createMemoryStore().listTopics,undefined);
  const store=createMemoryStore({topicIndex:true});
  const db=createAgentMemory({clock:()=>12000,store});
  const who={tenantId:"team",userId:"user"};
  const apps=["journal","assistant","calendar"].map(product=>db.forProduct({...who,product}));
  for(const a of apps)a.grant();
  const [a,b,r]=apps;
  for(let at=1;at<=5000;at++){
    const key=at===1||at===5000?"same":undefined;
    const row={sessionId:"x",turnId:"t"+at,at,factKey:key,text:key?"我想练琴。":"路上看到山茶花开了。"};
    assert.equal((at%2?a:b).remember(row),"ok");
  }
  const chat=r.conversation(()=>true);
  const view=chat.originals("same",{which:"all",maxReads:2});
  assert.equal(view.readCount,2);
  assert.deepEqual(view.read().map(row=>row.at),[1,5000]);
  assert.equal(a.remember({sessionId:"z",turnId:"x",text:"一件无关的事。"}),"ok");
  assert.equal(view.read(),null);
  const miss=chat.originals("a missing story",{which:"all",maxReads:1});
  assert.equal(miss.action,"empty");
  assert.equal(miss.readCount,0);
  a.forget("x","t1");
  const one=chat.originals("same",{which:"all",maxReads:1});
  assert.deepEqual(one.read().map(row=>row.at),[5000]);
  db.forgetTopic(who,"same");
  assert.equal(one.read(),null);
  assert.equal(chat.originals("same",{which:"all",maxReads:1}).action,"empty");
});

// Compare a normal scan to the optional keyed path after every mutation.
// Products deliberately reuse source IDs. Topic names contain separators.
test("the in-memory directory and counts match a full scan across mixed writes, imports, edits and removals",()=>{
  const s=createMemoryStore({topicIndex:true,endpointIndex:true});
  const accounts=["a","b"],products=["a:b","a","b"],topics=["c","b:c","x","__proto__"];
  let seed=32170,step=0;
  const pick=list=>list[((seed=Math.imul(1664525,seed)+1013904223>>>0)>>>7)%list.length];
  const identity=row=>JSON.stringify([row.product,row.turnId]);
  const check=owner=>{
    const active=s.policy(owner).products;
    for(const allowed of [products,[products[0],products[0]],["a","b","ghost"]]){
      const all=s.list(owner,[...new Set(allowed)]);
      assert.equal(s.count(owner,allowed),all.length);
      const names=[pick(topics),pick(topics),topics[0],topics[0]];
      let n=0;
      const keyed=s.listTopics(owner,allowed,names,k=>{n+=k;});
      assert.equal(n,keyed.records.length);
      assert.equal(keyed.count,all.length);
      const ordered=rows=>rows.slice().sort((a,b)=>identity(a).localeCompare(identity(b)));
      assert.deepEqual(ordered(keyed.records),ordered(all.filter(r=>names.includes(r.factKey))));
      assert(keyed.records.every(row=>active.includes(row.product)));
      const topic=names[0],now=step%3===1?Math.floor(step/2):step;
      const copy=all.filter(r=>r.factKey===topic&&r.at<=now);
      const min=Math.min(...copy.map(r=>r.at)),max=Math.max(...copy.map(r=>r.at));
      for(const which of ["latest","both","first"]){
        let reads=0;
        const selected=s.listEndpoints(owner,allowed,topic,which,now,0,k=>{reads+=k;});
        const expected=copy.filter(r=>(which!=="latest"&&r.at===min)||(which!=="first"&&r.at===max));
        assert.equal(selected.count,all.length);
        assert.equal(reads,expected.length);
        assert.deepEqual(ordered(selected.records),ordered(expected));
      }
    }
  };
  const edit=(who,m)=>s.apply(who,s.policy(who).revision,m);
  for(const who of accounts)for(const product of products)assert.equal(edit(who,{kind:"grant",product}),"ok");
  for(step=1;step<=640;step++){
    const who=pick(accounts),product=pick(products);
    const policy=s.policy(who);
    const active=policy.products.includes(product);
    const full=s.list(who,products);
    const row={sessionId:"s",turnId:"t"+(step%33),product,text:"A fictional message",at:step};
    const factKey=pick(topics);
    switch(step%23){
      case 0:edit(who,{kind:"forgetTopic",factKey,at:step});break;
      case 2:edit(who,{kind:"forget",...row});break;
      case 8:edit(who,{kind:"clear",product,at:step});break;
      case 11:edit(who,{kind:"revoke",product,at:step});break;
      case 6:case 12:case 19:
        if(full.length){
          const selected=pick(full);
          assert.equal(edit(who,{kind:"link",targets:[selected],permitted:products,
            count:full.length,factKey:selected.factKey?null:factKey,at:step}),"ok");
        }
        break;
      case 14:
        if(step>480&&step<530)edit(who,{kind:"purge",at:step});
        break;
      case 4:case 15:case 21:
        s.importBatch(who,policy.revision,product,[{...row,factKey},{...row,factKey}]);
        break;
      default:
        if(!active)edit(who,{kind:"grant",product});
        else edit(who,{kind:"append",record:step%3?{...row,factKey}:row});
    }
    check(who);
  }
  accounts.forEach(check);
});


test("a date pointer can jump across 5,000 updates to one topic, including late writes and ties",()=>{
  assert.throws(()=>createMemoryStore({endpointIndex:"yes"}),/Invalid/);
  const store=createMemoryStore({endpointIndex:true});
  assert.equal(store.listTopics,undefined);
  let clock=8000;
  const who={tenantId:"test",userId:"archivist"};
  const memory=createAgentMemory({store,clock:()=>clock});
  const [journal,coach]=["journal","coach"].map(product=>memory.forProduct({...who,product}));
  journal.grant();coach.grant();
  const put=(app,at,key="t"+at)=>assert.equal(app.remember({sessionId:"s",turnId:key,at,factKey:"practice",text:"Report "+at}),"ok");
  const chat=coach.conversation(()=>true);
  const ask=(opts={})=>chat.originals("practice",{maxReads:2,...opts});
  put(journal,1);
  const from=chat.compare({topics:["practice"]}).read().mark;
  for(let i=2;i<=5000;i++)put(i%2?journal:coach,i);
  const check=chat.compare({topics:["practice"],from,maxReads:2});
  assert.equal(check.readCount,2);
  assert.equal(check.read().entries[0].previous.at,1);
  assert.equal(check.read().entries[0].latest.at,5000);
  let view=ask();
  assert.deepEqual(view.read().map(r=>r.at),[1,5000]);
  put(coach,357,"late");
  assert.equal(view.read(),null);
  clock=367;
  assert.equal(ask({which:"latest",maxReads:1}).read()[0].at,367);
  clock=8000;
  put(journal,5000,"tied");
  assert.equal(ask().action,"refine");
  assert.equal(ask({maxReads:3}).action,"clarify");
  journal.forget("s","tied");
  assert.equal(ask({which:"latest",maxReads:1}).read()[0].at,5000);
  coach.revoke();
  assert.equal(ask().action,"unavailable");
  coach.grant();
  assert.deepEqual(ask().read().map(r=>r.at),[1,4999]);
  memory.forgetTopic(who,"practice");
  assert.equal(ask().action,"empty");
});
