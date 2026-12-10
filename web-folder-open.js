// 폴더 바로 열기 (user choice 2026-12-10, mockup 나): on PC Chrome/Edge, the save
// notice's 폴더 열기 opens Finder/Explorer with the saved file selected, through
// a small helper the user installs once from settings. The extension (1.1.0)
// relays one request at a time; the helper only opens folders the user linked
// by choosing them in its own dialog, and a folder is linked only when the
// marker file this page wrote in it matches. Without the helper, 폴더 열기
// keeps opening the file window at that folder.
(function () {
  if (typeof window.showDirectoryPicker !== 'function') return;
  const ua = navigator.userAgentData?.platform || navigator.platform || navigator.userAgent || '';
  const platform = /mac/i.test(ua) ? 'mac' : /win/i.test(ua) ? 'windows' : '';
  if (!platform) return;

  const PREF = 'fromm.folderHelper.v1';
  const MARKER = '.fromm-viewer-folder';
  const EXTENSION_VERSION = '1.1.0';
  const EXTENSION_ZIP = 'https://raw.githubusercontent.com/fffdsaw/fromm-viewer/main/chrome_extension.zip';
  const viewer = platform === 'mac' ? 'Finder' : '탐색기';
  const downloads = {
    mac: {href: 'helpers/folder/dist/Fromm-Folder-Helper-Mac.zip', file: 'Fromm-Folder-Helper-Mac.zip'},
    windows: {href: 'helpers/folder/dist/Fromm-Folder-Helper-Windows.cmd', file: 'Fromm-Folder-Helper-Windows.cmd'}
  };
  const pref = () => {try {return localStorage.getItem(PREF) === 'on';} catch {return false;}};
  const setPref = on => {try {localStorage.setItem(PREF, on ? 'on' : 'off');} catch {}};

  // ---------- extension transport ----------
  let sequence = 0;
  const waiting = new Map();
  window.addEventListener('message', event => {
    const m = event.data;
    if (event.source !== window || event.origin !== location.origin || m?.protocol !== 'fromm-folder-v1' || m.direction !== 'extension') return;
    const done = waiting.get(m.value?.id);
    if (done) {waiting.delete(m.value.id);done(m.value);}
  });
  function call(method, params, timeout) {
    return new Promise(resolve => {
      const id = ++sequence;
      const timer = setTimeout(() => {waiting.delete(id);resolve({ok: false, code: method === 'extension' ? 'NO_EXTENSION' : 'TIMEOUT'});}, timeout);
      waiting.set(id, value => {clearTimeout(timer);resolve(value || {ok: false, code: 'HELPER_FAILED'});});
      window.postMessage({protocol: 'fromm-folder-v1', direction: 'page', value: {id, method, params}}, location.origin);
    });
  }
  const newer = (version, wanted) => {
    const a = String(version || '').split('.').map(Number), b = wanted.split('.').map(Number);
    for (let i = 0; i < 3; i++) {if ((a[i] || 0) !== b[i]) return (a[i] || 0) > b[i];}
    return true;
  };
  // 'ready' | 'missing' (helper not installed or not answering) | 'old-extension'
  let helperState = '', helperChecked = 0;
  async function check({fresh = false} = {}) {
    if (!fresh && helperState && Date.now() - helperChecked < 60000) return helperState;
    const extension = await call('extension', null, 1500);
    if (!extension.ok || !newer(extension.extensionVersion, EXTENSION_VERSION)) helperState = 'old-extension';
    else {
      const hello = await call('hello', null, 10000);
      helperState = hello.ok ? 'ready' : 'missing';
    }
    helperChecked = Date.now();
    changed();
    return helperState;
  }

  // ---------- folders ----------
  const account = () => typeof currentAccountScope === 'function' ? currentAccountScope() : '';
  const randomId = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
  async function markerId(folder, {create}) {
    try {
      const text = await (await (await folder.getFileHandle(MARKER)).getFile()).text();
      const id = JSON.parse(text).id;
      if (/^[0-9a-f]{32}$/.test(id)) return id;
    } catch {}
    if (!create) return '';
    if (await folder.requestPermission({mode: 'readwrite'}) !== 'granted') throw new DOMException('저장 폴더 쓰기 권한을 허용해주세요.', 'NotAllowedError');
    const id = randomId();
    const writable = await (await folder.getFileHandle(MARKER, {create: true})).createWritable();
    await writable.write(JSON.stringify({app: 'Fromm Viewer', id, note: 'Fromm Viewer가 이 저장 폴더를 알아보는 데 쓰는 파일이에요. 지우면 폴더 바로 열기를 다시 연결해야 해요.'}, null, 2));
    await writable.close();
    return id;
  }
  async function link(folder) {
    const folderId = await markerId(folder, {create: true});
    return call('link', {folderId, name: String(folder.name || '').slice(0, 255)}, 600000);
  }
  // The chosen folder that holds a saved file, and the names below it.
  async function locate(handle, below, name) {
    const roots = window.FrommSaveFolder?.roots?.(account()) || [];
    for (const root of roots) {
      try {
        const relative = await root.resolve(handle);
        if (relative) return {root, path: [...relative, ...below, name]};
      } catch {}
    }
    return {root: handle, path: [...below, name]};
  }

  // ---------- 폴더 열기 from the save notice ----------
  const active = () => pref();
  async function reveal(place, name) {
    if (!active() || !place?.handle || !name) return false;
    const notice = text => {if (typeof showSaveNotice === 'function') showSaveNotice(text);};
    try {
      const {root, path} = await locate(place.handle, place.below || [], String(name));
      const folderId = await markerId(root, {create: true});
      let answer = await call('reveal', {folderId, path}, 15000);
      if (!answer.ok && answer.code === 'NOT_LINKED') {
        // A folder changed in settings (or moved) is chosen once in the helper.
        notice(`이 폴더는 처음이라 한 번만 골라주세요: ${root.name}`);
        const linked = await link(root);
        if (!linked.ok) {notice(linked.code === 'CANCELLED' ? '폴더 연결을 취소했어요. 다음에 다시 물어볼게요.' : '고른 폴더가 저장 폴더와 달라요. 폴더 열기를 다시 눌러주세요.');return true;}
        answer = await call('reveal', {folderId, path}, 15000);
      }
      if (answer.ok) {helperState = 'ready';helperChecked = Date.now();return true;}
      helperState = answer.code === 'NO_EXTENSION' ? 'old-extension' : 'missing';helperChecked = Date.now();changed();
    } catch (error) {
      if (error?.name === 'AbortError') return true;
      helperState = 'missing';helperChecked = Date.now();changed();
    }
    // Fall back to the file window at that folder (a late answer may have used up the click).
    let folder = place.handle;
    for (const below of place.below || []) {try {folder = await folder.getDirectoryHandle(below);} catch {break;}}
    try {await window.showOpenFilePicker({startIn: folder});} catch {}
    notice('도우미가 응답하지 않아 파일 창으로 열었어요 · 설정 › 저장에서 다시 설치할 수 있어요');
    return true;
  }

  // The hint under 폴더 열기 while the helper is off.
  function decorate(button) {
    const row = button?.closest('.save-result-folder-row');
    if (!row) return;
    let hint = row.parentElement.querySelector('.save-result-folder-hint');
    const show = !button.hidden && !pref();
    if (!show) {if (hint) hint.hidden = true;return;}
    if (!hint) {
      hint = document.createElement('p');hint.className = 'save-result-folder-hint';
      hint.innerHTML = `지금은 파일 창으로 열려요 · <button type="button">${viewer}에서 바로 열기 켜기</button>`;
      hint.querySelector('button').onclick = () => openSheet();
      row.after(hint);
    }
    hint.hidden = false;
  }

  // ---------- settings row ----------
  const listeners = new Set();
  function changed() {for (const listener of listeners) try {listener();} catch {}}
  const svg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7V5a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/><path d="m10 14 2 2 4-4"/></svg>';
  function mountSettings(card) {
    if (!card || card.querySelector('.folder-open-row')) return;
    const row = document.createElement('div');
    row.className = 'save-folder-row folder-open-row';
    row.innerHTML = `<span class="save-folder-icon">${svg}</span><div class="save-folder-copy"><h4 id="folderOpenLabel">폴더 바로 열기<span class="folder-open-new" data-new>새로</span></h4><p role="status"><span class="folder-open-dot" aria-hidden="true"></span><span data-state></span></p></div><button type="button" class="btn save-folder-change" data-action aria-describedby="folderOpenLabel"></button>`;
    const split = card.querySelector('.save-folder-split');
    split ? split.before(row) : card.append(row);
    const state = row.querySelector('[data-state]'), action = row.querySelector('[data-action]');
    const paint = () => {
      const on = pref(), missing = on && (helperState === 'missing' || helperState === 'old-extension');
      row.dataset.state = !on ? 'off' : missing ? 'missing' : 'on';
      row.querySelector('[data-new]').hidden = on;
      state.textContent = !on ? '꺼짐 · 지금은 파일 창으로 열려요'
        : helperState === 'old-extension' ? '확장프로그램을 1.1.0으로 업데이트해야 해요'
        : missing ? '도우미를 찾지 못했어요' : `켜짐 · ${viewer}에서 파일을 골라서 보여줘요`;
      action.textContent = !on ? '켜기' : missing ? '다시 설치' : '끄기';
      action.classList.toggle('folder-open-primary', !on);
    };
    action.onclick = () => {
      if (row.dataset.state === 'on') {setPref(false);changed();return;}
      openSheet();
    };
    listeners.add(paint);paint();
    if (pref()) void check();
  }

  // ---------- install sheet ----------
  let dialog = null, poll = 0, shownPlatform = platform;
  function mountSheet() {
    dialog = document.createElement('dialog');
    dialog.id = 'folderHelperDialog';
    dialog.setAttribute('aria-labelledby', 'folderHelperTitle');
    dialog.innerHTML = `<div class="folder-helper-head"><div><h2 id="folderHelperTitle">폴더 바로 열기 켜기</h2><p data-lead>작은 도우미를 한 번만 설치하면 됩니다. 확장프로그램은 지금 그대로 둡니다.</p></div><button type="button" class="folder-helper-close" aria-label="닫기"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
 <div class="folder-helper-tabs" role="group" aria-label="운영체제"><button type="button" data-os="mac">Mac</button><button type="button" data-os="windows">Windows</button></div>
 <div class="folder-helper-extension" data-extension hidden><b>먼저 확장프로그램을 1.1.0으로 업데이트해주세요</b><span>받은 ZIP의 chrome_extension 파일로 기존 폴더를 바꾸고, 확장 관리에서 새로고침을 눌러요.</span><a class="btn" href="${EXTENSION_ZIP}" download>확장프로그램 1.1.0 받기</a></div>
 <ol class="folder-helper-steps">
  <li data-step="download"><b>설치 파일 받기</b><span data-file></span><a class="btn" data-download download>설치 파일 받기</a></li>
  <li data-step="run"><b>받은 파일 더블클릭</b><span data-run></span><span class="folder-helper-warn" data-warn></span></li>
  <li data-step="link"><b>Fromm 폴더 고르기</b><span data-link></span><button type="button" class="btn" data-choose disabled>폴더 고르기</button></li>
 </ol>
 <div class="folder-helper-foot"><p role="status" data-status></p><button type="button" class="btn folder-helper-later">나중에</button></div>`;
    document.body.append(dialog);
    const close = () => dialog.close();
    dialog.querySelector('.folder-helper-close').onclick = close;
    dialog.querySelector('.folder-helper-later').onclick = close;
    dialog.addEventListener('close', () => {clearInterval(poll);poll = 0;});
    for (const tab of dialog.querySelectorAll('[data-os]')) tab.onclick = () => {shownPlatform = tab.dataset.os;paintSheet();};
    dialog.querySelector('[data-download]').addEventListener('click', () => {dialog.querySelector('[data-step="download"]').dataset.done = 'true';});
    dialog.querySelector('[data-choose]').onclick = chooseFolder;
  }
  function baseFolder() {
    const roots = window.FrommSaveFolder?.roots?.(account()) || [];
    return window.FrommSaveFolder?.name?.(account()) ? roots[0] : null;
  }
  let linking = false, sheetStatus = '';
  function paintSheet() {
    const mac = shownPlatform === 'mac', d = downloads[shownPlatform], base = baseFolder();
    for (const tab of dialog.querySelectorAll('[data-os]')) tab.setAttribute('aria-pressed', String(tab.dataset.os === shownPlatform));
    const download = dialog.querySelector('[data-download]');
    download.href = d.href;download.setAttribute('download', d.file);
    dialog.querySelector('[data-file]').textContent = d.file;
    dialog.querySelector('[data-run]').textContent = mac
      ? '받은 ZIP을 더블클릭해 풀고, 나온 Fromm-Folder-Helper-Install.command를 더블클릭해요. 처음 한 번은 Mac이 막을 수 있어요.'
      : '받은 파일을 더블클릭해요. 관리자 권한은 필요 없어요.';
    dialog.querySelector('[data-warn]').innerHTML = mac
      ? '"확인되지 않은 개발자" 창이 뜨면: 시스템 설정 › 개인정보 보호 및 보안 › 맨 아래 <b>그래도 열기</b>'
      : '"Windows의 PC 보호" 창이 뜨면 <b>추가 정보</b> → <b>실행</b>. Chrome이 받기를 막으면 다운로드 목록에서 <b>유지</b>를 눌러요.';
    dialog.querySelector('[data-link]').textContent = base
      ? `도우미가 폴더 선택 창을 한 번 띄워요. 설정의 기본 폴더(${base.name})를 고르면 맞는 폴더인지 자동으로 확인해요.`
      : '먼저 설정 › 저장 위치에서 기본 폴더를 정해주세요.';
    const old = helperState === 'old-extension', ready = helperState === 'ready';
    dialog.querySelector('[data-extension]').hidden = !old;
    dialog.querySelector('[data-step="run"]').dataset.done = String(ready);
    if (ready) dialog.querySelector('[data-step="download"]').dataset.done = 'true';
    const choose = dialog.querySelector('[data-choose]');
    choose.disabled = !ready || !base || linking;
    const status = dialog.querySelector('[data-status]');
    status.dataset.waiting = String(!ready && !old);
    status.textContent = sheetStatus || (old ? '확장프로그램 업데이트를 기다리는 중…' : ready ? '도우미 연결됨 · 폴더를 골라주세요' : '도우미 연결 기다리는 중…');
  }
  async function chooseFolder() {
    const base = baseFolder();
    if (!base || linking) return;
    linking = true;sheetStatus = `도우미가 띄운 폴더 선택 창에서 ${base.name} 폴더를 골라주세요`;paintSheet();
    try {
      const answer = await link(base);
      if (answer.ok) {
        setPref(true);helperState = 'ready';helperChecked = Date.now();
        dialog.querySelector('[data-step="link"]').dataset.done = 'true';
        sheetStatus = `연결됐어요 · 이제 폴더 열기를 누르면 ${viewer}에서 바로 열려요`;
        changed();paintSheet();
        setTimeout(() => {if (dialog.open) dialog.close();}, 1400);
      } else sheetStatus = answer.code === 'CANCELLED' ? '폴더 선택을 취소했어요. 다시 골라주세요.' : answer.code === 'MISMATCH' ? `고른 폴더가 ${base.name}가 아니에요. 다시 골라주세요.` : '도우미가 응답하지 않았어요. 설치를 다시 확인해주세요.';
    } catch {sheetStatus = '저장 폴더 쓰기 권한을 허용해야 연결할 수 있어요.';}
    finally {linking = false;paintSheet();}
  }
  function openSheet() {
    if (!dialog) mountSheet();
    shownPlatform = platform;sheetStatus = '';
    for (const step of dialog.querySelectorAll('[data-step]')) delete step.dataset.done;
    paintSheet();
    if (!dialog.open) dialog.showModal();
    const tick = async () => {
      if (!dialog.open || linking) return;
      await check({fresh: true});
      if (dialog.open && !linking) paintSheet();
    };
    clearInterval(poll);poll = setInterval(tick, 2500);void tick();
  }

  // The settings window is built whole and then added to <body> once; add the row then.
  const findCard = () => document.querySelector('#glassSettingsDialog .save-folder-settings .save-folder-card');
  const watch = () => {
    if (findCard()) {mountSettings(findCard());return;}
    const watcher = new MutationObserver(() => {const card = findCard();if (card) {watcher.disconnect();mountSettings(card);}});
    watcher.observe(document.body, {childList: true});
  };
  if (document.body) watch();else document.addEventListener('DOMContentLoaded', watch, {once: true});

  window.FrommFolderOpen = Object.freeze({active, reveal, decorate, mountSettings, openSheet, check, platform});
})();
