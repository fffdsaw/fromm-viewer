'use strict';
// Synthetic subscriptions only. Artist order: name order by default, per-account custom order when ON (PC setting).
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {serve,open}=require('./helpers/phase3-fixture.cjs');
const rooms=[['h','송하영'],['oh','쩡이 💙'],['x','다른 그룹 가수'],['j','박지원'],['a','아린']].map(([id,nick])=>({id:'fixture-'+id,hostChatRoomId:'host-'+id,host:{nick}}));
const byName=['다른 그룹 가수','박지원','송하영','아린','쩡이 💙'];
(async()=>{const server=await serve(),browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{})});
try{
 for(const width of [1440]){
  const webgl={newContext:async options=>{const c=await browser.newContext(options);await c.addInitScript(()=>{try{localStorage.setItem('fromm.webglGlass.v1','controls');}catch{}});return c;}}; // the library's WebGL switch, as with a GPU
  const {page,context,errors}=await open(webgl,server.url,{width});
  // Names only: the unread badge (aria-hidden, "0" while hidden) may be added by its own sync at any time.
  const sidebar=()=>page.locator('#rooms .room').evaluateAll(list=>list.map(b=>{const copy=b.cloneNode(true);copy.querySelector('.rail-unread')?.remove();return copy.textContent;}));
  const aligned=()=>page.evaluate(()=>[...document.querySelectorAll('#rooms .room')].every((button,i)=>{const copy=button.cloneNode(true);copy.querySelector('.rail-unread')?.remove();return copy.textContent===state.rooms[i]?.host?.nick;}));
  const load=scope=>page.evaluate(([rooms,scope])=>{setActiveAuth('synthetic','synthetic',scope);state.rooms=rooms.map(room=>({...room}));state.room=state.rooms.find(room=>room.hostChatRoomId==='host-j');renderRoomButtons();},[rooms,scope]);
  await load('first@example.test');
  assert.deepEqual(await sidebar(),byName,'default sidebar order is 가나다순');
  assert.ok(await aligned(),'buttons and state.rooms share one order');
  assert.equal(await page.locator('#rooms .room.active').evaluate(b=>{const copy=b.cloneNode(true);copy.querySelector('.rail-unread')?.remove();return copy.textContent;}),'박지원','active room keeps its highlight after sorting');

  await page.evaluate(()=>FrommGlowME.setRailOpen(true));await page.locator('#glassSettingsBtn').click();await page.locator('[data-settings-tab="general"]').click();
  const toggle=page.getByRole('switch',{name:'아티스트 순서 직접 정하기',exact:true}),list=page.locator('#artistOrderList'),names=()=>list.locator('.artist-order-name').allTextContents();
  await toggle.scrollIntoViewIfNeeded();
  assert.equal(await toggle.getAttribute('aria-checked'),'false','custom order is OFF by default');
  assert.equal(await list.isHidden(),true);
  // The switch travels like the other settings switches and the list unfolds.
  const art=()=>toggle.locator('canvas').evaluate(c=>c.toDataURL());
  const resting=await art();
  // The unfolding lasts 0.2 seconds: it is looked for in the page, in the frame after the click (asked from here it could be over on a busy machine).
  await list.evaluate(el=>{window.orderUnfolds=null;document.querySelector('#artistOrderCustom').addEventListener('click',()=>requestAnimationFrame(()=>{window.orderUnfolds=el.getAnimations().length>0;}),{once:true});});
  await toggle.click();
  assert.equal(await toggle.getAttribute('aria-checked'),'true');
  assert.ok(await (await page.waitForFunction(()=>window.orderUnfolds!==null&&{seen:window.orderUnfolds})).evaluate(e=>e.seen),'the list opens with the same height animation as the save-folder list');
  const moving=await art();await page.waitForTimeout(700);const settled=await art();
  assert.notEqual(moving,settled,'the switch animates instead of snapping');
  assert.notEqual(settled,resting);
  assert.deepEqual(await names(),byName,'turning ON starts from the current name order');
  assert.equal(await list.locator('button').count(),0,'no up/down buttons');
  // Drag only: held card follows the pointer and the other cards slide aside.
  const dragRow=async(id,targetId,{check=false}={})=>{
   const from=await list.locator(`[data-artist-order="${id}"]`).boundingBox(),to=await list.locator(`[data-artist-order="${targetId}"]`).boundingBox();
   await page.mouse.move(from.x+from.width/2,from.y+from.height/2);await page.mouse.down();
   for(let i=1;i<=12;i++)await page.mouse.move(from.x+from.width/2,from.y+from.height/2+(to.y-from.y)*i/12);
   if(check){
    const pushed=await list.evaluate(el=>[...el.querySelectorAll('.artist-order-row:not(.dragging)')].filter(row=>row.style.transform).length);
    assert.ok(pushed>0,'other cards are pushed aside while dragging');
    assert.equal(await list.locator('.artist-order-row.dragging').count(),1);
    await page.waitForTimeout(60);
    assert.ok(await list.evaluate(el=>[...el.querySelectorAll('.artist-order-row:not(.dragging)')].some(row=>getComputedStyle(row).transitionDuration!=='0s')),'pushed cards slide with a transition');
   }
   await page.mouse.up();
   await page.waitForFunction(()=>!document.querySelector('#artistOrderList .dragging'));
  };
  await dragRow('host-oh','host-h',{check:true});
  const custom=['다른 그룹 가수','박지원','쩡이 💙','송하영','아린'];
  assert.deepEqual(await names(),custom,'dropping places the card at the hovered slot');
  assert.equal(await page.evaluate(()=>document.activeElement.dataset.artistOrder),'host-oh','focus stays on the moved artist');
  assert.deepEqual(await sidebar(),custom,'the sidebar follows the custom order immediately');
  assert.ok(await aligned());
  await dragRow('host-a','host-x');
  assert.deepEqual(await names(),['아린',...custom.slice(0,4)],'dragging upward to the top');
  // Keyboard alternative: Alt+↓ moves the focused artist one step.
  for(let i=0;i<4;i++)await page.keyboard.press('Alt+ArrowDown');
  assert.deepEqual(await names(),custom,'Alt+arrow keys move the focused artist');
  // Escape cancels a drag in progress.
  {const row=await list.locator('[data-artist-order="host-x"]').boundingBox();await page.mouse.move(row.x+40,row.y+row.height/2);await page.mouse.down();await page.mouse.move(row.x+40,row.y+row.height*3);
   await page.keyboard.press('Escape');await page.mouse.up();await page.waitForTimeout(300);
   assert.deepEqual(await names(),custom,'Escape restores the order');assert.equal(await page.locator('#glassSettingsDialog').evaluate(d=>d.open),true,'Escape cancels the drag without closing settings');}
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
  console.log(`${width}: name order default, custom ON/OFF, drag with push-aside motion, Alt+arrows, animated switch/list, sidebar/save-folder/member order, per-account storage PASS`);
 }
}finally{await browser.close();await server.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
