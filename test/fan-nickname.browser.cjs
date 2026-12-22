'use strict';
// The fan's own nickname in the artist's messages (js/web-fan-nickname.js): shown, searched, quoted and announced,
// while the messages as received and as saved stay as they are. Everything here is synthetic.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {serve,open}=require('./helpers/phase3-fixture.cjs');
const NICK='합성별명이',t0=Date.now()-3600000;
const row=(id,i,content,extra={})=>({messageId:id,hostChatRoomId:'nick-host',userType:'star',type:'text',content,createdAt:t0+i*60000,...extra});
const messages=[
 row('front',1,'잘 자요',{hasNick:true}),
 row('token',2,'오늘 @@@ 최고, @@@ 고마워'),
 row('there',3,NICK+' 안녕',{hasNick:true}),
 row('plain',4,'별명 없는 글',{hasNick:false}),
 row('mine',5,'내 글 @@@',{userType:'fan',hasNick:true}),
 row('quote',6,'답장이에요',{embeddedMentionedMessage:{messageId:'front',userType:'star',type:'text',content:'잘 자요',hasNick:true}}),
 row('only',7,'',{hasNick:true}),
 row('markup',8,'<b>굵게</b>',{hasNick:true}),
];
const other=messages.map(m=>({...m,messageId:'other-'+m.messageId,hostChatRoomId:'other-host'}));
(async()=>{
 const server=await serve(),browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{})});
 try{
  const {page,context,errors}=await open(browser,server.url,{login:true});
  let nick=NICK,details=0,hold=null;
  await page.route('**/*',async route=>{
   let url=new URL(route.request().url());if(url.pathname==='/__fromm_proxy')url=new URL(url.searchParams.get('url'));
   if(!url.hostname.endsWith('frommyarti.com'))return route.fallback();
   const answer=body=>route.fulfill({contentType:'application/json',body:JSON.stringify(body)}).catch(()=>{});
   if(url.pathname==='/v2/user/fan/profile')return answer({success:true,data:{profile:{id:'nick-user'}}});
   if(url.pathname.startsWith('/v2/chat/fanChatRooms/')){
    details++;if(hold)await hold;
    return answer({success:true,data:{chatRoom:{...(url.pathname.endsWith('/nick-room')?{nick}:{}),sendChatRules:{chatMaxLength:450,forbiddenWords:[]}}}});
   }
   const host=url.pathname.match(/^\/v2\/chat\/message\/([^/]+)\/messages$/)?.[1];
   if(host){
    const start=Date.parse(url.searchParams.get('findStartAt')),end=Date.parse(url.searchParams.get('findEndAt'));
    return answer({success:true,data:{messages:(host==='nick-host'?messages:other).filter(m=>m.createdAt>=start&&m.createdAt<=end).sort((a,b)=>b.createdAt-a.createdAt)}});
   }
   return route.fallback();
  });
  const enter=(id,extra={})=>page.evaluate(({id,extra})=>{
   resetUserScopedMemory();setActiveAuth('synthetic-token','synthetic-device','');hideLoginGate();
   FrommConversation.loadFirebase=async()=>{throw new Error('Synthetic REST fallback only')};
   state.rooms=[{id:id+'-room',hostChatRoomId:id+'-host',host:{nick:'합성 아티스트'},...extra}];
   const button=document.createElement('button');button.className='room';document.querySelector('#rooms').replaceChildren(button);selectRoom(0,button);
  },{id,extra});
  const shown=(prefix='')=>page.evaluate(prefix=>Object.fromEntries([...document.querySelectorAll('#timeline>.msg')].map(el=>[el.dataset.messageId.slice(prefix.length),el.querySelector('.bubble>.text')?.textContent??null])),prefix);
  const named={front:NICK+'잘 자요',token:`오늘 ${NICK} 최고, ${NICK} 고마워`,there:NICK+' 안녕',plain:'별명 없는 글',mine:'내 글 @@@',quote:'답장이에요',markup:NICK+'<b>굵게</b>'};

  // 1. The room's details bring the name after the messages are drawn: they are filled in.
  let release;hold=new Promise(done=>release=done);
  await enter('nick');
  await page.waitForFunction(()=>state.chatHistoryComplete&&document.querySelectorAll('#timeline>.msg').length>=7);
  assert.equal((await shown()).front,'잘 자요','without a name the text is shown as it came');
  release();hold=null;
  await page.waitForFunction(text=>document.querySelector('#timeline>[data-message-id="front"] .text')?.textContent===text,named.front);
  const first=await shown();for(const [id,text] of Object.entries(named))assert.equal(first[id],text,id);
  assert.equal(await page.locator('#timeline .bubble>.text b').count(),0,'message text is never read as HTML');

  // 2. Drawn again: the quote and a message that is only the name too. The search finds the name.
  await page.evaluate(()=>render());
  assert.equal((await shown()).only,NICK,'a message that is only the name');
  assert.equal(await page.locator('#timeline>[data-message-id="quote"] .reply-content').textContent(),named.front);
  const found=await page.evaluate(q=>state.messages.filter(m=>chatMessageMatches(m,q)).map(m=>m.messageId).sort(),NICK);
  assert.deepEqual(found,['front','markup','only','quote','there','token']);
  assert.equal(await page.evaluate(()=>chatMessageMatches(state.messages.find(m=>m.messageId==='front'),'잘 자요')),true);

  // 3. The messages themselves are untouched, in memory and as saved; the name is kept with the saved room.
  const originals=Object.fromEntries(messages.map(m=>[m.messageId,m.content]));
  assert.deepEqual(await page.evaluate(()=>Object.fromEntries(state.messages.map(m=>[m.messageId,m.content]))),originals);
  await page.evaluate(()=>FrommConversation.flush());
  const saved=await page.evaluate(async()=>{const store=FrommConversationCore.createStore();try{const v=await store.read('user:nick-user','nick-host');return {nick:v.meta.fanNick,rows:Object.fromEntries(v.messages.map(m=>[m.messageId,m.content]))};}finally{await store.close();}});
  assert.deepEqual(saved,{nick:NICK,rows:originals});

  // 4. Another artist's room without a name does not borrow this one; the name of the room list is used when it has one.
  await enter('other');
  await page.waitForFunction(()=>state.chatHistoryComplete&&document.querySelectorAll('#timeline>.msg').length>=7);await page.waitForTimeout(500);
  assert.equal((await shown('other-')).front,'잘 자요','no name from another room');
  await enter('other',{nick:'다른별명'});
  await page.waitForFunction(()=>document.querySelector('#timeline>[data-message-id="other-front"] .text')?.textContent==='다른별명잘 자요');

  // 5. After a reload the saved name is there before the room's details answer.
  hold=new Promise(done=>release=done);await page.reload();
  await enter('nick');
  await page.waitForFunction(text=>document.querySelector('#timeline>[data-message-id="front"] .text')?.textContent===text,named.front,{timeout:5000});
  // A new name in the details replaces the saved one.
  nick='새별명';release();hold=null;
  await page.waitForFunction(()=>document.querySelector('#timeline>[data-message-id="front"] .text')?.textContent==='새별명잘 자요');

  // 6. The phone layout stays as it is.
  await page.setViewportSize({width:390,height:844});await page.waitForTimeout(300);
  assert.equal(await page.evaluate(()=>messageText(state.messages.find(m=>m.messageId==='front'))),'잘 자요');
  assert.deepEqual(errors,[]);await context.close();
  console.log(`Fan nickname: filled in after the room's details (${details} requests), quote, search, saved originals, rooms apart, reload and phone PASS`);
 }finally{await browser.close();await server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
