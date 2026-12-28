'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const {serve,open}=require('./helpers/phase3-fixture.cjs');
(async()=>{const server=await serve(),browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{})}),shots=process.env.CALENDAR_PANEL_SCREENSHOT_DIR;
 // Frame-timed animation checks: the WebGL header (fromm.webglGlass.v1) is off, because without a GPU
 // (this machine, GitHub runners) one software-rendered glass frame takes 100ms+ and skews the timing.
 const cssBar={newContext:async options=>{const c=await browser.newContext(options);await c.addInitScript(()=>{try{localStorage.setItem('fromm.webglGlass.v1','off');}catch{}});return c;}};try{
 for(const viewport of [{width:1440,height:900},{width:390,height:844},{width:980,height:2200},{width:844,height:390},{width:1440,height:900,installed:true}]){
  const {page,context,errors}=await open(cssBar,server.url,viewport);
  if(!viewport.installed)await page.locator('#chatToolsBtn').click();
  await page.locator('#dateCalendar.open').waitFor({state:'visible'});
  await page.waitForFunction(()=>Number(getComputedStyle(document.querySelector('#chatToolsPanel')).opacity)>.99);
  assert.equal(await page.locator('#datePickerBtn').isVisible(),false,'no extra date picker activation step');
  assert.equal(await page.locator('.chat-tools-title').innerText(),'대화 검색 / 날짜 찾기');
  for(const id of ['myRepliesBtn']){assert.equal(await page.locator('#'+id).getAttribute('type'),'checkbox');assert.equal(await page.locator('#'+id).isChecked(),false);}
  await page.evaluate(()=>{state.calendarMonth=new Date(2026,9,1);renderDateCalendar();});
  if(viewport.width===1440&&!viewport.installed||viewport.width===390){
   for(const theme of ['glow','aqua','sky','lavender','neutral','classic']){
    await page.evaluate(theme=>FrommThemes.set(theme),theme);
    const palette=await page.evaluate(()=>{
     const probe=document.createElement('span');document.body.append(probe);const rgb=token=>{probe.style.color=`var(--theme-${token})`;return getComputedStyle(probe).color;};
     const expected={card:rgb('card'),soft:rgb('soft'),accent:rgb('accent'),selected:rgb('selected')};probe.remove();
     const input=document.querySelector('#myRepliesBtn');input.checked=true;
     const day=document.querySelector('.date-day.has-chat');day.classList.add('today','selected');
     const actual={calendar:getComputedStyle(document.querySelector('#dateCalendar')).backgroundColor,restDay:getComputedStyle(document.querySelector('.date-day:not(.selected):not(.today)')).backgroundColor,close:getComputedStyle(document.querySelector('.glowme-search-close')).backgroundColor,clear:getComputedStyle(document.querySelector('.chat-search-clear')).backgroundColor,footer:getComputedStyle(document.querySelector('.search-panel-footer')).backgroundColor,nav:getComputedStyle(document.querySelector('#chatMatchNav')).backgroundColor,check:getComputedStyle(input).backgroundColor,radius:getComputedStyle(input).borderRadius,tick:getComputedStyle(input,'::after').opacity,dot:getComputedStyle(day,'::after').backgroundColor,ring:getComputedStyle(day).boxShadow,selection:getComputedStyle(input.closest('label'),'::selection').backgroundColor};
     input.checked=false;day.classList.remove('today','selected');return{expected,actual};
    });
    for(const target of ['calendar','restDay','close','clear'])assert.equal(palette.actual[target],'rgba(0, 0, 0, 0)',theme+' '+target+' has no colored region');assert.equal(palette.actual.footer,palette.expected.card,theme+' calendar footer');/* PC: the arrows stand on the option row without a box (2026-12-28). */assert.equal(palette.actual.nav,viewport.width===1440?'rgba(0, 0, 0, 0)':palette.expected.soft,theme+' search navigation');assert.equal(palette.actual.check,palette.expected.accent,theme+' checked control');assert.equal(palette.actual.radius,'50%','reply checkbox remains circular');assert.equal(palette.actual.tick,'1');assert.equal(palette.actual.dot,palette.expected.accent,theme+' calendar marker');assert.ok(palette.actual.ring.includes(palette.expected.accent),theme+' today ring');assert.equal(palette.actual.selection,palette.expected.selected,theme+' text selection');
    if(shots&&viewport.width===1440&&['sky','classic'].includes(theme)){fs.mkdirSync(shots,{recursive:true});await page.screenshot({path:shots+'/palette-'+theme+'.png'});}
   }
   // The dark theme on a PC: the day under the pointer and the chosen one are in the theme's pink (its other colors are as
   // dark as the panel; user report 2026-12-28). The number stays readable on it.
   if(viewport.width===1440){
    const day=page.locator('#dateCalendar .date-day[data-date="2026-10-14"]'),color=()=>day.evaluate(e=>{const c=document.createElement('canvas').getContext('2d');c.fillStyle=getComputedStyle(e).backgroundColor;c.fillRect(0,0,1,1);return [...c.getImageData(0,0,1,1).data].slice(0,3);});
    await day.hover();await page.waitForTimeout(250);const under=await color();await day.evaluate(e=>e.classList.add('selected'));await page.waitForTimeout(250);const chosen=await color(),text=await day.evaluate(e=>getComputedStyle(e).color);await day.evaluate(e=>e.classList.remove('selected'));
    assert.deepEqual([under,chosen,text],[[69,39,49],[111,51,64],'rgb(255, 255, 255)'],'dark theme day highlight');
   }
   await page.evaluate(()=>FrommThemes.set('glow'));
  }
  const calendar=await page.locator('#dateCalendar').boundingBox(),move=await page.locator('#dateJumpBtn').boundingBox();const fields=await page.locator('.search-panel-scroll').boundingBox();assert.ok(move.y>=fields.y+fields.height-1,'move footer is below scrollable calendar area');
  const panel=await page.locator('#chatToolsPanel').boundingBox();assert.ok(move.width>=panel.width-50);assert.ok(move.y+move.height<=panel.y+panel.height,'Move remains visible on short screens');
  // Six-week calendars must not overflow sideways, and the bottom row must
  // remain reachable in the INNER scrolling body, even in landscape mode.
  await page.evaluate(()=>{state.calendarMonth=new Date(2026,4,1);renderDateCalendar();});
  await page.waitForTimeout(250);
  const lastDay=page.locator('#dateCalendar .date-day').last();
  await lastDay.scrollIntoViewIfNeeded();
  const grid=await page.evaluate(()=>{
   const scroller=document.querySelector('.search-panel-scroll');
   const calendar=document.querySelector('#dateCalendar');
   const last=calendar.querySelector('.date-day:last-child');
   const s=scroller.getBoundingClientRect(),c=calendar.getBoundingClientRect(),l=last.getBoundingClientRect();
   return {scroller:s.toJSON(),calendar:c.toJSON(),last:l.toJSON(),scrollHeight:scroller.scrollHeight,clientHeight:scroller.clientHeight,scrollTop:scroller.scrollTop};
  });
  assert.ok(grid.calendar.left>=grid.scroller.left-3&&grid.calendar.right<=grid.scroller.right+3,'calendar fits search panel width');
  assert.ok(grid.last.left>=grid.scroller.left-3&&grid.last.right<=grid.scroller.right+3,'last date stays inside panel width');
  assert.ok(grid.last.top>=grid.scroller.top-3&&grid.last.bottom<=grid.scroller.bottom+3,
    'last calendar week is reachable through inner scroll at '+viewport.width+'x'+viewport.height+': '+JSON.stringify(grid));
  await page.evaluate(()=>{state.calendarMonth=new Date(2026,9,1);renderDateCalendar();document.querySelector('.search-panel-scroll').scrollTop=0;});
  if(shots){fs.mkdirSync(shots,{recursive:true});await page.screenshot({path:shots+`/panel-${viewport.width}${viewport.installed?'-pwa':''}.png`});}
  const before=await page.evaluate(()=>({y:scrollY,key:state.chatMatchKey}));
  await page.locator('.date-day[data-date="2026-10-09"]').click();
  assert.equal(await page.evaluate(()=>state.selectedDate),'2026-10-09');assert.equal(await page.locator('#dateCalendar').getAttribute('aria-hidden'),'false');assert.equal(await page.evaluate(()=>state.chatMatchKey),before.key,'selecting does not navigate until Move');
  await page.locator('#dateJumpBtn').click();await page.waitForFunction(()=>document.querySelector('.date-target-flash'));
  if(!viewport.installed)await page.locator('#chatToolsBtn').click();
  await page.locator('#chatSearchInput').fill('합성 대화');await page.waitForFunction(()=>state.chatQuery==='합성 대화');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert.deepEqual(errors,[]);
  if(viewport.width===1440&&!viewport.installed){
   // Contrast is read on the settled panel: the match count fades in over 300ms after typing, and a slow
   // runner read it mid-fade (1.42:1, 2026-12-16; same on main with the CPU slowed).
   await page.evaluate(()=>Promise.all(document.querySelector('#chatToolsPanel').getAnimations({subtree:true}).filter(a=>a.effect?.getComputedTiming().endTime!==Infinity).map(a=>a.finished.catch(()=>{}))));
   await page.addScriptTag({path:require.resolve('axe-core/axe.min.js')});const violations=await page.evaluate(async()=>{const r=await axe.run('#chatToolsPanel',{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}});return r.violations.map(v=>v.id);});assert.deepEqual(violations,[]);}
  if([1440,390].includes(viewport.width)&&!viewport.installed){
   const alerts=[];page.on('dialog',async dialog=>{alerts.push(dialog.message());await dialog.accept();});
   await page.evaluate(()=>jumpToDate('2026-10-08'));
   const sheet=page.locator('#saveResultModal');await sheet.waitFor({state:'visible'});
   assert.equal(await sheet.locator('#saveResultTitle').textContent(),'날짜 이동');
   assert.match(await sheet.locator('#saveResultSummary').textContent(),/대화를 찾지 못했습니다/);
   await page.evaluate(async()=>{
    await scrollToOriginalMessage('missing-fixture');
    showSaveNotice('저장 완료 · 2개');
   });
   assert.equal(await sheet.locator('#saveResultTitle').textContent(),'저장 결과');
   await sheet.locator('#saveResultClose').click();
   assert.equal(await sheet.locator('#saveResultTitle').textContent(),'날짜 이동');
   await sheet.getByRole('button',{name:'닫기',exact:true}).click();
   assert.equal(await sheet.locator('#saveResultTitle').textContent(),'인용 원문');
   await page.keyboard.press('Escape');await sheet.waitFor({state:'hidden'});
   assert.deepEqual(alerts,[]);assert.deepEqual(errors,[]);
  }
  if(viewport.width===1440&&!viewport.installed){
   // PC: the panel folds back toward the search button when closed and unfolds from it when opened, rows following.
   const motion=await page.evaluate(async()=>{const panel=document.querySelector('#chatToolsPanel'),pick=()=>({t:performance.now()-t0,display:getComputedStyle(panel).display,clip:getComputedStyle(panel).clipPath,head:+getComputedStyle(panel.querySelector('.search-panel-heading')).opacity});
    if(!panel.classList.contains('open'))openChatToolsPanel();await new Promise(r=>setTimeout(r,400));
    let t0=performance.now();closeChatToolsPanel();const fold=[];while(performance.now()-t0<320){await new Promise(requestAnimationFrame);fold.push(pick());}
    t0=performance.now();openChatToolsPanel();const unfold=[];while(performance.now()-t0<400){await new Promise(requestAnimationFrame);unfold.push(pick());}return {fold,unfold};});
   assert.ok(motion.fold.filter(f=>f.t<150).every(f=>f.display==='flex')&&motion.fold.some(f=>f.t<190&&f.clip.includes('calc'))&&motion.fold.at(-1).display==='none','closing folds the panel before hiding it');
   assert.ok(motion.unfold.some(f=>f.t>40&&f.t<200&&f.clip.includes('calc')&&f.head<1)&&motion.unfold.at(-1).clip.startsWith('inset(0px 0px 0% 0%')&&motion.unfold.at(-1).head===1,'opening unfolds the panel and its rows in order');
  }
  await context.close();console.log(`${viewport.width}${viewport.installed?'-PWA':''}: inline calendar, rounded native checkbox semantics, select/Move, panel layout PASS`);
 }
}finally{await browser.close();await server.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
