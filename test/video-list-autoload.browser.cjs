'use strict';
// Real UI/observers and mocked API pages. No Fromm account or media originals.
const {chromium}=require('playwright');
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
// Posts in a page: the next one is asked for 4000px before the list's end (2026-12-30), so a page reaches far below that.
const N=120,ALL=2*N-1;
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  for(const width of [1440,390]) for(const kind of ['replay','channel']){
   const context=await browser.newContext({viewport:{width,height:900},isMobile:width===390,hasTouch:width===390});
   const page=await context.newPage();
   const errors=[],requests=[];let active=0,maxActive=0,mode='normal',release,revision=0;
   const type=kind==='replay'?'live_record':'video';
   const post=(channel,i)=>({id:`${channel}-${i}`,num:1000-i,type,title:`${kind} ${channel} ${i} v${revision}`,isVisible:true,displayStartAt:1791534600000-i*1000,thumbnail:{url:`https://thumbnail.test/${channel}-${i}.png`}});
   page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',async route=>{
    const u=new URL(route.request().url());
    if(u.hostname==='thumbnail.test')return route.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64')}).catch(()=>{});
    if(u.hostname==='viewer.test')return route.fulfill({contentType:u.pathname.endsWith('.js')?'text/javascript':'text/html',body:fs.readFileSync(path.join(root,u.pathname.endsWith('.js')?require('./helpers/asset-path.cjs')(u.pathname):'index.html'))});
    if(!u.hostname.endsWith('frommyarti.com'))return route.abort();
    const json=data=>route.fulfill({contentType:'application/json',body:JSON.stringify({success:true,data})}).catch(()=>{});
    if(u.pathname!=='/media/posts')return json({liveRooms:[],channels:[]});
    const channel=u.searchParams.get('channelId'),cursor=u.searchParams.get('postId');
    requests.push({channel,cursor,mode});active++;maxActive=Math.max(maxActive,active);
    try{
     if(cursor&&mode==='hold'&&channel==='a')await new Promise(r=>{release=r;});
     else await wait(80);
     if(cursor&&mode==='empty')return await json({posts:[],isLast:false});
     if(cursor&&mode==='stuck')return await json({posts:Array.from({length:N},(_,i)=>post(channel,i)),isLast:false});
     if(mode==='many')return await json({posts:Array.from({length:24},(_,i)=>post(channel,i+(cursor?+cursor.split('-')[1]+1:0))),isLast:false});
     // Next page repeats its boundary item; deduplication must preserve order.
     return await json({posts:Array.from({length:N},(_,i)=>post(channel,i+(cursor?N-1:0))),isLast:!!cursor});
    }finally{active--;}
   });
   await require('./helpers/shell-assets.cjs')(page); await page.goto('https://viewer.test/index.html');
   await page.evaluate(({kind})=>{
    setActiveAuth('fixture','fixture','fixture');hideLoginGate();state.filter='live';
    state.live.channelsLoaded=true;state.live.channels=[{id:'a',channelName:'A'},{id:'b',channelName:'B'}];
    state.live.replayFilter='a';state.live.centerMode=kind;renderLiveView();
    if(kind==='replay')void loadReplayCenter();else void loadChannelVideos();
   },{kind});
   const cards=kind==='replay'?'[data-replay-post]':'[data-channel-video-card]';
   const more=kind==='replay'?'#replayLoadMore':'#channelLoadMore';
   const loaded=()=>page.waitForFunction(({kind,n})=>(kind==='replay'?visibleReplayPosts().length:channelVideoPage()?.posts.length)===n&&!(kind==='replay'?state.live.replayLoading:channelVideoState.loading),{kind,n:N});
   await loaded();
   await page.waitForFunction(()=>{const img=document.querySelector('.replay-thumb img');return img?.complete&&img.naturalWidth>0;});
   assert.equal(await page.locator(cards).first().locator('img').getAttribute('fetchpriority'),'high','visible thumbnail takes priority');
   assert.equal(await page.locator(cards).last().locator('img').getAttribute('src'),null,'far thumbnail is not requested on entry');
   assert.equal(await page.locator(more).isVisible(),false,'normal pagination has no visible button');
   assert.equal(await page.locator('.video-list-sentinel').count(),1,'one separate intersection target');
   // Plenty of rows: no eager DOM page commit before scrolling.
   await page.waitForTimeout(450);assert.equal(await page.locator(cards).count(),N);
   // The page is asked for well before the list's end comes into view, and only added below: the list, its cards and the
   // rows above stay the same elements, a few cards at a time (user report 2026-12-30: scrolling stops at each new page).
   await page.evaluate(()=>{const grid=document.querySelector('.replay-grid');window.pagingGrid=grid;window.pagingSteps=[];
    new MutationObserver(list=>window.pagingSteps.push({added:list.reduce((n,m)=>n+m.addedNodes.length,0),removed:list.reduce((n,m)=>n+m.removedNodes.length,0)})).observe(grid,{childList:true});
    const end=document.querySelector('.video-list-sentinel').getBoundingClientRect().top;scrollBy(0,end-innerHeight-4300);});
   await wait(400);const before=requests.length;
   assert.ok(requests.filter(r=>r.cursor).length<=(kind==='replay'?1:0),'no next page further away than that');
   await page.evaluate(()=>scrollBy(0,900));
   await page.waitForFunction(kind=>(kind==='replay'?visibleReplayPosts().length:channelVideoPage()?.posts.length)>120,kind);
   assert.ok(await page.evaluate(()=>document.querySelector('.replay-grid').children[119].getBoundingClientRect().top>innerHeight+2000),'the next page is there before its place comes into view');
   assert.ok(requests.length-before<=1);
   await page.locator(cards).nth(N-1).scrollIntoViewIfNeeded();
   const anchor=await page.locator(cards).nth(N-1).evaluate(el=>{window.pagingAnchor=el;return el.getBoundingClientRect().top;});
   await page.waitForFunction(()=>{const img=window.pagingAnchor.querySelector('img');return img.complete&&img.naturalWidth>0;});
   await page.locator(cards).first().evaluate(el=>{window.firstCard=el;el.dataset.preserved='yes';setDownloadButtonFeedback(el.querySelector('.replay-download'),'active',.37);});
   await page.waitForFunction(([cards,ALL])=>document.querySelectorAll(cards).length===ALL,[cards,ALL]);
   const steps=await page.evaluate(()=>({same:window.pagingGrid===document.querySelector('.replay-grid'),steps:window.pagingSteps}));
   assert.ok(steps.same&&steps.steps.length>=10&&steps.steps.every(s=>s.removed===0&&s.added<=20),'cards added below, a few at a time: '+JSON.stringify(steps));
   assert.equal(await page.evaluate(()=>window.firstCard.isConnected&&window.firstCard.dataset.preserved==='yes'),true,'existing card DOM retained');
   const delta=await page.evaluate(top=>window.pagingAnchor.getBoundingClientRect().top-top,anchor);
   assert.ok(Math.abs(delta)<2,`append retains reading position: ${delta}`);
   const ids=await page.locator(cards).evaluateAll(els=>els.map(e=>e.dataset.replayPost||e.dataset.channelVideoCard));
   assert.equal(await page.evaluate(()=>{
     const button=window.firstCard.querySelector('.replay-download');
     return button.dataset.downloadPhase==='active'&&button.style.getPropertyValue('--download-remaining')==='63';
    }),true,'download ring progress survives page append');
   assert.equal(new Set(ids).size,ALL);assert.deepEqual(ids,Array.from({length:ALL},(_,i)=>`a-${i}`));
   assert.equal(await page.locator(more).count(),0,'end-of-list removes retry button');
   assert.equal(await page.locator('.video-list-sentinel').count(),0,'end-of-list removes observer target');
   const total=requests.length;await page.waitForTimeout(650);assert.equal(requests.length,total,'terminal page stops requests');
   assert.equal(requests.length,2,'initial and next page requested once, including Replay prefetch');
   assert.equal(maxActive,1,'one page per selected channel in flight, including prefetch reuse');
   // A terminal page also rebinds pagination in finally. Its distant thumbnails
   // must remain observed after that cleanup, even though no Load More target exists.
   await page.locator(cards).last().scrollIntoViewIfNeeded();
   await page.waitForFunction(()=>{const img=document.querySelector('.replay-grid > :last-child img');return img?.complete&&img.naturalWidth>0;},null,{timeout:4000});
   assert.equal(await page.locator(cards).last().locator('img').getAttribute('data-video-thumb'),null,'new distant thumbnail loads after terminal-page cleanup');
   for(const index of [N+4,0,ALL-1]){
    await page.locator(cards).nth(index).scrollIntoViewIfNeeded();
    await page.waitForFunction(()=>{
     const visible=[...document.querySelectorAll('.replay-thumb img')].filter(img=>{const box=img.getBoundingClientRect();return box.bottom>0&&box.top<innerHeight;});
     return visible.length>0&&visible.every(img=>img.complete&&img.naturalWidth>0);
    },null,{timeout:4000});
   }
   // Preserved cards must not accumulate selection listeners on every render.
   await page.locator(cards).first().click();
   await page.waitForTimeout(350);
   assert.equal(await page.evaluate(kind=>downloadSelectionSet(kind).size,kind),1);
   // Same artist refresh, with a repeating cursor: stop automatically, allow manual retry.
   mode='stuck';revision++;
   await page.evaluate(kind=>{scrollTo(0,0);if(kind==='replay')void loadReplayCenter({refresh:true});else void loadChannelVideos({refresh:true});},kind);
   await loaded();
   assert.ok((await page.locator('.replay-title').first().textContent()).endsWith('v1'),'explicit refresh replaces stale metadata');
   await page.locator(cards).last().scrollIntoViewIfNeeded();
   await page.waitForFunction(kind=>videoListError(kind),kind);
   assert.equal(await page.locator(more).isVisible(),true,'failure exposes retry');
   assert.equal(await page.locator(more).textContent(),'다시 시도');
   const failed=requests.length;await page.waitForTimeout(850);assert.equal(requests.length,failed,'non-progress response cannot loop');
   mode='empty';await page.locator(more).click();
   await page.waitForFunction(kind=>videoListError(kind)&&!(kind==='replay'?state.live.replayLoading:channelVideoState.loading),kind);
   const empty=requests.length;await page.waitForTimeout(850);assert.equal(requests.length,empty,'empty nonterminal response cannot loop');
   mode='normal';await page.locator(more).click();
   assert.equal(await page.locator(more).isVisible(),false,'retry hides again when automatic loading resumes');
   await page.waitForFunction(([cards,ALL])=>document.querySelectorAll(cards).length===ALL,[cards,ALL]);
   // Opening the player while the next page is pending must keep that player mounted.
   // The detail fixture deliberately has no stream; real decode is covered by replay/channel-player tests.
   mode='hold';
   await page.evaluate(kind=>{scrollTo(0,0);if(kind==='replay')void loadReplayCenter({refresh:true});else void loadChannelVideos({refresh:true});},kind);
   await loaded();await page.locator(cards).last().scrollIntoViewIfNeeded();
   for(let attempt=0;!release&&attempt<400;attempt++)await wait(20);
   assert.ok(release,'pending page before opening player');
   await page.locator(kind==='replay'?'.replay-play':'.channel-video-play').last().click();
   const player=kind==='replay'?'.replay-player-page':'.channel-player';
   await page.locator(player+' .replay-error').waitFor();
   await page.locator(player).evaluate(el=>{window.pendingPagePlayer=el;});
   mode='normal';release();release=null;
   await page.waitForTimeout(350);
   assert.equal(await page.evaluate(()=>window.pendingPagePlayer.isConnected),true,'list response cannot recreate an opened player');
   if(width>700){
    assert.equal(await page.locator('.batch-selection-tools').isVisible(),false,'retained list selection never covers player navigation');
    assert.equal(await page.locator('.batch-selection-tools').evaluate(e=>e.inert),true,'player cannot focus retained list controls');
    assert.equal(await page.evaluate(()=>FrommGlowME.capsule.live),0,'player releases list optics');
   }
   await page.locator(kind==='replay'?'#replayBackToList':'#channelBackToList').click();
   // A pending page from A must not overwrite B or clear B's loading state.
   mode='hold';
   await page.evaluate(kind=>{scrollTo(0,0);if(kind==='replay')void loadReplayCenter({refresh:true});else void loadChannelVideos({refresh:true});},kind);
   await loaded();
   await page.locator(cards).last().scrollIntoViewIfNeeded();
   for(let attempt=0;!release&&attempt<400;attempt++)await wait(20);
   assert.ok(release,"pending next-page request started");
   const filter=kind==='replay'?'[data-replay-filter="b"]':'[data-channel-video-filter="b"]';
   await page.locator(filter).click();
   await page.waitForFunction(({kind,N})=>kind==='replay'?state.live.replayFilter==='b'&&visibleReplayPosts().length===N&&!state.live.replayLoading:channelVideoState.channelId==='b'&&channelVideoPage()?.posts.length===N&&!channelVideoState.loading,{kind,N});
   mode='normal';release();release=null;
   await page.waitForTimeout(350);
   assert.ok((await page.locator(cards).evaluateAll(els=>els.map(e=>e.dataset.replayPost||e.dataset.channelVideoCard))).every(id=>id.startsWith('b-')),'stale artist response discarded');
   // A short first page: as many pages as the way ahead needs and not one more. (The end is looked for once all cards of a
   // page are in their place: looked for while they were still being added, it asked for a page too many each time.)
   mode='many';await page.evaluate(kind=>{scrollTo(0,0);if(kind==='replay')void loadReplayCenter({refresh:true});else void loadChannelVideos({refresh:true});},kind);
   await page.waitForFunction(kind=>!(kind==='replay'?state.live.replayLoading:channelVideoState.loading)&&!videoListGrowth.rest.length&&!videoListAuto.running&&videoListAuto.observer,kind);await page.waitForTimeout(700);
   const reach=await page.evaluate(()=>{const cards=[...document.querySelectorAll('.replay-card')],end=i=>cards[i].getBoundingClientRect().bottom;return {cards:cards.length,before:cards.length>24?end(cards.length-25):0,end:end(cards.length-1),far:innerHeight+4000};});
   assert.ok(reach.cards%24===0&&reach.end>reach.far-200&&reach.before<reach.far,'pages asked for without scrolling: '+JSON.stringify(reach));
   mode='normal';
   // Logout while observed: scrolling may not send another request.
   await page.evaluate(()=>{setActiveAuth();state.filter='all';document.querySelector('#timeline').replaceChildren();});
   const loggedOut=requests.length;await page.mouse.wheel(0,2000);await page.waitForTimeout(450);assert.equal(requests.length,loggedOut);
   assert.deepEqual(errors,[]);
   console.log(`${width} ${kind}: automatic append, dedup/order, DOM/scroll/selection, terminal/stuck cursor, manual retry, artist race and logout PASS`);
   await context.close();
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
