import {createAgentMemory} from "./agent.js";
import {encounters,replayEncounter} from "./encounters.js";

const t=(zh,en)=>document.documentElement.lang==="zh-Hans"?zh:en;
const lang=t("zh","en");
const select=(list,active)=>list.forEach((node,index)=>node.setAttribute("aria-pressed",String(index===active)));
const motion=matchMedia("(prefers-reduced-motion: reduce)");

function applications(){
  const buttons=[...document.querySelectorAll("[data-scene]")];
  const panes=[...document.querySelectorAll("[data-pane]")];
  function show(index){
    select(buttons,index);
    panes.forEach((el,i)=>{el.hidden=i!==index});
  }
  for(const [i,pane] of panes.entries()){
    const item=encounters.find(c=>c.id===pane.dataset.pane);
    const example=item[lang];
    const forget=pane.querySelector("[data-withdraw]");
    const quote=pane.querySelector("li:nth-child(2)");
    const action=pane.querySelector(".sample-reply");
    const info=pane.querySelector(".reason");
    const buttonText=forget.textContent;
    const update=remove=>{
      const {rows,current}=replayEncounter(createAgentMemory,item,lang,remove);
      if(rows.length!==(remove?1:2)||current===remove)throw Error("Outdated selection");
      quote.classList.toggle("removed",remove);
      quote.querySelector("blockquote").textContent=remove?t("这条记忆已撤回","Quote removed"):rows[1].text;
      forget.textContent=remove?t("还原示例","Reset example"):buttonText;
      forget.setAttribute("aria-pressed",String(remove));
      action.textContent=current?example.reply:example.fallback;
      info.textContent=current?example.detail:
        t("已撤回第二句，旧查询失效。现在只用第一句和今天的消息。","Second quote removed. The previous lookup expired. Only the first quote and today’s message remain.");
      if(!motion.matches&&action.animate)action.animate([{opacity:.3,transform:"translateY(5px)"},{opacity:1,transform:"none"}],{duration:260,easing:"ease-out"});
    };
    // A reset starts a fresh fictional store. Deleted user data would need
    // a new, explicitly consented write in a real application.
    forget.addEventListener("click",()=>update(forget.getAttribute("aria-pressed")!=="true"));
    forget.hidden=false;
    buttons[i].addEventListener("click",()=>show(i));
  }
  const group=document.querySelector(".scene-toggle");
  group.hidden=false;
  show(0);
  function focusCase(){
    const index=panes.findIndex(el=>"#"+el.id===location.hash);
    if(index!==-1){
      show(index);
      group.scrollIntoView({block:"start"});
    }
  }
  window.addEventListener("hashchange",focusCase);
  window.addEventListener("pageshow",event=>{if(!event.persisted)focusCase()},{once:true});
  focusCase();
}

// One point per fictional record. The three emphasized positions correspond
// to the February, June and October entries in storyRows(lang, 5000).
// Geometry illustrates the steps; it is not an embedding or a live timing.
function plot(canvas){
  const ctx=canvas.getContext?.("2d");
  if(!ctx||!window.IntersectionObserver||!window.ResizeObserver)return ()=>{};
  const pi=Math.PI, sin=Math.sin,cos=Math.cos;
  const COUNT=5000, marks=[0,2500,4999];
  const targets=new Float32Array(COUNT*4);
  const origin=targets.slice(),display=targets.slice();
  const scale=2;
  const side=540,high=400;
  const sprite=document.createElement("canvas");
  sprite.width=sprite.height=64;
  const pen=sprite.getContext("2d");
  const light=pen.createRadialGradient(32,32,0,32,32,32);
  for(const [k,v] of [[0,"#fff"],[.07,"#a6d7ff"],[.18,"#4b9bffdc"],[.4,"#2266ff70"],[1,"#1466ff00"]])light.addColorStop(k,v);
  pen.fillStyle=light;pen.fillRect(0,0,64,64);
  // Project each of the layouts once. A transition only interpolates
  // their projected positions, depth, and light. No idle animation loop.
  const geometries=Array.from({length:4},(_,step)=>{
    const values=targets.slice();
    for(let i=0;i<COUNT;i++){
      const j=i*4,l=i/4999;
      let x,y,z,w;
      if(step===0){
        const a=2*pi*(i%200)/200, v=(Math.floor(i/200)-12)/12;
        const X=(166+52*v)*cos(a)+14*sin(2*a+.28*v);
        const Y=(99+44*v)*sin(a)+27*cos(3*a+1.1*v)+4*sin(a*2);
        x=X*.957+Y*.29;
        y=Y*.957-X*.29;
        z=sin(a-.28)*.46+cos(a*3+v+.6)*.34+v*.22;
        w=.93;
      }else if(step===1){
        const g=i%125/124,depth=(Math.floor(i/125)-19.5)/19.5;
        x=(g-.5)*460+depth*14;
        y=51*sin(g*2*pi+.7)+depth*(57+23*cos(g*4*pi))+Math.cos(g*3*pi)*depth*18;
        z=cos(g*4.9+2)*.56+depth*.42;
        w=.54;
      }else{
        const group=Math.min(2,Math.floor(l*3)),col=group-1;
        const ix=i-[0,1667,3333][group],tx=ix%34/33-.5,ty=Math.floor(ix/34)/49-.5;
        const selected=step===2||col===0;
        x=col*(step===3?181:148)+tx*113+ty*16;
        y=ty*193-31*tx+col*-18;
        z=tx*.45+.7*cos(pi*ty)-.08*col;
        w=selected?.8:.13;
      }
      values[j]=270+x;values[j+1]=196+y;
      values[j+2]=Math.min(.98,Math.max(.05,w*(.67+z*.49)));
      values[j+3]=Math.max(.95,1.85+z*.68);
    }
    return values;
  });
  const stops=[
    [[132,275],[232,102],[427,191]],
    [[80,222],[270,164],[460,193]],
    [[122,213],[270,195],[418,177]],
    [[89,213],[270,195],[451,177]]
  ];
  for(const [k,p] of stops.entries())marks.forEach((id,i)=>{
    geometries[k].set([...p[i],1,2.7],id*4);
  });
  let visible=false,stage=0,started=0,frame=0,last=0,first=true;
  const color=t(["修表铺","钥匙","闹钟"],["Shop","Keys","Clock"]);
  const dotColors=Array.from({length:13},(_,i)=>"rgb("+(93+i*10)+" "+(144+i*8)+" 255)");
  const at=i=>[display[marks[i]*4],display[marks[i]*4+1]];
  function draw(now=performance.now(),instant=false){
    frame=0;
    if(!visible)return;
    if(!instant&&!motion.matches&&now-last<28){
      frame=requestAnimationFrame(time=>draw(time));return;
    }
    last=now;
    const t=instant||motion.matches?1:Math.min(1,Math.max(0,(now-started)/1150));
    const fade=1-Math.pow(1-t,4);
    ctx.setTransform(canvas.width/side,0,0,canvas.height/high,0,0);
    ctx.clearRect(0,0,side,high);
    ctx.globalCompositeOperation="lighter";
    for(let i=0;i<COUNT;i++){
      const j=i*4;
      const phase=Math.min(1,Math.max(0,(t-.21*(i%100)/99)/.79));
      const ease=1-(1-phase)**4;
      for(let d=j;d<j+4;d++)display[d]=origin[d]+(targets[d]-origin[d])*ease;
      const size=display[j+3];
      const a=display[j+2];
      ctx.globalAlpha=a;
      ctx.fillStyle=dotColors[Math.floor(a*12)];
      const ripple=t===1?0:9*sin(phase*pi*2)*(1-phase);
      const cx=display[j],cy=display[j+1]+ripple;
      if(size>=2.15){
        ctx.beginPath();ctx.arc(cx,cy,size*.55,0,2*pi);ctx.fill();
      }else ctx.fillRect(cx,cy,size,size);
    }
    ctx.globalCompositeOperation="source-over";
    if(stage>0){
      ctx.globalAlpha=fade;
      for(let index of [0,2]){
        const [jx,jy]=at(1),[x,y]=at(index);
        ctx.strokeStyle=stage===3?"#405277":"#85b4ff";
        ctx.lineWidth=stage===3?1:1.6;
        ctx.setLineDash(stage===3?[4,7]:[]);
        ctx.beginPath();ctx.moveTo(jx,jy);
        ctx.quadraticCurveTo((jx+x)/2,(jy+y)/2-74,x,y);ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    for(const i of [0,1,2]){
      const [x,y]=at(i);
      const active=stage!==3||i===1;
      ctx.globalAlpha=active?1:.45;
      if(active){
        ctx.drawImage(sprite,x-41,y-41,82,82);
        ctx.fillStyle="#f7fbff";ctx.beginPath();ctx.arc(x,y,3.5,0,pi*2);ctx.fill();
      }
      ctx.strokeStyle=active?"#bddcff":"#657492";
      ctx.lineWidth=1.25;
      ctx.beginPath();ctx.arc(x,y,12,0,pi*2);ctx.stroke();
      if(!active){
        ctx.beginPath();ctx.moveTo(x-4,y-4);ctx.lineTo(x+4,y+4);
        ctx.moveTo(x-4,y+4);ctx.lineTo(x+4,y-4);ctx.stroke();
      }
      if(stage>0&&fade>.6&&active){
        ctx.globalAlpha=fade;
        ctx.font="500 16px -apple-system, BlinkMacSystemFont, sans-serif";
        ctx.textAlign="center";ctx.textBaseline="middle";
        const s=color[i],width=ctx.measureText(s).width+18;
        ctx.fillStyle="#08132de8";
        ctx.fillRect(x-width*.5,y+21,width,28);
        ctx.strokeStyle="#385889";ctx.lineWidth=1;ctx.strokeRect(x-width*.5,y+21,width,28);
        ctx.fillStyle="#eff5ff";ctx.fillText(s,x,y+35);
      }
    }
    ctx.globalAlpha=1;
    if(t<1)frame=requestAnimationFrame(time=>draw(time));
  }
  function change(step,instant=false){
    if(frame)cancelAnimationFrame(frame);
    origin.set(display);targets.set(geometries[step]);stage=step;
    if(first){
      origin.set(geometries[1]);
      first=false;
    }
    started=performance.now();last=0;
    if(visible)draw(started,instant);
  }
  canvas.nextElementSibling.setAttribute("hidden","");
  new IntersectionObserver(entries=>{
    visible=entries.at(-1).isIntersecting;
    if(visible)change(stage,!first);
    else if(frame){cancelAnimationFrame(frame);frame=0}
  },{threshold:.03}).observe(canvas);
  new ResizeObserver(()=>{
    const ratio=Math.min(scale,Math.max(1,window.devicePixelRatio||1));
    const width=Math.max(1,Math.round(canvas.clientWidth*ratio));
    if(width===canvas.width)return;
    canvas.width=width;canvas.height=Math.round(width*high/side);
    if(visible&&!frame)change(stage,true);
  }).observe(canvas);
  motion.addEventListener?.("change",()=>{if(visible)change(stage,true)});
  return s=>{if(visible)change(s);else stage=s};
}

function instrument(){
  const field=document.querySelector(".scope");
  const buttons=[...document.querySelectorAll("[data-stage]")];
  const pages=[...document.querySelectorAll(".stage-text>div")];
  const next=document.querySelector("[data-next-stage]");
  const paint=plot(field.querySelector("canvas"));
  let active=0;
  function set(index){
    active=index;
    select(buttons,index);
    pages.forEach((p,i)=>{p.hidden=index!==i});
    field.querySelector("[data-field-count]").textContent=pages[index].dataset.count;
    field.querySelector("[data-field-note]").textContent=pages[index].dataset.note;
    next.firstChild.nodeValue=index===pages.length-1?t("重新查看 ","Start again "):t("下一步 ","Next ");
    paint(index);
  }
  buttons.forEach((b,i)=>b.addEventListener("click",()=>set(i)));
  next.addEventListener("click",()=>set((active+1)%pages.length));
  document.querySelector(".stage-tabs").hidden=false;
  next.hidden=false;
  set(0);
}
applications();
instrument();
