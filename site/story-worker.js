// Only includes the fictional built-in fixture. No user text is sent to this worker.
import {createAgentMemory} from "./agent.js";
import {runStory} from "./workbench.js";
self.onmessage=({data})=>{
  const start=performance.now();
  const {mode,rows,match}=runStory(createAgentMemory,data==="zh"?"zh":"en",{total:5000});
  self.postMessage({mode,rows,match,ms:Math.ceil(performance.now()-start)});
};
