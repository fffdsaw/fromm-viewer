'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {serve,open,revealRail}=require('./helpers/phase3-fixture.cjs');
(async()=>{const server=await serve(),browser=await chromium.launch();try{
 for(const viewport of [{width:1440,height:900},{width:390,height:844},{width:844,height:390}]){
  const {page,context,errors}=await open(browser,server.url,viewport),toggle=page.locator('#sidebarToggleBtn');
  await require('./helpers/center-navigation.cjs')(page,'all');
  // A browser/screenshot restoring the old menu item's focus is not a new
  // keyboard navigation request after the menu was explicitly closed.
  await page.locator('[data-glow-nav="all"]').focus();
  assert.equal(await toggle.getAttribute('aria-expanded'),'false','restored focus does not reopen the closed rail');
  await page.screenshot({fullPage:true});assert.equal(await toggle.getAttribute('aria-expanded'),'false');
  if(await page.evaluate(()=>matchMedia('(min-width:701px) and (hover:hover) and (pointer:fine)').matches)){
   // PC: the rail rests out of view. The left edge brings in the narrow rail; moving into it opens the full rail; leaving hides it again.
   const y=Math.round(viewport.height/2),rail=()=>page.locator('#sidebar').evaluate(e=>{const r=e.getBoundingClientRect();return{right:r.right,width:r.width};});
   const hidden=()=>page.waitForFunction(()=>document.querySelector('#sidebarToggleBtn').getAttribute('aria-expanded')==='false'&&document.querySelector('#sidebar').getBoundingClientRect().right<=0);
   await page.mouse.move(700,y);await hidden();
   await page.mouse.move(2,40,{steps:3});await page.waitForTimeout(400);assert.ok((await rail()).right<=0,'the header corner does not bring the rail in');
   await page.mouse.move(700,y);await revealRail(page,y);assert.equal(await toggle.getAttribute('aria-expanded'),'false','the edge shows the narrow rail only');assert.ok((await rail()).width<=65);
   await page.mouse.move(40,y);await page.waitForFunction(()=>document.querySelector('#sidebarToggleBtn').getAttribute('aria-expanded')==='true');
   await page.mouse.move(700,y);await hidden();
   // A pointer that only passes over the edge and the narrow rail does not open it, and the rail leaves again.
   await page.mouse.move(2,y+20,{steps:4});await page.mouse.move(400,y+20,{steps:12});await page.waitForTimeout(700);
   assert.equal(await toggle.getAttribute('aria-expanded'),'false','passing over the narrow rail does not open it');assert.ok((await rail()).right<=0,'the rail leaves after a pass');
  }
  await toggle.focus();await page.keyboard.press('Tab');assert.equal(await toggle.getAttribute('aria-expanded'),'true','real Tab navigation still expands the rail');
  await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>document.activeElement.id),'sidebarToggleBtn');assert.equal(await toggle.getAttribute('aria-expanded'),'false');
  assert.deepEqual(errors,[]);await context.close();console.log(`${viewport.width}: restored focus stays closed; edge peek/open/leave (PC); Tab/Escape and actual input navigation PASS`);
 }
}finally{await browser.close();await server.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
