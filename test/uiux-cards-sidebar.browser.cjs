'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {serve,open}=require('./helpers/phase3-fixture.cjs'),{isPC,openArtistList}=require('./helpers/pc-header.cjs');
(async()=>{const s=await serve(),browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{})});try{
 for(const [width,height] of [[1440,900],[900,560],[390,844]]){
  const {page:p,context,errors}=await open(browser,s.url,{width,height});
  // PC picks the artist and the conversation kind from the header lists; the phone keeps the rail.
  const pc=await isPC(p),list=pc?'#pcPickerList':'#rooms',avatar=pc?'.pc-picker-avatar':'#rooms .room .rail-avatar';
  if(pc)await openArtistList(p);else await p.evaluate(()=>FrommGlowME.setRailOpen(true));
  await p.locator(avatar).last().scrollIntoViewIfNeeded();
  const last=await p.locator(avatar).last().boundingBox(),area=await p.locator(list).boundingBox();
  assert.ok(last.y>=area.y&&last.y+last.height<=area.y+area.height,'last avatar fits completely within artist scroller');
  assert.equal(Math.round(last.width),32,'existing avatar size retained');
  if(pc){await p.keyboard.press('Escape');await p.locator('#pcFilterPicker').click();await p.waitForFunction(()=>document.querySelector('#pcPicker').dataset.kind==='filter');}
  assert.match(await p.locator(pc?'#pcPickerList .pc-picker-item:has-text("음성") path':'[data-glow-nav="sound"] path').first().getAttribute('d'),/M12 3v18/,'audio tab uses waveform');
  if(pc)await p.keyboard.press('Escape');
  await p.evaluate(()=>{FrommGlowME.setRailOpen(false);state.filter='all';render();scrollTo(0,0)});
  await p.evaluate(()=>{state.messages.push({messageId:'outgoing-name',userType:'fan',type:'text',content:'Synthetic outgoing',createdAt:1791534600000+181*60000});state.chatMessages=state.messages;render();});assert.equal(await p.locator('[data-message-id="outgoing-name"] .bubble>.meta').count(),0,'outgoing name label removed');assert.equal(await p.locator('[data-message-id="outgoing-name"] .chat-message-time').count(),1,'outgoing time retained');
  const text=p.locator('.msg.star .bubble:has(>.text)').first();
  assert.equal(await text.locator(':scope > .meta').count(),0,'incoming text omits repeated artist name');
  assert.equal(await text.locator('..').locator('.chat-message-time').count(),1,'message time remains outside the card');
  const quote=p.locator('.reply-quote').first();assert.ok(await quote.count());assert.notEqual(await quote.evaluate(el=>getComputedStyle(el).borderInlineStartWidth),'0px');
  await p.evaluate(()=>{for(const m of state.messages)if(['video','sound'].includes(normType(m.type)))m.content='https://fixture.test/photo.svg';});
  for(const filter of ['media','image','video','sound']){
   await p.evaluate(filter=>setFilter(filter),filter);
   assert.ok(await p.locator('.media-card').count()>0);assert.equal(await p.locator('.card-badge').count(),0,'type badge removed in '+filter);
   assert.ok(await p.locator('.card-download').count()>0,'download retained in '+filter);
  }
  await p.locator('.media-card').first().click({position:{x:20,y:20}});await p.waitForFunction(()=>state.selected.size===1);
  assert.equal(await p.locator('#saveSelectedBtn').isEnabled(),true);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);assert.deepEqual(errors,[]);
  await context.close();console.log(width+'x'+height+': avatar clipping, waveform, text/reply/time and badge-free selectable media PASS');
 }
}finally{await browser.close();await s.close()}})().catch(e=>{console.error(e);process.exitCode=1});
