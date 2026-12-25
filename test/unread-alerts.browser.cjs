'use strict';
// New-message alerts: the sound and the browser notification come when the realtime connection is slow, broken or
// lost, and while the tab is behind another one. Synthetic rooms and messages; Audio and Notification are recorded.
const assert=require('node:assert/strict');
const {chromium}=require('playwright'),{serve,open}=require('./helpers/phase3-fixture.cjs');
const pause=ms=>new Promise(r=>setTimeout(r,ms));
// The page looks again every 10 seconds; the rest is room for a slow machine.
const SOON=16000;

async function enter(browser,server,{reader=true,rest=true,restDelay=0,away=0,hold=false,blocked=false,room=null}={}){
 const {page,context,errors}=await open({newContext:async options=>{const c=await browser.newContext(options);await c.addInitScript(blocked=>{
  // (Playwright's own calls count as a gesture for the browser, so the first click is noted here.)
  window.__clicked=false;addEventListener('pointerdown',()=>{window.__clicked=true;},true);
  window.__hidden=false;window.__focus=true;window.__sounds=[];window.__blocked=0;window.__notices=[];
  Object.defineProperty(document,'hidden',{get:()=>window.__hidden});Object.defineProperty(document,'visibilityState',{get:()=>window.__hidden?'hidden':'visible'});document.hasFocus=()=>window.__focus&&!window.__hidden;
  HTMLMediaElement.prototype.play=function(){if(!this.src.includes('mellow-glass'))return Promise.resolve();
   if(blocked&&!window.__clicked){window.__blocked++;return Promise.reject(new DOMException('no gesture yet','NotAllowedError'));}
   window.__sounds.push(performance.now());return Promise.resolve();};
  window.Notification=class{static permission='granted';static requestPermission=async()=>'granted';constructor(title,options){window.__notices.push({title,...options});}close(){}};
 },blocked);return c;}},server.url,{width:1440,height:900,login:true});
 const rows={'host-a':[],'host-b':[]},calls=[],tones=[];page.on('request',q=>{if(q.url().includes('mellow-glass'))tones.push(q.url());});
 await page.route('**/*',async route=>{
  let u=new URL(route.request().url());if(u.pathname==='/__fromm_proxy')u=new URL(u.searchParams.get('url'));
  const answer=(body,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)}).catch(()=>{});
  if(u.pathname==='/v2/auth/signin/firebase/secure/reader')return reader?answer({success:true,data:{accessToken:'fixture.'+Buffer.from(JSON.stringify({claims:{accessHostChatRoomIds:['host-a','host-b']}})).toString('base64url')+'.x'}}):answer({success:false},500);
  const host=u.pathname.match(/^\/v2\/chat\/message\/([^/]+)\/messages$/)?.[1];if(!host)return route.fallback();
  calls.push({host,at:Date.now()});if(restDelay)await pause(restDelay);if(!rest)return answer({success:false},500);
  const from=Date.parse(u.searchParams.get('findStartAt')),to=Date.parse(u.searchParams.get('findEndAt'));
  return answer({success:true,data:{messages:rows[host].filter(m=>m.createdAt>=from&&m.createdAt<=to).reverse()}});
 });
 const star=(id,createdAt=Date.now(),more={})=>({messageId:id,userType:'star',type:'text',content:'합성 새 메시지 '+id,createdAt,...more});
 if(away)rows['host-b'].push(star('away',Date.now()-away/2));
 await page.evaluate(({away,hold,room})=>{
  setActiveAuth('alert-token','alert-device','alerts@example.test');
  const scope=currentAccountScope(),old=Date.now()-away;
  localStorage.setItem('fromm.viewer.alerts.v1:'+scope,JSON.stringify({sound:true,desktop:true}));
  if(away)localStorage.setItem('fromm.viewer.unread.v1:'+scope,JSON.stringify({seen:{'host-a':old,'host-b':old}}));
  // The realtime reader: a room's first answer can bring messages of long ago (or none, as seen on the real server 2026-12-25).
  window.__push={};window.__fail={};window.__hold=hold;
  FrommConversation.loadFirebase=async()=>({inMemoryPersistence:'memory',initializeApp:()=>({}),initializeAuth:()=>({}),signInWithCustomToken:async()=>{},initializeFirestore:()=>({}),collection:()=>({}),
   where:(key,op,value)=>({key,value}),query:(_c,host)=>host.value,terminate:async()=>{},deleteApp:async()=>{},
   onSnapshot:(host,_o,next,error)=>{window.__push[host]=next;window.__fail[host]=error;if(!window.__hold)setTimeout(()=>window.__send(host,window.__past||[]),50);return()=>{delete window.__push[host];};}});
  window.__send=(host,list,fromCache=false)=>window.__push[host]?.({metadata:{fromCache},docChanges:()=>list.map(m=>({type:'added',doc:{id:m.messageId,data:()=>({...m,hostChatRoomId:host})}}))});
  state.rooms=[['a','아티스트 A'],['b','아티스트 B']].map(([k,nick])=>({id:'fan-'+k,hostChatRoomId:'host-'+k,host:{nick,profileUrlThumbnail:'https://fixture.test/avatar.svg'}}));
  state.room=room===null?null:state.rooms[room];state.filter=room===null?'image':'all';
  const list=document.querySelector('#rooms');list.replaceChildren();state.rooms.forEach(r=>{const b=document.createElement('button');b.className='room';b.textContent=r.host.nick;list.append(b);});
  hideLoginGate();FrommUnread.sync();
 },{away,hold,room});
 // Ready: the rooms' readers are open (and up to date), or the connection has failed.
 await page.waitForFunction(({reader,hold})=>{const r=FrommUnread.report();return r.rooms===2&&(!reader?!!r.lastError:hold?Object.keys(window.__push).length===2:r.live===2);},{reader,hold},{timeout:30000,polling:50});
 const heard=()=>page.evaluate(()=>({sounds:window.__sounds.length,notices:window.__notices}));
 const wait=async(what,n=1,timeout=SOON)=>{const from=Date.now();await page.waitForFunction(n=>window.__sounds.length>=n&&window.__notices.length>=n,n,{timeout,polling:100}).catch(async()=>assert.fail(`${what}: no sound and notification within ${timeout/1000}s: ${JSON.stringify(await heard())}`));return Date.now()-from;};
 return {page,rows,calls,tones,star,heard,wait,done:async()=>{assert.deepEqual(errors,[]);await context.close();}};
}
const cases={
 async 'connection fails, tab behind another one'(b,s){
  const t=await enter(b,s,{reader:false});await pause(1500);assert.equal((await t.heard()).sounds,0,'nothing new, no sound');
  // Chrome does not load a page's first sound in a hidden tab (Playwright's tabs are never really hidden).
  assert.equal(t.tones.length,1,'the sound is loaded while the tab is in view');
  await t.page.evaluate(()=>{window.__hidden=true;document.dispatchEvent(new Event('visibilitychange'));});
  t.rows['host-b'].push(t.star('one'));const ms=await t.wait('hidden tab without the realtime connection');await t.done();return ms;
 },
 async 'arrives while still connecting'(b,s){
  const t=await enter(b,s,{hold:true,rest:false});await pause(1200);
  await t.page.evaluate(m=>{const old=Array.from({length:300},(_,i)=>({...m,messageId:'old'+i,createdAt:m.createdAt-9e6-i*1000}));for(const h of ['host-a','host-b'])window.__send(h,h==='host-b'?[...old,m]:old,true);},t.star('early'));
  const ms=await t.wait('a message in the first answer',1,3000),{notices}=await t.heard();assert.deepEqual(notices.map(n=>n.title),['아티스트 B'],'the history itself is no news');await t.done();return ms;
 },
 async 'came while away'(b,s){
  // The realtime answer and the list both bring it: one sound, whichever is first.
  const t=await enter(b,s,{away:600000,hold:true,restDelay:900});const m=t.rows['host-b'][0];
  await t.page.evaluate(m=>{window.__send('host-a',[]);window.__send('host-b',[m]);},m);
  const ms=await t.wait('coming back to a new message',1,3000);await pause(4000);const {sounds,notices}=await t.heard();assert.deepEqual([sounds,notices.length],[1,1],'told once');
  // Start over with the same account (as a reload does): still unread, not announced again.
  await t.page.evaluate(()=>{window.__hold=false;const start=email=>{setActiveAuth('alert-token','alert-device',email);FrommUnread.sync();};start('other@example.test');start('alerts@example.test');});await pause(2000);
  assert.equal(await t.page.evaluate(()=>FrommUnread.getCount('host-b')),1,'still counted as unread');assert.equal((await t.heard()).sounds,1,'not announced again after a reload');await t.done();return ms;
 },
 async 'connection lost, tab behind another one'(b,s){
  const t=await enter(b,s);await pause(1500);
  await t.page.evaluate(()=>{window.__hidden=true;document.dispatchEvent(new Event('visibilitychange'));for(const h of ['host-a','host-b'])window.__send(h,[],true);});
  t.rows['host-a'].push(t.star('lost'));const ms=await t.wait('hidden tab after the connection is lost');await t.done();return ms;
 },
 async 'connected: at once, with name, picture and text'(b,s){
  const t=await enter(b,s,{room:0});await pause(1500);const before=t.calls.length;
  const send=(host,m)=>t.page.evaluate(([host,m])=>window.__send(host,[m]),[host,m]);
  await send('host-b',t.star('first'));const ms=await t.wait('realtime message',1,2000);
  let {notices}=await t.heard();
  assert.deepEqual([notices[0].title,notices[0].body,notices[0].icon],['아티스트 B','합성 새 메시지 first','https://fixture.test/avatar.svg']);
  assert.equal(notices[0].silent,true,'the viewer plays its own sound');
  await pause(3600);await send('host-b',t.star('photo',Date.now(),{type:'image',content:'https://fixture.test/photo.svg'}));await t.wait('the next one',2,2000);
  ({notices}=await t.heard());assert.equal(notices[1].renotify,true,'a newer message pops up again over the last one');assert.equal(notices[1].body,'사진을 보냈어요.');
  // The open conversation: silent while it is looked at, told when another window has the focus.
  await send('host-a',t.star('seen'));await pause(500);assert.equal((await t.heard()).sounds,2,'no alert for the conversation in view');
  await pause(3100);await t.page.evaluate(()=>{window.__focus=false;});await send('host-a',t.star('unfocused'));await t.wait('another window in use',3,2000);
  await t.page.evaluate(()=>{window.__focus=true;window.dispatchEvent(new Event('focus'));});assert.equal(await t.page.evaluate(()=>FrommUnread.getCount('host-a')),0,'back in the window: read');
  // (PC: a room with new messages that is not open is asked for them once, for the moment it is opened. No reading again and again.)
  const ahead=()=>{const extra=t.calls.slice(before);assert.ok(extra.every(call=>call.host==='host-b'),'nothing for the open room');return extra;};
  await pause(12500);assert.equal(ahead().length,1,'no extra requests while connected');
  // Alerts off, connected: nothing more is asked.
  await t.page.evaluate(()=>FrommUnread.setPrefs({sound:false,desktop:false}));await pause(12500);const extra=ahead();assert.ok(extra.length===1||extra.length===2&&extra[1].at-extra[0].at>=29500,'no extra requests with the alerts off');// (30 s in the page; noted here some ms later)
  await t.done();return ms;
 },
 async 'connected, but nothing comes that way'(b,s){
  // The rooms are "up to date" and never bring anything: the message list is still asked every 10 seconds.
  const t=await enter(b,s);await pause(1500);t.rows['host-b'].push(t.star('unsent'));const ms=await t.wait('a message the realtime connection does not bring');
  assert.deepEqual(await t.page.evaluate(()=>{const r=FrommUnread.report();return [r.live,r.arrived];}),[2,0]);await t.done();return ms;
 },
 async 'connection refused, alerts off'(b,s){
  // The clock is moved on by half a minute instead of waiting for it.
  const t=await enter(b,s,{reader:false}),later=()=>t.page.evaluate(()=>{const now=Date.now;Date.now=()=>now.call(Date)+30000;});
  await t.page.evaluate(()=>FrommUnread.setPrefs({sound:false,desktop:false}));await pause(1000);t.rows['host-b'].push(t.star('quiet'));
  const from=Date.now();await later();await t.page.waitForFunction(()=>FrommUnread.getCount('host-b')===1,null,{timeout:SOON,polling:100}).catch(()=>assert.fail('the new message is not noticed with the alerts off'));const ms=Date.now()-from;
  assert.deepEqual([(await t.heard()).sounds,(await t.heard()).notices.length],[0,0],'counted, without a sound or a notification');
  const looks=()=>t.calls.filter(call=>call.host==='host-a').length,one=looks();await pause(11500);assert.equal(looks(),one,'every half minute, not every 10 seconds');
  await t.page.evaluate(()=>{window.__hidden=true;document.dispatchEvent(new Event('visibilitychange'));});await later();const before=t.calls.length;await pause(12500);
  assert.equal(t.calls.length,before,'nothing is asked while the tab is not in view');await t.done();return ms;
 },
 async 'sound waits for the first click'(b,s){
  const t=await enter(b,s,{blocked:true,away:600000});await t.page.waitForFunction(()=>window.__blocked>0&&window.__notices.length>0,null,{timeout:SOON});
  assert.equal((await t.heard()).notices[0].silent,false,'the notification makes the sound instead');
  await t.page.mouse.click(700,880);await t.page.waitForFunction(()=>window.__sounds.length===1,null,{timeout:2000});await t.page.mouse.click(700,880);await pause(300);
  assert.equal((await t.heard()).sounds,1,'once');
  // Settings: turning browser notifications on shows one, so a computer that blocks them is noticed at once.
  await t.page.evaluate(()=>{window.__notices.length=0;FrommUnread.setPrefs({desktop:false});const box=document.querySelector('#conversationDesktopEnabled');box.checked=true;box.dispatchEvent(new Event('change'));});
  await t.page.waitForFunction(()=>window.__notices.length===1);assert.match(await t.page.locator('#conversationAlertState').textContent(),/알림을 켰습니다/);await t.done();return 0;
 }
};
(async()=>{
 const server=await serve(),browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{})});
 try{
  const results=await Promise.allSettled(Object.entries(cases).map(async([name,run])=>{const ms=await run(browser,server);console.log(`${name}: PASS${ms?` (${(ms/1000).toFixed(1)}s)`:''}`);}));
  const failed=results.flatMap((r,i)=>r.status==='rejected'?[Object.keys(cases)[i]+': '+(r.reason?.message||r.reason)]:[]);
  if(failed.length)throw new Error(failed.join('\n'));
  console.log('new-message alerts ok');
 }finally{await browser.close();await server.close();}
})().catch(e=>{console.error(e.message||e);process.exitCode=1;});
