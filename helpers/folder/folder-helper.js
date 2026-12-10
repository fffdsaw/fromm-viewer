// Fromm Viewer folder helper for macOS (Chrome/Edge native messaging host).
// Runs with /usr/bin/osascript -l JavaScript, one request per launch: read one
// message from Chrome, answer once, exit. It only opens Finder inside folders
// the user linked by choosing them here, and a folder is linked only when the
// page's marker file in it matches.
ObjC.import('Foundation');
ObjC.import('AppKit');
ObjC.import('stdlib');

const HELPER_VERSION = '1.0.0';
const MARKER_NAME = '.fromm-viewer-folder';
const env = name => { const value = $.NSProcessInfo.processInfo.environment.objectForKey(name); return value.isNil() ? '' : ObjC.unwrap(value); };
const fm = $.NSFileManager.defaultManager;

function configDir() {
  return env('FROMM_FOLDER_HELPER_HOME') || ObjC.unwrap($('~/Library/Application Support/FrommViewer/FolderHelper').stringByExpandingTildeInPath);
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function bytesOf(data) {
  const text = ObjC.unwrap(data.base64EncodedStringWithOptions(0)).replace(/=+$/, '');
  const out = [];
  for (let i = 0, bits = 0, value = 0; i < text.length; i++) {
    value = (value << 6) | B64.indexOf(text[i]); bits += 6;
    if (bits >= 8) { bits -= 8; out.push((value >> bits) & 255); }
  }
  return out;
}
function dataOf(bytes) {
  let text = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] || 0) << 8) | (bytes[i + 2] || 0);
    text += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (i + 1 < bytes.length ? B64[(n >> 6) & 63] : '=') + (i + 2 < bytes.length ? B64[n & 63] : '=');
  }
  return $.NSData.alloc.initWithBase64EncodedStringOptions(text, 0);
}

function readMessage() {
  const input = $.NSFileHandle.fileHandleWithStandardInput;
  const header = input.readDataOfLength(4);
  if (header.length < 4) return null;
  const h = bytesOf(header);
  const length = (h[0] | (h[1] << 8) | (h[2] << 16) | (h[3] << 24)) >>> 0;
  if (length <= 0 || length > 65536) return null;
  const body = input.readDataOfLength(length);
  if (body.length < length) return null;
  return JSON.parse(ObjC.unwrap($.NSString.alloc.initWithDataEncoding(body, $.NSUTF8StringEncoding)));
}

function writeMessage(value) {
  const body = $(JSON.stringify(value)).dataUsingEncoding($.NSUTF8StringEncoding);
  const n = body.length;
  const output = $.NSFileHandle.fileHandleWithStandardOutput;
  output.writeData(dataOf([n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >> 24) & 255]));
  output.writeData(body);
}

function readText(path, limit) {
  const attributes = fm.attributesOfItemAtPathError(path, null);
  if (attributes.isNil() || ObjC.unwrap(attributes.fileSize) > limit) return null;
  const text = $.NSString.stringWithContentsOfFileEncodingError(path, $.NSUTF8StringEncoding, null);
  return text.isNil() ? null : ObjC.unwrap(text);
}

function readFolders() {
  const text = readText(configDir() + '/folders.json', 1 << 20);
  const map = {};
  try { const saved = JSON.parse(text || '{}'); for (const [id, path] of Object.entries(saved)) if (typeof path === 'string') map[id] = path; } catch {}
  return map;
}

function saveFolders(map) {
  fm.createDirectoryAtPathWithIntermediateDirectoriesAttributesError(configDir(), true, $(), null);
  $(JSON.stringify(map, null, 2)).writeToFileAtomicallyEncodingError(configDir() + '/folders.json', true, $.NSUTF8StringEncoding, null);
}

const validId = id => typeof id === 'string' && /^[0-9a-f]{32}$/.test(id);
const validPart = part => typeof part === 'string' && part.length >= 1 && part.length <= 255 && part !== '.' && part !== '..' && !/[\/\\:\x00-\x1f]/.test(part);
const standard = path => ObjC.unwrap($(path).stringByStandardizingPath);
const isFile = path => { const dir = Ref(); return fm.fileExistsAtPathIsDirectory(path, dir) && !dir[0]; };
const isFolder = path => { const dir = Ref(); return fm.fileExistsAtPathIsDirectory(path, dir) && !!dir[0]; };

function markerMatches(folder, id) {
  const text = readText(folder + '/' + MARKER_NAME, 4096);
  if (!text) return false;
  try { return JSON.parse(text).id === id; } catch { return false; }
}

let testPick = 0;
function chooseFolder(name) {
  const scripted = env('FROMM_FOLDER_HELPER_TEST_PICK');
  if (scripted) { const picks = scripted.split('|'); return picks[testPick++] || null; }
  const app = Application.currentApplication();
  app.includeStandardAdditions = true;
  app.activate();
  try { return standard(app.chooseFolder({ withPrompt: `Fromm Viewer 저장 폴더를 골라주세요: ${name}` }).toString()); }
  catch (error) { return null; }
}

function note(text) {
  if (env('FROMM_FOLDER_HELPER_TEST_PICK')) return;
  const app = Application.currentApplication();
  app.includeStandardAdditions = true;
  try { app.displayDialog(text, { buttons: ['확인'], defaultButton: '확인', withTitle: 'Fromm Viewer' }); } catch {}
}

function link(request) {
  if (!validId(request.folderId)) return { ok: false, code: 'BAD_REQUEST' };
  const name = String(request.name || '').slice(0, 255);
  for (let attempt = 0; attempt < 3; attempt++) {
    const picked = chooseFolder(name);
    if (!picked) return { ok: false, code: 'CANCELLED' };
    const folder = standard(picked);
    if (markerMatches(folder, request.folderId)) {
      const map = readFolders(); map[request.folderId] = folder; saveFolders(map);
      return { ok: true };
    }
    note(`고른 폴더가 Fromm Viewer 저장 폴더(${name})가 아니에요. 다시 골라주세요.`);
  }
  return { ok: false, code: 'MISMATCH' };
}

function open(target, select) {
  if (env('FROMM_FOLDER_HELPER_TEST_NO_OPEN')) return;
  const url = $.NSURL.fileURLWithPath(target);
  if (select) $.NSWorkspace.sharedWorkspace.activateFileViewerSelectingURLs($([url]));
  else $.NSWorkspace.sharedWorkspace.openURL(url);
}

function reveal(request) {
  if (!validId(request.folderId) || !Array.isArray(request.path) || request.path.length > 32 || !request.path.every(validPart)) return { ok: false, code: 'BAD_REQUEST' };
  const root = readFolders()[request.folderId];
  // Moved or replaced folders must be linked again.
  if (!root || !markerMatches(root, request.folderId)) return { ok: false, code: 'NOT_LINKED' };
  const rootFull = standard(root).replace(/\/+$/, '');
  const target = standard([rootFull, ...request.path].join('/'));
  if (target !== rootFull && !target.startsWith(rootFull + '/')) return { ok: false, code: 'BAD_REQUEST' };
  const shown = env('FROMM_FOLDER_HELPER_TEST_NO_OPEN');
  if (isFile(target)) { open(target, true); return shown ? { ok: true, selected: true, opened: target } : { ok: true, selected: true }; }
  // The file is gone: open the deepest folder that still exists.
  let folder = target;
  while (folder.length > rootFull.length && !isFolder(folder)) folder = folder.slice(0, folder.lastIndexOf('/'));
  open(folder, false);
  return shown ? { ok: true, selected: false, opened: folder } : { ok: true, selected: false };
}

function run() {
  let response = { ok: false, code: 'BAD_REQUEST' };
  try {
    const request = readMessage();
    if (request && request.op === 'hello') response = { ok: true, version: HELPER_VERSION, platform: 'mac' };
    else if (request && request.op === 'link') response = link(request);
    else if (request && request.op === 'reveal') response = reveal(request);
  } catch (error) { response = { ok: false, code: 'HELPER_ERROR' }; }
  writeMessage(response);
  // Exit here so osascript never prints a result after the message.
  $.exit(0);
}
