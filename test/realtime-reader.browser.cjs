'use strict';
// The open conversation and its realtime reader: being connected is not enough to ask the message list less often, it must
// have brought something; a sign-in the server refuses (401) is not tried again every minute. Synthetic messages only.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {serve,open}=require('./helpers/phase3-fixture.cjs');
async function room(browser,url,{refused=false,claims={claims:{accessHostChatRoomIds:['host-a']}}}={}){
 const view=await open(browser,url,{width:1440,height:900}),{page}=view,asked=[],reader=[];
 const rows=Array.from({length:40},(_,i)=>({messageId:'old'+i,userType:'star',type:'text',content:'합성 메시지 '+i,createdAt:Date.now()-(60-i)*60000}));
 await page.route('**/*',async route=>{
  let u=new URL(route.request().url());if(u.pathname==='/__fromm_proxy')u=new URL(u.searchParams.get('url'));
  const answer=(body,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)}).catch(()=>{});
  if(u.pathname==='/v2/auth/signin/firebase/secure/reader'){reader.push(Date.now());return refused?answer({success:false,code:100,message:'잘못된 인증입니다.'},401):answer({success:true,data:{accessToken:'x.'+Buffer.from(JSON.stringify(claims)).toString('base64url')+'.x'}});}
  if(!/^\/v2\/chat\/message\/host-a\/messages$/.test(u.pathname))return route.fallback();
  asked.push(Date.now());const from=Date.parse(u.searchParams.get('findStartAt')),to=Date.parse(u.searchParams.get('findEndAt'));
  return answer({success:true,data:{messages:rows.filter(m=>m.createdAt>=from&&m.createdAt<=to).reverse()}});
 });
 await page.evaluate(()=>{
  // (The open conversation and the alerts each have their own connection.)
  window.__subs=[];window.__push=list=>__subs.forEach(send=>send(list));window.__waits=[];const later=window.setTimeout;window.setTimeout=(run,ms,...rest)=>{if(ms>=60000)__waits.push(ms);return later(run,ms,...rest);};
  FrommConversation.loadFirebase=async()=>({inMemoryPersistence:'memory',initializeApp:()=>({}),initializeAuth:()=>({}),signInWithCustomToken:async()=>{},initializeFirestore:()=>({}),collection:()=>({}),where:()=>({}),query:()=>({}),terminate:async()=>{},deleteApp:async()=>{},
   onSnapshot:(_q,_o,next)=>{const send=list=>next({metadata:{fromCache:false},docChanges:()=>list.map(()=>({type:'added',doc:{id:'x',data:()=>({})}}))});__subs.push(send);setTimeout(()=>send([]),30);return()=>{};}});
  FrommUnread.setPrefs({sound:false,desktop:false});setActiveAuth('reader-token','reader-device','reader@example.test');
  state.rooms=[{id:'fan-a',hostChatRoomId:'host-a',host:{nick:'아티스트 A',profileUrlThumbnail:'https://fixture.test/avatar.svg'}}];
  const list=document.querySelector('#rooms');list.replaceChildren();const b=document.createElement('button');b.className='room';b.onclick=()=>selectRoom(0,b);list.append(b);selectRoom(0,b);
 });
 await page.waitForFunction(()=>state.chatHistoryComplete&&state.messages.length>=40,null,{timeout:15000});
 return {...view,rows,asked,reader};
}
const pause=ms=>new Promise(done=>setTimeout(done,ms));
const cases={
 async 'connected, nothing brought yet'(browser,url){
  const t=await room(browser,url);await t.page.waitForFunction(()=>FrommConversation.status.push,null,{timeout:15000});
  // Past the question that was already on its way when the connection came.
  await pause(4500);t.rows.push({messageId:'new-1',userType:'star',type:'text',content:'합성 새 메시지',createdAt:Date.now()});const from=Date.now();
  await t.page.waitForFunction(()=>state.messages.some(m=>m.messageId==='new-1'),null,{timeout:9000});console.log('  seen after',((Date.now()-from)/1000).toFixed(1)+'s');
  // Once it has brought something the list is asked when there is news, and once a minute.
  await t.page.evaluate(()=>__push([1]));await pause(17500);const before=t.asked.length;await pause(8000);assert.ok(t.asked.length-before<=1,'asked less often '+(t.asked.length-before));
  assert.deepEqual(t.errors,[]);await t.context.close();
 },
 async 'refused by the server'(browser,url){
  const t=await room(browser,url,{refused:true});await t.page.waitForFunction(()=>__waits.includes(600000),null,{timeout:15000});
  assert.equal(await t.page.evaluate(()=>__waits.filter(ms=>ms===60000).length),0,'not again in a minute');await pause(5000);assert.equal(t.reader.length,2,'asked once for the conversation and once for the alerts');
  t.rows.push({messageId:'new-2',userType:'star',type:'text',content:'합성 새 메시지',createdAt:Date.now()});await t.page.waitForFunction(()=>state.messages.some(m=>m.messageId==='new-2'),null,{timeout:9000});
  assert.deepEqual(t.errors,[]);await t.context.close();
 },
 async 'the room is not permitted'(browser,url){
  const t=await room(browser,url,{claims:{claims:{accessHostChatRoomIds:['host-z']}}});await pause(2500);assert.equal(await t.page.evaluate(()=>FrommConversation.status.push),false);assert.equal(await t.page.evaluate(()=>__subs.length),0,'no subscription');
  assert.deepEqual(t.errors,[]);await t.context.close();
 }
};
(async()=>{const server=await serve(),browser=await chromium.launch({...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{})});try{
 const only=process.argv[2],done=await Promise.allSettled(Object.entries(cases).filter(([name])=>!only||name===only).map(async([name,run])=>{try{await run(browser,server.url);console.log('ok',name);}catch(error){throw new Error(name+': '+(error.message||error));}}));
 const failed=done.filter(x=>x.status==='rejected').map(x=>x.reason.message);if(failed.length)throw new Error(failed.join('\n'));
}finally{await browser.close();await server.close();}})().catch(error=>{console.error(error.message||error);process.exitCode=1;});
