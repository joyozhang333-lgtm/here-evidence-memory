// Fixed fictional history only. No chat text is supplied by the page.
import {createAgentMemory} from "./agent.js";
import {openStory} from "./workbench.js";
let current;
self.onmessage=({data})=>{
  const start=performance.now();
  const load=data.action==="long";
  if(load)current=openStory(createAgentMemory,data.lang==="zh"?"zh":"en",{
    total:5000,shared:data.shared,collision:data.collision,removed:data.removed
  });
  const {mode,rows,state}=load?current.read():current.edit(data.action);
  self.postMessage({mode,rows,state,ms:Math.ceil(performance.now()-start)});
};
