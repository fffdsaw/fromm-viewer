/* PC: the LIVE screen while nobody is broadcasting. Instead of a black player it says so
   and offers the newest replays of every subscribed artist. */
(() => {
  'use strict';
  const SHOWN = 6;
  const timeline = () => document.querySelector('#timeline');
  const view = () => timeline()?.querySelector(':scope>.live-empty');
  const make = (tag, className, text) => {const el = document.createElement(tag);if (className) el.className = className;if (text != null) el.textContent = text;return el;};
  // Failures and rooms to choose from keep the usual LIVE screen.
  const idle = () => viewerDesktop.matches && state.filter === 'live' && state.live.centerMode === 'live' && !state.live.config?.isStreaming
    && !state.live.entrances.length && !state.live.discoveryError && state.live.status !== 'error' && !window.FrommLivePip?.keepsStage();
  const unloaded = () => state.live.channels.filter(channel => !replayPagingFor(channel.id).loaded);
  let run = 0, loading = false, failed = false, fromLive = false;

  // The first page of each channel, kept where the Replay screen looks for it, so neither asks twice.
  // Anything that leaves this screen drops the replies still on their way.
  async function load() {
    const mine = ++run, base = replayListCurrent(), current = () => mine === run && !!view() && idle() && base();
    loading = true;failed = false;paint();
    try {
      await ensureReplayChannels(current);
      if (current()) await runReplayBatches(unloaded(), {current});
    } catch {failed = true;}
    if (mine !== run) return;
    loading = false;
    if (!current()) return;
    failed = failed || !state.live.replayPosts.length && unloaded().length > 0;
    paint();
  }
  function open(post) {
    fromLive = true;
    state.live.requestSeq++;state.live.loading = false;
    state.live.replayFilter = post._channelId;state.live.centerMode = 'replay';
    void playReplay(post.id, post._channelId);
    scrollTo({top: 0, behavior: 'instant'});
  }
  function picture(url, className) {
    const box = make('span', className);
    if (url) {const img = new Image();img.alt = '';img.decoding = 'async';img.onerror = () => img.remove();img.src = url;box.append(img);}
    return box;
  }
  function dateOf(post) {
    const n = Number(post.displayStartAt), date = new Date(Number.isFinite(n) && n > 0 ? (n < 1e10 ? n * 1000 : n) : post.displayStartAt);
    return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('sv-SE', {timeZone: 'Asia/Seoul'});
  }
  function card(post) {
    const el = make('button', 'live-empty-card'), title = String(post.title || 'LIVE Replay'), words = make('span', 'live-empty-words');
    el.type = 'button';el.dataset.post = `${post._channelId}:${post.id}`;el.onclick = () => open(post);
    el.addEventListener('pointerenter', () => prefetchReplayPostDetail(post), {once: true, passive: true});
    words.append(make('b', '', title), make('span', '', [post._channelName, dateOf(post)].filter(Boolean).join(' · ')));
    el.append(picture(replayThumb(post), 'live-empty-thumb'), picture(normalizeMediaUrl(post._profileUrl || ''), 'live-empty-face'), words);
    el.title = title;return el;
  }
  // Drawn again only when something on it changed: LIVE looks for broadcasts every 15 seconds.
  function paint() {
    const box = view();if (!box) return;
    const known = state.live.discoveryLoaded, posts = loading || !known ? [] : state.live.replayPosts.slice(0, SHOWN);
    const key = JSON.stringify([known, loading, failed, posts.map(p => [p._channelId, p.id, p.title, replayThumb(p)])]);
    if (box.dataset.shown === key) return;box.dataset.shown = key;
    const keep = document.activeElement?.closest?.('.live-empty-card')?.dataset.post;
    const title = make('h1', '', known ? '지금은 방송이 없어요' : '방송을 확인하고 있어요');title.id = 'liveEmptyTitle';
    const parts = [title, make('p', 'live-empty-lead', known ? '방송이 시작되면 이 화면에 바로 나와요.' : '잠시만 기다려 주세요.')];
    if (known && (loading || posts.length || failed)) {
      const head = make('div', 'live-empty-head');head.append(make('h2', '', '최근 다시보기'));
      if (posts.length) {
        const all = make('button', 'live-empty-all', '전체 보기');all.type = 'button';all.onclick = () => {run++;setLiveCenterMode('replay');};
        all.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="m9 5 7 7-7 7"/></svg>');
        head.append(all);
      }
      parts.push(head);
      if (failed && !posts.length) {
        const note = make('p', 'live-empty-lead', '다시보기를 불러오지 못했어요.'), again = make('button', 'live-empty-all', '다시 시도');
        again.type = 'button';again.onclick = load;note.setAttribute('role', 'status');note.append(' ', again);parts.push(note);
      } else {
        const grid = make('div', 'live-empty-grid');
        if (loading) {grid.setAttribute('aria-busy', 'true');grid.setAttribute('aria-label', '다시보기를 불러오는 중');for (let i = 0; i < SHOWN; i++) grid.append(make('span', 'live-empty-card live-empty-wait'));}
        else grid.append(...posts.map(card));
        parts.push(grid);
      }
    }
    box.replaceChildren(...parts);
    if (keep) [...box.querySelectorAll('.live-empty-card')].find(el => el.dataset.post === keep)?.focus({preventScroll: true});
  }
  // Called by renderLiveView. True when this screen is the one to show.
  function render(target) {
    if (!idle()) return false;
    fromLive = false;
    if (!view()) {
      const box = make('section', 'live-empty');box.setAttribute('aria-labelledby', 'liveEmptyTitle');
      target.replaceChildren(box);run++;loading = false;failed = false;delete box.dataset.started;
      scrollTo({top: 0, behavior: 'instant'});
    }
    const box = view();
    // Once per visit, after it is certain that there is no broadcast.
    if (state.live.discoveryLoaded && !box.dataset.started) {
      box.dataset.started = '1';
      if (!state.live.channelsLoaded || unloaded().length) {void load();return true;}
    }
    paint();return true;
  }
  // The refresh button also looks for new replays.
  function refresh() {
    if (!view() || !idle() || !state.live.discoveryLoaded) return;
    cancelReplayListRequests();state.live.replayPosts = [];state.live.replayPaging.clear();void load();
  }
  // Back from a replay opened here returns here; the player's own list button still shows that artist's list.
  document.addEventListener('click', event => {if (event.target.closest?.('#replayBackToList')) fromLive = false;}, true);
  window.addEventListener('popstate', () => {
    if (!fromLive) return;
    if (state.filter !== 'live' || state.live.centerMode !== 'replay') fromLive = false;
    else if (!state.live.replaySelected) {fromLive = false;void setLiveCenterMode('live');}
  });
  viewerDesktop.addEventListener('change', () => {if (state.filter === 'live' && state.live.centerMode === 'live' && (view() || idle())) renderLiveView();});
  window.FrommLiveEmpty = Object.freeze({render, refresh});
})();
