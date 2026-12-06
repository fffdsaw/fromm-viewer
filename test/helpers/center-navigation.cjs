'use strict';
const {revealRail}=require('./phase3-fixture.cjs');
// Same public route a person takes: on PC LIVE/Channel are header links (Replay is the
// last item of Channel's content menu) and the artist filters stay in the rail, an
// card below the header that the left edge brings in;
// phones use the floating rail for all; the legacy baseline uses its tabs.
async function headerLink(page,mode){
 const link=page.locator(`#pcViewSwitch [data-pc-view="${mode}"]`);
 await link.click();
 // The link is busy until its navigation (including the first list request) settles.
 await page.waitForFunction(mode=>{const link=document.querySelector(`#pcViewSwitch [data-pc-view="${mode}"]`);return !link.dataset.busy&&state.filter==='live'&&state.live.centerMode===mode;},mode);
}
async function pcRoute(page,mode){
 if(mode!=='replay')return headerLink(page,mode);
 if(await page.evaluate(()=>state.filter==='live'&&state.live.centerMode==='replay'))return;
 if(!await page.evaluate(()=>state.filter==='live'&&state.live.centerMode==='channel'))await headerLink(page,'channel');
 // Hold on to the switch the menu starts, so the caller continues once Replay has loaded.
 await page.evaluate(()=>{const original=window.setLiveCenterMode;window.centerNavigationDone=null;window.setLiveCenterMode=function(...args){window.setLiveCenterMode=original;return window.centerNavigationDone=original.apply(this,args);};});
 await page.locator('.viewer-header [data-channel-content-menu]').click();
 const item=page.locator('.morph-menu-content [data-morph-value="replay"]');await item.waitFor({state:'visible'});await item.click();
 await page.waitForFunction(()=>window.centerNavigationDone);await page.evaluate(()=>window.centerNavigationDone);
 await page.waitForFunction(()=>state.live.centerMode==='replay'&&!window.FrommMorphMenus?.snapshot.open);
}
module.exports=async(page,mode)=>{
 if(['live','replay','channel'].includes(mode)&&await page.locator('#pcViewSwitch').isVisible())return pcRoute(page,mode);
 if(await page.locator('.glowme-phase3').count()){
  const card=await page.evaluate(()=>document.documentElement.classList.contains('pc-layout'));
  if(card)await revealRail(page);
  else{
   await page.locator('#sidebarToggleBtn').focus();
   if(await page.locator('#sidebarToggleBtn').getAttribute('aria-expanded')!=='true')await page.keyboard.press('Enter');
  }
  const target=page.locator(`[data-glow-nav="${mode}"]`);
  if(await page.evaluate(()=>matchMedia('(pointer:coarse)').matches))await target.tap();
  else await target.click();
  // Route data can render before the async navigation handler's finally block.
  // Wait for the real close animation before inspecting/clicking the new page.
  await target.waitFor({state:'visible'});
  await page.waitForFunction(([mode,card])=>{
   const button=document.querySelector(`[data-glow-nav="${mode}"]`),sidebar=document.querySelector('#sidebar');
   if(card)return !button.disabled;
   return !button.disabled&&document.querySelector('#sidebarToggleBtn').getAttribute('aria-expanded')==='false'&&sidebar.getBoundingClientRect().width<=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--rail-width'))+1;
  },[mode,card]);
 }else await page.locator(`[data-live-center-mode="${mode}"]`).click();
};
