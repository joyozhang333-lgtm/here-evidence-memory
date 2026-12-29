import {readFileSync} from "node:fs";
import {openWorker} from "../process.mjs";

// Experimental English benchmark weights. Calibrate for your contexts and languages.
export const fitted=Object.freeze(JSON.parse(readFileSync(new URL("weights.json",import.meta.url),"utf8")));
// For an explicit search across different languages. High recall gives irrelevant hits too.
// Keep these results separate from memory about a person's current preferences.
export const crossLanguageSearch=Object.freeze({
  semanticThreshold:0.7,
  weights:Object.freeze({...fitted,passage:fitted.passage/2,session:fitted.session/2,coverage:fitted.coverage/2})
});
export function openLocalSearch({directory,python="python3",timeoutMs=120000,byLength=false}){
  if(!directory)throw Error("Provide a local E5 model directory");
  const {close,request}=openWorker({python,script:new URL("score.py",import.meta.url),args:byLength?[directory,"--by-length"]:[directory],timeoutMs});
  return {close,score:request};
}
