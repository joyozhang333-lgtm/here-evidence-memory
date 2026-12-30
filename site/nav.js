// The navigation and linked examples remain usable with JS off.
const menu=document.querySelector(".mast .mobile");
if(menu){
  document.addEventListener("click",event=>{
    if(!menu.contains(event.target)||event.target.closest("a"))menu.open=false;
  });
  document.addEventListener("focusin",event=>{
    if(!menu.contains(event.target))menu.open=false;
  });
  document.addEventListener("keydown",event=>{
    if(event.key==="Escape"&&menu.open){
      menu.open=false;
      menu.querySelector("summary").focus();
    }
  });
}
function reveal(){
  const target=document.getElementById(location.hash.slice(1));
  if(!target)return;
  let hidden=false;
  for(let node=target;node;node=node.parentElement){
    if(node instanceof HTMLDetailsElement&&!node.open){
      node.open=true;
      hidden=true;
    }
  }
  if(hidden)target.scrollIntoView();
}
window.addEventListener("hashchange",reveal);
reveal();
