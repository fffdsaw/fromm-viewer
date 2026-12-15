'use strict';
// Shared by the header glass measurements: scroll the page under the header (wheel, down then up) and
// report frames, header pictures, how long the header glass took to follow the page, and where the main
// thread spent its time. Numbers only: no page content, address or name.
//   lagMs: for each new header picture, the time since the page first moved without it (a long frame counts
//   whole, which the earlier "stale frames" missed). movingGap*: frame gaps while the page moved.
//   f (scroll-measure): the frame sampler; it also carries layout the frame would do anyway.
async function measureScroll(page,context,{down=80,up=40,step=120,wait=12}={}){
 const box=page.viewportSize()||await page.evaluate(()=>({width:innerWidth,height:innerHeight}));
 await page.mouse.move(Math.round(box.width*.6),Math.round(box.height*.6));
 const cdp=await context.newCDPSession(page);await cdp.send('Profiler.enable');await cdp.send('Profiler.setSamplingInterval',{interval:250});await cdp.send('Profiler.start');
 await page.evaluate(()=>{const card=window.FrommCardGlass?.card;window.__perf={gaps:[],moving:[],lags:[],moved:0,pics:[]};let last=performance.now(),y=scrollY,p=card?.stats.pictures||0,ms=card?.stats.pictureMs||0,since=null;
  const f=t=>{const P=__perf,gap=t-last;P.gaps.push(gap);last=t;const s=card?.stats,movedNow=scrollY!==y;
   if(movedNow){P.moved++;P.moving.push(gap);since??=t-gap;}
   if(s&&s.pictures>p){P.pics.push((s.pictureMs-ms)/(s.pictures-p));if(since!==null){P.lags.push(t-since);since=null;}}
   y=scrollY;if(s){p=s.pictures;ms=s.pictureMs;}if(!P.done)requestAnimationFrame(f);};requestAnimationFrame(f);});
 for(let k=0;k<down;k++){await page.mouse.wheel(0,step);await page.waitForTimeout(wait);}
 await page.waitForTimeout(600);
 for(let k=0;k<up;k++){await page.mouse.wheel(0,-step);await page.waitForTimeout(wait);}
 await page.waitForTimeout(1500);
 const perf=await page.evaluate(async()=>{__perf.done=true;const q=(a,f)=>{a=a.slice().sort((x,y)=>x-y);return a.length?+a[Math.min(a.length-1,Math.floor(a.length*f))].toFixed(1):null;};
  const g=__perf.gaps.slice(1),m=__perf.moving,p=__perf.pics,l=__perf.lags;
  const imgs=[...document.querySelectorAll('.gallery-image,.media-wrap img')].filter(i=>i.naturalWidth);
  // The glass's small photo copies (when the glass is on): how many were made, and their memory.
  let small=null;const mod=performance.getEntriesByType('resource').map(e=>e.name).find(n=>/dom-snapshot\.js/.test(n));
  if(mod){try{const s=(await import(mod)).smallCopies?.stats;if(s)small={made:s.made,mb:+(s.bytes/1048576).toFixed(1),off:s.off};}catch{}}
  return {frames:g.length,frameP50:q(g,.5),frameP95:q(g,.95),frameMax:q(g,1),over50ms:g.filter(x=>x>50).length,
   movingFrames:m.length,movingGapP95:q(m,.95),movingGapMax:q(m,1),movingOver50:m.filter(x=>x>50).length,
   pictures:p.length,pictureP50:q(p,.5),pictureP95:q(p,.95),pictureMax:q(p,1),lagP50:q(l,.5),lagP95:q(l,.95),lagMax:q(l,1),
   photos:imgs.length,photosCors:imgs.filter(i=>i.hasAttribute('crossorigin')).length,photoWidthAvg:imgs.length?Math.round(imgs.reduce((a,i)=>a+i.naturalWidth,0)/imgs.length):0,
   headerGlass:!!window.FrommCardGlass?.card,small,dpr:devicePixelRatio};});
 const {profile}=await cdp.send('Profiler.stop');await cdp.detach().catch(()=>{});
 const byId=new Map(profile.nodes.map(n=>[n.id,n])),parent=new Map(),self=new Map(),callers=new Map();for(const n of profile.nodes)for(const c of n.children||[])parent.set(c,n.id);
 const name=f=>`${f.functionName||'(anon)'} ${f.url.split('/').pop().split('?')[0]}:${f.lineNumber+1}`;
 profile.samples.forEach((id,i)=>{const t=profile.timeDeltas[i]||0,n=byId.get(id),f=n.callFrame,k=name(f);self.set(k,(self.get(k)||0)+t);
  // Heavy browser calls with the two functions above them (which glass, which step).
  if(/^(drawImage|texSubImage2D|texImage2D|getImageData|elementsFromPoint|restore|createImageBitmap)$/.test(f.functionName)){let c=f.functionName,at=id;for(let d=0;d<2;d++){at=parent.get(at);if(!at)break;c+=' < '+name(byId.get(at).callFrame);}callers.set(c,(callers.get(c)||0)+t);}});
 const top=m=>[...m.entries()].filter(([k])=>!/^\((idle|program)\)/.test(k)).sort((a,b)=>b[1]-a[1]).slice(0,12).map(([k,t])=>[k,Math.round(t/1000)]);
 return {...perf,mainThreadTopMs:top(self),callersMs:top(callers)};
}
async function renderer(page){return page.evaluate(()=>{const c=document.createElement('canvas').getContext('webgl2'),i=c?.getExtension('WEBGL_debug_renderer_info');return c?String(c.getParameter(i?i.UNMASKED_RENDERER_WEBGL:c.RENDERER)):'none';});}
// The glass's small photo copies off (photos drawn as they are), for a comparison in the same run.
async function smallCopiesOff(page,off){return page.evaluate(async off=>{const mod=performance.getEntriesByType('resource').map(e=>e.name).find(n=>/dom-snapshot\.js/.test(n));if(!mod)return false;const s=(await import(mod)).smallCopies?.stats;if(!s)return false;s.off=off;return true;},off);}
function report(r){
 console.log(`\n== ${r.view} / glass ${r.glass} (${r.renderer}, DPR ${r.dpr})`);
 console.table({frames:r.frames,frameP95:r.frameP95,frameMax:r.frameMax,over50ms:r.over50ms,movingGapP95:r.movingGapP95,movingGapMax:r.movingGapMax,movingOver50:r.movingOver50,pictures:r.pictures,pictureP50:r.pictureP50,pictureP95:r.pictureP95,pictureMax:r.pictureMax,lagP50:r.lagP50,lagP95:r.lagP95,lagMax:r.lagMax,photos:r.photos,photosCors:r.photosCors,photoWidthAvg:r.photoWidthAvg,smallMade:r.small?.made??null,smallMb:r.small?.mb??null});
 console.log('main thread (ms):',JSON.stringify(r.mainThreadTopMs));console.log('callers (ms):',JSON.stringify(r.callersMs));
}
module.exports={measureScroll,renderer,smallCopiesOff,report};
