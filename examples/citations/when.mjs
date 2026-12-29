// Example for a host that already knows the topic. Reduce an unambiguous,
// fully visible timeline to a candidate for review. Never infer an event ID
// or an emotion from keywords. Check the claim itself before answering.
import {timeFocus} from "here-evidence-memory/agent";

export function candidateAtTime(question, trace, candidates){
  if(!candidates.length||trace.state!=="ok"||trace.next==="abstain")return [];
  const when=timeFocus(question);
  if(when==="sequence")return []; // A comparison needs several quotes.
  const previous=when==="first"||when==="earlier";
  if(previous&&(trace.next!=="history-only"||trace.omittedForBudget))return [];
  if(!previous&&trace.next==="history-only")return []; // A named date needs a date filter.
  const last=candidates.length-1;
  let index=last;
  if(when==="first")index=0;
  if(when==="earlier"){
    // "Last time" alone cannot identify an event. Here the speaker explicitly
    // marked one earlier occasion and there is a separate later record.
    const marked=candidates.filter(c=>timeFocus(c.text)==="earlier");
    if(marked.length!==1||marked[0].index>=last)return [];
    index=marked[0].index;
  }
  if(candidates.some(c=>c.index!==index&&c.at===candidates[index].at))return [];
  return [index];
}
