export function createSearchWorker(){
  return new Worker(new URL("./story-worker.js",import.meta.url),{type:"module"});
}
