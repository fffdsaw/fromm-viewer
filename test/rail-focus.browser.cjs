'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {serve,open}=require('./helpers/phase3-fixture.cjs');
(async()=>{const server=await serve(),browser=await chromium.launch();try{
 for(const viewport of [{width:1440,height:900},{width:390,height:844},{width:844,height:390}]){
  const {page,context,errors}=await open(browser,server.url,viewport),toggle=page.locator('#sidebarToggleBtn');
  await require('./helpers/center-navigation.cjs')(page,'all');
  if(await page.evaluate(()=>matchMedia('(min-width:701px) and (hover:hover) and (pointer:fine)').matches)){
   // PC has no rail: the artist and conversation kind are picked in the header. A browser/screenshot
   // restoring focus to the artist ⌄ is not a request to open its list.
   const picker=page.locator('#pcPicker'),y=Math.round(viewport.height/2);
   // Real Tab navigation never stops on a hidden rail control and reaches the artist ⌄; ArrowDown opens the list, Escape returns.
   // (Checked first, from the fresh page, so the browser's Tab starting point is the top of the document.)
   let reached=false;
   for(let i=0;i<40&&!reached;i++){await page.keyboard.press('Tab');const at=await page.evaluate(()=>({id:document.activeElement.id,rail:!!document.activeElement.closest('#sidebar')}));assert.equal(at.rail,false,'Tab stops on a hidden rail control');reached=at.id==='pcArtistPicker';}
   assert.ok(reached,'Tab reaches the artist ⌄');
   await page.keyboard.press('ArrowDown');await page.waitForFunction(()=>{const p=document.querySelector('#pcPicker');return !p.hidden&&p.dataset.kind==='artist';});
   await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>document.activeElement.id),'pcArtistPicker');assert.equal(await picker.isHidden(),true);
   await page.locator('#pcArtistPicker').blur();
   await page.locator('#pcArtistPicker').focus();assert.equal(await picker.isHidden(),true,'restored focus does not open the artist list');
   await page.screenshot({fullPage:true});assert.equal(await picker.isHidden(),true);
   // The left edge and the header corner bring nothing in.
   for(const [x,top] of [[2,40],[2,y]]){await page.mouse.move(700,y);await page.mouse.move(x,top,{steps:3});await page.waitForTimeout(400);
    assert.equal(await page.evaluate(()=>getComputedStyle(document.querySelector('#sidebar')).display==='none'&&!document.body.classList.contains('sidebar-open')),true,'no rail at the left edge');}
  }else{
   // A browser/screenshot restoring the old menu item's focus is not a new
   // keyboard navigation request after the menu was explicitly closed.
   await page.locator('[data-glow-nav="all"]').focus();
   assert.equal(await toggle.getAttribute('aria-expanded'),'false','restored focus does not reopen the closed rail');
   // A full-page capture drops Playwright's touch emulation (the page then reports a mouse, i.e. PC),
   // so the touch layouts use a viewport capture.
   await page.screenshot();assert.equal(await toggle.getAttribute('aria-expanded'),'false');
   await toggle.focus();await page.keyboard.press('Tab');assert.equal(await toggle.getAttribute('aria-expanded'),'true','real Tab navigation still expands the rail');
   await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>document.activeElement.id),'sidebarToggleBtn');assert.equal(await toggle.getAttribute('aria-expanded'),'false');
  }
  assert.deepEqual(errors,[]);await context.close();console.log(`${viewport.width}: restored focus stays closed; no rail at the edge (PC); Tab/Escape and actual input navigation PASS`);
 }
}finally{await browser.close();await server.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
