/* PC header as the liquid-glass library's GlassCard (WebGL, vendor/liquid-glass-webgl/card-glass.js):
 * the rim pulls what scrolls behind it towards the centre, a 3px frost, 1.5x saturation and a white
 * tint of 85%, two soft shadows (the library's own values). Without WebGL2, with glass turned off,
 * reduced transparency or forced colours, the CSS frost of the header stays. While a canvas draws the lists
 * (web-canvas-stage.js) the header's glass is drawn from that canvas there, and this one steps aside. */
import {glassPC,glassPreferences} from './web-glass-settings.js?v=webgl10-20261224';
import {mountCardGlass} from '../vendor/liquid-glass-webgl/card-glass.js?v=webgl10-20261224';
import {webglGlassAllowed} from './web-webgl-glass-gate.js?v=webgl10-20261224';
const opaque=matchMedia('(prefers-reduced-transparency: reduce)'),contrast=matchMedia('(forced-colors: active)');
let card=null,host=null,failed=false,started=false;
function wanted(){
 const header=document.querySelector('.viewer-header');
 return !failed&&header&&!document.documentElement.classList.contains('canvas-stage')&&webglGlassAllowed()&&glassPC.matches&&glassPreferences.value.enabled&&!opaque.matches&&!contrast.matches&&document.documentElement.classList.contains('pc-layout')?header:null;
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
// `sync`: the list canvas calls it as it comes on, before it puts its own glass on the header. Left to the watcher above,
// this glass went a moment later and took the header's marks with it: the CSS frost came back over the new glass
// (user report 2026-12-22: a dim header with a clear refresh button on it).
window.FrommCardGlass={get card(){return card;},sync};
