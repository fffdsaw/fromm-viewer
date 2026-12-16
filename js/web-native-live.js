// Browser LIVE integration. The normal Viewer API/UI remains authoritative.
(() => {
  const pending = new Map();
  let id = 0, nativeSequence = 0, frames = 0;
  let performanceStarted = 0, performanceFrames = 0;
  let repaintFrame;
  let latestDecodedAt = 0, syntheticFrames = false;
  let rtc = null, rtcAt = 0, audio = null, audioAt = 0, web = null, webAt = 0, pipeline = null, pipelineAt = 0;
  let metricsEnabled = false, metricsSupported = false, metricEpoch = 0;
  const rtcFields = ['receivedWidth', 'receivedHeight', 'decoderFps', 'rendererFps', 'receivedBitrateKbps',
    'frameLossPercent', 'packetLossPercent', 'rxStreamType', 'videoE2eDelayMs', 'nativeAvSyncMs',
    'videoFrozenMs', 'videoFrozenPercent', 'audioNetworkDelayMs', 'audioJitterBufferMs', 'audioLossPercent', 'audioBitrateKbps', 'audioE2eDelayMs'];
  const latencyNames = ['captureEncode', 'ackRoundTrip', 'nativeIpc', 'transport', 'imageLoadDecode', 'imageDecode', 'repaintWait'];
  const latencyFields = latencyNames.flatMap(name => [name + 'AvgMs', name + 'MaxMs', name + 'Samples']);
  const samples = new Map();
  function sample(name, ms) {
    if (!Number.isFinite(ms) || ms < 0 || ms > 60000) return;
    const v = samples.get(name) || { sum: 0, max: 0, count: 0 };
    v.sum += ms; v.max = Math.max(v.max, ms); v.count++; samples.set(name, v);
  }
  function takeSamples() {
    const out = {};
    for (const [name, v] of samples) {
      out[name + 'AvgMs'] = Math.round(v.sum / v.count * 10) / 10;
      out[name + 'MaxMs'] = Math.round(v.max * 10) / 10; out[name + 'Samples'] = v.count;
    }
    samples.clear(); return out;
  }
  const metricSources = Object.freeze({
    rtcVideo:'Agora SDK 4.6.2 RemoteVideoStats: received resolution, decoder/renderer FPS, Kbps, loss %, stream 0=High/1=Low',
    rtcAudio:'Agora SDK 4.6.2 RemoteAudioStats; delays in ms. Audio state is SDK receiving state, not proof of speaker output.',
    nativeAvSyncMs:'SDK RemoteVideoStats.avSyncTimeMs; positive=audio leads video; negative=audio lags video; excludes JPEG/extension/web delay',
    pipeline:'Native capture+JPEG and matching ACK RTT interval average/max; milliseconds',
    nativeIpc:'player IPC send to Native main receipt; host clocks',
    transport:'Native main IPC receipt to page frame receipt (serialization/extension included); cross-process clock estimate, not network latency',
    imageLoadDecode:'page frame receipt to image load/decode completion; imageDecode is explicit decode() wait only',
    repaintWait:'decoded image to next coalesced requestAnimationFrame; displayFps is page update proxy, compositor presentation UNAVAILABLE',
    sourceResolution:'UNAVAILABLE: received/canvas resolution does not identify original broadcaster resolution'
  });
  function metricsSnapshot() {
    const now=performance.now(), enabled=!!nativeSequence && metricsEnabled;
    const fresh=(value,at)=>enabled && value && now-at<6500 ? {...value} : 'UNAVAILABLE';
    return {schemaVersion:1, enabled, nativeMetricsSupported:metricsSupported, sourceResolution:'UNAVAILABLE',
      rtc:fresh(rtc,rtcAt), audio:fresh(audio,audioAt), web:fresh(web,webAt), pipeline:fresh(pipeline,pipelineAt), sources:{...metricSources}};
  }
  window.FrommLiveMetrics = metricsSnapshot;
  function clearMetrics() {
    rtc=audio=web=pipeline=null;rtcAt=audioAt=webAt=pipelineAt=0;
    samples.clear();performanceStarted=0;performanceFrames=0;latestDecodedAt=0;metricEpoch++;
  }
  async function setMetrics(enabled) {
    const next=enabled===true && !!nativeSequence && metricsSupported;
    if(next===metricsEnabled) return next;
    const connection=nativeSequence;
    metricsEnabled=next;clearMetrics();
    const epoch=metricEpoch;
    try { await call('diagnostics',{enabled:next},3000); }
    catch { if(connection===nativeSequence && epoch===metricEpoch){metricsEnabled=false;clearMetrics();} }
    return metricsEnabled;
  }
  window.FrommSetLiveDiagnostics = setMetrics;
  function call(method, params = {}, timeout = 25000) {
    return new Promise((resolve, reject) => {
      const requestId = ++id;
      const timer = setTimeout(() => { pending.delete(requestId); reject(new Error('PC LIVE 연결 도구와 새 확장프로그램을 설치한 뒤 웹을 새로고침해주세요.')); }, timeout);
      pending.set(requestId, { resolve, reject, timer });
      window.postMessage({ protocol: 'fromm-native-v1', direction: 'page', value: { id: requestId, method, params } }, location.origin);
    });
  }
  window.addEventListener('message', event => {
    const m = event.data;
    if (event.source !== window || event.origin !== location.origin || m?.protocol !== 'fromm-native-v1' || m.direction !== 'extension') return;
    const value = m.value;
    if (Number.isSafeInteger(value?.id) && pending.has(value.id)) {
      const p = pending.get(value.id); clearTimeout(p.timer); pending.delete(value.id);
      value.ok ? p.resolve(value) : p.reject(new Error('PC LIVE 연결 실패 · ' + (/^[A-Z_]{1,64}$/.test(value.code) ? value.code : 'NATIVE_FAILED')));
      return;
    }
    if (value?.type === 'status' && value.value?.stage === 'native-disconnected') {
      for (const [key, p] of pending) { clearTimeout(p.timer); p.reject(new Error('PC LIVE 연결 도구를 설치하거나 다시 연결해주세요.')); pending.delete(key); }
    }
    const parked = window.FrommLivePip?.isParked();
    if (!nativeSequence || nativeSequence !== state.live.connectionSeq || (!parked && (state.filter !== 'live' || state.live.centerMode !== 'live'))) return;
    if (value?.type === 'status') {
      const stage = /^[a-z0-9-]{1,64}$/.test(value.value?.stage) ? value.value.stage : 'unknown';
      if(['rtc-video-stats','rtc-audio-stats','rtc-audio-state','pipeline-performance'].includes(stage) && !metricsEnabled) return;
      const details = { stage };
      for (const key of ['code', 'width', 'height', 'keyBytes', 'saltBytes', ...rtcFields, ...latencyFields,
        'targetFps', 'captureFps', 'ackWaitTicks', 'ackTimeouts', 'captureMisses']) if (Number.isFinite(value.value[key])) details[key] = value.value[key];
      if (typeof value.value.synthetic === 'boolean') details.synthetic = value.value.synthetic;
      recordLiveDiagnostic('native-' + stage, details);
      if(metricsEnabled){
        if(stage==='rtc-video-stats' && details.synthetic===false){rtc=details;rtcAt=performance.now();}
        else if(stage==='rtc-audio-stats' && details.synthetic===false){audio={...audio,...details};audioAt=performance.now();}
        else if(stage==='rtc-audio-state'){audio={...audio,audioReceiving:value.value.audioReceiving===true};audioAt=performance.now();}
        else if(stage==='pipeline-performance'){pipeline=details;pipelineAt=performance.now();}
      }
      if(stage==='rtc-unavailable' || stage==='left' || stage==='native-disconnected') clearMetrics();
      if (stage === 'join-succeeded') liveStatusText('LIVE 연결됨 · 영상 스트림 대기 중');
      else if (stage === 'audio-frame') liveStatusText('LIVE 소리 수신됨 · PC 연결 도구에서 재생');
      else if (stage.includes('failed') || stage === 'encryption-error' || stage === 'native-disconnected') liveStatusText('PC LIVE ' + stage, true);
      else if (stage === 'left') state.live.client=null;
      if(stage==='native-disconnected' || stage==='left'){
        nativeSequence=0;metricsEnabled=false;
        if(repaintFrame!==undefined) cancelAnimationFrame(repaintFrame);repaintFrame=undefined;
        state.live.client=null;
        if (parked) void stopLivePlayback();
      }
    }
    if (value?.type === 'frame' && Number.isSafeInteger(value.sequence) && value.sequence > 0 && typeof value.jpeg === 'string' && value.jpeg.length < 800000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(value.jpeg)) {
      const grid = document.getElementById('liveVideoGrid'); if (!grid) return;
      let image = document.getElementById('nativeLiveVideo');
      if (!image) {
        grid.replaceChildren(); image = document.createElement('img'); image.id = 'nativeLiveVideo'; image.alt = 'LIVE 영상';
        image.style.cssText = 'display:block;width:100%;height:100%;max-height:100%;object-fit:contain;background:#000'; grid.append(image);
      }
      const connection = nativeSequence;
      const measuring=metricsEnabled, epoch=metricEpoch;
      const receivedAt = measuring ? performance.now() : 0;
      syntheticFrames = value.synthetic === true;
      if(measuring){sample('nativeIpc', value.nativeIpcMs);sample('transport', performance.timeOrigin + receivedAt - value.sentAt);}
      const acknowledgeFrame = () => {
        if (connection === nativeSequence && connection === state.live.connectionSeq && image.isConnected) window.postMessage({ protocol: 'fromm-native-v1', direction: 'page', value: { id: ++id, method: 'frame-ack', params: { sequence: value.sequence } } }, location.origin);
      };
      image.onload = async () => {
        if (connection !== nativeSequence || connection !== state.live.connectionSeq || !image.isConnected) return;
        const decodeStarted = measuring ? performance.now() : 0;
        try { if (image.decode) await image.decode(); }
        catch { acknowledgeFrame(); return; }
        if (connection !== nativeSequence || connection !== state.live.connectionSeq || !image.isConnected) return;
        if(measuring && metricsEnabled && epoch===metricEpoch){
          const decodedAt=performance.now();sample('imageLoadDecode',decodedAt-receivedAt);
          if(image.decode)sample('imageDecode',decodedAt-decodeStarted);latestDecodedAt=decodedAt;
        }
        acknowledgeFrame();
        if (frames++ === 0) { recordLiveDiagnostic('native-web-frame', { mediaVerified: !syntheticFrames, synthetic: syntheticFrames }); liveStatusText('LIVE 재생 중 · PC 소리 출력'); }
        // At most one pending repaint, including while a web tab is hidden.
        // Several decoded images before one repaint count as one displayed frame.
        if (repaintFrame !== undefined) return;
        repaintFrame = requestAnimationFrame(() => {
          repaintFrame = undefined;
          if (connection !== nativeSequence || !image.isConnected) return;
          const now = performance.now();
          if(measuring && metricsEnabled && epoch===metricEpoch)sample('repaintWait',now-latestDecodedAt);
          // rAF is a scheduling proxy, not proof of compositor presentation.
          if (!performanceStarted) { performanceStarted = now; performanceFrames = 0; return; }
          performanceFrames++;
          if (now - performanceStarted >= 5000) {
            web = { targetFps: 30, displayFps: Math.round(performanceFrames * 10000 / (now - performanceStarted)) / 10,
              ...(metricsEnabled?takeSamples():{}), synthetic: syntheticFrames };
            webAt = now;
            recordLiveDiagnostic('native-web-performance', {targetFps:30,displayFps:web.displayFps,synthetic:syntheticFrames});
            performanceStarted = now; performanceFrames = 0;
          }
        });
      };
      image.onerror = acknowledgeFrame;
      image.src = value.jpeg;
    }
  });
  const originalConnect = connectAgoraLive;
  const originalStop = stopLivePlayback;
  const originalAudio = resumeLiveAudio;
  stopLivePlayback = async options => {
    const wasNative = nativeSequence;
    if (repaintFrame !== undefined) cancelAnimationFrame(repaintFrame);
    repaintFrame = undefined;
    nativeSequence = 0; frames = 0; performanceStarted = 0; performanceFrames = 0;
    metricsEnabled=false;metricsSupported=false;clearMetrics();
    const stopping = originalStop(options);
    if (wasNative) { try { await call('leave', {}, 3000); } catch {} }
    await stopping;
  };
  // Long broadcast keys now join in the browser first (site SDK build, see
  // AGORA_WEB_SDK_URL). The Windows PC LIVE tool stays as the fallback when the
  // browser join fails or the stream cannot be decrypted.
  const longKey = room => typeof room?.encryptionKey === 'string' && new TextEncoder().encode(room.encryptionKey).length > 62;
  const nativeFallback = () => /Windows/i.test(navigator.userAgent);
  connectAgoraLive = async options => {
    const room = state.live.room;
    if (!longKey(room)) return originalConnect(options);
    const requestSeq = state.live.requestSeq;
    let webError = null;
    try { await originalConnect(options); } catch (error) { webError = error; }
    if (requestSeq !== state.live.requestSeq) return;
    // Without a viewer token the browser cannot join at all; the PC tool enters on its own.
    if (!webError && !state.live.client && state.filter === 'live' && nativeFallback()) {
      recordLiveDiagnostic('web-long-key-fallback', { reason: 'no-web-join' });
      return connectNative();
    }
    if (!webError) {
      const client = state.live.client;
      client?.on?.('crypt-error', () => {
        if (!nativeFallback() || state.live.client !== client || requestSeq !== state.live.requestSeq) return;
        recordLiveDiagnostic('web-long-key-fallback', { reason: 'crypt-error' });
        connectNative().catch(error => { liveStatusText(liveErrorText(error), true); });
      });
      return;
    }
    if (!nativeFallback()) throw webError;
    recordLiveDiagnostic('web-long-key-fallback', { reason: 'join-failed', error: liveErrorDiagnostic(webError) });
    return connectNative();
  };
  const connectNative = async () => {
    const room = state.live.room;
    if (!room) return;
    resolveAgoraJoinArgs(room, state.live.tokenInfo, state.live.currentLiveRoomId);
    const requestSeq = state.live.requestSeq, generation = state.scanGeneration;
    await stopLivePlayback();
    if (requestSeq !== state.live.requestSeq || generation !== state.scanGeneration || state.filter !== 'live') return;
    const hello = await call('hello', {}, 4000);
    if (!hello.backgroundPlayer || !hello.frameAck || hello.targetFps !== 30 || !['1.0.7', '1.0.8', '1.0.9', '1.1.0', '1.1.1'].includes(hello.extensionVersion)) throw new Error('백그라운드 30fps 재생에는 PC LIVE 도구 0.4.0과 최신 확장이 필요합니다. PC LIVE 설치로 업데이트해 주세요.');
    const auth = currentAuth();
    const seq = ++state.live.connectionSeq; nativeSequence = seq; frames = 0;
    metricsSupported=hello.receiveMetrics===true && ['1.0.9', '1.1.0', '1.1.1'].includes(hello.extensionVersion);
    state.live.phase = 'native-join';
    state.live.audioBlocked = false;
    liveStatusText('PC LIVE 연결 중...');
    try {
      await call('join', { roomId: room.id, channelId: state.live.entry.channelId, uuid: auth.uuid, authToken: auth.token }, 35000);
      if (seq !== state.live.connectionSeq || requestSeq !== state.live.requestSeq) return;
      state.live.client = { removeAllListeners() {}, leave: async () => {}, remoteUsers: [] };
      liveStatusText('LIVE 연결 요청됨 · 영상 스트림 대기 중');
    } catch (error) { nativeSequence=0;metricsEnabled=false;clearMetrics();throw error; }
  };
  // Agora Native playout starts with join; browser autoplay does not govern it.
  resumeLiveAudio = () => nativeSequence ? Promise.resolve() : originalAudio();
  window.addEventListener('pagehide', () => { if (nativeSequence) window.postMessage({ protocol: 'fromm-native-v1', direction: 'page', value: { id: ++id, method: 'leave' } }, location.origin); });
})();
