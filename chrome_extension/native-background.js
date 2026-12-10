'use strict';
function allowedSender(sender) {
  if (sender.frameId !== 0 || !Number.isInteger(sender.tab?.id)) return false;
  try { const u = new URL(sender.url); return u.origin === 'https://fffdsaw.github.io' && u.pathname.startsWith('/fromm-viewer/'); } catch { return false; }
}
chrome.runtime.onConnect.addListener(port => {
  if (port.name !== 'fromm-native-web' || !allowedSender(port.sender)) { port.disconnect(); return; }
  let nativePort;
  function open() {
    if (nativePort) return nativePort;
    nativePort = chrome.runtime.connectNative('com.fromm.viewer.native_live');
    nativePort.onMessage.addListener(value => { try { port.postMessage(value?.id && value?.ok ? { ...value, extensionVersion: chrome.runtime.getManifest().version } : value); } catch {} });
    nativePort.onDisconnect.addListener(() => {
      void chrome.runtime.lastError;
      nativePort = null;
      try { port.postMessage({ type: 'status', value: { stage: 'native-disconnected' } }); } catch {}
    });
    return nativePort;
  }
  port.onMessage.addListener(message => {
    if (!Number.isSafeInteger(message?.id) || !['hello', 'join', 'leave', 'show', 'frame-ack', 'diagnostics'].includes(message.method)) return;
    let params = {};
    if(message.method==='diagnostics'){
      if(!nativePort || Object.keys(message.params||{}).length!==1 || typeof message.params?.enabled!=='boolean') return;
      nativePort.postMessage({id:message.id,method:'diagnostics',params:{enabled:message.params.enabled}});return;
    }
    if (message.method === 'frame-ack') {
      if (!nativePort || Object.keys(message.params || {}).length !== 1 || !Number.isSafeInteger(message.params?.sequence) || message.params.sequence <= 0) return;
      nativePort.postMessage({ id: message.id, method: 'frame-ack', params: { sequence: message.params.sequence } }); return;
    }
    if (message.method === 'join') {
      const p = message.params;
      if (!p || Object.keys(p).some(k => !['roomId', 'channelId', 'uuid', 'authToken'].includes(k))) return;
      for (const k of ['roomId', 'channelId', 'uuid', 'authToken']) if (typeof p[k] !== 'string' || !p[k] || p[k].length > (k === 'authToken' ? 16384 : 255) || /[\r\n]/.test(p[k])) return;
      params = { roomId: p.roomId, channelId: p.channelId, uuid: p.uuid, authToken: p.authToken };
    }
    try { open().postMessage({ id: message.id, method: message.method, params }); }
    catch { port.postMessage({ id: message.id, ok: false, code: 'NATIVE_NOT_INSTALLED' }); }
  });
  port.onDisconnect.addListener(() => {
    void chrome.runtime.lastError;
    nativePort?.disconnect(); nativePort = null;
  });
});
// Folder helper (1.1.0): the page asks a small helper the user installed to open
// Finder/Explorer at a saved file. Only these three requests and fields pass.
const FOLDER_HOST = 'com.fromm.viewer.folder';
const folderId = value => typeof value === 'string' && /^[0-9a-f]{32}$/.test(value);
const folderPart = value => typeof value === 'string' && value.length >= 1 && value.length <= 255 && value !== '.' && value !== '..' && !/[\\/\x00-\x1f]/.test(value);
function folderRequest(method, params) {
  if (method === 'hello') return { op: 'hello' };
  if (method === 'link' && folderId(params?.folderId) && typeof params.name === 'string' && params.name.length <= 255 && !/[\x00-\x1f]/.test(params.name)) return { op: 'link', folderId: params.folderId, name: params.name };
  if (method === 'reveal' && folderId(params?.folderId) && Array.isArray(params.path) && params.path.length >= 1 && params.path.length <= 32 && params.path.every(folderPart)) return { op: 'reveal', folderId: params.folderId, path: [...params.path] };
  return null;
}
function folderAnswer(value) {
  if (!value || typeof value !== 'object') return { ok: false, code: 'HELPER_FAILED' };
  const answer = { ok: value.ok === true };
  if (typeof value.code === 'string' && /^[A-Z_]{1,40}$/.test(value.code)) answer.code = value.code;
  if (typeof value.version === 'string' && /^[0-9.]{1,20}$/.test(value.version)) answer.version = value.version;
  if (value.platform === 'mac' || value.platform === 'windows') answer.platform = value.platform;
  if (typeof value.selected === 'boolean') answer.selected = value.selected;
  return answer;
}
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type !== 'fromm-folder') return false;
  const request = allowedSender(sender) ? folderRequest(message.method, message.params) : null;
  if (!request) { sendResponse({ ok: false, code: 'BAD_REQUEST' }); return false; }
  try {
    chrome.runtime.sendNativeMessage(FOLDER_HOST, request, response => {
      const error = chrome.runtime.lastError;
      if (error) sendResponse({ ok: false, code: /not found|not registered/i.test(error.message || '') ? 'HELPER_NOT_INSTALLED' : 'HELPER_FAILED' });
      else sendResponse(folderAnswer(response));
    });
  } catch { sendResponse({ ok: false, code: 'HELPER_FAILED' }); }
  return true;
});
