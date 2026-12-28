'use strict';
// Synthetic media only. PC, 미디어 · 사진 · 영상 · 음성: month headings, and the button that goes to a month or a day of what is loaded so far.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const {serve,open}=require('./helpers/phase3-fixture.cjs');
const out=process.env.PC_SCREENS_DIR;if(out)fs.mkdirSync(out,{recursive:true});
(async()=>{const server=await serve(),browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{})});
// Two photos a day on every other day back from 27 December 2026, and none in October.
// kinds: each day's two items take turns between them.
async function visit({viewport={width:1440,height:900},days=59,filter='image',kinds=['image'],calm=false}={}){
 const view=await open(browser,server.url,viewport),{page}=view;if(calm)await page.emulateMedia({reducedMotion:'reduce'});
 await page.evaluate(({days,filter,kinds})=>{
  window.photo=(day,n)=>({messageId:`p${day}-${n}`,type:kinds[(day+n)%kinds.length],userType:'star',content:`https://fixture.test/p${day}-${n}.svg`,createdAt:new Date(2026,11,27-day*2,15-n).getTime()});
  window.fill=(from,to)=>Array.from({length:to-from},(_,i)=>i+from).flatMap(day=>[photo(day,0),photo(day,1)]).filter(m=>new Date(m.createdAt).getMonth()!==9);
  state.messages=[...fill(0,days),{messageId:'words',type:'text',userType:'star',content:'합성 글',createdAt:Date.now()}];state.chatMessages=state.messages;state.chatHistoryComplete=true;state.hasMoreMessages=false;return setFilter(filter);
 },{days,filter,kinds});
 const button=page.locator('#photoDateBtn'),pop=page.locator('#photoDatePop'),label=()=>button.locator('span').textContent();
 // What lies right under the header.
 const top=()=>page.evaluate(()=>{const line=chatHeaderInset(),el=[...document.querySelectorAll('#timeline>*')].find(e=>e.getBoundingClientRect().top>=line);return [el.dataset.month||el.dataset.messageId,Math.round(el.getBoundingClientRect().top-line)];});
 const ready=()=>page.waitForFunction(()=>!document.querySelector('#photoDateBtn').hasAttribute('aria-busy'));
 // Closed for the page at once; it is gone when it is back in the button.
 const closed=async()=>{assert.equal(await button.getAttribute('aria-expanded'),'false');await pop.waitFor({state:'hidden',timeout:3000});};
 return {...view,button,pop,label,top,ready,closed,pick:async go=>{await pop.locator(`[data-go="${go}"]`).click();await ready();},done:async()=>{assert.deepEqual(view.errors,[]);await view.context.close();}};
}
const cases={
 async 'headings, month and day'(){
  const {page,button,pop,label,top,pick,closed,done}=await visit();
  await page.waitForFunction(()=>document.querySelectorAll('#timeline>.media-card').length===state.infiniteList.length);
  // A heading for each month, before its first photo, with the number of its photos.
  assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('.photo-month')].map(h=>[h.innerText.replace(/\s+/g,' ').trim(),h.nextElementSibling.dataset.messageId])),[['2026년 12월 사진 28장','p0-0'],['2026년 11월 사진 30장','p14-0'],['2026년 9월 사진 30장','p44-0']]);
  const [info,box,sort]=await Promise.all(['.pc-list-info','#photoDateBtn','#sortBtn'].map(s=>page.locator(s).boundingBox()));assert.ok(box.x>=info.x+info.width+8&&box.x+box.width<sort.x-300,'beside the number of photos, far from the save tools');
  assert.equal(await label(),'2026년 12월');
  // Opens on the months of this year, each with its number.
  await button.click();const place=await pop.boundingBox();assert.deepEqual([place.width,place.height],[372,330]);assert.ok(place.y>=box.y+box.height);
  const cells=()=>pop.locator('.photo-date-cells button').evaluateAll(list=>list.map(b=>[b.innerText.replace(/\s+/g,' '),b.disabled]));
  assert.deepEqual((await cells()).slice(8),[['9월 30장',false],['10월 0장',true],['11월 30장',false],['12월 28장',false]]);
  assert.deepEqual(await pop.locator('.photo-date-head button').evaluateAll(l=>l.map(b=>[b.innerText.trim(),b.disabled,b.getAttribute('aria-expanded')])),[['',true,null],['2026년',false,'false'],['12월',false,'true'],['',true,null]]);
  assert.equal(await pop.locator('[aria-current]').innerText().then(t=>t.split('\n')[0]),'12월');
  if(out)await page.screenshot({path:out+'/photo-months.png'});
  // A month: the photos behind go there at once, the window shows its days and stays as large.
  await pick('2026-11');assert.deepEqual(await top(),['2026-11',12]);assert.equal(await label(),'2026년 11월');assert.deepEqual(await pop.boundingBox(),place);
  assert.equal(await pop.locator('.photo-date-days button').count(),30);assert.equal(await pop.locator('.photo-date-days button:disabled').count(),15);
  assert.equal(await pop.locator('[data-go="2026-11-19"]').getAttribute('aria-label'),'11월 19일 사진 2장');assert.equal(await pop.locator('[data-go="2026-11-20"]').isDisabled(),true);
  // 1 November 2026 is a Sunday.
  const first=await pop.locator('[data-go="2026-11-01"]').boundingBox();assert.ok(first.x<place.x+30);
  if(out)await page.screenshot({path:out+'/photo-days.png'});
  // The arrows go over a month without photos; nothing before the first one.
  await page.getByRole('button',{name:'이전 달'}).click();assert.equal(await pop.locator('.photo-date-head').innerText().then(t=>t.replace(/\s+/g,' ').trim()),'2026년 9월');assert.equal(await page.getByRole('button',{name:'이전 달'}).isDisabled(),true);assert.equal(await label(),'2026년 11월','only the window moves');
  await page.getByRole('button',{name:'다음 달'}).click();
  // A day: its first photo, marked for a moment, and the window closes.
  await pick('2026-11-19');await closed();assert.equal(await page.evaluate(()=>Math.round(document.querySelector('[data-message-id="p19-0"]').getBoundingClientRect().top-chatHeaderInset())),12);
  assert.deepEqual(await page.locator('.photo-found').evaluateAll(l=>l.map(e=>[e.dataset.messageId,getComputedStyle(e).outlineStyle])),[['p19-0','solid']]);
  if(out)await page.screenshot({path:out+'/photo-found.png'});
  await page.waitForFunction(()=>!document.querySelector('.photo-found'));
  // The button follows the scroll, and a click outside or Esc closes.
  await page.evaluate(()=>scrollTo(0,0));await page.waitForFunction(()=>document.querySelector('#photoDateBtn span').textContent==='2026년 12월');
  await button.click();await page.mouse.click(1000,600);await closed();await page.waitForTimeout(400);assert.equal(await page.locator('.media-card.selected').count(),1,'the click itself still counts');
  await button.click();await page.keyboard.press('Escape');await closed();assert.equal(await page.evaluate(()=>document.activeElement.id),'photoDateBtn');
  // The conversation and the votes have none.
  for(const other of ['all','vote']){await page.evaluate(other=>setFilter(other),other);assert.equal(await button.isVisible(),false,other);assert.equal(await page.locator('.photo-month').count(),0,other);}
  await done();
 },
 // User request 2026-12-28: the other tabs have it too, each with its own words and its own numbers.
 async 'the other tabs'(){
  const {page,button,pop,label,top,pick,closed,done}=await visit({filter:'media',kinds:['image','video','sound']});
  const all=await page.evaluate(()=>state.messages.filter(m=>m.type!=='text').map(m=>{const d=new Date(m.createdAt);return [m.type,`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`,d.getDate(),m.messageId];}));
  for(const [tab,name,unit] of [['media','미디어','개'],['video','영상','개'],['sound','음성','개'],['image','사진','장']]){
   await page.evaluate(tab=>setFilter(tab),tab);
   const mine=all.filter(([type])=>tab==='media'||type===tab),months=[...new Set(mine.map(([,month])=>month))],number=month=>mine.filter(m=>m[1]===month).length;
   await page.waitForFunction(()=>state.infiniteList.length&&state.infiniteRendered===state.infiniteList.length);
   assert.deepEqual(await page.locator('.photo-month').evaluateAll(l=>l.map(h=>[h.dataset.month,h.lastChild.textContent])),months.map(month=>[month,`${name} ${number(month)}${unit}`]),tab);
   await page.evaluate(()=>scrollTo(0,0));await page.waitForFunction(()=>document.querySelector('#photoDateBtn span').textContent==='2026년 12월');
   assert.equal(await button.getAttribute('aria-label'),`${name} 날짜 고르기, 지금 2026년 12월`);
   await button.click();assert.equal(await pop.getAttribute('aria-label'),`${name} 날짜 고르기`);
   assert.equal(await pop.locator('[data-go="2026-11"] small').textContent(),number('2026-11')+unit);
   if(out)await page.screenshot({path:`${out}/dates-${tab}.png`});
   await pick('2026-11');assert.deepEqual(await top(),['2026-11',12],tab);assert.equal(await label(),'2026년 11월');
   const [,,day,first]=mine.find(([,month])=>month==='2026-11'),key='2026-11-'+String(day).padStart(2,'0'),same=mine.filter(m=>m[1]==='2026-11'&&m[2]===day).length;
   assert.equal(await pop.locator(`[data-go="${key}"]`).getAttribute('aria-label'),`11월 ${day}일 ${name} ${same}${unit}`);
   await pick(key);await closed();assert.deepEqual(await page.locator('.photo-found').evaluateAll(l=>l.map(e=>e.dataset.messageId)),[first],tab);
  }
  // Another tab while it is open: it goes with its tab, and does not stay over the new one.
  await button.click();await page.evaluate(()=>setFilter('video'));assert.equal(await pop.isVisible(),false);assert.equal(await button.getAttribute('aria-expanded'),'false');await done();
 },
 // User request 2026-12-28: it opens as the Channel menu does, out of its button, and goes back into it.
 async 'it grows out of the button'(){
  const {page,button,pop,closed,done}=await visit();
  // The one that moves the window itself, held where it is from its start (a busy computer would miss it).
  await page.evaluate(()=>{const run=Element.prototype.animate;window.hold=true;Element.prototype.animate=function(...how){const a=run.apply(this,how);if(window.hold&&this.id==='photoDatePop')a.pause();return a;};});
  const move=at=>page.evaluate(at=>{const p=document.querySelector('#photoDatePop'),b=document.querySelector('#photoDateBtn').getBoundingClientRect(),box=p.getBoundingClientRect(),a=p.getAnimations()[0];if(!a)return null;a.pause();a.currentTime=at;
   const frames=a.effect.getKeyframes().map(f=>f.clipPath.match(/[\d.]+/g).map(Number)),now=getComputedStyle(p);
   return {time:a.effect.getTiming().duration,radius:frames.map(f=>f[0]),from:Math.abs(box.left+frames[0][1]-b.left-b.width/2)<2&&frames[0][2]===0,size:[box.width,box.height],opacity:Number(now.opacity),reach:Number(now.clipPath.match(/[\d.]+/)[0]),inert:p.inert};},at);
  await button.click();const start=await move(0),half=await move(90);if(out)await page.screenshot({path:out+'/photo-opening.png'});
  assert.equal(start.time,600);assert.equal(start.radius[0],0);assert.ok(start.radius[1]>=Math.hypot(372,330)-300);assert.equal(start.from,true,'out of the middle of the button');
  assert.deepEqual([start.opacity,start.reach],[0,0]);assert.ok(half.opacity>.1&&half.opacity<1&&half.reach>20&&half.reach<half.radius[1],JSON.stringify(half));
  assert.deepEqual([start.size,half.size,half.inert],[[372,330],[372,330],false],'its cells are at their final place from the start');
  await page.evaluate(()=>document.querySelector('#photoDatePop').getAnimations()[0].finish());
  assert.equal(await pop.evaluate(p=>getComputedStyle(p).clipPath),'none','whole, with its shadow');
  // Closing: not to be pressed any more, and smaller.
  await page.keyboard.press('Escape');const back=await move(180);assert.equal(back.time,240);assert.equal(back.radius[1],0);assert.equal(back.inert,true);assert.ok(back.opacity<1&&back.reach<back.radius[0]);
  // Pressed again half-way: it opens and stays.
  await page.evaluate(()=>{window.hold=false;});await button.click();await page.waitForTimeout(700);assert.equal(await pop.isVisible(),true);assert.equal(await pop.evaluate(p=>p.inert),false);assert.equal(await button.getAttribute('aria-expanded'),'true');
  await pop.locator('[data-go="2026-11"]').click();assert.equal(await pop.getAttribute('data-mode'),'day');
  await button.click();await closed();await done();
  // Less motion wanted: there and gone at once.
  const quiet=await visit({calm:true});await quiet.button.click();assert.equal(await quiet.page.evaluate(()=>document.querySelector('#photoDatePop').getAnimations({subtree:true}).length),0);
  await quiet.page.keyboard.press('Escape');assert.equal(await quiet.pop.isVisible(),false);await quiet.done();
 },
 async 'other years, far down, oldest first'(){
  const {page,button,pop,label,top,pick,ready,done}=await visit({days:420});
  const total=await page.evaluate(()=>state.infiniteList.length);assert.ok(await page.evaluate(()=>state.infiniteRendered)<total,'not all of them are on the page yet');
  await button.click();await pop.locator('[data-mode="year"]').click();assert.deepEqual(await pop.locator('.photo-date-cells button').evaluateAll(l=>l.map(b=>b.innerText.split('\n')[0])),['2024년','2025년','2026년']);
  await pop.locator('[data-go="2024"]').click();assert.deepEqual(await pop.locator('.photo-date-cells button:enabled').evaluateAll(l=>l.map(b=>b.innerText.split('\n')[0])),['9월','11월','12월']);
  await pick('2024-11');assert.deepEqual(await top(),['2024-11',12]);assert.equal(await label(),'2024년 11월');
  // Near the end the page cannot scroll far enough: the button still says the month that was chosen.
  await pop.locator('[data-mode="month"]').click();await pick('2024-09');assert.equal(await label(),'2024년 9월');
  assert.equal(await page.evaluate(()=>new Set([...document.querySelectorAll('.photo-month')].map(h=>h.dataset.month)).size===document.querySelectorAll('.photo-month').length),true,'one heading a month');
  await page.keyboard.press('Escape');await page.evaluate(()=>{state.sortDirection='asc';render();});await page.waitForFunction(()=>document.querySelector('.photo-month')?.dataset.month==='2024-09');
  await page.evaluate(()=>scrollTo(0,0));await page.waitForFunction(()=>document.querySelector('#photoDateBtn span').textContent==='2024년 9월');
  await button.click();await pop.locator('[data-mode="year"]').click();await pop.locator('[data-go="2025"]').click();await pick('2025-01');assert.deepEqual(await top(),['2025-01',12]);await ready();await done();
 },
 async 'more photos come'(){
  const {page,button,pop,label,done}=await visit({days:30});
  // Older ones, while the window is open: the numbers follow and the keyboard keeps its place.
  await button.click();await pop.locator('[data-go="2026-11"]').focus();
  await page.evaluate(()=>{state.messages=[...fill(0,59)];state.chatMessages=state.messages;return refreshInfiniteListAfterFetch(state.infiniteVersion);});
  await page.waitForFunction(()=>/30장/.test(document.querySelector('#photoDatePop [data-go="2026-09"]').textContent));assert.equal(await page.evaluate(()=>document.activeElement.dataset.go),'2026-11');
  assert.deepEqual(await page.locator('.photo-month span').allTextContents(),['사진 28장','사진 30장','사진 30장']);await page.keyboard.press('Escape');
  // A new one arrives: it goes under its month's heading, or under a new heading. The card being looked at stays.
  const arrive=at=>page.evaluate(at=>{state.messages=[{...photo(0,0),messageId:'new'+at,createdAt:at},...state.messages];state.chatMessages=state.messages;return refreshInfiniteListAfterFetch(state.infiniteVersion,{live:true});},at);
  const order=()=>page.evaluate(()=>[...document.querySelectorAll('#timeline>*')].slice(0,4).map(e=>e.dataset.month||e.dataset.messageId));
  const later=new Date(2026,11,28,9).getTime(),next=new Date(2027,0,1,9).getTime();
  await arrive(later);assert.deepEqual(await order(),['2026-12','new'+later,'p0-0','p0-1']);assert.equal(await page.locator('.photo-month span').first().textContent(),'사진 29장');
  await arrive(next);assert.deepEqual(await order(),['2027-01','new'+next,'2026-12','new'+later]);assert.equal(await page.locator('.photo-month').count(),4);await page.waitForFunction(()=>document.querySelector('#photoDateBtn span').textContent==='2027년 1월');
  assert.equal(await label(),'2027년 1월');await done();
 },
 async 'keyboard, accessibility and narrow windows'(){
  const {page,button,pop,done}=await visit({viewport:{width:760,height:700}});await page.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
  const box=await button.boundingBox();assert.deepEqual([box.width,box.height],[36,36],'only the picture');assert.equal(await button.getAttribute('aria-label'),'사진 날짜 고르기, 지금 2026년 12월');
  await page.evaluate(()=>document.querySelector('#timeline .media-card').click());await page.waitForFunction(()=>state.selected.size===1);await page.waitForTimeout(700);
  const boxes=await page.evaluate(()=>['#photoDateBtn','#mediaActionDock .batch-selection-tools','#sortBtn'].map(s=>{const r=document.querySelector(s).getBoundingClientRect();return [r.left,r.right];}));
  assert.ok(boxes[0][1]<=boxes[1][0]&&boxes[1][1]<=boxes[2][0]+1,'the save tools do not cover it: '+JSON.stringify(boxes));
  if(out)await page.screenshot({path:out+'/photo-narrow.png'});
  await button.focus();await page.keyboard.press('Enter');assert.equal(await page.evaluate(()=>document.activeElement.dataset.go),'2026-12');
  // The colors are measured on the open window, not on one that is still coming up.
  await page.waitForFunction(()=>!document.querySelector('#photoDatePop').getAnimations({subtree:true}).length);
  for(const theme of ['glow','classic'])for(const mode of ['month','day','year']){
   await page.evaluate(([theme,mode])=>{FrommThemes.set(theme);const now=document.querySelector('#photoDatePop').dataset.mode;if(now!==mode)document.querySelector(mode==='day'?`#photoDatePop [data-mode="${now}"]`:`#photoDatePop [data-mode="${mode}"]`).click();},[theme,mode]);
   assert.equal(await pop.getAttribute('data-mode'),mode);
   assert.deepEqual(await page.evaluate(async()=>(await axe.run('#photoDatePop',{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}})).violations.map(v=>v.id+' '+v.nodes.map(n=>n.target).join())),[],theme+' '+mode);
  }
  await done();
 },
 // User report 2026-12-28: on the dark theme the part of the button under the pointer turned white. Its two lights together,
 // under the pointer; the other themes, and a button on a photo, keep theirs.
 async 'the light under the pointer'(){
  const {page,button,done}=await visit();
  const light=async(theme,target)=>{await page.evaluate(theme=>FrommThemes.set(theme),theme);await target.hover();return target.evaluate(e=>[getComputedStyle(e),getComputedStyle(e,'::before')].map(s=>Number(s.backgroundImage.match(/radial-gradient\(.*?rgba\(255, 255, 255, ([\d.]+)\)/)[1])));};
  const plain=[.26,.22],dark=await light('classic',button);assert.ok(dark[0]>0&&dark[0]+dark[1]<=.17,'a hint of light: '+dark);
  assert.deepEqual(await light('glow',button),plain);assert.deepEqual(await light('classic',page.locator('.card-download').first()),plain);await done();
 },
 async 'the save tools at every width'(){
  const {page,done}=await visit();await page.evaluate(()=>document.querySelector('#timeline .media-card').click());await page.waitForFunction(()=>state.selected.size===1);
  // 미디어 has the longest words.
  for(const tab of ['image','media'])for(const width of [1440,1101,1100,900,781,780,701]){if(await page.evaluate(()=>state.filter)!==tab){await page.evaluate(tab=>setFilter(tab),tab);if(!await page.evaluate(()=>state.selected.size))await page.evaluate(()=>document.querySelector('#timeline .media-card').click());await page.waitForFunction(()=>state.selected.size===1);}
   await page.setViewportSize({width,height:800});await page.waitForTimeout(250);
   const [date,tools,sort]=await page.evaluate(()=>['#photoDateBtn','#mediaActionDock .batch-selection-tools','#sortBtn'].map(s=>{const r=document.querySelector(s).getBoundingClientRect();return [r.left,r.right];}));
   assert.ok(date[1]<=tools[0]&&tools[1]<=sort[0]+1,`${tab} ${width}: ${JSON.stringify([date,tools,sort])}`);}
  await done();
 },
 async phone(){
  const {page,button,done}=await visit({viewport:{width:390,height:844}});assert.equal(await button.isVisible(),false);assert.equal(await page.locator('.photo-month').count(),0);
  for(const tab of ['media','video','sound']){await page.evaluate(tab=>setFilter(tab),tab);assert.equal(await button.isVisible(),false);assert.equal(await page.locator('.photo-month').count(),0);}
  await done();
 }
};
try{
 const results=await Promise.allSettled(Object.values(cases).map(run=>run())),failed=results.flatMap((r,i)=>r.status==='rejected'?[Object.keys(cases)[i]+': '+(r.reason?.stack||r.reason)]:[]);
 if(failed.length)throw new Error(failed.join('\n'));console.log('PASS photo months and days');
}finally{await browser.close();await server.close();}})().catch(e=>{console.error(e.message||e);process.exitCode=1;});
