'use strict';
// Replay hosts were remembered from the LIVE list (PR #194) until the user removed it on
// 2026-12-08 ("이후 라이브 누가 했는지 저장하는거 없애줘"): the LIVE list stores nothing, rooms
// stored before are dropped on load, and every PC Replay save goes to Live. Synthetic data only.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {serve,open,seed}=require('./helpers/phase3-fixture.cjs');
(async()=>{const server=await serve(),browser=await chromium.launch();try{
 const setup={newContext:async options=>{const c=await browser.newContext(options);await c.addInitScript(()=>{
  window.showDirectoryPicker=async()=>(await navigator.storage.getDirectory()).getDirectoryHandle('Base-fixture',{create:true});
  FileSystemHandle.prototype.requestPermission=async()=>'granted';
 });return c;}};
 const {page,context,errors}=await open(setup,server.url,{width:1440});
 let entranceCalls=0;
 await page.route('**/*',route=>{
  let u=new URL(route.request().url());if(u.pathname==='/__fromm_proxy')u=new URL(u.searchParams.get('url'));
  if(!u.pathname.endsWith('/live/entrances'))return route.fallback();
  entranceCalls++;
  return route.fulfill({contentType:'application/json',body:JSON.stringify({success:true,data:{liveRooms:[{channelId:'a',liveRoomId:'room-j',artiName:'박지원'}]}})});
 });
 const artists=()=>page.evaluate(()=>{state.rooms=[{id:'synthetic-h',hostChatRoomId:'host-h',host:{nick:'송하영'}},{id:'synthetic-j',hostChatRoomId:'host-j',host:{nick:'박지원'}}];});
 const storedKeys=()=>page.evaluate(()=>Object.keys(localStorage).filter(key=>key.startsWith('fromm.liveHosts.v1:')));
 // Rooms stored by the removed feature are dropped on the next load.
 await page.evaluate(()=>localStorage.setItem('fromm.liveHosts.v1:'+currentAccountScope(),JSON.stringify({'room-j':{name:'박지원',at:1}})));
 await page.reload();await seed(page);await artists();
 assert.deepEqual(await storedKeys(),[],'rooms stored before the removal are dropped');
 // The background LIVE probe and the LIVE view store nothing and still work.
 await page.evaluate(()=>probeLiveIndicator());
 assert.ok(entranceCalls>=1);
 assert.equal(await page.evaluate(()=>state.live.discoveryError),'');
 await page.evaluate(()=>{state.live.entrances=[{channelId:'a',liveRoomId:'room-h',artiName:'송하영'}];renderLiveEntrances();});
 assert.deepEqual(await storedKeys(),[],'the LIVE list stores no hosts');
 assert.equal(await page.evaluate(()=>typeof window.liveHostName),'undefined');
 // A Replay batch on PC asks once for the Live tab and keeps every Replay in Live itself.
 await page.evaluate(()=>FrommSaveFolder.open(currentAccountScope(),{change:true}));
 const posts=[{id:'r-j',type:'live_record',liveRoomId:'room-j',_channelId:'a',_channelName:'채널 A',title:'합성 Replay J'},
  {id:'r-h',type:'live_record',liveRoomId:'room-h',_channelId:'a',_channelName:'채널 A',title:'합성 Replay H'}];
 const routed=page.evaluate(async posts=>{const pick=await prepareViewerSaveFolders(posts,'replay');return posts.map(post=>FrommSaveFolder.path(pick(post)).join(' › '));},posts);
 const ask=page.locator('#saveFolderAskDialog');await ask.waitFor();
 assert.equal(await ask.locator('[data-ask-path]').textContent(),'Base-fixture › Live');
 await ask.locator('.save-ask-confirm').click();
 assert.deepEqual(await routed,['Base-fixture › Live','Base-fixture › Live'],'Replays stay in Live, even for a room seen on the LIVE list');
 assert.deepEqual(errors,[]);await context.close();
 console.log('LIVE list stores no hosts, earlier stored rooms dropped, Replay batch stays in Live PASS');
}finally{await browser.close();await server.close();}})().catch(error=>{console.error(error);process.exitCode=1;});
