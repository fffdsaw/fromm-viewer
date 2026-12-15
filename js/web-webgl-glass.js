/* PC (user choice, 2026-12-11): the glass that is not on a card is drawn by the liquid-glass
 * library's WebGL engine (vendor/liquid-glass-webgl) when the graphics card draws WebGL
 * (web-webgl-glass-gate.js). Otherwise, and on phones, the Meapri/CSS glass stays.
 *  - The sidebar's moving lens: a clear lens over a picture of the sidebar's own rows (not of the page
 *    behind the sidebar), with an RGB fringe at its rim.
 *  - Everything else is see-through (user choice after the first release, 2026-12-11): WebGL draws
 *    the rim, its bend, fringe and shadow, and the body is left open for the browser's backdrop blur
 *    and a tint (glowme.css [data-webgl-see]). A WebGL picture of the page cannot hold the media
 *    server's photos (no CORS), so a lens over them came out black.
 *     · scroll-to-top, the chat's latest-message arrow, their settings sample: a light clear drop
 *       with a fringe;
 *     · the morph menu, the save-result card and their settings samples: a frosted panel with a
 *       bending edge and a fringe;
 *     · round controls on the header (and the sidebar's settings button): a faint rim on the bar's
 *       own glass, no fringe;
 *     · the settings dialog and the search/date panel: a frosted sheet without a fringe.
 * Play/download buttons on cards keep their fixed glass: there can be dozens of them.
 * The settings sliders tune all of it (see `look`); 색수차 only where a fringe is drawn. */
import {glassPC,glassPreferences} from './web-glass-settings.js?v=webgl3-20261211';
import {webglGlassAllowed} from './web-webgl-glass-gate.js?v=webgl3-20261211';
import {mountLensGlass} from '../vendor/liquid-glass-webgl/lens-glass.js?v=webgl3-20261211';
import {mountCardGlass,CARD_OPTICS} from '../vendor/liquid-glass-webgl/card-glass.js?v=webgl3-20261211';

const opaque=matchMedia('(prefers-reduced-transparency: reduce)'),contrast=matchMedia('(forced-colors: active)');
const DROP='#scrollTopBtn,#conversationNew,.glass-preview-lens';
const PANEL='.save-result-card,.morph-menu-skin,.glass-preview-menu,.glass-preview-card';
const CARD_BUTTONS='.card-download,.replay-download,.replay-play,.chat-media-download,.chat-sound-download,.chat-audio-play,.dl,.vote-image-save,.small-player-button,.glass-switch-thumb';
const dark=()=>document.documentElement.dataset.frommTheme==='classic';
let failed=false;
const controlsOnly=()=>{try{return localStorage.getItem('fromm.webglGlass.v1')==='controls';}catch{return false;}};
export function webglReady(){return !failed&&glassPC.matches&&webglGlassAllowed()&&!controlsOnly()&&!opaque.matches&&!contrast.matches;}

// What the sliders do (defaults: 굴절 34, 두께 28, 흐림 0, 채도 100, 색수차 0, 밝기 28, 광택 0).
// At the defaults each kind looks as in the approved mock-up. Every slider is bounded so that even
// its far end leaves readable glass (user report, 2026-12-11: 굴절 80, 두께 60, 색수차 100%, 밝기 60%
// had turned panels grey and the sidebar lens unreadable): 굴절 and 두께 reach 1.5x their default bend
// at the top, 색수차 doubles the fringe, 밝기 moves the tint within a see-through range.
const scale=(v,def,max,low)=>v<=def?low+(1-low)*v/def:1+.5*(v-def)/(max-def);
function look(kind){
 const p=glassPreferences.value,bend=scale(p.refraction,34,80,.3),thick=scale(p.thickness,28,60,.15),sat=p.saturation/100;
 const fringe=1+p.chromatic/100,bright=Math.max(-1,Math.min(1,(p.opacity-28)/32)),shine=p.specular;
 // The body of every kind but the sidebar lens is open (see-through): the browser's backdrop blur and
 // this tint fill it, as photos from the media server cannot be drawn into a WebGL picture.
 const css={
  drop:{tint:.3+.15*bright,blur:4+p.blur*2},plain:{tint:.12+.1*bright,blur:0},
  panel:{tint:.6+.2*bright,blur:14+p.blur*3},sheet:{tint:.72+.18*bright,blur:24+p.blur*3},
 }[kind];
 if(css)css.sat=1.4*sat;
 if(kind==='panel'||kind==='sheet'){
  const sheet=kind==='sheet';
  return {css,see:true,
   still:true,tint:sheet?.86:.6,blur:sheet?14:2.5,
   optics:{...CARD_OPTICS,bendMode:sheet?'radial':'edge',refraction:(sheet?1:1.2)*bend,bevel:thick,dispersion:sheet?0:.6*fringe,saturation:1.5*sat,light:shine/30},
  };
 }
 return {css,see:kind!=='rail',optics:{
  refract:37*bend,bevel:thick,magnify:.12,dispersion:kind==='plain'?0:.35*fringe,shadow:kind==='plain'?.05:.06,
  frost:Math.max(0,Math.min(.15,bright*.2)),saturation:sat,light:1+shine/40,blurCenter:.35+p.blur*.5,blurEdge:2.2+p.blur,
 }};
}

function kindOf(el){
 if(el.classList.contains('rail-lens-surface'))return 'rail';
 if(el.matches(PANEL))return 'panel';
 const host=el.parentElement;
 if(!host||!el.matches('.control-glass-surface,.fixed-glass-surface')||host.matches(CARD_BUTTONS))return null;
 // Scroll-to-top also wears a fixed clear face (web-clear-controls.js): one WebGL lens is enough.
 if(host.matches(DROP))return el.matches('.fixed-glass-surface')?'none':'drop';
 if(host.closest('.viewer-header,#sidebar,.chat-match-nav')||host.id==='chatToolsBtn')return 'plain';
 return null;
}
// The glass colour every WebGL surface stands on (not the colour under it: over a photo the media
// server serves without CORS that is the dark placeholder the photo hides).
const headerFill=()=>dark()?'#2a2c30':'#fbfdfc';
// The CSS/Meapri look steps aside (glowme.css: [data-webgl-glass], and [data-webgl-host] on the
// control that carries a face): the WebGL glass draws the body, rim and shadow.
function styleHost(el,css){
 el.dataset.webglGlass='';
 if(css)el.dataset.webglSee='';
 const owner=el.matches('.control-glass-surface,.fixed-glass-surface')?el.parentElement:null;
 if(owner)owner.dataset.webglHost='';
 const restore=el.style.position;
 if(getComputedStyle(el).position==='static')el.style.position='relative';
 return ()=>{delete el.dataset.webglGlass;delete el.dataset.webglSee;for(const k of ['--webgl-tint','--webgl-blur','--webgl-sat'])el.style.removeProperty(k);if(owner)delete owner.dataset.webglHost;el.style.position=restore;};
}
// One WebGL glass on `el`, with the calls the Meapri glass offers (update, destroy, suspend…).
// The see-through body's CSS backdrop (glowme.css: [data-webgl-see]).
function paintCss(el,css){
 if(!css)return;
 el.style.setProperty('--webgl-tint',css.tint.toFixed(3));el.style.setProperty('--webgl-blur',css.blur+'px');el.style.setProperty('--webgl-sat',css.sat.toFixed(3));
}
function mount(el,kind){
 const first=look(kind);
 const unstyle=styleHost(el,first.css);paintCss(el,first.css);
 let glass=null;
 if(kind==='none')glass={view:{visible:false,dirty:false},update(){},refresh(){},stop(){}};
 else try{
  if(kind==='panel'||kind==='sheet')glass=mountCardGlass(el,{...first,fill:headerFill()});
  // The sidebar lens magnifies the sidebar's own rows (its scope), over the sidebar's colour.
  else glass=mountLensGlass(el,{optics:first.optics,see:first.see,fill:headerFill(),scope:kind==='rail'?el.closest('.glowme-nav')||el.closest('#sidebar'):null,skip:el.parentElement});
 }catch{glass=null;}
 if(!glass){unstyle();failed=true;return null;}
 const face={
  element:el,kind,get stats(){return glass.stats?{...glass.stats}:null;},filter:true,usesFallback:false,suspended:false,destroyed:false,resolved:Object.freeze({usesFallback:false}),
  update(){if(face.destroyed)return;const next=look(kind);paintCss(el,next.css);glass.update(kind==='panel'||kind==='sheet'?next:next.optics);},
  destroy(){if(face.destroyed)return;face.destroyed=true;glass.stop();unstyle();},
  suspend(){face.suspended=true;glass.view.visible=false;},
  resume(){face.suspended=false;glass.refresh?.();glass.view.dirty=true;},
  scheduleRegen(){glass.refresh?.();},
  scheduleBuild(){},installFilter(){},rebuild(){face.update();},
  // The menu engine (vendor/meapri) eases the bend in and out while it morphs: the WebGL glass keeps its own.
  configuredRefraction:1,flexRefraction(){},syncToBackdrop(){glass.refresh?.();},
 };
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
  const r=b.getBoundingClientRect(),radius=parseFloat(getComputedStyle(b).borderTopLeftRadius)||0;
  if(r.width>0&&r.width<64&&Math.abs(r.width-r.height)<2&&radius>=r.height/2-1)want.set(b,'plain');
 }
 const dialog=document.querySelector('#glassSettingsDialog[open]');if(dialog)want.set(dialog,'sheet');
 const tools=document.querySelector('#chatToolsPanel');if(tools?.checkVisibility())want.set(tools,'sheet');
 return want;
}
function syncOwn(){
 frame=0;
 const want=wantedOwn();
 for(const [el,face]of own)if(want.get(el)!==face.kind||!el.isConnected){face.destroy();own.delete(el);}
 for(const [el,kind]of want){
  const face=own.get(el);
  if(face){if(face.look!==glassPreferences.value){face.look=glassPreferences.value;face.update();}continue;}
  const next=mount(el,kind);if(!next)return;
  next.look=glassPreferences.value;own.set(el,next);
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
window.FrommWebglGlass=Object.freeze({get own(){return [...own.values()].map(f=>f.kind);},get ready(){return webglReady();},get stats(){return [...own.values()].map(f=>({kind:f.kind,...f.stats}));}});
