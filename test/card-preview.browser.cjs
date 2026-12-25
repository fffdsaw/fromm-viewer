'use strict';
// PC Channel/Replay cards: resting the pointer on a video card for 0.4s plays a 720p
// preview inside the card (time left, a seek line, a sound button below download styled
// like it, no label); leaving stops it, the card keeps the length and the position.
// A quick pass or a pointer on the card's buttons loads no media, one card plays at a
// time, and phones never preview. Synthetic HLS/MP4 and API fixtures only.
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
 for(const [name,size] of [['low','320x180'],['mid','1280x720'],['full','1920x1080']]){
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
const master='#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=6000000,RESOLUTION=1920x1080,CODECS="avc1.42c028,mp4a.40.2"\nfull/index.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=3000000,RESOLUTION=1280x720,CODECS="avc1.42c028,mp4a.40.2"\nmid/index.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=400000,RESOLUTION=320x180,CODECS="avc1.42c028,mp4a.40.2"\nlow/index.m3u8\n';
const post=(id,type)=>({id,type,title:`${id} 미리보기 확인용 합성 영상`,displayStartAt:1791534600000,isVisible:true});
async function open(browser,script,viewport,{slowMaster=0}={}){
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
   if(/\.(js|css)$/.test(url.pathname)&&fs.existsSync(path.join(root,require('./helpers/asset-path.cjs')(url.pathname))))return serve(fs.readFileSync(path.join(root,require('./helpers/asset-path.cjs')(url.pathname))),url.pathname.endsWith('.css')?'text/css':'text/javascript');
   return serve(html,'text/html');
  }
  if(/(?:jsdelivr\.net|unpkg\.com)$/.test(url.hostname)&&url.pathname.includes('hls.js@1.5.18'))return serve(script,'text/javascript');
  if(url.hostname==='media.test'){
   media.push(url.pathname);
   if(url.pathname==='/master.m3u8'){if(slowMaster)await new Promise(resolve=>setTimeout(resolve,slowMaster));return serve(master,'application/vnd.apple.mpegurl');}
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
  badgeSpot:badge&&!badge.hidden?[Math.round(box(badge).left-thumb.left),Math.round(thumb.bottom-box(badge).bottom)]:null,
  bar:bar?getComputedStyle(bar).transform:null,
  sound:(()=>{const s=card.querySelector('.card-preview-sound'),d=card.querySelector('.replay-download:not(.card-preview-sound)');if(!s)return null;const a=box(s),b=box(d),cs=getComputedStyle(s),cd=getComputedStyle(d);
   return {pressed:s.getAttribute('aria-pressed'),label:s.getAttribute('aria-label'),visible:cs.opacity==='1'&&cs.pointerEvents!=='none',below:a.top>=b.bottom&&a.top-b.bottom<=10,sameColumn:Math.abs(a.right-b.right)<1&&Math.abs(a.width-b.width)<1&&Math.abs(a.height-b.height)<1,
    sameLook:['borderTopWidth','borderTopStyle','borderTopColor','borderRadius','backgroundColor','boxShadow'].every(k=>cs[k]===cd[k]),onTop:document.elementFromPoint(a.left+a.width/2,a.top+a.height/2)?.closest('.card-preview-sound')===s};})(),playOpacity:getComputedStyle(play).opacity,label:card.querySelector('.replay-thumb').innerText.trim(),
  downloadOnTop:(()=>{const d=card.querySelector('[data-replay-download],[data-channel-video-download]'),r=box(d);return document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.closest('.replay-download')===d;})()};
},id);
(async()=>{
 fixtures();const script=hlsScript();
 const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{})});
 try{
  {
   const {context,page,errors,media,details}=await open(browser,script,{width:1440,height:900});
   await require('./helpers/center-navigation.cjs')(page,'replay');
   await card(page,'replay-1').waitFor();
   // Cards in view show their length before any preview: only playlists are read (the
   // rendition normal playback opens), never a video segment.
   await page.waitForFunction(()=>['replay-1','replay-2'].every(id=>document.querySelector(`[data-replay-post="${id}"] .card-preview-time`)?.textContent==='0:16'));
   const rest=await snapshot(page,'replay-1');await shot(page,'rest');
   assert.deepEqual([rest.badge,rest.badgeBottomLeft],['0:16',true],'the length shows at the bottom left before any preview');
   // (The first view may briefly show the Channel MP4 card, whose length comes from its metadata.)
   assert.ok(media.includes('/full/index.m3u8')&&media.every(p=>!p.endsWith('.ts')&&!p.startsWith('/low/')&&!p.startsWith('/mid/')),'lengths read playlists only, never a video segment: '+JSON.stringify(media));
   assert.equal(await page.locator('.card-preview-video').count(),0,'reading lengths plays nothing');
   const base=media.length;
   // A quick pass over two cards loads no playlist or media.
   const first=await card(page,'replay-1').boundingBox(),second=await card(page,'replay-2').boundingBox();
   await page.mouse.move(first.x+first.width/2,first.y+first.height/3);await page.waitForTimeout(150);
   await page.mouse.move(second.x+second.width/2,second.y+second.height/3);await page.waitForTimeout(150);
   await page.mouse.move(1000,860);await page.waitForTimeout(700);
   assert.deepEqual(media.slice(base),[],'a quick pass requests no playlist or video');
   assert.equal(await page.locator('.card-preview-video').count(),0);
   // Resting on a card plays it muted inside the card at the lowest quality.
   await page.mouse.move(first.x+first.width/2,first.y+first.height/3);
   await previewing(page,'replay-1');
   await page.waitForTimeout(600);await shot(page,'playing');
   const playing=await snapshot(page,'replay-1');
   assert.deepEqual([playing.previewing,playing.videos,playing.muted,playing.loop,playing.cover],[true,1,true,true,true],'one muted, looping preview fills the thumbnail');
   assert.deepEqual(playing.size,[1280,720],'the 720p rendition plays (not the 1080p or 180p one)');
   assert.ok(media.slice(base).some(p=>p==='/mid/index.m3u8')&&!media.slice(base).some(p=>p.startsWith('/full/')||p.startsWith('/low/')),'only the 720p rendition loads: '+JSON.stringify(media.slice(base)));
   assert.match(playing.badge,/^-0:1\d$/,'badge = time left');
   assert.ok(playing.badgeBottomLeft,'the time left sits at the bottom left');
   assert.notEqual(playing.bar,'none','the progress line follows the video');
   assert.deepEqual(playing.sound,{pressed:'false',label:'미리보기 소리 켜기',visible:true,below:true,sameColumn:true,sameLook:true,onTop:true},'a sound button right below download, with its look');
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
   assert.ok(after.badgeBottomLeft,'at rest the length is at the bottom left');
   assert.deepEqual(after.badgeSpot,playing.badgeSpot,'the badge keeps the same spot while playing and at rest');
   assert.equal(await card(page,'replay-1').locator('.card-preview-sound,.card-preview-bar').count(),0,'the sound button and seek line leave with the preview');
   await page.waitForFunction(()=>getComputedStyle(document.querySelector('[data-replay-post="replay-1"] .replay-play')).opacity==='1');
   // The pointer on the download button does not start a preview, so the buttons stay put.
   const dl=await card(page,'replay-1').locator('[data-replay-download]').boundingBox(),mediaBefore=media.length;
   await page.mouse.move(dl.x+dl.width/2,dl.y+dl.height/2);await page.waitForTimeout(900);
   assert.deepEqual([await page.locator('.card-preview-video').count(),media.length],[0,mediaBefore],'resting on download starts nothing');
   // Sound: the button turns it on without selecting the card, and the next preview keeps it on.
   await page.mouse.move(first.x+first.width/2,first.y+first.height/3);await previewing(page,'replay-1');
   const sb=await card(page,'replay-1').locator('.card-preview-sound').boundingBox();
   await page.mouse.move(sb.x+sb.width/2,sb.y+sb.height/2);await page.mouse.click(sb.x+sb.width/2,sb.y+sb.height/2);
   await page.waitForFunction(()=>{const v=document.querySelector('[data-replay-post="replay-1"] .card-preview-video');return v&&!v.muted&&!v.paused;});
   assert.deepEqual(await page.evaluate(()=>{const c=document.querySelector('[data-replay-post="replay-1"]'),b=c.querySelector('.card-preview-sound');return [b.getAttribute('aria-pressed'),b.getAttribute('aria-label'),c.classList.contains('selected'),FrommCardPreview.active?.key,!!document.querySelector('#replayVideo')];}),['true','미리보기 소리 끄기',false,'replay:a:replay-1',false],'sound on; the card is not selected and nothing opens');
   // Seek: a click on the line jumps there (time left follows), a drag moves along, the tip shows the time under the pointer.
   const line=await card(page,'replay-1').locator('.card-preview-bar').boundingBox();
   await page.mouse.move(line.x+line.width*.75,line.y+line.height/2);
   assert.equal(await page.locator('[data-replay-post="replay-1"] .card-preview-bar>em').textContent(),'0:12','the tip shows the time under the pointer');
   await page.mouse.click(line.x+line.width*.75,line.y+line.height/2);
   await page.waitForFunction(()=>{const v=document.querySelector('[data-replay-post="replay-1"] .card-preview-video');return v.currentTime>=11.5&&v.currentTime<14.5;});
   assert.match(await page.locator('[data-replay-post="replay-1"] .card-preview-time').textContent(),/^-0:0[2-4]$/,'time left follows the jump');
   await page.mouse.move(line.x+line.width*.2,line.y+line.height/2);await page.mouse.down();
   await page.mouse.move(line.x+line.width*.35,line.y+line.height/2,{steps:3});await page.mouse.move(line.x+line.width*.5,line.y+line.height/2,{steps:3});await page.mouse.up();
   await page.waitForFunction(()=>{const v=document.querySelector('[data-replay-post="replay-1"] .card-preview-video');return v.currentTime>=7.5&&v.currentTime<10.5;});
   assert.deepEqual(await page.evaluate(()=>[document.querySelector('[data-replay-post="replay-1"]').classList.contains('selected'),FrommCardPreview.active?.key,!!document.querySelector('#replayVideo')]),[false,'replay:a:replay-1',false],'seeking neither selects the card nor opens it');
   // Leaving keeps the position; coming back continues from there, with sound still on.
   const leftAt=await page.evaluate(()=>document.querySelector('[data-replay-post="replay-1"] .card-preview-video').currentTime);
   await page.mouse.move(1000,860);await page.waitForFunction(()=>!document.querySelector('.card-preview-video'));
   assert.ok(Math.abs(await page.evaluate(()=>FrommCardPreview.position('replay:a:replay-1'))-leftAt)<.6,'the position is remembered');
   await page.mouse.move(first.x+first.width/2,first.y+first.height/3);await previewing(page,'replay-1');
   const back=await page.evaluate(()=>{const v=document.querySelector('[data-replay-post="replay-1"] .card-preview-video');return [v.currentTime,v.muted];});
   assert.ok(back[0]>=leftAt-1.5&&back[0]<leftAt+3,'it continues from where it was left: '+back[0]+' vs '+leftAt);
   assert.equal(back[1],false,'sound stays on for the next preview');
   await page.locator('[data-replay-post="replay-1"] .card-preview-sound').click();
   await page.waitForFunction(()=>document.querySelector('[data-replay-post="replay-1"] .card-preview-video').muted&&!FrommCardPreview.sound);
   await page.mouse.move(1000,860);await page.waitForFunction(()=>!document.querySelector('.card-preview-video'));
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
   await page.evaluate(()=>returnToReplayList());
   // From here on: the player that has just been closed can have asked for a piece of its video a moment before.
   const beforeReturn=media.length;
   await card(page,'replay-1').waitFor();
   assert.equal(await page.evaluate(([x,y])=>!!document.elementFromPoint(x,y)?.closest('[data-replay-post="replay-1"]'),[first.x+first.width/2,first.y+first.height/3]),true,'the list came back with a card under the pointer');
   await page.waitForTimeout(900);
   assert.deepEqual([await page.locator('.card-preview-video').count(),media.length],[0,beforeReturn],'a card under a still pointer does not preview');
   await page.mouse.move(first.x+first.width/2+2,first.y+first.height/3);await previewing(page,'replay-1');
   // Pressing a button on the card (here download) ends the preview.
   await card(page,'replay-1').locator('[data-replay-download]').dispatchEvent('pointerdown',{pointerType:'mouse',isPrimary:true});
   await page.waitForFunction(()=>!document.querySelector('.card-preview-video')&&!FrommCardPreview.active);
   // Channel uploads (direct MP4) preview the same way.
   await require('./helpers/center-navigation.cjs')(page,'channel');
   await card(page,'clip').waitFor();
   await page.waitForFunction(()=>document.querySelector('[data-channel-video-card="clip"] .card-preview-time')?.textContent==='0:05');
   assert.equal(await page.locator('.card-preview-video').count(),0,'the Channel length shows before any preview');
   const clip=await card(page,'clip').boundingBox();
   await page.mouse.move(1000,860);await page.mouse.move(clip.x+clip.width/3,clip.y+clip.height/3);
   await previewing(page,'clip');
   const channel=await snapshot(page,'clip');
   assert.deepEqual([channel.muted,channel.cover,channel.playOpacity],[true,true,'0']);
   assert.match(channel.badge,/^-0:0[1-5]$/);
   assert.ok(details.includes('clip'),'the Channel preview asks for a fresh signed address');
   assert.equal(await page.locator('#channelVideo').count(),0,'the preview does not open the Channel player');
   await page.mouse.move(1000,860);
   await page.waitForFunction(()=>!document.querySelector('.card-preview-video'));
   assert.equal((await snapshot(page,'clip')).badge,'0:05');
   // Artist posts carry their length (runningTime, seconds): it is used with no request.
   const askedBefore=[media.length,details.length];
   const artist=await page.evaluate(async()=>{
    const cards=channelArtistCards({id:'p1',isVisible:true,isOfficialPost:false,content:'합성 아티스트 영상',createdAt:1790000000000,
     media:[{mediaType:'video',url:'https://media.test/artist.mp4',thumbnailUrl:'https://fixture.test/thumb.svg',runningTime:75},{mediaType:'video',url:'https://media.test/artist-2.mp4',runningTime:'bad'}]},{id:'a',channelName:'미리보기 채널'});
    // An older single-media post keeps its length as mediaRunningTime.
    const single=channelArtistCards({id:'p2',isVisible:true,isOfficialPost:false,content:'합성 단일 영상',createdAt:1790000000000,mediaType:'video',mediaUrl:'https://media.test/single.mp4',mediaRunningTime:42},{id:'a',channelName:'미리보기 채널'});
    const original=window.channelVideoPage;window.channelVideoPage=()=>({posts:cards});
    const el=document.createElement('div');el.dataset.channelVideoCard=cards[0].id;
    try{return [cards.map(c=>c._runningTime),await cardPreviewLength(el,new AbortController().signal),single.map(c=>c._runningTime)];}finally{window.channelVideoPage=original;}
   });
   assert.deepEqual(artist,[[75,0],75,[42]],'an artist video uses the length in the list (runningTime, or mediaRunningTime on a single-media post); a bad value counts as unknown');
   assert.deepEqual([media.length,details.length],askedBefore,'a length from the list needs no request');
   // Lengths are kept between visits: after a reload the cards show them with no request.
   await page.waitForTimeout(700);
   await page.reload();
   await page.evaluate(()=>{setActiveAuth('synthetic-session','synthetic-device','synthetic-account');hideLoginGate();state.filter='live';renderLiveView();});
   const reloaded=media.length;
   await require('./helpers/center-navigation.cjs')(page,'replay');
   await page.waitForFunction(()=>document.querySelector('[data-replay-post="replay-1"] .card-preview-time')?.textContent==='0:16');
   await page.waitForTimeout(1200);
   assert.deepEqual(media.slice(reloaded),[],'a remembered length needs no request');
   assert.deepEqual(errors,[]);
   await context.close();
  }
  {
   // Opening a video cancels length reads in progress; none start while the player is open;
   // back in the list the cancelled cards are read again (a cancel is not a failure).
   const {context,page,errors}=await open(browser,script,{width:1440,height:900},{slowMaster:1500});
   await require('./helpers/center-navigation.cjs')(page,'replay');
   await card(page,'replay-1').waitFor();
   await page.waitForFunction(()=>FrommCardPreview.reading>0);
   await card(page,'replay-2').locator('.replay-play').click();
   await page.waitForSelector('#replayVideo');
   await page.waitForFunction(()=>FrommCardPreview.reading===0,null,{timeout:3000});
   await page.waitForTimeout(1500);
   assert.deepEqual(await page.evaluate(()=>[FrommCardPreview.reading,FrommCardPreview.length('replay:a:replay-1')??null]),[0,null],'no length read while the player is open');
   await page.evaluate(()=>returnToReplayList());
   await page.waitForFunction(()=>document.querySelector('[data-replay-post="replay-1"] .card-preview-time')?.textContent==='0:16',null,{timeout:15000});
   assert.deepEqual(errors,[]);
   await context.close();
  }
  {
   // Replay Back after a reload: the entry left by the earlier load becomes a plain list
   // entry, so one press of the player's Back returns to the list (it used to reopen the
   // earlier Replay from 0:00 and needed a second press).
   const {context,page,errors}=await open(browser,script,{width:1440,height:900});
   await require('./helpers/center-navigation.cjs')(page,'replay');
   await card(page,'replay-2').locator('.replay-play').click();await page.waitForSelector('#replayVideo');
   await page.reload();
   await page.evaluate(()=>{setActiveAuth('synthetic-session','synthetic-device','synthetic-account');hideLoginGate();state.filter='live';renderLiveView();});
   assert.deepEqual(await page.evaluate(()=>[history.state,location.hash]),[null,''],'the reloaded page starts at the list, not at the old Replay entry');
   await require('./helpers/center-navigation.cjs')(page,'replay');
   await page.mouse.move(1000,860);
   await card(page,'replay-1').locator('.replay-play').click();await page.waitForSelector('#replayVideo');
   await page.waitForFunction(()=>document.querySelector('#replayVideo').readyState>=2,null,{timeout:15000});
   await page.evaluate(()=>{document.querySelector('#replayVideo').currentTime=8;});
   await page.locator('#replayBackToList').click();
   await card(page,'replay-1').waitFor();
   await page.waitForTimeout(600);
   assert.deepEqual(await page.evaluate(()=>[!!document.querySelector('#replayVideo'),state.live.replaySelected,history.state]),[false,null,null],'one Back returns to the list');
   // A Replay entry this page did not create (an earlier load's) is not followed back.
   await page.evaluate(()=>history.pushState({frommReplay:true,postId:'replay-2',channelId:'a'},'',location.href.split('#')[0]+'#replay=a:replay-2'));
   await page.evaluate(()=>playReplay('replay-2','a',{pushHistory:false}));await page.waitForSelector('#replayVideo');
   const length=await page.evaluate(()=>history.length);
   await page.locator('#replayBackToList').click();
   await card(page,'replay-2').waitFor();
   assert.deepEqual(await page.evaluate(()=>[!!document.querySelector('#replayVideo'),history.length,history.state,location.hash]),[false,length,null,''],'Back from a foreign entry shows the list in place');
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
  console.log('Replay Back after a reload returns in one press; card hover preview: lengths show before any preview (playlists only, kept between visits); quick pass or download hover loads nothing; a still pointer never arms it; rest plays 720p muted with time left; sound button below download (same look) stays on for the next card; seek by click/drag with a time tip; position resumes; leaving keeps the length; one card at a time; click opens the player; Channel MP4 too; phones unchanged');
 }finally{await browser.close();fs.rmSync(temp,{recursive:true,force:true});}
})().catch(error=>{console.error(error);process.exitCode=1;});
