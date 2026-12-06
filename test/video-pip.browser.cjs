'use strict';
// Big players keep playing in browser PiP while the app moves elsewhere: Channel
// (parked stage, reopened as is) and the media tab's enlarged view (kept after it
// closes). PiP's "back to tab" shows that player again; its close button ends it.
// Replay has the same checks in replay-player.browser.cjs. Synthetic
// local MP4 and fixture API responses only.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync}=require('node:child_process');
const {serve,open}=require('./helpers/phase3-fixture.cjs');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'fromm-video-pip-')),file=path.join(temp,'video.mp4');
const ranged=(route,body)=>{const r=/bytes=(\d+)-(\d*)/.exec(route.request().headers().range||''),start=r?Number(r[1]):0,end=r&&r[2]?Math.min(body.length-1,Number(r[2])):body.length-1;
 return route.fulfill({status:r?206:200,contentType:'video/mp4',headers:{'accept-ranges':'bytes',...(r?{'content-range':`bytes ${start}-${end}/${body.length}`}:{})},body:body.subarray(start,end+1)});};
// Waits a little and reports whether the element is still the PiP element and still advancing.
const playing=(page,selector)=>page.evaluate(async selector=>{
 const v=selector?document.querySelector(selector):document.pictureInPictureElement;if(!v)return null;
 const t=v.currentTime;await new Promise(r=>setTimeout(r,400));
 return {pip:document.pictureInPictureElement===v,connected:v.isConnected,paused:v.paused,advanced:v.currentTime>t};
},selector);
(async()=>{
 execFileSync(process.env.FFMPEG_PATH||'ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','testsrc2=size=320x180:rate=12','-t','30','-c:v','libx264','-pix_fmt','yuv420p','-movflags','+faststart',file]);
 const body=fs.readFileSync(file),host=await serve(),browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{})});
 try{
  const {page,errors}=await open(browser,host.url,{width:1536,height:838});
  await page.route('**/pip-*.mp4',route=>ranged(route,body));
  await page.route('**/*',route=>{
   let u=new URL(route.request().url());if(u.pathname==='/__fromm_proxy')u=new URL(u.searchParams.get('url'));
   if(!u.hostname.endsWith('frommyarti.com'))return route.fallback();
   if(u.pathname.startsWith('/media/posts/')){const id=u.pathname.split('/').at(-1);return route.fulfill({contentType:'application/json',body:JSON.stringify({success:true,data:{post:{id,type:'video',isVisible:true,title:'합성 영상 '+id,url:host.url+'pip-'+id+'.mp4'}}})});}
   return route.fallback();
  });
  // Channel: PiP survives another app tab and the list; reopening returns the same player.
  await page.evaluate(()=>{
   state.filter='live';state.live.centerMode='channel';state.live.channelsLoaded=true;state.live.channels=[{id:'fc',channelName:'합성 채널',isSubscribed:true}];
   const posts=Array.from({length:2},(_,i)=>({id:'c'+i,type:'video',title:'합성 영상 '+i,displayStartAt:1791534600000-i*1000,isVisible:true,_channelId:'fc',_channelName:'합성 채널'}));
   channelVideoState.channelId='fc';channelVideoState.pages.set('fc',{posts,isLast:true,loaded:true});renderLiveView();
  });
  await page.evaluate(()=>playChannelVideo('c0'));
  await page.waitForFunction(()=>document.querySelector('#channelVideo')?.readyState>=2);
  await page.evaluate(async()=>{const v=document.querySelector('#channelVideo');v.muted=true;await v.play();});
  await page.locator('.channel-player-stage .mvc-pip').click({force:true});
  await page.waitForFunction(()=>document.pictureInPictureElement?.id==='channelVideo');
  await page.evaluate(()=>setFilter('all'));
  assert.deepEqual(await playing(page),{pip:true,connected:true,paused:false,advanced:true},'Channel PiP keeps playing in another app tab');
  assert.equal(await page.evaluate(()=>!!document.pictureInPictureElement.closest('.video-pip-park[hidden]')),true,'its stage waits in the hidden host');
  await page.evaluate(()=>setFilter('live'));
  await page.locator('[data-channel-video-play="c0"]').waitFor();
  assert.equal(await page.evaluate(()=>document.pictureInPictureElement?.id),'channelVideo','the Channel list leaves PiP playing');
  await page.evaluate(()=>playChannelVideo('c0',{pushHistory:false}));
  assert.deepEqual(await page.evaluate(()=>{const v=document.querySelector('#timeline #channelVideo');return {same:!!v&&document.pictureInPictureElement===v,videos:document.querySelectorAll('#channelVideo').length,controls:document.querySelectorAll('.channel-player-stage .modern-video-controls').length,parks:document.querySelectorAll('.video-pip-park').length};}),
   {same:true,videos:1,controls:1,parks:0},'reopening the Channel video puts the PiP player back');
  // PiP's "back to tab" (left while still playing) from another app tab shows that Channel player again.
  assert.deepEqual(await page.evaluate(async()=>{
   const video=document.pictureInPictureElement,entries=history.length;await setFilter('all');await document.exitPictureInPicture();
   const start=performance.now();while(performance.now()-start<3000&&document.querySelector('#timeline #channelVideo')!==video)await new Promise(r=>setTimeout(r,50));
   const t=video.currentTime;await new Promise(r=>setTimeout(r,300));
   return {filter:state.filter,mode:state.live.centerMode,same:document.querySelector('#timeline #channelVideo')===video,paused:video.paused,advanced:video.currentTime>t,
    controls:document.querySelectorAll('.channel-player-stage .modern-video-controls').length,parks:document.querySelectorAll('.video-pip-park').length,entries:history.length-entries};
  }),{filter:'live',mode:'channel',same:true,paused:false,advanced:true,controls:1,parks:0,entries:0},'back to tab returns to the same Channel player, still playing');
  await page.locator('.channel-player-stage .mvc-pip').click({force:true});
  await page.waitForFunction(()=>document.pictureInPictureElement?.id==='channelVideo');
  // Leaving again, then opening another video ends that PiP.
  await page.evaluate(()=>setFilter('all'));
  const parked=await page.evaluate(()=>{window.parkedFixture=document.pictureInPictureElement;return !!window.parkedFixture?.closest('.video-pip-park');});
  assert.equal(parked,true);
  await page.evaluate(()=>setFilter('live'));
  await page.evaluate(()=>playChannelVideo('c1',{pushHistory:false}));
  await page.waitForFunction(()=>document.querySelector('#channelVideo')?.readyState>=2&&!document.pictureInPictureElement);
  assert.deepEqual(await page.evaluate(()=>({connected:window.parkedFixture.isConnected,paused:window.parkedFixture.paused,pip:!!document.pictureInPictureElement,parks:document.querySelectorAll('.video-pip-park').length})),
   {connected:false,paused:true,pip:false,parks:0},'opening another video ends the parked one');
  await page.evaluate(()=>stopChannelVideoPlayback());

  // Media tab enlarged view: closing it keeps PiP playing; closing PiP then stops it.
  await page.evaluate(()=>{state.filter='video';state.messages=[{messageId:'big-0',type:'video',userType:'star',content:new URL('pip-big0.mp4',location.href).href,createdAt:1791534600000}];state.chatMessages=state.messages;state.chatHistoryComplete=true;buildMediaSequences();render();openVideoLightbox(proxyUrl(filteredMessages()[0],false));});
  await page.waitForFunction(()=>document.querySelector('#lightboxVideo').readyState>=2);
  await page.evaluate(async()=>{const v=document.querySelector('#lightboxVideo');v.muted=true;await v.play();});
  await page.locator('#lightboxVideoStage .mvc-pip').click({force:true});
  await page.waitForFunction(()=>document.pictureInPictureElement?.id==='lightboxVideo');
  await page.evaluate(()=>{closeImageLightbox();return setFilter('all');});
  assert.equal(await page.evaluate(()=>document.querySelector('#imageLightbox').classList.contains('open')),false);
  assert.deepEqual(await playing(page),{pip:true,connected:true,paused:false,advanced:true},'enlarged-view PiP keeps playing after it closes');
  // "Back to tab" (left while still playing) opens the enlarged view again over the current tab.
  assert.deepEqual(await page.evaluate(async()=>{
   const video=document.querySelector('#lightboxVideo');await document.exitPictureInPicture();
   const box=document.querySelector('#imageLightbox'),start=performance.now();while(performance.now()-start<3000&&!box.classList.contains('open'))await new Promise(r=>setTimeout(r,50));
   const t=video.currentTime;await new Promise(r=>setTimeout(r,300));
   return {open:box.classList.contains('open'),filter:state.filter,paused:video.paused,advanced:video.currentTime>t,controls:document.querySelectorAll('#lightboxVideoStage .modern-video-controls').length};
  }),{open:true,filter:'all',paused:false,advanced:true,controls:1},'back to tab reopens the enlarged view, still playing');
  await page.locator('#lightboxVideoStage .mvc-pip').click({force:true});
  await page.waitForFunction(()=>document.pictureInPictureElement?.id==='lightboxVideo');
  await page.evaluate(()=>closeImageLightbox());
  // Chrome's PiP close button pauses before leaving PiP; that ends the kept video.
  await page.evaluate(()=>{document.querySelector('#lightboxVideo').pause();return document.exitPictureInPicture();});
  await page.waitForFunction(()=>!document.querySelector('#lightboxVideo').hasAttribute('src'));
  assert.equal(await page.evaluate(()=>document.querySelector('#lightboxVideo').paused),true,'closing PiP away from the enlarged view stops it');
  assert.equal(await page.evaluate(()=>document.querySelector('#imageLightbox').classList.contains('open')),false,'and does not reopen it');
  // Without PiP, closing still stops the video as before.
  await page.evaluate(()=>{state.filter='video';render();openVideoLightbox(proxyUrl(filteredMessages()[0],false));});
  await page.waitForFunction(()=>document.querySelector('#lightboxVideo').readyState>=2);
  await page.evaluate(()=>closeImageLightbox());
  assert.deepEqual(await page.evaluate(()=>{const v=document.querySelector('#lightboxVideo');return [v.paused,v.hasAttribute('src')];}),[true,false]);
  assert.deepEqual(errors,[]);
  console.log('PC: Channel and enlarged-view PiP keep playing across app navigation; reopen or back to tab restores, another video or closing PiP ends it PASS');
 }finally{await browser.close();await host.close();fs.rmSync(temp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
