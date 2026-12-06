// PC Channel/Replay video cards: resting the pointer on a card for 0.4s plays the video
// muted, at its lowest quality, inside the card, so a person can check it is the right
// video before opening it. Leaving the card stops it and shows the thumbnail again.
// One card plays at a time; a quick pass over a card requests nothing.
(()=>{
  'use strict';
  const pc=matchMedia('(min-width:701px) and (hover:hover) and (pointer:fine)');
  const DWELL=400;
  const CARDS='[data-replay-post],[data-channel-video-card]:not(.channel-photo-card)';
  // Lengths seen in a preview, so the card shows them afterwards (memory only).
  const lengths=new Map();
  let active=null;

  const keyOf=card=>card.dataset.replayPost!=null?`replay:${card.dataset.replayChannel}:${card.dataset.replayPost}`:`channel:${card.dataset.channelVideoCard}`;
  const format=value=>{
    const s=Math.max(0,Math.floor(value)),h=Math.floor(s/3600),m=Math.floor(s/60)%60,x=String(s%60).padStart(2,'0');
    return h?`${h}:${String(m).padStart(2,'0')}:${x}`:`${m}:${x}`;
  };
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
  function stop(){
    const a=active;if(!a)return;
    active=null;clearTimeout(a.timer);a.abort.abort();
    try{a.hls?.destroy();}catch{}
    if(a.video){a.video.pause();a.video.removeAttribute('src');try{a.video.load();}catch{}a.video.remove();}
    for(const url of a.urls)try{URL.revokeObjectURL(url);}catch{}
    a.bar?.remove();
    a.card.classList.remove('card-previewing');
    rest(a.card);
  }
  function update(a){
    const v=a.video;if(active!==a||!v)return;
    if(!a.card.isConnected){stop();return;}
    const duration=Number.isFinite(v.duration)&&v.duration>0?v.duration:0;
    if(duration)lengths.set(a.key,duration);
    const el=badge(a.card,true);if(!el)return;
    el.hidden=false;el.textContent=duration?`${format(v.currentTime)} / ${format(duration)}`:format(v.currentTime);
    a.bar.firstChild.style.transform=`scaleX(${duration?Math.min(1,v.currentTime/duration):0})`;
  }
  async function begin(a){
    let source;
    try{source=await window.cardPreviewSource(a.card,a.abort.signal);}catch{if(active===a)stop();return;}
    if(active!==a){for(const url of source.urls)try{URL.revokeObjectURL(url);}catch{}return;}
    a.urls=source.urls;
    const thumb=a.card.querySelector('.replay-thumb');if(!thumb){stop();return;}
    const v=document.createElement('video');
    v.className='card-preview-video';v.muted=true;v.defaultMuted=true;v.playsInline=true;v.loop=true;v.preload='auto';
    v.disablePictureInPicture=true;v.tabIndex=-1;v.setAttribute('aria-hidden','true');
    const bar=document.createElement('span');bar.className='card-preview-bar';bar.setAttribute('aria-hidden','true');bar.append(document.createElement('i'));
    a.video=v;a.bar=bar;
    // Above the thumbnail, below the play/download buttons.
    const image=thumb.querySelector(':scope>img,:scope>.replay-thumb-empty');
    thumb.insertBefore(v,image?image.nextSibling:thumb.firstChild);
    thumb.append(bar);
    for(const type of ['timeupdate','durationchange','loadedmetadata'])v.addEventListener(type,()=>update(a));
    v.addEventListener('playing',()=>{if(active===a){a.card.classList.add('card-previewing');update(a);}});
    v.addEventListener('error',()=>{if(active===a)stop();});
    const Hls=source.Hls;
    if(source.hls&&Hls?.isSupported?.()){
      const hls=new Hls({maxBufferLength:10,maxMaxBufferLength:15,backBufferLength:0,startLevel:0,capLevelToPlayerSize:true,enableWorker:true});
      a.hls=hls;
      hls.on(Hls.Events.ERROR,(_event,data)=>{if(data?.fatal&&active===a)stop();});
      hls.loadSource(source.src);hls.attachMedia(v);
    }else if(source.hls&&!v.canPlayType('application/vnd.apple.mpegurl')){stop();return;}
    else v.src=source.src;
    v.play().catch(()=>{});
  }
  function enter(card){
    if(active?.card===card)return;
    stop();
    const a={card,key:keyOf(card),abort:new AbortController(),urls:[],video:null,hls:null,bar:null,timer:0};
    active=a;
    a.timer=setTimeout(()=>{if(active===a&&card.isConnected&&card.matches(':hover'))begin(a);else if(active===a)stop();},DWELL);
  }
  // Only real pointer movement arms a preview. A card that slides under a still pointer
  // (scrolling, coming back from the player, a re-render) does not start one, so scrolling
  // through the list loads nothing.
  let lastX=NaN,lastY=NaN;
  document.addEventListener('pointermove',event=>{
    if(event.pointerType!=='mouse')return;
    const moved=event.clientX!==lastX||event.clientY!==lastY;
    lastX=event.clientX;lastY=event.clientY;
    if(!moved||!pc.matches)return;
    if(active&&!active.card.isConnected)stop();
    const card=event.target.closest?.(CARDS);
    if(card&&card.querySelector('.replay-thumb'))enter(card);
    else if(active)stop();
  },{passive:true});
  document.addEventListener('pointerout',event=>{
    if(active&&active.card.contains(event.target)&&!active.card.contains(event.relatedTarget))stop();
  },{passive:true});
  // Pressing a button on the card (play, download, select) or double clicking it ends the
  // preview; a single click on the card itself only selects it for saving and keeps it.
  document.addEventListener('pointerdown',event=>{if(active&&active.card.contains(event.target)&&event.target.closest('button'))stop();},{capture:true,passive:true});
  document.addEventListener('dblclick',event=>{if(active&&active.card.contains(event.target))stop();},{capture:true,passive:true});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
  pc.addEventListener?.('change',()=>{if(!pc.matches)stop();});
  window.FrommCardPreview={stop,get active(){return active?{key:active.key,playing:active.card.classList.contains('card-previewing')}:null;},length:key=>lengths.get(key)};
})();
