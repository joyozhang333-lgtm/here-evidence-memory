import {rows,stories,unknown} from "./fixture.mjs";
const questions=stories.flatMap(s=>[s[3],s[5]]).concat(unknown);
console.log(JSON.stringify({passages:rows.map(r=>r.text),questions}));
