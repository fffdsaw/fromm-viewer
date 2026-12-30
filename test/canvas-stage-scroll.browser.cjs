'use strict';
// PC, the list drawn by the canvas (js/web-canvas-stage.js): how it moves with the page, and the header's glass on it.
// Synthetic messages and photos only.
//   node test/canvas-stage-scroll.browser.cjs        SITE=<folder> checks another copy of the site
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const {serve,seed}=require('./helpers/phase3-fixture.cjs');
const photo=i=>`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600" fill="hsl(${i*53%360} 70% 70%)"/><circle cx="600" cy="300" r="120" fill="#fff"/></svg>`;
async function open(browser,server,size={viewport:{width:1440,height:900},deviceScaleFactor:1}){
 const context=await browser.newContext({...size,serviceWorkers:'block'});
 await context.addInitScript(()=>{localStorage.setItem('fromm.webglGlass.v1','on');localStorage.setItem('fromm.canvasStage.v1','on');});
 const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/*',route=>{let u=new URL(route.request().url());if(u.pathname==='/__fromm_proxy')u=new URL(u.searchParams.get('url'));
  if(u.hostname==='fixture.test')return route.fulfill({contentType:'image/svg+xml',headers:{'access-control-allow-origin':'*'},body:photo(+u.searchParams.get('i')||0)});
  if(u.hostname.endsWith('frommyarti.com'))return route.fulfill({contentType:'application/json',body:JSON.stringify({success:true,data:{messages:[],posts:[],isLast:true,channels:[]}})});
  return u.origin===new URL(server.url).origin?route.continue():route.abort();});
 await page.goto(server.url);await seed(page);
 return {page,context,errors};
}
// The conversation, every row laid out (rows far away otherwise count as 80px until they come near), the page at y.
const chat=async(page,y)=>{await page.evaluate(()=>{const s=document.createElement('style');s.textContent='.msg{content-visibility:visible!important}';document.head.append(s);
  const t0=1791534600000,m=Array.from({length:300},(_,i)=>({messageId:'c'+i,userType:i%5?'star':'fan',type:'text',content:'합성 대화 '+i,createdAt:t0+i*60000}));
  state.messages=m;state.chatMessages=m;state.chatHistoryComplete=true;state.chatAutoTopPending=false;state.filter='all';renderChatWindow(filteredMessages(),290);});
 await page.waitForFunction(()=>document.querySelectorAll('#timeline .msg').length>=290,null,{timeout:15000});
 await page.waitForTimeout(800);await page.evaluate(y=>{FrommViewState?.cancel?.();scrollTo(0,y);},y);await page.waitForTimeout(800);};
// The list's place against its empty box on the page, and whether the canvas covers the window.
const at=()=>{const c=document.querySelector('.canvas-stage-view').getBoundingClientRect(),end=document.documentElement.scrollHeight-scrollY;
 return {off:Math.abs(document.querySelector('#timeline').getBoundingClientRect().top-document.querySelector('.canvas-stage-place').getBoundingClientRect().top),covers:c.top<=1&&c.bottom>=Math.min(innerHeight,end)-4};};

// The page has stopped: no scrolling for a second and a few frames drawn since (a slow runner still scrolls on a second
// after the last turn of the wheel, and one of its frames can last as long).
const rested=page=>page.evaluate(()=>new Promise(done=>{let last=performance.now(),frames=0;const moved=()=>{last=performance.now();frames=0;};document.addEventListener('scroll',moved);
 const look=()=>{if(++frames>4&&performance.now()-last>1000){document.removeEventListener('scroll',moved);done();}else requestAnimationFrame(look);};requestAnimationFrame(look);}));

(async()=>{const server=await serve(process.env.SITE?path.resolve(process.env.SITE):undefined),options={args:['--use-angle=swiftshader','--enable-unsafe-swiftshader'],...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{})},browser=await chromium.launch(options);
try{
 const {page,context,errors}=await open(browser,server);
 if(!await page.evaluate(()=>window.FrommCanvasStage?.supported)){console.log(`canvas-stage-scroll: HTML-in-Canvas unsupported in ${browser.version()}, nothing to check`);return;}
 await page.waitForFunction(()=>FrommCanvasStage.on);await chat(page,4000);
 // 1. The browser moves the page by itself on the wheel. Over a box that has been scrolled (the list's box followed the
 // page so) it first asks the page's own code which box the wheel is for: the page stood still until that code had
 // time, and every scroll felt stiff (user report 2026-12-22).
 const cdp=await browser.newBrowserCDPSession(),events=[];cdp.on('Tracing.dataCollected',e=>events.push(...e.value));
 await cdp.send('Tracing.start',{transferMode:'ReportEvents',traceConfig:{includedCategories:['cc','input']}});
 await page.mouse.move(600,500);const from=await page.evaluate(()=>scrollY);
 await page.mouse.wheel(0,240);await page.waitForFunction(y=>Math.abs(scrollY-y-240)<2,from,{timeout:10000});
 const over=new Promise(resolve=>cdp.once('Tracing.tracingComplete',resolve));await cdp.send('Tracing.end');await over;
 const seen=name=>events.filter(e=>e.name===name).length;
 assert.ok(seen('InputHandlerProxy::HandleGestureScrollBegin')>=1,'the wheel reached the browser\'s own scrolling');
 assert.equal(seen('WidgetInputHandlerManager::FindScrollTargetOnMainThread'),0,'the wheel over the list does not wait for page code');
 // 2. The canvas lies on the page, taller than the window: down and up again in small steps it goes to its next stretch
 // about every third of a window, not with every step, and at every step it covers the window with the list in place.
 const steps=await page.evaluate(async at=>{const look=eval(at),c=document.querySelector('.canvas-stage-view'),out={steps:0,moves:0,off:0,open:0};let last=c.style.top;
  for(const by of [40,-40])for(let i=0;i<50;i++){scrollBy(0,by);await new Promise(requestAnimationFrame);const now=look();out.steps++;if(c.style.top!==last){out.moves++;last=c.style.top;}out.off=Math.max(out.off,now.off);if(!now.covers)out.open++;}
  return out;},`(${at})`);
 assert.ok(steps.moves>=2&&steps.moves<=18&&steps.off<1&&steps.open===0,'the canvas moves on in stretches: '+JSON.stringify(steps));
 // Small changes in the list while the page scrolls (a rim turning its light to the pointer, a row laid out below) are
 // drawn together every 200ms, not one redraw of the whole tall canvas per frame (user report 2026-12-22: chat and photos
 // still stiff); a new stretch is drawn at once, and what was held shows after the page stops.
 await page.evaluate(()=>{const c=document.querySelector('.canvas-stage-view'),draw=c.onpaint,row=document.querySelector('.msg[data-message-id="c60"]');let n=0,top=c.style.top,scrolled=-1e9;window.__draws=[];
  document.addEventListener('scroll',()=>{scrolled=performance.now();});
  c.onpaint=e=>{const was=FrommCanvasStage.report().paints,t=performance.now();draw(e);if(FrommCanvasStage.report().paints>was){__draws.push({t,moved:c.style.top!==top,scrolling:t-scrolled<350});top=c.style.top;}};
  window.__change=true;const step=()=>{if(!__change)return;row.style.outline=`1px solid rgb(${n++%256} 0 0)`;requestAnimationFrame(step);};step();});
 await page.mouse.move(600,500);for(let i=0;i<14;i++){await page.mouse.wheel(0,80);await page.waitForTimeout(60);}
 const draws=await page.evaluate(()=>{__change=false;return __draws.map((d,i)=>({...d,gap:i?Math.round(d.t-__draws[i-1].t):null}));});
 assert.ok(draws.length>=2&&draws.some(d=>d.scrolling)&&draws.every(d=>d.gap===null||!d.scrolling||d.moved||d.gap>=198),'small changes wait for each other while the page scrolls: '+JSON.stringify(draws.map(d=>[d.gap,d.moved,d.scrolling])));
 await rested(page);
 const held=await page.evaluate(async()=>{const c=document.querySelector('.canvas-stage-view'),paints=()=>FrommCanvasStage.report().paints,burst=()=>{const n=paints();for(let i=0;i<5;i++)c.onpaint();return paints()-n;};
  const scroll=()=>new Promise(r=>{document.addEventListener('scroll',r,{once:true});scrollBy(0,2);}),wait=ms=>new Promise(r=>setTimeout(r,ms)),drawn=async n=>{for(let i=0;i<200&&paints()===n;i++)await wait(50);return paints()-n;},out={rest:burst()};
  // The rest of the picture follows by itself once the page is quiet (0.4 seconds, then the next frame, which takes up to
  // a second on a slow machine): drawn just before the scroll, it held all five below back (PR #231).
  await drawn(paints());await wait(300);await scroll();out.scrolling=burst();out.after=await drawn(paints());
  // A video playing in the list keeps its frames.
  const v=document.createElement('video');Object.defineProperty(v,'paused',{value:false});document.querySelector('#timeline').append(v);await wait(300);await scroll();out.playing=burst();v.remove();return out;});
 assert.deepEqual({...held,after:held.after>=1},{rest:5,scrolling:1,after:true,playing:5},'held only while the page scrolls: '+JSON.stringify(held));
 // A row above the window takes its own height while the page scrolls (80px until it comes near; a photo without a size):
 // the page scrolls as far, and the text being read stays where it is on the screen. Its picture was held up to 0.2
 // seconds: the text jumped as far and back again, seen most as the scrolling stopped (user report 2026-12-23).
 const twitch=await page.evaluate(async()=>{const c=document.querySelector('.canvas-stage-view'),ctx=c.getContext('2d'),draw=ctx.drawElementImage,frame=async()=>{await new Promise(requestAnimationFrame);await new Promise(r=>setTimeout(r));};
  FrommViewState.cancel();scrollTo(0,4000);await new Promise(r=>setTimeout(r,900));
  const rows=[...document.querySelectorAll('#timeline>.msg')],top=el=>el.getBoundingClientRect().top,read=rows.find(r=>top(r)>innerHeight/2),above=rows[rows.findIndex(r=>top(r)>0)-6],o={off:[],moved:[],drawn:0,still:0};
  let inPicture=null;ctx.drawElementImage=function(...a){o.drawn++;inPicture=top(read)-top(c);return draw.apply(this,a);};c.requestPaint();await frame();await frame();
  // The clock stands still: a held picture stays held, however slow this machine is.
  const now=performance.now();performance.now=()=>now;const seen=()=>top(c)+inPicture;
  for(const by of [13,40,-30,-12.4]){scrollBy(0,-2);await frame();const before=seen();above.style.paddingTop=(parseFloat(getComputedStyle(above).paddingTop)||0)+by+'px';await frame();await frame();
   o.moved.push(+(seen()-before).toFixed(1));o.off.push(+(seen()-top(read)).toFixed(1));}
  // A change that moves nothing in view still waits.
  scrollBy(0,-2);await frame();const n=o.drawn;read.style.outline='1px solid red';await frame();await frame();o.still=o.drawn-n;
  delete performance.now;ctx.drawElementImage=draw;above.style.paddingTop=read.style.outline='';await new Promise(r=>setTimeout(r,600));return o;});
 assert.ok(twitch.off.length===4&&twitch.off.every(v=>Math.abs(v)<=.6)&&twitch.moved.every(v=>Math.abs(v)<=1)&&twitch.still===0,'the text being read stays in its place on the screen: '+JSON.stringify(twitch));
 // 3. At the page's start and end, after a jump, and in a window of another size.
 for(const [name,go] of [['end',()=>scrollTo(0,document.documentElement.scrollHeight)],['start',()=>scrollTo(0,0)],['jump',()=>document.querySelector('.msg[data-message-id="c150"]').scrollIntoView({block:'center'})]]){
  const now=await page.evaluate(([go,at])=>{const height=document.documentElement.scrollHeight;eval(go)();return {...eval(at)(),grew:document.documentElement.scrollHeight-height};},[`(${go})`,`(${at})`]);
  assert.ok(now.off<1&&now.covers&&now.grew===0,name+': '+JSON.stringify(now));await page.waitForTimeout(150);}
 await page.setViewportSize({width:1200,height:620});await page.waitForTimeout(500);
 const small=await page.evaluate(`(${at})()`);assert.ok(small.off<1&&small.covers,'a smaller window: '+JSON.stringify(small));
 await page.setViewportSize({width:1440,height:900});await page.waitForTimeout(500);

 // 4. The refresh button on the header shows the header's glass under it, also with a new blur or tint, not only
 // at the next scroll (user report 2026-12-22: the button stayed clear on a frosted header).
 await page.evaluate(()=>{const t0=1791534600000;state.messages=Array.from({length:40},(_,i)=>({messageId:'b'+i,type:'image',userType:'star',content:`https://fixture.test/p.jpg?i=${i}`,createdAt:t0-i*60000}));state.chatMessages=state.messages;state.filter='media';render();for(const b of document.querySelectorAll('.viewer-header button'))b.disabled=false;});
 await page.waitForTimeout(1500);await page.evaluate(()=>{FrommThemes.set('classic');scrollTo(0,560);});await page.waitForTimeout(1200);await page.mouse.move(600,700);
 const box=await page.locator('#scanBtn').boundingBox(),clip={x:Math.round(box.x)+4,y:Math.round(box.y)+4,width:Math.round(box.width)-8,height:Math.round(box.height)-8};
 const shot=async()=>(await page.screenshot({clip})).toString('base64');
 const differ=(a,b)=>page.evaluate(async list=>{const px=async s=>{const i=new Image();i.src='data:image/png;base64,'+s;await i.decode();const c=new OffscreenCanvas(i.width,i.height).getContext('2d');c.drawImage(i,0,0);return c.getImageData(0,0,i.width,i.height).data;};
  const [a,b]=await Promise.all(list.map(px));let most=0;for(let i=0;i<a.length;i++)most=Math.max(most,Math.abs(a[i]-b[i]));return most;},[a,b]);
 // As it is against the same button made to take a new picture.
 const stale=async()=>{let most=255;for(let i=0;i<8&&most>4;i++){await page.waitForTimeout(400);const now=await shot();await page.evaluate(()=>document.body.dispatchEvent(new Event('transitionend',{bubbles:true})));await page.waitForTimeout(500);most=await differ(now,await shot());if(most>4)return most;}return most;};
 for(const [name,value] of [['blur',{blur:14}],['tint',{opacity:60}],['back',{blur:0,opacity:28}]]){
  await page.evaluate(v=>FrommGlassSettings.set(v,{immediate:true}),value);await page.waitForTimeout(900);
  const most=await stale();assert.ok(most<=4,`the refresh button follows the header's glass (${name}): ${most}`);}
 // 5. The glass switched off and on (a player page opened and left does the same): the header keeps its marks, so the CSS
 // frost of the bar without WebGL glass stays off it (the card glass before it stopped a moment later and took them away).
 const marks=()=>page.evaluate(()=>{const h=document.querySelector('.viewer-header'),s=getComputedStyle(h,'::after');return {host:h.dataset.glassHost,ready:h.dataset.glassReady,mirrors:h.querySelectorAll(':scope > [data-mirror-glass]').length,frost:s.content!=='none'&&s.display!=='none'&&s.backdropFilter!=='none'&&s.visibility!=='hidden'};});
 const before=await marks();assert.deepEqual(before,{host:'',ready:'',mirrors:1,frost:false},'the mirror glass on the header');
 for(const enabled of [false,true]){await page.evaluate(enabled=>FrommGlassSettings.set({enabled},{immediate:true}),enabled);await page.waitForFunction(on=>FrommCanvasStage.on===on,enabled);await page.waitForTimeout(1000);}
 assert.deepEqual(await marks(),before,'glass off and on');
 assert.deepEqual(errors,[]);await context.close();
 // 6. The channel and Replay lists move with the page too: pinned to the window, they were drawn again at every step (user
 // report 2026-12-28: scrolling stutters in the channel tab alone). A card lifted under the pointer is no reason to draw at once.
 {const {page,context,errors}=await open(browser,server);await page.waitForFunction(()=>FrommCanvasStage.on);
  for(const mode of ['channel','replay']){
   await page.evaluate(mode=>{const list=Array.from({length:60},(_,i)=>({id:mode+i,title:'합성 게시물 '+i,type:mode==='replay'?'live_record':i%2?'video':'image',_channelId:'a',_channelName:'합성 채널',thumbnail:{url:'https://fixture.test/p.jpg?i='+i},num:2,displayStartAt:1791534600000-i*60000}));
    state.filter='live';state.live.channels=[{id:'a',channelName:'합성 채널',isSubscribed:true}];state.live.channelsLoaded=true;state.live.centerMode=mode;state.live.replayFilter='a';state.live.replaySelected=null;state.live.replayPosts=list;state.live.replayPaging=new Map([['a',{loaded:true,isLast:true}]]);
    channelVideoState.selected=null;channelVideoState.channelId='a';channelVideoState.mediaType='all';channelVideoState.pages=new Map([['a',{loaded:true,isLast:true,posts:list}]]);renderLiveView();syncLoadingUI();FrommViewState.cancel();scrollTo(0,300);},mode);
   await page.waitForTimeout(900);
   // Nothing of these lists sticks to the window inside the canvas: their toolbar is in the header.
   assert.deepEqual(await page.evaluate(()=>[!!document.querySelector('.viewer-header .replay-toolbar'),[...document.querySelectorAll('#timeline *')].filter(e=>['sticky','fixed'].includes(getComputedStyle(e).position)).length]),[true,0]);
   const steps=await page.evaluate(async at=>{const look=eval(at),c=document.querySelector('.canvas-stage-view'),out={steps:0,moves:0,off:0,open:0};let last=c.style.top;
    for(const by of [80,-80])for(let i=0;i<25;i++){scrollBy(0,by);await new Promise(requestAnimationFrame);const now=look();out.steps++;if(c.style.top!==last){out.moves++;last=c.style.top;}out.off=Math.max(out.off,now.off);if(!now.covers)out.open++;}
    return out;},`(${at})`);
   assert.ok(steps.moves>=2&&steps.moves<=14&&steps.off<1&&steps.open===0,`the ${mode} list moves on in stretches: `+JSON.stringify(steps));
   // While it scrolls, a change below the window redraws nothing (user report 2026-12-30: this tab still stutters; it was
   // redrawn five times a second); it is drawn once the page rests. The cards' photos are asked for before the canvas
   // comes to them, and the header is bent by the browser: nothing is drawn for it.
   const calm=await page.evaluate(async()=>{const paints=()=>FrommCanvasStage.report().paints,c=document.querySelector('.canvas-stage-view'),out={steps:0,moves:0,early:0,drawn:document.querySelectorAll('.viewer-header>canvas').length};scrollTo(0,300);await new Promise(r=>setTimeout(r,900));
    const far=()=>[...document.querySelectorAll('.replay-card')].find(e=>e.getBoundingClientRect().top>innerHeight+60);let top=c.style.top,from=paints();const end=performance.now()+1300;
    while(performance.now()<end||out.steps<12){const card=far();if(card)card.style.outline=(out.steps%2+1)+'px solid red';scrollBy(0,out.steps%40<20?6:-6);await new Promise(requestAnimationFrame);await new Promise(r=>setTimeout(r));out.steps++;if(c.style.top!==top){top=c.style.top;out.moves++;}}
    out.early=paints()-from;await new Promise(r=>setTimeout(r,900));out.rested=paints()-from-out.early>0;
    out.photos=[...document.querySelectorAll('.replay-card')].filter(e=>e.getBoundingClientRect().top<innerHeight*2.4).every(e=>!e.querySelector('img[data-video-thumb]'));return out;});
   assert.ok(calm.early<=calm.moves+1&&calm.rested&&calm.photos&&calm.drawn===0,`${mode}: nothing is redrawn for what is out of sight: `+JSON.stringify(calm));
   const lift=await page.evaluate(async()=>{const c=document.querySelector('.canvas-stage-view'),frame=async()=>{await new Promise(requestAnimationFrame);await new Promise(r=>setTimeout(r));},paints=()=>FrommCanvasStage.report().paints;
    await new Promise(r=>setTimeout(r,900));const card=[...document.querySelectorAll('.replay-card')].find(e=>e.getBoundingClientRect().top>200);c.onpaint();scrollBy(0,2);await frame();c.onpaint();
    // The clock stands still: a held picture stays held, however slow this machine is.
    const now=performance.now();performance.now=()=>now;scrollBy(0,2);await frame();c.onpaint();const from=paints(),out={};
    card.style.transition='none';card.style.transform='translateY(-2px)';await frame();c.onpaint();out.lifted=paints()-from;
    card.style.transform='translateY(-9px)';await frame();c.onpaint();out.moved=paints()-from>0;
    delete performance.now;card.style.transform=card.style.transition='';await new Promise(r=>setTimeout(r,600));return out;});
   assert.deepEqual(lift,{lifted:0,moved:true},mode+': a card lifted under the pointer waits, one that moves is drawn at once');
  }
  assert.deepEqual(errors,[]);await context.close();}
 // 7. A display at 125% (a real scale: Playwright's deviceScaleFactor leaves the canvas's own pixels alone). Going through
 // the conversation, the canvas moves from stretch to stretch and keeps its size: a size of one pixel more or less
 // emptied it, and the list stayed blank until the next drawing 0.2 seconds later (user report 2026-12-22).
 const scaled=await chromium.launch({...options,args:[...options.args,'--force-device-scale-factor=1.25','--window-size=1280,700']});
 try{
  const {page,context,errors}=await open(scaled,server,{viewport:null});await page.waitForFunction(()=>FrommCanvasStage.on);
  // A window height at which 2.5 windows end on half a pixel of this display.
  // (The window takes heights of its own rounding: tried until one fits.)
  const cdp=await context.newCDPSession(page),{windowId}=await cdp.send('Browser.getWindowForTarget');let height=0;
  for(let h=704;h<724&&!height;h++){await cdp.send('Browser.setWindowBounds',{windowId,bounds:{width:1280,height:h}});
   height=await page.waitForFunction(()=>{const vh=document.documentElement.clientHeight;return devicePixelRatio===1.25&&Math.floor(vh*2.5)%4===2&&vh;},null,{timeout:900}).then(found=>found.jsonValue(),()=>0);}
  assert.ok(height,'a window height with half a pixel');
  await chat(page,9000);
  const run=await page.evaluate(async()=>{const c=document.querySelector('.canvas-stage-view'),ctx=c.getContext('2d'),draw=ctx.drawElementImage,own=Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype,'height');
   const o={moves:0,sizes:0,blank:0},frame=async()=>{await new Promise(requestAnimationFrame);await new Promise(r=>setTimeout(r));if(empty)o.blank++;};let empty=false,top=c.style.top;
   Object.defineProperty(c,'height',{configurable:true,get(){return own.get.call(this);},set(v){o.sizes++;empty=true;own.set.call(this,v);}});
   ctx.drawElementImage=function(...a){empty=false;return draw.apply(this,a);};
   // The clock stands still: on a slow machine the 0.2 seconds are over by the next frame, and nothing would be seen.
   const now=performance.now();performance.now=()=>now;
   // (Steps that do not fit the display's pixels: the stretches start at every kind of place.)
   for(const end=Date.now()+25000;Date.now()<end&&o.moves<8;){scrollBy(0,-173);await frame();if(c.style.top!==top){top=c.style.top;o.moves++;}}
   const going={...o};
   // A size that does change (the window's) is drawn at once, right after another drawing too.
   scrollBy(0,-2);await frame();c.style.height=parseFloat(c.style.height)-8+'px';for(let i=0;i<4;i++)await frame();
   delete performance.now;return {going,resized:o.sizes-going.sizes,blank:o.blank};});
  assert.ok(run.going.moves>=3,'the canvas moved on: '+JSON.stringify(run));
  assert.deepEqual({...run.going,moves:0},{moves:0,sizes:0,blank:0},'the canvas keeps its size and its picture: '+JSON.stringify(run));
  assert.ok(run.resized>=1&&run.blank===0,'a new size is drawn at once: '+JSON.stringify(run));
  steps.scaled=run;assert.deepEqual(errors,[]);
 }finally{await scaled.close();}
 console.log(`canvas-stage-scroll ok in ${browser.version()}: ${JSON.stringify(steps)}`);
}finally{await browser.close();await server.close();}})().catch(error=>{console.error(error);process.exitCode=1;});
