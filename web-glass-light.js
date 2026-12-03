/* PC Liquid Glass light. Decorative layers only: no content capture, no hit-box,
 * layout or scroll change, nothing stored.
 * 1) Edge light: glass rims rest under a top-left light and turn toward a
 *    nearby mouse pointer, brightening as it approaches.
 * 2) Scroll edge: content passing under the floating header dissolves through a
 *    short blur + fade band instead of being cut at the header's edge. */
import {glassPC,glassPreferences} from './web-glass-settings.js?v=artist-order-drag-20261203';
const motion=matchMedia('(prefers-reduced-motion: reduce)'),opaque=matchMedia('(prefers-reduced-transparency: reduce)'),contrast=matchMedia('(forced-colors: active)');
const root=document.documentElement,header=document.querySelector('.viewer-header');
const rims=document.getElementsByClassName('glass-edge-light'),headerButtons=header?header.getElementsByTagName('button'):[];
// Light direction is the unit vector from a rim toward the light; rest is top-left.
const REST=Object.freeze({x:-.6,y:-.8,a:.6}),REACH=220,EASE=.3,SETTLE=.004;
const lit=new Map();
let pointer=null,frame=0,edge=null,edgeState='';
const enabled=()=>glassPC.matches&&glassPreferences.value.enabled&&!opaque.matches&&!contrast.matches&&root.classList.contains('pc-layout');
function schedule(){if(!frame)frame=requestAnimationFrame(update);}
function write(el,v){el.style.setProperty('--edge-x',v.x.toFixed(3));el.style.setProperty('--edge-y',v.y.toFixed(3));el.style.setProperty('--edge-a',v.a.toFixed(3));}
function rest(el){lit.delete(el);el.style.removeProperty('--edge-x');el.style.removeProperty('--edge-y');el.style.removeProperty('--edge-a');}
function target(r){
 if(!pointer||motion.matches||!r.width||!r.height)return REST;
 const gap=Math.hypot(Math.max(r.left-pointer.x,0,pointer.x-r.right),Math.max(r.top-pointer.y,0,pointer.y-r.bottom)),near=Math.max(0,1-gap/REACH);
 if(!near)return REST;
 const dx=pointer.x-(r.left+r.width/2),dy=pointer.y-(r.top+r.height/2),d=Math.hypot(dx,dy)||1;
 let x=REST.x+(dx/d-REST.x)*near,y=REST.y+(dy/d-REST.y)*near;const n=Math.hypot(x,y);
 if(n<.2){x=dx/d;y=dy/d;}else{x/=n;y/=n;}
 return {x,y,a:REST.a+(1-REST.a)*near};
}
function lights(on){
 if(!on){for(const el of[...lit.keys()])rest(el);return false;}
 if(header&&!header.querySelector(':scope>.glass-edge-light')){
  const span=document.createElement('span');span.className='glass-edge-light';span.setAttribute('aria-hidden','true');header.prepend(span);
 }
 // The mobile toolbar observes inline styles; its hosts keep the CSS rest light.
 const hosts=[...rims,...headerButtons].filter(el=>(pointer&&!motion.matches||lit.has(el))&&!el.closest('.toolbar'));
 const boxes=hosts.map(el=>el.getBoundingClientRect());
 let moving=false;
 hosts.forEach((el,i)=>{
  const goal=target(boxes[i]),from=lit.get(el)||REST;
  const next={x:from.x+(goal.x-from.x)*EASE,y:from.y+(goal.y-from.y)*EASE,a:from.a+(goal.a-from.a)*EASE};
  if(Math.abs(next.x-goal.x)+Math.abs(next.y-goal.y)+Math.abs(next.a-goal.a)<SETTLE){
   if(goal===REST){if(lit.has(el))rest(el);return;}
   Object.assign(next,goal);
  }else moving=true;
  const prev=lit.get(el);
  if(!prev||Math.abs(prev.x-next.x)+Math.abs(prev.y-next.y)+Math.abs(prev.a-next.a)>=.001){lit.set(el,next);write(el,next);}
 });
 for(const el of[...lit.keys()])if(!el.isConnected)lit.delete(el);
 return moving;
}
function scrollEdge(on){
 const login=document.querySelector('#loginGate');
 const r=on&&header&&(!login||login.classList.contains('hidden'))&&header.checkVisibility()?header.getBoundingClientRect():null;
 // Shown only while content actually sits under the header.
 const y=document.scrollingElement?.scrollTop||0,show=!!r&&r.height>0&&r.bottom>0&&y>0;
 if(!show){if(edge&&!edge.hidden){edge.hidden=true;edgeState='';}return;}
 if(!edge){edge=document.createElement('div');edge.className='pc-scroll-edge';edge.setAttribute('aria-hidden','true');edge.hidden=true;document.body.append(edge);}
 const left=Math.max(0,Math.round(r.left-12)),right=Math.min(root.clientWidth,Math.round(r.right+12)),fade=Math.min(1,y/24);
 const next=`${Math.round(r.bottom-1)}|${left}|${right-left}|${fade.toFixed(2)}`;
 if(next!==edgeState){edgeState=next;Object.assign(edge.style,{top:Math.round(r.bottom-1)+'px',left:left+'px',width:right-left+'px',opacity:fade.toFixed(2)});}
 edge.hidden=false;
}
function update(){
 frame=0;
 const on=enabled();
 root.classList.toggle('glass-light',on);
 scrollEdge(on);
 if(lights(on))schedule();
}
addEventListener('pointermove',event=>{if(event.pointerType==='touch')return;pointer={x:event.clientX,y:event.clientY};schedule();},{passive:true});
const away=()=>{if(pointer){pointer=null;schedule();}};
root.addEventListener('mouseleave',away);addEventListener('blur',away);
document.addEventListener('mouseout',event=>{if(!event.relatedTarget)away();});
addEventListener('scroll',schedule,{passive:true});addEventListener('resize',schedule);
document.addEventListener('visibilitychange',schedule);
for(const query of[glassPC,motion,opaque,contrast])query.addEventListener('change',schedule);
glassPreferences.subscribe(schedule);
if(header&&typeof ResizeObserver==='function')new ResizeObserver(schedule).observe(header);
new MutationObserver(schedule).observe(root,{attributes:true,attributeFilter:['class','data-fromm-theme']});
const login=document.querySelector('#loginGate');if(login)new MutationObserver(schedule).observe(login,{attributes:true,attributeFilter:['class']});
schedule();
