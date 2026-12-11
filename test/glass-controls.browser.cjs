'use strict';
const{chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const{serve,open}=require('./helpers/phase3-fixture.cjs');
const {plain,native}=require('./helpers/clear-controls.cjs');
const out=process.env.GLASS_CONTROLS_DIR;
async function shot(p,name){if(out){fs.mkdirSync(out,{recursive:true});await p.screenshot({path:path.join(out,name+'.png')});}}
const ready=p=>p.waitForFunction(()=>document.querySelector('.rail-lens-surface')?.style.backdropFilter.includes('url('));
async function lens(p,selector){
 if(native.has(selector)){await plain(p,selector);return;}
 const target=p.locator(selector).first();await target.waitFor({state:'visible'});
 if(!['.rail-pointer-light','.glowme-nav button.active','.room.active'].includes(selector))await target.hover();
 await p.waitForFunction(selector=>{const e=document.querySelector(selector),face=e?.querySelector('.control-glass-surface')||e,id=/url\(["']?#([^"')]+)/.exec(face?.style.backdropFilter)?.[1];return !!id&&!!document.getElementById(id);},selector);
}
async function collection(p,mode){await p.evaluate(mode=>{
 clearDownloadSelection();state.filter='live';state.live.centerMode=mode;state.live.replaySelected=null;channelVideoState.selected=null;
 state.live.channels=[{id:'a',channelName:'fromis_9'},{id:'b',channelName:'OH MY GIRL'}];state.live.channelsLoaded=true;state.live.replayFilter='a';
 const posts=(id)=>Array.from({length:18},(_,i)=>({id:id+i,type:mode==='replay'?'live_record':'video',title:'합성 영상 '+i,_channelId:id,_channelName:id==='a'?'fromis_9':'OH MY GIRL',thumbnail:{url:'https://fixture.test/photo.svg'},displayStartAt:1791534600000-i*60000}));
 state.live.replayPosts=[...posts('a'),...posts('b')];state.live.replayPaging=new Map(['a','b'].map(id=>[id,{loaded:true,isLast:true}]));
 channelVideoState.channelId='a';channelVideoState.pages=new Map(['a','b'].map(id=>[id,{loaded:true,isLast:true,posts:posts(id)}]));renderLiveView();syncLoadingUI();scrollTo(0,0);
 },mode);}
// The rest face must be still before it becomes the baseline: under a slow software-WebGL frame rate a
// hover squeeze can still be easing out after the fixed wait.
async function settled(p,selector){await p.waitForFunction(selector=>{const face=document.querySelector(selector)?.querySelector('.control-glass-surface');if(!face)return false;const now=getComputedStyle(face).transform,t=performance.now(),seen=window.__restFace;if(!seen||seen.selector!==selector||seen.transform!==now){window.__restFace={selector,transform:now,at:t};return false;}return t-seen.at>=200;},selector,{timeout:5000,polling:50});}
async function press(p,selector){
 if(native.has(selector)){const button=p.locator(selector).first();await button.scrollIntoViewIfNeeded();await plain(p,selector);await p.waitForTimeout(300);await button.hover();await p.waitForTimeout(250);const before=await button.boundingBox();await p.mouse.down();if(await button.evaluate(e=>e.matches('.card-download,.replay-download,.replay-play,.chat-media-download,.chat-sound-download,.chat-audio-play:not(.small-player-button)'))){await p.waitForFunction(e=>getComputedStyle(e).scale==='0.88',await button.elementHandle());const after=await button.boundingBox();assert.ok(after.width<before.width&&Math.abs(after.x+after.width/2-before.x-before.width/2)<2&&Math.abs(after.y+after.height/2-before.y-before.height/2)<2,'a card button shrinks in place while pressed');}else assert.deepEqual(await button.boundingBox(),before);assert.equal(await button.evaluate(e=>e.classList.contains('glass-pressed')),false);await p.mouse.move(0,0);await p.mouse.up();await plain(p,selector);return;}
 const button=p.locator(selector).first();await button.scrollIntoViewIfNeeded();await p.mouse.move(0,0);await p.waitForTimeout(420);await settled(p,selector);const baseline=await button.evaluate(el=>({background:getComputedStyle(el).backgroundColor,border:getComputedStyle(el).borderColor,shadow:getComputedStyle(el).boxShadow,transform:getComputedStyle(el.querySelector('.control-glass-surface')).transform}));await button.hover();await p.waitForTimeout(230);const before=await button.boundingBox();await p.mouse.down();
 await p.waitForFunction(selector=>document.querySelector(selector)?.classList.contains('glass-pressed'),selector);
 assert.deepEqual(await button.boundingBox(),before,'press never moves the hit box');
 const squeezed=await button.locator('.control-glass-surface').evaluate(e=>getComputedStyle(e).transform);assert.notEqual(squeezed,'none');
 await p.mouse.move(0,0);await p.mouse.up();assert.equal(await button.evaluate(e=>e.classList.contains('glass-pressed')),false);
 await p.waitForFunction(selector=>{
  const el=document.querySelector(selector),x=parseFloat(el?.style.getPropertyValue('--lg-tilt-x')||'0'),y=parseFloat(el?.style.getPropertyValue('--lg-tilt-y')||'0');
  return el&&!el.matches(':hover')&&!el.classList.contains('glass-pressed')&&Math.abs(x)<.1&&Math.abs(y)<.1;
 },selector,{timeout:1500});
 await p.waitForTimeout(420);
 await p.waitForFunction(({selector,baseline})=>{const el=document.querySelector(selector),face=el?.querySelector('.control-glass-surface');if(!face)return false;const c=getComputedStyle(el);return c.backgroundColor===baseline.background&&c.borderColor===baseline.border&&c.boxShadow===baseline.shadow&&getComputedStyle(face).transform===baseline.transform;},{selector,baseline},{timeout:3000});
 const restored=await button.evaluate(el=>({background:getComputedStyle(el).backgroundColor,border:getComputedStyle(el).borderColor,shadow:getComputedStyle(el).boxShadow,transform:getComputedStyle(el.querySelector('.control-glass-surface')).transform}));
 assert.deepEqual(restored,baseline,selector+' restores its full visual state after pointer leave and release');
}
(async()=>{const s=await serve(),b=await chromium.launch(process.env.PUBLIC_SHA?{proxy:{server:process.env.HTTPS_PROXY||process.env.HTTP_PROXY}}:{});
 const url=process.env.PUBLIC_SHA?'https://fffdsaw.github.io/fromm-viewer/?deployment='+process.env.PUBLIC_SHA:s.url;
 const high={newContext:async options=>{const c=await b.newContext({...options,...(out&&options.viewport.width===1440?{recordVideo:{dir:path.join(out,'recording'),size:{width:1440,height:900}}}:{})});await c.addInitScript(()=>{Object.defineProperty(navigator,'deviceMemory',{get:()=>8});Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>8});});return c;}};
 try{
 for(const opt of [{width:1440,height:900},{width:760,height:900},{width:900,height:700,installed:true}]){
  const{page:p,context,errors}=await open(high,url,opt);await p.evaluate(()=>setFilter('image'));await ready(p);await lens(p,'.card-download');assert.equal(await p.locator('.glowme-nav button.active .control-glass-surface').count(),0,'selected navigation stays flat');if(await p.evaluate(()=>document.documentElement.classList.contains('pc-layout'))){
   // PC: the always-open card marks the artist with a filled row, like the current kind: no lens.
   await p.waitForTimeout(300);assert.equal(await p.locator('.room.active>.control-glass-surface').count(),0,'the card artist row stays flat');
  }else{assert.equal(await p.locator('.room.active>.control-glass-surface').count(),0,'collapsed artist has only its outline');await p.evaluate(()=>FrommGlowME.setRailOpen(true));await p.waitForTimeout(300);await lens(p,'.room.active');await p.evaluate(()=>FrommGlowME.setRailOpen(false));await p.waitForTimeout(300);}
  const label=opt.width+(opt.installed?'-standalone':'');await shot(p,label+'-media');
  if(opt.width===1440){
   // Pixel evidence: a real SVG lens bends a diagnostic pattern under the
   // download face; the foreground icon is outside that filter.
   await p.locator('.card-download').first().focus();
   const restore=await p.locator('.media-card .thumb').first().evaluate(e=>{const image=e.querySelector('img'),old={background:e.style.background,opacity:image.style.opacity};e.style.background='repeating-conic-gradient(#173f32 0% 25%,#edf8f0 0% 50%) 0 0 / 8px 8px';image.style.opacity='0';return old;});
   await p.waitForTimeout(300);await p.locator('.card-download').first().evaluate(e=>Promise.all(e.getAnimations().map(a=>a.finished)));const clip=await p.locator('.card-download').first().boundingBox(),beforePixels=await p.screenshot({clip});await p.evaluate(()=>FrommGlassSettings.set({refraction:80,chromatic:100},{immediate:true,persist:false}));await p.waitForTimeout(250);assert.ok(beforePixels.equals(await p.screenshot({clip})),'native download pixels ignore refraction settings');await p.evaluate(()=>FrommGlassSettings.reset());
   await p.locator('.media-card .thumb').first().evaluate((e,old)=>{e.style.background=old.background;e.querySelector('img').style.opacity=old.opacity},restore);
  }
  // From the first frame of width motion the rail keeps one steady face: the shared
  // colorless glass layer with glass on (white frost between the page and photo
  // levels, never tinted), otherwise its solid mint fill.
  const expanding=await p.evaluate(async()=>{
   const sidebar=document.querySelector('#sidebar'),rows=[],glass=document.documentElement.classList.contains('glass-light');
   FrommGlowME.setRailOpen(true);
   const start=performance.now();
   await new Promise(resolve=>{function frame(t){const css=getComputedStyle(sidebar),pane=getComputedStyle(sidebar,'::before');rows.push({glass,fill:css.backgroundColor,filter:css.backdropFilter,face:pane.backgroundColor,paneFilter:pane.backdropFilter,width:sidebar.clientWidth});t-start<400?requestAnimationFrame(frame):resolve()}requestAnimationFrame(frame)});
   return rows;
  });
  assert.ok(expanding.length>5);
  // PC: the card is always open, so its width never moves; elsewhere it widens.
  if(await p.evaluate(()=>document.documentElement.classList.contains('pc-layout')))assert.equal(new Set(expanding.map(x=>x.width)).size,1,'the PC card keeps its width');
  else assert.ok(new Set(expanding.map(x=>x.width)).size>1);
  // Colorless white at 72% (one strength over page and photos); mid-transition values are reported in oklab.
  const frost=face=>{const srgb=/^color\(srgb 1 1 1 \/ ([\d.]+)\)$/.exec(face),lab=/^oklab\(([\d.]+) (-?[\d.e-]+) (-?[\d.e-]+) \/ ([\d.]+)\)$/.exec(face);
   const alpha=srgb?+srgb[1]:lab&&+lab[1]>.999&&Math.abs(+lab[2])<.001&&Math.abs(+lab[3])<.001?+lab[4]:NaN;return Math.abs(alpha-.72)<.005;};
  assert.ok(expanding.every(x=>x.glass?x.fill==='rgba(0, 0, 0, 0)'&&x.filter==='none'&&x.paneFilter==='blur(20px)'&&frost(x.face):x.fill==='rgb(224, 241, 233)'&&x.filter==='none'),'rail keeps one steady face while the selection lens moves');
  await p.locator('[data-glow-nav="sound"]').hover();await p.waitForFunction(()=>document.querySelector('.glowme-nav').classList.contains('rail-pointer-tracking'));await lens(p,'.rail-pointer-light');
  const light=await p.locator('.rail-pointer-light').boundingBox(),row=await p.locator('[data-glow-nav="sound"]').boundingBox();assert.ok(Math.abs((light.y+light.height/2)-(row.y+row.height/2))<1,'lens centred on the row (PC: an artist row high)');await shot(p,label+'-sidebar');
  for(const key of ['media','image','sound','vote','all','video'])await p.locator(`[data-glow-nav="${key}"]`).hover();assert.equal(await p.locator('.rail-pointer-light').count(),1,'one cursor drop, no trails');
  await p.mouse.move(opt.width-30,350);await p.waitForFunction(()=>!document.querySelector('.glowme-nav').classList.contains('rail-pointer-tracking'));await p.evaluate(()=>FrommGlowME.setRailOpen(false));await p.waitForTimeout(240);
  await press(p,'.card-download');
  if(opt.width===1440){
   await p.evaluate(()=>{
    const original=fetchMediaBlob;
    fetchMediaBlob=async (media,progress)=>{
     fetchMediaBlob=original;
     await new Promise(resolve=>{window.measureDownloadFixture=resolve;});
     progress(.46);
     await new Promise(resolve=>{window.finishDownloadFixture=resolve;});
     return original(media,progress);
    };
   });
  }
  // With folder access an artist's ↓ follows the folder save (lightbox-browse covers it); this checks the browser download.
  await p.evaluate(()=>{window.__folderPicker=window.showDirectoryPicker;delete window.showDirectoryPicker;});
  const dl=p.waitForEvent('download');dl.catch(()=>{});await p.locator('.card-download').first().focus();await p.keyboard.press('Enter');
  if(opt.width===1440){
   const button=p.locator('.card-download').first();
   const ring=button.locator('.download-feedback-ring');
   await ring.waitFor({state:'visible'});
   const samples=await ring.evaluate(async e=>{
    const animation=e.getAnimations()[0];
    animation.pause();
    await animation.ready;
    const center=new DOMPoint(e.cx.baseVal.value,e.cy.baseVal.value);
    const expected=center.matrixTransform(e.ownerSVGElement.getScreenCTM());
    const start=new DOMPoint(center.x+e.r.baseVal.value,center.y);
    return [0,250,500,750].map(time=>{
     animation.currentTime=time;
     const matrix=e.getScreenCTM();
     const observed=center.matrixTransform(matrix),tip=start.matrixTransform(matrix);
     return {offset:Math.hypot(observed.x-expected.x,observed.y-expected.y),x:tip.x-expected.x,y:tip.y-expected.y};
    });
   });
   assert.ok(samples.every(sample=>sample.offset<.1),'the loading arc stays centered at every quarter turn');
   assert.ok(samples[0].y<0&&samples[1].x>0&&samples[2].y>0&&samples[3].x<0,'the arc rotates clockwise from 12 o’clock');
   await p.evaluate(()=>window.measureDownloadFixture());
   await p.waitForFunction(()=>document.querySelector('.card-download').style.getPropertyValue('--download-remaining')==='54');
   assert.equal(await button.locator('.control-glass-surface').count(),0);await plain(p,'.card-download');
   assert.equal(await p.locator('.card-download-panel').count(),0);
   await p.evaluate(()=>window.finishDownloadFixture());
  }
  assert.ok(fs.statSync(await(await dl).path()).size>0,'original download returns fixture bytes');await p.evaluate(()=>{if(window.__folderPicker)window.showDirectoryPicker=window.__folderPicker;});
  assert.equal(await p.locator('.card-download .download-feedback-check').first().isVisible(),false,'browser handoff is not a confirmed save');
  await p.evaluate(()=>scrollTo(0,900));await p.locator('#scrollTopBtn.visible').waitFor();await lens(p,'#scrollTopBtn');await press(p,'#scrollTopBtn');await p.locator('#scrollTopBtn').click();await p.waitForFunction(()=>scrollY<2);
  for(const mode of ['replay','channel']){
   await collection(p,mode);await lens(p,'.replay-download');await lens(p,'.replay-play');const box=await p.locator('.replay-card').first().evaluate(e=>[e.offsetLeft,e.offsetTop,e.offsetWidth,e.offsetHeight]);
   if(opt.width===1440){
    await p.evaluate(()=>{
     const original={createReplayDownloadSink,fetchReplayPostDetail,fetchChannelVideoDetail,downloadReplayStream};
     createReplayDownloadSink=async()=>({writable:{}});
     fetchReplayPostDetail=fetchChannelVideoDetail=async()=>({_streamUrl:'https://fixture.test/stream.m3u8'});
     downloadReplayStream=async (_url,_sink,progress)=>{
      progress(2,4);
      await new Promise(resolve=>{window.finishDownloadFixture=resolve;});
      progress(4,4);
      ({createReplayDownloadSink,fetchReplayPostDetail,fetchChannelVideoDetail,downloadReplayStream}=original);
     };
    });
    const button=p.locator('.replay-download').first();
    await button.click();
    await button.locator('.download-feedback-ring').waitFor({state:'visible'});
    assert.match(await button.getAttribute('title'),/50%/);
    assert.equal(await p.locator('.replay-download-progress').count(),0);
    await p.evaluate(()=>window.finishDownloadFixture());
    await button.locator('.download-feedback-check').waitFor({state:'visible'});
    assert.equal(await button.locator('.download-feedback-ring').isVisible(),false);
   }
   await press(p,'.replay-play');await p.evaluate(()=>scrollTo(0,0));await p.evaluate(()=>{const q=downloadSelectionScope();chooseDownloadItem(q.kind,q.items[0]);});await p.locator('#selectAllBtn').click();assert.equal(await p.locator('#saveSelectedBtn').isEnabled(),true);await p.locator('#clearSelectionBtn').click();assert.equal(await p.locator('#saveSelectedBtn').isDisabled(),true);assert.deepEqual(await p.locator('.replay-card').first().evaluate(e=>[e.offsetLeft,e.offsetTop,e.offsetWidth,e.offsetHeight]),box,'selection does not move the list');
   await shot(p,label+'-'+mode);await p.evaluate(()=>scrollTo(0,650));await p.waitForTimeout(220);assert.equal((await p.locator('.viewer-header').boundingBox()).y,12);assert.ok(await p.locator('.replay-download').count()>0);assert.equal(await p.locator('.replay-download.glass-control').count(),0);await shot(p,label+'-'+mode+'-scrolled');
  }
  await p.evaluate(()=>{state.filter='all';syncLiveToolbarControls();render();scrollTo(0,0)});const photo=p.locator('.media-wrap img').first();await photo.scrollIntoViewIfNeeded();await lens(p,'.chat-media-download');assert.equal(await p.locator('.batch-selection-tools').isVisible(),false);await shot(p,label+'-chat');
  // Pointer leave must settle the decorative hover expansion before checking
  // the resting lens footprint; press() separately verifies the hover/press pose.
  await p.mouse.move(opt.width-3,opt.height-3);
  await p.waitForFunction(()=>[...document.querySelectorAll('.glass-control')].every(el=>{const a=el.getBoundingClientRect(),b=el.querySelector('.control-glass-surface').getBoundingClientRect();return b.width<=a.width+1&&b.height<=a.height+1;}),null,{timeout:1500});
  const surfaces=await p.locator('.glass-control').evaluateAll(es=>es.map(e=>{const a=e.getBoundingClientRect(),b=e.querySelector('.control-glass-surface').getBoundingClientRect();return b.width<=a.width+1&&b.height<=a.height+1;}));assert.ok(surfaces.every(Boolean),'each lens fits only its own control');
  // Text/icons remain unfiltered even with a pane lens and nested button lens.
  assert.equal(await p.locator('#artistTitle').evaluate(e=>getComputedStyle(e).filter),'none');assert.equal(await p.locator('.glowme-nav button').first().evaluate(e=>getComputedStyle(e).filter),'none');
  // Voice controls use the same real LiquidGlass engine as the other small controls.
  await p.evaluate(()=>{
   const host=document.createElement('div');host.className='msg';host.style.cssText='position:fixed;left:360px;top:360px;z-index:1500';
   host.innerHTML='<div class="bubble chat-sound-bubble"><div class="chat-audio-controls"><button class="chat-audio-play" type="button" aria-label="음성 재생"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg></button></div><div class="media-actions"><a class="chat-sound-download" href="#" aria-label="음성 다운로드"><span class="download-feedback-icon"></span></a></div></div>';
   document.body.append(host);window.chatGlassFixture=host;
  });
  for(const selector of ['.chat-audio-play','.chat-sound-download']){
   await lens(p,selector);
   const target=p.locator(selector).first();
   await plain(p,selector);
   await press(p,selector);
  }
  if(opt.width===1440){
   await p.evaluate(()=>{
    // PC header: login time and logout moved to the rail foot; refresh stays a header droplet.
    const token=document.querySelector('#tokenLifeWrap');token.style.display='inline-flex';token.querySelector('#tokenLifeText').textContent='24:00';
    document.querySelector('#scanBtn').disabled=false;
    document.querySelector('#logoutMiniBtn').style.display='inline-flex';
    const nav=document.querySelector('#chatMatchNav');
    const ids=[nav,...nav.querySelectorAll('[id]')].map(el=>[el,el.id]),fixture=nav.cloneNode(true);
    window.chatMatchGlassFixture={nav,fixture,ids,parent:nav.parentElement,next:nav.nextSibling,hidden:nav.hidden,style:nav.getAttribute('style'),query:state.chatQuery,messages:state.chatMessages,matchKey:state.chatMatchKey,onlyMyReplies:state.onlyMyReplies};
    // Exercise the production selectors on a visible clone while the app keeps
    // its normal hidden search/reply-navigation instance in its own container.
    for(const [el] of ids)el.removeAttribute('id');document.body.append(fixture);fixture.hidden=false;fixture.style.cssText='display:flex;position:fixed;right:24px;top:118px;z-index:1600';
    state.onlyMyReplies=false;state.chatQuery='glass-control-fixture';state.chatMessages=[0,1,2].map(i=>({messageId:'glass-match-'+i,type:'text',content:'glass-control-fixture'}));state.chatMatchKey='glass-match-1';chatMatchCache=null;syncChatMatchControls();
   });
   for(const selector of ['#scanBtn','#chatMatchPrev','#chatMatchNext']){
    await lens(p,selector);
    const target=p.locator(selector).first();
    if(native.has(selector)){await plain(p,selector);continue;}
    assert.equal(await target.getAttribute('data-control-optics'),'engine',selector+' receives the real bounded Meapri engine');
    const displacement=await target.locator('.control-glass-surface').evaluate(face=>{
     const id=/url\(["']?#([^"')]+)/.exec(face.style.backdropFilter)?.[1];
     return Number(document.querySelector('#'+id+' feDisplacementMap')?.getAttribute('scale')||0);
    });
    assert.ok(displacement>0,selector+' refracts with its LiquidGlass face');
    if(selector.startsWith('#chatMatch')){
     // PC (user choice, 2026-12-07): search arrows wear the scroll-to-top glass: a clear base, and the
     // clear surface steps aside once the lens owns the button.
     await p.waitForFunction(selector=>document.querySelector(selector+'>.fixed-glass-surface'),selector);
     assert.deepEqual(await target.evaluate(el=>[getComputedStyle(el).backgroundColor,[...el.querySelectorAll(':scope>.fixed-glass-surface')].map(s=>getComputedStyle(s).display)]),['rgba(0, 0, 0, 0)',['none']],selector+' matches scroll-to-top');
     await press(p,selector);
    }
   }
   for(const selector of ['#tokenLifeWrap','#logoutMiniBtn'])assert.equal(await p.locator(selector).isVisible(),false,selector+' stays out of the PC header');
   await p.evaluate(()=>FrommGlowME.setRailOpen(true));await p.waitForTimeout(260);
   for(const selector of ['#sidebar .rail-logout','#sidebar .rail-foot #glassSettingsBtn'])assert.equal(await p.locator(selector+' .control-glass-surface:visible').count(),0,selector+' is a plain rail row');
   const token=p.locator('#sidebar .rail-token');assert.equal(await token.locator('.rail-token-text').textContent(),'24:00','rail foot mirrors the countdown');await token.hover();await p.mouse.down();
   assert.equal(await token.evaluate(el=>el.classList.contains('glass-pressed')),false,'the non-button token indicator never enters the pressed state');
   await p.mouse.move(opt.width-3,opt.height-3);await p.mouse.up();
   await p.evaluate(()=>{const saved=window.chatMatchGlassFixture;if(saved){saved.fixture.remove();for(const [el,id]of saved.ids)el.id=id;state.chatQuery=saved.query;state.chatMessages=saved.messages;state.chatMatchKey=saved.matchKey;state.onlyMyReplies=saved.onlyMyReplies;chatMatchCache=null;if(saved.parent?.isConnected)saved.parent.insertBefore(saved.nav,saved.next?.parentElement===saved.parent?saved.next:null);saved.nav.hidden=saved.hidden;if(saved.style===null)saved.nav.removeAttribute('style');else saved.nav.setAttribute('style',saved.style);syncChatMatchControls();}delete window.chatMatchGlassFixture;});
  }
  await p.evaluate(()=>window.chatGlassFixture.remove());
  await p.waitForFunction(()=>!document.querySelector('.chat-audio-play .control-glass-surface')&&!document.querySelector('.chat-sound-download .control-glass-surface'));
  for(let i=0;i<8;i++)await p.evaluate(async i=>{await setFilter(i%2?'image':'all');FrommGlowME.setRailOpen(i%2===0);},i);
  await p.waitForTimeout(500);const count=await p.evaluate(()=>FrommControlGlass.snapshot);assert.ok(count.limit===null&&count.live<=count.count);assert.ok(count.interactive<=count.live,'spatial interactions share the bounded control budget');assert.equal(count.builds-count.disposed,count.live,'no orphaned engines after rapid changes');
  await p.emulateMedia({reducedMotion:'reduce'});await p.waitForFunction(()=>FrommControlGlass.snapshot.live===0);await p.locator('#sortBtn').hover();await p.mouse.down();assert.equal(await p.locator('#sortBtn .control-glass-surface').count(),0);await plain(p,'#sortBtn');await p.mouse.move(500,400);await p.mouse.up();await p.emulateMedia({reducedMotion:'no-preference'});await ready(p);
  await p.evaluate(()=>showLoginGate());await p.waitForFunction(()=>FrommControlGlass.snapshot.live===0&&FrommControlGlass.snapshot.count===0);assert.equal(await p.locator('.control-glass-surface').count(),0);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert.deepEqual(errors,[]);await context.close();console.log(label+': steady rail face through expansion, rail drops/trails, real download, press with fixed hit boxes, Replay/Channel/chat/sticky, lifecycle/reduced motion PASS');
 }
 const noObserver={newContext:async options=>{const c=await high.newContext(options);await c.addInitScript(()=>{delete window.IntersectionObserver;});return c;}};
 const unsupported=await open(noObserver,url);await unsupported.page.evaluate(()=>setFilter('image'));await unsupported.page.waitForTimeout(160);assert.equal(await unsupported.page.evaluate(()=>FrommControlGlass.snapshot.live),0);assert.equal(await unsupported.page.locator('.control-glass-surface').count(),0);await unsupported.page.locator('.media-card').first().click({position:{x:30,y:30}});await unsupported.page.waitForFunction(()=>state.selected.size===1);assert.equal(await unsupported.page.locator('#saveSelectedBtn').isEnabled(),true);assert.deepEqual(unsupported.errors,[]);await unsupported.context.close();console.log('No IntersectionObserver: original controls and selection remain usable, no engine/exception PASS');
 const mobile=await open(high,url,{width:390,height:844});await mobile.page.evaluate(()=>setFilter('image'));await mobile.page.waitForTimeout(120);assert.equal(await mobile.page.locator('.control-glass-surface').count(),0);assert.equal(await mobile.page.evaluate(()=>FrommControlGlass.snapshot.live),0);assert.equal(await mobile.page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert.deepEqual(mobile.errors,[]);await mobile.context.close();console.log('390 touch: PC control material absent, original layout intact PASS');
 }finally{await b.close();await s.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
