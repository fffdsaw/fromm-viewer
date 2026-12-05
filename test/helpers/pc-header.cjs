'use strict';
const assert=require('node:assert/strict');
// Routes a person takes without the PC rail. The artist list opens from the ⌄ after the artist
// name (or after the LIVE/Channel title) and ends with the login time, settings and logout;
// the conversation kind is picked from "전체 대화 ⌄". Phones and tablets keep the rail.
const isPC=page=>page.locator('#pcArtistPicker').isVisible();
async function openArtistList(page){
 if(await page.evaluate(()=>{const p=document.querySelector('#pcPicker');return p.hidden||p.dataset.kind!=='artist';}))await page.locator('#pcArtistPicker').click();
 await page.waitForFunction(()=>{const p=document.querySelector('#pcPicker');return !p.hidden&&p.dataset.kind==='artist'&&!p.getAnimations().some(a=>a.playState==='running');});
}
// The names in the order the person sees them.
async function artistNames(page){
 await openArtistList(page);
 const names=await page.locator('#pcPickerList .pc-picker-name').allTextContents();
 await page.keyboard.press('Escape');await page.waitForFunction(()=>document.querySelector('#pcPicker').hidden);
 return names;
}
async function pickArtist(page,name){
 if(await isPC(page)){await openArtistList(page);return page.locator('#pcPickerList [role="menuitemradio"]').filter({has:page.locator('.pc-picker-name',{hasText:name})}).first().click();}
 await page.evaluate(()=>FrommGlowME.setRailOpen(true));
 await page.locator('#rooms .room',{hasText:name}).first().click();
}
async function pickKind(page,key){
 const labels={all:'전체 대화',media:'미디어',image:'사진',video:'영상',sound:'음성',vote:'투표'};
 if(await isPC(page)){
  await page.locator('#pcFilterPicker').click();
  await page.waitForFunction(()=>{const p=document.querySelector('#pcPicker');return !p.hidden&&p.dataset.kind==='filter';});
  await page.locator('#pcPickerList [role="menuitemradio"]').filter({has:page.locator('.pc-picker-name',{hasText:labels[key]})}).first().click();
 }else{
  await page.evaluate(()=>FrommGlowME.setRailOpen(true));
  await page.locator(`[data-glow-nav="${key}"]`).click();
 }
 await page.waitForFunction(key=>state.filter===key&&!document.querySelector('#pcFilterPicker').dataset.busy,key);
}
async function openSettings(page){
 if(await isPC(page))await openArtistList(page);
 else await page.evaluate(()=>FrommGlowME.setRailOpen(true));
 await page.locator('#glassSettingsBtn').click();
 await page.waitForFunction(()=>document.querySelector('#glassSettingsDialog')?.open);
}
// The rail's cursor lens only exists where the rail is shown. PC has no rail (option 가): once the
// controls' optics are ready, no rail lens may be built, even after the pointer visits the left edge.
// Returns false where the rail is shown, so the rail lens checks run there unchanged.
async function noRailLens(page){
 if(await page.locator('#sidebar').isVisible())return false;
 await page.waitForFunction(()=>document.querySelector('#chatToolsBtn .control-glass-surface')?.style.backdropFilter.includes('url('));
 await page.mouse.move(2,300,{steps:3});await page.waitForTimeout(300);
 assert.equal(await page.evaluate(()=>document.querySelectorAll('.rail-pointer-light .control-glass-surface,.rail-lens-surface').length),0,'PC without the rail builds no rail lens');
 return true;
}
module.exports={isPC,openArtistList,artistNames,pickArtist,pickKind,openSettings,noRailLens};
