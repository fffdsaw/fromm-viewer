'use strict';
// Extension 1.1.0 folder relay: the content script forwards only the folder
// protocol, the background accepts only Fromm Viewer's top frame and passes
// only checked fields to the helper, and the answer is reduced to known keys.
// Synthetic chrome.* stubs; no browser, extension or helper.
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
// Objects made inside the vm context have other prototypes; compare plain copies.
const plain = value => value === undefined || typeof value === 'string' ? value : JSON.parse(JSON.stringify(value));

function background({nativeError = null, nativeAnswer = {ok: true}} = {}) {
  let onMessage = null;
  const native = [];
  const chrome = {
    runtime: {
      lastError: null,
      getManifest: () => ({version: '1.1.0'}),
      onConnect: {addListener() {}},
      onMessage: {addListener(fn) {onMessage = fn;}},
      connectNative() {throw new Error('LIVE port is not part of this test');},
      sendNativeMessage(host, message, callback) {
        native.push({host, message});
        chrome.runtime.lastError = nativeError ? {message: nativeError} : null;
        callback(nativeError ? undefined : nativeAnswer);
        chrome.runtime.lastError = null;
      }
    }
  };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'chrome_extension/native-background.js'), 'utf8'), {chrome, URL});
  const send = (message, sender = {frameId: 0, tab: {id: 1}, url: 'https://fffdsaw.github.io/fromm-viewer/'}) => new Promise(resolve => {
    const async = onMessage(message, sender, value => resolve(plain(value)));
    if (async !== true) setTimeout(() => resolve('(no answer)'), 10);
  });
  return {send, native: {get length() {return native.length;}, toJSON: () => native}};
}
const ID = '0123456789abcdef0123456789abcdef';

test('background relays hello, link and reveal to the folder helper with checked fields only', async () => {
  const b = background({nativeAnswer: {ok: true, version: '1.0.0', platform: 'mac', selected: true, opened: '/Users/x/secret', extra: {a: 1}}});
  assert.deepEqual(await b.send({type: 'fromm-folder', method: 'hello'}), {ok: true, version: '1.0.0', platform: 'mac', selected: true});
  await b.send({type: 'fromm-folder', method: 'link', params: {folderId: ID, name: 'Fromm', extra: 'x'}});
  await b.send({type: 'fromm-folder', method: 'reveal', params: {folderId: ID, path: ['Artist', '260101.jpg'], extra: 'x'}});
  assert.deepEqual(plain(b.native), [
    {host: 'com.fromm.viewer.folder', message: {op: 'hello'}},
    {host: 'com.fromm.viewer.folder', message: {op: 'link', folderId: ID, name: 'Fromm'}},
    {host: 'com.fromm.viewer.folder', message: {op: 'reveal', folderId: ID, path: ['Artist', '260101.jpg']}}
  ]);
});

test('background refuses other pages, frames and malformed requests before the helper starts', async () => {
  const b = background();
  const bad = {ok: false, code: 'BAD_REQUEST'};
  assert.deepEqual(await b.send({type: 'fromm-folder', method: 'hello'}, {frameId: 0, tab: {id: 1}, url: 'https://example.com/fromm-viewer/'}), bad);
  assert.deepEqual(await b.send({type: 'fromm-folder', method: 'hello'}, {frameId: 3, tab: {id: 1}, url: 'https://fffdsaw.github.io/fromm-viewer/'}), bad);
  for (const params of [{folderId: 'ABC', path: ['x']}, {folderId: ID, path: ['..', 'x']}, {folderId: ID, path: ['a/b']}, {folderId: ID, path: ['a\\b']}, {folderId: ID, path: []}, {folderId: ID, path: 'x'}, {folderId: ID, path: Array(33).fill('x')}])
    assert.deepEqual(await b.send({type: 'fromm-folder', method: 'reveal', params}), bad, JSON.stringify(params));
  assert.deepEqual(await b.send({type: 'fromm-folder', method: 'link', params: {folderId: ID, name: 'a\nb'}}), bad);
  assert.deepEqual(await b.send({type: 'fromm-folder', method: 'run', params: {}}), bad);
  assert.equal(await b.send({type: 'other'}), '(no answer)', 'other messages are left to other listeners');
  assert.deepEqual(plain(b.native), []);
});

test('a missing helper reads as not installed; other failures stay generic', async () => {
  assert.deepEqual(await background({nativeError: 'Specified native messaging host not found.'}).send({type: 'fromm-folder', method: 'hello'}), {ok: false, code: 'HELPER_NOT_INSTALLED'});
  assert.deepEqual(await background({nativeError: 'Native host has exited.'}).send({type: 'fromm-folder', method: 'hello'}), {ok: false, code: 'HELPER_FAILED'});
  assert.deepEqual(await background({nativeAnswer: 'text'}).send({type: 'fromm-folder', method: 'hello'}), {ok: false, code: 'HELPER_FAILED'});
});

test('content script answers the version itself and forwards only the folder protocol from its own window', async () => {
  const listeners = [], posted = [], sent = [];
  const window = {
    top: null,
    addEventListener(type, fn) {if (type === 'message') listeners.push(fn);},
    postMessage(data, origin) {posted.push({data, origin});}
  };
  window.top = window;
  const chrome = {runtime: {
    lastError: null,
    getManifest: () => ({version: '1.1.0'}),
    connect: () => ({onMessage: {addListener() {}}, onDisconnect: {addListener() {}}, postMessage() {}, disconnect() {}}),
    sendMessage(message, callback) {sent.push(message);callback({ok: true, selected: true});}
  }};
  vm.runInNewContext(fs.readFileSync(path.join(root, 'chrome_extension/native-content.js'), 'utf8'), {window, chrome, location: {origin: 'https://fffdsaw.github.io', pathname: '/fromm-viewer/'}});
  const page = (value, extra = {}) => {for (const fn of listeners) fn({source: window, origin: 'https://fffdsaw.github.io', data: {protocol: 'fromm-folder-v1', direction: 'page', value}, ...extra});};
  page({id: 1, method: 'extension'});
  page({id: 2, method: 'reveal', params: {folderId: ID, path: ['a.jpg']}});
  page({id: 3, method: 'reveal', params: {}}, {source: {}});
  page({id: 4, method: 'reveal', params: {}}, {origin: 'https://example.com'});
  page({id: 'x', method: 'hello'});
  page({id: 5, method: 'join', params: {}});
  assert.deepEqual(plain(sent), [{type: 'fromm-folder', method: 'reveal', params: {folderId: ID, path: ['a.jpg']}}]);
  const answers = plain(posted.filter(p => p.data.protocol === 'fromm-folder-v1').map(p => [p.origin, p.data.direction, p.data.value]));
  assert.deepEqual(answers, [
    ['https://fffdsaw.github.io', 'extension', {ok: true, extensionVersion: '1.1.0', id: 1}],
    ['https://fffdsaw.github.io', 'extension', {ok: true, selected: true, id: 2}]
  ]);
});
