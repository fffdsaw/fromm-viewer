'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const {serve,open,revealRail}=require('./helpers/phase3-fixture.cjs');
(async()=>{const server=await serve(),browser=await chromium.launch();try{
 for(const viewport of [{width:1440,height:900},{width:1440,height:900,installed:true}]){
  const {page,context,errors}=await open(browser,server.url,viewport);
  // At rest the card is out of view and the content keeps the full width; the left edge brings the card in over it.
  assert.equal(await page.evaluate(()=>document.querySelector('#sidebar').getBoundingClientRect().right<=0&&!!document.querySelector('#railEdge')&&getComputedStyle(document.querySelector('.main')).marginLeft==='0px'),true,'out of view at rest, edge reveal, full-width content');
  const content=await page.locator('#timeline').boundingBox();
  await revealRail(page);
  const shape=await page.evaluate(()=>{const h=document.querySelector('.viewer-header').getBoundingClientRect(),s=document.querySelector('#sidebar').getBoundingClientRect();return{toggleWidth:document.querySelector('#sidebarToggleBtn').getBoundingClientRect().width,client:document.body.getBoundingClientRect().right,left:h.left,right:h.right,rail:s.top,railRight:s.right,header:h.bottom,overflow:document.documentElement.scrollWidth>innerWidth,arrow:getComputedStyle(document.querySelector('.rail-toggle svg')).display};});
  // The card starts 12px from the window top, over the full-width header's left end and the content.
  assert.ok(Math.abs(shape.left-12)<1&&shape.right<=shape.client-11&&Math.abs(shape.rail-12)<1&&shape.railRight===248,JSON.stringify(shape));assert.equal(shape.arrow,'none');assert.ok(shape.toggleWidth<=1.1,'no rail toggle');assert.equal(shape.overflow,false);
  assert.deepEqual(await page.locator('#timeline').boundingBox(),content,'the content does not move when the card comes in');
  const video=page.locator('[data-glow-nav="video"]'),box=await video.boundingBox();await page.mouse.move(box.x+25,box.y+14);
  await page.waitForFunction(()=>document.querySelector('.glowme-nav').classList.contains('rail-pointer-tracking'));
  const before=await page.locator('.rail-pointer-light').evaluate(e=>e.style.getPropertyValue('--rail-light-x'));await page.mouse.move(box.x+180,box.y+25);
  await page.waitForFunction(value=>document.querySelector('.rail-pointer-light').style.getPropertyValue('--rail-light-x')!==value,before);
  assert.equal(await page.locator('[data-glow-nav="all"]').getAttribute('aria-current'),'page','pointer decoration must not select a route');
  if(process.env.RAIL_SCREENSHOT_DIR){await page.waitForTimeout(180);fs.mkdirSync(process.env.RAIL_SCREENSHOT_DIR,{recursive:true});await page.screenshot({path:`${process.env.RAIL_SCREENSHOT_DIR}/hover-${viewport.width}${viewport.installed?'-pwa':''}.png`});}
  // Leaving: the light goes, the card slides out and the content stays put.
  await page.mouse.move(700,450);await page.waitForFunction(()=>!document.querySelector('.glowme-nav').classList.contains('rail-pointer-tracking'));
  await page.waitForFunction(()=>document.querySelector('#sidebar').getBoundingClientRect().right<=0);
  assert.deepEqual(await page.locator('#timeline').boundingBox(),content,'the card leaving must not shift content');
  // Keyboard: Tab into the card brings it in; Escape puts it away and the focus leaves with it.
  await video.focus();await page.keyboard.press('Shift+Tab');
  await page.waitForFunction(()=>FrommGlowME.cardShown&&document.activeElement.dataset.glowNav==='image');
  await page.keyboard.press('Escape');await page.waitForFunction(()=>!FrommGlowME.cardShown&&!document.querySelector('#sidebar').contains(document.activeElement));
  // The edge works from the card's top (2026-12-10): the header's height was a dead stretch of the edge.
  const cardShown=()=>page.evaluate(()=>FrommGlowME.cardShown),hidden=()=>page.waitForFunction(()=>!FrommGlowME.cardShown&&document.querySelector('#sidebar').getBoundingClientRect().right<=0);
  await page.mouse.move(700,450);await hidden();
  await page.mouse.move(30,60);await page.mouse.move(2,60);await page.waitForTimeout(260);
  assert.equal(await cardShown(),true,'the left edge at the header height brings the card in');
  await page.mouse.move(700,450);await hidden();
  await page.mouse.move(30,6);await page.mouse.move(2,6);await page.waitForTimeout(260);
  assert.equal(await cardShown(),false,'the top corner (from the browser toolbar) does not');
  await page.mouse.move(700,450);await page.waitForTimeout(300);
  // A quick move that leaves the window through the left side counts as the edge when the window does not touch
  // the screen's left edge; back on the content, the card goes. A window at the screen edge (a second screen
  // beside it) is left alone.
  await page.mouse.move(300,500);await page.mouse.move(-40,500);await page.waitForTimeout(260);
  assert.equal(await cardShown(),false,'leaving a window at the screen edge does not bring the card in');
  await page.mouse.move(700,450);
  await page.evaluate(()=>Object.defineProperty(window,'screenX',{configurable:true,get:()=>(screen.availLeft||0)+160}));
  await page.mouse.move(300,500);await page.mouse.move(-40,500);await page.waitForTimeout(260);
  assert.equal(await cardShown(),true,'leaving through the left side of a window away from the screen edge brings the card in');
  await page.mouse.move(110,300);await page.waitForTimeout(500);assert.equal(await cardShown(),true,'coming back onto the card keeps it');
  await page.mouse.move(700,450);await hidden();
  await page.mouse.move(300,500);await page.mouse.move(-40,500);await page.waitForTimeout(160);await page.mouse.move(700,450);await hidden();
  await page.mouse.move(300,500);await page.mouse.move(1500,500);await page.waitForTimeout(260);
  assert.equal(await cardShown(),false,'leaving through the right side does not');
  await page.evaluate(()=>delete window.screenX);await page.mouse.move(700,450);
  await revealRail(page);await video.hover();await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await page.locator('.rail-pointer-light').evaluate(e=>getComputedStyle(e).display),'none');
  await page.emulateMedia({reducedMotion:'no-preference'});
  assert.deepEqual(errors,[]);await context.close();console.log(`PC1440${viewport.installed?'-PWA':''}: full-width header, card from the left edge and the window top, no arrow, pointer tracking and keyboard/reduced motion PASS`);
 }
 // Minimum touch-layout smoke only; no mobile redesign or broad mobile matrix.
 const mobile=await open(browser,server.url,{width:390,height:844});await mobile.page.locator('#sidebarToggleBtn').click();assert.equal(await mobile.page.locator('#sidebarToggleBtn').getAttribute('aria-expanded'),'true');await mobile.page.keyboard.press('Escape');await mobile.page.locator('#chatToolsBtn').click();assert.equal(await mobile.page.locator('#chatContextBtn').count(),0);assert.equal(await mobile.page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert.deepEqual(mobile.errors,[]);await mobile.context.close();console.log('390 touch: existing rail/search usable, no overflow PASS');
}finally{await browser.close();await server.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
