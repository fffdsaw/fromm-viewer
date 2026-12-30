'use strict';
// PC, lists drawn through a canvas (js/web-canvas-stage.js): LIVE, the Replay player and the channel video player stay
// out of it, laid out as without the canvas. The list moves out and back before the page is drawn: a playing
// video keeps playing, the list keeps its place, its photos load ahead. Synthetic posts, messages and video only.
//   PLAYWRIGHT_CHANNEL=chrome uses the installed Chrome (the canvas needs Chrome 157+).
const assert=require('node:assert/strict');
const {chromium}=require('playwright'),{serve,open}=require('./helpers/phase3-fixture.cjs'),{seedCollection}=require('./helpers/collection-fixture.cjs');

const inCanvas=page=>page.evaluate(()=>({on:!!FrommCanvasStage.on,root:document.documentElement.classList.contains('canvas-stage'),canvas:document.querySelectorAll('.canvas-stage-view,.canvas-stage-place').length,
 inside:!!document.querySelector('#timeline').closest('canvas'),underMain:document.querySelector('#timeline').parentElement.classList.contains('main')}));
const IN={on:true,root:true,canvas:2,inside:true,underMain:false},OUT={on:false,root:false,canvas:0,inside:false,underMain:true};
const boxes=(page,...list)=>page.evaluate(list=>Object.fromEntries(['.viewer-header','.main','#timeline',...list].map(s=>{const r=document.querySelector(s)?.getBoundingClientRect();return [s,r?[r.left,r.top,r.width,r.height].map(Math.round):null];})),list);
const live=page=>page.evaluate(()=>{state.filter='live';Object.assign(state.live,{centerMode:'live',discoveryLoaded:true,discoveryError:'',status:'ready',config:{isStreaming:true,liveRoomId:'fixture-room'},currentLiveRoomId:'fixture-room',
 entry:{kind:'ordinary',channelId:'fixture-channel',liveRoomId:'fixture-room'},entrances:[{channelId:'fixture-channel',liveRoomId:'fixture-room',artiName:'합성 아티스트'}],room:{id:'fixture-room',title:'합성 방송',startedAt:'2026-10-14T14:27:00Z'}});renderLiveView();});

// mode: 'on' the canvas (switched on by hand), '' as anyone has it (the browser's own glass, no canvas), 'off' neither.
async function walk(browser,server,mode){
 const canvas=mode==='on';
 const device={newContext:async options=>{const c=await browser.newContext(options);await c.addInitScript(mode=>{localStorage.setItem('fromm.webglGlass.v1','on');if(mode)localStorage.setItem('fromm.canvasStage.v1',mode);
  // Whether the page was ever drawn with a player inside the canvas.
  window.__drawnInside=0;const look=()=>{if(document.querySelector('canvas #timeline :is(.replay-player-page,.channel-player,.live-shell:not(.replay-list-shell))'))window.__drawnInside++;requestAnimationFrame(look);};requestAnimationFrame(look);},mode);return c;}};
 const {page,context,errors}=await open(device,server.url,{width:1440,height:900}),out={},where=canvas?IN:OUT;
 await page.waitForFunction(mode=>window.FrommCanvasStage&&FrommCanvasStage.on===(mode==='on')&&FrommCanvasStage.glass===(mode!=='off'),mode);
 assert.deepEqual(await inCanvas(page),where,'the conversation');
 // LIVE: out of the canvas in the same task as it is drawn, laid out as without it.
 await live(page);
 assert.deepEqual(await inCanvas(page),OUT,'LIVE is drawn by the page itself');
 await page.waitForTimeout(400);
 out.live=await boxes(page,'.live-shell','.live-card','.live-head','.live-stage','#liveVideoGrid');
 assert.ok(out.live['.live-stage'][3]>300,'the LIVE video fills the window: '+JSON.stringify(out.live));
 // Its video plays on through a move back into the list (as when Picture-in-Picture closes over another tab).
 await page.evaluate(async()=>{
  const c=document.createElement('canvas');c.width=320;c.height=180;const x=c.getContext('2d');let n=0;window.__paint=setInterval(()=>{x.fillStyle=n++%2?'#25436e':'#714754';x.fillRect(0,0,320,180);},40);
  const v=document.createElement('video');v.muted=true;v.playsInline=true;v.srcObject=c.captureStream(25);ensureLiveTile({uid:1}).append(v);await v.play();
  window.__video=v;window.__events=[];for(const type of ['pause','emptied','ended'])v.addEventListener(type,()=>window.__events.push(type));
  const host=window.__host=document.createElement('div');host.hidden=true;document.body.append(host);host.moveBefore(document.querySelector('.live-shell'),null);
  state.filter='all';document.querySelector('#timeline').className='timeline';renderChatWindow(filteredMessages(),0);
 });
 await page.waitForTimeout(300);
 assert.deepEqual(await inCanvas(page),where,'the conversation again');
 const video=await page.evaluate(async()=>{
  state.filter='live';const tl=document.querySelector('#timeline');tl.className='timeline live-timeline';tl.replaceChildren();tl.moveBefore(window.__host.firstElementChild,null);window.__host.remove();
  await new Promise(r=>setTimeout(r,300));const from=window.__video.currentTime;await new Promise(r=>setTimeout(r,600));
  return {paused:window.__video.paused,moves:window.__video.currentTime>from,events:window.__events,inPage:!!window.__video.closest('.main')};});
 assert.deepEqual(video,{paused:false,moves:true,events:[],inPage:true},'the LIVE video keeps playing');
 assert.deepEqual(await inCanvas(page),OUT,'LIVE back out of the canvas');
 out.liveBack=await boxes(page,'.live-shell','.live-stage');
 // Full screen: the video stage alone.
 const box=out.liveBack['.live-stage'];
 await page.evaluate(()=>{const s=document.querySelector('.live-stage');s.addEventListener('dblclick',()=>s.requestFullscreen(),{once:true});});
 await page.mouse.dblclick(box[0]+box[2]/2,box[1]+box[3]/2);await page.waitForFunction(()=>document.fullscreenElement?.classList.contains('live-stage'));
 out.full=await boxes(page,'.live-stage');await page.evaluate(()=>document.exitFullscreen());await page.waitForFunction(()=>!document.fullscreenElement);
 await page.evaluate(()=>{clearInterval(window.__paint);window.__video.srcObject.getTracks().forEach(t=>t.stop());});
 // Replay and channel lists are in the canvas, their players are not; back in the list it is where it was.
 for(const [mode,open,back,player] of [['replay',()=>{state.live.replaySelected=state.live.replayPosts[0];renderLiveView();},()=>{state.live.replaySelected=null;renderLiveView();},['.replay-player-page','.replay-page-stage']],
  ['channel',()=>{channelVideoState.selected=channelVideoState.pages.get('a').posts[0];renderLiveView();},()=>{channelVideoState.selected=null;renderLiveView();},['.channel-player','.channel-player-stage']]]){
  await seedCollection(page,mode,2);await page.waitForTimeout(200);
  assert.deepEqual(await inCanvas(page),where,mode+' list');
  const listed=await page.evaluate(()=>{scrollTo(0,300);return {y:Math.round(scrollY),card:Math.round(document.querySelector('.replay-card').getBoundingClientRect().top)};});
  // The list's toolbar sticks to the window under the header (this list's canvas stays pinned to the window for it).
  out[mode+'Tools']=await page.evaluate(()=>{const e=document.querySelector('.replay-toolbar'),r=e?.getBoundingClientRect();return r?[getComputedStyle(e).position,Math.round(r.top),Math.round(r.height)]:null;});
  // Watchers with a small margin (the list's thumbnails and its next page) hear of an item below the window, no sooner.
  out[mode+'Ahead']=await page.evaluate(async()=>{const e=document.createElement('div');e.style.height='1px';document.querySelector('#timeline').append(e);const seen=async by=>{scrollTo(0,scrollY+e.getBoundingClientRect().top-innerHeight-by);await new Promise(r=>setTimeout(r,100));
   const room=Math.round(e.getBoundingClientRect().top-innerHeight);return [room,await new Promise(r=>{const io=new IntersectionObserver(([x])=>{io.disconnect();r(x.isIntersecting);},{rootMargin:'0px 0px 240px 0px'});io.observe(e);})];};const got=[await seen(100),await seen(300)];e.remove();scrollTo(0,300);await new Promise(r=>setTimeout(r,100));return got;});
  assert.deepEqual(out[mode+'Ahead'],[[100,true],[300,false]],mode+' list: a watcher with a margin');
  await page.evaluate(open);
  assert.deepEqual(await inCanvas(page),OUT,mode+' player is drawn by the page itself');
  await page.waitForTimeout(300);out[mode]=await boxes(page,...player);
  await page.evaluate(back);
  assert.deepEqual(await inCanvas(page),where,mode+' list again');
  await page.evaluate(y=>scrollTo(0,y),listed.y);
  assert.deepEqual(await page.evaluate(()=>({y:Math.round(scrollY),card:Math.round(document.querySelector('.replay-card').getBoundingClientRect().top)})),listed,mode+' list at its place');
  // The browser brings the last card into view: no further than the page goes (the card would jump back a frame later).
  const last=page.locator('.replay-card').last(),top=()=>last.evaluate(e=>Math.round(e.getBoundingClientRect().top));
  await page.evaluate(()=>scrollTo(0,0));await page.waitForTimeout(100);await last.scrollIntoViewIfNeeded();const jumped=await top();await page.waitForTimeout(300);
  assert.ok(Math.abs(await top()-jumped)<=2,mode+' list: the last card stays where the browser put it');
 }
 // Moving the list in and out of the canvas keeps the page where it is and what has the focus.
 const place=await page.evaluate(async canvas=>{
  scrollTo(0,120);const card=document.querySelector('.replay-card');card.focus();const at=()=>[Math.round(scrollY),Math.round(card.getBoundingClientRect().top),document.activeElement===card];
  const first=at(),turn=async enabled=>{FrommGlassSettings.set({enabled},{immediate:true});for(let i=0;i<50&&FrommCanvasStage.on!==(canvas&&enabled);i++)await new Promise(r=>setTimeout(r,20));return at();};
  return {first,off:await turn(false),on:await turn(true)};},canvas);
 assert.ok(place.first[0]===120&&place.first[2],'a card with the focus, page scrolled: '+JSON.stringify(place));
 assert.deepEqual([place.off,place.on],[place.first,place.first],'place and focus stay');
 // Chat photos load before they come into the view (inside a canvas the browser itself waits until they are in it).
 await page.route('https://big.test/**',r=>r.fulfill({contentType:'image/svg+xml',headers:{'access-control-allow-origin':'*'},body:'<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600" fill="#d33"/></svg>'}));
 await page.evaluate(()=>{const t0=1791534600000,m=Array.from({length:120},(_,i)=>({messageId:'c'+i,userType:'star',createdAt:t0+i*1000,...(i%3?{type:'text',content:'합성 대화 '+i}:{type:'image',content:'https://big.test/c.jpg?i='+i})}));
  state.messages=m;state.chatMessages=m;state.chatHistoryComplete=true;state.chatAutoTopPending=false;state.filter='all';renderChatWindow(filteredMessages(),60);});
 await page.waitForTimeout(1500);
 out.ahead=await page.evaluate(()=>{const photos=[...document.querySelectorAll('#timeline img[src*="big.test"]')].map(i=>({top:i.getBoundingClientRect().top,bottom:i.getBoundingClientRect().bottom,done:i.complete&&i.naturalWidth>0}));
  return {near:photos.filter(p=>p.bottom>-900&&p.top<innerHeight+900).length,waiting:photos.filter(p=>p.bottom>-900&&p.top<innerHeight+900&&!p.done).length,outside:photos.filter(p=>p.done&&(p.bottom<0||p.top>innerHeight)).length};});
 assert.ok(out.ahead.near>=2&&out.ahead.waiting===0&&out.ahead.outside>=2,'chat photos load ahead: '+JSON.stringify(out.ahead));
 delete out.ahead;
 // The wheel moves the page once: the chat's reading anchor compares the rows with scrollY in the scroll event, so the
 // list follows the page before any other scroll listener runs (it was a step behind: every scroll counted twice).
 // Up to three tries: a photo that settles during the wheel moves the rows as well (without the canvas too).
 let moved;
 for(let n=0;n<3&&!(Math.abs(moved-240)<3);n++){
  const wheel=await page.evaluate(()=>{const row=[...document.querySelectorAll('#timeline .msg')].find(e=>e.getBoundingClientRect().top>500);window.__row=row;return {top:row.getBoundingClientRect().top,y:scrollY,last:document.documentElement.scrollHeight-innerHeight};});
  assert.ok(wheel.last-wheel.y>400,'room to scroll: '+JSON.stringify(wheel));
  await page.mouse.move(700,500);await page.mouse.wheel(0,240);await page.waitForFunction(y=>scrollY>y,wheel.y);await page.waitForTimeout(500);
  moved=wheel.top-await page.evaluate(()=>window.__row.getBoundingClientRect().top);
 }
 assert.ok(Math.abs(moved-240)<3,`a 240px wheel moves the rows 240px, not ${moved}`);
 // A video put into the list without CORS loads again with it, and plays on (a channel card's hover preview).
 out.plays=await page.evaluate(async()=>{const v=document.createElement('video');v.muted=true;v.loop=true;v.src='assets/glowme/mellow-glass.mp3';document.querySelector('#timeline').append(v);v.play().catch(()=>{});
  for(let i=0;i<60&&!(v.currentTime>.1);i++)await new Promise(r=>setTimeout(r,50));const plays=!v.paused&&v.currentTime>0;v.remove();return plays;});
 assert.equal(out.plays,true,'a video in the list plays');
 // The header learns what lies under it: text, not "a picture" for everything the canvas draws.
 await page.evaluate(()=>{const t0=1791534600000,m=Array.from({length:120},(_,i)=>({messageId:'t'+i,userType:'star',createdAt:t0+i*1000,type:'text',content:'합성 대화 '+i}));state.messages=m;state.chatMessages=m;renderChatWindow(filteredMessages(),60);});
 await page.waitForFunction(()=>document.querySelector('.viewer-header').dataset.backdrop==='page',null,{timeout:8000});
 out.scheme=await page.evaluate(()=>document.querySelector('.viewer-header').dataset.glassScheme);
 // A row the browser scrolls to by itself (a focused field, find in page): scrollY is right in the same task.
 assert.deepEqual(await page.evaluate(()=>{FrommViewState.cancel();const row=[...document.querySelectorAll('#timeline .msg')].find(e=>Math.abs(e.getBoundingClientRect().top)>1500);row.tabIndex=-1;const y=scrollY,at=row.getBoundingClientRect().top+y;row.focus();const now=row.getBoundingClientRect();
  return {moved:Math.abs(scrollY-y)>100,inPlace:Math.abs(now.top+scrollY-at)<2,seen:now.bottom>0&&now.top<innerHeight};}),{moved:true,inPlace:true,seen:true},'the page is where the browser scrolled');
 // The message being sent stands right after the list: the page grows by it, and it moves with the list.
 out.sending=await page.evaluate(async canvas=>{const end=()=>document.documentElement.scrollHeight,before=end(),row=document.createElement('div');row.id='conversationPending';row.className='conversation-pending';row.innerHTML='<div class="bubble">보내는 중인 합성 글</div>';
  document.querySelector('#timeline').after(row);const grown=end()-before;scrollTo(0,end());const room=()=>Math.round(innerHeight-row.getBoundingClientRect().bottom),first=room(),after=()=>document.querySelector('#timeline').nextElementSibling===row;
  const turn=async enabled=>{FrommGlassSettings.set({enabled},{immediate:true});for(let i=0;i<50&&FrommCanvasStage.on!==(canvas&&enabled);i++)await new Promise(r=>setTimeout(r,20));scrollTo(0,end());return [after(),room()];};
  const off=await turn(false),on=await turn(true);row.remove();return {grown,first,off,on};},canvas);
 assert.ok(out.sending.grown>20&&out.sending.first>20,'the page ends below the message being sent: '+JSON.stringify(out.sending));
 assert.deepEqual([out.sending.off,out.sending.on],[[true,out.sending.first],[true,out.sending.first]],'the message being sent stays after the list');
 // Above the bar and at its corners the page colour hides the photos that pass under it.
 await page.evaluate(()=>{const t0=1791534600000,m=Array.from({length:60},(_,i)=>({messageId:'b'+i,type:'image',userType:'star',content:'https://big.test/b.jpg?i='+i,createdAt:t0-i*60000}));state.messages=m;state.chatMessages=m;state.filter='media';render();FrommViewState.cancel();scrollTo(0,300);});
 await page.waitForFunction(()=>[...document.querySelectorAll('.gallery-image')].some(i=>i.naturalWidth&&i.getBoundingClientRect().top<40&&i.getBoundingClientRect().bottom>12));await page.waitForTimeout(600);
 out.band=(await page.screenshot({clip:{x:await page.evaluate(()=>Math.round(document.querySelector('.viewer-header').getBoundingClientRect().left)),y:0,width:300,height:9}})).toString('base64');
 assert.equal(await page.evaluate(()=>window.__drawnInside),0,'no frame drew a player inside the canvas');
 assert.deepEqual(errors,[]);await context.close();return out;
}

(async()=>{const server=await serve(),browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader'],...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{})});
try{
 // Browsers without HTML-in-Canvas, and phones and tablets in any browser: nothing replaced, nothing moved.
 const native={newContext:async options=>{const c=await browser.newContext(options);await c.addInitScript(()=>{localStorage.setItem('fromm.webglGlass.v1','on');window.__io=window.IntersectionObserver;window.__draw=CanvasRenderingContext2D.prototype.drawImage;});return c;}};
 const phone=await open(native,server.url,{width:390,height:844});await phone.page.waitForTimeout(500);
 assert.deepEqual(await inCanvas(phone.page),OUT,'phones keep the list in the page');
 assert.deepEqual(await phone.page.evaluate(()=>[IntersectionObserver===window.__io,CanvasRenderingContext2D.prototype.drawImage===window.__draw]),[true,true],'phones keep the browser\'s own functions');
 assert.deepEqual(phone.errors,[]);
 const supported=await phone.page.evaluate(()=>FrommCanvasStage.supported);await phone.context.close();
 if(!supported){console.log(`canvas-stage-players: HTML-in-Canvas unsupported in ${browser.version()}, lists stay in the page`);return;}
 // One window at a time: without a graphics card, two windows of the installed Chrome keep its graphics process so busy
 // drawing themselves that neither page gets a turn, and both stand still for good.
 const on=await walk(browser,server,'on'),off=await walk(browser,server,'off'),plain=await walk(browser,server,'');
 assert.deepEqual(on,off,'player pages laid out as without the canvas');
 assert.deepEqual(plain,off,'player pages laid out the same under the browser\'s own glass');
 console.log(`canvas-stage-players ok in ${browser.version()}: ${JSON.stringify({live:on.live['.live-stage'],full:on.full['.live-stage'],replay:on.replay['.replay-page-stage'],channel:on.channel['.channel-player-stage']})}`);
}finally{await browser.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
