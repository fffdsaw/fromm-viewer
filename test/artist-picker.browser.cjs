'use strict';
// Synthetic fixture only. PC: with no artist open the page itself lists the artists.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const {serve,open}=require('./helpers/phase3-fixture.cjs');
const out=process.env.PC_SCREENS_DIR;if(out)fs.mkdirSync(out,{recursive:true});
(async()=>{const server=await serve(),browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{})});
const leave=page=>page.evaluate(()=>{state.rooms=state.rooms.slice(0,12);state.room=null;state.messages=[];state.chatMessages=[];renderRoomButtons();render();});
try{
 {
  const {page,context,errors}=await open(browser,server.url,{width:1440,height:900});
  assert.equal(await page.locator('.artist-picker').count(),0,'an open artist shows the conversation, not the list');
  await leave(page);
  const cards=page.locator('.artist-pick');
  assert.equal(await cards.count(),12,'one card for each artist');
  assert.equal(await page.locator('#artistPickerTitle').textContent(),'누구의 대화를 볼까요?');
  await page.waitForFunction(()=>document.querySelector('#artistTitle').textContent==='Fromm Viewer');
  assert.equal(await page.locator('.artist-meta-line').isVisible(),false,'no media counts before an artist is open');
  assert.equal(await page.locator('#chatSearchDock').isVisible(),false,'nothing to search yet');
  // The order is the sidebar's order, and the names match it.
  assert.deepEqual(await cards.locator('b').allTextContents(),await page.locator('#rooms .room').evaluateAll(rows=>rows.map(row=>row.getAttribute('aria-label').split(' · ')[0])));
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(()=>Math.round(scrollY)),0,'the list starts at its top, wherever the last conversation was');
  assert.ok(await page.locator('#artistPickerTitle').evaluate(e=>e.getBoundingClientRect().top-document.querySelector('.viewer-header').getBoundingClientRect().bottom)>=24,'the heading is clear of the header');
  // Every card is inside the window and none overlap.
  const boxes=await cards.evaluateAll(list=>list.map(card=>{const r=card.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom];}));
  for(const [i,a] of boxes.entries()){
   assert.ok(a[0]>=0&&a[2]<=1440,'card inside the window');
   for(const b of boxes.slice(i+1))assert.ok(a[2]<=b[0]||b[2]<=a[0]||a[3]<=b[1]||b[3]<=a[1],'cards do not overlap');
  }
  // New messages appear on the card without drawing the list again.
  const kept=await page.evaluate(()=>{const count=FrommUnread.getCount;window.__first=document.querySelector('.artist-pick');return typeof count;});
  assert.equal(kept,'function');
  await page.evaluate(()=>{const real=window.FrommUnread;window.FrommUnread=new Proxy({},{get:(_,k)=>k==='getCount'?host=>host==='room-1'?3:host==='room-2'?100:0:Reflect.get(real,k)});FrommArtistPicker.counts();});
  const line=host=>page.locator(`.artist-pick[data-host="${host}"] .artist-pick-count`);
  assert.equal(await line('room-1').textContent(),'새 대화 3개');
  assert.equal(await line('room-2').textContent(),'새 대화 99개 이상');
  assert.equal(await line('room-0').textContent(),'새 대화 없음');
  assert.equal(await page.evaluate(()=>window.__first===document.querySelector('.artist-pick')),true);
  if(out)await page.screenshot({path:out+'/artist-picker.png'});
  // The photo tab without an artist offers the same list, and choosing keeps that tab.
  await page.evaluate(()=>setFilter('image'));
  await page.waitForFunction(()=>document.querySelectorAll('.artist-pick').length===12);
  await page.evaluate(()=>setFilter('all'));await page.waitForFunction(()=>state.filter==='all'&&document.querySelectorAll('.artist-pick').length===12);
  // Choosing opens that artist and marks the same row in the sidebar.
  const name=await page.locator('.artist-pick[data-host="room-4"] b').textContent();
  await page.locator('.artist-pick[data-host="room-4"]').click();
  await page.waitForFunction(()=>state.room?.hostChatRoomId==='room-4'&&!document.querySelector('.artist-picker'));
  await page.waitForFunction(n=>document.querySelector('#artistTitle').textContent===n,name);
  assert.equal(await page.locator('#rooms .room.active').getAttribute('aria-label'),name);
  // The counts and the search are back (drawn after the name).
  await page.locator('.artist-meta-line').waitFor({state:'visible'});await page.locator('#chatSearchDock').waitFor({state:'visible'});
  // Keyboard: Enter on a card.
  await leave(page);await page.locator('.artist-pick').nth(1).focus();
  const second=await page.locator('.artist-pick').nth(1).getAttribute('data-host');await page.keyboard.press('Enter');
  await page.waitForFunction(host=>state.room?.hostChatRoomId===host,second);
  // While the last artist is still being looked up, the list does not flash.
  await page.evaluate(()=>{const real=window.FrommConversation;window.FrommConversation=new Proxy({},{get:(_,k)=>k==='resuming'?true:Reflect.get(real,k)});});
  await leave(page);
  assert.equal(await page.locator('.artist-pick').count(),0);assert.match(await page.locator('#timeline').textContent(),/불러오는 중/);
  // No artists at all: the old sentence stays.
  await page.evaluate(()=>{state.rooms=[];renderRoomButtons();render();});
  assert.equal(await page.locator('#timeline .artist-select-prompt').textContent(),'아티스트를 선택해주세요.');
  assert.deepEqual(errors,[]);await context.close();
 }
 {
  const {page,context,errors}=await open(browser,server.url,{width:390,height:844});
  await leave(page);
  assert.equal(await page.locator('.artist-picker').count(),0,'phones keep their own screen');
  assert.equal(await page.locator('#timeline .artist-select-prompt').textContent(),'아티스트를 선택해주세요.');
  assert.deepEqual(errors,[]);await context.close();
 }
 // The account check that finds the last artist again: slow, then refused. The page must go on (it once drew itself again without end).
 for(const saved of [false,true]){
  const context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block'}),page=await context.newPage(),errors=[];let asked=0,answer;const held=new Promise(resolve=>answer=resolve);
  page.on('pageerror',e=>errors.push(e.message));
  await context.addInitScript(saved=>{
   localStorage.setItem('fromm_local_access_token_v1','synthetic');localStorage.setItem('fromm_local_device_id_v1','00000000-0000-4000-8000-000000000001');localStorage.setItem('fromm_token_expiry',String(Date.now()+864e5));
   if(saved)localStorage.setItem('fromm.conversation.lastRoom:user:synthetic-fan',JSON.stringify({roomId:'room-1',host:'room-1'}));
  },saved);
  await page.route('**/*',async route=>{
   let u=new URL(route.request().url());if(u.pathname==='/__fromm_proxy')u=new URL(u.searchParams.get('url'));
   if(u.origin===new URL(server.url).origin)return route.continue();if(!u.hostname.endsWith('frommyarti.com'))return route.abort();
   if(u.pathname.endsWith('/fan/profile')){asked++;await held;return route.fulfill({status:500,contentType:'application/json',body:'{"success":false}'});}
   const chatRooms=[0,1,2].map(i=>({id:'room-'+i,hostChatRoomId:'room-'+i,host:{nick:'아티스트 '+(i+1)}}));
   return route.fulfill({contentType:'application/json',body:JSON.stringify({success:true,data:u.pathname.endsWith('/fanFriendAndChatRooms')?{chatRooms}:{messages:[],posts:[],votes:[],isLast:true,nextCursor:null,channels:[],liveRooms:[]}})});
  });
  await page.goto(server.url);await page.waitForFunction(()=>document.querySelectorAll('#rooms .room').length===3);
  for(const end=Date.now()+5000;!asked&&Date.now()<end;)await page.waitForTimeout(20);assert.ok(asked,'the account is asked for');
  if(saved){await page.waitForFunction(()=>/불러오는 중/.test(document.querySelector('#timeline').textContent));assert.equal(await page.locator('.artist-pick').count(),0,'the last artist may open');}
  else await page.waitForFunction(()=>document.querySelectorAll('.artist-pick').length===3);
  answer();await page.waitForFunction(()=>document.querySelectorAll('.artist-pick').length===3,null,{timeout:8000});
  // Drawing the page again keeps the list, without asking again and again.
  await page.evaluate(()=>{render();render();});await page.waitForTimeout(600);assert.equal(await page.locator('.artist-pick').count(),3);assert.ok(asked<=2,`asked ${asked} times`);
  await page.locator('.artist-pick').nth(2).click();await page.waitForFunction(()=>state.room?.id==='room-2'&&!document.querySelector('.artist-picker'));
  assert.deepEqual(errors,[]);await context.close();
 }
 console.log('PASS artist picker');
}finally{await browser.close();await server.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
