'use strict';
// A Replay does not name who hosted it, and an ended live room can no longer be read.
// The LIVE list names the host while a broadcast is on: hosts seen there are kept per
// account, and a later PC Replay save goes into Live › member. Synthetic data only.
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
  return route.fulfill({contentType:'application/json',body:JSON.stringify({success:true,data:{liveRooms:[
   {channelId:'a',liveRoomId:'room-j',artiName:'박지원'},
   {channelId:'a',liveRoomId:'room-unnamed'}
  ]}})});
 });
 const artists=()=>page.evaluate(()=>{state.rooms=[{id:'synthetic-h',hostChatRoomId:'host-h',host:{nick:'송하영'}},{id:'synthetic-j',hostChatRoomId:'host-j',host:{nick:'박지원'}}];});
 const stored=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('fromm.liveHosts.v1:'+currentAccountScope())||'{}'));
 await artists();
 // The background LIVE probe (every 15 seconds while signed in) remembers named hosts only.
 await page.evaluate(()=>probeLiveIndicator());
 assert.ok(entranceCalls>=1);
 let hosts=await stored();
 assert.deepEqual(Object.keys(hosts),['room-j'],'a room without a host name is not remembered');
 assert.equal(hosts['room-j'].name,'박지원');
 // The LIVE view renders its own discovery result; rendering the same list changes nothing.
 await page.evaluate(()=>{state.live.entrances=[{channelId:'a',liveRoomId:'room-h',artiName:'송하영'}];renderLiveEntrances();});
 hosts=await stored();assert.deepEqual(Object.keys(hosts).sort(),['room-h','room-j']);
 // A Replay batch on PC asks once for the Live tab, then splits by the remembered host.
 await page.evaluate(()=>FrommSaveFolder.open(currentAccountScope(),{change:true}));
 const posts=[{id:'r-j',type:'live_record',liveRoomId:'room-j',_channelId:'a',_channelName:'채널 A',title:'합성 Replay J'},
  {id:'r-h',type:'live_record',liveRoomId:'room-h',_channelId:'a',_channelName:'채널 A',title:'합성 Replay H'},
  {id:'r-u',type:'live_record',liveRoomId:'room-unknown',_channelId:'a',_channelName:'채널 A',title:'합성 Replay U'}];
 const routed=page.evaluate(async posts=>{const pick=await prepareViewerSaveFolders(posts,'replay');return posts.map(post=>FrommSaveFolder.path(pick(post)).join(' › '));},posts);
 const ask=page.locator('#saveFolderAskDialog');await ask.waitFor();
 assert.equal(await ask.locator('[data-ask-path]').textContent(),'Base-fixture › Live');
 await ask.locator('.save-ask-confirm').click();
 assert.deepEqual(await routed,['Base-fixture › Live › 박지원','Base-fixture › Live › 송하영','Base-fixture › Live'],'known hosts get member folders; an unknown Replay stays in Live');
 // With the member switch off, every Replay goes to Live itself.
 await page.evaluate(()=>FrommSaveFolder.setMemberSplit(currentAccountScope(),false));
 assert.deepEqual(await page.evaluate(async posts=>{const pick=await prepareViewerSaveFolders(posts,'replay');return posts.map(post=>FrommSaveFolder.path(pick(post)).join(' › '));},posts),
  ['Base-fixture › Live','Base-fixture › Live','Base-fixture › Live']);
 await page.evaluate(()=>FrommSaveFolder.setMemberSplit(currentAccountScope(),true));
 // Remembered hosts survive a reload, stay per account, and are bounded.
 await page.reload();await seed(page);await artists();
 assert.equal(await page.evaluate(()=>liveHostName('room-j')),'박지원');
 await page.evaluate(()=>{const rooms=Array.from({length:520},(_,i)=>({channelId:'a',liveRoomId:'bulk-'+i,artiName:'합성 '+i}));rememberLiveHosts(rooms);});
 assert.equal(Object.keys(await stored()).length,500,'at most 500 rooms are kept');
 await page.evaluate(()=>setActiveAuth('other-token','other-device','other-fixture'));
 assert.equal(await page.evaluate(()=>liveHostName('room-j')),'','another account starts with no remembered hosts');
 // A broken stored value never breaks the LIVE list.
 await page.evaluate(()=>localStorage.setItem('fromm.liveHosts.v1:'+currentAccountScope(),'{broken'));
 await page.evaluate(()=>probeLiveIndicator());
 assert.equal(await page.evaluate(()=>state.live.discoveryError),'');
 assert.equal(await page.evaluate(()=>liveHostName('room-j')),'박지원','a broken value is replaced by the next LIVE list');
 assert.deepEqual(errors,[]);await context.close();
 console.log('LIVE hosts remembered per account, Replay batch saved into Live › member (unknown and switch-off stay in Live), reload, bound and broken value PASS');
}finally{await browser.close();await server.close();}})().catch(error=>{console.error(error);process.exitCode=1;});
