/* PC Liquid Glass light. Decorative layers only: no content capture, no hit-box,
 * layout or scroll change, nothing stored.
 * 1) Edge light: glass rims rest under a top-left light and turn toward a
 *    nearby mouse pointer, brightening as it approaches.
 * 2) Scroll edge: content passing under the floating header dissolves through a
 *    short blur + fade band instead of being cut at the header's edge.
 * 3) Bar backdrop: the glass header and side rail (themes.css) learn what sits
 *    beneath them by hit-testing a small grid of points per bar. Positions and
 *    CSS colors only: no pixel is read.
 *    - data-backdrop="media" (one value for both bars): photo/video cells cover
 *      enough of either bar. The frost strength no longer depends on it
 *      (themes.css, user request 2026-12-06); it lifts secondary header text.
 *    - data-glass-scheme="light"|"dark" (one value for both bars, so they always
 *      match): the mean brightness of the solid CSS backgrounds beneath, with
 *      the glass engine's thresholds (vendor/meapri/liquid-glass.js
 *      adaptToBackdrop: >=0.55 light, <=0.45 dark, else keep the last). */
import {glassPC,glassPreferences} from './web-glass-settings.js?v=webgl10-20261224';
const motion=matchMedia('(prefers-reduced-motion: reduce)'),opaque=matchMedia('(prefers-reduced-transparency: reduce)'),contrast=matchMedia('(forced-colors: active)');
const root=document.documentElement,header=document.querySelector('.viewer-header'),sidebar=document.querySelector('#sidebar');
const rims=document.getElementsByClassName('glass-edge-light'),headerButtons=header?header.getElementsByTagName('button'):[];
// Light direction is the unit vector from a rim toward the light; rest is top-left.
const REST=Object.freeze({x:-.6,y:-.8,a:.6}),REACH=220,EASE=.3,SETTLE=.004;
// Elements that count as photo/video under a bar, playback stages included. Text cards and the page do not.
// (The canvas that draws the lists, web-canvas-stage.js, is the page itself: what lies in it counts.)
const MEDIA='img,video,canvas:not([content]),picture,.thumb,.replay-thumb,.replay-thumb-empty,.media-wrap,.chat-media-visual,.replay-page-stage,.live-stage,.channel-player-stage';
const ENTER=.3,LEAVE=.15,TONE_GAP=120,LIGHT=.55,DARK=.45;
// Sample grids: a wide, short header and a tall, narrow rail.
const bars=[{el:header,cols:12,rows:2},{el:sidebar,cols:2,rows:6}].filter(bar=>bar.el);
// The open rail foot's login time, settings and logout wear the header droplets' rim light (glowme-controls.css).
const RAIL_FOOT='.rail-foot :is(.rail-token,#glassSettingsBtn,.rail-logout)';
const lit=new Map();
let pointer=null,frame=0,edge=null,edgeState='',toneAt=-Infinity,toneTimer=0,toneDirty=true,scheme=null,schemeTheme=null;
const enabled=()=>glassPC.matches&&glassPreferences.value.enabled&&!opaque.matches&&!contrast.matches&&root.classList.contains('pc-layout');
function schedule(){if(!frame)frame=requestAnimationFrame(update);}
// Layout, scroll or content changed: the bar backdrops need a fresh look. Pointer moves do not.
function changed(){toneDirty=true;schedule();}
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
 // The rail draws its rim light on #sidebar::after from the same variables.
 // The mobile toolbar observes inline styles; its hosts keep the CSS rest light.
 const hosts=[...rims,...headerButtons,...(sidebar?[sidebar,...sidebar.querySelectorAll(RAIL_FOOT)]:[])].filter(el=>(pointer&&!motion.matches||lit.has(el))&&!el.closest('.toolbar'));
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
 // The edge sticks right before the header in the same scroller (it takes no room: themes.css), so a
 // trackpad bounce at the page end moves both together; a fixed edge stayed behind while the header moved.
 if(!edge){edge=document.createElement('div');edge.className='pc-scroll-edge';edge.setAttribute('aria-hidden','true');edge.hidden=true;}
 if(edge.nextElementSibling!==header)header.before(edge);
 const top=Math.round((parseFloat(getComputedStyle(header).top)||0)+r.height-1),fade=Math.min(1,y/24);
 const next=`${top}|${fade.toFixed(2)}`;
 if(next!==edgeState){edgeState=next;Object.assign(edge.style,{top:top+'px',opacity:fade.toFixed(2)});}
 edge.hidden=false;
}
// Brightness of a solid CSS background (the engine's Rec. 709 weights), or null
// when it is mostly see-through. A solid layer (a bubble, a card, an overlay)
// hides whatever lies below it.
function brightness(el){
 const bg=getComputedStyle(el).backgroundColor,m=bg.match(/^(rgba?|color)\((?:srgb )?([^)]*)\)$/);
 if(!m)return null;
 const v=m[2].split(/[\s,/]+/).filter(Boolean).map(Number),scale=m[1]==='color'?1:255;
 if((v.length>3?v[3]:1)<.5)return null;
 return (.2126*v[0]+.7152*v[1]+.0722*v[2])/scale;
}
function later(){if(!toneTimer)toneTimer=setTimeout(()=>{toneTimer=0;changed();},TONE_GAP);}
function clear(){
 pass++;
 scheme=null;
 for(const bar of bars){bar.share=null;for(const name of['data-backdrop','data-glass-scheme'])if(bar.el.hasAttribute(name))bar.el.removeAttribute(name);}
}
// One point of one bar's grid: 1 if a photo or video lies under it; a solid background's brightness goes into tally.
function lookAt(bar,r,row,col,tally){
 const x=r.left+(col+.5)*r.width/bar.cols,y=r.top+(row+.5)*r.height/bar.rows;
 if(x<0||y<0||x>=innerWidth||y>=innerHeight)return 0;
 // Only what paints beneath the bar counts; overlays above it (e.g. the rail over the header) do not.
 let beneath=false;
 for(const el of document.elementsFromPoint(x,y)){
  if(bar.el.contains(el)){beneath=true;continue;}
  if(!beneath)continue;
  // The other bar is glass too: look through it.
  if(bars.some(other=>other!==bar&&other.el.contains(el)))continue;
  if(el.closest(MEDIA))return 1;
  const lum=brightness(el);
  if(lum!==null){tally.sum+=lum;tally.count++;return 0;}
  if(el===root)break;
 }
 return 0;
}
// One grid under one bar: its media share, and brightness samples added to tally.
function look(bar,r,tally){
 let media=0;
 for(let row=0;row<bar.rows;row++)for(let col=0;col<bar.cols;col++)media+=lookAt(bar,r,row,col,tally);
 return media/(bar.cols*bar.rows);
}
// Two thresholds keep the frost from flickering while a cell edge crosses the bar
// (each bar's own coverage; the attribute written by apply is shared).
function shared(bar,share){const was=bar.share==='media';bar.share=(was?share>=LEAVE:share>=ENTER)?'media':'page';}
function unseen(bar){for(const name of['data-backdrop','data-glass-scheme'])bar.el.removeAttribute(name);bar.share=null;}
// While a canvas draws the lists (web-canvas-stage.js) they move only when the main thread draws a frame, and a grid of
// 36 hit tests (about 1ms each on a long list) made that frame late: there the grid is looked at between frames, at
// most 2ms at a time, and applied once every point is seen (a change meanwhile waits for the next pass).
let pass=0,passing=false;
function sliced(theme){
 if(passing){toneDirty=true;later();return;}
 passing=true;
 const run=++pass,tally={sum:0,count:0},jobs=[];
 for(const bar of bars){
  const box=bar.el.checkVisibility()?bar.el.getBoundingClientRect():null;
  if(!box||!box.width||!box.height)unseen(bar);else jobs.push({bar,box,media:0,i:0});
 }
 const step=()=>{
  if(run!==pass){passing=false;return;}
  const until=performance.now()+2;
  for(const job of jobs){
   const n=job.bar.cols*job.bar.rows;
   for(;job.i<n;job.i++){
    if(performance.now()>until){setTimeout(step,0);return;}
    job.media+=lookAt(job.bar,job.box,Math.floor(job.i/job.bar.cols),job.i%job.bar.cols,tally);
   }
  }
  passing=false;
  for(const job of jobs)shared(job.bar,job.media/(job.bar.cols*job.bar.rows));
  apply(tally,theme);
 };
 setTimeout(step,0);
}
function backdrop(on){
 if(!header)return;
 const login=document.querySelector('#loginGate');
 const r=on&&(!login||login.classList.contains('hidden'))&&header.checkVisibility()?header.getBoundingClientRect():null;
 if(!r||r.width<12||r.height<2||r.bottom<=0){toneDirty=true;clear();return;}
 // A new palette starts from its own default glass at once, not the last one's.
 const theme=root.dataset.frommTheme||'glow';
 if(theme!==schemeTheme){schemeTheme=theme;scheme=null;for(const {el} of bars)el.removeAttribute('data-glass-scheme');}
 if(!toneDirty)return;
 // Hit tests are cheap but bounded: at most one pass every TONE_GAP ms.
 const now=performance.now();
 if(now-toneAt<TONE_GAP){later();return;}
 toneAt=now;toneDirty=false;
 if(root.classList.contains('canvas-stage')){sliced(theme);return;}
 const tally={sum:0,count:0};
 for(const bar of bars){
  const box=bar.el===header?r:bar.el.checkVisibility()?bar.el.getBoundingClientRect():null;
  if(!box||!box.width||!box.height)unseen(bar);else shared(bar,look(bar,box,tally));
 }
 apply(tally,theme);
}
// The frost and the light or dark glass both bars wear, from one pass over their grids.
function apply(tally,theme){
 const mean=tally.count?tally.sum/tally.count:null,fallback=scheme||(theme==='classic'?'dark':'light');
 scheme=mean===null?fallback:mean>=LIGHT?'light':mean<=DARK?'dark':fallback;
 const frost=bars.some(bar=>bar.share==='media')?'media':'page';
 for(const bar of bars){
  if(!bar.share)continue;
  if(bar.el.getAttribute('data-backdrop')!==frost)bar.el.setAttribute('data-backdrop',frost);
  if(bar.el.getAttribute('data-glass-scheme')!==scheme)bar.el.setAttribute('data-glass-scheme',scheme);
 }
}
function update(){
 frame=0;
 const on=enabled();
 root.classList.toggle('glass-light',on);
 scrollEdge(on);
 backdrop(on);
 if(lights(on))schedule();
}
addEventListener('pointermove',event=>{if(event.pointerType==='touch')return;pointer={x:event.clientX,y:event.clientY};schedule();},{passive:true});
const away=()=>{if(pointer){pointer=null;schedule();}};
root.addEventListener('mouseleave',away);addEventListener('blur',away);
document.addEventListener('mouseout',event=>{if(!event.relatedTarget)away();});
addEventListener('scroll',changed,{passive:true});addEventListener('resize',changed);
document.addEventListener('visibilitychange',changed);
for(const query of[glassPC,motion,opaque,contrast])query.addEventListener('change',changed);
glassPreferences.subscribe(changed);
// Resize callbacks run before paint: the scroll edge follows a header that grows or shrinks
// (a view with a second header row) in the same frame instead of one frame later.
if(typeof ResizeObserver==='function'){const sizes=new ResizeObserver(()=>{scrollEdge(enabled());changed();});for(const {el} of bars)sizes.observe(el);}
new MutationObserver(changed).observe(root,{attributes:true,attributeFilter:['class','data-fromm-theme']});
const login=document.querySelector('#loginGate');if(login)new MutationObserver(changed).observe(login,{attributes:true,attributeFilter:['class']});
// New cards or a switched view can change what sits under the bars without a scroll.
const main=document.querySelector('main');if(main)new MutationObserver(()=>{if(root.classList.contains('glass-light'))later();}).observe(main,{childList:true,subtree:true});
schedule();
