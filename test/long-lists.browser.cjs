'use strict';
// PC, lists that have been scrolled a long way (js/web-long-lists.js): rows far from the window are skipped by the
// browser without moving anything, and large originals are shown from a small copy. Synthetic messages and photos only.
//   node test/long-lists.browser.cjs        SITE=<folder> checks another copy of the site
// Checked as anyone has it (the page drawn by the browser) and with the list's canvas switched on; LISTS=page or canvas: one of them.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const {serve,seed}=require('./helpers/phase3-fixture.cjs');
const svg='<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480"><rect width="640" height="480" fill="#94d9c4"/></svg>';
let large=null,small=null;
async function open(browser,server,{mode='',phone=false}={}){
 const context=await browser.newContext({viewport:phone?{width:390,height:844}:{width:1200,height:700},isMobile:phone,hasTouch:phone,deviceScaleFactor:1,serviceWorkers:'block'});
 await context.addInitScript(mode=>{localStorage.setItem('fromm.webglGlass.v1','on');if(mode)localStorage.setItem('fromm.canvasStage.v1',mode);},mode);
 const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/*',route=>{let u=new URL(route.request().url());if(u.pathname==='/__fromm_proxy')u=new URL(u.searchParams.get('url'));
  if(u.hostname==='fixture.test'){const headers={'access-control-allow-origin':'*','cache-control':'max-age=9999'},body={'/large.jpg':large,'/small.jpg':small}[u.pathname];
   return route.fulfill({contentType:body?'image/jpeg':'image/svg+xml',headers,body:body||svg});}
  if(u.hostname.endsWith('frommyarti.com'))return route.fulfill({contentType:'application/json',body:JSON.stringify({success:true,data:{messages:[],posts:[],isLast:true,channels:[]}})});
  return u.origin===new URL(server.url).origin?route.continue():route.abort();});
 await page.goto(server.url);await seed(page);
 return {page,context,errors};
}
const fill=(page,filter,count,pic)=>page.evaluate(async([filter,count,pic])=>{
 const t0=1791534600000,photo=i=>filter==='image'||i%3===0;
 state.messages=Array.from({length:count},(_,i)=>({messageId:filter+i,type:photo(i)?'image':'text',userType:'star',content:photo(i)?`https://fixture.test/${pic}?i=${i}`:'합성 대화 '+i,createdAt:t0+i*60000}));
 state.chatMessages=state.messages;state.chatHistoryComplete=true;state.hasMoreMessages=false;state.chatAutoTopPending=false;await setFilter(filter);render();FrommViewState.cancel();
},[filter,count,pic]);
// The channel, its artist list (posts of words among the photos) or the Replay list.
const posts=(page,mode,count)=>page.evaluate(([mode,count])=>{
 const kinds={channel:['image','video'],artist:['image','text','video'],replay:['live_record']}[mode],replay=mode==='replay';
 const post=i=>({id:mode+i,title:'합성 게시물 '+i,_artistText:'합성 글 '+i+'\n둘째 줄',type:kinds[i%kinds.length],_channelId:'a',_channelName:'합성 채널',thumbnail:{url:'https://fixture.test/photo.svg?p='+i},num:2,displayStartAt:1791534600000-i*60000}),list=Array.from({length:count},(_,i)=>post(i));
 state.filter='live';state.live.channels=[{id:'a',channelName:'합성 채널',isSubscribed:true}];state.live.channelsLoaded=true;state.live.centerMode=replay?'replay':'channel';state.live.replayFilter='a';state.live.replaySelected=null;state.live.replayPosts=replay?list:[];state.live.replayPaging=new Map([['a',{loaded:true,isLast:true}]]);
 channelVideoState.selected=null;channelVideoState.channelId='a';channelVideoState.mediaType=mode==='artist'?'artist':'all';channelVideoState.pages=new Map([[channelVideoPageKey(),{loaded:true,isLast:true,posts:replay?[]:list}]]);renderLiveView();syncLoadingUI();FrommViewState.cancel();
},[mode,count]);
// Looked at as it is painted: a slow machine takes up to a second for one frame, and before that frame nothing has changed yet.
const painted=page=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
const goTo=async(page,y)=>{await page.evaluate(y=>{FrommViewState.cancel();scrollTo(0,y);},y);await page.waitForTimeout(500);await painted(page);};
// Every row's place on the page; whole=true: with nothing skipped.
const places=(page,whole)=>page.evaluate(whole=>{const rows=[...document.querySelectorAll('#timeline>:is(.media-card,.chat-rich-message),#timeline .replay-grid>.replay-card')],far=rows.filter(r=>r.classList.contains('list-far'));
 if(whole)for(const r of far)r.classList.remove('list-far');
 const list=rows.map(r=>{const b=r.getBoundingClientRect();return [b.left,b.top+scrollY,b.width,b.height];});
 if(whole)for(const r of far)r.classList.add('list-far');
 return {list,far:far.length,rows:rows.length,page:document.documentElement.scrollHeight};},whole);
const same=(a,b,what)=>{assert.equal(a.rows,b.rows);a.list.forEach((p,i)=>p.forEach((v,k)=>assert.ok(Math.abs(v-b.list[i][k])<0.6,`${what}: row ${i} keeps its place (${v} / ${b.list[i][k]})`)));};
// Rows that would show up empty: near the window and still skipped.
const empty=page=>page.evaluate(()=>[...document.querySelectorAll('#timeline .list-far')].filter(r=>{const b=r.getBoundingClientRect();return b.bottom>-innerHeight&&b.top<innerHeight*2;}).length);
const skipped=page=>page.evaluate(()=>[...document.querySelectorAll('#timeline .list-far')].filter(r=>!r.querySelector('.card-title,.media-wrap,.replay-title,.channel-text-preview').checkVisibility({contentVisibilityAuto:true})).length);

(async()=>{const server=await serve(process.env.SITE?path.resolve(process.env.SITE):undefined),browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader'],...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{})});
try{
 {const page=await browser.newPage(),picture=async(w,h)=>Buffer.from(await page.evaluate(async([w,h])=>{const c=new OffscreenCanvas(w,h),x=c.getContext('2d');for(let i=0;i<60;i++){x.fillStyle=`hsl(${i*47%360} 60% 50%)`;x.fillRect(i%8*w/8,(i>>3)*h/8,w/8,h/8);}return [...new Uint8Array(await (await c.convertToBlob({type:'image/jpeg',quality:.8})).arrayBuffer())];},[w,h]));
  large=await picture(2400,3200);small=await picture(600,800);await page.close();}

 // (Without HTML-in-Canvas there is one way only.)
 let on=true;const ways=process.env.LISTS==='page'?['']:process.env.LISTS==='canvas'?['on']:['','on'];
 for(const mode of ways){const ready=page=>page.waitForFunction(mode=>FrommCanvasStage.glass&&FrommCanvasStage.on===(mode==='on'),mode);
 // 1. The photo tab, scrolled a long way down and back.
 const {page,context,errors}=await open(browser,server,{mode});on=await page.evaluate(()=>!!window.FrommCanvasStage?.supported);
 if(on)await ready(page);else if(mode){await context.close();break;}
 await fill(page,'image',600,'photo.svg');await page.waitForFunction(()=>state.infiniteRendered>=240);
 await page.locator('.media-card').nth(1).click();await page.waitForFunction(()=>document.querySelectorAll('.media-card')[1].classList.contains('selected')); // (a click waits for a second one first)
 for(let y=0;y<=9000;y+=1500){await goTo(page,y);assert.equal(await empty(page),0,`no card near the window is left out at ${y}`);}
 await page.waitForFunction(()=>document.querySelectorAll('#timeline>.list-far').length>150);
 const down=await places(page,false);assert.ok(down.far>150,`cards far away are set aside (${down.far} of ${down.rows})`);
 assert.ok(await skipped(page)>150,'the browser skips what is in them');
 same(down,await places(page,true),'photos');
 await goTo(page,0);assert.equal(await empty(page),0,'back at the top the cards are whole');
 assert.equal(await page.locator('.media-card').nth(1).evaluate(e=>e.classList.contains('selected')&&e.querySelector('.card-title').checkVisibility({contentVisibilityAuto:true})),true,'the chosen card is still chosen');
 // The page's own scrollbar comes and goes (settings open and close): a card's height follows its width at once, also far away
 // and also for the moment the browser shows such a card (a jump, a find in the page).
 const widths=await page.evaluate(()=>{const tl=document.querySelector('#timeline'),card=document.querySelector('#timeline>.media-card.list-far'),h=()=>card.getBoundingClientRect().height,out=[];
  for(const w of [1160,1175,901]){tl.style.width=w+'px';const far=h();card.style.contentVisibility='visible';const seen=h();card.style.contentVisibility='';card.classList.remove('list-far');out.push([far,seen,h()]);card.classList.add('list-far');}tl.style.width='';return out;});
 for(const [far,seen,own] of widths)assert.ok(Math.abs(far-own)<.05&&Math.abs(seen-own)<.05,`a card far away has its own height at any width (${far} / ${seen} / ${own})`);
 // Another window width: other heights, measured again.
 await page.setViewportSize({width:1000,height:700});await page.waitForTimeout(900);await goTo(page,6000);await goTo(page,3000);
 const narrow=await places(page,false);assert.ok(narrow.far>100,'cards are set aside again at the new width');same(narrow,await places(page,true),'photos at another width');
 await page.setViewportSize({width:1200,height:700});await page.waitForTimeout(500);

 // 2. The conversation: photo rows between text rows.
 await fill(page,'all',360,'photo.svg');await page.waitForFunction(()=>document.querySelectorAll('#timeline>.chat-rich-message').length>=60);
 await page.evaluate(()=>{for(const img of document.querySelectorAll('#timeline .media-wrap img'))img.loading='eager';});
 await page.waitForFunction(()=>[...document.querySelectorAll('#timeline .media-wrap img')].every(img=>img.complete),null,{timeout:20000});
 for(const y of [0,4000,8000,2000]){await goTo(page,y);assert.equal(await empty(page),0,`no message near the window is left out at ${y}`);}
 const chat=await places(page,false);assert.ok(chat.far>30,`photo messages far away are set aside (${chat.far} of ${chat.rows})`);same(chat,await places(page,true),'conversation');
 // A voice message that plays goes on as it is, wherever the page is.
 await goTo(page,0);await page.evaluate(()=>{const row=document.querySelector('#timeline>.chat-rich-message');row.dataset.plays='';const audio=document.createElement('audio');Object.defineProperty(audio,'paused',{value:false});row.append(audio);});
 await goTo(page,8000);assert.equal(await page.evaluate(()=>document.querySelector('[data-plays]').classList.contains('list-far')),false,'a playing row is left alone');

 // 3. Large originals are shown from a copy; thumbnails and small photos as they are.
 if(on){
  await fill(page,'image',60,'large.jpg');await goTo(page,0);
  await page.waitForFunction(()=>{const list=[...document.querySelectorAll('.gallery-image')].slice(0,8);return list.length===8&&list.every(i=>i.src.startsWith('blob:')&&i.complete&&i.closest('.thumb').classList.contains('media-ready')&&getComputedStyle(i).visibility==='visible');},null,{timeout:30000});
  const shown=await page.locator('.gallery-image').first().evaluate(i=>({w:i.naturalWidth,h:i.naturalHeight,box:i.getBoundingClientRect().width,full:i.dataset.fullSrc,from:i.dataset.smallOf}));
  assert.ok(shown.w<1200&&shown.w>=shown.box&&Math.abs(shown.w/shown.h-.75)<.01,`the copy is small, sharp and of the same shape (${JSON.stringify(shown)})`);
  assert.match(shown.full,/large\.jpg/);assert.match(shown.from,/large\.jpg/);
  // A slow computer: after four seconds the original is shown, and the copy takes over when it comes.
  await page.evaluate(()=>{const post=Worker.prototype.postMessage;window.quickAgain=()=>{Worker.prototype.postMessage=post;};Worker.prototype.postMessage=function(...a){setTimeout(()=>post.apply(this,a),9000);};
   // Which photos were left out of the canvas while out of the window, for showing their original.
   window.aside=new Set();new MutationObserver(list=>{for(const {target:t} of list)if(t.matches('.thumb')&&t.style.contentVisibility==='auto')aside.add(t.closest('.media-card').dataset.messageId);}).observe(document.querySelector('#timeline'),{subtree:true,attributes:true,attributeFilter:['style']});});
  await fill(page,'image',16,'large.jpg?slow&n');await goTo(page,0);
  const kinds=()=>page.evaluate(()=>[...document.querySelectorAll('.gallery-image')].slice(0,15).reduce((n,i)=>{const seen=getComputedStyle(i).visibility==='visible';n[i.src.startsWith('blob:')?'copy':seen?'original':'waiting']++;return n;},{copy:0,original:0,waiting:0}));
  await page.waitForFunction(()=>FrommLongLists.report().late>=6);
  const slow=await kinds();assert.ok(slow.copy===0&&slow.original>=6,`the original is shown when a copy takes long (${JSON.stringify(slow)})`);
  await page.waitForFunction(()=>[...document.querySelectorAll('.gallery-image')].every(i=>i.src.startsWith('blob:')&&i.complete&&i.closest('.thumb').classList.contains('media-ready')&&getComputedStyle(i).visibility==='visible'),null,{timeout:30000});
  // (Without the canvas the browser draws no photo far from the window anyway: css/conversation.css.)
  const drawn=await page.evaluate(want=>({aside:aside.size,left:[...document.querySelectorAll('#timeline .thumb')].filter(t=>t.style.contentVisibility||getComputedStyle(t).contentVisibility!==want).length}),mode?'visible':'auto');
  assert.ok(drawn.aside>=6&&drawn.left===0,`a large original is drawn in the window only, its copy ahead of it too (${JSON.stringify(drawn)})`);
  await page.evaluate(()=>quickAgain());await fill(page,'image',60,'large.jpg');await goTo(page,0);
  await page.waitForFunction(()=>[...document.querySelectorAll('.gallery-image')].slice(0,8).every(i=>i.src.startsWith('blob:')&&i.complete));
  // The browser's own menu gets the original.
  const second=page.locator('.gallery-image').nth(1);await second.click({button:'right'});
  assert.match(await second.evaluate(i=>i.src),/large\.jpg/,'a right click puts the original back');
  await page.waitForFunction(()=>{const i=document.querySelectorAll('.gallery-image')[1];return i.naturalWidth===2400&&!i.style.background&&getComputedStyle(i).visibility==='visible';});
  await page.keyboard.press('Escape');
  // The viewer opens the original.
  await page.locator('.gallery-image').first().dblclick();await page.waitForFunction(()=>{const i=document.querySelector('#imageLightbox.open #lightboxImage');return i&&/large\.jpg/.test(i.src)&&i.naturalWidth===2400;},null,{timeout:15000});
  await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('#imageLightbox.open'));
  // In the conversation the photo keeps the size it has on the page.
  await fill(page,'all',12,'large.jpg');await goTo(page,0);await page.waitForFunction(()=>{const i=[...document.querySelectorAll('#timeline .media-wrap img')];return i.length>=4&&i.every(x=>x.src.startsWith('blob:')&&x.complete&&getComputedStyle(x).visibility==='visible');},null,{timeout:30000});
  const talk=await page.locator('#timeline .media-wrap img').first().evaluate(i=>{const b=i.getBoundingClientRect();return {w:b.width,h:b.height,nw:i.naturalWidth};});
  assert.ok(Math.abs(talk.w/talk.h-.75)<.01&&talk.h<=561&&talk.h>300&&talk.nw>=talk.w,`the photo in the conversation keeps its size (${JSON.stringify(talk)})`);
  await fill(page,'image',20,'small.jpg');await goTo(page,0);await page.waitForFunction(()=>{const i=document.querySelector('.gallery-image');return i?.complete&&i.closest('.thumb').classList.contains('media-ready');});await page.waitForTimeout(400);
  assert.match(await page.locator('.gallery-image').first().evaluate(i=>i.src),/small\.jpg/,'a small photo is shown as it is');
  assert.equal(await page.evaluate(()=>FrommLongLists.report().failed),0,'a copy was made of every large photo that stayed');
 }
 assert.deepEqual(errors,[]);await context.close();

 // 4. The channel and Replay lists too (user report 2026-12-28: scrolling stutters in the channel tab alone).
 {const {page,context,errors}=await open(browser,server,{mode});if(on)await ready(page);
  for(const mode of ['channel','artist','replay']){
   await posts(page,mode,180);const card=page.locator('.replay-card').nth(4);await goTo(page,0);
   await page.waitForFunction(()=>document.querySelectorAll('.replay-card.list-far').length>100);
   if(mode==='channel'){await card.click({position:{x:20,y:20}});await page.waitForFunction(()=>document.querySelectorAll('.replay-card')[4].classList.contains('selected'));}
   for(const y of [1500,4500,9000,3000]){await goTo(page,y);assert.equal(await empty(page),0,`no ${mode} card near the window is left out at ${y}`);}
   const far=await places(page,false);assert.ok(far.far>100&&await skipped(page)>100,`${mode} cards far away are set aside (${far.far} of ${far.rows})`);same(far,await places(page,true),mode);
   const widths=await page.evaluate(()=>{const grid=document.querySelector('.replay-grid'),out=[];for(const card of [...grid.querySelectorAll('.list-far')].slice(0,3))for(const w of [1100,913]){grid.style.width=w+'px';const h=()=>card.getBoundingClientRect().height,far=h();card.style.contentVisibility='visible';const seen=h();card.style.contentVisibility='';card.classList.remove('list-far');out.push([far,seen,h()]);card.classList.add('list-far');}grid.style.width='';return out;});
   for(const [far,seen,own] of widths)assert.ok(Math.abs(far-own)<.05&&Math.abs(seen-own)<.05,`a ${mode} card far away has its own height at any width (${far} / ${seen} / ${own})`);
   // More posts come in at the end, and the same list drawn again keeps its cards: neither moves anything.
   const first=await page.evaluate(()=>{const grid=document.querySelector('.replay-grid'),at=grid.children[30].getBoundingClientRect().top;window.kept=grid.children[30];const add=l=>{for(let i=0;i<60;i++)l.push({...l[i],id:l[i].id+'-more',displayStartAt:l[i].displayStartAt-86400000});};add(state.live.centerMode==='replay'?state.live.replayPosts:channelVideoPage().posts);renderLiveView();return at;});
   await page.waitForFunction(()=>document.querySelectorAll('.replay-card').length===240&&document.querySelectorAll('.replay-card.list-far').length>160);
   assert.ok(await page.evaluate(at=>kept.isConnected&&Math.abs(kept.getBoundingClientRect().top-at)<1,first),'the cards stay in their places');
   const more=await places(page,false);same(more,await places(page,true),mode+' with more');
   await goTo(page,0);assert.equal(await empty(page),0,'back at the top the cards are whole');
   assert.equal(await card.evaluate(e=>e.querySelector('.replay-body').checkVisibility({contentVisibilityAuto:true})),true);
   if(mode==='channel')assert.equal(await card.evaluate(e=>e.classList.contains('selected')),true,'the chosen card is still chosen');
  }
  assert.deepEqual(errors,[]);await context.close();}

 }
 // 5. The browser's own glass off: rows are set aside too, photos are the originals. Phones: nothing changes.
 {const {page,context,errors}=await open(browser,server,{mode:'off'});await fill(page,'image',400,'large.jpg');await page.waitForFunction(()=>state.infiniteRendered>=240);
  await goTo(page,2500);await page.waitForFunction(()=>document.querySelectorAll('#timeline>.list-far').length>100);same(await places(page,false),await places(page,true),'glass off');
  assert.equal(await page.evaluate(()=>document.querySelectorAll('.gallery-image[src^="blob:"]').length),0,'no copies without that glass');assert.deepEqual(errors,[]);await context.close();}
 {const {page,context,errors}=await open(browser,server,{phone:true});await fill(page,'image',300,'photo.svg');await page.waitForFunction(()=>state.infiniteRendered>=240);await goTo(page,9000);
  assert.equal(await page.evaluate(()=>document.querySelectorAll('.list-far').length),0,'phones keep the list as it was');assert.deepEqual(errors,[]);await context.close();}
 console.log(`long-lists: ok (${browser.version()}, canvas ${on?ways.map(w=>w||'as anyone has it').join(', '):'unsupported'})`);
}finally{await browser.close();await server.close();}
})().catch(error=>{console.error(error);process.exit(1);});
