// Fictional public fixture. No production login, key or history.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {fixture} from "../replies/fixture.mjs";
import {names} from "../which-story/fixture.mjs";

export function examples(){
  const cases=JSON.parse(readFileSync(new URL("../personal-search/cases.json",import.meta.url)));
  const {x,positions}=fixture();
  for(const [i,ids] of positions.entries())
    for(const [j,n] of ids.entries())x[n].text=cases[i][j];
  return {x,positions,cases};
}
export function ingest(apps,rows){
  for(const [i,app] of apps.entries()){
    const group=rows.filter(r=>r.product===names[i]).map(({at,sessionId,turnId,text})=>
      ({at,sessionId,turnId,text,role:"user"}));
    for(let start=0;start<group.length;start+=1000){
      const chunk=group.slice(start,start+1000);
      const preview=app.previewImport(chunk);
      assert.equal(preview.eligible,chunk.length);
      assert.equal(app.commitImport(preview).inserted,chunk.length);
    }
  }
}
