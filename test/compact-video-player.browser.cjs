'use strict';
// Real local MP4 fixtures exercise the lazy compact controls used by the
// conversation and media gallery. This does not call the Fromm service.
const {chromium}=require('playwright');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {serve,open}=require('./helpers/phase3-fixture.cjs');
const fixtureDir=fs.mkdtempSync(path.join(os.tmpdir(),'fromm-compact-player-'));
const fixture=path.join(fixtureDir,'compact.mp4');
(async()=>{
 execFileSync(process.env.FFMPEG_PATH||'ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','testsrc2=size=320x180:rate=12','-t','12','-c:v','libx264','-pix_fmt','yuv420p','-movflags','+faststart',fixture]);
 const server=await serve(),browser=await chromium.launch({headless:true});
 try{
  const high={newContext:async options=>{const c=await browser.newContext(options);await c.addInitScript(()=>{Object.defineProperty(navigator,'deviceMemory',{get:()=>8});Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>8});});return c;}};
  const {page,context,errors}=await open(high,server.url,{width:1440,height:900});
  await page.route('**/compact.mp4',route=>route.fulfill({contentType:'video/mp4',body:fs.readFileSync(fixture)}));
  const wav=Buffer.alloc(384044);wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(8000,24);wav.writeUInt32LE(16000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(wav.length-44,40);
  await page.route('**/compact.wav',route=>{
   const range=/bytes=(\d+)-(\d*)/.exec(route.request().headers().range||''),start=range?Number(range[1]):0,end=range&&range[2]?Math.min(wav.length-1,Number(range[2])):wav.length-1;
   return route.fulfill({status:range?206:200,contentType:'audio/wav',headers:{'accept-ranges':'bytes',...(range?{'content-range':`bytes ${start}-${end}/${wav.length}`}:{})},body:wav.subarray(start,end+1)});
  });
  await page.evaluate(()=>{
   const timeline=document.querySelector('#timeline'),source='https://fixture.test/compact.mp4';
   const gallery=renderMediaCard({messageId:'compact-gallery',type:'video',content:source,createdAt:1791534600000});
   timeline.prepend(gallery);
   timeline.prepend(renderMediaCard({messageId:'compact-audio',type:'sound',content:'https://fixture.test/compact.wav',createdAt:1791534599000}));
   const spacer=document.createElement('div');spacer.style.height='1800px';timeline.append(spacer);
   const chat=renderMessage({messageId:'compact-chat',type:'video',content:source,userType:'star',createdAt:1791534601000});
   timeline.append(chat);scrollTo(0,0);
  });
  const gallery=page.locator('.media-card[data-message-id="compact-gallery"] video');
  const audio=page.locator('.media-card[data-message-id="compact-audio"]');
  const chat=page.locator('#timeline .msg[data-message-id="compact-chat"] video');
  await page.waitForFunction(()=>document.querySelector('.media-card[data-message-id="compact-gallery"] .mvc-compact-controls'));
  const audioElement=audio.locator('audio'),audioUI=audio.locator('.small-player');
  assert.equal(await audioElement.evaluate(el=>!el.controls&&el.hidden),true,'gallery uses the approved shared compact controls');
  assert.equal(await audio.locator('.audio-icon').isVisible(),true,'gallery retains the waveform cover');
  assert.equal(await audio.locator('.card-download').count(),1,'gallery download remains available');
  await audioUI.locator('[data-small="play"]').click();
  await page.waitForFunction(()=>{const player=document.querySelector('.media-card[data-message-id="compact-audio"] audio');return !player.paused&&player.currentTime>0;});
  await audioUI.locator('[data-small="play"]').click();
  assert.equal(await audioElement.evaluate(el=>el.paused),true,'shared audio toggle pauses decoded audio');
  await audioUI.locator('.small-player-seek').fill('3');
  assert.ok(Math.abs(await audioElement.evaluate(el=>el.currentTime)-3)<.2,'gallery audio remains seekable');
  await audioUI.locator('[data-small="sound"]').hover();
  await audioUI.locator('.small-player-level').fill('0.4');
  assert.ok(Math.abs(await audioElement.evaluate(el=>el.volume)-.4)<.01);
  await audioUI.locator('[data-small="sound"]').press('m');
  assert.equal(await audioElement.evaluate(el=>el.muted),true,'M keeps audio muting available');
  assert.equal(await gallery.evaluate(video=>video.controls),false,'gallery video uses common compact controls');
  assert.equal(await chat.evaluate(video=>video.controls),true,'offscreen chat video remains native and lazy');
  assert.equal(await page.locator('.mvc-compact-controls .mvc-pip,.mvc-compact-controls .mvc-settings').count(),0,'compact player omits settings and PiP');
  assert.equal(await page.locator('.mvc-compact-controls [data-compact="play"]').getAttribute('aria-label'),'재생');
  await page.locator('.mvc-compact-controls [data-compact="play"]').focus();
  await page.waitForTimeout(200);assert.equal(await page.locator('.mvc-compact-controls .control-glass-surface,.mvc-compact-controls .fixed-glass-surface').count(),0,'icon-only compact controls never mount adjustable or fixed optics');
  await page.locator('.mvc-compact-controls [data-compact="play"]').click();
  await page.waitForFunction(()=>{const video=document.querySelector('.media-card[data-message-id="compact-gallery"] video');return video.currentTime>.35;});
  await page.locator('.mvc-compact-controls .mvc-seek').evaluate(input=>{input.value='2';input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));});
  await page.waitForFunction(()=>document.querySelector('.media-card[data-message-id="compact-gallery"] video').currentTime>1.8);
  await page.locator('.mvc-compact-controls [data-compact="sound"]').hover();
  await page.locator('.mvc-compact-controls [data-compact="sound"]').press('m');
  assert.equal(await gallery.evaluate(video=>video.muted),true,'M keeps video muting available');
  await page.locator('.mvc-compact-controls .mvc-volume').evaluate(input=>{input.value='.35';input.dispatchEvent(new Event('input',{bubbles:true}));});
  assert.ok(Math.abs(await gallery.evaluate(video=>video.volume)-.35)<.02,'volume slider updates the video');
  assert.equal(await gallery.evaluate(video=>video.muted),false,'volume adjustment restores sound');
  assert.equal(await page.locator('.mvc-compact-controls .control-glass-surface').count(),0,'timeupdates/seek/volume keep the compact controls free of optics');
  // The vertical level fills from the bottom up to the volume only; above it the track keeps the rest colour
  // (the big players' horizontal theme fill used to paint the whole track).
  const level=page.locator('.mvc-compact-controls .small-player-level');await level.waitFor({state:'visible'});
  const [above,below]=await page.evaluate(async png=>{const image=await createImageBitmap(await (await fetch('data:image/png;base64,'+png)).blob()),canvas=new OffscreenCanvas(image.width,image.height),ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);
   const px=y=>[...ctx.getImageData(Math.floor(image.width/2),Math.floor(y*image.height),1,1).data].slice(0,3).join(',');return [px(.1),px(.9)];},(await level.screenshot()).toString('base64'));
  assert.notEqual(above,below,'the level is not filled above the current volume');
  // A finished card video rewinds: the bar and time return to 0:00 (as gallery audio does), also for a
  // stream that ends a little before its reported duration.
  await gallery.evaluate(video=>{const real=video.duration;Object.defineProperty(video,'duration',{configurable:true,get:()=>real+.437});video.muted=true;video.playbackRate=8;return video.play();});
  await page.waitForFunction(()=>{const video=document.querySelector('.media-card[data-message-id="compact-gallery"] video');return video.paused&&video.currentTime===0;},null,{timeout:10000});
  assert.deepEqual(await page.locator('.mvc-compact-controls').evaluate(c=>{const seek=c.querySelector('.mvc-seek');return [Number(seek.value),seek.style.getPropertyValue('--played'),c.querySelector('.mvc-time').textContent.split(' / ')[0]];}),[0,'0%','0:00'],'the finished video returns to 0:00');
  // Playing again starts from the beginning with the bar back at the start; the steps below continue with it playing.
  await gallery.evaluate(video=>{delete video.duration;video.playbackRate=1;video.muted=false;return video.play();});
  await page.waitForFunction(()=>{const seek=document.querySelector('.mvc-compact-controls .mvc-seek');return parseFloat(seek.style.getPropertyValue('--played'))<50;});
  assert.equal(await page.locator('.mvc-compact-controls [data-compact="full"]').count(),0,'approved compact row omits the fullscreen icon');
  await page.locator('.media-card[data-message-id="compact-gallery"] .thumb').focus();await page.keyboard.press('f');
  await page.waitForFunction(()=>document.fullscreenElement?.classList.contains('mvc-compact-stage'));
  const fullGeometry=await gallery.boundingBox();assert.ok(fullGeometry.width<=1440&&fullGeometry.height<=900,'fullscreen retains the video inside its stage');
  await page.evaluate(()=>document.exitFullscreen());
  await page.waitForFunction(()=>!document.fullscreenElement);
  await gallery.evaluate(video=>video.currentTime=.15);
  await page.mouse.move(1,1);await page.waitForTimeout(2850);
  assert.equal(await page.locator('.media-card[data-message-id="compact-gallery"] .mvc-compact-controls').evaluate(el=>el.classList.contains('mvc-hidden')),true,'idle playing controls fade');
  await gallery.hover();
  await page.waitForFunction(()=>!document.querySelector('.media-card[data-message-id="compact-gallery"] .mvc-compact-controls').classList.contains('mvc-hidden'));
  await page.locator('.mvc-compact-controls [data-compact="play"]').click();
  assert.equal(await gallery.evaluate(video=>video.paused),true,'play button pauses');
  assert.equal(await page.locator('.media-card[data-message-id="compact-gallery"] .mvc-compact-controls').evaluate(el=>el.classList.contains('mvc-hidden')),false,'paused controls remain available');
  await gallery.evaluate(video=>video.currentTime=8);await page.locator('.media-card[data-message-id="compact-gallery"] .thumb').focus();await page.keyboard.press('ArrowLeft');
  await page.waitForFunction(()=>document.querySelector('.media-card[data-message-id="compact-gallery"] video').currentTime<3.5,null,{timeout:3000});
  await page.keyboard.press('m');assert.equal(await gallery.evaluate(video=>video.muted),true,'keyboard mute works');await page.keyboard.press('m');assert.equal(await gallery.evaluate(video=>video.muted),false);
  await page.locator('.media-card[data-message-id="compact-gallery"] .mvc-compact-controls [data-compact="play"]').click();
  await chat.evaluate(video=>video.scrollIntoView({block:'center'}));
  await page.waitForFunction(()=>document.querySelector('#timeline .msg[data-message-id="compact-chat"] .mvc-compact-controls'));
  assert.equal(await gallery.evaluate(video=>video.paused),false,'an offscreen playing video keeps its controls');
  await gallery.evaluate(video=>video.pause());
  await page.waitForFunction(()=>document.querySelector('.media-card[data-message-id="compact-gallery"] video').controls);
  assert.equal(await chat.evaluate(video=>video.controls),false,'conversation video uses the same compact controls');
  await chat.evaluate(video=>video.pause());await page.evaluate(()=>scrollTo(0,0));
  await page.waitForFunction(()=>document.querySelector('#timeline .msg[data-message-id="compact-chat"] video').controls,'', {timeout:5000});
  assert.deepEqual(errors,[]);
  await context.close();
  // A card with a poster stays preload="none", yet shows its length before the first play: visible cards
  // read only the file's metadata on a detached element; cards far below are not requested. A card with the
  // server's runningTime (whole seconds) shows it at once, in the media tab and the conversation, with no request.
  {
   const {page,context,errors}=await open(high,server.url,{width:1440,height:900}),requests={near:0,far:0,known:0};
   for(const name of ['near','far','known'])await page.route(`**/${name}.mp4`,route=>{requests[name]++;return route.fulfill({contentType:'video/mp4',body:fs.readFileSync(fixture)});});
   await page.route('**/poster.svg',route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="#6b8099"/></svg>'}));
   await page.evaluate(()=>{
    const timeline=document.querySelector('#timeline'),card=name=>renderMediaCard({messageId:`length-${name}`,type:'video',content:`https://fixture.test/${name}.mp4`,thumbnail:'https://fixture.test/poster.svg',createdAt:1791534600000});
    const spacer=document.createElement('div');spacer.style.height='4000px';
    timeline.prepend(card('near'),spacer,card('far'));scrollTo(0,0);
   });
   const near=page.locator('.media-card[data-message-id="length-near"]');
   await page.waitForFunction(()=>document.querySelector('.media-card[data-message-id="length-near"] .mvc-time')?.textContent==='0:00 / 0:12',null,{timeout:10000});
   assert.deepEqual(await near.locator('video').evaluate(video=>[video.preload,video.readyState]),['none',0],'the card video itself is still not loaded');
   assert.equal(await page.evaluate(()=>FrommCompactPlayer.length('https://fixture.test/near.mp4')),12,'the length is remembered');
   assert.equal(requests.far,0,'a card far below the view reads nothing');
   // Each new card is taller than half the view, so the two are checked one at a time at the top.
   for(const [selector,make,label] of [
    ['.media-card[data-message-id="length-known"]',()=>renderMediaCard({messageId:'length-known',type:'video',content:'https://fixture.test/known.mp4',thumbnail:'https://fixture.test/poster.svg',runningTime:20,createdAt:1791534600000}),'0:00 / 0:20'],
    ['.msg[data-message-id="length-known-chat"]',()=>renderMessage({messageId:'length-known-chat',type:'video',content:'https://fixture.test/known.mp4',thumbnail:'https://fixture.test/poster.svg',runningTime:95,userType:'star',createdAt:1791534600001}),'0:00 / 1:35']]){
    await page.evaluate(make=>{document.querySelector('#timeline').prepend((0,eval)(make)());scrollTo(0,0);},make.toString());
    await page.waitForFunction(selector=>document.querySelector(selector+' .mvc-time'),selector);
    assert.equal(await page.locator(selector+' .mvc-time').textContent(),label,'the server length shows at once in '+selector);
   }
   await page.waitForTimeout(300);
   assert.equal(requests.known,0,'a card with the server length reads nothing');
   assert.deepEqual(errors,[]);await context.close();
  }
  const mobile=await open(browser,server.url,{width:390,height:844});
  await mobile.page.route('**/compact.mp4',route=>route.fulfill({contentType:'video/mp4',body:fs.readFileSync(fixture)}));
  await mobile.page.evaluate(()=>{const card=renderMediaCard({messageId:'mobile-video',type:'video',content:'https://fixture.test/compact.mp4',createdAt:1791534600000});document.querySelector('#timeline').prepend(card);scrollTo(0,0);});
  const mobileVideo=mobile.page.locator('.media-card[data-message-id="mobile-video"] video');
  await mobile.page.waitForFunction(()=>document.querySelector('.media-card[data-message-id="mobile-video"] .mvc-compact-controls'));
  const mobileSound=mobile.page.locator('.mvc-compact-controls [data-compact="sound"]'),mobileVolume=mobile.page.locator('.mvc-compact-controls .mvc-volume');
  assert.equal(await mobileVolume.isVisible(),false,'mobile volume slider stays tucked away');
  await mobileSound.tap();assert.equal(await mobileVolume.isVisible(),true,'touch can reveal the volume slider');
  assert.equal(await mobileSound.getAttribute('aria-expanded'),'true');
  await mobileVolume.evaluate(input=>{input.value='.4';input.dispatchEvent(new Event('input',{bubbles:true}));});
  assert.ok(Math.abs(await mobileVideo.evaluate(video=>video.volume)-.4)<.02);
  await mobile.page.locator('.mvc-compact-controls [data-compact="play"]').tap();
  await mobile.page.waitForFunction(()=>{const video=document.querySelector('.media-card[data-message-id="mobile-video"] video');return !video.paused&&video.currentTime>0;});
  await mobile.page.locator('.mvc-compact-controls [data-compact="play"]').tap();
  assert.equal(await mobileVideo.evaluate(video=>video.paused),true,'touch toggles playback');
  assert.equal(await mobile.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'compact controls fit a narrow viewport');
  assert.deepEqual(mobile.errors,[]);await mobile.context.close();
  console.log('Desktop/mobile gallery and conversation compact player; length before play, shared audio controls/cover, playback, seek, volume, fade, touch and offscreen cleanup PASS');
 }finally{await browser.close();await server.close();fs.rmSync(fixtureDir,{recursive:true,force:true});}
})().catch(error=>{console.error(error);process.exitCode=1;});
