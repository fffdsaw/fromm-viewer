'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {execFileSync} = require('node:child_process');
const root = path.resolve(__dirname, '..');
const {undoLongKeyChange} = require('./helpers/live-long-key-change.cjs');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
function fn(name, source = html) {
  const match = source.match(new RegExp('^(?:async )?function ' + name + '\\([^]*?^}', 'm'));
  assert.ok(match, name); return match[0];
}
function setup(kind = 'channel') {
  const items = ['one', 'two', 'three'].map(id => ({id, _channelId: 'artist-a', title: id}));
  const button = {disabled: false, textContent: '저장'};
  const selected = new Set(items.map(p => JSON.stringify([kind, p._channelId, p.id])));
  const alerts = [], notices = [], details = [], writes = [], aborted = [], files = new Set();
  let session = true, contextName = `${kind}:a`;
  const state = {postSelected: selected, scanGeneration: 1, postBulkSaving: false, live: {replayDownloading: false, replayPosts: kind === 'replay' ? items : []}};
  const channelVideoState = {downloading: false, pages: new Map([['artist-a', {posts: kind === 'channel' ? items : []}]])};
  const directory = {async getFileHandle(name, options) {
    if (!options?.create && !files.has(name)) throw Object.assign(new Error('missing'), {name: 'NotFoundError'});
    return {async getFile() {return {size: files.has(name) ? 4 : 0};}, async createWritable() {return {async abort() {aborted.push(name);}};}};
  }};
  const c = vm.createContext({setPostDownloadFeedback(){},noteSavedFile(){},saveFolderLabel(){return '';},saveFolderPlace(){return {label:'',handle:null,below:[]};},state, channelVideoState, postDownloadRunning:false, Set, String, Math, TextEncoder,
    viewerDesktop: {matches:true},
    window: {showDirectoryPicker: async () => directory, alert: message => alerts.push(message)},
    $: () => button, supportsDirectorySave: () => true, sleep: async () => {},
    channelVideoSession: () => () => session,
    downloadSelectionScope: () => ({kind, items, context: contextName}),
    syncDownloadSelection() {}, drainPostDownloads() {}, setBulkSaveButtonProgress(){}, cleanFailureReason: String, safeErrorDetail: String, showSaveNotice: message=>notices.push(message),
    replayDownloadFilename: post => `${post.title}.ts`, replayStreamUrl: post => post._streamUrl,
    fetchChannelVideoDetail: async post => {details.push(post.id); return {...post, _streamUrl: post.id};},
    fetchReplayPostDetail: async (post, options) => {
      assert.equal(post._streamUrl, ''); assert.equal(options.force, true);
      details.push(post.id); return {...post, _streamUrl: post.id};
    },
    downloadReplayStream: async (url, sink, progress) => {progress(1, 1); writes.push(url); files.add(sink.filename); sink.writable = null;}
  });
  for (const name of ['replayPostKey', 'fitVideoFilename', 'postDownloadNames', 'existingPostDownload', 'existingPostDownloadIn', 'downloadSelectionKey', 'subscribedSaveArtists', 'saveArtistForPost', 'saveMemberName', 'saveTabForPost', 'saveMemberForPost', 'openViewerSaveFolder', 'prepareViewerSaveFolders', 'fetchBatchVideoDetail', 'saveSelectedPosts']) vm.runInContext(fn(name), c);
  return {c, items, state, channelVideoState, button, alerts, notices, details, writes, aborted, files,
    expire: () => {session = false;}, changeScope: () => {contextName = 'another';}};
}
function unlocked(h) {
  assert.equal(h.state.postBulkSaving, false); assert.equal(h.channelVideoState.downloading, false);
  assert.equal(h.state.live.replayDownloading, false); assert.equal(h.button.disabled, false);
  assert.equal(h.button.textContent, '저장');
}
test('folder cancellation preserves every selection and makes no detail/download requests', async () => {
  const h = setup();
  h.c.window.showDirectoryPicker = async () => {throw Object.assign(new Error('cancel'), {name: 'AbortError'});};
  await h.c.saveSelectedPosts();
  assert.equal(h.state.postSelected.size, 3); assert.equal(h.details.length, 0);
  assert.equal(h.writes.length, 0); assert.equal(h.notices.length, 0);assert.equal(h.alerts.length, 0); unlocked(h);
});
test('Replay single-save queues a click while a Channel or bulk save is active', async () => {
 for(const busy of ['channel','bulk']){
  const h=setup('replay');h.c.createReplayDownloadSink=async()=>null;
  vm.runInContext('const postDownloadQueue=[],postDownloadKeys=new Set();let postDownloadRunning=false;',h.c);
  for(const name of ['queuePostDownload','drainPostDownloads','downloadReplayPost'])vm.runInContext(fn(name),h.c);
  if(busy==='channel')h.channelVideoState.downloading=true;else h.state.postBulkSaving=true;
  const pending=h.c.downloadReplayPost(h.items[0]);
  assert.equal(vm.runInContext('postDownloadQueue.length',h.c),1);
  h.channelVideoState.downloading=false;h.state.postBulkSaving=false;
  await h.c.drainPostDownloads();await pending;
  assert.equal(h.details.length,0);assert.equal(h.writes.length,0);
 }
});
test('denied destination preserves selections and releases controls', async () => {
  const h = setup(); h.c.window.showDirectoryPicker = async () => {throw new Error('permission denied');};
  await h.c.saveSelectedPosts();
  assert.equal(h.state.postSelected.size, 3); assert.equal(h.details.length, 0);
  assert.match(h.notices[0], /permission denied/); unlocked(h);
});
test('desktop Replay batches retain failed selections and report progress without browser alerts', async () => {
  const h=setup('replay'),sync=[],timers=[];
  h.c.window.pcMediaPresentation=()=>true;
  h.c.window.FrommGlowME={syncReplaySaveProgress:()=>sync.push(h.state.replayBulkSaveProgress?.label)};
  h.c.setTimeout=(callback,delay)=>timers.push({callback,delay});
  const download=h.c.downloadReplayStream;
  h.c.downloadReplayStream=async(url,...args)=>{
    if(url==='two')throw new Error('synthetic failure');
    return download(url,...args);
  };
  await h.c.saveSelectedPosts();
  assert.deepEqual(sync,['0/3','1/3','2/3','3/3']);
  assert.deepEqual(h.writes,['one','three']);
  assert.deepEqual([...h.state.postSelected],[JSON.stringify(['replay','artist-a','two'])]);
  assert.equal(h.state.replayBulkSaveProgress.phase,'error');
  assert.match(h.state.replayBulkSaveProgress.detail,/실패 1개/);
  assert.deepEqual(h.alerts,[]);assert.match(h.notices[0],/실패 1개/);
  assert.equal(timers[0].delay,2400);
  timers[0].callback();
  assert.equal(h.state.replayBulkSaveProgress,null);
  unlocked(h);
});
test('one forbidden detail retains that selection, successful files are deselected and retry works', async () => {
  const h = setup(), original = h.c.fetchChannelVideoDetail;
  h.c.fetchChannelVideoDetail = async p => {if (p.id === 'two') throw new Error('403'); return original(p);};
  await h.c.saveSelectedPosts();
  assert.deepEqual(h.writes, ['one', 'three']);
  assert.equal(h.state.postSelected.size, 1); assert.match(h.notices[0], /실패 1개/); unlocked(h);
  h.c.fetchChannelVideoDetail = original;
  await h.c.saveSelectedPosts(); assert.equal(h.state.postSelected.size, 0); unlocked(h);
});
test('a long second video filename and a transient detail response do not break a three-item save',async()=>{
  const h=setup();h.items[1].title='긴 제목 🍀 '.repeat(24);
  const originalPicker=h.c.window.showDirectoryPicker,originalDetail=h.c.fetchChannelVideoDetail;
  h.c.window.showDirectoryPicker=async()=>{
    const directory=await originalPicker(),lookup=directory.getFileHandle;
    directory.getFileHandle=(name,options)=>{
      assert.ok(new TextEncoder().encode(name).length<=255,'every directory lookup and write uses a valid filename');
      return lookup.call(directory,name,options);
    };
    return directory;
  };
  let second=0;
  h.c.fetchChannelVideoDetail=post=>{
    if(post.id==='two'&&++second===1)throw Object.assign(new Error('HTTP 429'),{status:429,retryAfterMs:0});
    return originalDetail(post);
  };
  await h.c.saveSelectedPosts();
  assert.equal(second,2);assert.deepEqual(h.writes,['one','two','three']);
  assert.equal(h.files.size,3);assert.equal(h.state.postSelected.size,0);unlocked(h);
});
test('partial write failure aborts its writable and retains failed file for retry', async () => {
  const h = setup(); h.c.downloadReplayStream = async (url, sink, progress) => {
    if (url === 'two') throw new Error('disk full'); progress(1, 1); h.writes.push(url); sink.writable = null;
  };
  await h.c.saveSelectedPosts();
  assert.deepEqual(h.aborted, ['two.ts']); assert.equal(h.state.postSelected.size, 1); unlocked(h);
});
test('same-title retry keeps each post filename stable after successful selections disappear', async () => {
  const h = setup(), original = h.c.fetchChannelVideoDetail;
  h.items.forEach(p => {p.title = 'same';});
  h.c.fetchChannelVideoDetail = async p => {if (p.id === 'two') throw new Error('403'); return original(p);};
  await h.c.saveSelectedPosts(); assert.equal(h.files.size, 2);
  h.c.fetchChannelVideoDetail = original;
  await h.c.saveSelectedPosts(); assert.equal(h.files.size, 3);
  assert.ok(h.files.has(h.c.postDownloadNames(h.items[1]).filename)); assert.equal(h.state.postSelected.size, 0); unlocked(h);
});
for (const reason of ['session', 'scope']) test(`changed ${reason} during detail fetch prevents writing and next requests`, async () => {
  const h = setup(); h.c.fetchChannelVideoDetail = async p => {
    h.details.push(p.id); reason === 'session' ? h.expire() : h.changeScope(); return {...p, _streamUrl: p.id};
  };
  await h.c.saveSelectedPosts(); assert.deepEqual(h.details, ['one']);
  assert.equal(h.writes.length, 0); assert.equal(h.state.postSelected.size, 3);
  assert.equal(h.notices.length, 0);assert.equal(h.alerts.length, 0); unlocked(h);
});
test('existing files are skipped without refetching; Replay forces fresh details for remaining files', async () => {
  const h = setup('replay'); h.files.add('one (artist-a-one).ts');
  await h.c.saveSelectedPosts(); assert.deepEqual(h.details, ['two', 'three']);
  assert.equal(h.state.postSelected.size, 0); assert.match(h.notices[0], /기존 파일 1개/); unlocked(h);
});
test('individual-style base names and legacy bulk names both skip before network access', async () => {
  const h = setup('replay'); h.files.add('one.ts'); h.files.add('two (artist-a-two).ts');
  await h.c.saveSelectedPosts(); assert.deepEqual(h.details, ['three']);
  assert.match(h.notices[0], /기존 파일 2개/); assert.equal(h.state.postSelected.size, 0); unlocked(h);
});
test('single-save picker and bulk save share clean names, including genuine same-title collisions', async () => {
  const h = setup('replay');
  assert.equal(h.c.postDownloadNames(h.items[0]).filename, 'one.ts');
  h.items[1].title = 'one';
  const names = h.items.map(post => h.c.postDownloadNames(post).filename);
  assert.equal(new Set(names).size, 3); assert.ok(names.every(name => !name.includes('(')));
  assert.equal(names[0],'one.ts','loading a later same-title peer cannot rename an already chosen file');
  assert.match(names[1],/^one - [0-9a-f]{16}\.ts$/,'the genuinely different post still gets collision protection');
  let suggested;
  h.c.window.showSaveFilePicker = async options => {suggested = options.suggestedName; return {createWritable: async () => ({})};};
  vm.runInContext(fn('createReplayDownloadSink'), h.c);
  const sink = await h.c.createReplayDownloadSink(h.items[0]);
  assert.equal(suggested, names[0]); assert.equal(sink.filename, names[0]);
  await h.c.saveSelectedPosts(); assert.deepEqual([...h.files], names); unlocked(h);
});
test('empty leftover files are downloaded again instead of incorrectly skipped', async () => {
  const h = setup('replay');
  h.c.window.showDirectoryPicker = async () => ({async getFileHandle(name, options) {
    if (options?.create) return {createWritable: async () => ({abort: async () => {}})};
    if (name === 'one.ts') return {getFile: async () => ({size: 0})};
    throw Object.assign(new Error('missing'), {name: 'NotFoundError'});
  }});
  await h.c.saveSelectedPosts(); assert.deepEqual(h.details, ['one', 'two', 'three']);
  assert.equal(h.state.postSelected.size, 0); unlocked(h);
});
test('account change during existing-file inspection cannot clear selection or request details', async () => {
  const h = setup('replay');
  h.c.window.showDirectoryPicker = async () => ({getFileHandle: async () => ({getFile: async () => {h.expire(); return {size: 4};}})});
  await h.c.saveSelectedPosts(); assert.equal(h.state.postSelected.size, 3);
  assert.equal(h.details.length, 0); assert.equal(h.writes.length, 0); assert.equal(h.notices.length, 0);assert.equal(h.alerts.length, 0); unlocked(h);
});
test('an empty leftover file is retried and permission errors never trigger an overwrite', async () => {
  const h = setup('replay'); let inspected = 0;
  h.c.window.showDirectoryPicker = async () => ({async getFileHandle(name, options) {
    if (options?.create) return {createWritable: async () => ({abort: async () => {}})};
    if (name === 'one.ts') {inspected++; return {getFile: async () => ({size: 0})};}
    throw Object.assign(new Error('denied'), {name: 'NotAllowedError'});
  }});
  await h.c.saveSelectedPosts(); assert.equal(inspected, 1);
  // Legacy-name inspection is denied, so stop conservatively before any detail.
  assert.equal(h.details.length, 0); assert.equal(h.writes.length, 0); unlocked(h);
});
test('Channel detail/download and LIVE entry sources are preserved; media save retains direct dispatch', () => {
  const baseline = execFileSync('git', ['show', 'd876793:index.html'], {cwd: root, encoding: 'utf8', maxBuffer: 4e6});
  for (const name of ['fetchChannelVideoDetail',
    'fetchLiveEntrances', 'refreshLiveStatus', 'connectAgoraLive']) {
    const current=(name==='connectAgoraLive'?undoLongKeyChange(name,fn(name)):fn(name)).replace(
      /&&\r?\n    \(\(state\.filter==="live" && state\.live\.centerMode==="live"\) \|\| window\.FrommLivePip\?\.isParked\(\)\);/,
      '&& state.filter==="live" && state.live.centerMode==="live";')
      // 2026-12-24, approved by the user: a list that is never answered is given up after 15 s (test/stability.browser.cjs).
      .replace(/answerInTime\(signal=>(frommApiRequest\(FROMM_COMPAT\.endpoints\.liveEntrances,\{base:FROMM_CHANNEL_API_BASE),signal\}\),\r?\n      "방송 목록 확인 시간이 초과되었습니다\."\);/, '$1});');
    assert.equal(current, fn(name, baseline), name);
  }
  // Channel player gains browser history routing, without changing its
  // authorized detail request, session validation or stale-result guard.
  const channelPlayer = fn('playChannelVideo');
  assert.match(channelPlayer, /history\.pushState\(/);
  assert.match(channelPlayer, /await fetchChannelVideoDetail\(post\)/);
  assert.match(channelPlayer, /if \(seq !== s\.playSeq \|\| !channelVideosActive\(\)\) return;/);
  // Media preparation now guards the mobile session as well as folder saves.
  // Preserve the exact desktop delegation and distinct post-selection branch;
  // media-bulk-save.test.cjs exercises the changed preparation and mobile flow.
  const direct = fn('saveSelectedDirect');
  const delegate = /\r?\n  if\(state.filter==="live"\)\{\r?\n    await saveSelectedPosts\(\);\r?\n    return;\r?\n  \}/;
  const folder = /\r?\n  if\(supportsDirectorySave\(\)\)\{\r?\n    await saveSelectedToFolder\(\);\r?\n    return;\r?\n  \}/;
  assert.match(direct, delegate);
  assert.equal(direct.match(folder)?.[0], fn('saveSelectedDirect', baseline).match(folder)?.[0]);
  assert.ok(direct.indexOf('flushDownloadClick();downloadClickGesture=null;') < direct.indexOf('await saveSelectedPosts();'));
  assert.ok(direct.indexOf('await saveSelectedPosts();') < direct.indexOf('await saveSelectedToFolder();'));
  assert.match(direct, /if\(state\.mediaBulkSaving \|\| state\.postBulkSaving\) return;/);
  assert.match(direct, /await stableSelectedMediaForSave\(selected,current\)/);
  assert.match(direct, /await saveSelectedToDownloads\(items,current\)/);
});


test('clear selection cancels pending click intent, keeps other channel choices and does not stop a save',async()=>{
 const h=setup(),other=JSON.stringify(['channel','artist-b','one']);h.state.postSelected.add(other);h.state.postBulkSaving=true;h.state.selectionAnchor={context:'channel:a',key:'one'};
 Object.assign(h.c,{clearTimeout,downloadSelectionSet:()=>h.state.postSelected,downloadClickGesture:{timer:setTimeout(()=>h.state.postSelected.add('resurrected-click'),5)}});
 vm.runInContext(fn('clearDownloadSelection'),h.c);h.c.clearDownloadSelection();await new Promise(resolve=>setTimeout(resolve,15));
 assert.deepEqual([...h.state.postSelected],[other]);assert.equal(h.state.selectionAnchor,null);assert.equal(h.c.downloadClickGesture,null);assert.equal(h.state.postBulkSaving,true);assert.deepEqual(h.writes,[]);assert.deepEqual(h.aborted,[]);
});
