'use strict';
// Folder helper installers and the native messaging protocol, with synthetic
// folders in a temporary directory. The Windows helper runs wherever
// PowerShell is available (Windows PowerShell 5.1 on Windows, pwsh elsewhere);
// the Mac helper runs on macOS only. No Finder/Explorer window is opened
// (FROMM_FOLDER_HELPER_TEST_NO_OPEN) and no folder dialog is shown
// (FROMM_FOLDER_HELPER_TEST_PICK). The registry is not touched.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const build = require('../helpers/folder/build.cjs');

const root = path.join(__dirname, '..');
const dist = path.join(root, 'downloads');
const ID = '0123456789abcdef0123456789abcdef';
const OTHER = 'fedcba9876543210fedcba9876543210';

function which(cmd) {
  const r = spawnSync(process.platform === 'win32' ? 'where' : 'which', [cmd], { encoding: 'utf8' });
  return r.status === 0 ? r.stdout.split(/\r?\n/)[0].trim() : '';
}
const powershell = process.env.FROMM_PWSH || (process.platform === 'win32' ? 'powershell.exe' : which('pwsh'));
const bash = process.platform === 'win32' ? '' : which('bash');

function frame(value) {
  const body = Buffer.from(typeof value === 'string' ? value : JSON.stringify(value), 'utf8');
  const head = Buffer.alloc(4); head.writeUInt32LE(body.length, 0);
  return Buffer.concat([head, body]);
}
function unframe(out) {
  assert.ok(out.length >= 4, `helper wrote ${out.length} bytes`);
  const length = out.readUInt32LE(0);
  assert.equal(out.length, 4 + length, 'exactly one message and nothing after it');
  return JSON.parse(out.subarray(4).toString('utf8'));
}
function unzipFirst(buffer) {
  assert.equal(buffer.readUInt32LE(0), 0x04034b50);
  const nameLength = buffer.readUInt16LE(26), size = buffer.readUInt32LE(18);
  return { name: buffer.subarray(30, 30 + nameLength).toString('utf8'), data: buffer.subarray(30 + nameLength, 30 + nameLength + size) };
}
function synthetic() {
  const base = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'fromm-folder-helper-')));
  const saveRoot = path.join(base, 'Fromm'), wrong = path.join(base, 'Other');
  fs.mkdirSync(path.join(saveRoot, 'Artist', 'Member'), { recursive: true });
  fs.mkdirSync(wrong, { recursive: true });
  fs.writeFileSync(path.join(saveRoot, '.fromm-viewer-folder'), JSON.stringify({ app: 'Fromm Viewer', id: ID }));
  fs.writeFileSync(path.join(wrong, '.fromm-viewer-folder'), JSON.stringify({ app: 'Fromm Viewer', id: OTHER }));
  fs.writeFileSync(path.join(saveRoot, 'Artist', 'Member', '260101_synthetic.jpg'), 'synthetic');
  return { base, saveRoot, wrong, home: path.join(base, 'helper-home'), install: path.join(base, 'install') };
}

test('installers are rebuilt from the helper sources and carry the extension origin', () => {
  for (const [file, data] of Object.entries(build.outputs)) assert.ok(fs.readFileSync(path.join(root, 'helpers/folder', file)).equals(data), `${file} is up to date`);
  const mac = unzipFirst(fs.readFileSync(path.join(dist, 'Fromm-Folder-Helper-Mac.zip')));
  assert.equal(mac.name, 'Fromm-Folder-Helper-Install.command');
  const win = fs.readFileSync(path.join(dist, 'Fromm-Folder-Helper-Windows.cmd'), 'utf8');
  for (const text of [mac.data.toString('utf8'), win]) {
    assert.ok(text.includes(`chrome-extension://${build.EXTENSION_ID}/`));
    assert.ok(text.includes('com.fromm.viewer.folder'));
  }
  assert.match(build.EXTENSION_ID, /^[a-p]{32}$/);
  // cmd.exe reads the batch part before "exit /b": ASCII only, CRLF, no BOM.
  const batch = win.slice(0, win.indexOf('##FROMM-PS##'));
  assert.match(batch, /^@echo off\r\n/);
  assert.equal(/[^\x00-\x7f]/.test(batch), false);
  assert.equal(/[^\r]\n/.test(win), false, 'CRLF line endings');
  // The Unix mode in the ZIP keeps the .command file executable after Archive Utility unpacks it.
  const zipBytes = fs.readFileSync(path.join(dist, 'Fromm-Folder-Helper-Mac.zip'));
  const central = zipBytes.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
  assert.equal((zipBytes.readUInt32LE(central + 38) >>> 16) & 0o777, 0o755);
});

test('Mac installer writes the helper and browser registrations for the current user', { skip: !bash && 'bash not available' }, () => {
  const s = synthetic();
  const script = path.join(s.base, 'install.command');
  fs.writeFileSync(script, unzipFirst(fs.readFileSync(path.join(dist, 'Fromm-Folder-Helper-Mac.zip'))).data, { mode: 0o755 });
  fs.mkdirSync(path.join(s.install, 'Microsoft Edge'), { recursive: true });
  const run = spawnSync(bash, [script], { env: { ...process.env, FROMM_FOLDER_HELPER_INSTALL_ROOT: s.install }, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  const dir = path.join(s.install, 'FrommViewer/FolderHelper');
  assert.equal(fs.readFileSync(path.join(dir, 'folder-helper.js'), 'utf8'), fs.readFileSync(path.join(root, 'helpers/folder/folder-helper.js'), 'utf8').replace(/\r\n/g, '\n'));
  assert.ok(fs.statSync(path.join(dir, 'folder-host.sh')).mode & 0o100, 'host launcher is executable');
  for (const browser of ['Google/Chrome', 'Microsoft Edge']) {
    const manifest = JSON.parse(fs.readFileSync(path.join(s.install, browser, 'NativeMessagingHosts/com.fromm.viewer.folder.json'), 'utf8'));
    assert.deepEqual(manifest, { name: 'com.fromm.viewer.folder', description: 'Fromm Viewer folder helper', path: path.join(dir, 'folder-host.sh'), type: 'stdio', allowed_origins: [`chrome-extension://${build.EXTENSION_ID}/`] });
  }
  assert.equal(fs.existsSync(path.join(s.install, 'BraveSoftware')), false, 'browsers that are not installed are left alone');
});

function installWindows(s) {
  const env = { ...process.env, FROMM_FOLDER_HELPER_INSTALL_ROOT: s.install, FROMM_FOLDER_HELPER_SKIP_REGISTRY: '1' };
  let run;
  if (process.platform === 'win32') {
    run = spawnSync('cmd.exe', ['/d', '/c', path.join(dist, 'Fromm-Folder-Helper-Windows.cmd')], { env, input: '\r\n', encoding: 'utf8' });
  } else {
    const text = fs.readFileSync(path.join(dist, 'Fromm-Folder-Helper-Windows.cmd'), 'utf8');
    const body = path.join(s.base, 'install.ps1');
    fs.writeFileSync(body, '﻿' + text.slice(text.indexOf('##FROMM-PS##') + 12));
    run = spawnSync(powershell, ['-NoProfile', '-File', body], { env, encoding: 'utf8' });
  }
  assert.equal(run.status, 0, run.stdout + run.stderr);
  const manifest = JSON.parse(fs.readFileSync(path.join(s.install, 'com.fromm.viewer.folder.json'), 'utf8'));
  assert.equal(manifest.path, path.join(s.install, 'folder-host.cmd'));
  assert.deepEqual(manifest.allowed_origins, [`chrome-extension://${build.EXTENSION_ID}/`]);
  const helper = fs.readFileSync(path.join(s.install, 'folder-helper.ps1'));
  assert.deepEqual([...helper.subarray(0, 3)], [0xef, 0xbb, 0xbf], 'UTF-8 BOM so Windows PowerShell 5.1 reads the Korean text');
  // A PowerShell here-string drops the final newline.
  assert.equal(helper.subarray(3).toString('utf8').replace(/\r\n/g, '\n'), fs.readFileSync(path.join(root, 'helpers/folder/folder-helper.ps1'), 'utf8').replace(/^﻿/, '').replace(/\r\n/g, '\n').replace(/\n$/, ''));
}

function protocolChecks(name, host) {
  const s = synthetic();
  host.install?.(s);
  const ask = (message, extra = {}) => {
    const r = spawnSync(host.command, host.args(s), { input: frame(message), env: { ...process.env, FROMM_FOLDER_HELPER_HOME: s.home, FROMM_FOLDER_HELPER_TEST_NO_OPEN: '1', FROMM_FOLDER_HELPER_TEST_PICK: '', ...extra }, maxBuffer: 1 << 20 });
    assert.equal(r.status, 0, `${name}: ${r.stderr}`);
    return unframe(r.stdout);
  };
  const reveal = parts => ask({ op: 'reveal', folderId: ID, path: parts });
  const hello = ask({ op: 'hello' });
  assert.equal(hello.ok, true); assert.equal(hello.version, host.version); assert.equal(hello.platform, host.platform);
  assert.deepEqual(reveal(['Artist']), { ok: false, code: 'NOT_LINKED' });
  // The wrong folder is refused, then the right one is linked.
  assert.deepEqual(ask({ op: 'link', folderId: ID, name: 'Fromm' }, { FROMM_FOLDER_HELPER_TEST_PICK: `${s.wrong}|${s.saveRoot}` }), { ok: true });
  assert.deepEqual(ask({ op: 'link', folderId: ID, name: 'Fromm' }, { FROMM_FOLDER_HELPER_TEST_PICK: `${s.wrong}|${s.wrong}|${s.wrong}` }), { ok: false, code: 'MISMATCH' });
  assert.deepEqual(ask({ op: 'link', folderId: ID, name: 'Fromm' }, { FROMM_FOLDER_HELPER_TEST_PICK: '|' }), { ok: false, code: 'CANCELLED' }, 'closing the folder dialog');
  const saved = JSON.parse(fs.readFileSync(path.join(s.home, 'folders.json'), 'utf8'));
  assert.equal(fs.realpathSync(saved[ID]), fs.realpathSync(s.saveRoot));
  // Windows: the matched folder's marker is hidden (Explorer shows a name starting with a dot; user report
  // 2026-12-21), a marker that did not match is left alone, and a hidden marker still links and reveals.
  if (host.hidden) {
    assert.equal(host.hidden(path.join(s.saveRoot, '.fromm-viewer-folder')), true, 'the linked folder marker is hidden');
    assert.equal(host.hidden(path.join(s.wrong, '.fromm-viewer-folder')), false, 'a folder that did not match keeps its marker as it was');
  }
  const file = reveal(['Artist', 'Member', '260101_synthetic.jpg']);
  assert.equal(file.ok, true); assert.equal(file.selected, true);
  assert.equal(fs.realpathSync(file.opened), fs.realpathSync(path.join(s.saveRoot, 'Artist', 'Member', '260101_synthetic.jpg')));
  const gone = reveal(['Artist', 'Member', 'Later', 'missing.jpg']);
  assert.equal(gone.selected, false);
  assert.equal(fs.realpathSync(gone.opened), fs.realpathSync(path.join(s.saveRoot, 'Artist', 'Member')));
  for (const bad of [['..', 'escape.txt'], ['Artist/..', 'x'], ['a\\b'], [''], ['.'], 'Artist', [1]]) assert.deepEqual(reveal(bad), { ok: false, code: 'BAD_REQUEST' }, JSON.stringify(bad));
  assert.deepEqual(ask({ op: 'reveal', folderId: 'not-an-id', path: ['x'] }), { ok: false, code: 'BAD_REQUEST' });
  assert.deepEqual(ask({ op: 'unknown' }), { ok: false, code: 'BAD_REQUEST' });
  // A moved or replaced folder must be linked again. (A new marker: Windows will not overwrite a hidden file in place.)
  fs.rmSync(path.join(s.saveRoot, '.fromm-viewer-folder'));
  fs.writeFileSync(path.join(s.saveRoot, '.fromm-viewer-folder'), JSON.stringify({ id: OTHER }));
  assert.deepEqual(reveal(['Artist']), { ok: false, code: 'NOT_LINKED' });
  // Broken input still gets exactly one answer.
  const garbage = spawnSync(host.command, host.args(s), { input: Buffer.from([1, 0, 0, 0, 0x7b]), env: { ...process.env, FROMM_FOLDER_HELPER_HOME: s.home } });
  assert.equal(unframe(garbage.stdout).ok, false);
}

test('Windows helper answers hello, link and reveal inside the linked folder only', { skip: !powershell && 'PowerShell not available' }, () => {
  protocolChecks('windows', {
    platform: 'windows', version: '1.0.1', install: installWindows,
    // Explorer's own test: the Hidden attribute (only Windows has it apart from the dot in the name).
    hidden: process.platform === 'win32' ? file => {
      const r = spawnSync('powershell.exe', ['-NoProfile', '-Command', `(Get-Item -Force -LiteralPath '${file.replace(/'/g, "''")}').Attributes.HasFlag([IO.FileAttributes]::Hidden)`], { encoding: 'utf8' });
      assert.equal(r.status, 0, r.stderr);
      return r.stdout.trim() === 'True';
    } : null,
    command: process.platform === 'win32' ? 'cmd.exe' : powershell,
    args: s => process.platform === 'win32' ? ['/d', '/c', path.join(s.install, 'folder-host.cmd'), 'chrome-extension://test/'] : ['-NoProfile', '-File', path.join(s.install, 'folder-helper.ps1')],
  });
});

test('Mac helper answers hello, link and reveal inside the linked folder only', { skip: process.platform !== 'darwin' && 'macOS only' }, () => {
  protocolChecks('mac', {
    platform: 'mac', version: '1.0.0',
    install(s) {
      const script = path.join(s.base, 'install.command');
      fs.writeFileSync(script, unzipFirst(fs.readFileSync(path.join(dist, 'Fromm-Folder-Helper-Mac.zip'))).data, { mode: 0o755 });
      const run = spawnSync('/bin/bash', [script], { env: { ...process.env, FROMM_FOLDER_HELPER_INSTALL_ROOT: s.install }, encoding: 'utf8' });
      assert.equal(run.status, 0, run.stderr);
    },
    command: '/bin/bash',
    args: s => [path.join(s.install, 'FrommViewer/FolderHelper/folder-host.sh'), 'chrome-extension://test/'],
  });
});
