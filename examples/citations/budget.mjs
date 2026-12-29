import {measurements} from "../support/features.mjs";

// Optional bounded policy for up to five full turns that already passed a
// review. Overlap is a hint about how far to read, never a truth score.
export function choosePacket(app,review,question,{language,countTokens,maxTokens=384}){
  if(!Number.isSafeInteger(maxTokens)||maxTokens<1)throw Error("Expected a positive token limit");
  if(typeof countTokens!=="function")throw Error("Provide a local tokenizer");
  const pack=maxQuotes=>app.packet(review,{language,format:"history",maxBytes:8192,maxTokens,
    maxQuotes,requireFirst:true,countTokens});
  if(review.reason!=="selected")throw Error("A selected review is required");
  if(!app.isCurrent(review))return pack(1);
  if(review.evidence.length>5)throw Error("Review no more than five candidates");
  if(review.evidence.some(row=>row.factKey))return pack(5);
  // Pass the search question from the host, never a model-supplied rewrite.
  return pack(depth(question,review));
}

function depth(question,review){
  const scores=review.evidence.map(row=>{
    const [words,,,pairs]=measurements(question,[row.text]);
    return words+0.3*pairs;
  });
  const peak=Math.max(0,...scores);
  let count=2;
  for(let i=2;i<scores.length;i++)if(scores[i]>0&&3*scores[i]>=peak)count=i+1;
  return count;
}
