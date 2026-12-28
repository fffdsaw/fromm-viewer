'use strict';
// Synthetic fixture only. PC search panel: one size in every state, the count and arrows beside
// '내 글에 온 답장', and separate year and month buttons in the calendar.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const {serve,open}=require('./helpers/phase3-fixture.cjs');
const out=process.env.PC_SCREENS_DIR;if(out)fs.mkdirSync(out,{recursive:true});
(async()=>{const server=await serve(),browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{})});
try{
 for(const viewport of [{width:1440,height:900},{width:1280,height:700}]){
  const {page,context,errors}=await open(browser,server.url,viewport),panel=page.locator('#chatToolsPanel');
  const settle=()=>page.waitForTimeout(450);
  const month=(y,m)=>page.evaluate(([y,m])=>{state.calendarMonth=new Date(y,m-1,1);renderDateCalendar();},[y,m]);
  const search=async text=>{await page.fill('#chatSearchInput',text);await page.waitForFunction(q=>state.chatQuery===q,text);};
  await page.click('#chatToolsBtn');await month(2026,10);await settle();
  const size=await panel.boundingBox();
  // Rounded: the panel is centered on nothing, but fractions of a pixel are not a jump.
  const same=async name=>{await page.waitForTimeout(60);const now=await panel.boundingBox();for(const key of ['x','y','width','height'])assert.ok(Math.abs(now[key]-size[key])<1,`${viewport.width}: panel ${key} is unchanged (${name}): ${size[key]} -> ${now[key]}`);};
  assert.equal(await page.locator('#chatSearchInput').getAttribute('placeholder'),'찾을 말을 입력하세요');
  assert.equal(await page.getByRole('searchbox',{name:'채팅 검색'}).count(),1,'the field keeps its name for screen readers');
  assert.equal(await page.locator('#chatSearchClear').isVisible(),false,'nothing to clear yet');
  assert.equal(await page.locator('#chatMatchNav').isVisible(),false);

  // Found: the count and arrows are on the option row, the field holds only the clear button.
  await search('합성');await page.waitForFunction(()=>/^1 \/ \d+$/.test(document.querySelector('#chatMatchPosition').textContent));await settle();await same('found');
  assert.equal(await page.locator('#chatSearchCount').isVisible(),false);
  const row=await page.evaluate(()=>{const box=s=>document.querySelector(s).getBoundingClientRect(),mid=r=>(r.top+r.bottom)/2;
   const input=box('#chatSearchInput'),clear=box('#chatSearchClear'),option=box('.search-option-row .search-panel-option'),nav=box('#chatMatchNav'),count=box('#chatMatchPosition'),prev=box('#chatMatchPrev'),next=box('#chatMatchNext');
   return {inside:clear.left>input.left&&clear.right<input.right&&clear.top>=input.top&&clear.bottom<=input.bottom,clearMid:Math.abs(mid(clear)-mid(input)),below:nav.top>=input.bottom,level:Math.abs(mid(nav)-mid(option)),right:Math.abs(nav.right-input.right),order:count.right<=prev.left&&prev.right<=next.left,apart:option.right<count.left,size:[prev.width,prev.height,next.width,next.height]};});
  assert.ok(row.inside&&row.clearMid<1,'the clear button is centered in the field '+JSON.stringify(row));
  assert.ok(row.below&&row.level<1&&row.right<1.5&&row.order&&row.apart,'count and arrows at the right end of the option row '+JSON.stringify(row));
  assert.deepEqual(row.size,[32,32,32,32]);
  if(out)await page.screenshot({path:`${out}/search-found-${viewport.width}.png`});
  const before=await page.locator('#chatMatchPosition').textContent();await page.click('#chatMatchNext');
  await page.waitForFunction(t=>document.querySelector('#chatMatchPosition').textContent!==t,before);

  // Not found: said inside the field, beside the clear button.
  await search('없는말');await page.waitForFunction(()=>document.querySelector('#chatSearchCount').textContent==='결과 없음');await settle();await same('not found');
  assert.equal(await page.locator('#chatMatchNav').isVisible(),false,'no arrows without a result');
  assert.equal(await page.evaluate(()=>{const c=document.querySelector('#chatSearchCount').getBoundingClientRect(),x=document.querySelector('#chatSearchClear').getBoundingClientRect(),i=document.querySelector('#chatSearchInput'),r=i.getBoundingClientRect();return c.right<=x.left&&c.top>=r.top&&c.bottom<=r.bottom&&r.right-parseFloat(getComputedStyle(i).paddingRight)<=c.left+1;}),true,'long text does not run under the note');
  await page.click('#chatSearchClear');await same('cleared');
  assert.equal(await page.locator('#chatSearchInput').inputValue(),'');assert.equal(await page.locator('#chatSearchClear').isVisible(),false);
  assert.equal(await page.evaluate(()=>document.activeElement.id),'chatSearchInput');

  // Calendar: each button opens its own list, pressing it again or choosing returns to the days.
  const year=page.locator('#dateYearBtn'),monthButton=page.locator('#dateMonthBtn'),days=page.locator('.date-day');
  assert.deepEqual([await year.textContent(),await monthButton.textContent()],['2026년','10월']);
  assert.equal(await page.locator('#dateCalendarTitle').isVisible(),false);
  await year.click();await same('years');
  assert.equal(await page.locator('.date-year-option').count(),12);assert.equal(await page.locator('.date-month-option').count(),0);
  assert.deepEqual(await page.locator('.date-year-option.selected').allTextContents(),['2026'],'the year being viewed is marked');
  assert.equal(await year.getAttribute('aria-expanded'),'true');assert.equal(await monthButton.getAttribute('aria-expanded'),'false');
  await page.locator('.date-year-option',{hasText:'2025'}).click();await same('year chosen');
  assert.deepEqual([await year.textContent(),await monthButton.textContent(),await page.locator('.date-day:not(.outside)').count()],['2025년','10월',31],'choosing a year returns to the days of the same month');
  assert.equal(await page.evaluate(()=>document.activeElement.id),'dateYearBtn','the keyboard stays where it was');
  await monthButton.click();await same('months');
  assert.equal(await page.locator('.date-month-option').count(),12);assert.deepEqual(await page.locator('.date-month-option.selected').allTextContents(),['10월']);
  await year.click();assert.equal(await page.locator('.date-year-option').count(),12,'the other button switches lists');
  await monthButton.click();await page.locator('.date-month-option',{hasText:/^2월$/}).click();await same('month chosen');
  assert.deepEqual([await year.textContent(),await monthButton.textContent(),await page.locator('.date-day:not(.outside)').count()],['2025년','2월',28]);
  await monthButton.click();await monthButton.click();assert.ok(await days.count()>=28,'pressing the open button again returns to the days');
  await page.click('#dateNextMonth');assert.equal(await monthButton.textContent(),'3월');await page.click('#datePrevMonth');assert.equal(await monthButton.textContent(),'2월');
  // Four, five and six week months, and the last week is not cut off.
  for(const [y,m] of [[2026,2],[2026,10],[2026,5]]){await month(y,m);await same(`${y}-${m}`);
   assert.equal(await page.evaluate(()=>{const g=document.querySelector('#dateCalendarGrid').getBoundingClientRect();return [...document.querySelectorAll('.date-day')].every(d=>{const r=d.getBoundingClientRect();return r.height>=24&&r.bottom<=g.bottom+.5;});}),true,'every week is inside the grid');}
  await month(2026,10);
  // Only the open button and the current choice are tinted, in every theme, and the text stays readable.
  for(const theme of ['glow','aqua','sky','lavender','neutral','classic']){
   await page.evaluate(theme=>FrommThemes.set(theme),theme);
   if(await monthButton.getAttribute('aria-expanded')==='false')await monthButton.click();
   await page.mouse.move(5,5);await page.waitForTimeout(250);
   const look=await page.evaluate(()=>{
    const canvas=Object.assign(document.createElement('canvas'),{width:1,height:1}),ctx=canvas.getContext('2d',{willReadFrequently:true});
    const rgb=color=>{ctx.clearRect(0,0,1,1);ctx.fillStyle=color;ctx.fillRect(0,0,1,1);return [...ctx.getImageData(0,0,1,1).data];};
    const light=([r,g,b])=>[r,g,b].map(v=>(v/=255)<=.03928?v/12.92:((v+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
    const read=s=>{const c=getComputedStyle(document.querySelector(s)),bg=rgb(c.backgroundColor),fg=rgb(c.color),a=light(bg),b=light(fg);return {alpha:bg[3],bg:bg.slice(0,3).join(),ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)};};
    return {open:read('#dateMonthBtn'),rest:read('#dateYearBtn'),chosen:read('.date-month-option.selected'),other:read('.date-month-option:not(.selected)')};});
   assert.equal(look.rest.alpha,0,theme+' closed button has no fill');assert.equal(look.other.alpha,0,theme+' other months have no fill');
   assert.ok(look.open.alpha===255&&look.chosen.alpha===255&&look.open.bg===look.chosen.bg,theme+' the open button and the current month share one tint');
   assert.ok(look.open.ratio>=4.5&&look.chosen.ratio>=4.5,theme+' tinted text is readable '+JSON.stringify(look));
  }
  await page.evaluate(()=>FrommThemes.set('glow'));await monthButton.click();
  await page.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
  await monthButton.click();await page.waitForTimeout(300);
  assert.deepEqual(await page.evaluate(async()=>(await axe.run('#chatToolsPanel',{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}})).violations.map(v=>v.id)),[]);
  assert.deepEqual(errors,[]);await context.close();
 }
 // The panel opens at the same height every time, also while its button is still settling.
 {const tops=new Set();for(const wait of [0,120,260,500]){const {page,context}=await open(browser,server.url,{width:1440,height:900});await page.waitForTimeout(wait);await page.click('#chatToolsBtn');await page.waitForTimeout(500);tops.add((await page.locator('#chatToolsPanel').boundingBox()).y);await context.close();}
  assert.equal(tops.size,1,'one opening position: '+[...tops]);}
 {const {page,context,errors}=await open(browser,server.url,{width:390,height:844});await page.click('#chatToolsBtn');await page.waitForTimeout(400);
  assert.equal(await page.locator('#dateCalendarTitle').isVisible(),true,'phones keep their calendar title');assert.equal(await page.locator('#dateYearBtn').isVisible(),false);
  assert.equal(await page.locator('#chatSearchInput').getAttribute('placeholder'),'키워드를 입력하세요');assert.deepEqual(errors,[]);await context.close();}
 console.log('PASS PC search panel and calendar');
}finally{await browser.close();await server.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
