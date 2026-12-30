'use strict';
// PC header bar = the liquid-glass library's GlassCard (WebGL, vendor/liquid-glass-webgl). Synthetic page only.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {serve,open}=require('./helpers/phase3-fixture.cjs');
const SHADOW='rgba(0, 0, 0, 0.08) 0px 16.5px 36px 0px, rgba(0, 0, 0, 0.08) 0px 26.4px 55.9px 0px';
const ready=page=>page.waitForFunction(()=>document.querySelector('.viewer-header')?.hasAttribute('data-glass-ready'),null,{timeout:10000});
const look=page=>page.evaluate(()=>{
 const header=document.querySelector('.viewer-header'),after=getComputedStyle(header,'::after'),canvas=header.querySelector(':scope>canvas[data-glass-canvas]');
 let painted=0;
 if(canvas){const c=canvas.getContext('2d'),d=c.getImageData(Math.floor(canvas.width/2),Math.floor(canvas.height/2),1,1).data;painted=d[3];}
 return{ready:header.hasAttribute('data-glass-ready'),canvas:!!canvas,pointer:canvas&&getComputedStyle(canvas).pointerEvents,painted,
  fill:after.backgroundColor,filter:after.backdropFilter,shadow:getComputedStyle(header).boxShadow};
});
(async()=>{const server=await serve(),browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{})});
try{
 // Without a GPU (this machine, GitHub runners) WebGL is software-rendered: the site keeps the CSS bar.
 const software=await open(browser,server.url,{width:1440,height:900});await software.page.waitForTimeout(2500);
 const soft=await look(software.page);assert.equal(soft.canvas,false,'software WebGL keeps the CSS bar');assert.notEqual(soft.fill,'rgba(0, 0, 0, 0)');
 assert.deepEqual(software.errors,[]);await software.context.close();
 // fromm.webglGlass.v1 = controls forces the WebGL bar, as a GPU would (the other WebGL surfaces stay off:
 // software WebGL here is slow with all of them; test/webgl-surfaces.browser.cjs covers those).
 const forced={newContext:async options=>{const c=await browser.newContext(options);await c.addInitScript(()=>{localStorage.setItem('fromm.webglGlass.v1','controls');/* the bar without the list's canvas (test/canvas-stage.browser.cjs covers that one) */localStorage.setItem('fromm.canvasStage.v1','off');});return c;}};
 const {page,context,errors}=await open(forced,server.url,{width:1440,height:900});
 await ready(page);
 let on=await look(page);
 assert.equal(on.canvas,true,'the bar draws on its WebGL card canvas');
 assert.equal(on.pointer,'none','the glass canvas never takes clicks');
 assert.ok(on.painted>200,'the card glass is painted: '+JSON.stringify(on));
 assert.equal(on.fill,'rgba(0, 0, 0, 0)','the CSS frost steps aside for the WebGL glass');
 assert.equal(on.filter,'none');
 // The library card's two soft shadows are the dark theme's; a light bar has a short, faint one (user, 2026-12-30).
 assert.equal(on.shadow,'rgba(0, 0, 0, 0.04) 0px 1px 2px 0px, rgba(0, 0, 0, 0.12) 0px 6px 18px -6px','a short, faint shadow under a light bar');
 await page.evaluate(()=>FrommThemes.set('classic'));assert.equal((await look(page)).shadow,SHADOW,"the library card's two soft shadows in the dark theme");
 await page.evaluate(()=>FrommThemes.set('glow'));await ready(page);
 // The glass follows scrolling without rebuilding itself.
 const pictures=await page.evaluate(()=>FrommCardGlass.card.stats.pictures);
 await page.mouse.move(700,500);for(let i=0;i<6;i++){await page.mouse.wheel(0,120);await page.waitForTimeout(60);}
 await page.waitForFunction(n=>FrommCardGlass.card.stats.pictures>n,pictures);
 const out=process.env.CARD_GLASS_DIR;if(out){fs.mkdirSync(out,{recursive:true});await page.screenshot({path:path.join(out,'card-glass-1440.png'),clip:{x:0,y:0,width:1440,height:140}});}
 // Glass off: the CSS bar comes back, and on again: the WebGL glass returns.
 await page.evaluate(()=>FrommGlassSettings.set({enabled:false},{immediate:true}));
 await page.waitForFunction(()=>!document.querySelector('.viewer-header').hasAttribute('data-glass-ready'));
 const off=await look(page);assert.equal(off.canvas,false,'glass off removes the WebGL canvas');assert.notEqual(off.fill,'rgba(0, 0, 0, 0)','glass off keeps a painted CSS bar');
 await page.evaluate(()=>FrommGlassSettings.set({enabled:true},{immediate:true}));await ready(page);
 assert.equal((await look(page)).canvas,true,'glass on brings the WebGL card back');
 assert.deepEqual(errors,[]);await context.close();
 // The rollback switch: fromm.webglGlass.v1 = off keeps the CSS bar.
 const flagged={newContext:async options=>{const c=await browser.newContext(options);await c.addInitScript(()=>localStorage.setItem('fromm.webglGlass.v1','off'));return c;}};
 const rolled=await open(flagged,server.url,{width:1440,height:900});await rolled.page.waitForTimeout(800);
 const css=await look(rolled.page);assert.equal(css.canvas,false);assert.equal(css.ready,false);assert.notEqual(css.fill,'rgba(0, 0, 0, 0)','the rollback flag keeps the CSS bar');
 assert.deepEqual(rolled.errors,[]);await rolled.context.close();
 // Mobile is untouched.
 const mobile=await open(forced,server.url,{width:390,height:844});await mobile.page.waitForTimeout(800);
 assert.equal((await look(mobile.page)).canvas,false,'mobile keeps its own bar');assert.deepEqual(mobile.errors,[]);await mobile.context.close();
 console.log('WebGL card bar: software WebGL fallback, painted, click-through, library shadow, scroll follow, glass off/on, rollback flag and mobile exclusion PASS');
}finally{await browser.close();await server.close();}})().catch(error=>{console.error(error);process.exitCode=1;});
