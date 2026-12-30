'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {execFileSync}=require('node:child_process');
const path=require('node:path'),root=path.resolve(__dirname,'..');
const {undoLongKeyChange}=require('./helpers/live-long-key-change.cjs');
const {undoEarlyPaging}=require('./helpers/video-list-paging.cjs');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const fn=(name,source=html)=>source.match(new RegExp('^(?:async )?function '+name+'\\([^]*?^}', 'm'))[0];
function fixture(observer=true){
 const requests=[],observers=[];
 const images=[-300,1000,90,5000].map((top,i)=>({isConnected:true,dataset:{videoThumb:'https://fixture.test/'+i},getBoundingClientRect:()=>({top,bottom:top+100}),set src(url){requests.push({i,url,priority:this.fetchPriority});}}));
 class Observer{constructor(callback,options){this.callback=callback;this.options=options;this.targets=new Set();observers.push(this);}observe(img){this.targets.add(img);}unobserve(img){this.targets.delete(img);}disconnect(){this.disconnected=true;}}
 const window={innerHeight:900};if(observer)window.IntersectionObserver=Observer;
 const c=vm.createContext({window,document:{querySelectorAll:()=>images.filter(img=>img.dataset.videoThumb)},IntersectionObserver:Observer});
 vm.runInContext('const videoListThumbnails={observer:null};'+fn('loadVideoListThumbnail')+fn('bindVideoListThumbnails'),c);
 return {c,images,requests,observers};
}
test('visible thumbnails precede look-ahead; far thumbnails stay unloaded and rerenders do not reload',()=>{
 const h=fixture();h.c.bindVideoListThumbnails();
 assert.deepEqual(h.requests,[{i:2,url:'https://fixture.test/2',priority:'high'}]);
 const observer=h.observers[0];assert.equal(observer.options.rootMargin,'240px 0px');
 observer.callback([{target:h.images[1],isIntersecting:true,boundingClientRect:{top:1000,bottom:1100}}]);
 assert.equal(h.requests[1].priority,'low');assert.equal(h.requests.some(r=>r.i===3),false);
 h.images[3].getBoundingClientRect=()=>({top:80,bottom:180});
 h.c.bindVideoListThumbnails();assert.equal(observer.disconnected,true);
 assert.deepEqual(h.requests.map(r=>r.i),[2,1,3]);
});
test('observer-free browsers retain lazy loading and removed cards never start requests',()=>{
 const h=fixture(false);h.images[2].isConnected=false;h.c.bindVideoListThumbnails();
 // The fallback keeps native lazy loading; no observer or scroll handler is required.
 assert.equal(h.observers.length,0);assert.equal(h.images[3].loading,'lazy');
 assert.equal(h.requests.some(r=>r.i===2),false);
});
test('pagination cleanup restarts pending thumbnails even when the terminal page has no target',()=>{
 const h=fixture();h.c.clearTimeout=clearTimeout;h.c.channelVideoSession=()=>()=>true;
 h.c.state={filter:'live',live:{centerMode:'replay',replayFilter:'all'}};
 h.c.document.querySelector=()=>null;
 vm.runInContext('const videoListAuto={observer:null,scope:""},videoListGrowth={rest:[]};'+fn('disconnectVideoListAuto')+fn('disconnectVideoListMore')+fn('bindVideoListAuto'),h.c);
 h.c.bindVideoListThumbnails();const original=h.observers.at(-1);
 h.c.bindVideoListAuto('replay','all');
 assert.equal(original.disconnected,true);
 assert.notEqual(h.observers.at(-1),original);assert.ok(!h.observers.at(-1).disconnected);
 assert.ok(h.observers.at(-1).targets.has(h.images[3]),'distant image remains observed after finally rebind');
 h.images[3].getBoundingClientRect=()=>({top:100,bottom:200});
 h.observers.at(-1).callback([{target:h.images[3],isIntersecting:true,boundingClientRect:{top:100,bottom:200}}]);
 assert.ok(h.requests.some(r=>r.i===3));
});
// Channel selection now follows a shared first-valid rule; paging behavior is exercised in browser tests.
test('startup changes preserve LIVE/auth/download and automatic pagination source contracts',()=>{
 const baseline=execFileSync('git',['show','b78f2b1:index.html'],{cwd:root,encoding:'utf8',maxBuffer:4e6});
 const names=['frommApiRequest','resolveAgoraJoinArgs','requestViewerToken','renewLiveToken','liveEncryptionCandidates','subscribeLiveUser','connectAgoraLive','resumeLiveAudio','stopLivePlayback','rewriteReplayMediaPlaylist','replaySignedUrl','replayAuthParams','bindVideoListAuto','fetchChannelVideoDetail','fetchReplayPostDetail'];
 for(const name of names){
  let actual=fn(name);
  if(name==='liveEncryptionCandidates'||name==='connectAgoraLive')actual=undoLongKeyChange(name,actual);
  if(name==='subscribeLiveUser'||name==='connectAgoraLive')actual=actual.replace(
   /\&\&\r?\n    \(\(state\.filter==="live" && state\.live\.centerMode==="live"\) \|\| window\.FrommLivePip\?\.isParked\(\)\);/,
   '&& state.filter==="live" && state.live.centerMode==="live";');
  if(name==='bindVideoListAuto')actual=undoEarlyPaging(name,actual.replace(/\r\n/g,'\n'))
   .replace(/\r\n/g,'\n')
   .replace('JSON.stringify(kind === \"channel\" && channelVideoState.mediaType !== \"video\" ? [kind,filter,channelVideoState.mediaType] : [kind, filter])','JSON.stringify([kind, filter])')
   .replace('  const artistList = kind === \"channel\" && channelVideoState.mediaType === \"artist\";\n  const member = artistList ? channelVideoState.artistMember : null;\n','')
   .replace('    (!artistList || channelVideoState.artistMember === member) &&\n','')
   .replace('const count = () => artistList ? visibleChannelPosts().length : kind','const count = () => kind');
  assert.equal(actual,fn(name,baseline),name);
 }
 const lf=s=>s.replace(/\r\n/g,'\n');
 const slice=(s,start,end)=>s.slice(s.indexOf(start),s.indexOf(end));
 for(const file of ['js/web-native-live.js','js/web-live-pip.js','js/web-live-chat-probe.js']){
  const current=lf(fs.readFileSync(path.join(root,file),'utf8')),previous=lf(execFileSync('git',['show',`b78f2b1:${file.replace(/^js\//,'')}`],{cwd:root,encoding:'utf8'}));
  if(file==='js/web-native-live.js'){
   assert.equal(slice(current,'  function call(','  window.addEventListener'),slice(previous,'  function call(','  window.addEventListener'),'Native bridge requests preserved');
   // The Encryption wrapper was removed with the 2026-12-10 web long-key join; the frame path ends where it began.
   const frame=s=>slice(s,"    if (value?.type === 'frame'",s.includes('  const originalEncryption')?'  const originalEncryption':'  const originalConnect').replace('max-height:75vh','max-height:100%');
   assert.equal(frame(current),frame(previous),'Native receive/decode/ACK unchanged except image fit');
  }else if(file==='js/web-live-chat-probe.js')assert.equal(slice(current,'  async function sendNormalComment','  async function probe'),slice(previous,'  async function sendNormalComment','  async function probe'),'fresh permission check and single-POST protocol preserved');
  else {
   // Only change: away from LIVE, leaving PiP first checks for "back to tab".
   assert.equal(slice(current,'  function nativeSource()','  function sync()').replace("      if (canvasPlayer === player) leftPip(video, () => { if (canvasPlayer === player) close(); sync(); });\n","      if (canvasPlayer === player) { close(); sync(); }\n"),slice(previous,'  function nativeSource()','  function sync()'),'PiP validation, capture and disposal protocol');
   const opening=s=>slice(s,'  function close()','  function closeAll()').replace('    owner = null;\n','').replace('    owner = {sequence, room};\n','');
   assert.equal(opening(current),opening(previous),'PiP open and close protocol preserved around the owner guard');
  }
 }

 // Reuse the attached controls when the PiP stage is kept. The remaining readiness and stop wiring stay fixed.
 const controls=lf(fs.readFileSync(path.join(root,'js/web-live-controls.js'),'utf8')),oldControls=lf(execFileSync('git',['show','b78f2b1:web-live-controls.js'],{cwd:root,encoding:'utf8'}));
 const marker='  const originalRender=renderLiveView';assert.ok(controls.includes(marker)&&oldControls.includes(marker));
 assert.equal(controls.slice(controls.indexOf(marker)).replace('if(!window.FrommLivePip?.keepsStage())dispose();','dispose();'),
  oldControls.slice(oldControls.indexOf(marker)),'LIVE cleanup and receive readiness preserved around the same-session render guard');
 // web-live.test.cjs checks the page wrapper (js/web-native-live.js), which now tries the browser first for long keys; the Native host itself stays unchanged.
 const folderRelay=[':(exclude)chrome_extension/manifest.json',':(exclude)chrome_extension/native-background.js',':(exclude)chrome_extension/native-content.js'];
 assert.equal(execFileSync('git',['diff','b78f2b1','--','native-live/','chrome_extension/',':(exclude)chrome_extension/rules.json',':(exclude)native-live/test/web-live.test.cjs',':(exclude)native-live/src/frame-benchmark-main.cjs',...folderRelay],{cwd:root,encoding:'utf8'}),'');
 // The page scripts moved to js/: the benchmark serves js/web-native-live.js (or the packaged root copy); nothing else changes.
 assert.equal(lf(fs.readFileSync(path.join(root,'native-live/src/frame-benchmark-main.cjs'),'utf8')).replace("[path.join(root, '../js/web-native-live.js'), path.join(root, '../web-native-live.js')].find(f => fs.existsSync(f))","path.join(root, '../web-native-live.js')"),lf(execFileSync('git',['show','b78f2b1:native-live/src/frame-benchmark-main.cjs'],{cwd:root,encoding:'utf8'})));
 // Extension 1.1.0 adds the folder helper relay (폴더 바로 열기) next to LIVE: the LIVE code is kept as it was.
 const was=file=>lf(execFileSync('git',['show',`b78f2b1:chrome_extension/${file}`],{cwd:root,encoding:'utf8'})),now=file=>lf(fs.readFileSync(path.join(root,'chrome_extension',file),'utf8'));
 assert.ok(now('native-background.js').startsWith(was('native-background.js')),'LIVE background unchanged; the folder relay is appended');
 const content=now('native-content.js'),relayStart=content.indexOf('  // Folder helper (1.1.0)'),relayEnd=content.indexOf("  window.addEventListener('message', event => {\n    const m = event.data;\n    if (event.source !== window || event.origin !== location.origin || m?.protocol !== 'fromm-native-v1'");
 assert.ok(relayStart>0&&relayEnd>relayStart);assert.equal(content.slice(0,relayStart)+content.slice(relayEnd),was('native-content.js'),'LIVE content relay unchanged around the inserted folder relay');
 const manifest=JSON.parse(now('manifest.json')),oldManifest=JSON.parse(was('manifest.json'));
 assert.equal(manifest.version,'1.1.1');assert.deepEqual({...manifest,version:oldManifest.version,description:oldManifest.description},oldManifest,'same permissions, hosts, key and scripts');
 const rules=JSON.parse(fs.readFileSync(path.join(root,'chrome_extension/rules.json'),'utf8')),oldRules=JSON.parse(execFileSync('git',['show','b78f2b1:chrome_extension/rules.json'],{cwd:root,encoding:'utf8'}));
 const preserved=JSON.parse(JSON.stringify(rules.slice(0,oldRules.length)));delete preserved[3].condition.excludedRequestDomains;
 assert.deepEqual(preserved,oldRules,'existing API, media and LIVE transport rules preserved except native Firebase CORS');
 // 1.1.1: the page-wide media CORS rule leaves Agora alone. Its own answer allows the SDK's POSTs and x-packet-uri header;
 // ours (GET only, fixed header list) blocked every Agora API call, so web LIVE never joined (Windows fell back to Native).
 assert.deepEqual(rules[3].condition.excludedRequestDomains,['firestore.googleapis.com','identitytoolkit.googleapis.com','securetoken.googleapis.com','agora.io','sd-rtn.com','agoraio.cn']);
 assert.equal(rules.length,oldRules.length+1);assert.equal(rules.at(-1).condition.urlFilter,'|https://api.frommyarti.com/v2/auth/signin/firebase/secure/reader|');assert.deepEqual(rules.at(-1).condition.initiatorDomains,['fffdsaw.github.io']);
});

test('Replay and Channel share progress and distinguish a confirmed file from browser handoff',async()=>{
 const state={live:{}}, channelVideoState={requestSeq:1}, transitions=[];
 const post={id:'clip',title:'Clip',_streamUrl:'https://fixture.test/clip.m3u8'};
 let sink, write;
 const alerts=[];
 const context=vm.createContext({
  noteSavedFile(){},saveFolderLabel(){return '';},saveFolderPlace(){return {label:'',handle:null,below:[]};},
  setPostDownloadFeedback:(_kind,_post,b,phase,ratio)=>context.setDownloadButtonFeedback(b,phase,ratio??undefined),state,channelVideoState,channelVideoSession:()=>()=>true,
  createReplayDownloadSink:async()=>sink, fetchChannelVideoDetail:async()=>post, fetchReplayPostDetail:async()=>post,
  downloadReplayStream:async(url,target,progress)=>{assert.equal(url,post._streamUrl);assert.equal(target,sink);progress(1,2);await write;},
  confirmDownloadSelection(){},
  setDownloadButtonFeedback:(_button,phase='idle',ratio)=>transitions.push([phase,ratio]),
  window:{alert:message=>alerts.push(message)},showSaveNotice(){},safeErrorDetail:String
 });
 vm.runInContext('const postDownloadQueue=[],postDownloadKeys=new Set();let postDownloadRunning=false;',context);
 for(const name of ['queuePostDownload','drainPostDownloads','runReplayPostDownload','runChannelVideoDownload','downloadReplayPost','downloadChannelVideo']) vm.runInContext(fn(name),context);
 for(const name of ['downloadReplayPost','downloadChannelVideo']){
  const button={disabled:false};
  const run=()=>context[name](post,button);
  sink=null;
  await run();
  assert.deepEqual(transitions.splice(0),[['picker',undefined],['idle',undefined]]);
  assert.equal(button.disabled,false);

  let finish;
  sink={writable:{}};
  write=new Promise(resolve=>{finish=resolve;});
  const pending=run();
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(transitions.splice(0),[['picker',undefined],['active',undefined],['active',.5]]);
  assert.equal(button.disabled,true);
  finish();
  await pending;
  assert.deepEqual(transitions.splice(0),[['done',undefined]]);
  assert.equal(button.disabled,false);

  sink={chunks:[]};
  await run();
  assert.deepEqual(transitions.splice(0),[['picker',undefined],['active',undefined],['active',.5],['handed-off',undefined]]);
 }
 assert.deepEqual(alerts,[]);
});
