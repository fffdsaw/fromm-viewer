'use strict';
// Synthetic profile/history responses through the production GET loaders only.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {revealRail}=require('./helpers/phase3-fixture.cjs');
const root=path.resolve(__dirname,'..');
async function ensureToolsOpen(page){if(await page.locator('#chatToolsPanel').getAttribute('aria-hidden')==='true')await page.locator('#chatToolsBtn').click();}
async function ensureCalendarOpen(page){if(await page.locator('#dateCalendar').getAttribute('aria-hidden')==='true')await page.locator('#datePickerBtn').click();}
const base=(id,day,patch={})=>({messageId:id,userType:'star',type:'text',content:'일반 대화',createdAt:`2026-10-${day}T05:00:00Z`,...patch});
const quote=(userId,content='내가 쓴 합성 원문')=>({messageId:'original',userId,content});
const messages=[base('original','20',{userType:'fan',content:'내가 쓴 합성 원문'}),base('ordinary','21'),
 base('other-reply','22',{mentionedMessage:quote('fan-b')}),
 base('my-reply','23',{content:'내 답장 하나',embeddedMentionedMessage:{messageId:'original',content:'내가 쓴 합성 원문'},mentionedMessage:quote('fan-a')}),
 base('missing-author','24',{mentionedMessage:{messageId:'original',content:'동일한 원문'}}),
 base('my-image-reply','25',{type:'image',content:'https://cdn.example/synthetic.svg',mentionedMessage:quote('fan-a')}),
 base('mine-but-not-artist','25',{userType:'fan',mentionedMessage:quote('fan-a')})];
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{})});
 try{
  for(const width of [1440,390]){
   const context=await browser.newContext({viewport:{width,height:1000},timezoneId:'Asia/Seoul'});
   const page=await context.newPage(),errors=[],requests=[],dialogs=[];
   let profileStatus=200,profileDelay=400,profileId='fan-a',profileMissing=false;
   page.on('pageerror',e=>errors.push(e.message));
   page.on('dialog',async dialog=>{dialogs.push(dialog.message());await dialog.dismiss();});
   await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.hostname==='viewer.test'){
     const file=require('./helpers/asset-path.cjs')(url.pathname)||'index.html';
     if(!['index.html','js/web-native-live.js','js/web-live-pip.js', 'js/web-live-controls.js','js/web-live-chat-probe.js','js/mobile-sync-test.js'].includes(file)) return route.abort();
     return route.fulfill({contentType:file.endsWith('.js')?'text/javascript':'text/html',body:fs.readFileSync(path.join(root,file))});
    }
    if(url.hostname.endsWith('frommyarti.com')){
     requests.push({method:route.request().method(),path:url.pathname});
     assert.equal(route.request().method(),'GET');
     const json=(data,status=200)=>route.fulfill({status,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({success:status===200,data})}).catch(()=>{});
     if(url.pathname==='/v2/user/fan/profile'){
      const id=profileId,status=profileStatus,missing=profileMissing;
      if(profileDelay) await new Promise(r=>setTimeout(r,profileDelay));
      return json({profile:missing?{}:{id}},status);
     }
     if(/^\/v2\/chat\/message\/[^/]+\/messages$/.test(url.pathname)){
      if(url.pathname.includes('/room-b/')) return json({messages:[base('room-b-reply','26',{mentionedMessage:quote('fan-b')})].filter(m=>new Date(m.createdAt)<=new Date(url.searchParams.get('findEndAt')))});
      const end=new Date(url.searchParams.get('findEndAt')).getTime();
      return json({messages:messages.filter(m=>new Date(m.createdAt).getTime()<=end)});
     }
     return json({messages:[],liveRooms:[],channels:[],chatRooms:[]});
    }
    if(url.hostname==='cdn.example') return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="#354c70"/></svg>'});
    return route.abort();
   });
   await require('./helpers/shell-assets.cjs')(page); await page.goto('http://viewer.test/index.html');
   await page.evaluate(()=>{
    setActiveAuth('synthetic-a','synthetic-device','synthetic-account');hideLoginGate();
    state.rooms=[{hostChatRoomId:'room-a',host:{nick:'합성 아티스트 A'}},{hostChatRoomId:'room-b',host:{nick:'합성 아티스트 B'}}];
    const rooms=document.getElementById('rooms');rooms.replaceChildren();
    state.rooms.forEach((r,i)=>{const b=document.createElement('button');b.className='room';b.textContent=r.host.nick;b.onclick=()=>selectRoom(i,b);rooms.append(b);});
   });
   await page.locator('#rooms .room').first().evaluate(el=>el.click());
   await page.waitForFunction(()=>state.chatHistoryComplete);
   await page.evaluate(()=>{window.originalNode=document.querySelector('[data-message-id="original"]');});
   await page.waitForFunction(()=>currentReplyUserId()==='fan-a');
   assert.equal(await page.evaluate(()=>window.originalNode===document.querySelector('[data-message-id="original"]')),true,'identity completion preserves existing conversation nodes');
   profileDelay=0;
   assert.equal(await page.locator('.msg').count(),messages.length);
   assert.equal(await page.locator('.reply-mine').count(),2);
   assert.match(await page.locator('[data-message-id="my-reply"] .reply-label').innerText(),/내 글에/);
   assert.doesNotMatch(await page.locator('[data-message-id="other-reply"] .reply-label').innerText(),/내 글에/);
   assert.equal(requests.filter(r=>r.path==='/v2/user/fan/profile').length,1);
   // Reusing the identity also leaves the existing conversation intact.
   await page.evaluate(()=>ensureReplyIdentity());
   assert.equal(await page.evaluate(()=>window.originalNode===document.querySelector('[data-message-id="original"]')),true);
   await ensureToolsOpen(page);
   await ensureCalendarOpen(page);
   await page.evaluate(()=>{state.calendarMonth=new Date(2026,9,1);renderDateCalendar();});
   const day=d=>page.locator(`.date-day[data-date="2026-10-${d}"]`);
   assert.equal(await page.locator('.has-my-reply,.date-legend').count(),0);
   const dotColor=loc=>loc.evaluate(el=>getComputedStyle(el,'::after').backgroundColor);
   assert.equal(await dotColor(day('23')),'rgb(22, 123, 101)');assert.equal(await dotColor(day('22')),'rgb(22, 123, 101)');
   assert.equal(await day('23').getAttribute('aria-label'),'2026-10-23, 대화 있음');
   await page.evaluate(()=>setSelectedDate('2026-10-23'));assert.equal(await dotColor(day('23')),'rgb(22, 123, 101)');
   // PC has separate year and month buttons (2026-12-28); phones keep the one title that goes year, then month.
   if(width===1440){
    await page.locator('#dateYearBtn').click();assert.equal(await page.locator('.has-my-reply').count(),0);
    await page.locator('.date-year-option',{hasText:'2026'}).click();
    await page.locator('#dateMonthBtn').click();assert.equal(await page.locator('.has-my-reply').count(),0);
    await page.locator('.date-month-option',{hasText:/^10월$/}).click();
   }else{
   await page.locator('#dateCalendarTitle').click();assert.equal(await page.locator('.has-my-reply').count(),0);
   await page.getByRole('button',{name:'2026',exact:true}).click();assert.equal(await page.locator('.has-my-reply').count(),0);
   await page.getByRole('button',{name:'10월',exact:true}).click();
   }
   // Narrower/shorter viewports keep the larger search/calendar panel scrollable.
   await page.setViewportSize({width:width===1440?800:360,height:640});
   await page.waitForTimeout(100);
   const panelBox=await page.locator('#chatToolsPanel').boundingBox();
   if(panelBox.x<0 || panelBox.x+panelBox.width>(width===1440?800:360)+1){console.log('resize panel',width,panelBox,await page.locator('#chatToolsBtn').boundingBox());await page.screenshot({path:'/tmp/fromm-my-replies-resize-failure.png'});}
   assert.ok(panelBox.x>=0 && panelBox.x+panelBox.width<=(width===1440?800:360)+1);
   assert.ok(panelBox.y+panelBox.height<=641,'panel fits the resized viewport');
   assert.equal(await page.locator('.search-panel-scroll').evaluate(el=>getComputedStyle(el).overflowY),'auto');
   await page.setViewportSize({width,height:1000});await page.waitForTimeout(100);
   if(process.env.REPLY_SCREENSHOT_DIR){fs.mkdirSync(process.env.REPLY_SCREENSHOT_DIR,{recursive:true});await page.screenshot({path:path.join(process.env.REPLY_SCREENSHOT_DIR,`reply-calendar-${width}.png`)});}
   await page.locator('#myRepliesBtn').click();
   assert.equal(await page.locator('#myRepliesBtn').isChecked(),true);
   await page.waitForFunction(()=>state.chatMatchKey==='my-reply');
   assert.equal(await page.locator('#chatContextBtn').count(),0);
   assert.equal(await page.locator('.msg').count(),messages.length,'reply targets always retain surrounding conversation');
   assert.equal(await page.locator('#chatMatchPosition').innerText(),'1 / 2');
   assert.equal(await page.locator('#chatMatchPrev').isDisabled(),false,'up wraps around from the first reply');
   // All message target states stay inside the rounded bubble's paint box.
   const highlightStyles=await page.evaluate(()=>{
    const message=document.querySelector('[data-message-id="ordinary"]'), bubble=message.querySelector('.bubble');
    const before=bubble.getBoundingClientRect(), values=[];
    for(const name of ['chat-match-active','date-target-flash','reply-target-flash']){
     message.classList.add(name);const style=getComputedStyle(bubble), box=bubble.getBoundingClientRect();
     values.push({outline:style.outlineStyle,shadow:style.boxShadow,transform:style.transform,width:box.width-before.width,height:box.height-before.height});
     message.classList.remove(name);
    }
    return values;
   });
   for(const style of highlightStyles){assert.equal(style.outline,'none');assert.match(style.shadow,/inset/);assert.equal(style.transform,'none');assert.equal(style.width,0);assert.equal(style.height,0);}
   if(process.env.REPLY_SCREENSHOT_DIR) await page.screenshot({path:path.join(process.env.REPLY_SCREENSHOT_DIR,`reply-focus-${width}.png`)});

   await page.evaluate(()=>{window.contextNode=document.querySelector('[data-message-id="ordinary"]');});
   await page.locator('#chatMatchNext').click();
   await page.waitForFunction(()=>state.chatMatchKey==='my-image-reply');
   assert.equal(await page.locator('#chatMatchPosition').innerText(),'2 / 2');
   assert.equal(await page.locator('#chatMatchNext').isDisabled(),false,'down wraps around from the last reply');
   assert.equal(await page.evaluate(()=>window.contextNode===document.querySelector('[data-message-id="ordinary"]')),true,'nearby arrow jumps preserve existing DOM');
   await page.locator('#chatMatchPrev').click();await page.waitForFunction(()=>state.chatMatchKey==='my-reply');
   // Wrap-around: 1 / N up goes to N / N, N / N down goes to 1 / N; from 0 / N up goes to the newest.
   const position=()=>page.locator('#chatMatchPosition').innerText();
   await page.locator('#chatMatchPrev').click();await page.waitForFunction(()=>state.chatMatchKey==='my-image-reply');assert.equal(await position(),'2 / 2');
   await page.locator('#chatMatchNext').click();await page.waitForFunction(()=>state.chatMatchKey==='my-reply');assert.equal(await position(),'1 / 2');
   await page.evaluate(()=>{state.chatMatchKey='';syncChatMatchControls();});assert.equal(await position(),'0 / 2');
   assert.equal(await page.locator('#chatMatchPrev').isDisabled(),false,'up is available before a reply is chosen');
   await page.locator('#chatMatchPrev').click();await page.waitForFunction(()=>state.chatMatchKey==='my-image-reply');assert.equal(await position(),'2 / 2');
   await page.locator('#chatMatchPrev').click();await page.waitForFunction(()=>state.chatMatchKey==='my-reply');assert.equal(await position(),'1 / 2');
   // The reached reply glows softly once (PC only), stays inside the bubble, then settles to the steady highlight.
   const glow=await page.evaluate(()=>{const msg=document.querySelector('[data-message-id="my-reply"]'),bubble=msg.querySelector('.bubble');
    return {glowing:msg.classList.contains('chat-match-glow'),others:document.querySelectorAll('.chat-match-glow').length,animation:getComputedStyle(bubble).animationName,glass:document.documentElement.classList.contains('glowme-phase3')};});
   assert.equal(glow.glowing,true,'the reached reply glows');assert.equal(glow.others,1,'only the reached reply glows');
   if(glow.glass)assert.equal(glow.animation,width>700?'chat-match-glow':'none','the glow is a PC-only animation');
   if(glow.glass&&width>700){await page.waitForTimeout(450);const peak=await page.evaluate(()=>getComputedStyle(document.querySelector('[data-message-id="my-reply"] .bubble')).boxShadow);
    assert.match(peak,/inset.*inset/,'the glow is drawn inside the bubble');assert.doesNotMatch(peak.replace(/[^,]*inset[^,]*/g,''),/\d+px/,'no glow outside the bubble');}
   await page.waitForFunction(()=>!document.querySelector('.chat-match-glow'),null,{timeout:2500});
   assert.equal(await page.evaluate(()=>document.querySelector('[data-message-id="my-reply"]').classList.contains('chat-match-active')),true,'steady highlight remains after the glow');
   // The highlight takes the theme accent, not a fixed green.
   if(glow.glass)for(const theme of ['classic','sky','glow']){
    const colors=await page.evaluate(theme=>{window.FrommThemes?.set(theme);const probe=document.createElement('span');probe.style.color='var(--theme-accent)';document.body.append(probe);const accent=getComputedStyle(probe).color;probe.remove();
     return {accent,border:getComputedStyle(document.querySelector('[data-message-id="my-reply"] .bubble')).borderTopColor};},theme);
    assert.equal(colors.border,colors.accent,theme+' match highlight uses the theme accent');
   }
   await ensureToolsOpen(page);
   assert.equal(await page.locator('.msg').count(),messages.length);
   assert.equal(await page.locator('.reply-mine').count(),2);
   await page.locator('#chatSearchInput').fill('하나');
   await page.waitForFunction(()=>state.chatQuery==='하나' && state.chatMatchKey==='my-reply');assert.equal(await page.locator('.msg').count(),messages.length);assert.equal(await page.evaluate(()=>chatMatches().length),1);
   if(width===1440){assert.equal(await page.locator('#chatSearchCount').textContent(),'');assert.equal(await page.locator('#chatMatchPosition').innerText(),'1 / 1','PC shows the count beside the arrows');}
   else assert.equal(await page.locator('#chatSearchCount').innerText(),'1개');
   await page.locator('#chatSearchClear').click();assert.equal(await page.locator('.msg').count(),messages.length);
   await page.locator('#chatSearchInput').fill('원문');await page.waitForFunction(()=>state.chatQuery==='원문');
   const quoteMarkColor=await page.locator('.reply-content mark').first().evaluate(el=>getComputedStyle(el).backgroundColor);
   assert.equal(quoteMarkColor,'rgb(178, 222, 200)');
   assert.equal(await page.locator('.reply-content mark').first().evaluate(el=>getComputedStyle(el).boxDecorationBreak),'clone');
   await page.locator('#chatSearchClear').click();

   await ensureCalendarOpen(page);
   await day('25').click();assert.equal(await page.locator('#dateCalendar').getAttribute('aria-hidden'),'false','date stays open until explicit move');await page.locator('#dateJumpBtn').click();await page.waitForFunction(()=>state.chatMatchKey==='my-image-reply');
   assert.equal(await page.locator('.msg').count(),messages.length,'date navigation keeps full context and the personal targets');
   await page.locator('[data-message-id="my-reply"] .reply-quote').click();
   await page.waitForFunction(()=>state.onlyMyReplies && state.chatMatchKey==='my-reply' && document.querySelector('[data-message-id="original"]')?.classList.contains('reply-target-flash'));
   assert.equal(await page.locator('#chatMatchNav').isVisible(),true,'reply arrows remain available at the original message');
   assert.equal(await page.locator('.msg').count(),messages.length);
   await page.locator('#chatMatchNext').click();await page.waitForFunction(()=>state.chatMatchKey==='my-image-reply');
   assert.equal(await page.locator('#chatMatchNav').isVisible(),true,'reply navigation continues after opening the original');
   // Plain text search can also navigate matches inside the complete conversation.
   await ensureToolsOpen(page);await page.locator('#myRepliesBtn').uncheck();await page.locator('#chatSearchInput').fill('일반 대화');
   await page.waitForFunction(()=>state.chatQuery==='일반 대화');
   const searchTotal=await page.evaluate(()=>chatMatches().length);assert.ok(searchTotal>1);
   assert.equal(await page.locator('.text mark').first().evaluate(el=>getComputedStyle(el).backgroundColor),quoteMarkColor);
   await page.waitForFunction(()=>state.chatMatchKey==='ordinary');
   assert.equal(await page.locator('.msg').count(),messages.length);
   await page.locator('#chatMatchNext').click();await page.waitForFunction(()=>state.chatMatchKey==='other-reply');
   assert.equal(await page.evaluate(()=>state.chatQuery),'일반 대화');
   await ensureToolsOpen(page);await page.locator('#chatSearchClear').click();
   assert.equal(await page.locator('#chatMatchNav').isVisible(),false);
   await revealRail(page);await page.locator('[data-filter="media"]').click();assert.equal(await page.locator('.media-card').count(),1);
   await revealRail(page);await page.locator('[data-filter="all"]').click();assert.equal(await page.locator('.msg').count(),messages.length);
   // Far-apart matches keep the full conversation but render a bounded window.
   await page.evaluate(()=>{
    window.smallHistory=state.chatMessages;
    state.chatMessages=Array.from({length:3000},(_,i)=>({messageId:'many-'+i,userType:'star',type:'text',content:'주변 대화 '+i,
     createdAt:new Date(Date.UTC(2026,0,1,0,i)).toISOString(),...([0,1500,2999].includes(i)?{mentionedMessage:{messageId:'original',userId:'fan-a',content:'내 원문'}}:{})}));
    state.chatMatchKey='';state.onlyMyReplies=false;render();
   });
   await ensureToolsOpen(page);await page.locator('#myRepliesBtn').click();
   await page.waitForFunction(()=>state.chatMatchKey==='many-0');
   await page.locator('#chatMatchNext').click();await page.waitForFunction(()=>state.chatMatchKey==='many-1500');
   assert.equal(await page.locator('[data-message-id="many-1499"]').count(),1);assert.equal(await page.locator('[data-message-id="many-1501"]').count(),1);
   assert.ok(await page.locator('.msg').count()<1200,'far jumps do not render all history');
   assert.equal(await page.locator('#timeline > .date-sep').first().innerText(),await page.evaluate(()=>dateKey(state.infiniteList[state.chatWindowStart])),'mid-day context windows still show the date');
   const anchorShift=await page.evaluate(()=>{
    const active=document.querySelector('.chat-match-active'), before=active.getBoundingClientRect().top;
    prependChatBatch(1,state.infiniteVersion);return active.getBoundingClientRect().top-before;
   });
   assert.ok(Math.abs(anchorShift)<2,'prepending older context preserves the current reply position');
   const dates=await page.locator('#timeline > .date-sep').allTextContents();assert.equal(new Set(dates).size,dates.length,'prepending replaces the temporary date heading');
   await page.locator('#chatMatchNext').click();await page.waitForFunction(()=>state.chatMatchKey==='many-2999');
   assert.equal(await page.locator('#chatMatchPosition').innerText(),'3 / 3');
   await page.locator('#chatMatchPrev').click();await page.waitForFunction(()=>state.chatMatchKey==='many-1500');
   assert.equal(await page.locator('#chatMatchPosition').innerText(),'2 / 3');
   await page.evaluate(()=>jumpToDate('2026-01-03'));
   await page.waitForFunction(()=>state.chatMatchKey==='many-2999');
   assert.equal(await page.locator('#chatMatchPosition').innerText(),'3 / 3','context date jump lands on a reply after thousands of earlier records');

   assert.equal(await page.locator('#chatToolsBtn svg.magnifier-icon circle').count(),1);
   if(process.env.REPLY_SCREENSHOT_DIR) await page.screenshot({path:path.join(process.env.REPLY_SCREENSHOT_DIR,`reply-context-${width}.png`)});
   // Ordinary date jumps account for the complete header, including its title row.
   await page.evaluate(()=>{state.onlyMyReplies=false;state.chatQuery='';state.chatMatchKey='';render();});
   for(const height of [1000,500]){
    await page.setViewportSize({width,height});await page.evaluate(()=>jumpToDate('2026-01-02'));
    await page.waitForTimeout(150);
    // The jump re-aligns over a few frames while nearby rows settle; measure once the date heading has stopped moving.
    await page.evaluate(()=>new Promise(resolve=>{const top=()=>document.querySelector('.date-sep[data-date="2026-01-02"]')?.getBoundingClientRect().top,end=performance.now()+1500;let last=top(),still=0;
     const tick=()=>{const now=top();still=Math.abs(now-last)<.5?still+1:0;last=now;if(still>=6||performance.now()>end)resolve();else requestAnimationFrame(tick);};requestAnimationFrame(tick);}));
    const position=await page.evaluate(()=>{
     const header=document.querySelector('.viewer-header'), sticky=getComputedStyle(header).position==='sticky';
     const date=document.querySelector('.date-sep[data-date="2026-01-02"]');
     const first=firstMessageOnDate('2026-01-02'), message=document.querySelector(`[data-message-id="${first.messageId}"]`);
     return {inset:sticky?header.getBoundingClientRect().bottom:0,date:date.getBoundingClientRect().top,first:message.getBoundingClientRect().top,height:innerHeight};
    });
    assert.ok(position.date>=position.inset+6 && position.date<=position.inset+24,JSON.stringify(position));
    assert.ok(position.first>position.date && position.first<position.height-20,JSON.stringify(position));
    if(process.env.REPLY_SCREENSHOT_DIR) await page.screenshot({path:path.join(process.env.REPLY_SCREENSHOT_DIR,`date-position-${width}-${height}.png`)});
   }
   await page.setViewportSize({width,height:1000});
   await page.evaluate(()=>{state.chatMessages=window.smallHistory;state.onlyMyReplies=false;state.chatMatchKey='';render();});
   await ensureToolsOpen(page);await page.locator('#myRepliesBtn').click();
   await page.locator('#rooms .room').last().evaluate(el=>el.click());
   await page.waitForFunction(()=>state.room.hostChatRoomId==='room-b'&&state.messages.length===1&&state.historyError);
   assert.equal(await page.evaluate(()=>state.chatHistoryComplete),false,'a repeated single-row boundary without an API completeness marker remains incomplete');
   assert.equal(await page.evaluate(()=>state.onlyMyReplies),false);assert.equal(await page.locator('.reply-mine').count(),0);
   assert.equal(requests.filter(r=>r.path==='/v2/user/fan/profile').length,1,'same account reuses identity across rooms');
   // Account transition clears every personal marker immediately, then uses B's actual ID.
   await page.evaluate(()=>{resetUserScopedMemory();setActiveAuth('synthetic-b','device-b','account-b');state.room={hostChatRoomId:'room-b',host:{nick:'B'}};});
   profileId='fan-b';await page.evaluate(()=>ensureReplyIdentity());
   await page.evaluate(async()=>{await ensureFullChatHistory();render();});
   assert.equal(await page.locator('.reply-mine').count(),1);
   // A failed profile never guesses from UUID; regular chat stays visible and retry works.
   profileStatus=503;
   await page.evaluate(()=>{resetReplyIdentity();render();});await page.evaluate(()=>ensureReplyIdentity());
   assert.equal(await page.locator('.reply-mine').count(),0);assert.equal(await page.locator('.msg').count(),1);
   // The independent search panel may remain open across artist-menu actions.
   await ensureToolsOpen(page);
   assert.equal(await page.locator('#myReplyRetry').isVisible(),true);
   await page.locator('#myRepliesBtn').click();assert.equal(await page.locator('.msg').count(),1,'identity failure retains general conversation');assert.equal(await page.evaluate(()=>chatMatches().length),0,'unconfirmed identity must not identify personal replies');assert.equal(await page.locator('#chatMatchNext').isDisabled(),true);assert.equal(await page.locator('#counts').innerText(),'내 답장 확인 불가');
   profileStatus=200;await page.locator('#myReplyRetry').click();await page.waitForFunction(()=>currentReplyUserId()==='fan-b');
   assert.equal(await page.locator('.msg').count(),1);assert.equal(await page.locator('#myReplyRetry').isVisible(),false);
   // Missing IDs follow the same recoverable path.
   profileMissing=true;await page.evaluate(()=>resetReplyIdentity());await page.evaluate(()=>ensureReplyIdentity());
   assert.equal(await page.evaluate(()=>currentReplyUserId()),'');profileMissing=false;
   // A delayed profile must not restore markers after logout, even if the response arrives.
   profileDelay=300;await page.evaluate(()=>{resetReplyIdentity();window.lateProfile=ensureReplyIdentity();});
   await page.waitForTimeout(60);await page.evaluate(()=>forgetSavedAuth());await page.evaluate(()=>window.lateProfile);
   await page.waitForTimeout(350);
   assert.equal(await page.evaluate(()=>currentReplyUserId()),'');assert.equal(await page.locator('.reply-mine').count(),0);assert.equal(await page.locator('.has-my-reply').count(),0);
   assert.equal(await page.evaluate(()=>state.onlyMyReplies),false);
   assert.deepEqual(dialogs,[]);assert.deepEqual(errors,[]);
   assert.ok(requests.every(r=>r.method==='GET'));
   console.log(`${width}px: profile/history GET loaders, exact author, filter/search, calendar general markers only, consistent inset focus/word marks, date/header/short-screen alignment, date/original jumps, always-full-context arrows/3000-message bounded jumps, SVG icon, media, room/account/reset/failure/retry/late logout PASS`);
   await context.close();
  }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
