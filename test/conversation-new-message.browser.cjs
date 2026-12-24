'use strict';
// PC, the conversation (chosen by the user 2026-12-24):
//  1. a new message while the newest one is in view: the page rolls up to it, a photo once, with its whole height
//     (it was there from one frame to the next, a photo in two steps, and older messages were seen for a moment)
//  2. many at once, or one while a photo grows or while the button's trip is under way: the page still ends at the newest one
//     (it stayed thousands of px above, and an error in putting them there passed for a lost connection)
//  3. after a refresh the reader is where they were, also with a photo or a video cut by the upper edge (250-480px off)
// The whole site against a synthetic server, no account.   node test/conversation-new-message.browser.cjs     SITE=<folder> checks another copy, GLASS=on with the canvas
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {serve}=require('./helpers/phase3-fixture.cjs');
const picture='<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480"><rect width="640" height="480" fill="#94d9c4"/></svg>',video=fs.readFileSync(path.join(__dirname,'fixtures/rich-card.mp4'));
const wait=ms=>new Promise(r=>setTimeout(r,ms)),T0=Date.now()-3600e3;

(async()=>{
 const server=await serve(process.env.SITE?path.resolve(process.env.SITE):undefined),browser=await chromium.launch(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{});
 async function open(size={}){
  const talk=Array.from({length:700},(_,i)=>{const type=i%5===0?'image':i%17===0?'video':'text';return{messageId:'m'+i,type,userType:'star',content:type==='text'?'합성 대화 '+i:`https://fixture.test/${i}.${type==='image'?'svg':'mp4'}`,createdAt:new Date(T0-i*60e3).toISOString()};});
  const context=await browser.newContext({viewport:{width:1300,height:800},serviceWorkers:'block',...size}),page=await context.newPage(),errors=[];let count=0;
  page.on('pageerror',e=>errors.push(e.message));
  await context.addInitScript(glass=>{
   localStorage.setItem('fromm.webglGlass.v1',glass);localStorage.setItem('fromm_local_access_token_v1','synthetic');localStorage.setItem('fromm_local_device_id_v1','00000000-0000-4000-8000-000000000001');localStorage.setItem('fromm_token_expiry',String(Date.now()+864e5));localStorage.setItem('fromm_login_email_v1','reader@example.test');
   addEventListener('unhandledrejection',e=>{(window.rejected||=[]).push(String(e.reason));});
  },process.env.GLASS||'off');
  await page.route('**/*',async route=>{let u=new URL(route.request().url());if(u.pathname==='/__fromm_proxy')u=new URL(u.searchParams.get('url'));
   if(u.origin===new URL(server.url).origin)return route.continue();
   if(u.hostname==='fixture.test'){await wait(/late/.test(u.pathname)?2600:/new/.test(u.pathname)?300:60);return route.fulfill(u.pathname.endsWith('.mp4')?{contentType:'video/mp4',body:video}:{contentType:'image/svg+xml',body:picture}).catch(()=>{});}
   if(!u.hostname.endsWith('frommyarti.com'))return route.abort();
   const end=Date.parse(u.searchParams.get('findEndAt')),from=Date.parse(u.searchParams.get('findStartAt')),data=/\/fanFriendAndChatRooms$/.test(u.pathname)?{chatRooms:[{id:'fan',hostChatRoomId:'host',host:{nick:'합성 아티스트'}}]}:/\/messages$/.test(u.pathname)?{messages:talk.filter(m=>Date.parse(m.createdAt)<=end&&!(Date.parse(m.createdAt)<from)).slice(0,+u.searchParams.get('limit')||100)}:{messages:[],posts:[],votes:[],isLast:true,nextCursor:null,channels:[],liveRooms:[]};
   return route.fulfill({contentType:'application/json',body:JSON.stringify({success:true,data})}).catch(()=>{});});
  await page.goto(server.url);await page.waitForFunction(()=>document.querySelector('#rooms .room'));await page.evaluate(()=>document.querySelector('#rooms .room').click());
  await page.waitForFunction(()=>state.chatHistoryComplete&&state.messages.length===700,null,{timeout:30000});await page.waitForTimeout(1200);
  const arrives=(type,content)=>{const id='new'+count++;talk.unshift({messageId:id,type,userType:'star',content,createdAt:new Date().toISOString()});return id;};
  const there=id=>page.waitForFunction(id=>document.querySelector(`#timeline [data-message-id="${id}"]`),id,{timeout:15000,polling:'raf'});
  const end=()=>page.evaluate(()=>Math.round(document.documentElement.scrollHeight-innerHeight-scrollY));
  return{page,arrives,there,end,close:async()=>{assert.deepEqual(errors,[]);assert.deepEqual(await page.evaluate(()=>window.rejected||[]),[]);await context.close();}};
 }
 // Looked at once each frame has been drawn: where the message before is, how high the new one is seen, whether the button to the newest shows.
 async function seen(t,type,content,ms){
  const {page}=t;
  await page.evaluate(()=>{const keep=[...document.querySelectorAll('#timeline>.msg')].at(-1),list=window.frames_=[],drawn=new MessageChannel(),next=()=>requestAnimationFrame(()=>drawn.port2.postMessage(0));window.done_=false;
   drawn.port1.onmessage=()=>{const last=[...document.querySelectorAll('#timeline>.msg')].at(-1),box=last!==keep&&!last.classList.contains('arriving')?last.getBoundingClientRect():null;list.push({at:keep.getBoundingClientRect().top,height:box?box.height:0,button:!document.querySelector('#conversationNew').hidden});if(!done_)next();};next();});
  const before=await page.evaluate(()=>document.querySelectorAll('#timeline>.msg').length),id=t.arrives(type,content);await t.there(id);await wait(ms);
  const frames=await page.evaluate(()=>{done_=true;return frames_;}),way=frames[0].at-frames.at(-1).at;let steps=0,back=0;
  for(let i=1;i<frames.length;i++){const by=frames[i-1].at-frames[i].at;if(by>.5)steps++;back=Math.max(back,-by);}
  return{way,steps,back,first:frames.find(f=>f.height)?.height||0,last:frames.at(-1).height,button:frames.some(f=>f.button),rows:await page.evaluate(()=>document.querySelectorAll('#timeline>.msg').length)-before,end:await t.end(),waiting:await page.locator('#timeline .arriving').count()};
 }
 const canvas=process.env.GLASS==='on'; // (drawn without a graphics card: only a few pictures of the way are seen)
 const parts={
  async 'a new message rolls in'(){
   const t=await open(),{page}=t;
   for(const [type,content,least] of [['text','합성 새 대화',40],['image','https://fixture.test/new1.svg',400],['text','합성 새 대화 둘',40]]){
    const s=await seen(t,type,content,1500),what=`${type}: ${JSON.stringify(s)}`;
    assert.ok(s.way>least,what);assert.ok(s.steps>=(canvas?2:4),'by and by, '+what);assert.ok(s.back<3,'never back, '+what);assert.equal(s.end,0,what);assert.equal(s.button,false,what);assert.equal(s.rows,1,'no older rows are put in, '+what);assert.equal(s.waiting,0,what);
    // (a row settles by a few pixels: content-visibility)
    assert.ok(Math.abs(s.first-s.last)<25,'its whole height from the start, '+what);
   }
   // A picture that takes long does not hold the message back for good.
   const s=await seen(t,'image','https://fixture.test/late.svg',4200);assert.ok(s.first>0&&s.first<200,JSON.stringify(s));assert.ok(s.last>400);assert.equal(s.end,0);assert.ok(s.back<3);await t.close();
  },
  async 'the reader decides'(){
   const t=await open(),{page}=t;await page.mouse.move(700,400);const rolling=()=>page.waitForFunction(()=>FrommViewState.gliding,null,{timeout:15000,polling:'raf'});
   // The wheel up stops it, a click into the message box or the wheel down does not.
   t.arrives('image','https://fixture.test/new2.svg');await rolling();await page.mouse.wheel(0,-500);await wait(1000);assert.ok(await t.end()>250,'the wheel up stops it');
   const at=await page.evaluate(()=>scrollY);await wait(800);assert.equal(await page.evaluate(()=>scrollY),at,'and it stays there');
   await page.evaluate(()=>document.querySelector('#conversationNew').click());await page.waitForFunction(()=>!FrommViewState.returning&&document.documentElement.scrollHeight-innerHeight-scrollY<2);await wait(300);
   t.arrives('image','https://fixture.test/new3.svg');await rolling();await page.mouse.wheel(0,150);await page.locator('#conversationInput').click({force:true});await wait(1500);assert.equal(await t.end(),0,'the wheel down and a click let it go on');
   // Two after each other.
   t.arrives('text','합성 하나');await rolling();const second=t.arrives('text','합성 둘');await t.there(second);await wait(900);assert.equal(await t.end(),0);
   // Reading older messages: nothing moves, the button counts.
   await page.mouse.wheel(0,-1600);await wait(700);const top=()=>page.evaluate(()=>{window.reader_||=[...document.querySelectorAll('#timeline>.msg')].find(e=>e.getBoundingClientRect().bottom>200);return reader_.getBoundingClientRect().top;}),was=await top();
   await t.there(t.arrives('image','https://fixture.test/new4.svg')).catch(()=>{});await wait(1500);assert.ok(Math.abs(await top()-was)<1,'the reader above is left alone');
   await page.evaluate(()=>document.querySelector('#conversationNew').click());await page.waitForFunction(()=>!FrommViewState.returning&&document.documentElement.scrollHeight-innerHeight-scrollY<2);await wait(300);
   // Less motion wished: at once, but still once.
   await page.emulateMedia({reducedMotion:'reduce'});const s=await seen(t,'image','https://fixture.test/new5.svg',1500);assert.equal(s.end,0);assert.ok(s.steps<=2&&s.first>400,JSON.stringify(s));await t.close();
  },
  async 'many new messages at once'(){
   const t=await open(),{page}=t;await page.evaluate(()=>{window.lost=0;setInterval(()=>{if(FrommConversation.status.phase==='retry')lost++;},50);});
   // Five photos: few enough to be waited for, but taller together than the page rolls. Over 100 come in two answers of the server, the newer half first.
   let all=700;for(const [count,photo] of [[5,()=>true],[60,i=>i%9===4],[130,i=>i%9===4]]){
    let id;for(let i=0;i<count;i++){id=t.arrives(photo(i)?'image':'text',photo(i)?`https://fixture.test/new-many${count}-${i}.svg`:'합성 밀린 대화 '+i);await wait(2);}
    await t.there(id);await page.waitForFunction(n=>state.messages.length===n,all+=count,{timeout:15000});await wait(2200);
    const now=await page.evaluate(()=>({drawn:state.infiniteRendered===state.infiniteList.length,button:!document.querySelector('#conversationNew').hidden,lost,phase:FrommConversation.status.phase}));
    assert.deepEqual([await t.end(),now],[0,{drawn:true,button:false,lost:0,phase:'connected'}],count+' at once');
   }await t.close();
  },
  async 'the way to the newest message is not cut short'(){
   const t=await open(),{page}=t;await page.mouse.move(700,400);let n=0;
   // At the end, and still there a moment later. (On a slow computer a photo that comes in is followed a frame later: looked at again. A page that has stopped halfway stays there.)
   const rests=async()=>{let left;for(let i=0;i<14;i++){await wait(500);left=await t.end()||await wait(300)||await t.end();if(!left)break;}return left;};
   const comes=()=>page.evaluate(id=>FrommConversation.reconcileHistory([{messageId:id,hostChatRoomId:'host',type:'text',userType:'star',content:'합성 도중 대화',createdAt:new Date().toISOString()}]),'late'+n++);
   // A photo has grown, the page follows in the next frame, and the message comes in between.
   await page.evaluate(()=>{FrommViewState.settleLatest();const row=[...document.querySelectorAll('#timeline>.msg')].at(-1);row.style.minHeight=row.offsetHeight+480+'px';return FrommConversation.reconcileHistory([{messageId:'between',hostChatRoomId:'host',type:'text',userType:'star',content:'합성 사이 대화',createdAt:new Date().toISOString()}]);});
   assert.equal(await rests(),0,'a photo that has just grown');
   // The button's trip, from near by and from messages that are no longer drawn below; the message box grows by a line, or a message comes in.
   for(const far of [false,true])for(const what of ['box','message']){
    if(far)await page.evaluate(()=>{renderChatWindow(filteredMessages(),100);FrommViewState.settleAnchor(document.querySelectorAll('#timeline>.msg')[100],()=>200);});else await page.mouse.wheel(0,-3000);
    await wait(700);assert.ok(await t.end()>2000);
    await page.evaluate(()=>document.querySelector('#conversationNew').click());await wait(120);assert.equal(await page.evaluate(()=>FrommViewState.returning),true,'on the way');
    if(what==='box')await page.evaluate(()=>{const box=document.querySelector('#conversationDock');box.style.paddingTop=parseFloat(getComputedStyle(box).paddingTop)+24+'px';});else await comes();
    assert.deepEqual([await rests(),await page.evaluate(()=>state.infiniteList.length-state.infiniteRendered)],[0,0],`${what}, ${far?'far':'near'}`);
    await page.evaluate(()=>{document.querySelector('#conversationDock').style.paddingTop='';});await wait(300);
   }
   // The reader's own wheel still stops it.
   await page.mouse.wheel(0,-6000);await wait(700);await page.evaluate(()=>document.querySelector('#conversationNew').click());await wait(100);await page.mouse.wheel(0,-300);await wait(700);await comes();await wait(700);assert.ok(await t.end()>300,'the wheel up stops the trip, and a message does not start it again');await t.close();
  },
  async 'a refresh keeps the place at a photo or a video cut by the upper edge'(){
   const t=await open(),{page}=t;await page.mouse.move(700,400);
   // (0: not cut, its upper edge right below the header)
   for(const [id,part] of [['m20',.45],['m17',.45],['m35',.8],['m40',0]]){
    await page.mouse.wheel(0,-300);await wait(200); // (a reader's own move)
    for(let i=0;i<4;i++){await page.evaluate(([id,part])=>{const row=document.querySelector(`#timeline>.msg[data-message-id="${id}"]`),box=row.getBoundingClientRect();scrollBy(0,box.top+box.height*part-chatHeaderInset()-10);},[id,part]);await wait(300);}
    const place=()=>page.evaluate(id=>{const row=document.querySelector(`#timeline>.msg[data-message-id="${id}"]`),box=row?.getBoundingClientRect();return row?{top:box.top,height:box.height,held:row.style.minHeight}:null;},id),was=await place();assert.ok(was.top<120&&was.height>300,JSON.stringify([id,was]));
    await page.reload();await page.waitForFunction(id=>{const e=document.querySelector(`#timeline>.msg[data-message-id="${id}"] :is(img,video)`);return e&&(e.naturalWidth||e.readyState||e.poster);},id,{timeout:20000});await wait(1800);
    const now=await place();assert.ok(Math.abs(now.top-was.top)<3&&Math.abs(now.height-was.height)<3&&!now.held,`${id}: ${JSON.stringify([was,now])}`);
   }await t.close();
  },
  async 'a phone is as before'(){
   const t=await open({viewport:{width:390,height:800},isMobile:true,hasTouch:true}),{page}=t;await page.evaluate(()=>{window.waited=0;new MutationObserver(()=>{if(document.querySelector('.arriving')||FrommViewState.gliding)waited++;}).observe(document.querySelector('#timeline'),{childList:true,subtree:true,attributes:true});});
   await t.there(t.arrives('image','https://fixture.test/new6.svg'));await wait(1500);assert.equal(await t.end(),0);assert.equal(await page.evaluate(()=>waited),0);await t.close();
  },
 };
 const failed=[],names=Object.keys(parts).filter(name=>!process.env.PART||name.includes(process.env.PART));
 try{
  // Two at a time: each is a page of its own.
  await Promise.all([0,1].map(async k=>{for(let i=k;i<names.length;i+=2)try{await parts[names[i]]();console.log('ok   '+names[i]);}catch(error){failed.push(names[i]);console.log('FAIL '+names[i]+'\n     '+String(error.message).split('\n').slice(0,3).join(' ').slice(0,500));}}));
 }finally{await browser.close();await server.close();}
 if(failed.length)process.exit(1);
 console.log('PASS new messages and the place after a refresh');
})().catch(error=>{console.error(error);process.exit(1);});
