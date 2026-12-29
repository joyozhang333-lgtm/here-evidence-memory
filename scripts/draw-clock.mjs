// Original vector drawing for the workbench story. No font or remote dependency.
import {writeFileSync} from "node:fs";
const run=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join("");
const n=x=>Math.round(x*100)/100;
const rad=t=>t*Math.PI/180;
const point=(r,t)=>n(r*Math.sin(rad(t)))+" "+n(-r*Math.cos(rad(t)));
let seed=323;
function rnd(){seed=seed*16807%2147483647;return seed/2147483647;}
function ground(x,y,w,h,count){
  return `<g transform="translate(${x} ${y})" opacity=".61" stroke="#876848" stroke-linecap="round">`+run(count,()=>{
    const dy=(rnd()-.5)*h, l=Math.sqrt(1-4*dy*dy/h/h)*w;
    let dx=(rnd()-.5)*l;
    return `<path stroke-width="${n(.18+rnd()*.75)}" d="M${n(dx)} ${n(dy)}l${n((l*.5-dx)*rnd()*.56)} ${n(rnd()*.6-.32)}"/>`;
  })+"</g>";
}
const gear=(x,y,r,t)=>`<g transform="translate(${x} ${y}) rotate(${t}) scale(${r/20})">
<path transform="translate(.4 1.5)" fill="#997957" d="M${point(17,-4)}${run(16,i=>"L"+point(21,i*22.5-4)+" "+point(21,i*22.5+4)+" "+point(17,i*22.5+4)+" "+point(17,i*22.5+18.5))}z"/>
<path fill="#e4c797" d="M${point(17,-4)}${run(16,i=>"L"+point(21,i*22.5-4)+" "+point(21,i*22.5+4)+" "+point(17,i*22.5+4)+" "+point(17,i*22.5+18.5))}z"/>
<circle r="13.5" fill="url(#hatch)"/><circle r="11" fill="#f9f5ed"/>
${run(5,i=>`<path stroke-width="2.4" stroke="#a58050" d="M0 0L${point(12,i*72)}"/>`)}
<circle r="5" fill="#d8bc91"/><circle r="2.2" fill="#fff8e9"/></g>`;
const drawing=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 232" fill="none">
<title>交回的钥匙和修好的闹钟 · The keys and the clock</title>
<defs>
  <pattern id="hatch" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(27)"><path d="M0 0V3" stroke="#6e5136" stroke-width=".75"/></pattern>
  <pattern id="mesh" width="4" height="4" patternUnits="userSpaceOnUse"><path d="M0 4 4 0M-1 1 1-1M3 5 5 3M0 0l4 4" stroke="#63462a" stroke-width=".36"/></pattern>
  <pattern id="grain" patternUnits="userSpaceOnUse" width="46" height="43">${run(72,()=>`<circle fill="#6b5236" opacity="${n(rnd()*.44)}" cx="${n(rnd()*46)}" cy="${n(rnd()*43)}" r="${n(rnd()*.63)}"/>`)}</pattern>
  <linearGradient id="shell" x1=".1" x2=".78" y1="0" y2=".95"><stop stop-color="#f3e6d2"/><stop offset=".3" stop-color="#e3cca8"/><stop offset=".49" stop-color="#fff6e4"/><stop offset=".73" stop-color="#d6b280"/><stop offset=".96" stop-color="#91734f"/></linearGradient>
  <linearGradient id="bell" x1="0" x2="1" y1="0" y2=".12"><stop stop-color="#ab875a"/><stop offset=".3" stop-color="#f6e4c3"/><stop offset=".54" stop-color="#dfc298"/><stop offset=".86" stop-color="#987451"/><stop offset="1" stop-color="#a98865"/></linearGradient>
  <radialGradient id="face" cx=".38" cy=".57" r=".64"><stop offset=".58" stop-color="#faf6ed"/><stop offset=".9" stop-color="#f3e7d4"/><stop offset="1" stop-color="#d3b791"/></radialGradient>
  <g id="topbell" stroke-width=".95" stroke-linecap="round">
    <path d="M-2.9 14V-27h5.7v41" fill="url(#bell)"/>
    <path d="M-4-28h8v6h-8zM-3-29h6" fill="url(#shell)"/>
    <path d="M-28 0Q-24-22 0-23Q25-22 28 0Z" fill="url(#bell)"/>
    <path d="M-27-1Q-24-17-9-20Q-23-13-22-1M1-22Q21-20 27-1H12Q14-16 1-22" fill="url(#hatch)" stroke="none"/>
    <path d="M-21-4Q-17-18-4-21M-17-5Q-14-18-1-21" stroke="#fff4dd" stroke-width="1.5"/>
    <path d="M8-21Q22-16 24-1M12-19Q22-13 26-2M5-21Q21-11 21-1M-23-2q22 2 46 0" stroke-width=".5"/>
    <ellipse rx="29" ry="4" cy="1" fill="#826342"/>
    <path d="M-30-1Q0 3 30-1v4Q0 7-30 3Z" fill="url(#shell)"/>
    <path d="M-27 .8Q0 4 27 .8" stroke="#fff5df" stroke-width="1.5"/>
  </g>
  <g id="leg"><path d="M-8 0 L5 1 3 19 Q2 22-3 19Z" fill="url(#bell)"/><path d="M0 2v16M2 4v12" stroke-width=".6"/><ellipse cy="21" rx="4" ry="1.3" fill="#856342"/></g>
  <g id="key">
   <path fill-rule="evenodd" d="M-3 7V-6H79V-9H85V-5H100V-7H105V-4H123V14H117V9H111V15H104V8H98V4H-4Z" fill="url(#bell)"/>
   <path d="M-3-6H121V-1H-3ZM-1 0H120M109 6v6M116 5v3M108 2h12M98 2h-8" fill="#e6ce9e" stroke-width=".65"/>
   <path d="M-3-4H118" stroke="#fff1cd" stroke-width="1.6"/>
   <path fill-rule="evenodd" d="M-3 8C-8 8-8 19-25 19C-42 19-54 8-54-3C-54-16-40-25-25-25C-13-25-10-15-5-12L1-11V8ZM-45-3C-45 6-35 11-26 11C-17 11-13 6-13-3C-13-10-19-16-27-16Q-45-16-45-3Z" fill="url(#shell)"/>
   <path d="M-50-6C-46-24-22-26-12-14M-51 0C-48 11-26 21-15 12M-10 2C-11 10-15 13-20 14" stroke-width=".85"/>
   <path d="M-45-10Q-28-25-15-12" stroke="#fffae7" stroke-width="2"/>
   <path d="M1-9h6v16H1ZM9-7h3V6H9ZM13-8h3V7h-3ZM82-8h3V5h-3Z" fill="url(#shell)"/>
   <path d="M18 1H81M18 2.7H81M86 2h12" stroke-width=".4"/>
  </g>
</defs>
<g stroke="#71553b" stroke-width="1.15" stroke-linejoin="round" stroke-linecap="round">
  ${ground(252,200,435,15,99)}
  ${ground(293,201,225,13,94)}
  ${ground(151,211,235,10,40)}
  <path d="M16 199l58-1m-36 6 54 1m-39-11 55-.5m242 5 88 1m-53-6 76 1m-54 10h29m-412 9 102 1" stroke-width=".58" opacity=".7"/>
  <g transform="translate(288 117) rotate(5)">
    <use href="#leg" transform="translate(-35 65) rotate(25)"/>
    <use href="#leg" transform="translate(40 59) rotate(-26)"/>
    <path d="M-20-76q0-28 19-28 20 0 20 29" stroke-width="4"/>
    <path d="M-20-76q0-28 19-28 20 0 20 29" stroke="#ecd4af" stroke-width="1.5"/>
    <path d="M-1-68V-90" stroke-width="3.3"/>
    <path d="M-10-94Q-1-97 9-94v5q-10 3-19 0z" fill="url(#bell)"/>
    <use href="#topbell" transform="translate(-46 -68) rotate(-31)"/>
    <use href="#topbell" transform="translate(47 -68) rotate(31)"/>
    <circle cx="7" cy="1" r="77" fill="url(#shell)"/>
    <path d="M15-75C104-67 108 64 18 77Q94 36 70-31Z" fill="url(#mesh)" stroke="none"/>
    <circle cx="0" r="77.5" fill="url(#shell)" stroke-width="1.4"/>
    <path d="M-76 8A77 77 0 0 0 77 0L66-1A66 66 0 0 1-66 7Z" fill="url(#hatch)" stroke="none"/>
    <circle r="74.5" stroke-width=".65"/><circle r="72" stroke="#fff4d7"/><circle r="70" stroke-width="2.3" stroke="#775839"/>
    <circle r="68" fill="url(#face)"/><circle r="66" fill="url(#grain)" stroke-width=".5"/>
    <circle r="62" stroke-width=".54"/><circle r="56" stroke-width=".42"/>
    ${run(60,i=>`<path d="M${point(61.5,i*6)}L${point(i%5?58.6:55.6,i*6)}" stroke-width="${i%5?.78:1.95}"/>`)}
    <g fill="#53402e" stroke="none" text-anchor="middle" font-family="Georgia,serif" font-size="16.5">
      ${run(12,i=>`<text x="${n(Math.sin(rad(i*30))*45.5)}" y="${n(-Math.cos(rad(i*30))*45.5+5.9)}">${i||12}</text>`)}
    </g>
    <circle r="9" cy="25" stroke-width=".65"/>
    <g transform="translate(0 25)">${run(12,i=>`<path d="M${point(8.6,i*30)}L${point(7,i*30)}" stroke-width=".7"/>`)}<path d="M-2 1 6-4"/></g>
    <g fill="#60452d" stroke="#513c2a" stroke-width=".8">
      <path d="M-2 8V-18Q-7-25 0-35Q7-25 2-18V8Z" transform="rotate(-60)"/>
      <path d="M-1 9V-28Q-6-36 0-49Q6-36 1-28V9Z" transform="rotate(48)"/>
      <path d="M-13-10 37 32" fill="none" stroke-width=".79"/>
      <circle r="4.8" fill="url(#shell)"/><circle r="1.8"/>
    </g>
    <path stroke="#fffaf0" d="M-70-19Q-57-59-20-70" stroke-width="2.3"/>
  </g>
  <g transform="translate(129 182) rotate(8) scale(1.03 .78)">
    <path d="M-80 26q-34-73 24-56c28 8 20 43 19 48" stroke-width="3.2" stroke="#957b5b"/>
    <path d="M-80 26q-34-73 24-56c28 8 20 43 19 48" stroke-width="1.3" stroke="#f6e3c2"/>
    <g transform="translate(-62 31) rotate(-25) scale(.82 1.1)">
      <path d="M-22-12H6L21 0V15L6 26H-22Z" fill="#e6d7bd"/>
      <circle cx="10" cy="7" r="3.1" fill="#a28561"/>
      <path d="M-18 16q7-22 9-5t3-6q6 2 4 8l6-2m-21 9 19-4" stroke-width=".8"/>
    </g>
    <use href="#key" transform="translate(0 3)"/>
    <use href="#key"/>
    <path d="M-38 2Q-32 19-48 25" stroke-width="4" stroke="#785a3a"/>
    <path d="M-38 2Q-32 19-48 25" stroke-width="1.6" stroke="#ebd2ac"/>
  </g>
  ${gear(381,201,12,-13)}
  ${gear(403,202,6,5)}
  <path d="M80 205h42m141 6h98m12 4h39M29 210h28m73 9h96" stroke-width=".55" opacity=".66"/>
</g></svg>`;
writeFileSync("site/workbench.svg",drawing+"\n");
