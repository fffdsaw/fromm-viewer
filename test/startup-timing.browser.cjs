'use strict';
// Synthetic fixture only. Startup work (2026-12-03):
// 1) a saved login shows this device's saved room list at once and checks the login
//    while it is visible; fresh rooms replace it in place, a rejected login removes it,
// 2) the room list request starts from the head script, once, before the page body loads,
// 4) FrommStartup() reports the startup steps, stalls and slow files without
//    tokens, IDs, URLs or content.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {serve,revealRail}=require('./helpers/phase3-fixture.cjs');
const TOKEN='synthetic-startup-token',DEVICE='synthetic-startup-device',EMAIL='startup@fixture.test';
const room=(n,name)=>({id:'room-'+n,hostChatRoomId:'host-'+n,chatRoomName:'방 '+n,encryptionKey:'synthetic-secret-'+n,encryptionSalt:'synthetic-salt',user:{userId:'synthetic-user'},
 host:{nick:name,userId:'synthetic-artist-'+n,profileUrlThumbnail:'https://fixture.test/avatar-'+n+'.svg',defaultNameOverseas:{ko:name,en:'Artist '+n}}});
(async()=>{const server=await serve();let browser;try{
 browser=await chromium.launch(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{});
 const context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block'});
 await context.addInitScript(([token,device,email])=>{
  if(sessionStorage.getItem('seeded'))return;sessionStorage.setItem('seeded','1');
  localStorage.setItem('fromm_local_access_token_v1',token);localStorage.setItem('fromm_local_device_id_v1',device);
  localStorage.setItem('fromm_login_email_v1',email);localStorage.setItem('fromm_token_expiry',String(Date.now()+3600e3));
 },[TOKEN,DEVICE,EMAIL]);
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 // Per-load fixture state: room list answer, whether it is held, and what was seen.
 let answer={status:200,rooms:[room(1,'아티스트 하나'),room(2,'아티스트 둘'),room(3,'아티스트 셋')]},hold=null,roomRequests=0,early=false,seen=()=>{};
 let roomsSeen=new Promise(r=>seen=r);
 await page.route('**/*',async route=>{
  let u=new URL(route.request().url());if(u.pathname==='/__fromm_proxy')u=new URL(u.searchParams.get('url'));
  if(u.hostname==='fixture.test')return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"/>'});
  if(u.origin===new URL(server.url).origin){
   // Hold a head script until the room request is seen: only an early request can arrive first.
   if(u.pathname.endsWith('/web-conversation.js'))early=await Promise.race([roomsSeen.then(()=>true),new Promise(r=>setTimeout(()=>r(false),4000))]);
   return route.continue();
  }
  if(u.pathname==='/v2/chat/fanFriendAndChatRooms'){
   roomRequests++;seen();if(hold)await hold;
   if(answer.status!==200)return route.fulfill({status:answer.status,contentType:'application/json',body:JSON.stringify({success:false,message:'fixture'})});
   return route.fulfill({contentType:'application/json',body:JSON.stringify({success:true,data:{chatRooms:answer.rooms}})});
  }
  if(/\/messages$/.test(u.pathname))return route.fulfill({contentType:'application/json',body:JSON.stringify({success:true,data:{messages:[
   {messageId:'s1',type:'text',userType:'star',content:'합성 시작 대화',createdAt:1791534600000,hostChatRoomId:u.pathname.split('/')[4]}],isLast:true,nextCursor:null}})});
  if(u.hostname.endsWith('frommyarti.com'))return route.fulfill({contentType:'application/json',body:JSON.stringify({success:true,data:{profile:{id:'synthetic-self'},channels:[],liveRooms:[],posts:[],votes:[]}})});
  return route.abort();
 });
 const load=async({held=false}={})=>{
  roomRequests=0;early=false;roomsSeen=new Promise(r=>seen=r);let release=()=>{};hold=held?new Promise(r=>release=r):null;
  await page.goto(server.url,{waitUntil:'domcontentloaded'});return release;
 };
 // Artist names without the unread count badge.
 const names=()=>page.locator('#rooms .room').evaluateAll(list=>list.map(b=>{const copy=b.cloneNode(true);copy.querySelector('.rail-unread')?.remove();return copy.textContent.trim();}));
 const key=()=>page.evaluate(()=>'fromm.rooms.v1:'+currentAccountScope());

 // First visit: no saved list, so the restore screen waits for the room request as before.
 const releaseFirst=await load({held:true});
 await roomsSeen;
 assert.equal(early,true,'the room request starts from the head script, before the page body');
 await page.waitForTimeout(150);
 assert.equal(await page.evaluate(()=>document.documentElement.classList.contains('auth-pending')),true,'without a saved list the login check stays pending');
 releaseFirst();
 await page.locator('#loginGate').waitFor({state:'hidden'});
 assert.deepEqual(await names(),['아티스트 둘','아티스트 셋','아티스트 하나']);
 assert.equal(roomRequests,1,'the early answer is used: one room request in total');
 const saved=await page.evaluate(k=>localStorage.getItem(k),await key());
 assert.ok(saved,'the room list is kept for the next start');
 for(const secret of ['synthetic-secret','synthetic-salt','synthetic-user','synthetic-artist',TOKEN,DEVICE])assert.ok(!saved.includes(secret),'the saved list keeps display fields only');
 assert.deepEqual(JSON.parse(saved).rooms.find(r=>r.id==='room-2'),{id:'room-2',hostChatRoomId:'host-2',chatRoomName:'방 2',host:{nick:'아티스트 둘',profileUrlThumbnail:'https://fixture.test/avatar-2.svg',defaultNameOverseas:{ko:'아티스트 둘',en:'Artist 2'}}});
 await revealRail(page);await page.locator('#rooms .room',{hasText:'아티스트 셋'}).click();
 await page.waitForFunction(()=>localStorage.getItem('fromm.conversation.lastRoom:'+currentAccountScope()));

 // Timing report: steps in order, Korean labels, nothing private.
 await page.waitForFunction(()=>FrommStartup.data().steps.content>0);
 const data=await page.evaluate(()=>FrommStartup.data()),report=await page.evaluate(()=>FrommStartup.report());
 for(const step of ['html','fcp','rooms-request','rooms-response','screen','room','content','dom-ready'])assert.ok(Number.isFinite(data.steps[step]),'records '+step);
 assert.ok(data.steps['rooms-request']<data.steps['rooms-response']&&data.steps['rooms-response']<=data.steps.screen&&data.steps.room<=data.steps.content);
 assert.match(report,/^Fromm Viewer 시작 기록/);assert.match(report,/채팅방 목록 요청 시작/);assert.match(report,/대화·사진 처음 보임/);assert.match(report,/화면 멈춤/);
 const diag=JSON.stringify(await page.evaluate(()=>FrommDiag().startup));
 for(const text of [diag,report,JSON.stringify(data)])for(const secret of [TOKEN,DEVICE,EMAIL,'host-','room-','합성','https://','?'])assert.ok(!text.includes(secret),'the startup report holds no private data: '+secret);
 assert.deepEqual(Object.keys(JSON.parse(diag)).sort(),['slowFiles','stalls','steps']);

 // Reload: the saved list shows and the last artist opens while the room request is still out.
 const releaseSecond=await load({held:true});
 await page.locator('#loginGate').waitFor({state:'hidden'});
 assert.deepEqual(await names(),['아티스트 둘','아티스트 셋','아티스트 하나'],'saved list visible before the room request returns');
 await page.waitForFunction(()=>state.room?.hostChatRoomId==='host-3');
 assert.equal(await page.locator('#artistTitle').textContent(),'아티스트 셋');
 assert.equal(await page.evaluate(()=>Number.isFinite(FrommStartup.data().steps['rooms-response'])),false);
 assert.equal(await page.evaluate(()=>state.room.encryptionKey),undefined);
 const before=await page.evaluate(()=>{window.selectedRoom=state.room;return FrommStartup.data().steps;});
 assert.ok(before['rooms-cache']<=before.screen);
 // Fresh list: renamed, removed and added artists; the open artist keeps its object and gains the full fields.
 answer={status:200,rooms:[room(3,'아티스트 셋 새 이름'),room(1,'아티스트 하나'),room(4,'아티스트 넷')]};
 releaseSecond();
 await page.waitForFunction(()=>Number.isFinite(FrommStartup.data().steps['rooms-response']));
 await page.waitForFunction(()=>document.querySelectorAll('#rooms .room').length===3&&state.rooms.some(r=>r.hostChatRoomId==='host-4'));
 assert.deepEqual(await names(),['아티스트 넷','아티스트 셋 새 이름','아티스트 하나']);
 assert.deepEqual(await page.evaluate(()=>[state.room===window.selectedRoom,state.room.encryptionKey,state.room.host.nick,document.querySelectorAll('#rooms .room.active').length]),[true,'synthetic-secret-3','아티스트 셋 새 이름',1]);
 assert.equal((await names())[1],'아티스트 셋 새 이름');
 assert.equal(await page.locator('#rooms .room').nth(1).evaluate(b=>b.classList.contains('active')),true,'the open artist stays highlighted');
 assert.equal(roomRequests,1);

 // The open artist left the account: its view closes.
 answer={status:200,rooms:[room(1,'아티스트 하나')]};
 const releaseThird=await load({held:true});
 await page.waitForFunction(()=>state.room?.hostChatRoomId==='host-3');
 releaseThird();
 await page.waitForFunction(()=>state.rooms.length===1&&!state.room);
 // PC lists the remaining artists in the page (2026-12-28), so the header no longer asks to choose one.
 assert.equal(await page.locator('#artistTitle').textContent(),'Fromm Viewer');
 assert.deepEqual(await page.locator('.artist-pick b').allTextContents(),['아티스트 하나']);
 assert.deepEqual(await names(),['아티스트 하나']);

 // A failing network keeps the saved list; a rejected login removes it and shows the form.
 answer={status:200,rooms:[room(1,'아티스트 하나'),room(2,'아티스트 둘')]};
 await load();await page.locator('#loginGate').waitFor({state:'hidden'});await page.waitForFunction(()=>state.rooms.length===2);
 answer={status:503};
 await load();
 await page.waitForFunction(()=>/목록 불러오기 실패/.test(document.querySelector('#scanState').textContent));
 assert.deepEqual(await names(),['아티스트 둘','아티스트 하나']);
 assert.equal(await page.locator('#loginGate').isHidden(),true);
 answer={status:401};
 const releaseRejected=await load({held:true});
 await page.locator('#loginGate').waitFor({state:'hidden'});
 releaseRejected();
 await page.locator('.login-panel').waitFor({state:'visible'});
 assert.match(await page.locator('#loginStatus').textContent(),/유효/);
 assert.deepEqual([await names(),await page.evaluate(()=>[state.rooms.length,state.room,document.querySelector('#artistTitle').textContent])],[[],[0,null,'아티스트를 선택하세요']]);

 // Logging out forgets this login's saved list.
 answer={status:200,rooms:[room(1,'아티스트 하나')]};
 await load();await page.locator('#loginGate').waitFor({state:'hidden'});
 const k=await key();
 assert.ok(await page.evaluate(k=>localStorage.getItem(k),k));
 await page.evaluate(()=>forgetSavedAuth());
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),k),null);
 // Without a saved login nothing is requested early.
 await load();await page.locator('.login-panel').waitFor({state:'visible'});
 assert.equal(roomRequests,0);assert.equal(await page.evaluate(()=>Number.isFinite(FrommStartup.data().steps['rooms-request'])),false);
 assert.match(await page.evaluate(()=>FrommStartup.report()),/로그인 화면 표시/);
 assert.deepEqual(errors,[]);await context.close();
 console.log('Startup: early room request (one request), saved room list first with in-place refresh, removed artist, network failure, rejected login, logout, and a private-data-free timing report PASS');
}finally{await browser?.close();await server.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
