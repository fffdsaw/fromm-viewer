'use strict';
// Same public route a person takes: on PC 대화/LIVE/Channel are header links (Replay is the
// last item of Channel's content menu) and the artist filters are in the "전체 대화 ⌄" menu;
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
 if(await page.locator('#pcViewSwitch').isVisible()){
  if(['live','replay','channel'].includes(mode))return pcRoute(page,mode);
  if(await page.evaluate(()=>state.filter==='live')){
   await page.locator('#pcViewSwitch [data-pc-view="chat"]').click();
   await page.waitForFunction(()=>state.filter!=='live'&&!document.querySelector('#pcViewSwitch [data-pc-view="chat"]').dataset.busy);
  }
  if(await page.evaluate(mode=>state.filter===mode,mode))return;
  return require('./pc-header.cjs').pickKind(page,mode);
 }
 if(await page.locator('.glowme-phase3').count()){
  await page.locator('#sidebarToggleBtn').focus();
  if(await page.locator('#sidebarToggleBtn').getAttribute('aria-expanded')!=='true')await page.keyboard.press('Enter');
  const target=page.locator(`[data-glow-nav="${mode}"]`);
  if(await page.evaluate(()=>matchMedia('(pointer:coarse)').matches))await target.tap();
  else await target.click();
  // Route data can render before the async navigation handler's finally block.
  // Wait for the real close animation before inspecting/clicking the new page.
  await target.waitFor({state:'visible'});
  await page.waitForFunction(mode=>{
   const button=document.querySelector(`[data-glow-nav="${mode}"]`),sidebar=document.querySelector('#sidebar');
   return !button.disabled&&document.querySelector('#sidebarToggleBtn').getAttribute('aria-expanded')==='false'&&sidebar.getBoundingClientRect().width<=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--rail-width'))+1;
  },mode);
 }else await page.locator(`[data-live-center-mode="${mode}"]`).click();
};
