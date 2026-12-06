'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {serve,open,seed,openRail}=require('./helpers/phase3-fixture.cjs');
(async()=>{const server=await serve(),browser=await chromium.launch();try{
 const fixtureBrowser={newContext:async options=>{const context=await browser.newContext(options);await context.addInitScript(()=>{Object.defineProperty(navigator,'deviceMemory',{get:()=>8});Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>8});});return context;}};
 const {page,context,errors}=await open(fixtureBrowser,server.url,{login:true});
 assert.equal(await page.evaluate(()=>performance.getEntriesByType('resource').filter(e=>e.name.includes('/vendor/meapri/')).length),0,'login does not download the unused optics engine');
 let release;const held=new Promise(r=>release=r);await page.route('**/vendor/meapri/liquid-glass.js*',async route=>{await held;await route.continue();});
 await seed(page);await openRail(page);assert.equal(await page.locator('#sidebarToggleBtn').getAttribute('aria-expanded'),'true','rail opens while optics download is pending');
 assert.equal(await page.evaluate(()=>FrommControlGlass.snapshot.live),0);await page.keyboard.press('Escape');
 // PC: the rail is an always-open card, so Escape leaves it open.
 assert.equal(await page.locator('#sidebarToggleBtn').getAttribute('aria-expanded'),String(await page.evaluate(()=>document.documentElement.classList.contains('pc-layout'))));
 release();await page.waitForFunction(()=>document.querySelector('.rail-pointer-light .control-glass-surface')?.style.backdropFilter.includes('url('));
 await page.mouse.move(700,200);await page.waitForTimeout(300);await openRail(page);await page.waitForTimeout(40);
 const sidebar=page.locator('#sidebar');
 assert.equal(await sidebar.evaluate(el=>getComputedStyle(el).backdropFilter),'none','expanding rail never uses a pane lens');
 await page.waitForFunction(()=>!FrommGlowME.railAnimating);
 // The open rail shows the shared colorless glass layer (one CSS blur, no SVG map); without glass it keeps the solid mint face.
 // (Page or photo frost: white at 60% or 78%.)
 assert.deepEqual(await sidebar.evaluate(el=>{const glass=document.documentElement.classList.contains('glass-light'),pane=getComputedStyle(el,'::before');
  return glass?[getComputedStyle(el).backgroundColor,/^color\(srgb 1 1 1 \/ 0\.(6|78)\)$/.test(pane.backgroundColor),pane.backdropFilter]:[getComputedStyle(el).backgroundColor];}),
  await page.evaluate(()=>document.documentElement.classList.contains('glass-light'))?['rgba(0, 0, 0, 0)',true,'blur(20px)']:['rgb(224, 241, 233)']);
 assert.ok(await page.evaluate(()=>FrommControlGlass.snapshot.limit===null&&FrommControlGlass.snapshot.live<=FrommControlGlass.snapshot.count));
 await page.evaluate(()=>showLoginGate());await page.waitForFunction(()=>FrommControlGlass.snapshot.live===0);
 assert.deepEqual(errors,[]);await context.close();
 const fallback=await open(fixtureBrowser,server.url,{login:true});
 await fallback.page.route('**/vendor/meapri/liquid-glass.js*',route=>route.fulfill({contentType:'text/javascript',body:'export class LiquidGlass{constructor(face){window.failedLensAttempts=(window.failedLensAttempts||0)+1;window.failedLensTargets||=[];if(window.failedLensTargets.includes(face.parentElement))window.failedLensRepeated=true;else window.failedLensTargets.push(face.parentElement);throw Error("synthetic");}}'}));
 await seed(fallback.page);await fallback.page.waitForFunction(()=>window.failedLensAttempts>0);await fallback.page.waitForTimeout(350);
 assert.equal(await fallback.page.evaluate(()=>window.failedLensRepeated===true),false,'a failed lens is not initialized repeatedly for the same control');assert.equal(await fallback.page.evaluate(()=>FrommControlGlass.snapshot.live),0);
 assert.deepEqual(fallback.errors,[]);await fallback.context.close();console.log('Cold rail works before optics; one steady pane while opening, control optics resume; login releases lenses PASS');
}finally{await browser.close();await server.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
