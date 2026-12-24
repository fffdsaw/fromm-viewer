'use strict';
// PC ⌘A / Ctrl+A selects every media item with nothing selected yet, and coming back from
// Channel returns to the place the reader left (user choice 2026-12-10). Synthetic messages only.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {serve,open}=require('./helpers/phase3-fixture.cjs');
const {seedCollection}=require('./helpers/collection-fixture.cjs');
(async()=>{const server=await serve(),browser=await chromium.launch();try{
 const {page,context,errors}=await open(browser,server.url,{width:1440,height:900});
 await page.evaluate(()=>{state.chatHistoryComplete=true;state.hasMoreMessages=false;state.messages=state.chatMessages=Array.from({length:600},(_,i)=>({messageId:'m'+i,type:i%3?'image':'video',userType:'star',createdAt:1791534600000+i*60000,content:'https://fixture.test/photo.svg'}));buildMediaSequences();});
 await page.evaluate(async()=>{await setFilter('media');});await page.waitForTimeout(300);
 const selected=()=>page.evaluate(()=>state.selected.size);
 assert.equal(await selected(),0);
 assert.equal(await page.locator('#selectAllBtn').isVisible(),false,'the selection capsule stays hidden with nothing selected');
 // Both modifier spellings; a second press keeps everything selected (no toggle).
 for(const key of ['Meta+a','Control+a']){
  await page.evaluate(()=>{state.selected.clear();syncDownloadSelection();});
  await page.locator('#timeline').click({position:{x:4,y:4}}).catch(()=>{});await page.evaluate(()=>{state.selected.clear();syncDownloadSelection();});
  await page.keyboard.press(key);await page.waitForFunction(()=>state.selected.size===600);
  await page.keyboard.press(key);await page.waitForTimeout(150);assert.equal(await selected(),600,key+' twice still selects all');
  assert.equal(await page.locator('#selectAllBtn').isVisible(),true,'the capsule appears after the shortcut');
 }
 // Typing keeps the field's own select-all; an open dialog is left alone.
 await page.evaluate(()=>{state.selected.clear();syncDownloadSelection();const input=document.createElement('input');input.id='typing';input.value='합성 글자';document.body.append(input);input.focus();});
 await page.keyboard.press('Control+a');await page.waitForTimeout(150);
 assert.equal(await selected(),0,'typing in a field is not a media selection');
 assert.equal(await page.evaluate(()=>{const i=document.querySelector('#typing');return i.selectionStart===0&&i.selectionEnd===i.value.length;}),true);
 await page.evaluate(()=>{document.querySelector('#typing').remove();const d=document.createElement('dialog');d.id='openDialog';document.body.append(d);d.showModal();});
 await page.keyboard.press('Control+a');await page.waitForTimeout(150);assert.equal(await selected(),0,'an open dialog keeps ⌘A');
 await page.evaluate(()=>{const d=document.querySelector('#openDialog');d.close();d.remove();});
 // 전체대화 keeps the browser's text select-all.
 await page.evaluate(async()=>{await setFilter('all');});await page.waitForTimeout(400);
 await page.keyboard.press('Control+a');await page.waitForTimeout(150);assert.equal(await selected(),0,'전체대화 is not a media selection');
 // Coming back from Channel (header link) starts where the reader left, in 미디어 and in 전체대화.
 const where=()=>page.evaluate(()=>{const first=[...document.querySelectorAll('#timeline [data-message-id]')].find(el=>el.getBoundingClientRect().bottom>150);return {y:Math.round(scrollY),first:first?.dataset.messageId};});
 for(const filter of ['media','all']){
  await page.evaluate(async f=>{await setFilter(f);},filter);await page.waitForTimeout(500);
  await page.evaluate(()=>{FrommViewState.cancel();scrollTo(0,Math.round(document.documentElement.scrollHeight*0.4));});await page.waitForTimeout(400);
  const before=await where();assert.ok(before.y>1000,filter+' scrolled into the list '+JSON.stringify(before));
  await page.locator('[data-pc-view="channel"]').click();await page.waitForFunction(()=>state.filter==='live');
  await seedCollection(page,'channel',2,'all');await page.evaluate(()=>scrollTo(0,600));await page.waitForTimeout(200);
  await page.evaluate(async f=>{await setFilter(f);},filter);await page.waitForTimeout(1200);
  // (Without a graphics card the first picture of the list alone can take two seconds.)
  let after=await where();for(let i=0;i<30&&after.first!==before.first;i++){await page.waitForTimeout(250);after=await where();}
  assert.equal(after.first,before.first,filter+' returns to the item the reader left '+JSON.stringify({before,after}));
  assert.ok(Math.abs(after.y-before.y)<40,filter+' returns to the same place '+JSON.stringify({before,after}));
 }
 assert.deepEqual(errors,[]);await context.close();
 // Phones: no shortcut handling.
 const phone=await open(browser,server.url,{width:390,height:844});
 await phone.page.evaluate(async()=>{state.chatHistoryComplete=true;state.hasMoreMessages=false;state.messages=state.chatMessages=Array.from({length:6},(_,i)=>({messageId:'p'+i,type:'image',userType:'star',createdAt:1791534600000+i*60000,content:'https://fixture.test/photo.svg'}));buildMediaSequences();await setFilter('media');});
 await phone.page.keyboard.press('Control+a');await phone.page.waitForTimeout(150);
 assert.equal(await phone.page.evaluate(()=>state.selected.size),0,'phones keep their layout and keys');
 await phone.context.close();
 console.log('PC ⌘A/Ctrl+A select-all (no toggle, fields/dialogs/전체대화 untouched, phones unchanged) and 미디어/전체대화 return to the reader place after Channel PASS');
}finally{await browser.close();await server.close();}})().catch(error=>{console.error(error);process.exitCode=1;});
