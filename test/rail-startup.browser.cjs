'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {serve,open,seed}=require('./helpers/phase3-fixture.cjs'),{openArtistList}=require('./helpers/pc-header.cjs');
(async()=>{const server=await serve(),browser=await chromium.launch();try{
 const fixtureBrowser={newContext:async options=>{const context=await browser.newContext(options);await context.addInitScript(()=>{Object.defineProperty(navigator,'deviceMemory',{get:()=>8});Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>8});});return context;}};
 const {page,context,errors}=await open(fixtureBrowser,server.url,{login:true});
 assert.equal(await page.evaluate(()=>performance.getEntriesByType('resource').filter(e=>e.name.includes('/vendor/meapri/')).length),0,'login does not download the unused optics engine');
 let release;const held=new Promise(r=>release=r);await page.route('**/vendor/meapri/liquid-glass.js*',async route=>{await held;await route.continue();});
 // PC has no rail: the artist list opens from the ⌄ after the name and must work while the optics engine is still downloading.
 await seed(page);await openArtistList(page);assert.equal(await page.locator('#pcArtistPicker').getAttribute('aria-expanded'),'true','artist list opens while optics download is pending');
 assert.equal(await page.evaluate(()=>FrommControlGlass.snapshot.live),0);await page.keyboard.press('Escape');assert.equal(await page.locator('#pcArtistPicker').getAttribute('aria-expanded'),'false');
 release();await page.waitForFunction(()=>document.querySelector('#chatToolsBtn .control-glass-surface')?.style.backdropFilter.includes('url('));
 await page.mouse.move(700,200);await page.waitForTimeout(300);await openArtistList(page);
 // The open list is one steady CSS pane (the theme card under a blur), never an SVG lens.
 const list=page.locator('#pcPicker');
 assert.deepEqual(await list.evaluate(el=>{const s=getComputedStyle(el);return [s.backdropFilter.includes('url('),s.backdropFilter,s.backgroundColor==='rgba(0, 0, 0, 0)'];}),[false,'blur(24px) saturate(1.6)',false]);
 await page.keyboard.press('Escape');
 assert.ok(await page.evaluate(()=>FrommControlGlass.snapshot.limit===null&&FrommControlGlass.snapshot.live<=FrommControlGlass.snapshot.count));
 await page.evaluate(()=>showLoginGate());await page.waitForFunction(()=>FrommControlGlass.snapshot.live===0);
 assert.deepEqual(errors,[]);await context.close();
 const fallback=await open(fixtureBrowser,server.url,{login:true});
 await fallback.page.route('**/vendor/meapri/liquid-glass.js*',route=>route.fulfill({contentType:'text/javascript',body:'export class LiquidGlass{constructor(face){window.failedLensAttempts=(window.failedLensAttempts||0)+1;window.failedLensTargets||=[];if(window.failedLensTargets.includes(face.parentElement))window.failedLensRepeated=true;else window.failedLensTargets.push(face.parentElement);throw Error("synthetic");}}'}));
 await seed(fallback.page);await fallback.page.waitForFunction(()=>window.failedLensAttempts>0);await fallback.page.waitForTimeout(350);
 assert.equal(await fallback.page.evaluate(()=>window.failedLensRepeated===true),false,'a failed lens is not initialized repeatedly for the same control');assert.equal(await fallback.page.evaluate(()=>FrommControlGlass.snapshot.live),0);
 assert.deepEqual(fallback.errors,[]);await fallback.context.close();console.log('Cold artist list works before optics; one steady pane while open, control optics resume; login releases lenses PASS');
}finally{await browser.close();await server.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
