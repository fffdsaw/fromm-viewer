'use strict';
// Synthetic channels and replays only. PC: LIVE without a broadcast offers the newest replays.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const {serve,open}=require('./helpers/phase3-fixture.cjs');
const out=process.env.PC_SCREENS_DIR;if(out)fs.mkdirSync(out,{recursive:true});
const names=['하루','이든','라온','서아','별하','도담'],day=86400000,newest=Date.UTC(2026,11,27,12);
(async()=>{const server=await serve(),browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{})});
async function visit(viewport={width:1440,height:900}){
 const view=await open(browser,server.url,viewport),{page}=view,asked=[],api={rooms:[],fail:new Set(),hold:null,extra:0};
 await page.route(/frommyarti\.com|__fromm_proxy/,async route=>{
  let url=new URL(route.request().url());if(url.pathname==='/__fromm_proxy')url=new URL(url.searchParams.get('url'));
  if(!url.hostname.endsWith('frommyarti.com'))return route.fallback();
  const reply=data=>route.fulfill({contentType:'application/json',body:JSON.stringify({success:true,data})});
  if(url.pathname==='/channels')return reply({channels:names.map((channelName,i)=>({id:'c'+i,channelName,isSubscribed:true,profileUrl:'https://fixture.test/face.svg'}))});
  if(url.pathname==='/live/entrances')return reply({liveRooms:api.rooms});
  if(url.pathname==='/media/posts'){
   const id=url.searchParams.get('channelId');asked.push(id);if(api.hold)await api.hold;
   if(api.fail.has(id))return route.fulfill({status:500,contentType:'application/json',body:'{"success":false}'});
   const n=Number(id.slice(1));
   return reply({isLast:true,posts:[...(api.extra&&n===3?[{id:'new',num:9,type:'live_record',title:'방금 올라온 합성 다시보기',displayStartAt:newest+day,thumbnailUrl:'https://fixture.test/t.svg'}]:[]),
    ...Array.from({length:3},(_,i)=>({id:`${id}-p${i}`,num:i+1,type:'live_record',title:`합성 다시보기 ${names[n]} ${i+1}`,displayStartAt:newest-(n+i*names.length)*day,thumbnailUrl:'https://fixture.test/t.svg'})),
    {id:id+'-photo',num:8,type:'image',title:'사진 글',displayStartAt:newest+day*3}]});
  }
  return route.fallback();
 });
 await page.evaluate(()=>{state.live.channelsLoaded=false;state.live.channels=[];state.live.replayPosts=[];state.live.replayPaging.clear();});
 const enter=()=>page.evaluate(()=>{state.live.centerMode='live';return setFilter('live');});
 const cards=page.locator('button.live-empty-card'),settled=()=>page.waitForFunction(()=>document.querySelectorAll('button.live-empty-card').length===6);
 return {...view,api,asked,enter,cards,settled};
}
const cases={
 async 'recent replays'(){
  const {page,context,errors,asked,enter,cards,settled,api}=await visit();let release;api.hold=new Promise(r=>release=r);
  await enter();await page.waitForFunction(()=>document.querySelector('.live-empty h1')?.textContent==='지금은 방송이 없어요');
  assert.equal(await page.locator('.live-empty-wait').count(),6,'places are held while they load');const held=await page.locator('.live-empty-grid').boundingBox();
  release();await settled();const filled=await page.locator('.live-empty-grid').boundingBox();assert.deepEqual([held.y,held.height],[filled.y,filled.height],'nothing moves when they arrive');
  assert.equal(await page.locator('.live-stage').count(),0,'no black player');
  assert.deepEqual([...asked].sort(),['c0','c1','c2','c3','c4','c5'],'each artist is asked once');
  assert.deepEqual(await cards.evaluateAll(list=>list.map(c=>c.querySelector('b').textContent+'|'+c.querySelector('.live-empty-words span').textContent)),names.map((name,i)=>`합성 다시보기 ${name} 1|${name} · 2026-12-${27-i}`),'newest first, over all artists, replays only');
  if(out)await page.screenshot({path:out+'/live-empty.png'});
  // The 15 second look for broadcasts leaves the cards alone.
  await page.evaluate(()=>{window.__card=document.querySelector('button.live-empty-card');return refreshLiveStatus({silent:true});});
  assert.equal(await page.evaluate(()=>window.__card===document.querySelector('button.live-empty-card')),true);assert.equal(asked.length,6);
  // A card opens that replay; Back returns here.
  await cards.nth(2).click();await page.waitForFunction(()=>state.live.centerMode==='replay'&&state.live.replaySelected?.id==='c2-p0');
  assert.equal(await page.locator('.replay-player-page').count(),1);assert.equal(await page.evaluate(()=>state.live.replayFilter),'c2');
  await page.goBack();await settled();assert.equal(await page.evaluate(()=>state.live.centerMode),'live');assert.equal(asked.length,6,'no second request');
  // The player's own list button shows that artist's replays.
  await cards.nth(1).click();await page.waitForFunction(()=>state.live.replaySelected?.id==='c1-p0');await page.evaluate(()=>document.querySelector('#replayBackToList').click());
  await page.waitForFunction(()=>!state.live.replaySelected&&document.querySelectorAll('[data-replay-post]').length===3);assert.equal(await page.evaluate(()=>state.live.centerMode),'replay');
  await page.evaluate(()=>setLiveCenterMode('live'));await settled();
  await page.click('.live-empty-all');await page.waitForFunction(()=>state.live.centerMode==='replay'&&document.querySelectorAll('[data-replay-post]').length===3);assert.equal(asked.length,6,'the Replay screen uses the same pages');
  assert.deepEqual(errors,[]);await context.close();
 },
 async 'refresh and leaving while loading'(){
  const {page,context,errors,asked,enter,cards,settled,api}=await visit();await enter();await settled();
  api.extra=1;await page.click('#scanBtn');await page.waitForFunction(()=>document.querySelector('button.live-empty-card b')?.textContent==='방금 올라온 합성 다시보기');assert.equal(asked.length,12);
  // Leave for the Replay screen while the pages are on their way: it loads its own page without an error.
  let release;api.hold=new Promise(r=>release=r);await page.click('#scanBtn');await page.waitForFunction(()=>document.querySelector('.live-empty-wait'));
  const moved=page.evaluate(()=>setLiveCenterMode('replay'));await page.waitForTimeout(100);release();await moved;
  await page.waitForFunction(()=>document.querySelectorAll('[data-replay-post]').length>=3);assert.equal(await page.locator('.replay-error').count(),0);assert.equal(await cards.count(),0);
  assert.deepEqual(errors,[]);await context.close();
 },
 async 'one artist fails, then all'(){
  const {page,context,errors,enter,cards,api}=await visit();api.fail.add('c0');await enter();
  await page.waitForFunction(()=>document.querySelectorAll('button.live-empty-card').length===6,null,{timeout:15000});assert.doesNotMatch((await cards.locator('b').allTextContents()).join(),/하루/,'the others are shown');
  for(const id of ['c1','c2','c3','c4','c5'])api.fail.add(id);await page.click('#scanBtn');
  await page.getByText('다시보기를 불러오지 못했어요.').waitFor({timeout:15000});api.fail.clear();await page.click('text=다시 시도');
  await page.waitForFunction(()=>document.querySelectorAll('button.live-empty-card').length===6);
  assert.deepEqual(errors,[]);await context.close();
 },
 async 'a broadcast takes the screen'(){
  const {page,context,errors,enter,settled,api}=await visit();await enter();await settled();
  api.rooms=[{channelId:'c0',liveRoomId:'live-a',artiName:'하루'},{channelId:'c1',liveRoomId:'live-b',artiName:'이든'}];
  await page.evaluate(()=>refreshLiveStatus({silent:true,autoplay:false}));assert.equal(await page.locator('.live-empty').count(),0);assert.equal(await page.locator('.live-stage').count(),1);
  api.rooms=[];await page.evaluate(()=>{state.live.entry={};return refreshLiveStatus({force:true,autoplay:false});});await settled();
  // Not being able to ask is not the same as no broadcast.
  await page.evaluate(()=>{state.live.discoveryError='합성 오류';renderLiveView();});assert.equal(await page.locator('.live-empty').count(),0);
  assert.deepEqual(errors,[]);await context.close();
 },
 async 'themes'(){
  const {page,context,errors,enter,settled}=await visit({width:1100,height:800});await enter();await settled();await page.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
  for(const theme of ['glow','sky','classic']){await page.evaluate(theme=>FrommThemes.set(theme),theme);await page.waitForTimeout(250);assert.deepEqual(await page.evaluate(async()=>(await axe.run('.live-empty',{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}})).violations.map(v=>v.id+' '+v.nodes.map(n=>n.target).join())),[],theme);
   if(out)await page.screenshot({path:`${out}/live-empty-${theme}.png`});}
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert.deepEqual(errors,[]);await context.close();
 },
 async 'phones keep their screen'(){
  const {page,context,errors,asked,enter}=await visit({width:390,height:844});await enter();await page.waitForTimeout(300);
  assert.equal(await page.locator('.live-empty').count(),0);assert.equal(await page.locator('.live-stage-empty').count(),1);assert.deepEqual(asked,[]);assert.deepEqual(errors,[]);await context.close();
 },
};
try{await Promise.all(Object.entries(cases).map(async([name,run])=>{try{await run();console.log('ok '+name);}catch(error){error.message=name+': '+error.message;throw error;}}));console.log('PASS LIVE without a broadcast');}
finally{await browser.close();await server.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
