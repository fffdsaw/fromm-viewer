'use strict';
// Synthetic subscriptions only. Artist order: name order by default, per-account custom order when ON (PC setting).
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {serve,open}=require('./helpers/phase3-fixture.cjs');
const rooms=[['h','송하영'],['oh','쩡이 💙'],['x','다른 그룹 가수'],['j','박지원'],['a','아린']].map(([id,nick])=>({id:'fixture-'+id,hostChatRoomId:'host-'+id,host:{nick}}));
const byName=['다른 그룹 가수','박지원','송하영','아린','쩡이 💙'];
(async()=>{const server=await serve(),browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{})});
try{
 for(const width of [1440]){
  const {page,context,errors}=await open(browser,server.url,{width});
  const sidebar=()=>page.locator('#rooms .room').allTextContents();
  const aligned=()=>page.evaluate(()=>[...document.querySelectorAll('#rooms .room')].every((button,i)=>button.textContent===state.rooms[i]?.host?.nick));
  const load=scope=>page.evaluate(([rooms,scope])=>{setActiveAuth('synthetic','synthetic',scope);state.rooms=rooms.map(room=>({...room}));state.room=state.rooms.find(room=>room.hostChatRoomId==='host-j');renderRoomButtons();},[rooms,scope]);
  await load('first@example.test');
  assert.deepEqual(await sidebar(),byName,'default sidebar order is 가나다순');
  assert.ok(await aligned(),'buttons and state.rooms share one order');
  assert.equal(await page.locator('#rooms .room.active').textContent(),'박지원','active room keeps its highlight after sorting');

  await page.evaluate(()=>FrommGlowME.setRailOpen(true));await page.locator('#glassSettingsBtn').click();await page.locator('[data-settings-tab="general"]').click();
  const toggle=page.getByRole('switch',{name:'아티스트 순서 직접 정하기',exact:true}),list=page.locator('#artistOrderList'),names=()=>list.locator('.artist-order-name').allTextContents();
  await toggle.scrollIntoViewIfNeeded();
  assert.equal(await toggle.getAttribute('aria-checked'),'false','custom order is OFF by default');
  assert.equal(await list.isHidden(),true);
  await toggle.click();
  assert.equal(await toggle.getAttribute('aria-checked'),'true');
  assert.deepEqual(await names(),byName,'turning ON starts from the current name order');
  await page.getByRole('button',{name:'쩡이 💙 위로',exact:true}).click();
  await page.getByRole('button',{name:'쩡이 💙 위로',exact:true}).click();
  const custom=['다른 그룹 가수','박지원','쩡이 💙','송하영','아린'];
  assert.deepEqual(await names(),custom,'arrow buttons move one step');
  assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('aria-label')),'쩡이 💙 위로','focus follows the moved artist');
  assert.deepEqual(await sidebar(),custom,'the sidebar follows the custom order immediately');
  assert.ok(await aligned());
  if(width>700){
   await list.locator('[data-artist-order="host-a"]').dragTo(list.locator('[data-artist-order="host-x"]'));
   assert.deepEqual(await names(),['아린',...custom.slice(0,4)],'drag and drop reorders on PC');
   await list.locator('[data-artist-order="host-a"]').dragTo(list.locator('[data-artist-order="host-h"]'));
  }
  assert.deepEqual(await names(),custom);
  // Save-folder rows and the channel member menu use the same order source.
  assert.deepEqual(await page.evaluate(()=>subscribedSaveArtists().map(a=>a.id)),['host-x','host-j','host-oh','host-h','host-a']);
  assert.deepEqual(await page.evaluate(()=>FrommArtistOrder.rankNames(['효정','미미','아린'],state.rooms,'OH MY GIRL')),['효정','아린','미미'],'channel members follow matching subscribed rooms; others by name');
  // OFF returns to name order but keeps the saved custom order for later.
  await toggle.click();
  assert.deepEqual(await sidebar(),byName);
  assert.deepEqual(await page.evaluate(()=>FrommArtistOrder.rankNames(['효정','미미','아린'],state.rooms,'OH MY GIRL')),['미미','아린','효정']);
  await toggle.click();
  assert.deepEqual(await names(),custom,'turning ON again restores the saved order');
  await page.locator('#glassSettingsDialog .glass-settings-done').click();

  // Another account in the same browser starts from its own default.
  await load('second@example.test');
  assert.deepEqual(await sidebar(),byName,'a different account does not inherit the custom order');
  await load('first@example.test');
  assert.deepEqual(await sidebar(),custom,'the first account keeps its order');
  const stored=await page.evaluate(()=>Object.keys(localStorage).filter(key=>key.startsWith('fromm.artistOrder.v1:')).sort());
  assert.deepEqual(stored,['fromm.artistOrder.v1:first@example.test'],'only the account that changed its order stores one');
  assert.deepEqual(JSON.parse(await page.evaluate(()=>localStorage.getItem('fromm.artistOrder.v1:first@example.test'))),{custom:true,order:['host-x','host-j','host-oh','host-h','host-a']},'only room IDs and the switch are stored');
  // Clicking a reordered button opens that artist.
  await page.evaluate(()=>FrommGlowME.setRailOpen(true));
  await page.locator('#rooms .room',{hasText:'송하영'}).click();
  assert.equal(await page.evaluate(()=>state.room.hostChatRoomId),'host-h');
  assert.deepEqual(errors,[]);await context.close();
  console.log(`${width}: name order default, custom ON/OFF, arrows${width>700?'/drag':''}, sidebar/save-folder/member order, per-account storage PASS`);
 }
}finally{await browser.close();await server.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
