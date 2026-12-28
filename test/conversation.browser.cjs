'use strict';
// Provider/POST replies are synthetic; IndexedDB, DOM, WebCrypto UUIDs and the
// pinned Firebase module imports are real. Never sends a real fan message.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {serve,open}=require('./helpers/phase3-fixture.cjs');
const pause=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const host=await serve(),browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{})}),out=process.env.CONVERSATION_DIR;
 try{
  for(const cfg of [{width:1440},{width:780,installed:true},{width:390}]){
   const {page,context,errors}=await open(browser,host.url,cfg);let posts=[],historyRequests=0,ruleRequests=0,readerRequests=0,rejectSend=false;
   const base=Date.now()-2000000,rows=Array.from({length:1200},(_,i)=>({messageId:'a-'+i,userId:'artist',userType:'star',type:'text',content:'보관 대화 '+i,createdAt:base+i*1000}));
   const otherRows=Array.from({length:650},(_,i)=>({messageId:'b-'+i,userType:'star',type:'text',content:'다른 아티스트 대화 '+i,createdAt:base+i*1000}));
   const data={'host-a':rows,'host-b':otherRows};
   const requests=[];page.on('dialog',dialog=>dialog.accept());
   await page.route('**/*',async route=>{
    let u=new URL(route.request().url());if(u.pathname==='/__fromm_proxy')u=new URL(u.searchParams.get('url'));
    if(!u.hostname.endsWith('frommyarti.com'))return route.fallback();
    requests.push(u.pathname);const answer=(body,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)}).catch(()=>{});
    if(u.pathname==='/v2/chat/fanFriendAndChatRooms')return answer({success:true,data:{chatRooms:[{id:'fan-room-a',hostChatRoomId:'host-a',host:{nick:'아티스트 A'}},{id:'fan-room-b',hostChatRoomId:'host-b',host:{nick:'아티스트 B'}}]}});
    if(u.pathname==='/v2/user/fan/profile')return answer({success:true,data:{profile:{id:'fan-self'}}});
    if(u.pathname.startsWith('/v2/chat/fanChatRooms/')){ruleRequests++;return answer({success:true,data:{chatRoom:{sendChatRules:{chatMaxLength:450,maxSendChatCount:10,chatCountInterval:86400,forbiddenWords:['금지어']}}}});}
    if(u.pathname==='/v2/auth/signin/firebase/secure/reader'){
     readerRequests++;const payload=Buffer.from(JSON.stringify({claims:{accessHostChatRoomIds:['host-a','host-b']}})).toString('base64url');return answer({success:true,data:{accessToken:'fixture.'+payload+'.signature'}});
    }
    const match=u.pathname.match(/^\/v2\/chat\/message\/([^/]+)\/(messages|replies)$/);
    if(match){
     const hostId=match[1];
     if(match[2]==='messages'){
      const from=Date.parse(u.searchParams.get('findStartAt')||'2000-01-01'),to=Date.parse(u.searchParams.get('findEndAt')),limit=Number(u.searchParams.get('limit'));
      if(from<946684800001)historyRequests++;
      const messages=(data[hostId]||[]).filter(m=>Date.parse(m.createdAt)||typeof m.createdAt==='number').filter(m=>new Date(m.createdAt).getTime()>=from&&new Date(m.createdAt).getTime()<=to).sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt)).slice(0,limit);
      return answer({success:true,data:{messages}});
     }
     assert.equal(route.request().method(),'POST');const body=route.request().postDataJSON();posts.push({host:hostId,body});
     assert.equal(body.chatRoomId,hostId==='host-a'?'fan-room-a':'fan-room-b');assert.match(body.code,/^[\da-f-]{36}$/);assert.equal(typeof body.content,'string');
     if(rejectSend)return answer({success:false,message:'limit'},429);
     const message={messageId:'sent-'+posts.length,userId:'fan-self',userType:'fan',type:'text',content:body.content,code:body.code,createdAt:Date.now()};data[hostId].push(message);return answer({success:true,data:{message}});
    }
    return route.fallback();
   });
   async function enter(){
    await page.evaluate(()=>{
     setActiveAuth('auth-A-secret','device-A-secret','cache-a@example.test');hideLoginGate();
     state.rooms=[{id:'fan-room-a',hostChatRoomId:'host-a',host:{nick:'아티스트 A',profileUrlThumbnail:'https://fixture.test/avatar.svg'}},{id:'fan-room-b',hostChatRoomId:'host-b',host:{nick:'아티스트 B',profileUrlThumbnail:'https://fixture.test/avatar.svg'}}];
     const list=document.querySelector('#rooms');list.replaceChildren();state.rooms.forEach((room,i)=>{const button=document.createElement('button');button.className='room';button.textContent=room.host.nick;button.onclick=()=>selectRoom(i,button);list.append(button)});
     window.fakePush=null;window.pushClosed=0;window.authMemory=false;
     FrommConversation.loadFirebase=async()=>({inMemoryPersistence:'memory',initializeApp:()=>({}),initializeAuth:(_a,options)=>{authMemory=options.persistence==='memory';return{}},signInWithCustomToken:async()=>{},initializeFirestore:()=>({}),collection:(...args)=>args,where:(...args)=>args,query:(...args)=>args,onSnapshot:(_q,_options,callback)=>{window.fakePush=callback;callback({metadata:{fromCache:false},docChanges:()=>[]});return()=>{window.pushClosed++}},terminate:async()=>{},deleteApp:async()=>{}});
     selectRoom(0,list.firstChild);
    });
    await page.waitForFunction(()=>state.chatHistoryComplete&&FrommConversation.status.phase==='connected'&&typeof window.fakePush==='function');
   }
   // Import the actual vendored SDK without authenticating or contacting Firebase.
   assert.equal(await page.evaluate(async()=>typeof(await FrommConversation.loadFirebase()).onSnapshot),'function');
   await enter();assert.equal(await page.evaluate(()=>state.messages.length),1200);assert.equal(await page.locator('#conversationDock').isVisible(),true);
   assert.equal(await page.evaluate(()=>authMemory),true);assert.ok(historyRequests>=3);assert.ok(readerRequests>=1);
   await page.evaluate(()=>{localStorage.setItem(AUTH_TOKEN_KEY,'auth-A-secret');localStorage.setItem(AUTH_UUID_KEY,'device-A-secret');localStorage.setItem(AUTH_EMAIL_KEY,'cache-a@example.test');localStorage.removeItem(AUTH_EXPIRY_KEY)});
   await page.addInitScript(()=>Object.defineProperty(window,'FrommConversation',{configurable:true,set(api){Object.defineProperty(window,'FrommConversation',{value:api,writable:true,configurable:true});window.pushClosed=0;window.authMemory=false;api.loadFirebase=async()=>({inMemoryPersistence:'memory',initializeApp:()=>({}),initializeAuth:(_a,options)=>{window.authMemory=options.persistence==='memory';return{}},signInWithCustomToken:async()=>{},initializeFirestore:()=>({}),collection:(...args)=>args,where:(...args)=>args,query:(...args)=>args,onSnapshot:(_q,_options,callback)=>{const listeners=window.fakePushListeners||=new Set();listeners.add(callback);window.fakePush=event=>{for(const fn of [...listeners])fn(event);};callback({metadata:{fromCache:false},docChanges:()=>[]});return()=>{listeners.delete(callback);window.pushClosed++;}},terminate:async()=>{},deleteApp:async()=>{}})}}));
   await page.locator('#conversationInput').fill('재방문해도 남길 작성 중인 글');await page.evaluate(()=>FrommConversation.flush());
   const beforeRestore=historyRequests;await page.reload();await page.waitForFunction(()=>state.chatHistoryComplete&&FrommConversation.status.phase==='connected'&&typeof window.fakePush==='function');assert.equal(await page.evaluate(()=>state.room?.hostChatRoomId),'host-a','last artist restored after authenticated room discovery');
   assert.equal(historyRequests,beforeRestore,'restored full history does not scan the server from year 2000 again');
   assert.equal(await page.locator('#conversationInput').inputValue(),'재방문해도 남길 작성 중인 글');assert.equal(await page.evaluate(()=>state.messages.length),1200);
   // This case receives while following latest. Restore/connect completes before
   // viewport alignment, especially on Windows/mobile; wait for that precondition.
   await page.waitForFunction(()=>!state.chatAutoTopPending&&!FrommViewState.pending&&state.infiniteRendered>=state.infiniteList.length&&document.documentElement.scrollHeight-scrollY-innerHeight<5);
   // Push is only a hint; the authenticated REST response supplies canonical rows.
   const firstNew={messageId:'push-1',userType:'star',type:'text',content:'실시간 새 대화',createdAt:Date.now()-10};rows.push(firstNew);
   await page.evaluate(()=>fakePush({metadata:{fromCache:false},docChanges:()=>[{type:'added'}]}));
   await page.waitForFunction(()=>state.messages.some(m=>m.messageId==='push-1'));
   // Canonical rows publish before the coalesced render frame; verify both boundaries.
   await page.locator('[data-message-id="push-1"]').waitFor({state:'attached'});
   assert.equal(await page.locator('[data-message-id="push-1"]').count(),1);
   await page.evaluate(()=>fakePush({metadata:{fromCache:false},docChanges:()=>[{type:'modified'}]}));await page.waitForTimeout(300);assert.equal(await page.evaluate(()=>state.messages.filter(m=>m.messageId==='push-1').length),1);
   // Enter during Korean IME composition must not send.
   await page.locator('#conversationInput').fill('입력 중');await page.locator('#conversationInput').dispatchEvent('keydown',{key:'Enter',isComposing:true});await page.waitForTimeout(100);assert.equal(posts.length,0);
   const beforeRules=ruleRequests;await page.locator('#conversationInput').fill('첫 전송 메시지');await page.locator('#conversationSend').click();
   await page.waitForFunction(()=>state.messages.some(m=>m.content==='첫 전송 메시지'&&m.userType==='fan'));
   assert.equal(posts.length,1);assert.ok(ruleRequests>beforeRules,'each send fetches current rules first');assert.equal(await page.locator('#conversationInput').inputValue(),'');
   await page.locator('#conversationInput').fill('금지어 포함');await page.locator('#conversationSend').click();await page.waitForTimeout(100);assert.equal(posts.length,1);
   rejectSend=true;await page.locator('#conversationInput').fill('실패 후 유지할 글');await page.locator('#conversationSend').click();await page.waitForFunction(()=>document.querySelector('#conversationStatus').textContent.includes('전송 횟수 제한'));
   assert.equal(posts.length,2);assert.equal(await page.locator('#conversationInput').inputValue(),'실패 후 유지할 글');rejectSend=false;
   const closedBeforeGallery=await page.evaluate(()=>pushClosed);
   await page.evaluate(()=>setFilter('image'));assert.equal(await page.locator('#conversationDock').isVisible(),false);
   if(cfg.width>=701)assert.equal(await page.evaluate(()=>pushClosed),closedBeforeGallery,'PC galleries retain their active reader');
   else assert.ok(await page.evaluate(()=>pushClosed)>closedBeforeGallery,'touch galleries keep their existing reader lifecycle');
   await page.evaluate(()=>setFilter('all'));await page.waitForFunction(()=>FrommConversation.status.phase==='connected');
   assert.equal(await page.locator('#conversationInput').inputValue(),'실패 후 유지할 글');
   // A reader away from the newest message gets a badge instead of a jump.
   await page.evaluate(()=>{FrommViewState.cancel();const list=filteredMessages();renderChatWindow(list,500);scrollTo(0,600);});
   await page.waitForTimeout(200);
   // The list was just built: its rows take their heights and the page moves with them, later on a busy computer.
   await page.evaluate(()=>new Promise(done=>{let y=scrollY,h=document.documentElement.scrollHeight,at=performance.now();const look=()=>{const y1=scrollY,h1=document.documentElement.scrollHeight,now=performance.now();if(y1!==y||h1!==h){y=y1;h=h1;at=now;}if(now-at>=400)done();else requestAnimationFrame(look);};look();}));
   // The row being read: the first one under the top bar. (Rows far above it may still take their own height, and the page moves with them.)
   const {anchorId,beforeTop}=await page.evaluate(()=>{const el=[...document.querySelectorAll('#timeline .msg')].find(el=>el.getBoundingClientRect().bottom>chatHeaderInset()+8);return{anchorId:el.dataset.messageId,beforeTop:el.getBoundingClientRect().top};});
   rows.push({messageId:'reader-new',userType:'star',type:'text',content:'읽던 자리 유지',createdAt:Date.now()-10});
   await page.evaluate(()=>fakePush({metadata:{fromCache:false},docChanges:()=>[{type:'added'}]}));await page.waitForFunction(()=>state.messages.some(m=>m.messageId==='reader-new'));
   const afterTop=await page.locator(`[data-message-id="${anchorId}"]`).evaluate(el=>el.getBoundingClientRect().top);assert.ok(Math.abs(afterTop-beforeTop)<3,JSON.stringify({beforeTop,afterTop,anchorId,view:await page.evaluate(()=>({y:scrollY,start:state.chatWindowStart,end:state.infiniteRendered,count:state.infiniteList.length,gap:document.documentElement.scrollHeight-innerHeight-scrollY}))}));assert.equal(await page.locator('#conversationNew').isVisible(),true);
   const badge=page.locator('#conversationNew .conversation-latest-count');assert.equal(await badge.innerText(),'1','new-message count owns only the badge');
   if(cfg.width===1440){await page.locator('#conversationNew').hover();await page.waitForFunction(()=>document.querySelector('#conversationNew .control-glass-surface'));const face=await page.locator('#conversationNew .control-glass-surface').evaluate(el=>({text:el.textContent,hidden:el.hidden,left:getComputedStyle(el).left,padding:getComputedStyle(el).padding}));assert.equal(face.text,'');assert.equal(face.hidden,false);assert.equal(face.left,'0px');assert.equal(face.padding,'0px','count styling never creates a green bar on the engine face');}
   await page.locator('#conversationNew').click();await page.locator('[data-message-id="reader-new"]').waitFor();
   await page.evaluate(()=>FrommConversation.flush());
   const saved=await page.evaluate(async()=>{const db=FrommConversationCore.createStore(),value=await db.read('cache-a@example.test','host-a');await db.close();return{count:value.messages.length,serialized:JSON.stringify(value)}});
   assert.equal(saved.count,rows.length);assert.equal(saved.serialized.includes('auth-A-secret'),false);assert.equal(saved.serialized.includes('device-A-secret'),false);
   // The older reading position is persisted, not merely the scroll height.
   await page.evaluate(()=>{FrommViewState.cancel();renderChatWindow(filteredMessages(),500);scrollTo(0,600)});await page.waitForTimeout(250);await page.evaluate(()=>FrommConversation.flush());
   const bookmark=await page.evaluate(async()=>{const db=FrommConversationCore.createStore(),value=await db.read('cache-a@example.test','host-a');await db.close();return value.meta.view});
   assert.equal(bookmark.latest,false);const beforeAgain=historyRequests;await page.reload();await page.waitForFunction(()=>FrommConversation.status.phase==='connected');await page.waitForTimeout(300);
   assert.equal(historyRequests,beforeAgain);assert.ok(Math.abs(await page.locator(`[data-message-id="${bookmark.id}"]`).evaluate(el=>el.getBoundingClientRect().top)-bookmark.offset)<4,'restores the same message and viewport offset');
   // Rows of words far from the window stand in at 80px. When they take their own height later (after the restore has
   // settled, seconds later on a slow PC) the message being read stays where it is.
   if(cfg.width>=701){
    const kept=await page.evaluate(async id=>{FrommViewState.cancel({keepMedia:true});/* as a turn of the wheel does */const frames=async()=>{for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);};await frames();
     const row=document.querySelector(`[data-message-id="${id}"]`),top=()=>row.getBoundingClientRect().top,before=top(),above=row.previousElementSibling,moved=[];
     for(const height of ['120px','55px','']){above.style.height=height;await frames();moved.push(Math.round((top()-before)*10)/10);}
     return{rich:document.querySelectorAll('#timeline>.chat-rich-message').length,moved};},bookmark.id);
    assert.equal(kept.rich,0);assert.ok(kept.moved.every(by=>Math.abs(by)<1),'text rows above change their height without moving the reader '+JSON.stringify(kept));
   }
   // A reload immediately after reading movement cannot wait for a 500ms IDB debounce.
   const immediate=await page.evaluate(async()=>{FrommViewState.cancel();renderChatWindow(filteredMessages(),700);scrollTo(0,940);/* Let the new virtual viewport paint; still below the 500ms persistence debounce. */for(let i=0;i<6;i++)await new Promise(requestAnimationFrame);const e=[...document.querySelectorAll('#timeline .msg')].find(el=>el.getBoundingClientRect().bottom>chatHeaderInset()+8);return{id:e.dataset.messageId,offset:e.getBoundingClientRect().top};});
   await page.reload();await page.waitForFunction(()=>FrommConversation.status.phase==='connected');await page.waitForFunction(({id,offset})=>{const e=document.querySelector(`[data-message-id="${id}"]`);return e&&Math.abs(e.getBoundingClientRect().top-offset)<4},immediate).catch(async error=>{throw new Error('immediate reload anchor '+JSON.stringify({expected:immediate,actual:await page.evaluate(id=>({y:scrollY,top:document.querySelector(`[data-message-id="${id}"]`)?.getBoundingClientRect().top,session:Object.keys(sessionStorage).filter(k=>k.startsWith('fromm.conversation.view:')).map(k=>sessionStorage.getItem(k)),pending:FrommViewState.position,start:state.chatWindowStart}),immediate.id)}),{cause:error})});assert.equal(historyRequests,beforeAgain,'reload restores its anchor without a historical rescan');
   // A fresh navigation retains cache/draft but ignores old disk AND session
   // reading bookmarks; unlike the two reloads above it must start latest.
   const revisit=page.url(),beforeFresh=historyRequests;
   await page.goto('about:blank');
   await page.addInitScript(()=>{window.entryTails=[];new MutationObserver(()=>{const tail=document.querySelector('#timeline .msg:last-of-type');if(tail&&window.entryTails.length<30)window.entryTails.push(tail.dataset.messageId);}).observe(document,{childList:true,subtree:true});});
   await page.goto(revisit);await page.waitForFunction(()=>state.chatHistoryComplete&&FrommConversation.status.phase==='connected'&&!state.chatAutoTopPending);
   await page.waitForFunction(()=>document.documentElement.scrollHeight-scrollY-innerHeight<5);
   assert.equal(await page.evaluate(()=>performance.getEntriesByType('navigation')[0].type),'navigate');
   assert.equal(await page.locator('#timeline .msg').last().getAttribute('data-message-id'),'reader-new');
   assert.equal(historyRequests,beforeFresh,'fresh visit keeps the complete history cache');
   assert.ok((await page.evaluate(()=>entryTails)).every(id=>id==='reader-new'),'no old reading window flashes during fresh entry');
   // A manual artist change must display the target's newest message, even
   // when that artist has an older saved anchor. Session reload above still
   // restores the previous reading position as before.
   const changeArtist=async index=>{
    await page.evaluate(index=>document.querySelectorAll('#rooms .room')[index].click(),index);
    const expected=index===0?'host-a':'host-b';
    await page.waitForFunction(expected=>state.room?.hostChatRoomId===expected&&state.chatHistoryComplete&&!state.chatAutoTopPending,expected);
    await page.waitForFunction(expectedCount=>state.chatMessages.length>=expectedCount,data[expected].length);
    assert.ok(await page.evaluate(()=>state.infiniteList.length>=state.chatMessages.length),'switching artists cannot truncate the full chat list during live sync');
    await page.waitForFunction(()=>{
     const list=filteredMessages(),tail=[...document.querySelectorAll('#timeline .msg')].at(-1);
     return list.length>0&&tail?.dataset.messageId===messageStableKey(list.at(-1));
    });
    try{
     await page.waitForFunction(()=>document.documentElement.scrollHeight-scrollY-innerHeight<5,null,{timeout:7000});
    }catch(error){
     const diagnostics=await page.evaluate(()=>{
      const el=document.scrollingElement,tl=document.querySelector('#timeline'),tail=tl?.querySelector('.msg:last-of-type'),dock=document.querySelector('#conversationDock');
      return {room:state.room?.hostChatRoomId,filter:state.filter,complete:state.chatHistoryComplete,autoTopPending:state.chatAutoTopPending,windowStart:state.chatWindowStart,rendered:state.infiniteRendered,total:state.infiniteList.length,top:scrollY,innerHeight,documentHeight:document.documentElement.scrollHeight,bodyHeight:document.body.scrollHeight,scrollingHeight:el?.scrollHeight,scrollingTop:el?.scrollTop,scrollingClientHeight:el?.clientHeight,tail:tail?.getBoundingClientRect().toJSON(),timeline:tl?.getBoundingClientRect().toJSON(),dock:dock?.getBoundingClientRect().toJSON()};
     });
     throw new Error('newest chat bottom alignment did not settle: '+JSON.stringify(diagnostics),{cause:error});
    }
   };
   await changeArtist(1);
   // Save a deliberately old location in artist B, then leave for A.
   await page.evaluate(()=>{FrommViewState.cancel();renderChatWindow(filteredMessages(),100);window.scrollTo({top:360,behavior:'instant'});});
   await page.waitForTimeout(180);
   await changeArtist(0);
   await changeArtist(1);
   assert.equal(await page.locator('#timeline .msg').last().getAttribute('data-message-id'),'b-649');
   assert.equal(await page.evaluate(()=>FrommConversation.status.phase),'connected');
   const layout=await page.locator('#conversationDock').boundingBox();assert.ok(layout.x>=0&&layout.x+layout.width<=cfg.width+1);assert.equal(await page.locator('#conversationSend').isVisible(),true);
   if(out){fs.mkdirSync(out,{recursive:true});await page.screenshot({path:path.join(out,'chat-'+cfg.width+'.png')});}
   assert.deepEqual(errors,[]);console.log(`${cfg.width}${cfg.installed?' standalone':''}: real IndexedDB restore/no history rescan, Firebase hints, text/IME/rules/send/failure, tab cleanup, reader anchor and layout PASS`);
   await context.close();
  }
 }finally{await browser.close();await host.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
