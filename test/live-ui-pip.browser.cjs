'use strict';
// Real browser Document PiP and JPEG decode with synthetic Native bridge frames.
// Every network request is intercepted; no real account, RTC broadcast or audio.
const {chromium} = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const checkControlsFade = require('./helpers/player-controls-fade.cjs');
const root = path.resolve(__dirname, '..');
const baseline = !!process.env.LIVE_BASELINE_HTML;
const html = fs.readFileSync(process.env.LIVE_BASELINE_HTML || path.join(root, 'index.html'), 'utf8');
const output = process.env.LIVE_SCREENSHOT_DIR;
const reports = [];
const channel = process.env.PLAYWRIGHT_CHANNEL;

async function openFixture(browser, viewport, nativeWindowViewport = false) {
  const context = await browser.newContext({viewport: nativeWindowViewport ? null : viewport,
    ...(nativeWindowViewport ? {} : {deviceScaleFactor: 1}), timezoneId: 'Asia/Seoul',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'});
  const page = await context.newPage();
  if (nativeWindowViewport) await page.setViewportSize(viewport);
  const errors = [], externalRequests = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    window.nativeFixtureAcks = [];
    window.addEventListener('message', event => {
      const message = event.data;
      if (event.source !== window || message?.protocol !== 'fromm-native-v1' || message.direction !== 'page') return;
      const request = message.value;
      if (request.method === 'frame-ack') { window.nativeFixtureAcks.push(request.params.sequence); return; }
      if (!['hello', 'join', 'leave'].includes(request.method)) return;
      window.postMessage({protocol: 'fromm-native-v1', direction: 'extension', value: {
        id: request.id, ok: true, toolVersion: '0.4.0', backgroundPlayer: true,
        frameAck: true, targetFps: 30, extensionVersion: '1.0.8'
      }}, location.origin);
    });
  });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.hostname === 'localhost') {
      if (['/js/web-native-live.js', '/js/web-live-pip.js', '/js/web-live-controls.js', '/js/web-live-chat-probe.js'].includes(url.pathname)) {
        return route.fulfill({contentType: 'text/javascript', body: fs.readFileSync(path.join(root, require('./helpers/asset-path.cjs')(url.pathname)), 'utf8')});
      }
      if (url.pathname === '/index.html') return route.fulfill({contentType: 'text/html', body: html});
    }
    externalRequests.push(url.origin + url.pathname);
    return route.abort();
  });
  await require('./helpers/shell-assets.cjs')(page); await page.goto('http://localhost:4173/index.html');
  await page.evaluate(() => {
    hideLoginGate();
    state.filter = 'live';
    state.live.centerMode = 'live';
    state.live.discoveryLoaded = true;
    state.live.discoveryError = '';
    state.live.status = 'ready';
    state.live.config = {isStreaming: true, liveRoomId: 'fixture-room'};
    state.live.currentLiveRoomId = 'fixture-room';
    state.live.entry = {kind: 'ordinary', channelId: 'fixture-channel', liveRoomId: 'fixture-room'};
    state.live.entrances = [{channelId: 'fixture-channel', liveRoomId: 'fixture-room', artiName: 'SONG HA YOUNG'}];
    state.live.room = {id: 'fixture-room', title: '따르르르릉', startedAt: '2026-10-14T14:27:00Z'};
    renderLiveView();
  });
  return {context, page, errors, externalRequests};
}

async function measure(page, label) {
  const data = await page.evaluate(() => {
    const rect = selector => {
      const r = document.querySelector(selector).getBoundingClientRect();
      return {left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height};
    };
    const title = document.querySelector('.live-title'), meta = document.querySelector('.live-sub');
    return {viewport: {width: innerWidth, height: innerHeight}, head: rect('.live-head'), stage: rect('.live-stage'),
      title: rect('.live-title'), meta: rect('.live-sub'),
      titleText: title.textContent, metaText: meta.textContent,
      titleOverflow: getComputedStyle(title).textOverflow, metaOverflow: getComputedStyle(meta).textOverflow,
      titleScrollWidth: title.scrollWidth, metaScrollWidth: meta.scrollWidth,
      elapsed: document.querySelector('.live-elapsed') ? rect('.live-elapsed') : null,
      elapsedText: document.querySelector('.live-elapsed')?.textContent ?? null,
      scrollWidth: document.documentElement.scrollWidth};
  });
  reports.push({label, ...data});
  assert.ok(data.scrollWidth <= data.viewport.width, label + ': no horizontal overflow');
  assert.match(data.metaText, /SONG HA YOUNG/);
  assert.match(data.metaText, /시작/);
  if (!baseline && data.viewport.width > 700) {
    // The broadcast's running time starts a second line under the title, like the app (2026-12-20).
    assert.match(data.elapsedText, /^\d{2,}:\d{2}:\d{2}$/, label + ': running time reads HH:MM:SS');
    assert.ok(data.elapsed.width > 0 && data.elapsed.top >= data.title.bottom - 1 && Math.abs(data.elapsed.left - data.title.left) <= 1, label + ': running time starts the line under the title');
    assert.ok(Math.abs(data.elapsed.top + data.elapsed.height / 2 - data.meta.top - data.meta.height / 2) <= 2, label + ': artist/time share the running-time line');
    assert.ok(data.meta.left >= data.elapsed.right - 1, label + ': metadata is right of the running time');
    assert.ok(data.head.height <= 60, label + ': compact desktop header');
  } else if (!baseline) {
    assert.equal(data.elapsed.width, 0, label + ': phones keep their LIVE head unchanged');
  }
  if (output) {
    fs.mkdirSync(output, {recursive: true});
    await page.screenshot({path: path.join(output, `${baseline ? 'before-' : ''}${label}-${channel || 'chromium'}.png`)});
  }
  return data;
}

async function sendFrame(page, sequence) {
  await page.evaluate(sequence => {
    const canvas = document.createElement('canvas');
    canvas.width = 720; canvas.height = 1280;
    const drawing = canvas.getContext('2d');
    drawing.fillStyle = sequence % 2 ? '#25436e' : '#714754'; drawing.fillRect(0, 0, 720, 1280);
    drawing.fillStyle = '#fff'; drawing.font = '48px sans-serif';
    drawing.fillText('SYNTHETIC JPEG', 55, 560); drawing.fillText('FRAME ' + sequence, 55, 635);
    window.postMessage({protocol: 'fromm-native-v1', direction: 'extension', value: {
      type: 'frame', sequence, jpeg: canvas.toDataURL('image/jpeg', 0.85)
    }}, location.origin);
  }, sequence);
  await page.waitForFunction(sequence => nativeFixtureAcks.includes(sequence), sequence, {polling: 25});
}

(async () => {
  const browser = await chromium.launch({headless: process.env.PLAYWRIGHT_HEADLESS !== 'false', ...(channel ? {channel} : {})});
  try {
    for (const viewport of [{width: 1920, height: 980}, {width: 1440, height: 900}, {width: 1366, height: 768}, {width: 768, height: 1024}, {width: 390, height: 844}, {width: 360, height: 640}, {width: 320, height: 568}]) {
      const fixture = await openFixture(browser, viewport), {context, page, errors, externalRequests} = fixture;
      assert.deepEqual(await page.locator('[data-live-center-mode]').allTextContents(), ['LIVE', 'Replay', 'Channel']);
      await measure(page, 'live-' + viewport.width + 'x' + viewport.height);
      if (!baseline && viewport.width === 1440) {
        const before = await page.locator('.video-loading-ring').evaluate(el => getComputedStyle(el).transform);
        await page.waitForTimeout(180);
        const after = await page.locator('.video-loading-ring').evaluate(el => ({transform: getComputedStyle(el).transform,
          animations: el.getAnimations().map(animation => animation.playState)}));
        assert.notEqual(before, after.transform, 'LIVE connection spinner actually rotates over time');
        assert.deepEqual(after.animations, ['running']);
        reports.push({label: 'live-spinner', rotating: true, before, after: after.transform});
      }
      if(!baseline){
        const controls=page.locator('.live-player-controls');assert.equal(await controls.count(),1);
        assert.equal(await controls.locator('#livePipBtn svg').count(),1,'LIVE PiP is a stable bottom icon');assert.equal(await page.locator('.live-head #livePipBtn').count(),0);
        assert.equal(await controls.locator('.mvc-seek,.mvc-rate,.video-quality-select').count(),0,'live playback has no invented seek, speed or quality control');
        const ring=await page.locator('#livePlayerLoading .video-loading-ring').evaluate(el=>{const a=el.getBoundingClientRect(),b=el.closest('.live-stage').getBoundingClientRect(),css=getComputedStyle(el);return {w:parseFloat(css.width),h:parseFloat(css.height),x:a.x+a.width/2,y:a.y+a.height/2,cx:b.x+b.width/2,cy:b.y+b.height/2};});
        assert.ok(Math.abs(ring.w-ring.h)<.1&&Math.abs(ring.x-ring.cx)<1&&Math.abs(ring.y-ring.cy)<1,'LIVE loading ring is circular and centered');
        await page.evaluate(async()=>{setActiveAuth('synthetic-session','synthetic-device','synthetic-account');resolveAgoraJoinArgs=()=>{};state.live.room.encryptionKey='x'.repeat(64);state.live.room.encryptionSalt='synthetic';await connectAgoraLive();});
        await sendFrame(page,1);await page.locator('#livePlayerLoading').waitFor({state:'hidden'});await page.locator('#livePipBtn').waitFor({state:'visible'});
        assert.equal(await controls.locator('.live-web-volume').isVisible(),false,'Native audio has no fake browser mute control');
        await page.evaluate(()=>{window.liveControlsNode=document.querySelector('.live-player-controls');window.livePipIcon=document.querySelector('#livePipBtn svg');});
        await controls.locator('summary').click();await controls.locator('[data-live-control="right"]').click();
        const fits=async()=>{const box=await page.locator('#liveVideoGrid').evaluate(el=>{const r=el.getBoundingClientRect(),s=el.closest('.live-stage').getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,sl:s.left,st:s.top,sr:s.right,sb:s.bottom};});assert.ok(box.left>=box.sl-1&&box.top>=box.st-1&&box.right<=box.sr+1&&box.bottom<=box.sb+1,'rotated LIVE pixels stay in the viewport');};
        await fits();for(let sequence=2;sequence<=7;sequence++)await sendFrame(page,sequence);
        assert.equal(await page.evaluate(()=>window.liveControlsNode===document.querySelector('.live-player-controls')&&window.livePipIcon===document.querySelector('#livePipBtn svg')),true,'received frames cannot rebuild controls or the PiP icon');
        await page.keyboard.press('Escape');assert.equal(await controls.locator('details').evaluate(el=>el.open),false);
        await controls.locator('[data-live-control="full"]').click();await page.waitForFunction(()=>document.fullscreenElement?.classList.contains('live-player-stage'));await fits();
        await page.locator('#liveVideoGrid').hover({force:true});assert.equal(await controls.isVisible(),true);await controls.locator('summary').click();await controls.locator('.mvc-popover').waitFor({state:'visible'});
        const popup=await controls.locator('.mvc-popover').boundingBox();assert.ok(popup.x>=10&&popup.y>=10&&popup.x+popup.width<=viewport.width-10&&popup.y+popup.height<=viewport.height-10,'LIVE settings stay inside fullscreen');
        if(output)await page.screenshot({path:path.join(output,`live-controls-fullscreen-${viewport.width}x${viewport.height}.png`)});
        await controls.locator('[data-live-control="left"]').click();await fits();await page.keyboard.press('Escape');assert.ok(await page.evaluate(()=>!!document.fullscreenElement),'Escape closes settings before fullscreen');
        await controls.locator('[data-live-control="full"]').click();await page.waitForFunction(()=>!document.fullscreenElement);
        await page.evaluate(async()=>{await stopLivePlayback({clearRoom:true});});await page.waitForTimeout(550);assert.equal(await controls.count(),0,'stop cleans the UI without observer remount');
        await page.evaluate(()=>{state.live.config={isStreaming:true,liveRoomId:'fixture-room'};state.live.currentLiveRoomId='fixture-room';state.live.room={id:'fixture-room',title:'따르르르릉',startedAt:'2026-10-14T14:27:00Z'};renderLiveView();});
        reports.push({label:`live-controls-${viewport.width}`,synthetic:true,loading:true,rotation:true,fullscreen:true,stableNativeAck:true,stopCleanup:true});
      }
      await page.evaluate(() => {
        state.live.room.title = '아주 긴 방송 제목을 줄이지 않고 정보를 보존하는 LIVE 화면입니다 '.repeat(8);
        state.live.entrances[0].artiName = 'SONG HA YOUNG 아주 긴 아티스트 이름 '.repeat(8);
        renderLiveEntrances();
      });
      const long = await measure(page, 'live-long-' + viewport.width + 'x' + viewport.height);
      if (!baseline && viewport.width > 700) {
        assert.equal(long.titleOverflow, 'ellipsis'); assert.equal(long.metaOverflow, 'ellipsis');
        assert.ok(long.titleScrollWidth > long.title.width || long.metaScrollWidth > long.meta.width, 'long text is constrained');
      }
      assert.deepEqual(errors, []);
      assert.ok(externalRequests.every(url => !url.includes('frommyarti.com')), 'fixture does not even initiate official API calls');
      await context.close();
    }
    if(!baseline){
      const {context,page,errors}=await openFixture(browser,{width:844,height:390});
      await page.evaluate(async()=>{const canvas=document.createElement('canvas');canvas.width=640;canvas.height=360;canvas.getContext('2d').fillRect(0,0,640,360);const video=document.createElement('video');video.muted=true;video.playsInline=true;video.srcObject=canvas.captureStream(5);document.getElementById('liveVideoGrid').append(video);window.fixtureVolumes=[];state.live.client={connectionState:'CONNECTED',remoteUsers:[{audioTrack:{setVolume:v=>fixtureVolumes.push(v)}}],removeAllListeners(){},leave:async()=>{}};await video.play();});
      await page.locator('#livePlayerLoading').waitFor({state:'hidden'});await page.locator('.live-web-volume').waitFor({state:'visible'});
      await page.locator('#livePipBtn').click();
      await page.waitForFunction(()=>!!document.pictureInPictureElement);
      await page.evaluate(async()=>{
        const video=document.pictureInPictureElement, client=state.live.client;
        await setFilter('media');
        if(document.pictureInPictureElement!==video || state.live.client!==client || !FrommLivePip.isParked()) throw new Error('Web PiP stopped on Media');
        await setFilter('live');
        if(document.pictureInPictureElement!==video || !document.querySelector('#timeline #liveVideoGrid').contains(video)) throw new Error('Web PiP lost its source on return');
        await document.exitPictureInPicture();
      });
      await checkControlsFade(page,page.locator('.live-player-controls'),page.locator('.live-stage'),{touch:true,outsideQuiet:true});
      await page.locator('[data-live-control="sound"]').click();assert.equal(await page.evaluate(()=>fixtureVolumes.at(-1)),0);
      await page.locator('.live-player-controls .mvc-volume').evaluate(el=>{el.value='.4';el.dispatchEvent(new Event('input',{bubbles:true}));});assert.equal(await page.evaluate(()=>fixtureVolumes.at(-1)),40);
      // The bar fills only up to the level (the theme fill reads --volume).
      assert.equal(await page.locator('.live-player-controls .mvc-volume').evaluate(el=>el.style.getPropertyValue('--volume')),'40%');
      await page.evaluate(()=>state.live.client.connectionState='RECONNECTING');await page.locator('#livePlayerLoading').waitFor({state:'visible'});
      await page.evaluate(()=>state.live.client.connectionState='CONNECTED');await page.locator('#livePlayerLoading').waitFor({state:'hidden'});
      await page.evaluate(()=>{state.live.client.connectionState='DISCONNECTED';liveStatusText('합성 연결 오류',true);});assert.equal(await page.locator('#livePlayerLoading').isVisible(),false);assert.equal(await page.locator('.live-foot').isVisible(),true);await page.locator('.live-player-error').waitFor({state:'visible'});await page.locator('#liveVideoGrid').hover({force:true});await page.locator('[data-live-control="full"]').click();await page.waitForFunction(()=>!!document.fullscreenElement);assert.equal(await page.locator('.live-player-error').isVisible(),true,'terminal errors remain visible inside fullscreen');await page.evaluate(()=>document.exitFullscreen());
      await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true})));assert.equal(await page.locator('.live-player-controls').count(),0);
      await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));assert.equal(await page.locator('.live-player-controls').count(),1,'BFCache presentation restoration does not duplicate controls');
      assert.deepEqual(errors,[]);await context.close();reports.push({label:'web-live-controls',synthetic:true,actualBrowserVideo:true,sdkVolumeRouting:true,reconnect:true});
    }
    if(!baseline){
      // A web LIVE tile as subscribeLiveUser makes it, with a player box like the Agora SDK's inside: the video shows
      // uncovered. A host ID label (a div) once took the tile's full size from the player rule, and its dark blur
      // covered the whole video (Mac, 2026-12-20).
      const {context,page,errors}=await openFixture(browser,{width:1280,height:800});
      const tile=await page.evaluate(async()=>{
        const canvas=document.createElement('canvas');canvas.width=640;canvas.height=360;const g=canvas.getContext('2d');g.fillStyle='rgb(200,40,40)';g.fillRect(0,0,640,360);
        const tile=ensureLiveTile({uid:'synthetic-host-uid'});
        const player=document.createElement('div');player.style.cssText='width:100%;height:100%;position:relative;overflow:hidden;background-color:black';
        const video=document.createElement('video');video.muted=true;video.playsInline=true;video.srcObject=canvas.captureStream(5);player.append(video);tile.append(player);
        state.live.client={connectionState:'CONNECTED',remoteUsers:[],removeAllListeners(){},leave:async()=>{}};
        await video.play();
        await new Promise(resolve=>setTimeout(resolve,300));
        const r=video.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
        const blurred=[...tile.querySelectorAll('*')].filter(el=>{const s=getComputedStyle(el);return s.backdropFilter!=='none'||s.filter!=='none';}).length;
        return {text:tile.textContent,hit:hit===video?'video':hit?.className||hit?.tagName||null,blurred,size:[Math.round(r.width),Math.round(r.height)]};
      });
      assert.equal(tile.text.includes('synthetic-host-uid'),false,'the host ID is not shown over the LIVE video');
      assert.ok(tile.hit==='video'&&tile.blurred===0&&tile.size[0]>200,`nothing covers or blurs the LIVE video: ${JSON.stringify(tile)}`);
      // Idle LIVE hides the cursor with the controls, as the replay player does, over the whole stage (comments included);
      // moving the mouse brings both back (Mac, 2026-12-20: the cursor stayed over the video).
      await page.locator('#livePlayerLoading').waitFor({state:'hidden'});
      const centre=await page.locator('#liveVideoGrid video').evaluate(el=>{const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};});
      const idle=()=>page.evaluate(()=>document.querySelector('.live-player-controls').classList.contains('mvc-hidden'));
      const shown=()=>page.evaluate(()=>{const stage=document.querySelector('.live-player-stage');return [stage,...stage.querySelectorAll('*')].filter(el=>getComputedStyle(el).cursor!=='none').map(el=>el.className||el.tagName);});
      const videoCursor=()=>page.locator('#liveVideoGrid video').evaluate(el=>getComputedStyle(el).cursor);
      await page.mouse.move(centre.x,centre.y);await page.waitForFunction(()=>!document.querySelector('.live-player-controls').classList.contains('mvc-hidden'));
      assert.notEqual(await videoCursor(),'none','the cursor shows while the LIVE controls show');
      await page.waitForFunction(()=>document.querySelector('.live-player-controls').classList.contains('mvc-hidden'),null,{timeout:5000});
      assert.deepEqual(await shown(),[],'idle LIVE hides the cursor everywhere on the stage');
      await page.mouse.move(centre.x+24,centre.y+12);await page.waitForFunction(()=>!document.querySelector('.live-player-controls').classList.contains('mvc-hidden'));
      assert.equal(await idle(),false);assert.notEqual(await videoCursor(),'none','moving the mouse brings the LIVE cursor back');
      assert.deepEqual(errors,[]);await context.close();reports.push({label:'web-live-tile-uncovered',synthetic:true,idleCursorHidden:true});
    }
    if(!baseline){
      // The running time under the title counts from the broadcast start each whole second, like the app (00:21:49);
      // a mock replay shows none, and leaving LIVE stops the timer.
      const {context,page,errors}=await openFixture(browser,{width:1280,height:800});
      const first=await page.evaluate(()=>{state.live.room.startedAt=new Date(Date.now()-(21*60+49)*1000-200).toISOString();renderLiveEntrances();return document.querySelector('.live-elapsed').textContent;});
      assert.equal(first,'00:21:49','running time counts from the broadcast start');
      // The start time wins over the room's own createdAt and over a nested createdAt (the host account's),
      // whichever order the fields come in (user choice 2026-12-21); createdAt only when no start time is given.
      const picked=await page.evaluate(()=>{
        const ago=s=>new Date(Date.now()-s*1000-200).toISOString(),read=()=>{renderLiveEntrances();return document.querySelector('.live-elapsed').textContent;},out=[];
        state.live.room={id:'fixture-room',title:'따르르르릉',createdAt:ago(3600),host:{createdAt:ago(7200)},startedAt:ago(21*60+49)};out.push(read());
        state.live.room={id:'fixture-room',title:'따르르르릉',host:{createdAt:ago(7200),startedAt:ago(60)},startedAt:ago(21*60+49)};out.push(read());
        state.live.room={id:'fixture-room',title:'따르르르릉',host:{createdAt:ago(7200)},createdAt:ago(5*60)};out.push(read());
        state.live.room={id:'fixture-room',title:'따르르르릉',startedAt:ago(21*60+49)};out.push(read());return out;});
      assert.deepEqual(picked,['00:21:49','00:21:49','00:05:00','00:21:49'],'startedAt first; the room\'s own createdAt only as a fallback');
      await page.waitForFunction(()=>document.querySelector('.live-elapsed').textContent==='00:21:50',null,{timeout:2500});
      assert.equal(await page.evaluate(()=>{state.live.config.mock=true;renderLiveView();return document.querySelector('.live-elapsed').hidden;}),true,'a mock replay has no running time');
      await page.evaluate(()=>{state.live.config.mock=false;renderLiveView();});
      assert.equal(await page.locator('.live-elapsed').isVisible(),true);
      await page.evaluate(()=>setFilter('media'));await page.waitForTimeout(1200);
      assert.equal(await page.evaluate(()=>liveElapsedTimer),0,'leaving LIVE stops the running-time timer');
      assert.deepEqual(errors,[]);await context.close();reports.push({label:'live-running-time',synthetic:true});
    }
    if(!baseline){
      // The running time follows the server's clock (user choice 2026-12-24): a PC clock that is 25 seconds fast showed
      // 25 seconds too much. Setting the PC clock right while LIVE is open keeps it right; without an answer it is the PC clock.
      const {context,page,errors}=await openFixture(browser,{width:1280,height:800});
      let answers=true,asked=0;
      await page.route(url=>url.searchParams.has('clock'),route=>{asked++;assert.equal(route.request().method(),'HEAD');
        return answers ? route.fulfill({status:200,headers:{date:new Date().toUTCString()}}) : route.abort();});
      const start=fast=>page.evaluate(fast=>{window.realNow??=Date.now.bind(Date);window.fast=fast;Date.now=()=>realNow()+window.fast;
        Object.assign(liveClock,{offset:0,gap:null,askedAt:-Infinity});state.live.room={id:'fixture-room',title:'합성',startedAt:new Date(realNow()-600000).toISOString()};window.begun=realNow()-600000;renderLiveEntrances();},fast);
      // How far the shown time is from the true one, in seconds.
      const off=()=>page.evaluate(()=>{const [h,m,s]=document.querySelector('.live-elapsed').textContent.split(':').map(Number);return h*3600+m*60+s-(realNow()-begun)/1000;});
      const settles=async(low,high,what)=>{const until=Date.now()+4000;let value;do{value=await off();if(value>=low&&value<=high)return;await page.waitForTimeout(100);}while(Date.now()<until);assert.fail(`${what}: ${value.toFixed(1)} s off`);};
      for(const fast of [25000,-40000]){await start(fast);await settles(-2.2,1.2,`a PC clock ${fast/1000} s off`);}
      const before=asked;await page.waitForTimeout(1500);assert.equal(asked,before,'the clock is not asked again and again');
      await page.waitForTimeout(3700);await page.evaluate(()=>{window.fast=0;});await settles(-2.2,1.2,'the PC clock set right while LIVE is open');await page.waitForTimeout(1200);await settles(-2.2,1.2,'and it stays right');
      await start(300);await page.waitForTimeout(400);assert.equal(await page.evaluate(()=>liveClock.offset),0,'a clock that is right within a second is left alone');
      answers=false;await start(25000);await page.waitForTimeout(400);await settles(23.5,26.2,'no answer: the PC clock, as before');
      assert.deepEqual(errors,[]);await context.close();reports.push({label:'live-running-time-clock',synthetic:true});
    }
    if (!baseline) {
      const {context, page, errors} = await openFixture(browser, {width: 1440, height: 900}, true);
      await page.evaluate(async () => {
        setActiveAuth('synthetic-session', 'synthetic-device', 'synthetic-account');
        resolveAgoraJoinArgs = () => {};
        state.live.room.encryptionKey = 'x'.repeat(64); state.live.room.encryptionSalt = 'synthetic';
        await connectAgoraLive();
      });
      await sendFrame(page, 1);
      await page.evaluate(() => document.addEventListener('enterpictureinpicture', event => {
        window.pipFixtureDimensions = {width: event.pictureInPictureWindow.width, height: event.pictureInPictureWindow.height};
      }, true));
      await page.locator('#livePipBtn').click();
      await page.waitForFunction(() => document.pictureInPictureElement?.id === 'livePipVideo');
      const pip = await page.evaluate(() => {
        const video = document.pictureInPictureElement;
        window.pipFixtureTrack = video.srcObject.getVideoTracks()[0];
        return {width: video.videoWidth, height: video.videoHeight, muted: video.muted,
          audioTracks: video.srcObject.getAudioTracks().length, trackCount: video.srcObject.getTracks().length,
          sourcePreserved: document.getElementById('nativeLiveVideo').parentElement.id === 'liveVideoGrid',
          documentWindow: !!window.documentPictureInPicture?.window};
      });
      assert.deepEqual(pip, {width: 640, height: 360, muted: true, audioTracks: 0, trackCount: 1,
        sourcePreserved: true, documentWindow: false});
      const windowDimensions = await page.evaluate(() => pipFixtureDimensions);
      assert.ok(Math.abs(windowDimensions.width / windowDimensions.height - 16 / 9) < 0.04, 'actual PiP window uses landscape video aspect');
      await sendFrame(page, 2);
      await page.evaluate(async()=>{
        loadChannelVideos=async()=>{};
        loadReplayCenter=async()=>{};
        window.fixtureLiveSource=document.getElementById('nativeLiveVideo');
        window.fixtureLiveSequence=state.live.connectionSeq;
        renderLiveView();
        if(document.getElementById('nativeLiveVideo')!==fixtureLiveSource || !document.pictureInPictureElement) throw new Error('Same-room rerender interrupted PiP');
        await setLiveCenterMode('channel');
        if(!FrommLivePip.isParked() || state.live.centerMode!=='channel' || document.querySelector('#timeline #liveVideoGrid')) throw new Error('LIVE stage did not leave Channel free to render');
        await setLiveCenterMode('replay');
        await setFilter('media');
        if(!FrommLivePip.isParked() || state.filter!=='media' || !document.pictureInPictureElement) throw new Error('Native PiP stopped on Media');
      });
      const before = await page.locator('#livePipVideo').evaluate(video => video.getVideoPlaybackQuality().totalVideoFrames);
      const coveringTab = await context.newPage(); await coveringTab.goto('about:blank'); await coveringTab.bringToFront();
      assert.equal(await page.evaluate(()=>{
        const video=document.pictureInPictureElement;
        const source=document.getElementById('nativeLiveVideo');
        return !!video&&document.pictureInPictureElement===video&&source===window.fixtureLiveSource&&state.live.connectionSeq===window.fixtureLiveSequence;
      }),true,'another browser tab keeps the parked LIVE source and PiP window');
      const openerHidden = await page.evaluate(() => document.visibilityState === 'hidden');
      const openerFocused = await page.evaluate(() => document.hasFocus());
      let openerWindowState = 'not-measured';
      let windowSession, openerWindowId;
      if (process.env.PLAYWRIGHT_HEADLESS === 'false') {
        windowSession = await context.newCDPSession(page);
        openerWindowId = (await windowSession.send('Browser.getWindowForTarget')).windowId;
        await windowSession.send('Browser.setWindowBounds', {windowId: openerWindowId, bounds: {windowState: 'minimized'}});
        // The window manager applies the minimize request asynchronously.
        for (let attempt=0;attempt<20;attempt++) {
          openerWindowState = (await windowSession.send('Browser.getWindowBounds', {windowId: openerWindowId})).bounds.windowState;
          if (openerWindowState==='minimized') break;
          await new Promise(resolve=>setTimeout(resolve,50));
        }
        assert.equal(openerWindowState, 'minimized', 'isolated test browser opener is actually minimized');
      }
      // Chromium can keep a document with active video PiP "visible". Freeze
      // opener rAF explicitly so capture cannot accidentally depend on it.
      await page.evaluate(() => { window.requestAnimationFrame = () => 0; });
      for (let sequence = 3; sequence <= 18; sequence++) await sendFrame(page, sequence);
      await page.waitForFunction(before => document.getElementById('livePipVideo').getVideoPlaybackQuality().totalVideoFrames >= before + 5, before, {polling: 50});
      const after = await page.locator('#livePipVideo').evaluate(video => video.getVideoPlaybackQuality().totalVideoFrames);
      if (windowSession) {
        await windowSession.send('Browser.setWindowBounds', {windowId: openerWindowId, bounds: {windowState: 'normal'}});
        await windowSession.detach();
      }
      await coveringTab.close(); await page.bringToFront();
      await page.evaluate(async()=>{
        await setFilter('live'); await setLiveCenterMode('live');
        if(!document.querySelector('#timeline #liveVideoGrid').contains(fixtureLiveSource) || state.live.connectionSeq!==fixtureLiveSequence) throw new Error('LIVE did not reattach the original source');
      });
      const pixels = await page.locator('#livePipVideo').evaluate(video => {
        // Element screenshots show the browser's "playing in PiP" placeholder.
        // Sample the real decoded stream; this is not an OS-window screenshot.
        const canvas = document.createElement('canvas'); canvas.width = 640; canvas.height = 360;
        const ctx = canvas.getContext('2d'); ctx.drawImage(video, 0, 0);
        return {left: [...ctx.getImageData(10, 180, 1, 1).data], center: [...ctx.getImageData(320, 180, 1, 1).data], png: canvas.toDataURL('image/png')};
      });
      assert.ok(pixels.left.slice(0, 3).every(value => value < 3), 'portrait source is letterboxed');
      assert.ok(pixels.center.slice(0, 3).some(value => value > 30), 'actual decoded PiP stream contains video pixels');
      if (output) fs.writeFileSync(path.join(output, 'synthetic-captured-video-' + (channel || 'chromium') + '.png'), Buffer.from(pixels.png.split(',')[1], 'base64'));
      await page.evaluate(() => document.exitPictureInPicture());
      await page.waitForFunction(() => !document.getElementById('livePipVideo'));
      assert.equal(await page.evaluate(() => pipFixtureTrack.readyState), 'ended');
      await sendFrame(page, 19);
      await page.locator('#livePipBtn').click();
      await page.waitForFunction(() => !!document.pictureInPictureElement);
      // PiP's "back to tab" (left while still playing) from another app tab shows the same LIVE player again.
      await page.evaluate(async () => { window.liveFixtureClient = state.live.client; await setFilter('all'); await document.exitPictureInPicture(); });
      await page.waitForFunction(() => state.filter === 'live' && !!document.querySelector('#timeline #nativeLiveVideo') && !document.getElementById('livePipVideo'));
      assert.deepEqual(await page.evaluate(() => ({mode: state.live.centerMode, sameClient: state.live.client === window.liveFixtureClient, parked: FrommLivePip.isParked(), pip: !!document.pictureInPictureElement})),
        {mode: 'live', sameClient: true, parked: false, pip: false}, 'back to tab restores the parked LIVE stage without reconnecting');
      await sendFrame(page, 20);
      await page.waitForFunction(() => !document.querySelector('#livePipBtn').disabled);
      await page.locator('#livePipBtn').click();
      await page.waitForFunction(() => !!document.pictureInPictureElement);
      // Chrome's PiP close button pauses before leaving PiP; away from LIVE that ends the connection.
      await page.evaluate(async () => { await setFilter('all'); document.pictureInPictureElement.pause(); await document.exitPictureInPicture(); });
      await page.waitForFunction(() => !document.pictureInPictureElement && !document.getElementById('livePipVideo'));
      await page.waitForFunction(() => !state.live.client && !document.getElementById('nativeLiveVideo'));
      assert.deepEqual(errors, []);
      reports.push({label: 'native-video-pip', synthetic: true, actualBrowserVideoPip: true, ...pip,
        apiWindowDimensions: windowDimensions, decodedPixels: {left: pixels.left, center: pixels.center},
        openerHidden, openerFocused, openerWindowState, openerAnimationFrameFrozen: true,
        framesPresentedWithOpenerRafFrozen: after - before, acks: await page.evaluate(() => nativeFixtureAcks.length),
        closeStopsCaptureTrack: true, closeStopsParkedConnection: true, retainedAcrossViewerTabs: true, authenticatedMedia: false});
      await context.close();
    }
    if (!baseline) {
      const {context, page, errors, externalRequests} = await openFixture(browser, {width: 1440, height: 900}, true);
      await page.evaluate(async () => {
        // Retain the original Document PiP path when canvas/video PiP is unavailable.
        HTMLCanvasElement.prototype.captureStream = undefined;
        // Authoritative identity resolution is covered separately; only the Native
        // JPEG/ACK transport and PiP lifecycle are exercised by this fixture.
        setActiveAuth('synthetic-session', 'synthetic-device', 'synthetic-account');
        resolveAgoraJoinArgs = () => {};
        state.live.room.encryptionKey = 'x'.repeat(64);
        state.live.room.encryptionSalt = 'synthetic';
        await connectAgoraLive();
      });
      await sendFrame(page, 1);
      const button = page.locator('#livePipBtn');
      await page.waitForFunction(() => !document.querySelector('#livePipBtn')?.disabled);
      if (output) await page.screenshot({path: path.join(output, 'live-native-jpeg-desktop-' + (channel || 'chromium') + '.png')});
      const documentPip = await page.evaluate(() => typeof window.documentPictureInPicture?.requestWindow === 'function');
      assert.equal(documentPip, true, 'Chromium supports Document PiP on localhost');
      await button.click();
      await page.waitForFunction(() => documentPictureInPicture.window && !documentPictureInPicture.window.closed);
      await page.waitForFunction(() => documentPictureInPicture.window.document.querySelector('img')?.naturalWidth > 0);
      const opened = await page.evaluate(() => {
        const doc = documentPictureInPicture.window.document;
        return {bodyTags: [...doc.body.children].map(e => e.tagName), text: doc.body.textContent,
          windowDimensions: {width: documentPictureInPicture.window.innerWidth, height: documentPictureInPicture.window.innerHeight},
          forms: doc.querySelectorAll('form,input,textarea,button,.live-sub,.live-title,.live-video-label').length,
          mainConnected: document.querySelector('#nativeLiveVideo').isConnected,
          mainParent: document.querySelector('#nativeLiveVideo').parentElement.id,
          intrinsic: [doc.querySelector('img').naturalWidth, doc.querySelector('img').naturalHeight],
          objectFit: documentPictureInPicture.window.getComputedStyle(doc.querySelector('img')).objectFit};
      });
      assert.deepEqual(opened.bodyTags, ['IMG']); assert.equal(opened.text, ''); assert.equal(opened.forms, 0);
      assert.equal(opened.mainConnected, true); assert.equal(opened.mainParent, 'liveVideoGrid');
      assert.deepEqual(opened.intrinsic, [720, 1280]);
      assert.equal(opened.objectFit, 'contain');
      await page.evaluate(()=>setFilter('media'));
      assert.equal(await page.evaluate(()=>FrommLivePip.isParked()&&!!documentPictureInPicture.window),true);
      await sendFrame(page, 2);
      await page.waitForFunction(() => documentPictureInPicture.window.document.querySelector('img').src === document.querySelector('#nativeLiveVideo').src);
      const pipPage = context.pages().find(candidate => candidate !== page);
      let openerHiddenDuringFrame = false;
      if (pipPage) {
        await pipPage.bringToFront();
        const coveringTab = await context.newPage();
        await coveringTab.goto('about:blank'); await coveringTab.bringToFront();
        openerHiddenDuringFrame = await page.evaluate(() => document.visibilityState === 'hidden');
        await sendFrame(page, 3);
        await page.waitForFunction(() => documentPictureInPicture.window.document.querySelector('img').src === document.querySelector('#nativeLiveVideo').src);
        if (output) await pipPage.screenshot({path: path.join(output, 'live-video-only-pip-' + (channel || 'chromium') + '.png')});
        await coveringTab.close();
      }
      await page.evaluate(()=>setFilter('live'));
      assert.equal(await page.evaluate(()=>!!document.querySelector('#timeline #nativeLiveVideo')&&!!documentPictureInPicture.window),true);
      await page.evaluate(() => documentPictureInPicture.window.close());
      await page.waitForFunction(() => !documentPictureInPicture.window);
      await sendFrame(page, 4);
      assert.equal(await page.locator('#nativeLiveVideo').count(), 1, 'PiP close preserves main Native image');
      await page.bringToFront(); await button.click();
      await page.waitForFunction(() => !!documentPictureInPicture.window);
      await page.evaluate(async () => { await stopLivePlayback(); });
      await page.waitForFunction(() => !documentPictureInPicture.window);
      await page.evaluate(() => renderLiveView());
      assert.deepEqual(errors, []);
      assert.ok(externalRequests.every(url => !url.includes('frommyarti.com')));
      reports.push({label: 'native-document-pip', browser: channel || 'chromium', synthetic: true, authenticatedMedia: false,
        actualBrowserWindow: true, bodyTags: opened.bodyTags, sourceImagePreserved: true,
        apiWindowDimensions: opened.windowDimensions,
        acknowledgements: await page.evaluate(() => nativeFixtureAcks), pipWindowObservedByPlaywright: !!pipPage,
        openerHiddenDuringFrame,
        closePreservesMain: true, stopClosesPip: true});
      await context.close();
    }
    if (output) fs.writeFileSync(path.join(output, `${baseline ? 'before-' : ''}live-ui-pip-${channel || 'chromium'}.json`), JSON.stringify(reports, null, 2));
    console.log(JSON.stringify({checks: 'LIVE layout / rotating spinner / JPEG video PiP and Document fallback', browser: channel || 'chromium', baseline,
      viewports: reports.filter(r => /^live-\d/.test(r.label)).map(r => ({label: r.label, headerHeight: r.head.height, stageHeight: r.stage.height})),
      videoPip: reports.find(r => r.label === 'native-video-pip'), pip: reports.find(r => r.label === 'native-document-pip')}, null, 2));
  } finally {await browser.close();}
})().catch(error => {console.error(error); process.exitCode = 1;});
