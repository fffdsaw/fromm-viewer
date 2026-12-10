'use strict';
// PC 크게 보기 미리 받기 (2026-12-10): a mouse resting on a photo (chat or 미디어 card) for a moment starts its
// original, so a double-click afterwards shows it without waiting for the download; the lightbox shares that
// request. A pointer passing over starts nothing, data saver and phone widths start nothing, and the display
// itself (original first, no thumbnail stand-in) is unchanged.
// Entering and moving (2026-12-10, "데이터 많이 써도 상관없어"): the photo in view downloads at high priority with only
// the next one beside it; once it is there, the photos around follow two at a time, nearest first in the direction
// of travel, three each way; card previews wait while the lightbox is open. Synthetic photos only.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {serve,open}=require('./helpers/phase3-fixture.cjs');
const launchChannel=process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{};
const DELAY=1500,PHOTOS=10;
const svg=(w,h,fill)=>`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="${fill}"/></svg>`;

async function setup(browser,url,{width=1440,height=900,delay=DELAY}={}){
 const opened=await open(browser,url,{width,height}),{page}=opened,originals={};
 await page.route('**/*',async route=>{
  let u=new URL(route.request().url());if(u.pathname==='/__fromm_proxy')u=new URL(u.searchParams.get('url'));
  if(u.hostname!=='fixture.test')return route.fallback();
  const m=/^\/(photo|thumb)-(\d)\.svg$/.exec(u.pathname);if(!m)return route.fallback();
  if(m[1]==='thumb')return route.fulfill({contentType:'image/svg+xml',headers:{'access-control-allow-origin':'*'},body:svg(300,200,'#567')});
  originals[m[2]]=(originals[m[2]]||0)+1;
  await new Promise(resolve=>setTimeout(resolve,delay));
  await route.fulfill({contentType:'image/svg+xml',headers:{'access-control-allow-origin':'*','cache-control':'max-age=3600'},body:svg(900,1600,'#8a6')}).catch(()=>{});
 });
 await page.evaluate(PHOTOS=>{
  const t=Date.parse('2026-10-09T08:30:00+09:00');
  state.messages=[...Array(PHOTOS).keys()].map(i=>({messageId:'p'+i,type:'image',userType:'star',content:`https://fixture.test/photo-${i}.svg`,thumbnail:`https://fixture.test/thumb-${i}.svg`,createdAt:t+i*60000}));
  state.chatMessages=state.messages;state.filter='all';render();scrollTo(0,0);
 },PHOTOS);
 await page.waitForFunction(()=>[...document.querySelectorAll('#timeline .media-wrap img')].slice(0,3).every(img=>img.complete&&img.naturalWidth>0));
 return {...opened,originals};
}
const chatPhoto=(page,i)=>page.locator(`#timeline [data-message-id="p${i}"] .media-wrap img`);
// Milliseconds from the double-click until the original is on screen.
async function openTimed(page,photo){
 await photo.scrollIntoViewIfNeeded();const box=await photo.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
 await page.mouse.move(x,y);
 const start=Date.now();await page.mouse.dblclick(x,y);
 await page.waitForFunction(()=>{const i=document.querySelector('#lightboxImage');return document.querySelector('#imageLightbox.open')&&i.complete&&i.naturalWidth>0&&!i.hidden;},null,{timeout:10000});
 return Date.now()-start;
}
async function close(page){await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('#imageLightbox.open'));}
async function rest(page,photo,ms){await photo.scrollIntoViewIfNeeded();await photo.hover();await page.waitForTimeout(ms);}
async function away(page){await page.mouse.move(2,450);}

(async()=>{const server=await serve(),browser=await chromium.launch({headless:true,...launchChannel});try{
 {
  const {page,context,errors,originals}=await setup(browser,server.url);
  assert.deepEqual(originals,{},'rendering fetches no originals');

  // Passing over a photo starts nothing.
  const passing=chatPhoto(page,3);await passing.scrollIntoViewIfNeeded();const pb=await passing.boundingBox();
  await page.mouse.move(pb.x+pb.width/2,pb.y+pb.height/2);await page.mouse.move(2,450);
  await page.waitForTimeout(400);assert.equal(originals[3],undefined,'a pointer passing over does not start the original');

  // Resting on a photo starts its original; the lightbox then reuses it.
  await rest(page,chatPhoto(page,0),300);
  assert.equal(originals[0],1,'resting on a photo starts its original');
  await away(page);await page.waitForTimeout(DELAY+300);
  const warmed=await openTimed(page,chatPhoto(page,0));
  assert.ok(warmed<DELAY/2,`a prepared photo opens without waiting for the download (${warmed} ms)`);
  assert.equal(originals[0],1,'the lightbox reuses the prepared original');
  assert.equal(await page.locator('#lightboxPlaceholder').isVisible(),false,'the display is still original-only');
  await close(page);

  // Without resting first, the original still loads as before (and the comparison shows the gain). p9 is beyond
  // the photos prepared around p0.
  const cold=await openTimed(page,chatPhoto(page,9));
  assert.ok(cold>=DELAY-100,`an unprepared photo waits for its download (${cold} ms)`);
  await close(page);
  console.log(`lightbox open: prepared ${warmed} ms, unprepared ${cold} ms (original delay ${DELAY} ms)`);

  // A request started by resting is shared when the double-click comes before it finishes.
  await rest(page,chatPhoto(page,5),300);assert.equal(originals[5],1);
  const sharing=await openTimed(page,chatPhoto(page,5));
  assert.equal(originals[5],1,'an in-flight prepared original is shared, not fetched twice');
  assert.ok(sharing<DELAY,`a half-prepared photo opens sooner (${sharing} ms)`);
  await close(page);
  assert.deepEqual(errors,[]);await context.close();
 }
 {
  // 미디어 cards prepare the same way (a fresh page: opening the lightbox above also prepared its neighbours).
  const {page,context,errors,originals}=await setup(browser,server.url);
  await page.evaluate(()=>{setFilter('image');FrommViewState.cancel();scrollTo(0,0);});
  const card=page.locator('.media-card[data-message-id="p1"] .thumb img');await card.waitFor();
  await rest(page,card,300);assert.equal(originals[1],1,'resting on a 미디어 card starts its original');
  await away(page);

  // Data saver starts nothing.
  await page.evaluate(()=>Object.defineProperty(navigator,'connection',{configurable:true,value:{saveData:true,effectiveType:'4g'}}));
  await rest(page,page.locator('.media-card[data-message-id="p3"] .thumb img'),300);
  assert.equal(originals[3],undefined,'data saver does not prepare originals');
  assert.deepEqual(errors,[]);await context.close();
 }
 {
  // Entering and moving: the order and priority of the downloads.
  const STEP=600,{page,context,errors,originals}=await setup(browser,server.url,{delay:STEP});
  const priority={},cdp=await context.newCDPSession(page);await cdp.send('Network.enable');
  cdp.on('Network.requestWillBeSent',event=>{const m=/\/photo-(\d)\.svg/.exec(event.request.url);if(m&&!priority[m[1]])priority[m[1]]=event.request.initialPriority;});
  const asked=()=>Object.keys(originals).sort().join('');
  const photo=chatPhoto(page,2);await photo.scrollIntoViewIfNeeded();await photo.dblclick();
  await page.waitForTimeout(STEP/2);
  assert.equal(asked(),'23','the photo in view starts with only the next one beside it');
  assert.equal(priority[2],'High','the photo in view downloads at high priority');
  await page.waitForFunction(()=>!document.querySelector('#lightboxImage').hidden);await page.waitForTimeout(STEP/3);
  assert.equal(asked(),'1234','then the nearest others (one behind, two ahead), two at a time');
  await page.waitForFunction(()=>FrommLightboxBrowse.debug().prepared===6,null,{timeout:STEP*8});
  assert.equal(asked(),'012345','three ahead and the ones behind (p2 has two), no further');
  assert.deepEqual([1,3,4,5,0].map(i=>priority[i]),['Low','Low','Low','Low','Low'],'photos ahead do not compete with the one in view');
  // Reading on: each photo is already there.
  await page.evaluate(()=>{window.__captions=[];new MutationObserver(()=>__captions.push(document.querySelector('#lightboxCaption').textContent)).observe(document.querySelector('#lightboxCaption'),{childList:true,characterData:true,subtree:true});});
  for(let i=0;i<3;i++){await page.keyboard.press('ArrowRight');await page.waitForTimeout(120);}
  assert.equal((await page.evaluate(()=>FrommLightboxBrowse.debug().index)),5);
  assert.equal((await page.evaluate(()=>__captions)).includes('원본 사진 불러오는 중…'),false,'moving on shows prepared photos without the loading text');
  await page.waitForFunction(()=>FrommLightboxBrowse.debug().prepared===7,null,{timeout:STEP*8});
  assert.equal(asked(),'012345678','the range follows: three ahead of p5 (p6–p8)');
  assert.equal(Object.values(originals).every(n=>n===1),true,'nothing is downloaded twice');
  // Card previews wait while the lightbox is open and continue after it closes.
  const queued=[];page.on('request',request=>{if(request.url().includes('?queued'))queued.push(request.url());});
  await page.evaluate(()=>{previewQueue.push({url:'https://fixture.test/thumb-8.svg?queued',version:state.infiniteVersion});drainPreviewQueue();});
  await page.waitForTimeout(300);assert.equal(queued.length,0,'card previews wait while the lightbox is open');
  await close(page);await page.waitForTimeout(300);assert.equal(queued.length,1,'card previews continue after it closes');
  assert.deepEqual(errors,[]);await context.close();
 }
 {
  // Phone width: unchanged, nothing is prepared.
  const {page,context,errors,originals}=await setup(browser,server.url,{width:390,height:844});
  await rest(page,chatPhoto(page,0),300);
  assert.deepEqual(originals,{},'phones do not prepare originals');
  assert.deepEqual(errors,[]);await context.close();
 }
 console.log('lightbox hover warm: ok');
}finally{await browser.close();server.close?.();}})().catch(error=>{console.error(error);process.exitCode=1;});
