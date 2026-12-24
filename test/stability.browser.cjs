'use strict';
// PC, small faults that only show after a while or when a server does not answer (found in the check of 2026-12-24):
//  1. photos still loading far out of the window kept the browser at work for good (glass off)
//  2. messages that had left the chat stayed in memory
//  3. a LIVE list or a room list that is never answered held the LIVE check or the start of the page
//  4. one failed request stopped the loading of older messages until a refresh
// Synthetic messages and pictures only.   node test/stability.browser.cjs     SITE=<folder> checks another copy of the site
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const {serve,seed}=require('./helpers/phase3-fixture.cjs');
const svg='<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480"><rect width="640" height="480" fill="#94d9c4"/></svg>';
const rooms=[{id:'fan',hostChatRoomId:'host',chatRoomName:'',host:{nick:'합성 아티스트'}}],T0=Date.now()-3600e3;
const talk=Array.from({length:900},(_,i)=>({messageId:'m'+i,type:'text',userType:'star',content:'합성 대화 '+i,createdAt:new Date(T0-i*60e3).toISOString()}));

(async()=>{
 const server=await serve(process.env.SITE?path.resolve(process.env.SITE):undefined),browser=await chromium.launch();
 // answer(url,n): what the server does with the n-th request for that address ('hang', a status, or nothing special).
 async function open({saved=false,fast=false,picture=()=>null,answer=()=>null}={}){
  const context=await browser.newContext({viewport:{width:1200,height:700},serviceWorkers:'block'}),page=await context.newPage(),errors=[],asked={};
  page.on('pageerror',e=>errors.push(e.message));
  await context.addInitScript(({saved,fast})=>{
   localStorage.setItem('fromm.webglGlass.v1','off');
   addEventListener('unhandledrejection',e=>{(window.rejected||=[]).push(String(e.reason));});
   if(saved){localStorage.setItem('fromm_local_access_token_v1','synthetic');localStorage.setItem('fromm_local_device_id_v1','00000000-0000-4000-8000-000000000001');localStorage.setItem('fromm_token_expiry',String(Date.now()+864e5));}
   // The 5 s before asking again, the 15 s limit and the 15 s between two LIVE checks go by quickly.
   if(fast){const later=setTimeout,every=setInterval;window.setTimeout=(f,ms,...a)=>later(f,ms===15000?1500:ms===5000?300:ms,...a);window.setInterval=(f,ms,...a)=>every(f,ms===15000?500:ms,...a);}
  },{saved,fast});
  await page.route('**/*',async route=>{let u=new URL(route.request().url());if(u.pathname==='/__fromm_proxy')u=new URL(u.searchParams.get('url'));
   if(u.origin===new URL(server.url).origin)return route.continue();
   if(u.hostname==='fixture.test')return picture(u)==='hang'?undefined:route.fulfill({contentType:'image/svg+xml',body:svg});
   if(!u.hostname.endsWith('frommyarti.com'))return route.abort();
   const older=u.searchParams.get('findStartAt')?.startsWith('2000-'),name=u.pathname.split('/').pop()+(older?':older':'');asked[name]=(asked[name]||0)+1;
   const how=answer(name,asked[name]);if(how==='hang')return;
   if(how)return route.fulfill({status:how,contentType:'application/json',body:'{"success":false}'});
   const end=Date.parse(u.searchParams.get('findEndAt')),data=name==='fanFriendAndChatRooms'?{chatRooms:rooms}:older?{messages:talk.filter(m=>Date.parse(m.createdAt)<=end).slice(0,500)}:{messages:[],posts:[],votes:[],isLast:true,nextCursor:null,channels:[],liveRooms:[]};
   return route.fulfill({contentType:'application/json',body:JSON.stringify({success:true,data})}).catch(()=>{});});
  await page.goto(server.url);
  return {page,context,errors,asked,close:async()=>{assert.deepEqual(errors,[]);assert.deepEqual(await page.evaluate(()=>window.rejected||[]),[]);await context.close();}};
 }
 // A test's own list: every third message a picture (chat), or pictures only (photo tab).
 const fill=(page,filter,count)=>page.evaluate(async([filter,count])=>{
  state.messages=Array.from({length:count},(_,i)=>{const photo=filter==='image'||i%3===0;return{messageId:filter+i,type:photo?'image':'text',userType:'star',content:photo?`https://fixture.test/${i}.svg`:'합성 대화 '+i,createdAt:1791534600000+i*60000};});
  state.chatMessages=state.messages;state.chatHistoryComplete=true;state.hasMoreMessages=false;await setFilter(filter);render();
 },[filter,count]);

 const parts={
  async 'photos still loading out of the window rest'(){
   const t=await open({picture:()=>'hang'}),{page}=t;await seed(page);await fill(page,'image',400);
   await page.waitForFunction(()=>document.querySelectorAll('#timeline .thumb').length>=100);await page.waitForTimeout(1500);
   const cdp=await t.context.newCDPSession(page);await cdp.send('Performance.enable');
   const seen=()=>page.evaluate(()=>[...document.querySelectorAll('#timeline .thumb')].map(e=>{const r=e.getBoundingClientRect();return[r.bottom>0&&r.top<innerHeight,getComputedStyle(e).animationName+' '+getComputedStyle(e).animationPlayState];}));
   for(const y of [0,2500]){await page.evaluate(y=>scrollTo(0,y),y);await page.waitForTimeout(600);const list=await seen();
    assert.ok(list.some(([on])=>on));for(const [on,how] of list)assert.equal(how,'thumbShimmer '+(on?'running':'paused'),`at ${y}: ${on?'in':'out of'} the window`);}
   // Now the ones in the window are there: nothing is left to do.
   await page.evaluate(()=>{for(const e of document.querySelectorAll('#timeline .thumb')){const r=e.getBoundingClientRect();if(r.bottom>0&&r.top<innerHeight)e.classList.add('media-ready');}});await page.waitForTimeout(500);
   const styles=async()=>(await cdp.send('Performance.getMetrics')).metrics.find(m=>m.name==='RecalcStyleCount').value,from=await styles();await page.waitForTimeout(2000);
   const perSecond=(await styles()-from)/2;assert.ok(perSecond<12,`the page at rest does next to nothing (${perSecond} style passes a second)`);await t.close();
  },
  async 'messages that have left the chat are let go'(){
   const t=await open(),{page}=t;await seed(page);const cdp=await t.context.newCDPSession(page);
   for(let i=0;i<4;i++){await fill(page,'all',90);await page.waitForFunction(()=>[...document.querySelectorAll('#timeline .media-wrap img')].filter(e=>e.complete&&e.naturalWidth).length>3);await fill(page,'image',12);await page.waitForTimeout(150);}
   await cdp.send('HeapProfiler.enable');
   const left=async()=>{await cdp.send('HeapProfiler.collectGarbage');const {result}=await cdp.send('Runtime.evaluate',{expression:'HTMLDivElement.prototype'}),{objects}=await cdp.send('Runtime.queryObjects',{prototypeObjectId:result.objectId});
    const {result:n}=await cdp.send('Runtime.callFunctionOn',{objectId:objects.objectId,returnByValue:true,functionDeclaration:'function(){return this.filter(e=>!e.isConnected&&e.classList.contains("msg")).length}'});await cdp.send('Runtime.releaseObject',{objectId:objects.objectId});return n.value;};
   let n=await left();for(let i=0;i<10&&n>5;i++){await page.waitForTimeout(300);n=await left();}
   assert.ok(n<=5,`${n} messages that are no longer in the chat are still in memory`);await t.close();
  },
  async 'a LIVE list that is never answered does not end the LIVE checks'(){
   const t=await open({saved:true,fast:true,answer:(name,n)=>name==='entrances'&&n===2?'hang':null}),{page,asked}=t;
   await page.waitForFunction(()=>document.querySelectorAll('#rooms .room').length===1);
   for(const end=Date.now()+15000;(asked.entrances||0)<5&&Date.now()<end;)await page.waitForTimeout(100);
   assert.ok(asked.entrances>=5,`the checks go on (${asked.entrances})`);await page.waitForFunction(()=>state.live.discoveryLoaded&&!state.live.discoveryError);await t.close();
  },
  async 'a room list that is never answered opens the page with its usual message'(){
   const t=await open({saved:true,fast:true,answer:name=>name==='fanFriendAndChatRooms'?'hang':null}),{page}=t;
   await page.waitForFunction(()=>/목록 불러오기 실패/.test(document.querySelector('#scanState').textContent),null,{timeout:12000});
   assert.equal(await page.evaluate(()=>document.querySelector('#loginGate').classList.contains('hidden')&&!!localStorage.getItem('fromm_local_access_token_v1')),true,'the login is kept');await t.close();
  },
  async 'older messages go on after a failed request, also after a failed first one'(){
   for(const failed of [1,2]){
    const t=await open({saved:true,fast:true,answer:(name,n)=>name==='messages:older'&&n===failed?500:null}),{page,asked}=t;
    await page.waitForFunction(()=>document.querySelectorAll('#rooms .room').length===1);await page.evaluate(()=>{if(!state.room)document.querySelector('#rooms .room').click();});
    await page.waitForFunction(()=>state.chatHistoryComplete&&state.messages.length===900,null,{timeout:15000});
    await page.waitForFunction(()=>document.querySelectorAll('#timeline>.msg').length>50&&!document.querySelector('#timeline>.empty'));
    assert.equal(await page.evaluate(()=>[...document.querySelectorAll('#timeline>.msg')].at(-1).dataset.messageId),'m0','the newest message is shown');
    assert.doesNotMatch(await page.evaluate(()=>document.querySelector('#scanState').textContent+document.querySelector('#artistLoadStatus').textContent),/일시 중지/);
    assert.ok(asked['messages:older']>=4);await t.close();
   }
  },
 };
 try{
  const wrong=[];await Promise.all(Object.entries(parts).map(async([name,run])=>{try{await run();console.log('ok -',name);}catch(e){wrong.push(name);console.error('not ok -',name,'\n',e.stack);}}));
  assert.deepEqual(wrong,[]);console.log('stability: all passed');
 }finally{await browser.close();await server.close();}
})().catch(error=>{console.error(error.message);process.exitCode=1;});
