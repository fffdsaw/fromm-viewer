'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {serve,open}=require('./helpers/phase3-fixture.cjs');
(async()=>{const server=await serve(),browser=await chromium.launch();try{
 for(const viewport of [{width:1440,height:900},{width:1440,height:900,installed:true}]){
  const {page,context,errors}=await open(browser,server.url,viewport);
  const shape=await page.evaluate(()=>{const h=document.querySelector('.viewer-header').getBoundingClientRect();return{client:document.body.getBoundingClientRect().right,left:h.left,right:h.right,top:h.top,sidebar:getComputedStyle(document.querySelector('#sidebar')).display,edge:getComputedStyle(document.querySelector('#railEdge')).display,toggle:document.querySelector('#sidebarToggleBtn').checkVisibility(),overflow:document.documentElement.scrollWidth>innerWidth};});
  // PC has no rail (option 가): the header uses the full width from the 12px gutter and the artist/kind pickers live in it.
  assert.ok(Math.abs(shape.left-12)<1&&Math.abs(shape.top-12)<1&&shape.right<=shape.client-11,JSON.stringify(shape));
  assert.equal(shape.sidebar,'none');assert.equal(shape.edge,'none');assert.equal(shape.toggle,false,'no hidden rail button in the tab order');assert.equal(shape.overflow,false);
  const content=await page.locator('#timeline').boundingBox();
  // The left edge no longer brings in a rail, and nothing shifts.
  await page.mouse.move(2,450);await page.waitForTimeout(450);
  assert.equal(await page.evaluate(()=>document.body.classList.contains('sidebar-open')||document.documentElement.classList.contains('rail-peek')),false,'the left edge opens nothing');
  assert.ok(Math.abs((await page.locator('#timeline').boundingBox()).width-content.width)<1,'content keeps its width');
  // Keyboard: the artist ⌄ opens the list on the current artist, Escape returns to the ⌄.
  await page.locator('#pcArtistPicker').focus();await page.keyboard.press('Enter');
  await page.waitForFunction(()=>!document.querySelector('#pcPicker').hidden&&document.querySelector('#pcPicker').dataset.kind==='artist');
  assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('aria-checked')),'true','focus starts on the current artist');
  await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>document.activeElement.id),'pcArtistPicker');assert.equal(await page.locator('#pcPicker').isHidden(),true);
  if(!viewport.installed){
   // With the search/calendar panel open the header keeps its pickers and nothing on the left takes width.
   await page.locator('#chatToolsBtn').click();await page.locator('#dateCalendar.open').waitFor();
   assert.equal(await page.locator('#pcArtistPicker').isVisible(),true);assert.equal(await page.locator('#sidebar').evaluate(e=>getComputedStyle(e).display),'none');
   await page.keyboard.press('Escape');await page.waitForTimeout(300);
  }
  assert.deepEqual(errors,[]);await context.close();console.log(`PC1440${viewport.installed?'-PWA':''}: full-width header, no rail or left-edge reveal, artist ⌄ keyboard route PASS`);
 }
 // Minimum touch-layout smoke only; no mobile redesign or broad mobile matrix.
 const mobile=await open(browser,server.url,{width:390,height:844});await mobile.page.locator('#sidebarToggleBtn').click();assert.equal(await mobile.page.locator('#sidebarToggleBtn').getAttribute('aria-expanded'),'true');await mobile.page.keyboard.press('Escape');await mobile.page.locator('#chatToolsBtn').click();assert.equal(await mobile.page.locator('#chatContextBtn').count(),0);assert.equal(await mobile.page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert.deepEqual(mobile.errors,[]);await mobile.context.close();console.log('390 touch: existing rail/search usable, no overflow PASS');
}finally{await browser.close();await server.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
