'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {execFileSync} = require('node:child_process');
const {webcrypto} = require('node:crypto');
const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const channelScript = html.match(/<script id="channelVideosScript">([\s\S]*?)<\/script>/)[1];
function fn(name, source = html) {
  const match = source.match(new RegExp('^(?:async )?function ' + name + '\\([^]*?^}', 'm'));
  assert.ok(match, name);
  return match[0];
}
function setup(overrides = {}) {
  const calls = [], alerts = [], notices = [];
  let auth = {token: 'synthetic-session', uuid: 'synthetic-device', accountKey: 'synthetic-account'};
  const state = {filter: 'live', room: null, live: {centerMode: 'channel', entry: {}, channels: [], channelsLoaded: false, replayPosts: [{id: 'existing-replay'}], replaySelected: {id: 'existing-player'}, replayPlaylistCache: new Map()}};
  const historyCalls = [];
  const history = {
    state: null,
    replaceState(route, _title, url) {
      this.state = route;
      historyCalls.push({route, url, replace: true});
    },
    pushState(route, _title, url) {
      this.state = route;
      historyCalls.push({route, url});
    },
    back() {historyCalls.push({back: true});},
  };
  const context = vm.createContext({FrommVideoDownload:require('../js/web-video-download.js'),bindPostDownloadFeedback(){},showSaveNotice:message=>notices.push(message),setPostDownloadFeedback:(kind,post,b,phase,ratio)=>context.setDownloadButtonFeedback?.(b,phase,ratio),state, history, location: {href: 'https://viewer.test/index.html?v=1.08'}, Map, URL, URLSearchParams, Blob, Uint8Array, DataView, Intl, AbortController,
    sleep: async () => {}, viewerDesktop: {matches:true},
    setTimeout, clearTimeout, navigator: {userAgent: 'Windows'},
    document: {querySelector: () => null, body: {contains: () => true}},
    window: {addEventListener() {}, alert: message => alerts.push(message), crypto: webcrypto, scrollY: 172, scrollTo() {}},
    $: () => null, currentAuth: () => auth, renderLiveView() {}, disposeVideoQualityPlayer() {}, endLightboxPip() {}, videoQualityPlayers: {replay: null, channel: null}, safeErrorDetail: value => String(value),
    FROMM_CHANNEL_API_BASE: 'https://channel-api.frommyarti.com',
    replayChannelName: c => c.channelName || c.name || 'Artist', normalizeMediaUrl: value => value,
    isHttpMediaUrl: value => /^https?:\/\//.test(value || ''),
    localProxyUrl: value => value, friendlyNetworkError: e => e,
    frommApiRequest: async (api, options) => {
      calls.push({api, options});
      if (api === '/channels') return {data: {channels: [{id: 'a', channelName: 'A', isSubscribed: true}, {id: 'b', channelName: 'B', isSubscribed: true}, {id: 'locked', isSubscribed: false}]}};
      return {data: {posts: [{id: 'v1', type: 'video', isVisible: true, displayStartAt: 100}, {id: 'r1', type: 'live_record', num: 2, displayStartAt: 90}], isLast: false}};
    }, ...overrides});
  for (const name of ['replayStreamUrl', 'replayAuthParams', 'replaySignedUrl', 'replayCanonicalStreamUrl', 'rewriteReplayMediaPlaylist', 'parseReplayDownloadPlaylist', 'replayDownloadIv']) vm.runInContext(fn(name), context);
  vm.runInContext(channelScript, context);
  const s = vm.runInContext('channelVideoState', context);
  return {context, s, state, calls, alerts, notices, history, historyCalls, setAuth: value => {auth = value;}};
}
const deferred = () => {let resolve; const promise = new Promise(r => {resolve = r;}); return {resolve, promise};};

test('all inline scripts parse; tab order is LIVE → Replay → Channel', () => {
  for (const m of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)) new vm.Script(m[1]);
  const tabs = fn('liveCenterTabsHtml');
  assert.deepEqual([...tabs.matchAll(/data-live-center-mode="([^"]+)"/g)].map(m => m[1]), ['live', 'replay', 'channel']);
});
test('Channel player creates same-document history, while restoration never pushes a duplicate', async () => {
  const h = setup();
  await h.context.loadChannelVideos();
  await h.context.playChannelVideo('v1');
  assert.equal(h.historyCalls.length, 2);
  assert.equal(h.historyCalls[0].route.frommChannelList, true);
  assert.equal(h.history.state.frommChannel, true);
  assert.equal(h.history.state.postId, 'v1');
  assert.equal(h.history.state.channelId, 'a');
  assert.equal(new URL(h.historyCalls[1].url).hash, '#channel=a:v1');
  assert.equal(h.s.listScrollY, 172);
  h.context.returnToChannelList();
  assert.equal(h.historyCalls.at(-1).back, true);
  const previousCount = h.historyCalls.length;
  await h.context.playChannelVideo('v1', {pushHistory: false});
  assert.equal(h.historyCalls.length, previousCount);
});

test('Channel single-save queues a click during Replay or bulk save', async () => {
  for (const busy of ['replay', 'bulk']) {
    let picked = 0;
    const h = setup({createReplayDownloadSink: async () => {picked++;}});
    if (busy === 'replay') h.state.live.replayDownloading = true;
    else h.state.postBulkSaving = true;
    const pending=h.context.downloadChannelVideo({id:'one',_channelId:'a'});
    assert.equal(h.s.downloading,false);assert.equal(picked,1);
    h.state.live.replayDownloading=false;h.state.postBulkSaving=false;
    await h.context.drainPostDownloads();await pending;
  }
});

test('Replay download and Native transport/auth contracts remain protected around manual quality playback', () => {
  const baseline = execFileSync('git', ['show', 'd4d9c2f:index.html'], {cwd: root, encoding: 'utf8', maxBuffer: 4e6});
  const names = [...baseline.matchAll(/^(?:async )?function ((?:\w*Replay\w*)|(?:replay\w+)|(?:visibleReplayPosts)|(?:returnToReplayList))\(/gm)].map(m => m[1]);
  assert.ok(names.length > 30);
  // Subscribed-only selection (visibleReplayPosts/replayHasMore) and shared save guards evolve;
  // first-valid/legacy selection and scoped paging have dedicated coverage below;
  // automatic list pagination has its own browser coverage; stream fetching,
  // decryption and download wire paths remain unchanged. Playback/source selection
  // now has dedicated real HLS quality-switch and lifecycle tests.
  for (const name of names.filter(name => !['downloadReplayStream','renderReplayView', 'visibleReplayPosts', 'replayHasMore', 'createReplayDownloadSink', 'downloadReplayPost', 'ensureReplayChannels', 'fetchReplayPage', 'prefetchReplayPage', 'prefetchReplayPages', 'scheduleReplayPrefetch', 'runReplayBatches', 'loadReplayCenter', 'setReplayFilter', 'renderReplayPlayerView', 'stopReplayPlayback', 'replayVariantFromMaster', 'resolveReplayMediaPlaylist', 'attachReplayVideo', 'fetchReplayPostDetail'].includes(name))) {
    const previous=fn(name,baseline);
    // Leaving a Replay keeps one that is playing in PiP, and opening another ends any PiP (browser coverage: replay-player).
    // (One date formatter for all cards since 2026-12-30: the same format.)
    const expected=name==='replayDateLabel'?previous.replace('minute:"2-digit"','minute:"2-digit",hourCycle:"h23"')
        .replace(/  return d\.toLocaleString\("ko-KR",(\{.*\})\);/,'  // (One formatter for all: making it anew for every card took longer than the card.)\r\n  return (replayDateLabel.format ||= new Intl.DateTimeFormat("ko-KR",$1)).format(d);'):
      // Back follows only Replay entries this page pushed; an earlier load's entry shows the
      // list in place (browser coverage: card-preview "Replay Back after a reload").
      name==='returnToReplayList'?previous.replace('stopReplayPlayback();','stopReplayPlayback({keepPip:true});')
        .replace('  if(history.state?.frommReplay){\r\n',
        '  // Back only to a list this page put behind the player. An entry from an earlier load\r\n'+
        '  // (reload, restored tab) does not prove there is one; going back there would reopen\r\n'+
        '  // that Replay from 0:00 instead of showing the list.\r\n'+
        '  if(history.state?.frommReplay && replayHistoryEntries.has(history.state.entry)){\r\n')
        .replace('    return;\r\n  }\r\n\r\n','    return;\r\n  }\r\n  if(history.state?.frommReplay) history.replaceState(null,"",replayListUrl());\r\n\r\n'):
      name==='playReplay'?previous.replace('  stopReplayPlayback();\r\n  const playSeq=++state.live.replayPlaySeq;',
        '  // The same Replay still playing in PiP comes back as it is.\r\n'+
        '  const resume=parkedVideoPip("replay",found);\r\n'+
        '  if(!resume){endOtherVideoPips("replay");stopReplayPlayback();}\r\n  const playSeq=resume ? state.live.replayPlaySeq : ++state.live.replayPlaySeq;')
        .replace('  state.live.replaySelected={...found};',
        '  if(resume){\r\n    state.live.replaySelected=resume;\r\n    state.live.replayPlayerError="";\r\n    renderLiveView();\r\n    return;\r\n  }\r\n  state.live.replaySelected={...found};')
        .replace('    history.pushState({frommReplay:true,postId:String(postId),channelId:String(channelId)},',
        '    const entry=window.crypto?.randomUUID?.() || `replay-${Date.now()}-${Math.random()}`;\r\n'+
        '    replayHistoryEntries.add(entry);\r\n'+
        '    history.pushState({frommReplay:true,postId:String(postId),channelId:String(channelId),entry},'):previous;
    assert.equal(fn(name),expected,name);
  }
  const normalize=source=>source.replace(/\r\n/g,'\n');
  for(const file of ['native-live/src/native-wire.cjs','native-live/src/native-relay.cjs']){
    const bytes=execFileSync('git',['show',`5f47f97:${file}`],{cwd:root});
    assert.equal(normalize(fs.readFileSync(path.join(root,file),'utf8')),normalize(bytes.toString('utf8')),file);
  }
  const native=fs.readFileSync(path.join(root,'native-live/src/player-preload.cjs'),'utf8');
  const baselineNative=execFileSync('git',['show','5f47f97:native-live/src/player-preload.cjs'],{cwd:root,encoding:'utf8'});
  for(const name of ['loadEngine','attachRemoteVideo'])assert.equal(normalize(fn(name,native)),normalize(fn(name,baselineNative)));
  const contracts=fs.readFileSync(path.join(root,'native-live/src/contracts.cjs'),'utf8');
  const baselineContracts=execFileSync('git',['show','5f47f97:native-live/src/contracts.cjs'],{cwd:root,encoding:'utf8'});
  for(const name of ['apiRequest','salt32','token007','enterEnvelope'])assert.equal(normalize(fn(name,contracts)),normalize(fn(name,baselineContracts)),name);
  // Opt-in measurements intentionally extend FramePump/status/bridge messages;
  // their ACK, lifecycle, authorization and disabled-path behavior has dedicated tests.

});

test('only subscribed channels and uploaded visible videos; raw cursor preserves mixed pages', async () => {
  const h = setup();
  await h.context.loadChannelVideos();
  assert.deepEqual(h.state.live.channels.map(c => c.id), ['a', 'b']);
  assert.equal(h.s.channelId, 'a');
  assert.equal(h.s.pages.get('a').posts.length, 1);
  assert.equal(h.s.pages.get('a').lastPost.id, 'r1');
  h.context.frommApiRequest = async (api, options) => {
    assert.deepEqual({...options.query}, {labelId: 0, channelId: 'a', limit: 50, postId: 'r1', num: 2, displayStartAt: 90});
    return {data: {posts: [{id: 'v1', type: 'video', displayStartAt: 100}, {id: 'hidden', type: 'video', isVisible: false}, {id: 'v2', type: 'video', displayStartAt: 50}], isLast: true}};
  };
  await h.context.loadChannelVideos({loadMore: true});
  assert.deepEqual(Array.from(h.s.pages.get('a').posts, p => p.id), ['v1', 'v2']);
  assert.equal(h.s.pages.get('a').isLast, true);
  assert.equal(h.state.live.replayPosts[0].id, 'existing-replay');
  assert.equal(h.state.live.replaySelected.id, 'existing-player');
});

test('a page without uploads still offers pagination; repeated cursors stop without skipping a failed page', async () => {
  const h = setup({frommApiRequest: async api => api === '/channels' ? {data: {channels: [{id: 'a', isSubscribed: true}]}} : {data: {posts: [{id: 'r', type: 'live_record', num: 3, displayStartAt: 80}], isLast: false}}});
  await h.context.loadChannelVideos();
  const p = h.s.pages.get('a');
  assert.equal(p.posts.length, 0);
  assert.equal(p.isLast, false);
  await h.context.loadChannelVideos({loadMore: true});
  assert.match(h.s.error, /다음 페이지/);
  assert.equal(p.lastPost.id, 'r');
});

test('preferred existing channel selection is reused, per-channel pages stay separate', async () => {
  const h = setup(); h.s.channelId = 'b';
  await h.context.loadChannelVideos();
  assert.equal(h.s.channelId, 'b');
  await h.context.selectChannelVideos('a');
  assert.equal(h.s.pages.size, 2);
  assert.equal(h.s.pages.get('a').posts[0]._channelId, 'a');
  await h.context.selectChannelVideos('locked');
  assert.equal(h.s.channelId, 'a');
});

test('auth failure remains retryable and does not populate content', async () => {
  let requests = 0;
  const h = setup({frommApiRequest: async () => {requests++; throw Object.assign(new Error('HTTP 403'), {status: 403});}});
  await h.context.loadChannelVideos();
  assert.match(h.s.error, /403/);
  assert.equal(h.s.loading, false);
  assert.equal(h.s.pages.size, 0);
  assert.equal(requests, 1);
});

test('one load-more skips Replay-only, hidden and duplicate-only pages until a new upload appears', async () => {
  const h = setup(); await h.context.loadChannelVideos();
  const cursors = [];
  h.context.frommApiRequest = async (_api, options) => {
    cursors.push(options.query.postId);
    const posts = options.query.postId === 'r1' ? [{id: 'r2', type: 'live_record'}]
      : options.query.postId === 'r2' ? [{id: 'v1', type: 'video', displayStartAt: 100}, {id: 'hidden', type: 'video', isVisible: false}, {id: 'r3', type: 'live_record'}]
        : [{id: 'v2', type: 'video', displayStartAt: 50}];
    return {data: {posts, isLast: false}};
  };
  await h.context.loadChannelVideos({loadMore: true});
  assert.deepEqual(cursors, ['r1', 'r2', 'r3']);
  assert.deepEqual(Array.from(h.s.pages.get('a').posts, p => p.id), ['v1', 'v2']);
  assert.equal(h.s.error, ''); assert.equal(h.s.notice, ''); assert.equal(h.s.loading, false);
});

test('first load automatically passes a Replay-only page', async () => {
  let pages = 0;
  const h = setup({frommApiRequest: async api => api === '/channels' ? {data: {channels: [{id: 'a', isSubscribed: true}]}}
    : {data: {posts: ++pages === 1 ? [{id: 'r1', type: 'live_record'}] : [{id: 'v', type: 'video'}], isLast: false}}});
  await h.context.loadChannelVideos();
  assert.equal(pages, 2); assert.equal(h.s.pages.get('a').posts[0].id, 'v');
});

test('sparse feeds stop at five successful pages and continue from the saved cursor', async () => {
  let pages = 0;
  const cursors = [];
  const h = setup({frommApiRequest: async (api, options) => {
    if (api === '/channels') return {data: {channels: [{id: 'a', isSubscribed: true}]}};
    cursors.push(options.query.postId);
    pages++;
    return {data: {posts: pages <= 5 ? [{id: `r${pages}`, type: 'live_record'}] : [{id: 'v', type: 'video'}], isLast: false}};
  }});
  await h.context.loadChannelVideos();
  assert.equal(pages, 5); assert.match(h.s.notice, /이어서 확인/); assert.equal(h.s.loading, false);
  await h.context.loadChannelVideos({loadMore: true});
  assert.equal(cursors.at(-1), 'r5'); assert.equal(pages, 6); assert.equal(h.s.notice, '');
  assert.equal(h.s.pages.get('a').posts[0].id, 'v');
});

test('temporary network/503 failure retries the same page while preserving visible uploads', async () => {
  for (const status of [0, 503]) {
    const h = setup(); await h.context.loadChannelVideos();
    const cursors = [];
    h.context.frommApiRequest = async (_api, options) => {
      cursors.push(options.query.postId);
      if (cursors.length === 1) throw Object.assign(new Error('temporary network error'), {status});
      return {data: {posts: [{id: 'v2', type: 'video'}], isLast: true}};
    };
    await h.context.loadChannelVideos({loadMore: true});
    assert.deepEqual(cursors, ['r1', 'r1']); assert.equal(h.s.pages.get('a').posts.length, 2); assert.equal(h.s.error, '');
  }
});

test('a failure after skipping a page keeps the successful cursor and retries the failed cursor', async () => {
  const h = setup(); await h.context.loadChannelVideos();
  let fail = true; const cursors = [];
  h.context.frommApiRequest = async (_api, options) => {
    cursors.push(options.query.postId);
    if (options.query.postId === 'r1') return {data: {posts: [{id: 'r2', type: 'live_record'}], isLast: false}};
    if (fail) throw Object.assign(new Error('HTTP 503'), {status: 503});
    return {data: {posts: [{id: 'v2', type: 'video'}], isLast: true}};
  };
  await h.context.loadChannelVideos({loadMore: true});
  assert.deepEqual(cursors, ['r1', 'r2', 'r2', 'r2']); assert.equal(h.s.pages.get('a').lastPost.id, 'r2');
  assert.match(h.s.error, /503/); assert.equal(h.s.pages.get('a').posts.length, 1);
  fail = false; await h.context.loadChannelVideos({loadMore: true});
  assert.equal(cursors.at(-1), 'r2'); assert.equal(h.s.pages.get('a').posts.length, 2);
});

test('an empty nonterminal response retries without marking the feed complete', async () => {
  const h = setup(); await h.context.loadChannelVideos();
  let requests = 0;
  h.context.frommApiRequest = async () => ({data: {posts: ++requests === 1 ? [] : [{id: 'v2', type: 'video'}], isLast: requests === 1 ? false : true}});
  await h.context.loadChannelVideos({loadMore: true});
  assert.equal(requests, 2); assert.equal(h.s.pages.get('a').posts.length, 2);
  const h2 = setup(); await h2.context.loadChannelVideos();
  h2.context.frommApiRequest = async () => ({data: {posts: [], isLast: false}});
  await h2.context.loadChannelVideos({loadMore: true});
  assert.equal(h2.s.pages.get('a').isLast, false); assert.equal(h2.s.pages.get('a').lastPost.id, 'r1'); assert.ok(h2.s.error);
});

test('terminal empty page reports completion, while a missing session releases the loading state', async () => {
  const h = setup(); await h.context.loadChannelVideos();
  h.context.frommApiRequest = async () => ({data: {posts: [], isLast: true}});
  await h.context.loadChannelVideos({loadMore: true});
  assert.equal(h.s.pages.get('a').isLast, true); assert.match(h.s.notice, /모두 확인/);
  h.setAuth({token: '', uuid: ''}); await h.context.loadChannelVideos({refresh: true});
  assert.equal(h.s.loading, false); assert.match(h.s.error, /로그인 세션/);
});

test('request timeout aborts and bounds retries, even if a transport ignores AbortSignal', async () => {
  const signals = [];
  const h = setup({setTimeout: callback => {queueMicrotask(callback); return 1;}, clearTimeout() {},
    frommApiRequest: (_api, options) => {signals.push(options.signal); return new Promise(() => {});}});
  await h.context.loadChannelVideos();
  assert.equal(signals.length, 3); assert.ok(signals.every(signal => signal.aborted));
  assert.equal(h.s.loading, false); assert.match(h.s.error, /응답이 늦어/); assert.equal(h.s.requestAbort, null);
});

test('logout discards late channel discovery and late media pages', async () => {
  for (const stage of ['channels', 'posts']) {
    const d = deferred();
    const h = setup({frommApiRequest: () => d.promise});
    if (stage === 'posts') {h.state.live.channelsLoaded = true; h.state.live.channels = [{id: 'a'}];}
    const request = h.context.loadChannelVideos();
    await Promise.resolve();
    h.context.resetChannelVideos(); h.setAuth({token: '', uuid: '', accountKey: ''});
    d.resolve({data: {channels: [{id: 'a', isSubscribed: true}], posts: [{id: 'v', type: 'video'}]}});
    await request;
    assert.equal(h.s.pages.size, 0); assert.equal(h.s.loading, false);
    if (stage === 'channels') assert.equal(h.state.live.channelsLoaded, false);
  }
});

test('channel switch rejects an older response and refresh rejects late pages', async () => {
  const d = deferred(); const h = setup();
  await h.context.loadChannelVideos();
  h.context.frommApiRequest = (_api, options) => options.channelId === 'a' ? d.promise : Promise.resolve({data: {posts: [{id: 'b1', type: 'video'}], isLast: true}});
  const old = h.context.loadChannelVideos({loadMore: true});
  await h.context.selectChannelVideos('b');
  d.resolve({data: {posts: [{id: 'stale', type: 'video'}], isLast: true}}); await old;
  assert.equal(h.s.channelId, 'b');
  assert.equal(h.s.pages.get('a').posts.some(p => p.id === 'stale'), false);
  assert.equal(h.s.pages.get('b').posts[0].id, 'b1');
});

test('play permission is fresh and uploaded URL never receives the live_record filename rewrite', async () => {
  const h = setup(); await h.context.loadChannelVideos();
  let count = 0;
  h.context.frommApiRequest = async (api, options) => {
    count++; assert.equal(api, '/media/posts/v1'); assert.equal(options.channelId, 'a');
    return {data: {post: {id: 'v1', type: 'video', url: 'https://cdn.example/upload_original.m3u8?CloudFront-Policy=synthetic'}}};
  };
  await h.context.playChannelVideo('v1');
  assert.match(h.s.selected._streamUrl, /upload_original\.m3u8/);
  await h.context.playChannelVideo('v1'); assert.equal(count, 2);
  h.context.frommApiRequest = async () => {throw new Error('HTTP 403');};
  await h.context.playChannelVideo('v1'); assert.match(h.s.playerError, /403/);
  assert.equal(h.s.selected._streamUrl, undefined);
});

test('non-video, hidden, unsafe detail URL and late playback cannot mount a player', async () => {
  for (const post of [{type: 'live_record'}, {type: 'video', isVisible: false}, {type: 'video', url: 'javascript:alert(1)'}]) {
    const h = setup(); await h.context.loadChannelVideos();
    h.context.frommApiRequest = async () => ({data: {post}});
    await h.context.playChannelVideo('v1'); assert.ok(h.s.playerError);
  }
  const d = deferred(); const h = setup(); await h.context.loadChannelVideos();
  h.context.frommApiRequest = () => d.promise;
  const play = h.context.playChannelVideo('v1'); h.context.stopChannelVideoPlayback();
  d.resolve({data: {post: {type: 'video', url: 'https://cdn.example/a.m3u8'}}}); await play;
  assert.equal(h.s.selected, null);
});

test('HLS player propagates signed parameters, owns blobs/Hls and ignores stale attach', async () => {
  const events = new Map(), instances = [], revoked = [];
  class Hls {static isSupported() {return true;} static Events = {MANIFEST_PARSED: 'ready', ERROR: 'error'}; static ErrorTypes = {NETWORK_ERROR: 'network', MEDIA_ERROR: 'media'};
    constructor() {instances.push(this);} loadSource(url) {this.url = url;} attachMedia(video) {this.video = video;} on(event, cb) {events.set(event, cb);} destroy() {this.destroyed = true;} startLoad() {this.retried = true;}}
  const blobs = [];
  const h = setup({URL: class extends URL {static createObjectURL(b) {blobs.push(b); return 'blob:synthetic';} static revokeObjectURL(url) {revoked.push(url);}},
    ensureReplayHlsSdk: async () => Hls,
    fetch: async () => ({ok:true, text:async ()=>'#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI="key"\nsegment.ts'}),
  });
  h.context.window.URL=h.context.URL;h.context.window.Blob=Blob;h.context.window.document=h.context.document;
  vm.runInContext(html.slice(html.indexOf('// Playback-only rendition state.'),html.indexOf('function replayVariantFromMaster(')),h.context);
  const video = {play:async()=>{},addEventListener(){},removeEventListener(){},volume:1,muted:false,playbackRate:1,currentTime:0,paused:false};
  await h.context.attachChannelVideo('https://cdn.example/p/list.m3u8?Policy=synthetic', video, 0);
  assert.equal(instances.length, 1);
  const text = await blobs[0].text(); assert.match(text, /key\?Policy=synthetic/); assert.match(text, /segment.ts\?Policy=synthetic/);
  events.get('error')(null, {fatal: true, type: 'network'}); assert.equal(instances[0].retried, true);
  h.context.stopChannelVideoPlayback(); assert.equal(instances[0].destroyed, true); assert.deepEqual(revoked, ['blob:synthetic']);
  await h.context.attachChannelVideo('https://cdn.example/p/list.m3u8?Policy=synthetic', video, 0); assert.equal(instances.length, 1);
});

test('existing AES-128 downloader decrypts ordered segments using the fresh channel detail', async () => {
  const keyBytes = Uint8Array.from({length: 16}, (_, i) => i);
  const key = await webcrypto.subtle.importKey('raw', keyBytes, 'AES-CBC', false, ['encrypt']);
  const plain = [Uint8Array.from([1, 2, 3]), Uint8Array.from([4, 5, 6])];
  const encrypted = await Promise.all(plain.map((p, i) => {const iv = new Uint8Array(16); new DataView(iv.buffer).setUint32(12, 10 + i, false); return webcrypto.subtle.encrypt({name: 'AES-CBC', iv}, key, p);}));
  const output = [], requested = [];
  const h = setup({createReplayDownloadSink: async () => ({filename: 'synthetic.ts', writable: {write: async b => output.push(Buffer.from(b)), close: async () => {}}, chunks: null}),
    resolveReplayMediaPlaylist: async () => ({authParams: new URLSearchParams('Policy=synthetic'), mediaUrl: 'https://cdn.example/list.m3u8', mediaText: '#EXTM3U\n#EXT-X-MEDIA-SEQUENCE:10\n#EXT-X-KEY:METHOD=AES-128,URI="key"\n1.ts\n2.ts'}),
    fetch: async url => {requested.push(url);const data=url.includes('/key?')?keyBytes:encrypted[url.includes('/1.ts?')?0:1];return new Response(data,{headers:{'content-length':data.byteLength}});},
  });
  vm.runInContext(fn('downloadReplayStream'), h.context);
  await h.context.loadChannelVideos();
  h.context.frommApiRequest = async () => ({data: {post: {id: 'v1', type: 'video', url: 'https://cdn.example/upload.m3u8?CloudFront-Policy=synthetic'}}});
  await h.context.downloadChannelVideo(h.s.pages.get('a').posts[0]);
  assert.deepEqual(Buffer.concat(output), Buffer.from([1, 2, 3, 4, 5, 6]));
  assert.equal(requested.length, 3); assert.ok(requested.every(url => url.endsWith('?Policy=synthetic')));
  assert.equal(h.alerts.length, 0); assert.equal(h.s.downloading, false);
});

test('cancelled save picker requests no signed URL; denied downloads abort without transfer', async () => {
  const h = setup({createReplayDownloadSink: async () => null}); await h.context.loadChannelVideos();
  const count = h.calls.length;
  await h.context.downloadChannelVideo(h.s.pages.get('a').posts[0]); assert.equal(h.calls.length, count);
  let aborted = false, transfers = 0;
  h.context.createReplayDownloadSink = async () => ({writable: {abort: async () => {aborted = true;}}});
  h.context.frommApiRequest = async () => {throw new Error('HTTP 403');};
  h.context.downloadReplayStream = async () => {transfers++;};
  await h.context.downloadChannelVideo(h.s.pages.get('a').posts[0]);
  assert.equal(aborted, true); assert.equal(transfers, 0); assert.match(h.notices[0], /403/);assert.deepEqual(h.alerts,[]);
});

test('existing session request helper supplies authorization, stable UUID and channel-id', async () => {
  let request;
  const h = setup({FROMM_API_BASE: 'https://api.frommyarti.com', buildTrustedApiUrl: (api, base) => new URL(api, base), recordApiDiagnostic() {},
    fetch: async (url, options) => {request = {url, options}; return {ok: true, status: 200, text: async () => '{"success":true,"data":{"posts":[]}}'};},
  });
  vm.runInContext(fn('frommApiRequest'), h.context);
  await h.context.frommApiRequest('/media/posts', {base: 'https://channel-api.frommyarti.com', channelId: 'a', query: {labelId: 0, channelId: 'a', limit: 50}});
  assert.equal(request.options.headers.Authorization, 'Bearer synthetic-session');
  assert.equal(request.options.headers.uuid, 'synthetic-device'); assert.equal(request.options.headers['channel-id'], 'a');
  assert.match(request.url, /labelId=0&channelId=a&limit=50/);
  assert.equal('signal' in request.options, false);
  const controller = new AbortController();
  await h.context.frommApiRequest('/media/posts', {signal: controller.signal});
  assert.equal(request.options.signal, controller.signal);
  h.setAuth({token: '', uuid: ''});
  await assert.rejects(h.context.frommApiRequest('/channels'), /먼저 연결/);
});

for(const [channels,value,expected] of [[[],"all",""],[[{id:"a"}],"all","a"],[[{id:"a"},{id:"b"}],"b","b"],[[{id:"a"},{id:"b"}],"missing","a"]])test(`shared subscribed channel selection ${value} -> ${expected}`,()=>{const h=setup();h.state.live.channels=channels;h.state.live.channelsLoaded=true;h.state.live.replayFilter=value;assert.equal(h.context.normalizeReplayChannelSelection(),expected);assert.equal(h.context.subscribedChannelSelection(value),expected);});
test('valid pending Replay selection survives subscription fetch; legacy all never exposes other-channel posts',()=>{const h=setup();h.state.live.replayFilter='b';assert.equal(h.context.normalizeReplayChannelSelection(),'');assert.equal(h.state.live.replayFilter,'b');h.state.live.channels=[{id:'a'},{id:'b'}];h.state.live.channelsLoaded=true;assert.equal(h.context.normalizeReplayChannelSelection(),'b');vm.runInContext(fn('visibleReplayPosts'),h.context);h.state.live.replayPosts=[{id:'a1',_channelId:'a'},{id:'b1',_channelId:'b'}];assert.equal(h.context.visibleReplayPosts()[0].id,'b1');h.state.live.replayFilter='all';assert.deepEqual(Array.from(h.context.visibleReplayPosts(),p=>p.id),['a1']);h.state.live.channels=[];assert.equal(h.context.visibleReplayPosts().length,0);});

test('Channel photos isolate pages, filter images, and keep the raw cursor across photo-empty pages',async()=>{
  const h=setup();await h.context.loadChannelVideos();
  h.s.mediaType='image';let requests=0;const cursors=[];
  h.context.frommApiRequest=async(_path,{query})=>{
    cursors.push(query.postId);requests++;
    return {data:requests===1?{posts:[{id:'video-tail',type:'video',num:4,displayStartAt:8}],isLast:false}:{posts:[{id:'album',type:'image',urls:['https://fixture.test/1.jpg']},{id:'hidden-album',type:'image',isVisible:false}],isLast:true}};
  };
  await h.context.loadChannelVideos();
  const photos=h.context.channelVideoPage();
  assert.deepEqual(cursors,[undefined,'video-tail']);
  assert.deepEqual(Array.from(photos.posts,p=>p.id),['album']);assert.equal(photos.isLast,true);
  h.s.mediaType='video';assert.deepEqual(Array.from(h.context.channelVideoPage().posts,p=>p.id),['v1']);
});

test('photo detail validates permission/type/album URLs and original URLs only change for official content hosts',async()=>{
  const h=setup();await h.context.loadChannelVideos();h.s.mediaType='image';
  vm.runInContext(fs.readFileSync(path.join(root,'js/web-channel-photos.js'),'utf8'),h.context);
  const post={id:'album',type:'image',_channelId:'a'};
  h.context.frommApiRequest=async()=>({data:{post:{...post,urls:['https://fixture.test/photo.webp']}}});
  assert.equal((await h.context.fetchChannelPhotoDetail(post)).urls.length,1);
  for(const detail of [{...post,type:'video',url:'https://fixture.test/v.m3u8'},{...post,urls:['javascript:bad']},{...post,urls:[]},{...post,isVisible:false,urls:['https://fixture.test/x.jpg']}]){
    h.context.frommApiRequest=async()=>({data:{post:detail}});
    await assert.rejects(()=>h.context.fetchChannelPhotoDetail(post));
  }
  assert.equal(h.context.channelPhotoOriginal('https://channel-contents.frommyarti.com/album/p_720x1080.webp?key=synthetic'),'https://channel-contents.frommyarti.com/album/p.jpg?key=synthetic');
  assert.equal(h.context.channelPhotoOriginal('https://fixture.test/photo.webp'),'https://fixture.test/photo.webp');
  const gate=deferred();h.context.frommApiRequest=()=>gate.promise;
  const pending=h.context.fetchChannelPhotoDetail(post);h.setAuth({token:'changed',uuid:'changed'});gate.resolve({data:{post:{...post,urls:['https://fixture.test/x.jpg']}}});
  await assert.rejects(()=>pending,/세션/);
});

test('album folder save keeps partial selection, skips identical retries, and preserves different files with the same name',async()=>{
  const h=setup();await h.context.loadChannelVideos();h.s.mediaType='image';
  vm.runInContext(fs.readFileSync(path.join(root,'js/web-channel-photos.js'),'utf8'),h.context);
  vm.runInContext(fn('replayDatePrefix'),h.context);
  for(const name of ['subscribedSaveArtists','saveArtistForPost','saveMemberName','saveTabForPost','saveMemberForPost','openViewerSaveFolder','prepareViewerSaveFolders'])vm.runInContext(fn(name),h.context);
  const post={id:'album',_channelId:'a',title:'Album',displayStartAt:Date.parse('2026-09-07T15:00:00Z')},files=new Map(),notices=[];let failSecond=true,writes=0;
  Object.assign(h.context,{
    postDownloadRunning:false,supportsDirectorySave:()=>true,contentTypeExt:()=>'.jpg',
    showSaveNotice:message=>notices.push(message),
    syncDownloadSelection(){},drainPostDownloads(){},confirmDownloadSelection:(_kind,p)=>h.state.postSelected.delete(p.id),downloadSelectionKey:(_kind,p)=>p.id,
    fetchChannelPhotoDetail:async item=>({...item,urls:['https://fixture.test/one','https://fixture.test/two']}),
    fetchChannelPhotoBlob:async url=>{if(failSecond&&url.endsWith('two'))throw new Error('offline');return {blob:new Blob(['synthetic image']),contentType:'image/jpeg'};}
  });
  h.state.postSelected=new Set(['album']);
  h.context.window.showDirectoryPicker=async()=>({getFileHandle:async(name,{create}={})=>{
    if(!create&&!files.has(name))throw Object.assign(new Error('missing'),{name:'NotFoundError'});
    return {getFile:async()=>files.get(name),createWritable:async()=>({write:async blob=>{writes++;files.set(name,blob);},close:async()=>{},abort:async()=>{}})};
  }});
  await h.context.saveChannelPhotoPosts([post]);assert.equal(writes,1);assert.equal(h.state.postSelected.has('album'),true);
  failSecond=false;await h.context.saveChannelPhotoPosts([post]);assert.equal(writes,2);assert.equal(h.state.postSelected.has('album'),false);assert.match(notices.at(-1),/건너뜀/);
  h.state.postSelected.add('album');
  h.context.fetchChannelPhotoBlob=async()=>{h.s.playSeq++;return {blob:new Blob(['stale bytes']),contentType:'image/jpeg'};};
  await h.context.saveChannelPhotoPosts([post]);assert.equal(writes,2);assert.equal(h.state.postSelected.has('album'),true);assert.equal(h.state.postBulkSaving,false);
  const other={...post,id:'another-album'};
  h.context.fetchChannelPhotoBlob=async()=>({blob:new Blob(['synthetic IMAGE']),contentType:'image/jpeg'});
  await h.context.saveChannelPhotoPosts([other]);
  assert.equal(writes,4);
  assert.deepEqual([...files.keys()],['260908_Album_01.jpg','260908_Album_02.jpg','260908_Album (2)_01.jpg','260908_Album (2)_02.jpg']);
  assert.equal(await files.get('260908_Album_01.jpg').text(),'synthetic image');
  assert.equal(await files.get('260908_Album (2)_01.jpg').text(),'synthetic IMAGE');
  await h.context.saveChannelPhotoPosts([other]);assert.equal(writes,4);
  assert.match(notices.at(-1),/기존 파일 2장 건너뜀/);assert.deepEqual(h.alerts,[]);
});
