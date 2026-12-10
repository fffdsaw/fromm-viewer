'use strict';
// 폴더 바로 열기 on PC: settings row, install sheet, linking and reveal through
// a synthetic extension + helper (window messages only), real isolated OPFS
// folders. No account, OS folder, extension or helper is used.
const {chromium} = require('playwright'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const {serve, open} = require('./helpers/phase3-fixture.cjs');
const root = path.join(__dirname, '..');

(async () => {
  const server = await serve(), browser = await chromium.launch({headless: true, ...(process.env.PLAYWRIGHT_CHANNEL ? {channel: process.env.PLAYWRIGHT_CHANNEL} : {})});
  try {
    for (const os of ['mac', 'windows']) {
      const wrapper = {newContext: async options => {
        const c = await browser.newContext(options);
        await c.addInitScript(os => {
          Object.defineProperty(navigator, 'userAgentData', {configurable: true, get: () => ({platform: os === 'mac' ? 'macOS' : 'Windows'})});
          window.folderPath = ['Pictures'];
          window.showDirectoryPicker = async () => {let dir = await navigator.storage.getDirectory();for (const part of folderPath) dir = await dir.getDirectoryHandle(part, {create: true});return dir;};
          FileSystemHandle.prototype.requestPermission = async () => 'granted';
          window.pickerCalls = [];
          window.showOpenFilePicker = async options => {pickerCalls.push(options?.startIn?.name || '');throw new DOMException('closed', 'AbortError');};
          // Synthetic extension 1.1.0 and helper: answers the page's window messages.
          window.fakeHelper = {extension: '1.1.0', installed: false, linked: new Set(), links: [], reveals: [], answerLink: 'ok'};
          window.addEventListener('message', event => {
            const m = event.data;
            if (event.source !== window || m?.protocol !== 'fromm-folder-v1' || m.direction !== 'page') return;
            const {id, method, params} = m.value, h = window.fakeHelper;
            const answer = value => setTimeout(() => window.postMessage({protocol: 'fromm-folder-v1', direction: 'extension', value: {...value, id}}, location.origin), 20);
            if (method === 'extension') {if (h.extension) answer({ok: true, extensionVersion: h.extension});return;}
            if (!h.installed) return answer({ok: false, code: 'HELPER_NOT_INSTALLED'});
            if (method === 'hello') return answer({ok: true, version: '1.0.0', platform: os});
            if (method === 'link') {h.links.push(params);if (h.answerLink === 'ok') h.linked.add(params.folderId);return answer(h.answerLink === 'ok' ? {ok: true} : {ok: false, code: h.answerLink});}
            if (method === 'reveal') {h.reveals.push(params);return answer(h.linked.has(params.folderId) ? {ok: true, selected: true} : {ok: false, code: 'NOT_LINKED'});}
          });
        }, os);
        return c;
      }};
      const {page, context, errors} = await open(wrapper, server.url, {width: 1440});
      const viewer = os === 'mac' ? 'Finder' : '탐색기';
      const show = async () => {await page.evaluate(() => FrommGlowME.setRailOpen(true));await page.locator('#glassSettingsBtn').click();await page.locator('[data-settings-tab="general"]').click();};
      const closeSettings = () => page.locator('#glassSettingsDialog .glass-settings-done').click();
      const row = page.locator('#glassSettingsDialog .folder-open-row');
      const marker = name => page.evaluate(async name => {try {const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(name);return JSON.parse(await (await (await dir.getFileHandle('.fromm-viewer-folder')).getFile()).text());} catch {return null;}}, name);

      // 1. The row sits in 저장 위치 after the tab rows, off by default.
      await show();
      await row.waitFor();
      assert.equal(await row.locator('h4').innerText(), '폴더 바로 열기새로');
      assert.equal(await row.getAttribute('data-state'), 'off');
      assert.equal(await row.locator('[data-state]').innerText(), '꺼짐 · 지금은 파일 창으로 열려요');
      assert.equal(await row.locator('[data-action]').innerText(), '켜기');
      assert.equal(await page.evaluate(() => document.querySelector('.folder-open-row').nextElementSibling?.classList.contains('save-folder-split')), true);

      // 2. 켜기 opens the install sheet for this computer; nothing is installed yet and no base folder exists.
      await row.locator('[data-action]').click();
      const sheet = page.locator('#folderHelperDialog');
      await sheet.waitFor();
      assert.equal(await sheet.locator(`[data-os="${os}"]`).getAttribute('aria-pressed'), 'true');
      const href = await sheet.locator('[data-download]').getAttribute('href');
      assert.equal(href, os === 'mac' ? 'helpers/folder/dist/Fromm-Folder-Helper-Mac.zip' : 'helpers/folder/dist/Fromm-Folder-Helper-Windows.cmd');
      const served = await page.evaluate(async href => [...new Uint8Array(await (await fetch(href)).arrayBuffer())].length, href);
      assert.equal(served, fs.statSync(path.join(root, href)).size, 'the installer is served from the site');
      await page.waitForFunction(() => document.querySelector('#folderHelperDialog [data-status]')?.textContent === '도우미 연결 기다리는 중…');
      assert.equal(await sheet.locator('[data-choose]').isDisabled(), true);
      assert.equal(await sheet.locator('[data-link]').innerText(), '먼저 설정 › 저장 위치에서 기본 폴더를 정해주세요.');
      assert.equal(await sheet.locator('[data-extension]').isVisible(), false);
      // The other system's steps are one tab away.
      const other = os === 'mac' ? 'windows' : 'mac';
      await sheet.locator(`[data-os="${other}"]`).click();
      assert.match(await sheet.locator('[data-warn]').innerText(), other === 'mac' ? /그래도 열기/ : /추가 정보.*실행/);
      await sheet.locator(`[data-os="${os}"]`).click();
      if (os === 'mac') {
        await page.addScriptTag({path: require.resolve('axe-core/axe.min.js')});
        const violations = await page.evaluate(async () => (await axe.run('#folderHelperDialog', {runOnly: {type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa']}})).violations.map(v => v.id));
        assert.deepEqual(violations, [], 'install sheet accessibility');
        const out = process.env.FOLDER_OPEN_DIR;
        if (out) {fs.mkdirSync(out, {recursive: true});await sheet.screenshot({path: path.join(out, 'install-sheet.png')});}
      }
      await sheet.locator('.folder-helper-later').click();
      assert.equal(await sheet.isVisible(), false);

      // 3. Choose the base folder, install the helper, then link: the page writes the marker, the helper checks it.
      await page.getByRole('button', {name: '폴더 선택', exact: true}).click();
      await page.evaluate(() => {fakeHelper.installed = true;});
      await row.locator('[data-action]').click();
      await page.waitForFunction(() => document.querySelector('#folderHelperDialog [data-status]')?.textContent === '도우미 연결됨 · 폴더를 골라주세요');
      assert.equal(await sheet.locator('[data-step="run"]').getAttribute('data-done'), 'true');
      assert.equal(await sheet.locator('[data-link]').innerText(), '도우미가 폴더 선택 창을 한 번 띄워요. 설정의 기본 폴더(Pictures)를 고르면 맞는 폴더인지 자동으로 확인해요.');
      await page.evaluate(() => {fakeHelper.answerLink = 'CANCELLED';});
      await sheet.locator('[data-choose]').click();
      await page.waitForFunction(() => document.querySelector('#folderHelperDialog [data-status]')?.textContent === '폴더 선택을 취소했어요. 다시 골라주세요.');
      assert.equal(await row.getAttribute('data-state'), 'off', 'nothing turns on until a folder is linked');
      await page.evaluate(() => {fakeHelper.answerLink = 'ok';});
      await sheet.locator('[data-choose]').click();
      await page.waitForFunction(() => !document.querySelector('#folderHelperDialog').open);
      const baseMarker = await marker('Pictures');
      assert.match(baseMarker.id, /^[0-9a-f]{32}$/);
      assert.deepEqual(await page.evaluate(() => fakeHelper.links.at(-1)), {folderId: baseMarker.id, name: 'Pictures'});
      assert.equal(await row.getAttribute('data-state'), 'on');
      assert.equal(await row.locator('[data-state]').innerText(), `켜짐 · ${viewer}에서 파일을 골라서 보여줘요`);
      assert.equal(await row.locator('[data-action]').innerText(), '끄기');
      if (os === 'mac' && process.env.FOLDER_OPEN_DIR) await page.locator('#glassSettingsDialog .save-folder-card').screenshot({path: path.join(process.env.FOLDER_OPEN_DIR, 'settings-row-on.png')});
      await closeSettings();

      // 4. 폴더 열기 after a save asks the helper for the file inside the linked base folder.
      const saved = async (tabFolder, file) => {
        await page.evaluate(async ([tabFolder, file]) => {
          const base = await (await navigator.storage.getDirectory()).getDirectoryHandle(tabFolder[0]);
          let dir = base;for (const part of tabFolder.slice(1)) dir = await dir.getDirectoryHandle(part, {create: true});
          FrommSavedFiles.note(file, {folder: FrommSavedFiles.place(dir)});
          showSaveNotice('저장 완료');
        }, [tabFolder, file]);
        await page.locator('#saveResultOpenFolder').waitFor();
      };
      await saved(['Pictures', 'Media'], '260101_synthetic.jpg');
      assert.equal(await page.locator('.save-result-folder-hint').isVisible().catch(() => false), false, 'no hint while the helper is on');
      await page.locator('#saveResultOpenFolder').click();
      await page.waitForFunction(() => fakeHelper.reveals.length === 1);
      assert.deepEqual(await page.evaluate(() => fakeHelper.reveals[0]), {folderId: baseMarker.id, path: ['Media', '260101_synthetic.jpg']});
      assert.deepEqual(await page.evaluate(() => pickerCalls), [], 'no file window when the helper opened the folder');

      // 5. A tab folder outside the base is linked once, on its first 폴더 열기.
      await page.evaluate(async () => {folderPath = ['Elsewhere'];await FrommSaveFolder.chooseTab(currentAccountScope(), 'live');});
      await saved(['Elsewhere'], 'replay.mp4');
      await page.locator('#saveResultOpenFolder').click();
      await page.waitForFunction(() => fakeHelper.reveals.length === 3 && fakeHelper.links.length === 3);
      const otherMarker = await marker('Elsewhere');
      assert.notEqual(otherMarker.id, baseMarker.id);
      assert.deepEqual(await page.evaluate(() => [fakeHelper.links[2], fakeHelper.reveals[1], fakeHelper.reveals[2]]), [
        {folderId: otherMarker.id, name: 'Elsewhere'},
        {folderId: otherMarker.id, path: ['replay.mp4']},
        {folderId: otherMarker.id, path: ['replay.mp4']}
      ]);

      // 6. Helper gone: the file window opens as before, with the mockup's notice; settings offers 다시 설치.
      await page.evaluate(() => {fakeHelper.installed = false;});
      await saved(['Pictures', 'Media'], 'second.jpg');
      await page.locator('#saveResultOpenFolder').click();
      await page.waitForFunction(() => document.querySelector('#saveResultSummary')?.textContent.startsWith('도우미가 응답하지 않아'));
      assert.deepEqual(await page.evaluate(() => pickerCalls), ['Media']);
      assert.equal(await page.locator('#saveResultSummary').innerText(), '도우미가 응답하지 않아 파일 창으로 열었어요 · 설정 › 저장에서 다시 설치할 수 있어요');
      await page.evaluate(() => closeSaveResultModal({immediate: true}));
      await show();
      assert.equal(await row.getAttribute('data-state'), 'missing');
      assert.equal(await row.locator('[data-state]').innerText(), '도우미를 찾지 못했어요');
      assert.equal(await row.locator('[data-action]').innerText(), '다시 설치');

      // 7. 끄기 returns to the file window with a one-line hint; the hint opens the install sheet.
      await page.evaluate(() => {fakeHelper.installed = true;});
      await page.evaluate(() => FrommFolderOpen.check({fresh: true}));
      await page.waitForFunction(() => document.querySelector('.folder-open-row').dataset.state === 'on');
      await row.locator('[data-action]').click();
      assert.equal(await row.getAttribute('data-state'), 'off');
      await closeSettings();
      await saved(['Pictures', 'Media'], 'third.jpg');
      const hint = page.locator('.save-result-folder-hint');
      assert.equal(await hint.innerText(), `지금은 파일 창으로 열려요 · ${viewer}에서 바로 열기 켜기`);
      if (os === 'mac' && process.env.FOLDER_OPEN_DIR) await page.waitForTimeout(800), await page.locator('#saveResultModal .save-result-card').screenshot({path: path.join(process.env.FOLDER_OPEN_DIR, 'notice-hint.png')});
      const before = await page.evaluate(() => fakeHelper.reveals.length);
      await page.locator('#saveResultOpenFolder').click();
      await page.waitForFunction(() => pickerCalls.length === 2);
      assert.equal(await page.evaluate(() => fakeHelper.reveals.length), before, 'off means no helper request');
      await hint.locator('button').click();
      await sheet.waitFor();
      await sheet.locator('.folder-helper-close').click();

      // 8. An extension older than 1.1.0 does not answer: the sheet asks for the update first.
      await page.evaluate(() => {fakeHelper.extension = null;});
      await page.evaluate(() => FrommFolderOpen.openSheet());
      await sheet.locator('[data-extension]').waitFor();
      assert.match(await sheet.locator('[data-extension] a').getAttribute('href'), /chrome_extension\.zip$/);
      await sheet.locator('.folder-helper-close').click();

      assert.deepEqual(errors, []);
      await context.close();
    }

    // Phones: no settings row and 폴더 열기 stays the existing PC-only control.
    const phone = await open(browser, server.url, {width: 390, height: 844});
    assert.equal(await phone.page.locator('.folder-open-row').count(), 0);
    assert.deepEqual(phone.errors, []);
    await phone.context.close();
    console.log('폴더 바로 열기: settings row states, install sheet (Mac/Windows), marker + link, reveal in base and outside tab folders, helper-missing fallback, off hint, old extension PASS');
  } finally {await browser.close();await server.close();}
})().catch(error => {console.error(error);process.exitCode = 1;});
