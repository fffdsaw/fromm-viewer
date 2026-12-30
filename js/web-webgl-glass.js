/* PC (user choice, 2026-12-11): the glass that is not on a card is drawn by the liquid-glass
 * library's WebGL engine (vendor/liquid-glass-webgl) when the graphics card draws WebGL
 * (web-webgl-glass-gate.js). Otherwise, and on phones, the Meapri/CSS glass stays.
 *  - The sidebar's moving lens: a clear lens over a picture of the whole sidebar's own rows (menu and
 *    artists, not the page behind the sidebar), with an RGB fringe at its rim.
 *  - scroll-to-top, the chat's latest-message arrow, their settings sample: a clear drop with a fringe;
 *  - the morph menu, the save-result card and their settings samples: a frosted panel with a bending
 *    edge and a fringe; the menu (and its sample) with a thinner edge and one rim, and while it is open
 *    it retakes its picture every 16-100ms, as cheap as that is (`follow`), so what moves under it shows inside at once;
 *  - round controls on the header (and the sidebar's settings button): a lens over the bar's own glass
 *    (its picture, so the control is of a piece with the bar), no fringe;
 *  - the settings dialog and the search/date panel: a frosted sheet without a fringe.
 * Where the header is (web-canvas-stage.js, html.mirror-glass) the round controls over the page are bent by the browser itself
 * with the same light and shade (web-mirror-glass.js): a picture taken by a script always trailed the page while it
 * scrolled (user reports 2026-12-22 to 2026-12-30). The sidebar's glass and the settings samples lie still: they stay here.
 * The glass bends a picture of the page (dom-snapshot): the media server allows CORS (checked on the
 * site, 2026-12-15), so photos and profile pictures are in it; a video shows its poster. (A see-through
 * CSS body was tried in PR #211 and taken back: its white tint hazed the glass over dark media.)
 * Play/download buttons on cards keep their fixed glass: there can be dozens of them.
 * The settings sliders tune all of it (see `look`); 색수차 only where a fringe is drawn. */
import {glassPC,glassPreferences} from './web-glass-settings.js?v=webgl14-20261230';
import {webglGlassAllowed} from './web-webgl-glass-gate.js?v=webgl14-20261230';
import {mountLensGlass} from '../vendor/liquid-glass-webgl/lens-glass.js?v=webgl14-20261230';
import {mountMirrorLens,seesPage} from './web-mirror-glass.js?v=webgl14-20261230';
import {mountCardGlass,CARD_OPTICS,CARD_DARK} from '../vendor/liquid-glass-webgl/card-glass.js?v=webgl14-20261230';

const opaque=matchMedia('(prefers-reduced-transparency: reduce)'),contrast=matchMedia('(forced-colors: active)');
const DROP='#scrollTopBtn,#conversationNew,.glass-preview-lens';
const PANEL='.save-result-card,.morph-menu-skin,.glass-preview-menu,.glass-preview-card';
// The PC menu and its settings sample: one pane of glass (user report 2026-12-20: it read as glass in a frame).
const MENU='.morph-menu-skin,.glass-preview-menu';
// Dark menu rim: one soft white line (the panel's white border and black outline drew two).
const MENU_DARK={...CARD_DARK,borderAlpha:.22,outlineAlpha:0};
const CARD_BUTTONS='.card-download,.replay-download,.replay-play,.chat-media-download,.chat-sound-download,.chat-audio-play,.dl,.vote-image-save,.small-player-button,.glass-switch-thumb';
const dark=()=>document.documentElement.dataset.frommTheme==='classic';
let failed=false;
// Menus that retake their picture on a timer while open (`follow`): for tests, it must reach 0 once they close.
const following=new Set();
const controlsOnly=()=>{try{return localStorage.getItem('fromm.webglGlass.v1')==='controls';}catch{return false;}};
export function webglReady(){return !failed&&glassPC.matches&&webglGlassAllowed()&&!controlsOnly()&&!opaque.matches&&!contrast.matches;}

// What the sliders do (defaults: 굴절 34, 두께 28, 흐림 0, 채도 100, 색수차 0, 밝기 28, 광택 0).
// At the defaults each kind looks as in the approved mock-up. Every slider is bounded so that even
// its far end leaves readable glass (user report, 2026-12-11: 굴절 80, 두께 60, 색수차 100%, 밝기 60%
// had turned panels grey and the sidebar lens unreadable): 굴절 and 두께 reach 1.5x their default bend
// at the top, 색수차 doubles the fringe, 밝기 moves a panel's tint by at most 0.15 and frosts a lens by
// at most 0.15. 광택 is an even soft light from the upper left (`sheen`), at most 16% white: turned up as the
// library's own light it drew white lines, a mirrored band and an inner shade along the rim (user choice, 2026-12-22).
const scale=(v,def,max,low)=>v<=def?low+(1-low)*v/def:1+.5*(v-def)/(max-def);
/** Settings > 광택 (0-60) as the engine's sheen: also for the header's glass (web-canvas-stage.js). */
export const sheenOf=specular=>.16*Math.max(0,Math.min(1,specular/60));
function look(kind){
 const p=glassPreferences.value,bend=scale(p.refraction,34,80,.3),thick=scale(p.thickness,28,60,.15),sat=p.saturation/100;
 const fringe=1+p.chromatic/100,bright=Math.max(-1,Math.min(1,(p.opacity-28)/32)),sheen=sheenOf(p.specular);
 if(kind==='panel'||kind==='sheet'||kind==='menu'){
  const sheet=kind==='sheet',menu=kind==='menu';
  return {
   ...(menu?{dark:MENU_DARK}:{}),
   still:true,tint:(sheet?.86:.6)+.15*bright*(sheet&&bright>0?.6:1),blur:(sheet?14:2.5)+p.blur*1.5,
   optics:{...CARD_OPTICS,bendMode:sheet?'radial':'edge',refraction:(sheet?1:1.2)*bend,bevel:menu?thick*.4:thick,dispersion:sheet?0:.6*fringe,saturation:1.5*sat,light:0,sheen},
  };
 }
 return {
  refract:37*bend,bevel:thick,magnify:.12,dispersion:kind==='plain'?0:.35*fringe,shadow:kind==='plain'?.05:.06,
  frost:Math.max(0,Math.min(.15,bright*.2)),saturation:sat,light:1,sheen,blurCenter:.35+p.blur*.5,blurEdge:2.2+p.blur,
 };
}

function kindOf(el){
 if(el.classList.contains('rail-lens-surface'))return 'rail';
 // Over the PC album (a dialog) this glass would show the bright page under the album's dark veil: the CSS glass there.
 if(el.matches(MENU))return el.closest('.channel-photo-dialog')?null:'menu';
 if(el.matches(PANEL))return 'panel';
 const host=el.parentElement;
 if(!host||!el.matches('.control-glass-surface,.fixed-glass-surface')||host.matches(CARD_BUTTONS))return null;
 // Scroll-to-top also wears a fixed clear face (web-clear-controls.js): one WebGL lens is enough.
 if(host.matches(DROP))return el.matches('.fixed-glass-surface')?'none':'drop';
 if(host.closest('.viewer-header,#sidebar,.chat-match-nav')||host.id==='chatToolsBtn')return 'plain';
 return null;
}
// The glass colour every WebGL surface stands on (not the colour under it: under a photo that is the
// dark placeholder the photo hides).
const headerFill=()=>dark()?'#2a2c30':'#fbfdfc';
// The CSS/Meapri look steps aside (glowme.css: [data-webgl-glass], and [data-webgl-host] on the
// control that carries a face): the WebGL glass draws the body, rim and shadow.
function styleHost(el){
 el.dataset.webglGlass='';
 const owner=el.matches('.control-glass-surface,.fixed-glass-surface')?el.parentElement:null;
 if(owner)owner.dataset.webglHost='';
 const restore=el.style.position;
 if(getComputedStyle(el).position==='static')el.style.position='relative';
 return ()=>{delete el.dataset.webglGlass;if(owner)delete owner.dataset.webglHost;el.style.position=restore;};
}
// The round controls (see the top): they change their glass as the browser's own comes on and goes.
const round=new Set();
const mirrored=(el,kind)=>(kind==='drop'||kind==='plain')&&document.documentElement.classList.contains('mirror-glass')&&!el.closest('#sidebar,dialog')&&seesPage(el);
function lens(el,kind){
 const options={optics:look(kind),press:false,tone:kind==='drop',fill:headerFill(),skip:el.parentElement};
 return mirrored(el,kind)?mountMirrorLens(el,options):mountLensGlass(el,options);
}
document.addEventListener('fromm-mirror-glass',()=>{for(const change of round)change();});
// One WebGL glass on `el`, with the calls the Meapri glass offers (update, destroy, suspend…).
function mount(el,kind){
 const unstyle=styleHost(el);
 let glass=null;
 if(kind==='none')glass={view:{visible:false,dirty:false},update(){},refresh(){},stop(){}};
 else try{
  if(kind==='panel'||kind==='sheet'||kind==='menu')glass=mountCardGlass(el,{...look(kind),fill:headerFill(),follow:el.matches('.morph-menu-skin')?100:0});
  else if(kind!=='rail')glass=lens(el,kind);
  // The sidebar lens magnifies the sidebar's own rows (its scope: the menu and the artist list), over
  // the sidebar's colour. A lens takes no press light: on a small control it filled the lens white.
  // (A drop floats over photos and videos: its icon follows how light the page under it is, glowme.css.)
  else glass=mountLensGlass(el,{optics:look(kind),press:false,fill:headerFill(),scope:el.closest('#sidebar')||el.closest('.glowme-nav'),skip:el.parentElement});
 }catch{glass=null;}
 if(!glass){unstyle();failed=true;return null;}
 if(el.matches('.morph-menu-skin'))following.add(glass);
 const face={
  element:el,kind,get stats(){return glass.stats?{...glass.stats}:null;},filter:true,usesFallback:false,suspended:false,destroyed:false,resolved:Object.freeze({usesFallback:false}),
  update(){if(face.destroyed)return;glass.update(look(kind));},
  destroy(){if(face.destroyed)return;face.destroyed=true;round.delete(change);glass.stop();following.delete(glass);unstyle();},
  suspend(){face.suspended=true;glass.view.visible=false;},
  // The glass hid from the engine when it paused, and its own watcher does not fire again while it stays on screen
  // (scroll-to-top only fades out): shown again here, or it would keep the last picture it drew.
  resume(){face.suspended=false;const r=el.getBoundingClientRect();glass.view.visible=r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth;glass.refresh?.();glass.view.dirty=true;},
  scheduleRegen(){glass.refresh?.();},
  scheduleBuild(){},installFilter(){},rebuild(){face.update();},
  // The menu engine (vendor/meapri) eases the bend in and out while it morphs: the WebGL glass keeps its own.
  configuredRefraction:1,flexRefraction(){},syncToBackdrop(){glass.refresh?.();},
 };
 function change(){if(!!glass.mirror===mirrored(el,kind))return;const next=lens(el,kind);if(!next)return;glass.stop();glass=next;if(face.suspended)glass.view.visible=false;}
 if(kind==='drop'||kind==='plain')round.add(change);
 return face;
}
/** For createGlass (web-glass-material.js): the WebGL glass for `el`, or null for the Meapri one. */
export function webglGlassFor(el){
 if(!webglReady())return null;
 const kind=kindOf(el);
 return kind?mount(el,kind):null;
}

// Glass this file owns: round controls on the header (CSS drops until now), the settings dialog and
// the search/date panel (CSS frost until now).
const own=new Map();let frame=0;
function wantedOwn(){
 const want=new Map();
 if(!webglReady()||!glassPreferences.value.enabled||!document.documentElement.classList.contains('pc-layout'))return want;
 for(const b of document.querySelectorAll('.viewer-header button')){
  if(b.matches(CARD_BUTTONS)||!b.checkVisibility())continue;
  // Layout size, not the drawn box: a held button is squashed (scale 1.04×.88) and was taken for a
  // non-round one, so its lens came off until something else in the header changed (user report
  // 2026-12-15: the refresh button turned opaque after a click until a click elsewhere).
  const w=b.offsetWidth,h=b.offsetHeight,radius=parseFloat(getComputedStyle(b).borderTopLeftRadius)||0;
  if(w>0&&w<64&&Math.abs(w-h)<2&&radius>=h/2-1)want.set(b,'plain');
 }
 const dialog=document.querySelector('#glassSettingsDialog[open]');if(dialog)want.set(dialog,'sheet');
 const tools=document.querySelector('#chatToolsPanel');if(tools?.checkVisibility())want.set(tools,'sheet');
 return want;
}
function syncOwn(){
 frame=0;
 // (As text: glassPreferences hands out a new copy each time, and every change in the header made these buttons' glass anew.)
 const want=wantedOwn(),now=JSON.stringify(glassPreferences.value);
 for(const [el,face]of own)if(want.get(el)!==face.kind||!el.isConnected){face.destroy();own.delete(el);}
 for(const [el,kind]of want){
  const face=own.get(el);
  if(face){if(face.look!==now){face.look=now;face.update();}continue;}
  const next=mount(el,kind);if(!next)return;
  next.look=now;own.set(el,next);
 }
}
function schedule(){if(!frame)frame=requestAnimationFrame(syncOwn);}
glassPreferences.subscribe(schedule);
for(const q of [glassPC,opaque,contrast])q.addEventListener('change',schedule);
addEventListener('fromm-theme-change',()=>{for(const face of own.values())face.destroy();own.clear();schedule();});
addEventListener('resize',schedule,{passive:true});
new MutationObserver(records=>{
 for(const r of records){
  const t=r.target;
  if(t===document.documentElement||t.id==='glassSettingsDialog'||t.id==='chatToolsPanel'||t.closest?.('.viewer-header')&&!t.closest('[data-webgl-glass]')){schedule();return;}
 }
}).observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['class','open','hidden']});
schedule();
window.FrommWebglGlass=Object.freeze({get own(){return [...own.values()].map(f=>f.kind);},get following(){return following.size;},get ready(){return webglReady();},get stats(){return [...own.values()].map(f=>({kind:f.kind,...f.stats}));}});
