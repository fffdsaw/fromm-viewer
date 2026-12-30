'use strict';
// PC, the page drawn and scrolled by the browser as any page is, under the browser's own glass (js/web-canvas-stage.js,
// js/web-mirror-glass.js): user report 2026-12-30, the list hitched as it scrolled for as long as a canvas drew it.
// Synthetic messages and posts only.
//   PLAYWRIGHT_CHANNEL=chrome uses the installed Chrome (this glass needs Chrome 157+)       SITE=<folder> checks another copy of the site
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const {serve,open}=require('./helpers/phase3-fixture.cjs'),{seedCollection}=require('./helpers/collection-fixture.cjs');
const WAY=()=>({glass:FrommCanvasStage.glass,canvas:FrommCanvasStage.on,root:document.documentElement.classList.contains('mirror-glass'),
 stage:document.querySelectorAll('.canvas-stage-view,.canvas-stage-place').length,list:document.querySelector('#timeline').parentElement.classList.contains('main'),
 bar:/url\(.#mirror-glass-\d+.\)/.test((h=>h?getComputedStyle(h).backdropFilter:'')(document.querySelector('.viewer-header>[data-mirror-glass]'))),
 drawn:document.querySelectorAll('.viewer-header>canvas').length});
const GLASS={glass:true,canvas:false,root:true,stage:0,list:true,bar:true,drawn:0},NONE={glass:false,canvas:false,root:false,stage:0,list:true,bar:false,drawn:0};
const wear=async(browser,server,size,way)=>{
 const device={newContext:async options=>{const c=await browser.newContext(options);await c.addInitScript(way=>{localStorage.setItem('fromm.webglGlass.v1','on');if(way)localStorage.setItem('fromm.canvasStage.v1',way);window.__io=window.IntersectionObserver;
  // The engine's drawings, and the pictures read back (a single pixel is the page's colours being looked up).
  window.__made={draws:0,reads:0};const draw=WebGL2RenderingContext.prototype.drawArrays,read=CanvasRenderingContext2D.prototype.getImageData;
  WebGL2RenderingContext.prototype.drawArrays=function(...a){__made.draws++;return draw.apply(this,a);};
  CanvasRenderingContext2D.prototype.getImageData=function(x,y,w,h,...a){if(w*h>4000)__made.reads++;return read.call(this,x,y,w,h,...a);};},way);return c;}};
 return open(device,server.url,size);
};
(async()=>{const server=await serve(process.env.SITE?path.resolve(process.env.SITE):undefined),browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader'],...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{})});
try{
 const {page,context,errors}=await wear(browser,server,{width:1300,height:800},'');
 if(!await page.evaluate(()=>window.FrommCanvasStage?.supported)){console.log(`mirror-glass: unsupported in ${browser.version()}, nothing to check`);return;}

 // 1. The glass is on, no canvas is, and the page's watchers are the browser's own.
 await page.waitForFunction(()=>FrommCanvasStage.glass&&document.querySelector('.viewer-header').hasAttribute('data-glass-ready'));
 assert.deepEqual(await page.evaluate(WAY),GLASS,'the browser\'s glass over a page of its own');
 assert.equal(await page.evaluate(()=>IntersectionObserver===window.__io),true,'the page watches with the browser\'s own watchers');

 // Round it is the page alone (user, 2026-12-30): beside the bar's lower corners, just outside their curve, a column of
 // pixels runs from beside the bar to below it without a step (a straight-cut shadow made square corners there).
 {await page.evaluate(()=>scrollTo(0,640));await page.waitForTimeout(400);
  const bar=await page.evaluate(()=>{const r=document.querySelector('.viewer-header').getBoundingClientRect();return{left:r.left,right:r.right,bottom:r.bottom};});
  for(const x of [bar.left-5,bar.right+4]){const png=await page.screenshot({clip:{x:Math.round(x),y:Math.round(bar.bottom)-30,width:1,height:80}});
   const column=await page.evaluate(async b64=>{const img=new Image();img.src='data:image/png;base64,'+b64;await img.decode();const c=document.createElement('canvas');c.width=img.width;c.height=img.height;const x=c.getContext('2d');x.drawImage(img,0,0);const d=x.getImageData(0,0,1,img.height).data;return Array.from({length:img.height},(_,y)=>d[y*4]+d[y*4+1]+d[y*4+2]);},png.toString('base64'));
   const step=Math.max(...column.slice(1).map((v,i)=>Math.abs(v-column[i])));assert.ok(step<=6,`no straight edge beside the bar's lower corner (a step of ${step} at x ${Math.round(x)})`);
   assert.ok(Math.max(...column)-Math.min(...column)<=30,`no grey band beside the bar (${Math.min(...column)} to ${Math.max(...column)})`);}
  await page.evaluate(()=>scrollTo(0,0));await page.waitForTimeout(200);}

 // 2. The scroll-to-top button's glass is ready before the button first shows, and nothing is drawn or read back for any glass
 // while the page scrolls (it held the page up for 50-200ms each time).
 await seedCollection(page,'channel');
 await page.evaluate(()=>{const p=channelVideoState.pages.get('a').posts;for(let i=0;i<187;i++)p.push({...p[i%13],id:'more'+i,title:'합성 게시물 '+i+(i%3?'':' 두 줄로 이어지는 긴 합성 제목 '.repeat(4)),displayStartAt:1791534600000-(100+i)*60000});renderLiveView();FrommViewState.cancel();scrollTo(0,0);});
 const top=()=>page.evaluate(()=>{const b=document.querySelector('#scrollTopBtn');return {shown:b.classList.contains('visible'),glass:!!b.querySelector('[data-mirror-glass]')};});
 await page.waitForFunction(()=>document.querySelector('#scrollTopBtn [data-mirror-glass]'),null,{timeout:15000});
 assert.deepEqual(await top(),{shown:false,glass:true},'made before it shows');
 await page.waitForFunction(()=>{const now=JSON.stringify(__made),same=window.__was===now;window.__was=now;return same;},null,{polling:1200,timeout:20000});
 const went=await page.evaluate(async()=>{const was={...__made};for(let i=0;i<60;i++){scrollBy(0,60);await new Promise(requestAnimationFrame);}await new Promise(r=>setTimeout(r,400));return {y:scrollY,draws:__made.draws-was.draws,reads:__made.reads-was.reads};});
 assert.ok(went.y>3000,'the page scrolled: '+JSON.stringify(went));assert.deepEqual([went.draws,went.reads],[0,0],'no glass is drawn while the page scrolls: '+JSON.stringify(went));
 assert.deepEqual(await top(),{shown:true,glass:true},'and it is there when the button shows');
 // A change in the header that leaves its buttons as they are does not make their glass again; a slider does.
 const again=await page.evaluate(async()=>{const wait=ms=>new Promise(r=>setTimeout(r,ms)),was=__made.draws;document.querySelector('.viewer-header').append(document.createElement('i'));await wait(500);const same=__made.draws-was;document.querySelector('.viewer-header>i:last-child').remove();FrommGlassSettings.set({refraction:20},{immediate:true});await wait(900);const other=__made.draws-was;FrommGlassSettings.reset();await wait(500);return {same,other};});
 assert.ok(again.same===0&&again.other>0,'made again only for another look: '+JSON.stringify(again));

 // 3. The pictures the drawn glasses take: the rows looked up in a long list are the ones a walk through all of them draws.
 const rows=async what=>{const seen=await page.evaluate(async()=>{
  const {drawDom}=await import(new URL('vendor/liquid-glass-webgl/dom-snapshot.js?v='+[...document.scripts].map(s=>s.src).find(s=>/web-canvas-stage/.test(s)).split('?v=')[1],location.href));
  const own=Object.getOwnPropertyDescriptor(Element.prototype,'childElementCount'),measure=Element.prototype.getBoundingClientRect;let asked=0;
  const draw=(region,walk)=>{const w=region.right-region.left,h=region.bottom-region.top,x=Object.assign(document.createElement('canvas'),{width:w,height:h}).getContext('2d',{willReadFrequently:true});asked=0;
   Element.prototype.getBoundingClientRect=function(){asked++;return measure.call(this);};if(walk)Object.defineProperty(Element.prototype,'childElementCount',{configurable:true,get:()=>0});
   try{drawDom(x,document.body,{origin:region,region,skip:e=>e.hasAttribute('data-glass-skip')});}finally{Element.prototype.getBoundingClientRect=measure;Object.defineProperty(Element.prototype,'childElementCount',own);}
   return {data:x.getImageData(0,0,w,h).data,asked};};
  const out=[];for(const y of [0,1700,4200])for(const [l,t,w,h] of [[1220,720,60,60],[500,90,200,280],[0,0,1300,800],[380,395,90,12]]){FrommViewState.cancel();scrollTo(0,y);await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
   const region={left:l,top:t,right:l+w,bottom:t+h},a=draw(region,false),b=draw(region,true);let differ=0,ink=0;for(let i=0;i<a.data.length;i++){if(a.data[i]!==b.data[i])differ++;if(a.data[i])ink++;}out.push([differ,a.asked,b.asked,ink>0]);}
  return out;});
  assert.ok(seen.every(([differ,,,ink])=>differ===0&&ink),what+': the same picture: '+JSON.stringify(seen));
  assert.ok(seen.every(([,a,b])=>a<b),what+': fewer rows measured: '+JSON.stringify(seen));return seen[4];};
 const cards=await rows('cards of different heights');

 // 4. An open menu follows what changes under it, and leaves nothing running once it closed.
 await page.evaluate(()=>{FrommViewState.cancel();scrollTo(0,0);});await page.locator('[data-channel-content-menu]').click();await page.waitForSelector('.morph-menu-skin[data-glass-ready]',{timeout:20000});await page.waitForTimeout(900);
 const late=await page.evaluate(async()=>{const skin=document.querySelector('.morph-menu-skin'),glass=skin.querySelector('canvas[data-glass-canvas]'),tl=document.querySelector('#timeline'),b=skin.getBoundingClientRect(),l=tl.getBoundingClientRect(),x=b.left+b.width/2,y=b.top+b.height*.7;
  const tile=document.createElement('div');Object.assign(tile.style,{position:'absolute',left:x-60-l.left+'px',top:y-35-l.top+'px',width:'120px',height:'70px',zIndex:50,background:'rgb(255,220,0)'});if(getComputedStyle(tl).position==='static')tl.style.position='relative';tl.prepend(tile);
  const mini=Object.assign(document.createElement('canvas'),{width:2,height:2}).getContext('2d',{willReadFrequently:true}),blue=()=>{const g=glass.getBoundingClientRect(),k=glass.width/g.width;mini.clearRect(0,0,2,2);mini.drawImage(glass,(x-g.left)*k-2,(y-g.top)*k-2,4,4,0,0,2,2);const d=mini.getImageData(0,0,1,1).data;return d[2]>d[0];};
  const out=[];let on=false;await new Promise(r=>setTimeout(r,500));for(let i=0;i<8;i++){await new Promise(r=>setTimeout(r,60+i*23%110));on=!on;const t=performance.now();let over=0;tile.style.background=on?'rgb(0,60,255)':'rgb(255,220,0)';while(blue()!==on&&over<40){await new Promise(requestAnimationFrame);if(performance.now()-t>100)over++;}out.push([Math.round(performance.now()-t),over]);}tile.remove();return out;});
 // (The picture is due within 100ms; on a computer that needs 0.1-0.2s for each frame, as a runner without a graphics card, a few frames go by
 // until it is taken and drawn. Counted in frames after those 100ms, not in time: 0.6s in all was once too little there.)
 assert.ok(late.every(([,over])=>over<=4),'what changes under the menu shows inside it (ms, frames past 100ms): '+late.join(' '));
 await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('.morph-menu-skin')&&FrommWebglGlass.following===0,null,{timeout:10000});

 // 5. The player pages wear it too; the switch in Settings takes it away and brings it back.
 await page.evaluate(()=>{channelVideoState.selected=channelVideoState.pages.get('a').posts[0];renderLiveView();});await page.waitForTimeout(400);
 assert.deepEqual(await page.evaluate(WAY),GLASS,'a video page');await page.evaluate(()=>{channelVideoState.selected=null;renderLiveView();});
 for(const enabled of [false,true]){await page.evaluate(enabled=>FrommGlassSettings.set({enabled},{immediate:true}),enabled);await page.waitForFunction(on=>FrommCanvasStage.glass===on&&(!on||document.querySelector('.viewer-header').hasAttribute('data-glass-ready')),enabled);await page.waitForTimeout(300);
  assert.deepEqual(await page.evaluate(WAY),enabled?GLASS:NONE,'glass '+(enabled?'on again':'off'));}
 assert.deepEqual(errors,[]);await context.close();

 // 6. 'off' keeps the drawn glass of before on the header; phones have none of it.
 {const {page,context,errors}=await wear(browser,server,{width:1300,height:800},'off');await page.waitForSelector('.viewer-header[data-glass-ready]>canvas',{state:'attached',timeout:20000});assert.deepEqual(await page.evaluate(WAY),{...NONE,drawn:1},'switched off by hand');assert.deepEqual(errors,[]);await context.close();}
 {const {page,context,errors}=await wear(browser,server,{width:390,height:844},'');await page.waitForTimeout(800);assert.deepEqual(await page.evaluate(WAY),NONE,'phones');assert.deepEqual(errors,[]);await context.close();}
 console.log(`mirror-glass ok in ${browser.version()}: ${JSON.stringify({went,again,cards,late})}`);
}finally{await browser.close();await server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
