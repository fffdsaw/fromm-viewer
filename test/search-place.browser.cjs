'use strict';
// PC: turning the replies view or a word search off goes back to what was being read before it was turned on (user
// request 2026-12-25). A place the reader chose meanwhile (quoted message, date, newest message) stays. Phones are
// unchanged. Synthetic messages only.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {serve,open}=require('./helpers/phase3-fixture.cjs');
const START=Date.UTC(2026,8,1,3),HOUR=3600000;
async function room(browser,url,size){
 const view=await open(browser,url,size),{page}=view;page.setDefaultTimeout(8000);
 await page.evaluate(({START,HOUR})=>{
  ensureReplyIdentity=async()=>true;currentReplyUserId=()=>'fan-a';state.chatHistoryComplete=true;state.hasMoreMessages=false;
  state.messages=state.chatMessages=Array.from({length:600},(_,i)=>({messageId:'m'+i,type:'text',userType:'star',createdAt:START+i*HOUR,content:'합성 메시지 '+i+(i%97===5?' 찾을말':''),
   ...(i%50===20?{mentionedMessage:{messageId:'m'+(i-15),userId:'fan-a',content:'내 합성 글 '+i}}:{})}));
 },{START,HOUR});
 await page.evaluate(()=>setFilter('all'));await page.waitForTimeout(500);
 const at=()=>page.evaluate(()=>{const row=[...document.querySelectorAll('#timeline [data-message-id]')].find(x=>x.getBoundingClientRect().bottom>chatHeaderInset()+8);
  return {id:row?.dataset.messageId,top:Math.round(row?.getBoundingClientRect().top),end:Math.round(document.documentElement.scrollHeight-scrollY-innerHeight)};});
 // The page stands still: the same place three looks in a row.
 const still=async()=>{let last='',same=0;for(let i=0;i<60;i++){const now=JSON.stringify(await at());same=now===last?same+1:0;last=now;if(same>=3)return JSON.parse(now);await page.waitForTimeout(100);}throw new Error('the page keeps moving '+last);};
 const read=async k=>{await page.evaluate(k=>{FrommViewState.cancel();renderChatWindow(filteredMessages(),k);document.querySelector(`#timeline [data-message-id="m${k}"]`).scrollIntoView({block:'center'});},k);return still();};
 const match=key=>page.waitForFunction(key=>state.chatMatchKey===key,key);
 const tools=async()=>{if(await page.locator('#chatToolsPanel').getAttribute('aria-hidden')==='true'){await page.locator('#chatToolsBtn').click();await page.waitForTimeout(350);}};
 const replies=async(on,first='m20')=>{await tools();await page.locator('#myRepliesBtn').click();assert.equal(await page.evaluate(()=>state.onlyMyReplies),on);if(on)await match(first);};
 const word=async(text,first)=>{await tools();await page.locator('#chatSearchInput').fill(text);await page.waitForFunction(text=>state.chatQuery===text,text);if(first)await match(first);};
 // The arrows close the panel.
 const clear=async()=>{await tools();await page.locator('#chatSearchClear').click();};
 const next=async key=>{await page.locator('#chatMatchNext').click();await match(key);};
 return {...view,at,still,read,match,tools,replies,word,clear,next};
}
const near=(now,before,what)=>assert.ok(now.id===before.id&&Math.abs(now.top-before.top)<=2,what+' '+JSON.stringify({before,now}));
const apart=(now,before,what)=>assert.notEqual(now.id,before.id,what+' '+JSON.stringify({before,now}));
(async()=>{const server=await serve(),browser=await chromium.launch({...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{})});try{
 const cases={
  async 'replies view, words, both'(){
   const {page,errors,still,read,tools,replies,word,clear,next}=await room(browser,server.url,{width:1440,height:900});
   let before=await read(455);
   await replies(true);await next('m70');apart(await still(),before,'the arrows go to the replies');await replies(false);near(await still(),before,'replies off');
   // Off while the page is still on its way to a reply.
   await replies(true);await page.locator('#chatMatchNext').click();await replies(false);near(await still(),before,'off in the middle of a jump');
   await word('찾을말','m5');await next('m102');apart(await still(),before,'the arrows go to the word');await clear();near(await still(),before,'word removed with the button');
   await word('찾을말','m5');await word('');near(await still(),before,'word removed by hand');
   // Both on: the place is given back with the last of them.
   await replies(true);await word('합성','m20');await next('m70');await clear();await page.waitForTimeout(300);apart(await still(),before,'the replies view is still on');await replies(false);near(await still(),before,'both off');
   // Nothing found: the page never left, and scrolling on by hand is not undone.
   await word('없는말');const found=await page.evaluate(()=>chatMatches().length);assert.equal(found,0);await page.evaluate(()=>scrollBy(0,-900));const scrolled=await still();await clear();near(await still(),scrolled,'nothing was found');
   // The clear button of an empty search does nothing.
   before=await read(300);await tools();
   // PC shows no clear button for an empty field (2026-12-28), so its handler is called directly there.
   if(await page.locator('#chatSearchClear').isVisible())await clear();else await page.evaluate(()=>document.querySelector('#chatSearchClear').click());near(await still(),before,'an empty search is cleared');
   assert.deepEqual(errors,[]);await page.close();
  },
  async 'at the newest message'(){
   const {page,errors,still,replies,next}=await room(browser,server.url,{width:1440,height:900});
   await page.evaluate(()=>{FrommViewState.cancel();renderChatWindow(filteredMessages(),599);scrollTo(0,1e9);});let before=await still();assert.ok(before.end<=1,'at the end');
   await replies(true);await next('m70');await replies(false);near(await still(),before,'back at the newest');
   // A message that came in meanwhile is seen on the way back.
   await replies(true);await next('m70');
   await page.evaluate(()=>{const last=state.chatMessages.at(-1);state.messages=state.chatMessages=[...state.chatMessages,{...last,messageId:'m600',createdAt:last.createdAt+60000,content:'그 사이에 온 합성 메시지'}];});
   await replies(false);const now=await still();assert.ok(now.end<=1,'the newest message is in view '+JSON.stringify(now));assert.equal(await page.evaluate(()=>!!document.querySelector('[data-message-id="m600"]')),true);
   assert.deepEqual(errors,[]);await page.close();
  },
  async 'a place chosen meanwhile stays'(){
   const {page,errors,still,read,replies,next}=await room(browser,server.url,{width:1440,height:900});
   const before=await read(455);
   await replies(true);await page.locator('[data-message-id="m20"] .reply-quote').click();await page.waitForFunction(()=>document.querySelector('[data-message-id="m5"]')?.classList.contains('reply-target-flash'));await page.waitForTimeout(700);
   let place=await still();await replies(false);near(await still(),place,'the quoted message stays');
   // Arrows again after the quoted message: reading replies goes on, off gives the place back.
   await read(455);await replies(true);await page.locator('[data-message-id="m20"] .reply-quote').click();await page.waitForFunction(()=>document.querySelector('[data-message-id="m5"]')?.classList.contains('reply-target-flash'));await page.waitForTimeout(700);await next('m70');await replies(false);near(await still(),before,'replies again after the quoted message');
   await read(455);await replies(true);await page.evaluate(()=>jumpToDate(localDateKeyFromISO(state.chatMessages[220].createdAt)));await page.waitForFunction(()=>state.chatMatchKey==='m220');
   place=await still();await replies(false);near(await still(),place,'the date stays');
   await read(455);await replies(true);await next('m70');await still();await page.evaluate(()=>FrommViewState.toLatest());await page.waitForFunction(()=>document.documentElement.scrollHeight-scrollY-innerHeight<=1);
   await still();await replies(false);assert.ok((await still()).end<=1,'the newest message stays');
   assert.deepEqual(errors,[]);await page.close();
  },
  async 'phone: as before'(){
   const {page,errors,still,read,match}=await room(browser,server.url,{width:390,height:844});
   const before=await read(455);await page.evaluate(()=>setOnlyMyReplies(true));await match('m20');await page.evaluate(()=>navigateChatMatch(1));await match('m70');await still();
   await page.evaluate(()=>setOnlyMyReplies(false));apart(await still(),before,'a phone stays at the reply');assert.deepEqual(errors,[]);await page.close();
  }
 };
 const only=process.argv[2];
 await Promise.all(Object.entries(cases).filter(([name])=>!only||name===only).map(async([name,run])=>{try{await run();console.log('ok',name);}catch(error){error.message=name+': '+error.message;throw error;}}));
}finally{await browser.close();await server.close();}})().catch(error=>{console.error(error);process.exit(1);});
