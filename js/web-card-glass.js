/* PC header as the liquid-glass library's GlassCard (WebGL, vendor/liquid-glass-webgl/card-glass.js):
 * the rim pulls what scrolls behind it towards the centre, a 3px frost, 1.5x saturation and a white
 * tint of 85%, two soft shadows (the library's own values). Without WebGL2, with glass turned off,
 * reduced transparency or forced colours, the CSS frost of the header stays. */
import {glassPC,glassPreferences} from './web-glass-settings.js?v=webgl-20261211';
import {mountCardGlass} from '../vendor/liquid-glass-webgl/card-glass.js?v=webgl-20261211';
/** `fromm.webglGlass.v1` = 'off' keeps the previous glass (CSS header, SVG-era look) instead of the library's WebGL glass. */
export const webglGlassOff=()=>{try{return localStorage.getItem('fromm.webglGlass.v1')==='off';}catch{return false;}};
const opaque=matchMedia('(prefers-reduced-transparency: reduce)'),contrast=matchMedia('(forced-colors: active)');
let card=null,host=null,failed=false,started=false;
function wanted(){
 const header=document.querySelector('.viewer-header');
 return !failed&&header&&typeof IntersectionObserver==='function'&&typeof ResizeObserver==='function'&&!webglGlassOff()&&glassPC.matches&&glassPreferences.value.enabled&&!opaque.matches&&!contrast.matches&&document.documentElement.classList.contains('pc-layout')?header:null;
}
function sync(){
 if(!started)return;
 const next=wanted();
 if(next===host)return;
 card?.stop();card=null;host=null;
 if(!next)return;
 card=mountCardGlass(next);
 if(!card){failed=true;return;}
 host=next;
}
glassPreferences.subscribe(sync);
for(const q of [glassPC,opaque,contrast])q.addEventListener('change',sync);
new MutationObserver(sync).observe(document.documentElement,{attributes:true,attributeFilter:['class']});
// Building the shaders and the first page picture takes a moment on the main thread: start once the
// page's own start-up (first render, scroll restore) is done.
const start=()=>{if(started)return;started=true;sync();};
const idle=()=>typeof requestIdleCallback==='function'?requestIdleCallback(start,{timeout:2000}):setTimeout(start,300);
if(document.readyState==='complete')idle();else addEventListener('load',idle,{once:true});
window.FrommCardGlass={get card(){return card;}};
