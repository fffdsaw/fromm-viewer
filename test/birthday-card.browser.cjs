'use strict';
// Synthetic cards only. No filled birthdayCard field has been seen yet: several likely shapes are tried, and the empty ones must not become cards.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const {serve,open}=require('./helpers/phase3-fixture.cjs');
const out=process.env.PC_SCREENS_DIR;if(out)fs.mkdirSync(out,{recursive:true});
const letter='생일 진심으로 축하해요! 🎂\n오늘 하루 제일 행복했으면 좋겠어요.\n맛있는 거 많이 먹고, 늘 고마워요 💗';
(async()=>{const server=await serve(),browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{})});
async function visit(messages,{viewport={width:1440,height:900},nick='단추',theme='glow'}={}){
 const view=await open(browser,server.url,viewport),{page}=view;
 await page.evaluate(({messages,nick,theme})=>{
  FrommThemes.set(theme);state.room.host.nick='하루';document.querySelector('#artistTitle').textContent='하루';if(nick)FrommFanNick.set(state.room,nick);
  state.messages=messages.map((m,i)=>({messageId:'m'+i,userType:'star',type:'text',content:'',createdAt:new Date(2026,11,16,0,i).getTime(),...m}));state.chatMessages=state.messages;state.chatHistoryComplete=true;state.chatHistoryLoading=false;state.hasMoreMessages=false;render();
 },{messages,nick,theme});await page.waitForFunction(n=>document.querySelectorAll('#timeline .msg').length>=n,messages.filter(m=>!m.unseen).length);
 return {...view,row:i=>page.locator(`#timeline .msg[data-message-id="m${i}"]`),dialog:page.locator('#birthdayCardDialog'),done:async()=>{assert.deepEqual(view.errors,[]);await view.context.close();}};
}
const cases={
 async 'in the conversation and opened'(){
  const {page,row,dialog,done}=await visit([{content:'오늘도 다들 고생했어요',birthdayCard:null},{birthdayCard:{id:'0123456789abcdef0123',content:letter}},{content:'어제 졸려서 먼저 잠들었어요',birthdayCard:null}]);
  assert.equal(await page.locator('.birthday-card').count(),1);
  assert.equal((await row(1).locator('.birthday-card').innerText()).replace(/\s+/g,' ').trim(),'생일 카드가 도착했어요. 단추 에게 특별한 카드를 보냈어요. 카드 열기');
  const box=await row(1).locator('.birthday-card').boundingBox();assert.equal(box.width,360);assert.equal(await row(1).locator('.birthday-top').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(254, 73, 116)');
  if(out)await page.screenshot({path:out+'/birthday-chat.png'});
  await page.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
  await page.getByRole('button',{name:'카드 열기'}).click();await dialog.waitFor();
  assert.deepEqual((await dialog.innerText()).split('\n').map(s=>s.trim()).filter(Boolean),['생일 카드','하루님이 보냈어요.','12월 16일','To. 단추',...letter.split('\n'),'From. 하루']);
  await page.waitForTimeout(300);assert.equal((await dialog.boundingBox()).width,440);if(out)await page.screenshot({path:out+'/birthday-open.png'});
  // (The white on pink is the official app's, chosen as it is.)
  assert.deepEqual(await page.evaluate(async()=>(await axe.run('#birthdayCardDialog',{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}})).violations.map(v=>v.id+' '+v.nodes.map(n=>n.target).join())).then(list=>list.filter(v=>!/^color-contrast (\.birthday-(to|text|sign),?)+$/.test(v))),[]);
  await dialog.locator('.birthday-close').click();assert.equal(await dialog.isVisible(),false);
  const button=page.locator('.birthday-open');await button.focus();await page.keyboard.press('Enter');await dialog.waitFor();await page.keyboard.press('Escape');assert.equal(await dialog.isVisible(),false);assert.equal(await button.evaluate(b=>b===document.activeElement),true);
  await button.click();await page.mouse.click(20,450);assert.equal(await dialog.isVisible(),false,'a click beside it closes it');await done();
 },
 async 'what is a card and what is not'(){
  // [message, null or [to, text, from]]
  const list=[
   [{content:'보통 글',birthdayCard:null},null],[{content:'보통 글',birthdayCard:{}},null],[{content:'보통 글',birthdayCard:{id:null,content:'',to:null}},null],[{content:'보통 글',birthdayCard:[]},null],[{content:'보통 글',birthdayCard:''},null],[{content:'보통 글',birthdayCard:false},null],[{content:'보통 글'},null],
   [{birthdayCard:{message:letter,fromName:'라온',toName:'도담'}},['도담',letter,'라온']],
   [{birthdayCard:{card:{letter},receiver:{nick:'윤슬'},sender:{nickname:'가람'}}},['윤슬',letter,'가람']],
   [{birthdayCard:JSON.stringify({text:letter})},['단추',letter,'하루']],[{birthdayCard:letter},['단추',letter,'하루']],
   [{birthdayCard:{phrase:letter,imageUrl:'https://fixture.test/card.svg',createdAt:'2026-12-16T00:00:00Z'}},['단추',letter,'하루']],
   [{content:letter,birthdayCard:true},['단추',letter,'하루']],[{type:'birthday_card',content:letter,birthdayCard:null},['단추',letter,'하루']],[{userType:'bot',birthdayCard:{content:'@@@, 축하해요!'}},['단추','단추, 축하해요!','하루']],
   [{birthdayCard:{id:'0123456789abcdef0123'}},['단추','카드 글을 여기서는 읽지 못했어요. Fromm 앱에서 확인해 주세요.','하루']],
   [{birthdayCard:{content:'<img src=x onerror=alert(1)>'}},['단추','<img src=x onerror=alert(1)>','하루']]
  ];
  const {page,row,dialog,done}=await visit(list.map(([m])=>m));
  for(const [i,[,want]] of list.entries()){
   const what=i+' '+JSON.stringify(list[i][0]).slice(0,90);
   assert.equal(await row(i).locator('.birthday-card').count(),want?1:0,what);assert.equal(await row(i).evaluate(e=>e.classList.contains('star')),true,what);
   if(!want){assert.equal(await row(i).locator('.text').innerText(),'보통 글',what);continue;}
   await row(i).locator('.birthday-open').click();assert.deepEqual([await dialog.locator('.birthday-to').innerText(),await dialog.locator('.birthday-text').innerText(),await dialog.locator('.birthday-sign').innerText()],['To. '+want[0],want[1],'From. '+want[2]],what);await page.keyboard.press('Escape');
  }
  await done();
 },
 async 'nothing else of the message is lost'(){
  const {page,row,dialog,done}=await visit([{content:'같이 온 글이에요',birthdayCard:{content:letter}},{type:'image',content:'https://fixture.test/photo.svg',birthdayCard:{content:letter}},{birthdayCard:{content:letter}}],{nick:''});
  assert.equal(await row(0).locator('.birthday-bubble>.text').innerText(),'같이 온 글이에요');assert.equal(await row(1).locator('.media-wrap img').count(),1);
  // The nickname is not known: no name instead of a wrong one.
  assert.match(await row(2).innerText(),/특별한 카드를 보냈어요\./);assert.doesNotMatch(await row(2).innerText(),/에게/);await row(2).locator('.birthday-open').click();assert.equal(await dialog.locator('.birthday-to').count(),0);await done();
 },
 async 'dark theme and a long letter in a low window'(){
  const {page,dialog,done}=await visit([{birthdayCard:{content:(letter+'\n').repeat(12).trim()}}],{viewport:{width:760,height:560},theme:'classic'});
  await page.locator('.birthday-open').click();await page.waitForTimeout(300);const box=await dialog.boundingBox();assert.ok(box.y>=0&&box.y+box.height<=560);assert.equal(await dialog.evaluate(d=>d.scrollHeight>d.clientHeight&&d.scrollTop===0),true);
  if(out)await page.screenshot({path:out+'/birthday-classic.png'});await done();
 },
 async phone(){
  const {page,row,done}=await visit([{content:'보통 글',birthdayCard:null},{unseen:true,birthdayCard:{content:letter}},{type:'birthday_card',content:letter,birthdayCard:{content:letter}}],{viewport:{width:390,height:844}});
  assert.equal(await page.locator('.birthday-card').count(),0);assert.match(await row(2).innerText(),/생일 진심으로/,'phones stay as they were');await done();
 }
};
try{
 const results=await Promise.allSettled(Object.values(cases).map(run=>run())),failed=results.flatMap((r,i)=>r.status==='rejected'?[Object.keys(cases)[i]+': '+(r.reason?.stack||r.reason)]:[]);
 if(failed.length)throw new Error(failed.join('\n'));console.log('PASS birthday card');
}finally{await browser.close();await server.close();}})().catch(e=>{console.error(e.message||e);process.exitCode=1;});
