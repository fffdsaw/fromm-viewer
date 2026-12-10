'use strict';
// Actual pointer/touch event order and MP4 playback, using the production controls.
// No Fromm API, account, credentials or remote media.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const checkControlsFade=require('./helpers/player-controls-fade.cjs');
const root=path.resolve(__dirname,'..'),temp=fs.mkdtempSync(path.join(os.tmpdir(),'fromm-menu-'));
execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','testsrc2=size=640x360:rate=12','-t','12','-c:v','libx264','-preset','ultrafast','-threads','1','-pix_fmt','yuv420p','-movflags','+faststart',path.join(temp,'fixture.mp4')]);
const media=fs.readFileSync(path.join(temp,'fixture.mp4'));
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  for(const viewport of [{width:1440,height:900},{width:390,height:844},{width:844,height:390}])for(const kind of ['replay','channel']){
   if(process.env.PLAYER_KIND&&kind!==process.env.PLAYER_KIND)continue;
   if(process.env.PLAYER_VIEWPORT&&viewport.width!==Number(process.env.PLAYER_VIEWPORT))continue;
   const mobile=viewport.width<700||viewport.height<500;
   const context=await browser.newContext({viewport,isMobile:mobile,hasTouch:mobile}),page=await context.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   if(viewport.width===844)await page.addInitScript(()=>{Object.defineProperty(HTMLElement.prototype,'showPopover',{configurable:true,value:undefined});});
   await page.route('**/*',route=>{
    const u=new URL(route.request().url());if(u.hostname!=='viewer.test')return route.abort();
    if(u.pathname==='/fixture.mp4')return route.fulfill({body:media,contentType:'video/mp4'});
    return route.fulfill({body:fs.readFileSync(path.join(root,u.pathname.endsWith('.js')?require('./helpers/asset-path.cjs')(u.pathname):'index.html')),contentType:u.pathname.endsWith('.js')?'text/javascript':'text/html'});
   });
   await require('./helpers/shell-assets.cjs')(page); await page.goto('https://viewer.test/');
   await page.evaluate(({kind,height})=>{
    hideLoginGate();const timeline=document.querySelector('#timeline');timeline.style.width='calc(100vw - 64px)';
    timeline.innerHTML=`<div class="${kind==='replay'?'replay-player-page':'channel-player'}" style="width:100%;flex:none"><div class="${kind==='replay'?'replay-page-stage':'channel-player-stage'}" style="flex:none;height:${Math.max(160,height-260)}px"><video id="menuTestVideo" muted playsinline loop src="/fixture.mp4"></video></div></div>`;
    const video=document.querySelector('video#menuTestVideo');video.muted=true;
    const player={kind,video,owner:window,variants:[{width:640,height:360,bandwidth:1000000}],selectedIndex:0};
    window.menuControlsCleanup=installModernVideoControls(player);updateVideoQualityUi(player,'',{loading:false});
   },{kind,height:viewport.height});
   const video=page.locator('#menuTestVideo'),settings=page.locator('.mvc-settings'),summary=settings.locator('summary');
   await video.evaluate(async v=>{await v.play();});await page.waitForFunction(()=>document.querySelector('#menuTestVideo').readyState>=2);
   if(!mobile){
    // PC: the settings button is a gear that turns while its menu opens and back when it closes.
    assert.match(await summary.locator('svg path').getAttribute('d'),/^M12\.22 2h/,'settings shows a gear');
    const turn=()=>page.waitForFunction(()=>{const svg=document.querySelector('.mvc-settings>summary svg');return !svg.getAnimations().length;}).then(()=>summary.locator('svg').evaluate(svg=>getComputedStyle(svg).transform));
    await summary.click();assert.match(await turn(),/^matrix\((0|6\.\d+e-17), 1, -1, (0|6\.\d+e-17), 0, 0\)$/,'the gear turns a quarter while the menu opens');
    await summary.click();assert.equal(await turn(),'none','and turns back when it closes');
    // A video that ends a little before its reported duration (streams) still fills the bar to the end,
    // also when that length is not a whole number of tenths (the bar used to stop on the last 0.1s step).
    await video.evaluate(v=>{const real=v.duration;v.loop=false;Object.defineProperty(v,'duration',{configurable:true,get:()=>real+.437});v.playbackRate=8;});
    await page.waitForFunction(()=>document.querySelector('#menuTestVideo').ended,null,{timeout:15000});
    assert.deepEqual(await page.locator('.mvc-seek').evaluate(s=>[s.value===s.max,s.style.getPropertyValue('--played')]),[true,'100%'],'the finished video shows a full bar');
    await video.evaluate(async v=>{delete v.duration;v.loop=true;v.playbackRate=1;v.currentTime=0;await v.play();});
   }
   const volumeSelector=viewport.width<700?'.mvc-volume-extra':'.mvc-volume';
   if(viewport.width<700)await summary.click();
   for(const theme of ['glow','sky','classic','lavender']){
    await page.evaluate(t=>FrommThemes.set(t),theme);
    const range=page.locator(volumeSelector);await range.evaluate(el=>{el.value='0.4';el.dispatchEvent(new Event('input',{bubbles:true}));});
    assert.ok(Math.abs(await video.evaluate(v=>v.volume)-.4)<.01,'volume input controls decoded video');
    // The fill follows the asynchronous media volumechange task, not the input event itself.
    await range.evaluate(el=>new Promise(resolve=>{const end=Date.now()+2000,done=()=>el.style.getPropertyValue('--volume')==='40%'||Date.now()>end?resolve():requestAnimationFrame(done);done();}));
    assert.equal(await range.evaluate(el=>el.style.getPropertyValue('--volume')),'40%');
    await range.focus();await page.waitForFunction(()=>Number(getComputedStyle(document.querySelector('.modern-video-controls')).opacity)>=.999);
    const rect=await range.boundingBox(),png=(await page.screenshot()).toString('base64'),expected=({glow:[22,123,101],sky:[34,107,158],classic:[255,91,115],lavender:[117,81,152]})[theme];
    const painted=await page.evaluate(async({png,expected,rect})=>{const image=new Image();image.src='data:image/png;base64,'+png;await image.decode();const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);const data=ctx.getImageData(Math.round(rect.x),Math.round(rect.y),Math.floor(rect.width),Math.floor(rect.height)).data;let count=0;for(let i=0;i<data.length;i+=4)if(expected.every((v,j)=>Math.abs(data[i+j]-v)<12))count++;return count;},{png,expected,rect});assert.ok(painted>8,theme+' paints the actual themed volume track '+JSON.stringify(await range.evaluate(el=>({rect:el.getBoundingClientRect().toJSON(),fill:el.style.getPropertyValue('--volume'),theme:FrommThemes.value,accent:getComputedStyle(el).getPropertyValue('--theme-accent'),stage:el.closest('.modern-video-controls').className}))));
   }
   await page.locator(volumeSelector).evaluate(el=>el.blur());
   if(viewport.width<700)await summary.click();
   await page.evaluate(()=>FrommThemes.set('glow'));
   if(viewport.width===1440||viewport.width===844){
    await checkControlsFade(page,page.locator('.modern-video-controls'),video.locator('..'),{touch:viewport.width===844,cancelTouch:kind==='channel',resetPlayback:async()=>{await video.evaluate(async v=>{v.currentTime=0;await v.play();});}});
    console.log(`${kind} ${viewport.width}: real fade, interaction hold/release and reduced motion PASS`);
   }
   const exposedVideoPoint=()=>video.evaluate(v=>{
     const r=v.getBoundingClientRect();
     for(const fy of [.05,.2,.5,.8])for(const fx of [.05,.5,.9]){
      const x=r.x+r.width*fx,y=r.y+r.height*fy;
      if(x>=0&&y>=0&&x<innerWidth&&y<innerHeight&&document.elementFromPoint(x,y)===v)return {x,y};
     }
     throw new Error('No exposed video point: '+JSON.stringify({video:r.toJSON(),stage:v.closest('.modern-video-stage').getBoundingClientRect().toJSON(),parent:v.parentElement.parentElement.getBoundingClientRect().toJSON(),viewport:[innerWidth,innerHeight],top:document.elementFromPoint(r.x+r.width/2,Math.max(0,r.y+10))?.className}));
    });
   // The short landscape fixture can leave the video's centre behind the sticky
   // header. Use an actually exposed point for hover as well as clicks.
   const hoverVideo=async()=>{const point=await exposedVideoPoint();await page.mouse.move(point.x,point.y);};
   const hitVideo=async()=>{
    const point=await exposedVideoPoint();
    if(mobile)await page.touchscreen.tap(point.x,point.y);else await page.mouse.click(point.x,point.y);
   };
   const dismiss=async paused=>{
    await video.evaluate(async(v,paused)=>{if(paused)v.pause();else await v.play();},paused);
    await hoverVideo();await summary.click();assert.equal(await settings.evaluate(el=>el.open),true);
    await hitVideo();assert.equal(await settings.evaluate(el=>el.open),false,'surface click dismisses settings');
    assert.equal(await video.evaluate(v=>v.paused),paused,'dismissing the menu must preserve playback state');
   };
   await dismiss(false);await dismiss(true);
   await hitVideo();assert.equal(await video.evaluate(v=>v.paused),false,'a later ordinary click still plays');
   await hitVideo();assert.equal(await video.evaluate(v=>v.paused),true,'ordinary surface click still pauses');
   await hoverVideo();await summary.click();await page.locator('[data-mvc="right"]').click();await hitVideo();
   assert.equal(await video.evaluate(v=>v.paused),true,'rotated surface dismissal keeps paused state');
   assert.equal(await video.evaluate(v=>v.closest('.modern-video-stage').style.getPropertyValue('--mvc-video-angle')),'90deg');
   await summary.click();await page.mouse.click(1,1);assert.equal(await settings.evaluate(el=>el.open),false,'outside-player click still dismisses');
   await summary.click();await page.keyboard.press('Escape');assert.equal(await settings.evaluate(el=>el.open),false);
   await summary.click();
   await page.waitForFunction(()=>{const popup=document.querySelector('.mvc-popover'),row=document.querySelector('.mvc-row');return popup.getBoundingClientRect().bottom<=row.getBoundingClientRect().top-6;});
   await page.locator('[data-mvc="play"]').click();
   assert.equal(await video.evaluate(v=>v.paused),false,'the explicit play button still acts while dismissing settings');
   assert.equal(await settings.evaluate(el=>el.open),false);
   if(viewport.width===1440){
    await page.locator('[data-mvc="full"]').click();await page.waitForFunction(()=>!!document.fullscreenElement);
    await dismiss(false);await dismiss(true);
    await video.evaluate(async el=>{el.currentTime=0;await el.play();});await hoverVideo();await page.mouse.move(1,1);
    await page.waitForFunction(()=>document.querySelector('.modern-video-controls').classList.contains('mvc-hidden'));
    assert.equal(await video.evaluate(el=>getComputedStyle(el).cursor),'none','fullscreen idle hides the cursor with the controls');
    await hoverVideo();await page.waitForFunction(()=>!document.querySelector('.modern-video-controls').classList.contains('mvc-hidden'));assert.notEqual(await video.evaluate(el=>getComputedStyle(el).cursor),'none','moving restores the fullscreen cursor');
    await video.evaluate(el=>el.pause());assert.notEqual(await video.evaluate(el=>getComputedStyle(el).cursor),'none','paused playback keeps cursor available');
    await page.locator('[data-mvc="full"]').click();await page.waitForFunction(()=>!document.fullscreenElement);
   }
   await page.evaluate(()=>window.menuControlsCleanup());assert.equal(await page.locator('.modern-video-controls').count(),0);
   assert.deepEqual(errors,[]);console.log(`${kind} ${viewport.width}x${viewport.height}: playing/paused dismissal, normal clicks, rotation, Escape and cleanup PASS`);
   await context.close();
  }
 }finally{await browser.close();fs.rmSync(temp,{recursive:true,force:true});}
})().catch(error=>{console.error(error);process.exitCode=1;});
