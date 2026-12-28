/* PC login screen: says whether the browser extension that reaches Fromm is there.
   Presentation only: the account check, sign-in and stored login stay in index.html. */
(() => {
  'use strict';
  const gate = document.querySelector('#loginGate'), panel = gate?.querySelector('.login-panel');
  const box = document.querySelector('#loginExtensionBox'), note = document.querySelector('#loginExtensionState');
  if (!panel || !box || !note) return;
  // The local copy talks to Fromm through its own server and needs no extension.
  const needed = () => viewerDesktop.matches && !isLocalViewer();
  const open = () => !gate.classList.contains('hidden') && !document.documentElement.classList.contains('auth-pending');
  let state = '', checkedAt = 0, checking = null, sequence = 0;

  // The extension's page script answers at once (1.1.0 and later).
  function ask() {
    return new Promise(resolve => {
      const id = 9e6 + ++sequence;
      const done = value => {clearTimeout(timer);window.removeEventListener('message', heard);resolve(value);};
      const heard = event => {
        const m = event.data;
        if (event.source === window && event.origin === location.origin && m?.protocol === 'fromm-folder-v1' && m.direction === 'extension' && m.value?.id === id) done(m.value.ok === true);
      };
      const timer = setTimeout(done, 1200, false);
      window.addEventListener('message', heard);
      window.postMessage({protocol: 'fromm-folder-v1', direction: 'page', value: {id, method: 'extension'}}, location.origin);
    });
  }
  // Older ones, and one installed while this page was open, do not answer, but they do let Fromm's
  // replies through; without the extension the browser refuses every reply. No account data is sent.
  async function reaches() {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 6000);
    try {
      await fetch(buildTrustedApiUrl(FROMM_COMPAT.endpoints.emailExists, FROMM_ACCOUNT_API_BASE).toString(), {cache: 'no-store', credentials: 'omit', signal: stop.signal});
      return 'ready';
    } catch {
      // Offline or no reply in time says nothing about the extension.
      return navigator.onLine === false || stop.signal.aborted ? 'unknown' : 'missing';
    } finally {clearTimeout(timer);}
  }
  function paint() {
    const missing = needed() && state === 'missing';
    box.hidden = !missing;
    panel.classList.toggle('needs-extension', missing);
    note.textContent = needed() && state === 'ready' ? '확장프로그램 연결됨' : '';
    const inside = document.activeElement;
    for (const input of panel.querySelectorAll('#loginEmail,#loginPassword')) input.disabled = missing;
    if (missing && (inside?.id === 'loginEmail' || inside?.id === 'loginPassword')) box.querySelector('a').focus({preventScroll: true});
  }
  function check() {
    if (!needed() || !open()) return paint();
    if (checking || state === 'ready' || Date.now() - checkedAt < 3000) return;
    checking = (async () => {
      state = await ask() ? 'ready' : await reaches();
      checkedAt = Date.now();checking = null;paint();
    })();
  }
  new MutationObserver(check).observe(gate, {attributes: true, attributeFilter: ['class', 'aria-hidden', 'aria-busy']});
  viewerDesktop.addEventListener('change', () => {paint();check();});
  // Coming back from installing it: no reload is needed for logging in.
  window.addEventListener('focus', check);
  document.addEventListener('visibilitychange', () => {if (!document.hidden) check();});
  window.FrommLoginHelp = Object.freeze({check, get state() {return state;}});
  check();
})();
