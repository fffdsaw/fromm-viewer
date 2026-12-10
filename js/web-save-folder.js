(function () {
  if (typeof window.showDirectoryPicker !== 'function') return;

  const storeName = 'folders';
  const mode = {mode: 'readwrite'};
  const folders = new Map();
  const activation=new Map();
  const enabled=account=>{if(!activation.has(account)){let value=true;try{value=localStorage.getItem('fromm.artistFoldersEnabled.v1:'+account)!=='off';}catch{}activation.set(account,value);}return activation.get(account);};
  // Default keys stay unchanged; artist overrides use a disjoint structured key.
  const keyFor = (account, artist = '') => artist ? JSON.stringify(['artist', account, String(artist)]) : account;
  // Per-tab folders (user choice 2026-12-07): the base folder holds Chat, Artist,
  // Live and Media; the first save in a tab asks once, with that path preselected,
  // and a member folder (found by name, else created) can split each tab. Older
  // per-artist folders stay stored but are no longer used for new saves.
  const TABS = Object.freeze({chat: 'Chat', artist: 'Artist', live: 'Live', media: 'Media'});
  const tabKey = (account, tab) => JSON.stringify(['tab', account, tab]);
  const ASKED = 'fromm.saveTabsAsked.v1:', SPLIT = 'fromm.memberFolders.v1:';
  const prefs = new Map();
  const pref = key => {if (!prefs.has(key)) {let value = null;try {value = localStorage.getItem(key);} catch {}prefs.set(key, value);}return prefs.get(key);};
  const setPref = (key, value) => {prefs.set(key, value);try {localStorage.setItem(key, value);} catch {}changed();};
  const askedTabs = account => String(pref(ASKED + account) || '').split(',').filter(tab => TABS[tab]);
  const isAsked = (account, tab) => askedTabs(account).includes(tab);
  const markAsked = (account, tab) => {if (!isAsked(account, tab)) setPref(ASKED + account, [...askedTabs(account), tab].join(','));};
  const unmarkAsked = (account, tab) => {if (isAsked(account, tab)) setPref(ASKED + account, askedTabs(account).filter(item => item !== tab).join(','));};
  const memberSplit = account => pref(SPLIT + account) !== 'off';
  // Where a returned folder sits (for notices) and where earlier saves went (to skip files saved there).
  const paths = new WeakMap(), earlier = new WeakMap(), asking = new Map();
  window.addEventListener('storage',event=>{if(event.key?.startsWith('fromm.artistFoldersEnabled.v1:')){activation.clear();changed();}if(event.key===null||event.key?.startsWith(ASKED)||event.key?.startsWith(SPLIT)){prefs.clear();changed();}});
  const changed = () => window.dispatchEvent(new Event('fromm-save-folder-change'));
  const database = new Promise(resolve => {
    try {
      const request = indexedDB.open('fromm-viewer-save-folders', 1);
      request.onupgradeneeded = () => request.result.createObjectStore(storeName, {keyPath: 'account'});
      request.onerror = request.onblocked = () => resolve(null);
      request.onsuccess = () => {
        request.result.onversionchange = () => request.result.close();
        resolve(request.result);
      };
    } catch { resolve(null); }
  });

  async function load(account) {
    const db = await database;
    if (!db) return [];
    return new Promise(resolve => {
      const store = db.transaction(storeName).objectStore(storeName);
      const request = account ? store.get(account) : store.getAll();
      request.onsuccess = () => resolve(account ? [request.result].filter(Boolean) : request.result);
      request.onerror = () => resolve([]);
    }).catch(() => []);
  }

  const ready = load().then(rows => {
    for (const {account, folder} of rows) if (!folders.has(account)) folders.set(account, folder);
    changed();
  });
  let channel;
  try { channel = new BroadcastChannel('fromm-viewer-save-folder'); } catch { /* Per-tab reuse still works. */ }
  if (channel) channel.onmessage = async ({data: account}) => {
    if (typeof account !== 'string' || !account) return;
    const [row] = await load(account);
    if (row) folders.set(account, row.folder);else folders.delete(account);
    changed();
  };

  async function remember(account, folder) {
    if (typeof folder.requestPermission !== 'function') return;
    folders.set(account, folder);
    changed();
    const db = await database;
    if (!db) return;
    const saved = await new Promise(resolve => {
      const transaction = db.transaction(storeName, 'readwrite');
      transaction.oncomplete = () => resolve(true);
      transaction.onabort = () => resolve(false);
      transaction.objectStore(storeName).put({account, folder});
    }).catch(() => false);
    if (saved) channel?.postMessage(account);
  }

  async function forget(key) {
    await ready;
    folders.delete(key);changed();
    const db = await database;
    if (db) await new Promise(resolve => {
      const transaction = db.transaction(storeName, 'readwrite');
      transaction.oncomplete = transaction.onabort = resolve;
      transaction.objectStore(storeName).delete(key);
    });
    channel?.postMessage(key);
  }
  // A remembered folder that was moved, renamed or deleted on disk still loads
  // from IndexedDB; reading it is the only way to learn that it is gone.
  async function exists(handle) {
    if (typeof handle?.entries !== 'function') return true;
    try {for await (const _ of handle.entries()) break;return true;}
    catch (error) {if (error?.name === 'NotFoundError') return false;throw error;}
  }
  const denied = () => new DOMException('저장 폴더 쓰기 권한을 허용하거나 설정에서 폴더를 다시 선택해주세요.', 'NotAllowedError');
  // A member's folder inside a tab folder: the same name, the name after a
  // numbering prefix ("1.하영"), or the only folder containing it; else a new one.
  const safeName = name => String(name || '').normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').replace(/[. ]+$/, '').trim().slice(0, 80);
  const bare = name => name.normalize('NFC').replace(/^[\s\d._)\]-]+/, '').trim().toLowerCase();
  async function memberFolder(parent, member) {
    const want = safeName(member), target = want && bare(want);
    if (!target) return parent;
    const containing = [];
    for await (const [name, handle] of parent.entries()) {
      if (handle.kind !== 'directory') continue;
      if (name.normalize('NFC') === want || bare(name) === target) return handle;
      if (name.normalize('NFC').toLowerCase().includes(target)) containing.push(handle);
    }
    return containing.length === 1 ? containing[0] : parent.getDirectoryHandle(want, {create: true});
  }
  async function earlierFolders(account, artist, folder) {
    const found = [];
    for (const [handle, deep] of [[artist && folders.get(keyFor(account, artist)), true], [folders.get(account), false]]) {
      if (!handle || found.some(item => item.folder === handle)) continue;
      try {
        if (typeof handle.isSameEntry === 'function' && await handle.isSameEntry(folder)) continue;
        if (typeof handle.queryPermission === 'function' && await handle.queryPermission(mode) !== 'granted') continue;
        if (!await exists(handle)) continue;
      } catch { continue; }
      found.push({folder: handle, deep});
    }
    return found;
  }
  // One question at a time: a save that covers two tabs asks for each in turn,
  // and cancelling one question cancels the questions queued behind it.
  let askChain = Promise.resolve(), askAborts = 0;
  function askTab(account, tab, member) {
    const key = tabKey(account, tab);
    if (!asking.has(key)) {
      const aborts = askAborts;
      const run = askChain.then(() => {if (askAborts !== aborts) throw new DOMException('저장을 취소했어요.', 'AbortError');return answerTab(account, tab, member);});
      const guarded = run.catch(error => {if (error?.name === 'AbortError') askAborts++;throw error;});
      askChain = guarded.catch(() => {});
      asking.set(key, guarded.finally(() => asking.delete(key)));
    }
    return asking.get(key);
  }
  async function answerTab(account, tab, member) {
    const key = tabKey(account, tab);
    const ask = window.FrommSaveFolderAsk;
    const answer = ask ? await ask({tab, folder: TABS[tab], base: folders.get(account)?.name || '', member: safeName(member), split: memberSplit(account), missing: missing.get(account) || ''})
      : {choice: 'recommended', split: memberSplit(account)};
    if (answer.split !== memberSplit(account)) setPref(SPLIT + account, answer.split ? 'on' : 'off');
    let root;
    if (answer.choice === 'other') {
      root = await window.showDirectoryPicker(mode);
      await remember(key, root);
      paths.set(root, [root.name]);
    } else {
      let base = folders.get(account);
      if (base) {if (await base.requestPermission(mode) !== 'granted') throw denied();}
      else {base = await window.showDirectoryPicker(mode);await remember(account, base);}
      root = await base.getDirectoryHandle(TABS[tab], {create: true});
      paths.set(root, [base.name, TABS[tab]]);
    }
    markAsked(account, tab);missing.delete(account);
    return root;
  }
  // Name of a remembered folder that disappeared, shown once in the next question.
  const missing = new Map();
  async function openTab(account, tab, artist, member) {
    const override = folders.get(tabKey(account, tab)), base = folders.get(account), target = override || base;
    let root;
    if (isAsked(account, tab) && target) {
      // The permission request comes first, while the Save click still counts.
      if (await target.requestPermission(mode) !== 'granted') throw denied();
      if (await exists(target)) {
        root = override || await base.getDirectoryHandle(TABS[tab], {create: true});
        paths.set(root, override ? [override.name] : [base.name, TABS[tab]]);
      } else {
        // Forget only the vanished folder and ask again, with its name in the question.
        missing.set(account, target.name);
        await forget(override ? tabKey(account, tab) : account);
        unmarkAsked(account, tab);
        root = await askTab(account, tab, member);
      }
    } else root = await askTab(account, tab, member);
    const folder = member && memberSplit(account) ? await memberFolder(root, member) : root;
    if (folder !== root) paths.set(folder, [...(paths.get(root) || [root.name]), folder.name]);
    earlier.set(folder, await earlierFolders(account, artist, folder));
    return folder;
  }

  window.FrommSaveFolder = Object.freeze({
    tabs: TABS,
    asked: isAsked,
    memberSplit,
    setMemberSplit(account, value) {setPref(SPLIT + account, value ? 'on' : 'off');},
    tabName(account, tab) {return folders.get(tabKey(account, tab))?.name || '';},
    async describeTab(account, tab) {
      await ready;
      const override = folders.get(tabKey(account, tab)), base = folders.get(account);
      if (!override) return [base?.name || '기본 폴더', TABS[tab]].join(' › ');
      if (base && typeof base.resolve === 'function') try {const relative = await base.resolve(override);if (relative) return [base.name, ...relative].join(' › ');} catch {}
      return override.name;
    },
    async chooseTab(account, tab) {
      const folder = await window.showDirectoryPicker(mode);
      await remember(tabKey(account, tab), folder);markAsked(account, tab);
      return folder;
    },
    async useTabDefault(account, tab) {await forget(tabKey(account, tab));markAsked(account, tab);},
    // Path parts for a folder this module returned, and folders earlier saves used.
    path(folder) {return paths.get(folder) || null;},
    // Every chosen folder of the account, base first (폴더 바로 열기 finds which one holds a save).
    roots(account) {
      const own = key => {if (key === account) return true;try {const parts = JSON.parse(key);return Array.isArray(parts) && parts[1] === account;} catch {return false;}};
      const base = folders.get(account);
      return [...new Set([base, ...[...folders].filter(([key]) => own(key)).map(([, folder]) => folder)].filter(Boolean))];
    },
    earlier(folder) {return earlier.get(folder) || [];},
    legacyArtistCount(account) {const prefix = JSON.stringify(['artist', account, '']).slice(0, -3);return [...folders.keys()].filter(key => key.startsWith(prefix)).length;},
    ready,
    enabled,
    setEnabled(account,value){activation.set(account,!!value);try{localStorage.setItem('fromm.artistFoldersEnabled.v1:'+account,value?'on':'off');}catch{}changed();},
    name(account, artist = '') { return folders.get(keyFor(account, artist))?.name || ''; },
    async describe(account, artist) {
      await ready;
      const target=folders.get(keyFor(account,artist)),base=folders.get(account);
      if(!target)return base?.name||'';
      if(base&&typeof base.resolve==='function')try{const relative=await base.resolve(target);if(relative)return[base.name,...relative].join(' / ');}catch{}
      return target.name;
    },
    async useDefault(account, artist) {
      if (!artist) return;
      await forget(keyFor(account, artist));
    },
    async open(account, {change = false, artist = '', tab = '', member = ''} = {}) {
      if (!change && TABS[tab]) return openTab(account, tab, artist, member);
      const key = keyFor(account, change||enabled(account)?artist:'');
      const remembered = !change && (folders.get(key) || folders.get(account));
      // Call the native API while this Save or Choose button still has user activation.
      if (remembered) {
        if (await remembered.requestPermission(mode) !== 'granted') throw new DOMException('저장 폴더 쓰기 권한을 허용하거나 설정에서 폴더를 다시 선택해주세요.', 'NotAllowedError');
        if (await exists(remembered)) return remembered;
        // Moved or deleted: forget it, so the next Save click opens the folder picker.
        await forget(folders.get(key) === remembered ? key : account);
        throw new DOMException(`전에 고른 저장 폴더(${remembered.name})를 찾을 수 없어요. 다시 저장을 누르면 새 폴더를 골라요.`, 'NotFoundError');
      }
      const folder = await window.showDirectoryPicker(mode);
      await remember(change ? key : account, folder);
      return folder;
    }
  });
})();
