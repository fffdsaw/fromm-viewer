'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {serve,open}=require('./helpers/phase3-fixture.cjs');
(async()=>{const server=await serve(),browser=await chromium.launch();try{
 for(const viewport of [{width:1440,height:900},{width:390,height:844},{width:844,height:390}]){
  const {page,context,errors}=await open(browser,server.url,viewport),toggle=page.locator('#sidebarToggleBtn');
  await require('./helpers/center-navigation.cjs')(page,'all');
  if(await page.evaluate(()=>document.documentElement.classList.contains('pc-layout'))){
   // PC: the rail is a card that rests out of view (no toggle). A restored focus does not bring it in;
   // real Tab navigation does. Escape puts it away, Enter chooses and keeps the focus, and the left edge brings it in.
   assert.equal(await toggle.isVisible(),false,'no rail toggle on PC');
   await page.mouse.move(700,450);await page.waitForFunction(()=>!FrommGlowME.cardShown&&document.querySelector('#sidebar').getBoundingClientRect().right<=0);
   await page.locator('[data-glow-nav="all"]').focus();await page.waitForTimeout(300);
   assert.equal(await page.evaluate(()=>FrommGlowME.cardShown),false,'restored focus does not bring the card in');
   await page.keyboard.press('Tab');await page.waitForFunction(()=>FrommGlowME.cardShown);
   assert.equal(await page.evaluate(()=>document.activeElement.dataset.glowNav),'media','Tab moves to the next kind and brings the card in');
   await page.keyboard.press('Escape');await page.waitForFunction(()=>!FrommGlowME.cardShown&&!document.querySelector('#sidebar').contains(document.activeElement));
   await page.locator('[data-glow-nav="all"]').focus();await page.keyboard.press('Tab');await page.waitForFunction(()=>FrommGlowME.cardShown);
   await page.keyboard.press('Enter');await page.waitForFunction(()=>state.filter==='media');await page.waitForTimeout(300);
   assert.equal(await page.evaluate(()=>document.activeElement.dataset.glowNav),'media','choosing by keyboard keeps the focus on the item');
   assert.equal(await page.evaluate(()=>FrommGlowME.cardShown),true,'the card stays while the keyboard is in it');
   await page.keyboard.press('Escape');await page.waitForFunction(()=>!FrommGlowME.cardShown);
   await page.mouse.move(700,450);await page.mouse.move(2,450,{steps:3});await page.waitForFunction(()=>FrommGlowME.cardShown&&document.querySelector('#sidebar').getBoundingClientRect().left>0);
   assert.deepEqual(errors,[]);await context.close();console.log(`${viewport.width}: PC card from the edge or real Tab, not from restored focus; Escape/Enter PASS`);continue;
  }
  // A browser/screenshot restoring the old menu item's focus is not a new
  // keyboard navigation request after the menu was explicitly closed.
  await page.locator('[data-glow-nav="all"]').focus();
  assert.equal(await toggle.getAttribute('aria-expanded'),'false','restored focus does not reopen the closed rail');
  // A viewport screenshot: a full-page one drops the touch emulation while it captures (the page turns PC, where the rail is an open card).
  await page.screenshot();assert.equal(await toggle.getAttribute('aria-expanded'),'false');
  await toggle.focus();await page.keyboard.press('Tab');assert.equal(await toggle.getAttribute('aria-expanded'),'true','real Tab navigation still expands the rail');
  await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>document.activeElement.id),'sidebarToggleBtn');assert.equal(await toggle.getAttribute('aria-expanded'),'false');
  assert.deepEqual(errors,[]);await context.close();console.log(`${viewport.width}: restored focus stays closed; Tab/Escape and actual input navigation PASS`);
 }
}finally{await browser.close();await server.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
