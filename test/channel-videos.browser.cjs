'use strict';
// Mock service/browser smoke. This does not verify a real Fromm login or video.
const {chromium} = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const browserUI = process.env.CHANNEL_HISTORY_UI === '1';
// X11 accelerators exercise Chromium's browser navigation, including its
// history-skipping intervention. Playwright goBack uses a different CDP path.
async function back(page) {
  if (browserUI) execFileSync('xdotool', ['key', '--clearmodifiers', 'alt+Left']);
  else await page.goBack();
}
async function forward(page) {
  if (browserUI) execFileSync('xdotool', ['key', '--clearmodifiers', 'alt+Right']);
  else await page.goForward();
}
const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const adapter = fs.readFileSync(path.join(root, 'js/web-native-live.js'), 'utf8');
const output = process.env.CHANNEL_SCREENSHOT_DIR;
const thumbnail = '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="440"><defs><linearGradient id="g"><stop stop-color="#25334c"/><stop offset="1" stop-color="#714654"/></linearGradient></defs><rect width="640" height="440" fill="url(#g)"/><circle cx="320" cy="190" r="60" fill="#ffffff" opacity=".12"/><text x="320" y="290" fill="#ffffff" text-anchor="middle" font-family="sans-serif" font-size="24">CHANNEL VIDEO · TEST FIXTURE</text></svg>';
const upload = (id, title, timestamp = 1791534600000) => ({id, type: 'video', title, displayStartAt: timestamp, isVisible: true, thumbnail: {url: 'https://cdn.example/thumb.svg'}});
(async () => {
  const browser = await chromium.launch({headless: !browserUI, ...(process.env.PLAYWRIGHT_CHANNEL ? {channel: process.env.PLAYWRIGHT_CHANNEL} : {})});
  try {
    for (const mobile of [false, true]) {
      const context = await browser.newContext({viewport: mobile ? {width: 390, height: 844} : {width: 1440, height: 1000}, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1});
      const page = await context.newPage();
      const errors = [], requests = [];
      let denyDetail = false;
      let moreAttempts = 0, failMore = false;
      page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(() => {
        // Exercise the manual fallback when observers are unsupported.
        // The real automatic path is covered by video-list-autoload.browser.cjs.
        delete window.IntersectionObserver;
        // Mock only the media engine, keeping the real Viewer UI/API/playlist logic.
        window.channelHlsFixture = [];
        window.Hls = class {
          static isSupported() {return true;}
          static Events = {MANIFEST_PARSED: 'ready', ERROR: 'error'};
          static ErrorTypes = {NETWORK_ERROR: 'network', MEDIA_ERROR: 'media'};
          constructor() {window.channelHlsFixture.push(this);}
          loadSource(url) {this.source = url;}
          attachMedia(video) {this.video = video;}
          on() {}
          destroy() {this.destroyed = true;}
        };
      });
      await page.route('**/*', async route => {
        const url = new URL(route.request().url());
        const json = (body, status = 200) => route.fulfill({status, contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(body)});
        if (url.hostname === 'viewer.test') {
          if (url.pathname === '/outside.html') return route.fulfill({contentType: 'text/html', body: '<title>Outside Viewer</title>Previous page'});
          if (url.pathname.endsWith('/web-live-chat-probe.js')) return route.fulfill({contentType: 'text/javascript', body: fs.readFileSync(path.join(root, 'js/web-live-chat-probe.js'), 'utf8')});
          if (url.pathname.endsWith('/web-live-controls.js')) return route.fulfill({contentType: 'text/javascript', body: fs.readFileSync(path.join(root, 'js/web-live-controls.js'), 'utf8')});
          if (url.pathname.endsWith('/web-live-pip.js')) return route.fulfill({contentType: 'text/javascript', body: fs.readFileSync(path.join(root, 'js/web-live-pip.js'), 'utf8')});
          if (url.pathname.endsWith('/web-native-live.js')) return route.fulfill({contentType: 'text/javascript', body: adapter});
          return route.fulfill({contentType: 'text/html', body: html});
        }
        if (url.hostname === 'cdn.example') {
          if (url.pathname === '/thumb.svg') return route.fulfill({contentType: 'image/svg+xml', body: thumbnail});
          requests.push({url: url.toString(), media: true});
          return route.fulfill({contentType: 'application/vnd.apple.mpegurl', headers: {'access-control-allow-origin': '*'}, body: '#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-TARGETDURATION:1\n#EXTINF:1,\nsegment.ts\n#EXT-X-ENDLIST'});
        }
        if (url.hostname.endsWith('frommyarti.com')) {
          requests.push({url: url.toString(), headers: route.request().headers()});
          if (url.pathname === '/channels') return json({success: true, data: {channels: [{id: 'a', channelName: '아티스트 A', isSubscribed: true}, {id: 'b', channelName: '아티스트 B', isSubscribed: true}, {id: 'locked', channelName: '미구독', isSubscribed: false}]}});
          if (url.pathname === '/media/posts') {
            const channel = url.searchParams.get('channelId');
            if (channel === 'b') return json({success: true, data: {posts: [], isLast: true}});
            if (url.searchParams.has('postId')) {
              const cursor = url.searchParams.get('postId');
              if (cursor === 'replay-cursor') {
                moreAttempts++;
                if (moreAttempts === 1 || failMore) {
                  await new Promise(resolve => setTimeout(resolve, 120));
                  return json({success: false, message: 'HTTP 503'}, 503);
                }
                return json({success: true, data: {posts: [{id: 'replay-page-2', type: 'live_record', title: 'Channel에서 표시하지 않는 Replay'}], isLast: false}});
              }
              if (cursor === 'replay-page-2') return json({success: true, data: {posts: [upload('v1', '아티스트의 새로운 영상'), {id: 'hidden-page-3', type: 'video', isVisible: false}], isLast: false}});
              assert.equal(cursor, 'hidden-page-3');
              return json({success: true, data: {posts: [upload('v3', '세 번째 업로드 영상')], isLast: true}});
            }
            return json({success: true, data: {posts: [upload('v1', '아티스트의 새로운 영상'), upload('v2', '긴 제목도 자연스럽게 표시되는 채널 업로드 영상'), {id: 'hidden', type: 'video', isVisible: false}, {id: 'replay-cursor', type: 'live_record', title: 'Replay 전용', num: 9, displayStartAt: 1791500000000}], isLast: false}});
          }
          if (url.pathname.startsWith('/media/posts/')) {
            if (denyDetail) return json({success: false, message: 'HTTP 403'}, 403);
            return json({success: true, data: {post: {...upload(url.pathname.split('/').at(-1), '아티스트의 새로운 영상'), url: 'https://cdn.example/upload_original.m3u8?CloudFront-Policy=synthetic&CloudFront-Key-Pair-Id=synthetic&CloudFront-Signature=synthetic'}}});
          }
          return json({success: true, data: {liveRooms: []}});
        }
        return route.abort();
      });
      await require('./helpers/shell-assets.cjs')(page); await page.goto('http://viewer.test/outside.html');
      await require('./helpers/shell-assets.cjs')(page); await page.goto('http://viewer.test/index.html');
      await page.evaluate(() => {setActiveAuth('synthetic-session', 'synthetic-device', 'synthetic-account'); hideLoginGate(); state.filter = 'live'; renderLiveView();});
      // PC, nobody broadcasting: the page offers replays (2026-12-28) and the header has LIVE and Channel; phones keep the three tabs.
      if (mobile) assert.deepEqual(await page.locator('[data-live-center-mode]').allTextContents(), ['LIVE', 'Replay', 'Channel']);
      else {await page.locator('.live-empty').waitFor(); assert.deepEqual(await page.locator('#pcViewSwitch [data-pc-view]').allInnerTexts(), ['LIVE', 'Channel']);}
      await require('./helpers/center-navigation.cjs')(page,'channel');
      await page.locator('[data-channel-video-play="v1"]').waitFor();
      assert.equal(await page.locator('.channel-video-card').count(), 2);
      assert.equal(await page.locator('[data-channel-video-filter="locked"]').count(), 0);
      assert.equal(await page.getByText('Replay 전용', {exact: true}).count(), 0);
      assert.equal(await page.locator('.glowme-nav [data-glow-nav]').count(),9,'all navigation remains available in rail');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
      if (output) {fs.mkdirSync(output, {recursive: true}); await page.screenshot({path: path.join(output, `channel-${mobile ? 'mobile' : 'desktop'}.png`), fullPage: true});}
      await page.locator('#channelLoadMore').click();
      assert.equal(await page.locator('#channelLoadMore').isDisabled(), true);
      assert.equal(await page.locator('#channelLoadMore').getAttribute('aria-busy'), 'true');
      assert.equal(await page.locator('.channel-video-card').count(), 2);
      if (output) await page.screenshot({path: path.join(output, `channel-loading-${mobile ? 'mobile' : 'desktop'}.png`), fullPage: true});
      await page.locator('[data-channel-video-play="v3"]').waitFor();
      const moreCursors = requests.filter(r => r.headers && r.url.includes('/media/posts?') && new URL(r.url).searchParams.has('postId')).map(r => new URL(r.url).searchParams.get('postId'));
      assert.deepEqual(moreCursors, ['replay-cursor', 'replay-cursor', 'replay-page-2', 'hidden-page-3']);
      assert.equal(await page.locator('#channelLoadMore').count(), 0);
      // A persistent failure keeps existing cards and exposes a working retry.
      await page.locator('#channelRefresh').click();
      await page.waitForFunction(() => !channelVideoState.loading);
      failMore = true;
      await page.locator('#channelLoadMore').click();
      await page.locator('.channel-list-shell [role="alert"]').waitFor();
      assert.equal(await page.locator('.channel-video-card').count(), 2);
      assert.equal(await page.locator('#channelLoadMore').textContent(), '다시 시도');
      assert.equal(await page.locator('#channelLoadMore').isDisabled(), false);
      if (output) await page.screenshot({path: path.join(output, `channel-retry-${mobile ? 'mobile' : 'desktop'}.png`), fullPage: true});
      failMore = false;
      await page.locator('#channelLoadMore').click();
      await page.locator('[data-channel-video-play="v3"]').waitFor();
      assert.equal(await page.locator('.channel-list-shell [role="alert"]').count(), 0);
      await page.locator('[data-channel-video-filter="b"]').click();
      await page.getByText('이 페이지에 업로드된 미디어가 없습니다.').waitFor();
      await page.locator('[data-channel-video-filter="a"]').click();
      await page.locator('[data-channel-video-play="v1"]').click();
      await page.locator('#channelVideo').waitFor();
      await page.waitForFunction(() => channelVideoState.hls !== null);
      assert.equal(await page.evaluate(() => state.live.replaySelected), null);
      assert.ok(requests.some(r => r.media && r.url.includes('upload_original.m3u8') && r.url.includes('Policy=synthetic') && !r.url.includes('CloudFront-')));
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
      // Browser Back/Forward must stay inside Viewer and restore the Channel list/player.
      assert.equal(await page.evaluate(() => history.state?.frommChannel), true);
      assert.match(page.url(), /#channel=a:v1$/);
      await back(page);
      await page.locator('[data-channel-video-play="v1"]').waitFor();
      assert.equal(await page.locator('#channelVideo').count(), 0);
      assert.equal(await page.evaluate(() => channelVideoState.hls), null);
      await forward(page);
      await page.locator('#channelVideo').waitFor();
      await page.waitForFunction(() => channelVideoState.hls !== null);
      await page.locator('#channelBackToList').click();
      await page.locator('[data-channel-video-play="v1"]').waitFor();
      assert.equal(await page.evaluate(() => channelVideoState.hls), null);
      assert.equal(await page.evaluate(() => channelVideoState.blobUrls.length), 0);
      assert.equal(await page.evaluate(() => history.state.frommChannelList), true);
      // Forward restores the route even after choosing another tab/filter.
      await page.locator('[data-channel-video-filter="b"]').click();
      await page.getByText('이 페이지에 업로드된 미디어가 없습니다.').waitFor();
      await require('./helpers/center-navigation.cjs')(page,'replay');
      await forward(page);
      await page.locator('#channelVideo').waitFor();
      assert.equal(await page.evaluate(() => channelVideoState.channelId), 'a');
      assert.equal(await page.evaluate(() => state.live.centerMode), 'channel');
      // Sequential playback replaces this player entry rather than stacking it.
      const historyLength = await page.evaluate(() => history.length);
      await page.evaluate(() => playChannelVideo('v2'));
      await page.waitForFunction(() => channelVideoState.selected?.id === 'v2' && channelVideoState.hls);
      assert.equal(await page.evaluate(() => history.length), historyLength);
      await back(page);
      await page.locator('[data-channel-video-play="v1"]').waitFor();
      await forward(page);
      await page.waitForFunction(() => channelVideoState.selected?.id === 'v2' && channelVideoState.hls);
      // Reload leaves a persisted player history entry. A new UI play must seed
      // a list again, rather than using that stale player as its predecessor.
      await page.reload();
      await page.evaluate(() => {setActiveAuth('synthetic-session', 'synthetic-device', 'synthetic-account'); hideLoginGate(); state.filter = 'live'; renderLiveView();});
      await require('./helpers/center-navigation.cjs')(page,'channel');
      await page.locator('[data-channel-video-play="v1"]').click();
      await page.waitForFunction(() => channelVideoState.hls);
      await back(page);
      await page.locator('[data-channel-video-play="v1"]').waitFor();
      await page.locator('[data-channel-video-play="v2"]').click();
      await page.waitForFunction(() => channelVideoState.hls);
      await page.locator('#channelBackToList').click();
      await page.locator('[data-channel-video-play="v1"]').waitFor();
      assert.ok(page.url().startsWith('http://viewer.test/index.html'));
      denyDetail = true;
      await page.locator('[data-channel-video-play="v1"]').click();
      await page.locator('.channel-player .replay-error').waitFor();
      assert.equal(await page.locator('#channelVideo').count(), 0);
      assert.equal(await page.locator('.live-center-tabs').isVisible(), false, 'player keeps only Back/title/video');
      await page.locator('#channelBackToList').click();
      await page.locator('[data-channel-video-play="v1"]').waitFor();
      assert.equal(await page.locator('.glowme-nav').isVisible(), true, 'error Back restores tab navigation');
      await require('./helpers/center-navigation.cjs')(page,'replay');
      await page.getByText('Replay 전용', {exact: true}).waitFor();
      assert.equal(await page.getByText('아티스트의 새로운 영상', {exact: true}).count(), 0);
      await page.locator('[data-replay-post="replay-cursor"] .replay-play').click();
      await page.locator('#replayBackToList').waitFor();
      await back(page);
      await page.waitForFunction(() => state.live.replaySelected === null);
      assert.equal(await page.evaluate(() => state.live.centerMode), 'replay', 'Channel history must not hijack Replay Back');
      await page.locator('[data-replay-post="replay-cursor"]').waitFor();
      await require('./helpers/center-navigation.cjs')(page,'live');
      if (mobile) assert.equal(await page.locator('[data-live-center-mode="live"].active').count(), 1);
      else {await page.locator('.live-empty').waitFor(); assert.equal(await page.locator('#pcViewSwitch [data-pc-view="live"]:not([aria-current="false"])').count(), 1);}
      await require('./helpers/center-navigation.cjs')(page,'channel');
      await page.locator('[data-channel-video-play="v1"]').waitFor();
      await page.evaluate(() => forgetSavedAuth());
      assert.equal(await page.evaluate(() => channelVideoState.pages.size), 0);
      const apiRequests = requests.filter(r => r.headers && r.url.includes('/media/posts'));
      assert.ok(apiRequests.length > 0);
      assert.ok(apiRequests.every(r => r.headers.authorization === 'Bearer synthetic-session' && r.headers.uuid === 'synthetic-device' && ['a', 'b'].includes(r.headers['channel-id'])));
      assert.deepEqual(errors, []);
      console.log(`${mobile ? 'Mobile 390px emulation' : 'Desktop 1440px'}: ${browserUI ? 'browser UI Alt+Left/Right' : 'CDP Back/Forward'}, reload/re-entry, sequential playback, tab/filter restoration, pagination, selection, 403/503, cleanup, Replay/LIVE isolation, logout, headers PASS (mock service/media; no Android device)`);
      await context.close();
    }
  } finally {await browser.close();}
})().catch(e => {console.error(e); process.exitCode = 1;});
