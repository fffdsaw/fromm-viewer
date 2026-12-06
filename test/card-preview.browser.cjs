'use strict';
// PC Channel/Replay cards: resting the pointer on a video card for 0.4s plays a muted,
// lowest-quality preview inside the card (length badge and progress line, no label);
// leaving stops it and the card keeps the length. A quick pass loads no media, one card
// plays at a time, and phones never preview. Synthetic HLS/MP4 and API fixtures only.
const {chromium}=require('playwright');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'fromm-card-preview-'));
const ffmpeg=process.env.FFMPEG_PATH||'ffmpeg';
const shots=process.env.CARD_PREVIEW_SCREENSHOT_DIR;
const shot=async(page,name)=>{if(!shots)return;fs.mkdirSync(shots,{recursive:true});await page.locator('.replay-grid').screenshot({path:path.join(shots,name+'.png')});};
function fixtures(){
 for(const [name,size] of [['low','320x180'],['high','1280x720']]){
  const dir=path.join(temp,name);fs.mkdirSync(dir);
  execFileSync(ffmpeg,['-hide_banner','-loglevel','error','-f','lavfi','-i',`testsrc2=size=${size}:rate=8`,'-f','lavfi','-i','sine=frequency=440:sample_rate=48000','-t','16','-c:v','libx264','-preset','ultrafast','-crf','34','-profile:v','baseline','-pix_fmt','yuv420p','-g','16','-keyint_min','16','-sc_threshold','0','-c:a','aac','-b:a','48k','-f','hls','-hls_time','2','-hls_playlist_type','vod','-hls_segment_filename',path.join(dir,'segment-%03d.ts'),path.join(dir,'index.m3u8')]);
 }
 execFileSync(ffmpeg,['-hide_banner','-loglevel','error','-f','lavfi','-i','testsrc2=size=480x270:rate=12','-t','5','-c:v','libx264','-preset','ultrafast','-pix_fmt','yuv420p','-movflags','+faststart',path.join(temp,'clip.mp4')]);
}
function hlsScript(){
 if(process.env.HLS_TEST_SCRIPT_PATH)return fs.readFileSync(process.env.HLS_TEST_SCRIPT_PATH,'utf8');
 const installed='/tmp/fromm-hls/package/dist/hls.min.js';
 if(fs.existsSync(installed))return fs.readFileSync(installed,'utf8');
 for(const url of ['https://cdn.jsdelivr.net/npm/hls.js@1.5.18/dist/hls.min.js','https://unpkg.com/hls.js@1.5.18/dist/hls.min.js']){
  try{return execFileSync('curl',['--fail','--location','--silent','--show-error','--max-time','40',url],{encoding:'utf8',maxBuffer:2e6});}catch{}
 }
 throw new Error('Could not fetch the pinned test HLS engine; set HLS_TEST_SCRIPT_PATH to hls.js 1.5.18.');
}
const master='#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=3000000,RESOLUTION=1280x720,CODECS="avc1.42c028,mp4a.40.2"\nhigh/index.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=400000,RESOLUTION=320x180,CODECS="avc1.42c028,mp4a.40.2"\nlow/index.m3u8\n';
const post=(id,type)=>({id,type,title:`${id} 미리보기 확인용 합성 영상`,displayStartAt:1791534600000,isVisible:true});
async function open(browser,script,viewport){
 const mobile=viewport.width<700;
 const context=await browser.newContext({viewport,isMobile:mobile,hasTouch:mobile});
 const page=await context.newPage();page.setDefaultTimeout(20000);
 const errors=[],media=[],details=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/*',async route=>{
  let url=new URL(route.request().url());if(url.pathname==='/__fromm_proxy')url=new URL(url.searchParams.get('url'));
  const serve=(body,contentType)=>route.fulfill({contentType,headers:{'access-control-allow-origin':'*'},body}).catch(()=>{});
  const json=data=>serve(JSON.stringify({success:true,data}),'application/json');
  if(url.hostname==='viewer.test'){
   if(/\.(js|css)$/.test(url.pathname)&&fs.existsSync(path.join(root,path.basename(url.pathname))))return serve(fs.readFileSync(path.join(root,path.basename(url.pathname))),url.pathname.endsWith('.css')?'text/css':'text/javascript');
   return serve(html,'text/html');
  }
  if(/(?:jsdelivr\.net|unpkg\.com)$/.test(url.hostname)&&url.pathname.includes('hls.js@1.5.18'))return serve(script,'text/javascript');
  if(url.hostname==='media.test'){
   media.push(url.pathname);
   if(url.pathname==='/master.m3u8')return serve(master,'application/vnd.apple.mpegurl');
   if(url.pathname.endsWith('.m3u8'))return serve(fs.readFileSync(path.join(temp,url.pathname.slice(1))),'application/vnd.apple.mpegurl');
   if(url.pathname.endsWith('.ts'))return serve(fs.readFileSync(path.join(temp,url.pathname.slice(1))),'video/mp2t');
   if(url.pathname==='/clip.mp4')return serve(fs.readFileSync(path.join(temp,'clip.mp4')),'video/mp4');
   return route.abort();
  }
  if(url.hostname==='fixture.test')return serve('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400"><rect width="640" height="400" fill="#94d9c4"/></svg>','image/svg+xml');
  if(url.hostname.endsWith('frommyarti.com')){
   if(url.pathname==='/channels')return json({channels:[{id:'a',channelName:'미리보기 채널',isSubscribed:true}]});
   if(url.pathname==='/media/posts')return json({posts:[post('replay-1','live_record'),post('replay-2','live_record'),post('clip','video')].map(p=>({...p,thumbnail:'https://fixture.test/thumb.svg'})),isLast:true});
   if(url.pathname.startsWith('/media/posts/')){
    const id=url.pathname.split('/').at(-1);details.push(id);
    return json({post:{...post(id,id==='clip'?'video':'live_record'),url:id==='clip'?'https://media.test/clip.mp4?CloudFront-Signature=fixture&CloudFront-Key-Pair-Id=fixture':'https://media.test/master.m3u8?CloudFront-Signature=fixture&CloudFront-Key-Pair-Id=fixture'}});
   }
   return json({liveRooms:[]});
  }
  return route.abort();
 });
 await require('./helpers/shell-assets.cjs')(page);await page.goto('https://viewer.test/index.html');
 await page.evaluate(()=>{setActiveAuth('synthetic-session','synthetic-device','synthetic-account');hideLoginGate();state.filter='live';renderLiveView();});
 return {context,page,errors,media,details};
}
const card=(page,id)=>page.locator(id==='clip'?'[data-channel-video-card="clip"]':`[data-replay-post="${id}"]`);
const previewing=(page,id)=>page.waitForFunction(id=>{
 const card=document.querySelector(id==='clip'?'[data-channel-video-card="clip"]':`[data-replay-post="${id}"]`),v=card?.querySelector('.card-preview-video');
 return card?.classList.contains('card-previewing')&&v&&v.currentTime>.3;
},id,{timeout:20000});
const snapshot=(page,id)=>page.evaluate(id=>{
 const card=document.querySelector(id==='clip'?'[data-channel-video-card="clip"]':`[data-replay-post="${id}"]`),v=card.querySelector('.card-preview-video'),badge=card.querySelector('.card-preview-time'),bar=card.querySelector('.card-preview-bar>i'),play=card.querySelector('.replay-play');
 const box=e=>e?.getBoundingClientRect(),thumb=box(card.querySelector('.replay-thumb'));
 return {previewing:card.classList.contains('card-previewing'),videos:document.querySelectorAll('.card-preview-video').length,muted:v?.muted,loop:v?.loop,size:v?[v.videoWidth,v.videoHeight]:null,
  cover:v?Math.abs(box(v).width-thumb.width)<1&&Math.abs(box(v).height-thumb.height)<1:null,
  badge:badge&&!badge.hidden?badge.textContent:null,badgeBottomLeft:badge&&!badge.hidden?box(badge).left-thumb.left<=12&&thumb.bottom-box(badge).bottom<=12:null,
  bar:bar?getComputedStyle(bar).transform:null,playOpacity:getComputedStyle(play).opacity,label:card.querySelector('.replay-thumb').innerText.trim(),
  downloadOnTop:(()=>{const d=card.querySelector('.replay-download'),r=box(d);return document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.closest('.replay-download')===d;})()};
},id);
(async()=>{
 fixtures();const script=hlsScript();
 const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{})});
 try{
  {
   const {context,page,errors,media,details}=await open(browser,script,{width:1440,height:900});
   await require('./helpers/center-navigation.cjs')(page,'replay');
   await card(page,'replay-1').waitFor();
   const rest=await snapshot(page,'replay-1');await shot(page,'rest');
   assert.equal(rest.badge,null,'no length is known yet, so the card shows none (never a placeholder)');
   // A quick pass over two cards loads no playlist or media.
   const first=await card(page,'replay-1').boundingBox(),second=await card(page,'replay-2').boundingBox();
   await page.mouse.move(first.x+first.width/2,first.y+first.height/3);await page.waitForTimeout(150);
   await page.mouse.move(second.x+second.width/2,second.y+second.height/3);await page.waitForTimeout(150);
   await page.mouse.move(1000,860);await page.waitForTimeout(700);
   assert.deepEqual(media,[],'a quick pass requests no playlist or video');
   assert.equal(await page.locator('.card-preview-video').count(),0);
   // Resting on a card plays it muted inside the card at the lowest quality.
   await page.mouse.move(first.x+first.width/2,first.y+first.height/3);
   await previewing(page,'replay-1');
   await page.waitForTimeout(600);await shot(page,'playing');
   const playing=await snapshot(page,'replay-1');
   assert.deepEqual([playing.previewing,playing.videos,playing.muted,playing.loop,playing.cover],[true,1,true,true,true],'one muted, looping preview fills the thumbnail');
   assert.deepEqual(playing.size,[320,180],'the smallest rendition plays');
   assert.ok(media.some(p=>p==='/low/index.m3u8')&&!media.some(p=>p.startsWith('/high/')),'only the low rendition loads: '+JSON.stringify(media));
   assert.match(playing.badge,/^0:\d\d \/ 0:16$/,'badge = current / length');
   assert.ok(playing.badgeBottomLeft,'the badge sits at the bottom left');
   assert.notEqual(playing.bar,'none','the progress line follows the video');
   assert.equal(playing.playOpacity,'0','the play button steps aside while it plays');
   assert.ok(playing.downloadOnTop,'the download button stays above the preview');
   assert.equal(playing.label.includes('미리보기'),false,'no preview label on the card');
   assert.equal(await card(page,'replay-1').locator('.modern-video-controls,.small-player').count(),0,'the preview gets no player controls');
   assert.equal(await page.locator('#replayVideo').count(),0,'the preview does not open the player');
   // Leaving stops it; the card keeps the length.
   await page.mouse.move(1000,860);
   await page.waitForFunction(()=>!document.querySelector('.card-preview-video')&&!document.querySelector('.card-previewing'));
   const after=await snapshot(page,'replay-1');
   await page.waitForTimeout(300);await shot(page,'after');
   assert.equal(after.badge,'0:16','the card remembers the length after the preview');
   await page.waitForFunction(()=>getComputedStyle(document.querySelector('[data-replay-post="replay-1"] .replay-play')).opacity==='1');
   // One card at a time: moving to another card ends the first preview.
   await page.mouse.move(first.x+first.width/2,first.y+first.height/3);await previewing(page,'replay-1');
   await page.mouse.move(second.x+second.width/2,second.y+second.height/3);await previewing(page,'replay-2');
   assert.deepEqual(await page.evaluate(()=>[document.querySelectorAll('.card-preview-video').length,document.querySelector('[data-replay-post="replay-1"]').classList.contains('card-previewing')]),[1,false],'only the hovered card plays');
   // A single click selects the card for saving and leaves the preview playing.
   await card(page,'replay-2').click({position:{x:second.width/2,y:second.height/3}});
   await page.waitForFunction(()=>document.querySelector('[data-replay-post="replay-2"]').classList.contains('selected'));
   assert.equal(await page.evaluate(()=>FrommCardPreview.active?.key),'replay:a:replay-2','selecting keeps the preview');
   await card(page,'replay-2').click({position:{x:second.width/2,y:second.height/3}});
   await page.waitForFunction(()=>!document.querySelector('[data-replay-post="replay-2"]').classList.contains('selected'));
   // The play button opens the player and ends the preview.
   await card(page,'replay-2').locator('.replay-play').click();
   await page.waitForSelector('#replayVideo');
   assert.equal(await page.locator('.card-preview-video').count(),0,'opening the video ends the preview');
   assert.equal(await page.evaluate(()=>FrommCardPreview.active),null);
   // Coming back to the list under a still pointer starts nothing; a real move does.
   await page.mouse.move(first.x+first.width/2,first.y+first.height/3);
   const beforeReturn=media.length;
   await page.evaluate(()=>returnToReplayList());
   await card(page,'replay-1').waitFor();
   assert.equal(await page.evaluate(([x,y])=>!!document.elementFromPoint(x,y)?.closest('[data-replay-post="replay-1"]'),[first.x+first.width/2,first.y+first.height/3]),true,'the list came back with a card under the pointer');
   await page.waitForTimeout(900);
   assert.deepEqual([await page.locator('.card-preview-video').count(),media.length],[0,beforeReturn],'a card under a still pointer does not preview');
   await page.mouse.move(first.x+first.width/2+2,first.y+first.height/3);await previewing(page,'replay-1');
   // Pressing a button on the card (here download) ends the preview.
   await card(page,'replay-1').locator('.replay-download').dispatchEvent('pointerdown',{pointerType:'mouse',isPrimary:true});
   await page.waitForFunction(()=>!document.querySelector('.card-preview-video')&&!FrommCardPreview.active);
   // Channel uploads (direct MP4) preview the same way.
   await require('./helpers/center-navigation.cjs')(page,'channel');
   await card(page,'clip').waitFor();
   const clip=await card(page,'clip').boundingBox();
   await page.mouse.move(1000,860);await page.mouse.move(clip.x+clip.width/3,clip.y+clip.height/3);
   await previewing(page,'clip');
   const channel=await snapshot(page,'clip');
   assert.deepEqual([channel.muted,channel.cover,channel.playOpacity],[true,true,'0']);
   assert.match(channel.badge,/^0:\d\d \/ 0:05$/);
   assert.ok(details.includes('clip'),'the Channel preview asks for a fresh signed address');
   assert.equal(await page.locator('#channelVideo').count(),0,'the preview does not open the Channel player');
   await page.mouse.move(1000,860);
   await page.waitForFunction(()=>!document.querySelector('.card-preview-video'));
   assert.equal((await snapshot(page,'clip')).badge,'0:05');
   assert.deepEqual(errors,[]);
   await context.close();
  }
  {
   // Phones keep the cards as they are.
   const {context,page,errors,media}=await open(browser,script,{width:390,height:844});
   await require('./helpers/center-navigation.cjs')(page,'replay');
   await card(page,'replay-1').waitFor();
   await card(page,'replay-1').hover({position:{x:40,y:40}});await page.waitForTimeout(900);
   assert.deepEqual([await page.locator('.card-preview-video').count(),media],[0,[]],'no preview on phones');
   assert.deepEqual(errors,[]);
   await context.close();
  }
  console.log('Card hover preview: quick pass loads nothing; a still pointer never arms it; rest plays the lowest quality muted with current/length and a progress line; leaving keeps the length; one card at a time; click opens the player; Channel MP4 too; phones unchanged');
 }finally{await browser.close();fs.rmSync(temp,{recursive:true,force:true});}
})().catch(error=>{console.error(error);process.exitCode=1;});
