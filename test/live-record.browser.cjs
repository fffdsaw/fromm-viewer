'use strict';
// LIVE recording (PC): the control row's button, the finished file, other tabs, a returning track and the end of a LIVE.
// The picture and sound are synthetic and arrive over a local WebRTC loopback, as a broadcast's do. No account, no network.
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {execFileSync,spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),shots=process.env.LIVE_SCREENSHOT_DIR,work=fs.mkdtempSync(path.join(os.tmpdir(),'live-record-'));

async function open(browser,{viewport={width:1440,height:900},touch=false}={}){
 const context=await browser.newContext({viewport,timezoneId:'Asia/Seoul',acceptDownloads:true,...(touch?{hasTouch:true,isMobile:true}:{})});
 const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/*',route=>{const url=new URL(route.request().url());
  if(url.hostname==='localhost'&&/^\/js\/web-(native-live|live-pip|live-controls|live-chat-probe)\.js$/.test(url.pathname))return route.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(root,url.pathname))});
  if(url.hostname==='localhost'&&url.pathname==='/index.html')return route.fulfill({contentType:'text/html',body:fs.readFileSync(path.join(root,'index.html'))});
  return route.abort();});
 await require('./helpers/shell-assets.cjs')(page);await page.goto('http://localhost:4173/index.html');
 await page.evaluate(()=>{
  hideLoginGate();
  // A broadcast from a second connection on this page; join(n) gives new tracks as a reconnect does.
  window.fixture={left:0,volumes:[],async join(width=360,height=640){
   const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;const pen=canvas.getContext('2d');let n=0;
   const timer=setInterval(()=>{pen.fillStyle=`hsl(${n*4%360} 60% 45%)`;pen.fillRect(0,0,canvas.width,canvas.height);pen.fillStyle='#fff';pen.font='64px sans-serif';pen.fillText(String(n++),30,120);},33);
   const audio=new AudioContext(),tone=audio.createOscillator(),out=audio.createMediaStreamDestination();tone.connect(out);tone.start();await audio.resume();
   const host=new RTCPeerConnection(),viewer=new RTCPeerConnection(),tracks=[];
   host.onicecandidate=event=>viewer.addIceCandidate(event.candidate);viewer.onicecandidate=event=>host.addIceCandidate(event.candidate);viewer.ontrack=event=>tracks.push(event.track);
   host.addTrack(canvas.captureStream(30).getVideoTracks()[0]);host.addTrack(out.stream.getAudioTracks()[0]);
   await host.setLocalDescription(await host.createOffer());await viewer.setRemoteDescription(host.localDescription);await viewer.setLocalDescription(await viewer.createAnswer());await host.setRemoteDescription(viewer.localDescription);
   const video=document.createElement('video');video.muted=true;video.autoplay=true;video.srcObject=new MediaStream(tracks);document.querySelector('#liveVideoGrid').replaceChildren(video);
   await new Promise(resolve=>video.onloadeddata=resolve);
   for(const track of tracks)state.live.remoteTracks.set(track.kind+':7',{getMediaStreamTrack:()=>track,setVolume:value=>fixture.volumes.push(value)});
   this.canvas=canvas;this.leave=()=>{clearInterval(timer);host.close();viewer.close();state.live.remoteTracks.clear();video.remove();};
  }};
  state.filter='live';state.live.centerMode='live';state.live.discoveryLoaded=true;state.live.status='ready';state.live.config={isStreaming:true,liveRoomId:'synthetic-room'};
  state.live.currentLiveRoomId='synthetic-room';state.live.entry={kind:'channel',channelId:'synthetic-channel',liveRoomId:'synthetic-room'};
  state.live.entrances=[{channelId:'synthetic-channel',liveRoomId:'synthetic-room',artiName:'합성 가수'}];
  state.live.room={id:'synthetic-room',title:'합성 LIVE: 첫/방송',startedAt:'2026-12-22T14:30:00Z'};renderLiveView();
  state.live.client={connectionState:'CONNECTED',remoteUsers:[],removeAllListeners(){},leave:async()=>{fixture.left++;}};
 });
 return {context,page,errors};
}
const boxes=page=>page.evaluate(()=>{const box=node=>{const r=node.getBoundingClientRect();return [r.left,r.top,r.width,r.height].map(value=>Math.round(value*100)/100);};
 const pick=Object.fromEntries(['.live-rec-btn svg','.live-web-volume','.mvc-volume','.mvc-settings','.live-pip-slot','[data-live-control="full"]','.live-head','.live-title','.live-elapsed','.live-sub','.live-stage'].map(name=>[name,box(document.querySelector('#timeline '+name))]));
 return {...pick,clearance:document.querySelector('.live-stage').style.getPropertyValue('--live-controls-clearance')};});
// The finished file: an ordinary MP4 (one index after the media, no fragments left) that any player can seek.
function check(file,{seconds,sizes=1,label}){
 const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','format=duration:stream=codec_type,codec_tag_string,duration,nb_frames','-of','json',file]));
 const data=fs.readFileSync(file),top=[];for(let p=0;p<data.length;){let size=data.readUInt32BE(p);if(size===1)size=Number(data.readBigUInt64BE(p+8));top.push(data.toString('latin1',p+4,p+8));p+=size;}
 assert.deepEqual(top,['ftyp','mdat','moov'],label+': one block of media and one index');
 assert.deepEqual(probe.streams.map(stream=>stream.codec_type).sort(),['audio','video'],label+': picture and sound');
 for(const stream of probe.streams)assert.ok(Math.abs(Number(stream.duration)-seconds)<1.6,`${label}: ${stream.codec_type} lasts ${stream.duration}s of ${seconds}s`);
 assert.equal(probe.streams.find(stream=>stream.codec_type==='video').codec_tag_string,sizes===1?'avc1':'avc3',label+': picture format name');
 // Every sample decodes, and a jump to the middle finds a picture there.
 const played=spawnSync('ffmpeg',['-v','error','-xerror','-i',file,'-fps_mode','passthrough','-f','rawvideo','-pix_fmt','gray','-s','8x8','-y',path.join(work,'frames')],{encoding:'utf8'});
 assert.equal(played.status,0,label+': decodes: '+played.stderr);
 const frames=fs.statSync(path.join(work,'frames')).size/64,video=probe.streams.find(stream=>stream.codec_type==='video');
 assert.equal(frames,Number(video.nb_frames),label+': the index lists every picture');assert.ok(frames>seconds*12,`${label}: ${frames} pictures`);
 const middle=execFileSync('ffmpeg',['-v','error','-ss',String(seconds/2),'-i',file,'-frames:v','1','-f','image2pipe','-c:v','png','-']);assert.ok(middle.length>100,label+': seeks to the middle');
 const seen=new Set(execFileSync('ffprobe',['-v','error','-select_streams','v','-show_entries','frame=width,height','-of','csv=p=0',file],{encoding:'utf8'}).trim().split('\n').map(line=>line.replace(/,$/,'')));
 assert.equal(seen.size>=sizes,true,label+': picture sizes '+[...seen]);
}
const wait=(page,ms)=>page.waitForTimeout(ms);
const control=async page=>{await page.mouse.move(700,500);await page.mouse.move(705,505);return page.locator('.live-rec-btn');};

async function downloads(browser){
 const {context,page,errors}=await open(browser);
 await page.waitForSelector('.live-player-controls .live-rec-btn');
 assert.equal(await page.locator('.live-rec-btn').isDisabled(),true,'nothing to record before the picture arrives');
 await page.evaluate(()=>fixture.join());await page.waitForFunction(()=>!document.querySelector('.live-rec-btn').disabled);await wait(page,700);
 assert.equal(await page.evaluate(()=>document.querySelector('.live-player-controls .mvc-right').firstElementChild.className),'mvc-button live-rec-btn','the button is the first of the row');
 const before=await boxes(page);if(shots)await page.locator('.live-card').screenshot({path:path.join(shots,'live-record-idle.png')});
 await (await control(page)).click();await page.waitForFunction(()=>document.querySelector('.live-rec-time').textContent==='00:02');
 const during=await boxes(page);assert.deepEqual(during,before,'starting a recording moves no control and no text');
 const shown=await page.evaluate(()=>{const time=document.querySelector('.live-rec-time'),icon=document.querySelector('.live-rec-btn svg').getBoundingClientRect(),r=time.getBoundingClientRect(),overlay=document.querySelector('.live-stage').getBoundingClientRect();
  return {visible:getComputedStyle(time).visibility,gap:icon.left-r.right,inside:r.left>overlay.left,reserved:parseFloat(document.querySelector('.live-stage').style.getPropertyValue('--live-controls-clearance'))-(overlay.right-r.left),chip:document.querySelector('.live-head-line').lastElementChild.textContent,label:document.querySelector('.live-rec-btn').getAttribute('aria-label'),dot:document.documentElement.classList.contains('fromm-live-recording')};});
 assert.equal(shown.visible,'visible');assert.ok(shown.gap>=2&&shown.gap<=12,'the time stands left of the icon: '+shown.gap);assert.ok(shown.inside&&shown.reserved>=0,'comments keep clear of the time: '+shown.reserved);
 assert.match(shown.chip,/^녹화 중 00:0\d$/);assert.equal(shown.label,'녹화 멈추고 저장');assert.equal(shown.dot,true);
 if(shots)await page.locator('.live-card').screenshot({path:path.join(shots,'live-record-on.png')});
 // Closing the tab asks first, and staying finds the broadcast still connected.
 const asked=new Promise(resolve=>page.once('dialog',async dialog=>{const type=dialog.type();await dialog.dismiss();resolve(type);}));
 await page.close({runBeforeUnload:true});assert.equal(await asked,'beforeunload');assert.equal(await page.evaluate(()=>fixture.left),0,'the broadcast stays connected');
 await wait(page,2500);const [download]=await Promise.all([page.waitForEvent('download'),(await control(page)).click()]);
 assert.equal(download.suggestedFilename(),'261222 합성 LIVE_ 첫_방송 녹화.mp4');
 const seconds=await page.evaluate(()=>{const [m,s]=document.querySelector('.live-rec-time').textContent.split(':').map(Number);return m*60+s;});
 const file=path.join(work,'download.mp4');await download.saveAs(file);check(file,{seconds:seconds+.5,label:'download'});
 await page.waitForFunction(()=>document.querySelector('#saveResultSummary').textContent==='녹화 저장 완료 · 1개');
 assert.equal(await page.evaluate(()=>FrommLiveRecord.active()),false);assert.equal(await page.locator('.live-rec-chip').count(),0);
 await wait(page,300);assert.deepEqual(await boxes(page),before,'stopping moves nothing either');
 // Chrome itself reads the length and jumps inside the file.
 const played=await page.evaluate(async bytes=>{const video=document.createElement('video');video.muted=true;video.src=URL.createObjectURL(new Blob([Uint8Array.from(atob(bytes),c=>c.charCodeAt(0))],{type:'video/mp4'}));
  await new Promise((resolve,reject)=>{video.onloadedmetadata=resolve;video.onerror=()=>reject(new Error(video.error.message));});const target=video.duration*.7;video.currentTime=target;await new Promise(resolve=>video.onseeked=resolve);return {duration:video.duration,error:Math.abs(video.currentTime-target)};},fs.readFileSync(file).toString('base64'));
 assert.ok(Math.abs(played.duration-seconds)<1.6&&played.error<.1,JSON.stringify(played));
 assert.deepEqual(errors,[]);await context.close();
}

async function folder(browser){
 const {context,page,errors}=await open(browser);
 // The browser's private folder stands in for the folder a person picked.
 await page.evaluate(async()=>{window.showDirectoryPicker=async()=>(await navigator.storage.getDirectory()).getDirectoryHandle('Fromm',{create:true});FileSystemHandle.prototype.requestPermission=async()=>'granted';FileSystemHandle.prototype.queryPermission=async()=>'granted';
  const account=currentAccountScope();await FrommSaveFolder.open(account,{change:true});localStorage.setItem('fromm.saveTabsAsked.v1:'+account,'live');dispatchEvent(new StorageEvent('storage',{key:'fromm.saveTabsAsked.v1:'+account}));
  const live=await (await showDirectoryPicker()).getDirectoryHandle('Live',{create:true}),mine=await live.getDirectoryHandle('합성 가수',{create:true}),file=await (await mine.getFileHandle('261222 합성 LIVE_ 첫_방송 녹화.mp4',{create:true})).createWritable();await file.write('kept');await file.close();
  await fixture.join();});
 await page.waitForFunction(()=>!document.querySelector('.live-rec-btn').disabled);await (await control(page)).click();const began=Date.now();await wait(page,3500);
 // The picture changes size mid-broadcast (a turned phone): the same file goes on.
 await page.evaluate(()=>{fixture.canvas.width=640;fixture.canvas.height=360;});await wait(page,3000);
 // Another tab: the recording goes on without sound in the room, and the LIVE item says so.
 await page.evaluate(()=>{state.rooms=[];fixture.stage=document.querySelector('#timeline .live-stage');return setFilter('vote');});await wait(page,1500);
 const away=await page.evaluate(()=>({parked:FrommLivePip.isParked(),active:FrommLiveRecord.active(),left:fixture.left,quiet:fixture.volumes.at(-1),title:document.querySelector('#pcViewSwitch [data-pc-view="live"]')?.title}));
 assert.deepEqual(away,{parked:true,active:true,left:0,quiet:0,title:'LIVE 녹화 중'},'leaving the LIVE tab keeps the recording');
 await page.evaluate(()=>setFilter('live'));await wait(page,900);
 const back=await page.evaluate(()=>({same:document.querySelector('#timeline .live-stage')===fixture.stage,parked:FrommLivePip.isParked(),left:fixture.left,chip:document.querySelector('.live-rec-chip')?.textContent}));
 assert.equal(back.same&&!back.parked&&back.left===0,true,JSON.stringify(back));assert.match(back.chip,/^녹화 중 00:\d\d$/);
 // (Against the time that has really passed: a slow machine is past ten seconds here.)
 const ran=(Date.now()-began)/1000,said=Number(back.chip.slice(-2));assert.ok(said<=ran+1&&said>=ran-3,`the recording says ${said} s after ${ran.toFixed(1)} s`);
 // The connection comes back with new tracks: a second file takes over without a click.
 const first=await page.evaluate(()=>{fixture.leave();return document.querySelector('.live-rec-time').textContent;});await wait(page,900);
 assert.equal(await page.locator('.live-rec-chip').textContent(),'녹화 다시 연결 중');
 await page.evaluate(()=>fixture.join());await wait(page,4500);
 // The broadcast ends: saved without a click.
 await page.evaluate(async()=>{fixture.leave();await stopLivePlayback({clearRoom:true});state.live.config=null;state.live.status='offline';state.live.entrances=[];renderLiveView();});
 await page.waitForFunction(()=>/^LIVE 연결이 끝나 녹화를 저장했습니다 · 2개$/.test(document.querySelector('#saveResultSummary').textContent));
 const files=await page.evaluate(async()=>{const mine=await (await (await showDirectoryPicker()).getDirectoryHandle('Live')).getDirectoryHandle('합성 가수'),found={};
  for await(const [name,handle] of mine.entries()){const bytes=new Uint8Array(await (await handle.getFile()).arrayBuffer());let text='';for(let i=0;i<bytes.length;i+=32768)text+=String.fromCharCode(...bytes.subarray(i,i+32768));found[name]=btoa(text);}return found;});
 assert.deepEqual(Object.keys(files).sort(),['261222 합성 LIVE_ 첫_방송 녹화 2.mp4','261222 합성 LIVE_ 첫_방송 녹화 3.mp4','261222 합성 LIVE_ 첫_방송 녹화.mp4']);
 assert.equal(Buffer.from(files['261222 합성 LIVE_ 첫_방송 녹화.mp4'],'base64').toString(),'kept','an earlier file is never overwritten');
 for(const [number,seconds,sizes] of [[2,Number(first.split(':')[1])+.5,2],[3,4,1]]){const file=path.join(work,number+'.mp4');fs.writeFileSync(file,Buffer.from(files[`261222 합성 LIVE_ 첫_방송 녹화 ${number}.mp4`],'base64'));check(file,{seconds,sizes,label:'file '+number});}
 assert.equal(await page.evaluate(()=>FrommLiveRecord.active()),false);assert.deepEqual(errors,[]);await context.close();
}

async function touch(browser){
 const {context,page,errors}=await open(browser,{viewport:{width:390,height:844},touch:true});await page.waitForSelector('.live-player-controls');await page.evaluate(()=>fixture.join());await wait(page,900);
 assert.equal(await page.locator('.live-rec-btn').count(),0,'touch layouts keep their row');assert.deepEqual(errors,[]);await context.close();
}

(async()=>{const browser=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});
 try{await Promise.all([downloads(browser),folder(browser),touch(browser)]);console.log('PASS LIVE recording: button, file, other tabs, reconnect, end, touch');}
 finally{await browser.close();fs.rmSync(work,{recursive:true,force:true});}
})().catch(error=>{console.error(error);process.exit(1);});
