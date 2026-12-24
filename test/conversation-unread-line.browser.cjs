'use strict';
// PC, a room with messages this browser has not seen yet (chosen by the user 2026-12-24):
//  - it opens where it had been read up to, with the line "여기부터 새 대화 N개" above the first new one; few of them are seen all at once
//  - opening it is not reading it: the number in the room list and on the latest-message button goes down as they come into view
//  - they are fetched before the room is opened, and none is missing or out of order whichever way they come
// The whole site against a synthetic server, no account.   node test/conversation-unread-line.browser.cjs     SITE=<folder> checks another copy, GLASS=on with the canvas
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const {serve}=require('./helpers/phase3-fixture.cjs');
const picture='<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480"><rect width="640" height="480" fill="#94d9c4"/></svg>';
const wait=ms=>new Promise(r=>setTimeout(r,ms)),T0=Date.now()-6*3600e3;

(async()=>{
 const server=await serve(process.env.SITE?path.resolve(process.env.SITE):undefined),browser=await chromium.launch(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{});
 async function open(size={}){
  const past=(room,count)=>Array.from({length:count},(_,i)=>{const type=i%5===2?'image':'text';return{messageId:room+i,hostChatRoomId:room,type,userType:i%7===3?'fan':'star',content:type==='text'?'합성 대화 '+i:`https://fixture.test/${room}${i}.svg`,createdAt:new Date(T0-i*60e3).toISOString()};});
  const talk={one:past('one',320),two:past('two',200)},context=await browser.newContext({viewport:{width:1300,height:800},serviceWorkers:'block',...size}),page=await context.newPage(),errors=[],asked=[];let turn=0;
  page.on('pageerror',e=>errors.push(e.message));
  await context.addInitScript(glass=>{
   if(location.protocol==='about:')return;
   localStorage.setItem('fromm.webglGlass.v1',glass);localStorage.setItem('fromm_local_access_token_v1','synthetic');localStorage.setItem('fromm_local_device_id_v1','00000000-0000-4000-8000-000000000001');localStorage.setItem('fromm_token_expiry',String(Date.now()+864e5));localStorage.setItem('fromm_login_email_v1','reader@example.test');
   addEventListener('unhandledrejection',e=>{(window.rejected||=[]).push(String(e.reason));});
  },process.env.GLASS||'off');
  await page.route('**/*',async route=>{let u=new URL(route.request().url());if(u.pathname==='/__fromm_proxy')u=new URL(u.searchParams.get('url'));
   if(u.origin===new URL(server.url).origin)return route.continue();
   if(u.hostname==='fixture.test'){asked.push(u.pathname);await wait(120);return route.fulfill({contentType:'image/svg+xml',headers:{'access-control-allow-origin':'*','cache-control':'max-age=600'},body:picture}).catch(()=>{});}
   if(!u.hostname.endsWith('frommyarti.com'))return route.abort();
   const end=Date.parse(u.searchParams.get('findEndAt')),from=Date.parse(u.searchParams.get('findStartAt')),room=Object.keys(talk).find(id=>u.pathname.split('/').includes(id));if(/\/messages$/.test(u.pathname)){asked.push(room);await wait(100);}
   const data=/\/fanFriendAndChatRooms$/.test(u.pathname)?{chatRooms:[{id:'f1',hostChatRoomId:'one',host:{nick:'합성 하나'}},{id:'f2',hostChatRoomId:'two',host:{nick:'합성 둘'}}]}:/\/messages$/.test(u.pathname)?{messages:(talk[room]||[]).filter(m=>Date.parse(m.createdAt)<=end&&!(Date.parse(m.createdAt)<from)).slice(0,Number(u.searchParams.get('limit'))||100)}:{messages:[],posts:[],votes:[],isLast:true,nextCursor:null,channels:[],liveRooms:[]};
   return route.fulfill({contentType:'application/json',body:JSON.stringify({success:true,data})}).catch(()=>{});});
  const t={page,talk,asked,
   click:room=>page.evaluate(id=>document.querySelectorAll('#rooms .room')[state.rooms.findIndex(r=>r.hostChatRoomId===id)].click(),room),
   ready:room=>page.waitForFunction(({room,count})=>state.room?.hostChatRoomId===room&&state.chatHistoryComplete&&state.messages.length===count,{room,count:talk[room].length},{timeout:30000}),
   async enter(room){await t.click(room);await t.ready(room);await wait(1000);},
   // New ones from the artist, 20ms apart, every fifth a photo; the first of them is tag1.
   arrive(room,count,tag='new'+turn++){const now=Date.now();for(let i=1;i<=count;i++)talk[room].unshift({messageId:tag+'-'+i,hostChatRoomId:room,type:i%5===0?'image':'text',userType:'star',content:i%5===0?`https://fixture.test/${tag}-${i}.svg`:'합성 새 대화 '+i,createdAt:new Date(now-(count-i)*(count>99?2:20)).toISOString()});return tag;},
   // The room list asks at once, the way it does when the tab comes back.
   async told(room,count){await page.evaluate(()=>FrommUnread.sync());await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await page.waitForFunction(({room,count})=>FrommUnread.getCount(room)===count,{room,count},{timeout:8000});},
   look:()=>page.evaluate(()=>{const line=document.querySelector('.unread-line'),head=chatHeaderInset(),foot=document.querySelector('#conversationDock').getBoundingClientRect().top,button=document.querySelector('#conversationNew'),badge=button.querySelector('.conversation-latest-count'),rows=[...document.querySelectorAll('#timeline>.msg')],list=filteredMessages();
    const ids=rows.map(row=>row.dataset.messageId),from=list.findIndex(m=>messageStableKey(m)===ids[0]);
    return{line:line?.textContent||'',lines:document.querySelectorAll('.unread-line').length,at:line?Math.round(line.getBoundingClientRect().top-head):null,next:line?.nextElementSibling?.dataset.messageId||'',end:Math.round(document.documentElement.scrollHeight-innerHeight-scrollY),
     seen:rows.filter(row=>{const b=row.getBoundingClientRect();return b.bottom>head&&b.bottom<=foot+6;}).map(row=>row.dataset.messageId),button:button.hidden?null:badge.hidden?0:badge.textContent,rail:['one','two'].map(id=>document.querySelectorAll('#rooms .room')[state.rooms.findIndex(r=>r.hostChatRoomId===id)].querySelector('.rail-unread:not([hidden])')?.textContent||0),
     order:ids.every((id,i)=>messageStableKey(list[from+i])===id)};}),
   // What every drawn frame shows of the line while something is done.
   async frames(act,ms){await page.evaluate(()=>{const list=window.frames_=[],drawn=new MessageChannel(),next=()=>requestAnimationFrame(()=>drawn.port2.postMessage(0));window.done_=false;drawn.port1.onmessage=()=>{const line=document.querySelector('.unread-line');list.push(line?Math.round(line.getBoundingClientRect().top-chatHeaderInset()):null);if(!window.done_)next();};next();});await act();await wait(ms);return page.evaluate(()=>{done_=true;return frames_;});},
   close:async()=>{assert.deepEqual(errors,[]);assert.deepEqual(await page.evaluate(()=>window.rejected||[]),[]);await context.close();}};
  await page.goto(server.url);await page.waitForFunction(()=>document.querySelectorAll('#rooms .room').length===2);return t;
 }
 const whole=async(t,room,what)=>assert.deepEqual(await t.page.evaluate(()=>state.messages.map(messageStableKey)),t.talk[room].map(m=>m.messageId).reverse(),'every message, in order: '+what);
 const parts={
  async 'opens where it was read up to, and the number goes down with the reading'(){
   const t=await open(),{page}=t;await t.enter('one');let s=await t.look();assert.equal(s.lines,0,'nothing new: no line');assert.equal(s.end,0);
   await t.enter('two');await wait(300);t.asked.length=0;
   const tag=t.arrive('one',28);await t.told('one',28);await wait(1000);
   assert.ok(t.asked.includes('one')&&t.asked.includes(`/${tag}-5.svg`),'fetched before it is opened, the first photo too: '+t.asked);
   const frames=await t.frames(()=>t.click('one'),1900),first=frames.findIndex(at=>at!==null);s=await t.look();
   assert.ok(first>=0&&frames.slice(first).every(at=>Math.abs(at-84)<=2),'at its place from the first frame: '+[...new Set(frames)]);
   assert.equal(s.line,'여기부터 새 대화 28개');assert.equal(s.lines,1);assert.equal(s.next,tag+'-1');assert.ok(s.seen.includes('one0'),'a little of what was read before');
   const read=s.seen.filter(id=>id.startsWith(tag)).length;assert.ok(read>0&&read<28);assert.equal(s.button,String(28-read),JSON.stringify(s));assert.deepEqual(s.rail,[String(28-read),0],'the room list says the same');await whole(t,'one','fetched before');
   await page.mouse.move(600,400);await page.mouse.wheel(0,500);await wait(700);s=await t.look();
   const last=Number(s.seen.at(-1).split('-')[1]);assert.ok(last>read);assert.equal(s.button,String(28-last));assert.deepEqual(s.rail,[String(28-last),0]);
   // Back up: what was read stays read.
   await page.mouse.wheel(0,-900);await wait(600);assert.equal((await t.look()).button,String(28-last));
   // Left halfway: it goes on from there.
   await t.enter('two');assert.deepEqual((await t.look()).rail,[String(28-last),0],'leaving does not read the rest');
   await t.enter('one');s=await t.look();assert.equal(s.line,`여기부터 새 대화 ${28-last}개`);assert.equal(s.next,tag+'-'+(last+1));assert.ok(Math.abs(s.at-84)<=2,JSON.stringify(s));
   await page.locator('#conversationNew').click();await page.waitForFunction(()=>document.documentElement.scrollHeight-innerHeight-scrollY<2&&FrommUnread.getCount('one')===0,null,{timeout:8000});await page.waitForFunction(()=>document.querySelector('#conversationNew').hidden,null,{timeout:3000});s=await t.look();assert.equal(s.button,null);assert.deepEqual(s.rail,[0,0]);assert.equal(s.order,true);
   await t.enter('two');await t.enter('one');s=await t.look();assert.equal(s.lines,0,'all read: no line');assert.equal(s.end,0);await t.close();
  },
  async 'few are seen together with the line, many come from the server in one piece'(){
   const t=await open(),{page}=t;await t.enter('one');await t.enter('two');await wait(300);
   let tag=t.arrive('one',3);t.talk.one.unshift({messageId:'empty',hostChatRoomId:'one',type:'text',userType:'star',content:'',createdAt:new Date(Date.now()+5).toISOString()}); // (has no row of its own)
   await t.told('one',4);await wait(600);await t.click('one');await wait(1900);let s=await t.look();
   assert.equal(s.line,'여기부터 새 대화 3개');assert.equal(s.end,0,'the newest is seen');assert.ok(s.at>84&&s.seen.includes(tag+'-3'));assert.equal(s.button,null);assert.deepEqual(s.rail,[0,0]);
   // More than one answer holds, and nothing known before opening: the newest hundred come first, the line stands above all.
   await t.enter('two');await wait(300);tag=t.arrive('one',130);await t.enter('one');await wait(900);s=await t.look();
   assert.equal(s.line,'여기부터 새 대화 130개');assert.equal(s.next,tag+'-1');assert.ok(Math.abs(s.at-84)<=2,JSON.stringify(s));assert.equal(s.button,'99+');assert.deepEqual(s.rail,['99+',0]);assert.equal(s.order,true);await whole(t,'one','130 at once');
   // Known before opening, but not all of them: the room does not open with a gap.
   await t.enter('two');await wait(300);const first=Number(s.seen.at(-1).split('-')[1])+1;t.arrive('one',640);await t.told('one',100);await wait(600);await t.enter('one');await wait(900);s=await t.look();
   assert.equal(s.line,`여기부터 새 대화 ${130-first+1+640}개`);assert.equal(s.next,tag+'-'+first);assert.ok(Math.abs(s.at-84)<=2,JSON.stringify(s));assert.equal(s.order,true);await whole(t,'one','640 more');
   // The site opened anew: the room that was open last, its messages from the browser's own store.
   await page.locator('#conversationNew').click();await page.waitForFunction(()=>FrommUnread.getCount('one')===0,null,{timeout:8000});await wait(900);tag=t.arrive('one',20);await page.goto('about:blank');await page.goto(server.url);await t.ready('one');await wait(1800);
   s=await t.look();assert.equal(s.line,'여기부터 새 대화 20개');assert.equal(s.next,tag+'-1');assert.ok(Math.abs(s.at-84)<=2,JSON.stringify(s));assert.equal(s.rail[0],s.button);await t.close();
  },
  async 'what comes while the room is open'(){
   const t=await open(),{page}=t;await t.enter('one');
   // In view as it comes: no number for a moment, no line.
   await page.evaluate(()=>{window.numbers=[];const note=()=>numbers.push(FrommUnread.getCount('one'));new MutationObserver(note).observe(document.querySelector('#rooms'),{subtree:true,childList:true,attributes:true,characterData:true});});
   let tag=t.arrive('one',1);await t.ready('one');await wait(900);let s=await t.look();assert.equal(s.end,0);assert.equal(s.lines,0);assert.equal(s.button,null);assert.deepEqual(await page.evaluate(()=>numbers.filter(Boolean)),[]);
   // Reading further up: counted, in the list too, and the page stays.
   await page.mouse.move(600,400);await page.mouse.wheel(0,-1500);await wait(600);const y=await page.evaluate(()=>scrollY);
   tag=t.arrive('one',2);await t.ready('one');await wait(600);s=await t.look();assert.equal(s.button,'2');assert.deepEqual(s.rail,['2',0]);assert.equal(s.lines,0,'the reader was here all the time');assert.ok(Math.abs(await page.evaluate(()=>scrollY)-y)<2);
   // The photo tab and back: opened at the line, or where the reader was.
   await page.evaluate(()=>setFilter('image'));await wait(700);await page.evaluate(()=>setFilter('all'));await wait(1200);s=await t.look();assert.equal(s.line,'여기부터 새 대화 2개');assert.equal(s.next,tag+'-1');assert.deepEqual(s.rail,['2',0],'not read yet');
   await page.locator('#conversationNew').click();await page.waitForFunction(()=>FrommUnread.getCount('one')===0,null,{timeout:8000});
   // Another tab in front for a while, the room left at its newest message.
   await wait(500);await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));});tag=t.arrive('one',30);await wait(300);
   await page.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));});await t.ready('one');await wait(1800);s=await t.look();assert.equal(s.line,'여기부터 새 대화 30개');assert.equal(s.next,tag+'-1');assert.ok(Math.abs(s.at-84)<=2,JSON.stringify(s));assert.equal(s.rail[0],s.button);
   // A refresh keeps the place where the reader is.
   await page.mouse.wheel(0,600);await wait(900);const before=await t.look();await page.reload();await t.ready('one');await wait(1500);s=await t.look();assert.equal(s.seen[0],before.seen[0]);assert.equal(s.rail[0],before.rail[0],'the number is kept');await t.close();
  },
  async 'the phone is as before'(){
   const t=await open({viewport:{width:390,height:760},hasTouch:true,isMobile:true}),{page}=t;await t.enter('one');await t.enter('two');await wait(300);t.arrive('one',28);await t.told('one',28);await wait(500);
   await t.enter('one');const s=await t.look();assert.equal(s.lines,0);assert.ok(s.end<3,JSON.stringify(s));assert.deepEqual(s.rail,[0,0],'read by opening it');await t.close();
  }
 };
 const only=process.env.PART;
 try{for(const [name,run] of Object.entries(parts)){if(only&&!name.includes(only))continue;const at=Date.now();await run();console.log('ok -',name,((Date.now()-at)/1000).toFixed(1)+'s');}}
 finally{await browser.close();await server.close();}
})().catch(e=>{console.error(e);process.exit(1);});
