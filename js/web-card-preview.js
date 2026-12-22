// PC Channel/Replay video cards: resting the pointer on a card for 0.4s plays the video
// inside the card (720p where offered), so a person can check it is the right video before
// opening it. Below the download button a sound button turns sound on (remembered for the
// next cards); the bottom line seeks by click or drag and shows the time under the pointer;
// the badge shows the time left. Cards that stay in view show their length before any
// preview (two read at a time, kept between visits). Leaving the card stops it, keeps the
// length on the card and remembers the position, so coming back continues from there. One card plays at a time; a
// quick pass over a card, or a pointer resting on the card's buttons, requests nothing.
(()=>{
  'use strict';
  const pc=matchMedia('(min-width:701px) and (hover:hover) and (pointer:fine)');
  const DWELL=400;
  const CARDS='[data-replay-post],[data-channel-video-card]:not(.channel-photo-card):not(.channel-text-card)';
  const OWN='.card-preview-sound,.card-preview-bar';
  // Memory only: lengths and positions seen in previews, and the sound choice.
  const lengths=new Map(),positions=new Map();
  let soundOn=false,active=null;
  // Lengths are also kept between visits (a video's length never changes), so a card shown
  // again needs no request.
  const STORE='fromm.cardLengths.v1',STORE_MAX=3000;
  try{for(const [k,v] of JSON.parse(localStorage.getItem(STORE)||'[]'))if(typeof k==='string'&&Number(v)>0)lengths.set(k,Number(v));}catch{}
  let saveTimer=0;
  function remember(key,seconds){
    if(!(seconds>0)||lengths.get(key)===seconds)return;
    lengths.delete(key);lengths.set(key,seconds);
    while(lengths.size>STORE_MAX)lengths.delete(lengths.keys().next().value);
    clearTimeout(saveTimer);
    saveTimer=setTimeout(()=>{try{localStorage.setItem(STORE,JSON.stringify([...lengths].map(([k,v])=>[k,Math.round(v*100)/100])));}catch{}},500);
  }

  const keyOf=card=>card.dataset.replayPost!=null?`replay:${card.dataset.replayChannel}:${card.dataset.replayPost}`:`channel:${card.dataset.channelVideoCard}`;
  const format=value=>{
    const s=Math.max(0,Math.floor(value)),h=Math.floor(s/3600),m=Math.floor(s/60)%60,x=String(s%60).padStart(2,'0');
    return h?`${h}:${String(m).padStart(2,'0')}:${x}`:`${m}:${x}`;
  };
  const icon=muted=>`<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M11 5 6.5 9H3v6h3.5l4.5 4z" fill="currentColor"/>${muted?'<path d="M15.5 9.5a3.5 3.5 0 0 1 .8 4.3M18.4 6.6a7.5 7.5 0 0 1 1.3 9.6"/><path d="M3.5 3.5l17 17" stroke-width="2.4"/>':'<path d="M15.5 9.5a3.5 3.5 0 0 1 0 5M18.4 6.6a7.5 7.5 0 0 1 0 10.8"/>'}</svg>`;
  function badge(card,create){
    let el=card.querySelector('.card-preview-time');
    if(!el&&create){
      const thumb=card.querySelector('.replay-thumb');if(!thumb)return null;
      el=document.createElement('span');el.className='card-preview-time';el.setAttribute('aria-hidden','true');thumb.append(el);
    }
    return el;
  }
  // At rest: the remembered length, or nothing (never a placeholder).
  function rest(card){
    const seconds=lengths.get(keyOf(card)),el=badge(card,!!seconds);
    if(!el)return;
    el.hidden=!seconds;if(seconds)el.textContent=format(seconds);
  }
  const durationOf=v=>Number.isFinite(v?.duration)&&v.duration>0?v.duration:0;
  function stop(){
    const a=active;if(!a)return;
    active=null;clearTimeout(a.timer);a.abort.abort();
    const v=a.video,duration=durationOf(v);
    if(v&&duration&&v.currentTime>.5&&v.currentTime<duration-.5)positions.set(a.key,v.currentTime);
    try{a.hls?.destroy();}catch{}
    if(v){v.pause();v.removeAttribute('src');try{v.load();}catch{}v.remove();}
    for(const url of a.urls)try{URL.revokeObjectURL(url);}catch{}
    a.bar?.remove();a.sound?.remove();
    a.card.classList.remove('card-previewing');
    rest(a.card);
  }
  function update(a){
    const v=a.video;if(active!==a||!v)return;
    if(!a.card.isConnected){stop();return;}
    const duration=durationOf(v);
    if(duration)remember(a.key,duration);
    const el=badge(a.card,true);if(!el)return;
    el.hidden=false;el.textContent=duration?`-${format(Math.max(0,Math.ceil(duration-v.currentTime-.05)))}`:format(v.currentTime);
    a.bar.style.setProperty('--card-preview-progress',String(duration?Math.min(1,v.currentTime/duration):0));
  }
  function paintSound(a){
    const muted=a.video.muted;
    a.sound.innerHTML=icon(muted);
    a.sound.setAttribute('aria-pressed',String(!muted));
    a.sound.setAttribute('aria-label',muted?'미리보기 소리 켜기':'미리보기 소리 끄기');
    a.sound.title=muted?'소리 켜기':'소리 끄기';
  }
  function play(a){
    const v=a.video;
    // A browser may refuse sound before the page was clicked; then it plays muted.
    v.play().catch(()=>{if(active!==a||v.muted)return;v.muted=true;paintSound(a);v.play().catch(()=>{});});
  }
  function bindBar(a){
    const bar=a.bar,tip=bar.querySelector('em');
    const ratio=event=>{const r=bar.getBoundingClientRect();return Math.min(1,Math.max(0,(event.clientX-r.left)/r.width));};
    const show=event=>{
      const duration=durationOf(a.video);if(!duration){tip.hidden=true;return;}
      const at=ratio(event);tip.hidden=false;tip.textContent=format(at*duration);bar.style.setProperty('--card-preview-hover',String(at));
    };
    const seek=event=>{
      const duration=durationOf(a.video);if(!duration)return;
      a.video.currentTime=Math.min(duration-.05,ratio(event)*duration);update(a);
    };
    const release=()=>{a.dragging=false;bar.classList.remove('dragging');};
    bar.addEventListener('pointerdown',event=>{
      if(event.button!==0)return;
      event.preventDefault();event.stopPropagation();
      try{bar.setPointerCapture(event.pointerId);}catch{}
      a.dragging=true;bar.classList.add('dragging');seek(event);show(event);
    });
    bar.addEventListener('pointermove',event=>{show(event);if(a.dragging)seek(event);});
    bar.addEventListener('pointerup',release);
    bar.addEventListener('lostpointercapture',release);
    bar.addEventListener('pointerleave',()=>{if(!a.dragging)tip.hidden=true;});
    // Seeking never selects the card or opens the player.
    for(const type of ['click','dblclick'])bar.addEventListener(type,event=>{event.preventDefault();event.stopPropagation();});
  }
  async function begin(a){
    let source;
    try{source=await window.cardPreviewSource(a.card,a.abort.signal);}catch{if(active===a)stop();return;}
    if(active!==a){for(const url of source.urls)try{URL.revokeObjectURL(url);}catch{}return;}
    a.urls=source.urls;
    const thumb=a.card.querySelector('.replay-thumb');if(!thumb){stop();return;}
    const v=document.createElement('video');
    v.className='card-preview-video';v.muted=!soundOn;v.defaultMuted=!soundOn;v.playsInline=true;v.loop=true;v.preload='auto';
    v.disablePictureInPicture=true;v.tabIndex=-1;v.setAttribute('aria-hidden','true');
    const bar=document.createElement('span');bar.className='card-preview-bar';bar.setAttribute('aria-hidden','true');
    bar.innerHTML='<i></i><b></b><em hidden></em>';
    // The download button's look (and theme), one step below it.
    const sound=document.createElement('button');sound.type='button';sound.className='replay-download card-preview-sound';sound.tabIndex=-1;
    a.video=v;a.bar=bar;a.sound=sound;
    // Above the thumbnail, below the play/download buttons.
    const image=thumb.querySelector(':scope>img,:scope>.replay-thumb-empty');
    thumb.insertBefore(v,image?image.nextSibling:thumb.firstChild);
    thumb.append(bar,sound);
    paintSound(a);bindBar(a);
    sound.addEventListener('pointerdown',event=>event.stopPropagation());
    sound.addEventListener('dblclick',event=>{event.preventDefault();event.stopPropagation();});
    sound.addEventListener('click',event=>{
      event.preventDefault();event.stopPropagation();
      if(active!==a)return;
      v.muted=!v.muted;soundOn=!v.muted;paintSound(a);if(v.paused)play(a);
    });
    for(const type of ['timeupdate','durationchange','loadedmetadata','seeked'])v.addEventListener(type,()=>update(a));
    v.addEventListener('playing',()=>{if(active===a){a.card.classList.add('card-previewing');update(a);}});
    v.addEventListener('error',()=>{if(active===a)stop();});
    const resume=positions.get(a.key)||0;
    const Hls=source.Hls;
    if(source.hls&&Hls?.isSupported?.()){
      const hls=new Hls({maxBufferLength:10,maxMaxBufferLength:15,backBufferLength:10,startLevel:0,enableWorker:true,startPosition:resume>0?resume:-1});
      a.hls=hls;
      hls.on(Hls.Events.ERROR,(_event,data)=>{if(data?.fatal&&active===a)stop();});
      hls.loadSource(source.src);hls.attachMedia(v);
    }else if(source.hls&&!v.canPlayType('application/vnd.apple.mpegurl')){stop();return;}
    else{
      if(resume>0)v.addEventListener('loadedmetadata',()=>{if(active===a&&resume<durationOf(v)-.5)v.currentTime=resume;},{once:true});
      // With CORS as the page's other videos (index.html frommMediaCors): the list's canvas can show it.
      if(window.frommMediaCors?.()){v.crossOrigin='anonymous';v.dataset.mediaCors='';}
      v.src=source.src;
    }
    play(a);
  }
  const onCardButton=card=>!!card.querySelector(`button:hover:not(${OWN})`);
  function enter(card){
    if(active?.card===card)return;
    stop();
    const a={card,key:keyOf(card),abort:new AbortController(),urls:[],video:null,hls:null,bar:null,sound:null,timer:0,dragging:false};
    active=a;
    a.timer=setTimeout(()=>{if(active===a&&card.isConnected&&card.matches(':hover')&&!onCardButton(card))begin(a);else if(active===a)stop();},DWELL);
  }
  // Only real pointer movement arms a preview. A card that slides under a still pointer
  // (scrolling, coming back from the player, a re-render) does not start one, so scrolling
  // through the list loads nothing.
  let lastX=NaN,lastY=NaN;
  document.addEventListener('pointermove',event=>{
    if(event.pointerType!=='mouse')return;
    const moved=event.clientX!==lastX||event.clientY!==lastY;
    lastX=event.clientX;lastY=event.clientY;
    if(!moved||!pc.matches||active?.dragging)return;
    if(active&&!active.card.isConnected)stop();
    const card=event.target.closest?.(CARDS);
    if(!card||!card.querySelector('.replay-thumb')){if(active)stop();return;}
    // A pointer on the card's own buttons (download, play, select) is about to press one:
    // it does not start a preview, so the buttons stay where they are.
    if(event.target.closest('button')&&!event.target.closest(OWN)&&!(active?.card===card&&active.video)){stop();return;}
    enter(card);
  },{passive:true});
  document.addEventListener('pointerout',event=>{
    if(active&&!active.dragging&&active.card.contains(event.target)&&!active.card.contains(event.relatedTarget))stop();
  },{passive:true});
  // Pressing one of the card's buttons (play, download, select) or double clicking the card
  // ends the preview; a single click on the card itself only selects it for saving.
  const own=event=>!!event.target.closest?.(OWN);
  document.addEventListener('pointerdown',event=>{if(active&&active.card.contains(event.target)&&event.target.closest('button')&&!own(event))stop();},{capture:true,passive:true});
  document.addEventListener('dblclick',event=>{if(active&&active.card.contains(event.target)&&!own(event))stop();},{capture:true,passive:true});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
  pc.addEventListener?.('change',()=>{if(!pc.matches)stop();});
  // Lengths before any preview: cards in view (and the next row below) ask for their
  // length once scrolling pauses, four at a time from the top left, and a card whose length
  // could not be read is not asked again. Opening a video cancels the reads in progress and
  // none start while a player is open, so they never compete with playback.
  const SETTLE=150,PARALLEL=4,AHEAD='0px 0px 320px 0px';
  const visible=new Set(),busy=new Set(),failed=new Set(),observed=new Set(),reads=new Set();
  let running=0,settleTimer=0,scanTimer=0,held=false,heldTimer=0;
  const paint=card=>{if(active?.card!==card)rest(card);};
  function pump(){
    if(held||!pc.matches||document.hidden||typeof window.cardPreviewLength!=='function'||window.cardPreviewPlayerOpen?.())return;
    // Reading order: top to bottom, left to right.
    const order=[...visible].filter(card=>card.isConnected).map(card=>[card,card.getBoundingClientRect()]).sort((a,b)=>a[1].top-b[1].top||a[1].left-b[1].left).map(([card])=>card);
    for(const card of order){
      if(running>=PARALLEL)return;
      if(!card.isConnected){visible.delete(card);continue;}
      const key=keyOf(card);
      if(lengths.has(key)){paint(card);continue;}
      if(busy.has(key)||failed.has(key))continue;
      busy.add(key);running++;
      const abort=new AbortController();let late=false;
      const timer=setTimeout(()=>{late=true;abort.abort();},20000);
      reads.add(abort);
      Promise.resolve().then(()=>window.cardPreviewLength(card,abort.signal)).then(seconds=>{
        remember(key,seconds);
        for(const other of document.querySelectorAll(CARDS))if(keyOf(other)===key)paint(other);
      },()=>{if(late||!abort.signal.aborted)failed.add(key);}).finally(()=>{clearTimeout(timer);reads.delete(abort);busy.delete(key);running--;pump();});
    }
  }
  // Without IntersectionObserver, lengths appear after a preview as before.
  const io=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
    for(const entry of entries){
      // A card coming into view with no player open (the list is back) ends a hold.
      if(entry.isIntersecting&&held&&!window.cardPreviewPlayerOpen?.())release();
      if(entry.isIntersecting){visible.add(entry.target);if(pc.matches&&lengths.has(keyOf(entry.target)))paint(entry.target);}
      else visible.delete(entry.target);
    }
    clearTimeout(settleTimer);settleTimer=setTimeout(pump,SETTLE);
  },{rootMargin:AHEAD}):null;
  // Opening a video holds the reads from the press until the list is back: the player may
  // first fetch its details before it counts as open.
  function release(){held=false;clearTimeout(heldTimer);}
  function holdLengths(){
    held=true;clearTimeout(settleTimer);for(const abort of reads)abort.abort();
    clearTimeout(heldTimer);heldTimer=setTimeout(function check(){if(window.cardPreviewPlayerOpen?.())heldTimer=setTimeout(check,15000);else{release();pump();}},15000);
  }
  function scan(){
    scanTimer=0;
    for(const card of observed)if(!card.isConnected){io.unobserve(card);observed.delete(card);visible.delete(card);}
    for(const card of document.querySelectorAll(CARDS))if(!observed.has(card)&&card.querySelector('.replay-thumb')){observed.add(card);io.observe(card);}
  }
  if(io){
    new MutationObserver(()=>{if(!scanTimer)scanTimer=setTimeout(scan,150);}).observe(document.documentElement,{childList:true,subtree:true});
    scan();
  }
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)pump();});
  document.addEventListener('click',event=>{if(event.target.closest?.('.replay-play,[data-channel-video-play]'))holdLengths();},{capture:true,passive:true});
  document.addEventListener('dblclick',event=>{if(event.target.closest?.(CARDS))holdLengths();},{capture:true,passive:true});
  pc.addEventListener?.('change',()=>{if(pc.matches)pump();});
  window.FrommCardPreview={stop,get active(){return active?{key:active.key,playing:active.card.classList.contains('card-previewing')}:null;},length:key=>lengths.get(key),position:key=>positions.get(key),get sound(){return soundOn;},get reading(){return reads.size;}};
})();
