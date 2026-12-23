// LIVE recording (PC, browser playback): writes the received picture and sound to a file while the broadcast plays.
// Nothing on the page is captured: comments, controls, volume and rotation never reach the file.
(() => {
  // Chrome's recorder writes MP4 in fragments without a length. Some players (Windows 11 Media Player) then show no
  // length and cannot seek, so the finished file gets an ordinary index: the fragments become one block of media data
  // and a complete 'moov' follows them. Nothing is encoded again. A layout this does not know keeps Chrome's own file.
  function mp4Index() {
    const tracks = new Map();
    let rest = new Uint8Array(0), at = 0, skip = 0, head = null, headAt = 0, broken = false;
    const view = bytes => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const word = (bytes, p) => view(bytes).getUint32(p);
    const long = (bytes, p) => word(bytes, p) * 2 ** 32 + word(bytes, p + 4);
    const name = (bytes, p) => String.fromCharCode(...bytes.subarray(p, p + 4));
    function children(bytes, from = 8) {
      const found = [];
      for (let p = from; p + 8 <= bytes.length;) {
        const size = word(bytes, p);
        if (size < 8 || p + size > bytes.length) throw new Error('MP4_BOX');
        found.push({type: name(bytes, p + 4), bytes: bytes.subarray(p, p + size)});
        p += size;
      }
      return found;
    }
    const child = (bytes, ...path) => path.reduce((inside, type) => {
      const box = children(inside).find(item => item.type === type);
      if (!box) throw new Error('MP4_' + type);
      return box.bytes;
    }, bytes);
    function readHead(bytes, position) {
      if (head) throw new Error('MP4_SECOND_HEAD');
      head = bytes.slice(); headAt = position;
      for (const {type, bytes: trak} of children(head)) if (type === 'trak') {
        const tkhd = child(trak, 'tkhd'), mdhd = child(trak, 'mdia', 'mdhd');
        tracks.set(word(tkhd, tkhd[8] ? 28 : 20), {scale: word(mdhd, mdhd[8] ? 28 : 20), end: 0, durations: [], sizes: [], syncs: [], chunks: [], preset: null});
      }
      for (const {type, bytes: trex} of children(child(head, 'mvex'))) if (type === 'trex')
        tracks.get(word(trex, 12)).preset = {duration: word(trex, 20), size: word(trex, 24), flags: word(trex, 28)};
    }
    function readFragment(moof, position) {
      for (const {type, bytes: traf} of children(moof)) {
        if (type !== 'traf') continue;
        // A fragment without a sample for this track (no picture or sound arrived meanwhile) names the time 0: nothing to read.
        const runs = children(traf).filter(item => item.type === 'trun' && word(item.bytes, 12));
        if (!runs.length) continue;
        const tfhd = child(traf, 'tfhd'), tfdt = child(traf, 'tfdt'), track = tracks.get(word(tfhd, 12)), flags = word(tfhd, 8) & 0xffffff;
        let p = 16, base = position, {duration, size, flags: sampleFlags} = track.preset;
        if (flags & 0x1) { base = long(tfhd, p); p += 8; }
        if (flags & 0x2) p += 4;
        if (flags & 0x8) { duration = word(tfhd, p); p += 4; }
        if (flags & 0x10) { size = word(tfhd, p); p += 4; }
        if (flags & 0x20) sampleFlags = word(tfhd, p);
        // The next fragment says exactly when the last sample ended.
        const start = tfdt[8] ? long(tfdt, 12) : word(tfdt, 12), last = track.durations.length - 1, gap = start - track.end;
        if (gap) {
          if (last < 0 || track.durations[last] + gap < 0) throw new Error('MP4_TIME');
          track.durations[last] += gap; track.end = start;
        }
        for (const {bytes: trun} of runs) {
          const has = word(trun, 8) & 0xffffff, count = word(trun, 12);
          if (!(has & 0x1) || has & 0x800) throw new Error('MP4_RUN');
          let q = 20, first = null;
          track.chunks.push({at: base + view(trun).getInt32(16), count});
          if (has & 0x4) { first = word(trun, q); q += 4; }
          for (let i = 0; i < count; i++) {
            let length = duration, bytes = size, sample = i || first === null ? sampleFlags : first;
            if (has & 0x100) { length = word(trun, q); q += 4; }
            if (has & 0x200) { bytes = word(trun, q); q += 4; }
            if (has & 0x400) { sample = word(trun, q); q += 4; }
            track.durations.push(length); track.sizes.push(bytes); track.end += length;
            if (!(sample & 0x10000)) track.syncs.push(track.sizes.length);
          }
        }
      }
    }
    function push(bytes) {
      try {
        while (bytes.length && !broken) {
          if (skip) { const step = Math.min(skip, bytes.length); skip -= step; at += step; bytes = bytes.subarray(step); continue; }
          if (rest.length) { const joined = new Uint8Array(rest.length + bytes.length); joined.set(rest); joined.set(bytes, rest.length); bytes = joined; rest = new Uint8Array(0); }
          if (bytes.length < 16) { rest = bytes.slice(); return; }
          const type = name(bytes, 4), short = word(bytes, 0), size = short === 1 ? long(bytes, 8) : short;
          if (size < 8) throw new Error('MP4_SIZE');
          if (type === 'mdat') { skip = size; continue; }
          if (bytes.length < size) { rest = bytes.slice(); return; }
          if (type === 'moov') readHead(bytes.subarray(0, size), at);
          else if (type === 'moof') readFragment(bytes.subarray(0, size), at);
          at += size; bytes = bytes.subarray(size);
        }
      } catch { broken = true; }
    }
    const box = (type, ...parts) => {
      const size = parts.reduce((sum, part) => sum + part.length, 8), made = new Uint8Array(size);
      view(made).setUint32(0, size); for (let i = 0; i < 4; i++) made[4 + i] = type.charCodeAt(i);
      parts.reduce((p, part) => { made.set(part, p); return p + part.length; }, 8);
      return made;
    };
    const words = (...values) => { const made = new Uint8Array(values.length * 4); values.forEach((value, i) => view(made).setUint32(i * 4, value)); return made; };
    const halves = value => [Math.floor(value / 2 ** 32), value % 2 ** 32];
    function table(type, rows, width, before = []) {
      const made = new Uint8Array((1 + before.length) * 4 + 4 + rows.length * 4), to = view(made);
      [0, ...before, rows.length / width].forEach((value, i) => to.setUint32(i * 4, value));
      rows.forEach((value, i) => to.setUint32((2 + before.length + i) * 4, value));
      return box(type, made);
    }
    // Length field of mvhd/mdhd (after the timescale) and tkhd (after the track number).
    function timed(source, length, isTrack = false) {
      const copy = source.slice(), wide = !!copy[8], p = isTrack ? wide ? 36 : 28 : wide ? 32 : 24;
      if (wide) halves(length).forEach((value, i) => view(copy).setUint32(p + i * 4, value));
      else view(copy).setUint32(p, length);
      return copy;
    }
    function samples(track, stsd, steady) {
      const description = stsd.slice(), durations = [], groups = [], places = [];
      // avc3 allows the picture size to change inside the file. One that never did reads as the more widely known avc1.
      if (steady && name(description, 20) === 'avc3') description[23] = 0x31;
      for (const length of track.durations) if (durations.at(-1) === length) durations[durations.length - 2]++; else durations.push(1, length);
      track.chunks.forEach(({at: place, count}, i) => { places.push(...halves(place)); if (groups.at(-2) !== count) groups.push(i + 1, count, 1); });
      return box('stbl', description, table('stts', durations, 2), ...(track.syncs.length < track.sizes.length ? [table('stss', track.syncs, 1)] : []),
        table('stsc', groups, 3), table('stsz', track.sizes, 1, [0]), table('co64', places, 2));
    }
    // What to add after the recording and what to write over its start, or null to leave the file alone.
    function finish(steady = false) {
      if (broken || !head || skip || rest.length || ![...tracks.values()].some(track => track.sizes.length)) return null;
      try {
        const mvhd = child(head, 'mvhd'), scale = word(mvhd, mvhd[8] ? 28 : 20);
        let longest = 0;
        const traks = [...tracks].filter(([, track]) => track.sizes.length).map(([id, track]) => {
          const trak = children(head).find(({type, bytes}) => { if (type !== 'trak') return false; const tkhd = child(bytes, 'tkhd'); return word(tkhd, tkhd[8] ? 28 : 20) === id; }).bytes;
          const length = Math.round(track.end / track.scale * scale); longest = Math.max(longest, length);
          return box('trak', ...children(trak).map(({type, bytes}) => type === 'tkhd' ? timed(bytes, length, true) : type !== 'mdia' ? bytes :
            box('mdia', ...children(bytes).map(part => part.type === 'mdhd' ? timed(part.bytes, track.end) : part.type !== 'minf' ? part.bytes :
              box('minf', ...children(part.bytes).map(item => item.type === 'stbl' ? samples(track, child(item.bytes, 'stsd'), steady) : item.bytes))))));
        });
        return {tail: box('moov', timed(mvhd, longest), ...traks), position: headAt, start: words(1, 0x6d646174, ...halves(at - headAt))};
      } catch { return null; }
    }
    return {push, finish};
  }
  window.FrommRecordMp4 = mp4Index;

  if (!document.getElementById('timeline') || typeof MediaRecorder !== 'function') return;
  // avc3: the picture size may change during a broadcast; avc1 files break there. AAC first, Opus where it is missing.
  const TYPES = ['video/mp4;codecs="avc3.640028,mp4a.40.2"', 'video/mp4;codecs="avc3.640028,opus"', 'video/webm;codecs=vp9,opus', 'video/webm'];
  const RETURN_MS = 60000, SOUND_MS = 3000;
  let session = null, saving = 0;

  const button = document.createElement('button');
  button.type = 'button'; button.className = 'mvc-button live-rec-btn'; button.dataset.liveControl = 'record'; button.disabled = true;
  button.innerHTML = '<span class="live-rec-time" aria-hidden="true"></span><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle class="live-rec-ring" cx="12" cy="12" r="9.2" fill="none" stroke="currentColor" stroke-width="1.8"/><rect class="live-rec-core" x="6.5" y="6.5" width="11" height="11"/></svg>';
  const time = button.firstElementChild;
  const chip = document.createElement('span'); chip.className = 'live-rec-chip';

  const roomId = () => String(state.live.currentLiveRoomId || '');
  const watching = () => state.filter === 'live' && state.live.centerMode === 'live';
  const parked = () => !!window.FrommLivePip?.isParked();
  function liveTracks() {
    const found = {video: null, audio: null}, users = {};
    if (!state.live.client) return found;
    for (const kind of ['video', 'audio']) for (const [key, remote] of state.live.remoteTracks) {
      const [type, user] = [key.slice(0, 5), key.slice(6)], track = type === kind ? remote?.getMediaStreamTrack?.() : null;
      // Several people sending their own picture: the first one, with that person's sound.
      if (track?.readyState === 'live' && (!found[kind] || kind === 'audio' && user === users.video && users.audio !== user)) { found[kind] = track; users[kind] = user; }
    }
    return found;
  }
  const clock = seconds => {
    const whole = Math.max(0, Math.floor(seconds)), hours = Math.floor(whole / 3600), two = value => String(value).padStart(2, '0');
    return (hours ? hours + ':' : '') + two(Math.floor(whole / 60) % 60) + ':' + two(whole % 60);
  };
  const recorded = () => session.seconds + (session.file ? (performance.now() - session.file.started) / 1000 : 0);

  function paint(tracks = liveTracks()) {
    const on = !!session, label = on ? '녹화 멈추고 저장' : '녹화 시작', ready = on || !!tracks.video;
    const why = document.getElementById('nativeLiveVideo') ? 'PC LIVE 도구로 재생하는 동안에는 녹화할 수 없습니다.' : 'LIVE 영상이 도착하면 녹화할 수 있습니다.';
    if (button.disabled === ready) button.disabled = !ready;
    if (button.classList.contains('on') !== on) button.classList.toggle('on', on);
    if (button.getAttribute('aria-pressed') !== String(on)) button.setAttribute('aria-pressed', String(on));
    if (button.getAttribute('aria-label') !== label) button.setAttribute('aria-label', label);
    if (button.title !== (ready ? label : why)) button.title = ready ? label : why;
    if (!on) { chip.remove(); return; }
    const text = clock(recorded()), message = session.file ? '녹화 중 ' + text : '녹화 다시 연결 중';
    if (time.textContent !== text) time.textContent = text;
    if (chip.textContent !== message) chip.textContent = message;
    // Last on the title's second line, so the running time and the start time stay where they are.
    const line = document.querySelector('#timeline .live-head-line');
    if (line && line.lastElementChild !== chip) line.append(chip);
  }

  async function chosenFolder(member) {
    const store = window.FrommSaveFolder, account = currentAccountScope();
    if (!store || !(store.name(account) || store.tabName(account, 'live'))) return null;
    // A folder that cannot be used must not cost the broadcast: it goes to the downloads folder instead.
    try { return await openViewerSaveFolder(undefined, '', 'live', member); } catch { return null; }
  }
  async function openTarget(owner, file) {
    const extension = file.index ? '.mp4' : '.webm', directory = await owner.folder;
    const named = number => fitVideoFilename(owner.stem, (number > 1 ? ' ' + number : '') + extension);
    if (directory) try {
      for (;; owner.number++) {
        const filename = named(owner.number + 1);
        try { await directory.getFileHandle(filename); continue; } catch (error) { if (error?.name !== 'NotFoundError') throw error; }
        const handle = await directory.getFileHandle(filename, {create: true});
        owner.number++;
        return {filename, directory, writable: await handle.createWritable()};
      }
    } catch { /* The downloads folder below. */ }
    return {filename: named(++owner.number)};
  }
  async function store(owner, file, blob) {
    if (file.error) return;
    try {
      const bytes = new Uint8Array(await blob.arrayBuffer());
      file.target ??= await openTarget(owner, file);
      if (file.target.writable) await file.target.writable.write(bytes); else file.parts.push(blob);
      file.index?.push(bytes); file.bytes += bytes.length;
    } catch (error) { file.error = error; closeFile(file); }
  }
  async function complete(file) {
    await file.queue;
    const {target} = file;
    try {
      if (file.error) throw file.error;
      if (!file.bytes) return false;
      const end = file.index?.finish(file.steady);
      if (target.writable) {
        if (end) { await target.writable.write(end.tail); await target.writable.write({type: 'write', position: end.position, data: end.start}); }
        await target.writable.close();
      } else {
        const whole = new Blob(file.parts), anchor = document.createElement('a');
        const url = URL.createObjectURL(new Blob(end ? [whole.slice(0, end.position), end.start, whole.slice(end.position + end.start.length), end.tail] : [whole], {type: file.recorder.mimeType.split(';')[0]}));
        anchor.href = url; anchor.download = target.filename; anchor.hidden = true;
        document.body.append(anchor); anchor.click(); anchor.remove(); setTimeout(() => URL.revokeObjectURL(url), 600000);
      }
      noteSavedFile(target.filename, {folder: target.directory ? saveFolderPlace(target.directory) : saveFolderLabel(), detail: 'LIVE 녹화 · ' + clock(file.seconds)});
      return true;
    } catch (error) {
      file.error ??= error;
      try { await target?.writable?.abort(); } catch {}
      try { if (target?.directory) await target.directory.removeEntry(target.filename); } catch {}
      return false;
    }
  }
  function openFile(tracks) {
    const owner = session, {width = 720, height = 1280} = tracks.video.getSettings();
    const mimeType = TYPES.find(type => MediaRecorder.isTypeSupported(type));
    const recorder = new MediaRecorder(new MediaStream([tracks.video, tracks.audio].filter(Boolean)),
      {mimeType, videoBitsPerSecond: Math.min(8e6, Math.max(2.5e6, width * height * 4.5)), audioBitsPerSecond: 160000});
    const file = {recorder, ...tracks, sequence: state.live.connectionSeq, started: performance.now(), seconds: 0, bytes: 0, error: null,
      index: mimeType.startsWith('video/mp4') ? mp4Index() : null, steady: true, size: width + 'x' + height, parts: [], target: null, queue: Promise.resolve()};
    file.done = new Promise(resolve => {
      recorder.ondataavailable = event => {
        const now = tracks.video.getSettings(); if (now.width && now.width + 'x' + now.height !== file.size) file.steady = false;
        if (event.data.size) file.queue = file.queue.then(() => store(owner, file, event.data));
      };
      recorder.onerror = event => { file.failed = event.error || true; };
      recorder.onstop = () => { closeFile(file); resolve(complete(file)); };
    });
    recorder.start(1000);
    owner.files.push(file); owner.file = file; owner.sequence = file.sequence; owner.soundFrom = 0;
  }
  function closeFile(file) {
    if (!file.closed) { file.closed = true; file.seconds = (performance.now() - file.started) / 1000; }
    if (session?.file === file) { session.seconds += file.seconds; session.file = null; session.lostAt = performance.now(); }
    if (file.recorder.state !== 'inactive') file.recorder.stop();
  }

  function start() {
    const tracks = liveTracks();
    if (session || !viewerDesktop.matches || !tracks.video) return;
    const live = state.live, entrance = live.entrances.find(room => String(room.liveRoomId || '') === roomId()), artist = String(entrance?.artiName || '').trim();
    const member = window.FrommArtists?.find?.(artist)?.name || artist;
    session = {room: roomId(), folder: chosenFolder(member), number: 0, files: [], file: null, seconds: 0, lostAt: 0, soundFrom: 0,
      stem: replayDownloadFilename({title: liveRoomTitle(), startedAt: liveStartedTime() ?? Date.now()}).slice(0, -3) + ' 녹화'};
    // This click also starts sound that Chrome's autoplay rule held back: a track that never plays may record silence.
    if (live.audioBlocked) void resumeLiveAudio();
    try { openFile(tracks); } catch { session = null; paint(); showSaveNotice('이 브라우저에서 LIVE 녹화를 시작하지 못했습니다.'); return; }
    mark(); tick();
  }
  async function end(ended) {
    const owner = session;
    if (!owner) return;
    if (owner.file) closeFile(owner.file);
    session = null; saving++;
    mark(); paint();
    // Away from the LIVE tab only the recording kept the broadcast connected.
    window.FrommLivePip?.sync();
    try {
      const saved = (await Promise.all(owner.files.map(file => file.done))).filter(Boolean).length, failed = owner.files.find(file => file.error);
      if (failed) showSaveNotice(`LIVE 녹화 저장 실패: ${safeErrorDetail(failed.error?.message || failed.error)}`);
      else if (saved) showSaveNotice(`${ended ? 'LIVE 연결이 끝나 녹화를 저장했습니다' : '녹화 저장 완료'} · ${saved}개`);
      else showSaveNotice('저장할 녹화 내용이 없습니다.');
    } finally { saving--; }
  }
  function mark() {
    document.documentElement.classList.toggle('fromm-live-recording', !!session);
    syncHeaderLiveIndicator();
  }
  function tick() {
    const tracks = liveTracks();
    if (session) {
      const now = performance.now(), here = !!state.live.client && roomId() === session.room, {file} = session;
      // The picture or the sound came back as a new track (reconnected, camera restarted): it continues in a new file.
      if (file && (!here || tracks.video !== file.video || tracks.audio && tracks.audio !== file.audio)) closeFile(file);
      if (!session.file) {
        session.soundFrom ||= here && tracks.video ? now : 0;
        const broken = session.files.some(item => item.error || item.failed);
        const gone = !watching() && !parked() || ['offline', 'choose-live'].includes(state.live.status) || roomId() && roomId() !== session.room;
        if (broken || gone || now - session.lostAt > RETURN_MS) void end(true);
        else if (here && tracks.video && (tracks.audio || now - session.soundFrom > SOUND_MS)) try { openFile(tracks); } catch { void end(true); }
      }
    }
    // Leaving the LIVE tab silences it as before; only the recording goes on. The controls restore the level on return.
    const quiet = !!session && parked() && !document.pictureInPictureElement && !window.documentPictureInPicture?.window;
    if (session && quiet !== !!session.quiet) {
      session.quiet = quiet;
      if (quiet) for (const [key, track] of state.live.remoteTracks) if (key.startsWith('audio:')) try { track.setVolume?.(0); } catch {}
    }
    paint(tracks);
  }

  button.addEventListener('click', () => { if (session) void end(false); else start(); });
  window.FrommLiveRecord = Object.freeze({
    // The control row's button (js/web-live-controls.js puts it at the left end); none on touch layouts.
    button: () => viewerDesktop.matches ? button : null,
    active: () => !!session || saving > 0,
    // js/web-live-pip.js keeps the broadcast connected while another tab is open.
    keeps: () => !!session && session.sequence === state.live.connectionSeq && roomId() === session.room
  });
  setInterval(tick, 500);
  // Chrome asks before the tab closes; a file that is still open would be lost.
  window.addEventListener('beforeunload', event => { if (window.FrommLiveRecord.active()) { event.preventDefault(); event.returnValue = true; } });
  window.addEventListener('pagehide', () => { if (session) try { state.live.client?.leave?.(); } catch {} });
})();
