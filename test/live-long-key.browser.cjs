'use strict';
// Long LIVE broadcast keys (over 62 bytes) join in the browser through the
// site's Agora SDK build; the Windows PC LIVE tool is only the fallback.
// Synthetic keys, rooms and a fake Agora client only.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const WINDOWS='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const MAC='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const SDK='vendor/agora/AgoraRTC_N-4.24.8-plainkey.js';

// The served SDK is the MIT npm build with exactly one expression changed.
const sdkText=fs.readFileSync(path.join(root,SDK),'utf8');
assert.equal(sdkText.split('E.aespassword=UP("ENCRYPT_AES")?await(async e=>{').length,2,'the RSA wrap runs only while ENCRYPT_AES is true');
assert.equal(sdkText.split('})(this._encryptionSecret):this._encryptionSecret,!this._joinAndNotLeaveYet)').length,2,'otherwise the secret is sent as given');
assert.match(sdkText.slice(0,400),/AgoraWebSDK_N-v4\.24\.8.*Copyright AgoraInc\.[^]*MIT/,'the original notice and license stay at the top');

async function open(browser,userAgent,{realSdk=false}={}){
 const context=await browser.newContext({viewport:{width:1440,height:1000},userAgent});
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(realSdk=>{
  window.qa={native:[],params:[],encryption:[],joins:0,joinFails:false,clients:[]};
  window.addEventListener('message',event=>{
   const m=event.data;if(event.source!==window||m?.protocol!=='fromm-native-v1'||m.direction!=='page')return;
   const r=m.value;qa.native.push(r.method);
   window.postMessage({protocol:'fromm-native-v1',direction:'extension',value:{id:r.id,ok:true,toolVersion:'0.5.0',backgroundPlayer:true,frameAck:true,targetFps:30,extensionVersion:'1.0.9'}},location.origin);
  });
  if(realSdk)return;
  const params={ENCRYPT_AES:true};
  window.AgoraRTC={VERSION:'synthetic',setLogLevel(){},disableLogUpload(){},
   setParameter(key,value){qa.params.push([key,value]);params[key]=value;},getParameter:key=>params[key],
   createClient(){
    const handlers={};
    const client={remoteUsers:[],connectionState:'DISCONNECTED',
     on(name,fn){(handlers[name]??=[]).push(fn);},removeAllListeners(){for(const k in handlers)delete handlers[k];},
     emit(name,...args){for(const fn of handlers[name]||[])fn(...args);},
     async setClientRole(){},
     setEncryptionConfig(mode,key,salt){qa.encryption.push({mode,keyLength:key.length,encryptAes:params.ENCRYPT_AES,saltLength:salt?.length||0});},
     async join(){qa.joins++;if(qa.joinFails)throw Object.assign(new Error('synthetic join failure'),{code:'SYNTHETIC'});client.connectionState='CONNECTED';},
     async leave(){client.connectionState='DISCONNECTED';}};
    qa.clients.push(client);return client;
   }};
 },realSdk);
 await page.route('**/*',route=>{
  const u=new URL(route.request().url());
  if(u.hostname!=='viewer.test')return route.abort();
  const file=decodeURIComponent(u.pathname.slice(1))||'index.html';
  const full=path.join(root,file);
  if(!full.startsWith(root+path.sep)||!fs.existsSync(full)||!/\.(html|js)$/.test(file))return route.abort();
  return route.fulfill({contentType:file.endsWith('.js')?'text/javascript':'text/html',body:fs.readFileSync(full)});
 });
 await require('./helpers/shell-assets.cjs')(page);
 await page.goto('https://viewer.test/index.html');
 await page.waitForFunction(()=>typeof connectAgoraLive==='function'&&typeof liveEncryptionCandidates==='function');
 return {context,page,errors};
}

// Prepare a synthetic room with a key of the given length and connect once.
const connect=(page,{keyLength,joinFails=false,crypt=false})=>page.evaluate(async({keyLength,joinFails,crypt})=>{
 hideLoginGate();setActiveAuth('SYNTHETIC_ONLY','synthetic-device','synthetic-account');
 Object.assign(state,{filter:'live'});Object.assign(state.live,{centerMode:'live',discoveryLoaded:true,status:'ready',
  entry:{kind:'ordinary',channelId:'synthetic-channel',liveRoomId:'synthetic-room'},currentLiveRoomId:'synthetic-room',
  tokenInfo:{version:'006'},token:'synthetic-token',config:{isStreaming:true},encryptionCandidates:[],
  room:{id:'synthetic-room',title:'합성 긴 키 방송',encryptionKey:'k'.repeat(keyLength),encryptionSalt:btoa(String.fromCharCode(...new Uint8Array(40).fill(7)))}});
 resolveAgoraJoinArgs=()=>({appId:'0123456789abcdef0123456789abcdef',channelName:'synthetic-channel',uid:'synthetic-uid',uidSource:'synthetic',channelSource:'synthetic'});
 qa.joinFails=joinFails;renderLiveView();
 let error='';try{await connectAgoraLive();}catch(e){error=e.message;}
 if(crypt){qa.clients.at(-1).emit('crypt-error');await new Promise(r=>setTimeout(r,300));}
 return {error,native:qa.native.slice(),params:qa.params.slice(),encryption:qa.encryption.slice(),joins:qa.joins,
  events:LIVE_DIAGNOSTICS.map(d=>d.event).filter(e=>/encryption-configured|web-long-key-fallback/.test(e)),
  secretSend:LIVE_DIAGNOSTICS.filter(d=>d.event==='encryption-configured').map(d=>d.secretSend)};
},{keyLength,joinFails,crypt});

(async()=>{const browser=await chromium.launch({headless:true});try{
 {
  const {context,page,errors}=await open(browser,WINDOWS);
  // 64-byte key: the browser joins with the secret sent as given; the PC tool is not asked.
  const long=await connect(page,{keyLength:64});
  assert.equal(long.error,'');assert.equal(long.joins,1);assert.deepEqual(long.native,[]);
  assert.deepEqual(long.params,[['ENCRYPT_AES',false]]);
  assert.deepEqual(long.encryption,[{mode:'aes-256-gcm2',keyLength:64,encryptAes:false,saltLength:32}],'the full key and the 32-byte salt reach the SDK unchanged');
  assert.deepEqual(long.secretSend,['plain']);
  // A short key keeps the SDK's RSA wrap: the global parameter is put back before the next join.
  await page.evaluate(()=>{qa.params.length=0;qa.encryption.length=0;LIVE_DIAGNOSTICS.length=0;});
  const short=await connect(page,{keyLength:32});
  assert.deepEqual(short.params,[['ENCRYPT_AES',true]]);assert.equal(short.encryption[0].encryptAes,true);assert.deepEqual(short.secretSend,['rsa']);
  assert.deepEqual(short.native,[]);
  // A failed browser join on Windows falls back to the PC LIVE tool.
  await page.evaluate(()=>{qa.params.length=0;qa.encryption.length=0;LIVE_DIAGNOSTICS.length=0;});
  const fallback=await connect(page,{keyLength:64,joinFails:true});
  assert.equal(fallback.error,'');assert.deepEqual(fallback.native,['hello','join'],'the PC tool takes over after the browser join fails');
  assert.ok(fallback.events.includes('web-long-key-fallback'));
  // A browser join whose stream cannot be decrypted also hands over to the PC tool.
  await page.evaluate(()=>{qa.native.length=0;LIVE_DIAGNOSTICS.length=0;});
  await page.evaluate(()=>stopLivePlayback());
  const crypt=await connect(page,{keyLength:64,crypt:true});
  assert.equal(crypt.error,'');assert.deepEqual(crypt.native.filter(m=>m!=='leave'),['hello','join']);
  assert.ok(crypt.events.includes('web-long-key-fallback'));
  await page.evaluate(()=>stopLivePlayback());
  assert.deepEqual(errors,[]);await context.close();
 }
 {
  // Mac (no PC tool): the browser join is the only path; a failure is reported, not redirected.
  const {context,page,errors}=await open(browser,MAC);
  const ok=await connect(page,{keyLength:64});
  assert.equal(ok.error,'');assert.deepEqual(ok.native,[]);assert.equal(ok.encryption[0].encryptAes,false);
  const failed=await connect(page,{keyLength:64,joinFails:true});
  assert.match(failed.error,/synthetic join failure/);assert.deepEqual(failed.native,[]);
  assert.doesNotMatch(failed.error,/Windows/);
  assert.deepEqual(errors,[]);await context.close();
 }
 {
  // The served SDK file loads, reports 4.24.8 and accepts the ENCRYPT_AES switch.
  const {context,page,errors}=await open(browser,MAC,{realSdk:true});
  const sdk=await page.evaluate(async()=>{const AgoraRTC=await ensureAgoraRtcSdk();const before=AgoraRTC.getParameter('ENCRYPT_AES');AgoraRTC.setParameter('ENCRYPT_AES',false);const off=AgoraRTC.getParameter('ENCRYPT_AES');AgoraRTC.setParameter('ENCRYPT_AES',true);return {version:AgoraRTC.VERSION,before,off,after:AgoraRTC.getParameter('ENCRYPT_AES'),src:[...document.scripts].map(s=>s.getAttribute('src')||'').find(s=>s.includes('agora'))};});
  assert.deepEqual({version:sdk.version,before:sdk.before,off:sdk.off,after:sdk.after},{version:'4.24.8',before:true,off:false,after:true});
  assert.match(sdk.src,/^vendor\/agora\/AgoraRTC_N-4\.24\.8-plainkey\.js\?v=/,'the SDK comes from this site, not the Agora download host');
  assert.deepEqual(errors,[]);await context.close();
 }
 console.log('Long LIVE keys join in the browser (secret sent as given, short keys keep RSA), Windows falls back to the PC tool on join or decrypt failure, Mac reports the failure, served SDK 4.24.8 switch PASS');
}finally{await browser.close();}})().catch(error=>{console.error(error);process.exitCode=1;});
