/* PC enlarged view ("크게 보기", user request 2026-12-09) for chat media. Browses the photos, videos and
 * voices already loaded in the current view (filteredMessages() order) with ‹ › and ←/→, filters kinds,
 * plays voices on a waveform card, saves the current item, zooms photos and jumps to the message.
 * Everything is gated by the PC media query: phones keep the plain lightbox. The only thing stored is the
 * kind toggle per account; voice shapes stay in memory for this page. */
'use strict';
(() => {
 const box=document.getElementById('imageLightbox');
 if(!box)return;
 const pc=matchMedia('(min-width:701px) and (hover:hover) and (pointer:fine)');
 const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
 const KINDS=['image','video','sound'],LABELS={image:'사진',video:'영상',sound:'음성'};
 const BARS=48,ZOOM_STEPS=[1,1.5,2,3,4],ZOOM_MAX=4,SLIDE={duration:380,easing:'cubic-bezier(.22,.75,.2,1)'};
 // Shown while a voice's real shape is unknown: the chat bubble's decorative bars, stretched to 48.
 const DECOR=[5,9,13,7,16,11,6,14,8,17,10,6,13,8,15,5,11,16,7,12,5];
 const DECOR_BARS=Array.from({length:BARS},(_,i)=>Math.round(12+DECOR[i%DECOR.length]/17*60));
 const svg=d=>`<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${d}</svg>`;
 const ICONS={
  prev:svg('<path d="m15 5-7 7 7 7"/>'),next:svg('<path d="m9 5 7 7-7 7"/>'),
  chat:svg('<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>'),
  minus:svg('<path d="M6 12h12"/>'),plus:svg('<path d="M12 6v12M6 12h12"/>'),
  play:svg('<path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="none"/>'),
  pause:svg('<rect x="6.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" stroke="none"/><rect x="13.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" stroke="none"/>'),
  expand:svg('<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>'),
  filter:svg('<path d="M4 6.5h16M7 12h10M10 17.5h4"/>')
 };
 // Glass rims follow the pointer through web-glass-light.js (it lights every .glass-edge-light).
 const RIM='<span class="glass-edge-light" aria-hidden="true"></span>';
 const bars=()=>Array.from({length:BARS},()=>'<i></i>').join('');
 const chrome=document.createElement('div');chrome.className='lbx-chrome';
 // 필터 (user choice 나안, 2026-12-09): one capsule whose text never changes opens the Channel-style glass menu
 // (web-morph-menu.js) with 사진/영상/음성 to tick; a dot shows while some kind is off. 저장 is a round button
 // with the chat ↓ feedback (arrow → ring → ✓), so neither changes width.
 chrome.innerHTML=`<button class="lbx-filter lbx-glass" type="button" data-lbx="filter" aria-haspopup="menu" aria-expanded="false">${RIM}${ICONS.filter}<span>필터</span><span class="lbx-filter-dot" aria-hidden="true"></span></button>`+
  `<div class="lbx-actions"><button class="lbx-button lbx-glass" type="button" data-lbx="goto">${RIM}${ICONS.chat}<span>대화에서 보기</span></button>`+
  `<button class="lbx-round lbx-glass" type="button" data-lbx="save" aria-label="저장" title="저장">${RIM}${downloadFeedbackIcon()}</button></div>`+
  `<button class="lbx-arrow lbx-glass" type="button" data-lbx="prev" aria-label="이전 미디어">${RIM}${ICONS.prev}</button>`+
  `<button class="lbx-arrow lbx-glass" type="button" data-lbx="next" aria-label="다음 미디어">${RIM}${ICONS.next}</button>`+
  `<div class="lbx-zoom lbx-glass" role="group" aria-label="사진 확대">${RIM}<button type="button" data-lbx="zoom-out" aria-label="축소">${ICONS.minus}</button><output>100%</output><button type="button" data-lbx="zoom-in" aria-label="확대">${ICONS.plus}</button></div>`+
  `<div class="lbx-note" role="status" aria-live="polite"></div>`+
  `<div class="lbx-sound" hidden><div class="lbx-sound-name"></div><div class="lbx-sound-when"></div>`+
  `<div class="lbx-wave" role="slider" tabindex="0" aria-label="음성 재생 위치" aria-valuemin="0" aria-valuemax="0" aria-valuenow="0" aria-valuetext="0:00"><div class="lbx-wave-row" aria-hidden="true">${bars()}</div><div class="lbx-wave-row lbx-wave-fill" aria-hidden="true">${bars()}</div></div>`+
  `<div class="lbx-sound-times"><span data-lbx-time="current">0:00</span><span data-lbx-time="total">—:—</span></div>`+
  `<button class="lbx-sound-play" type="button" aria-label="음성 재생">${ICONS.play}</button><p class="lbx-sound-error" role="status" hidden></p><audio preload="none" hidden></audio></div>`;
 box.append(chrome);
 const q=selector=>chrome.querySelector(selector);
 // The saved ✓ draws itself in (pathLength 1 → dash offset 1 to 0).
 q('[data-lbx="save"] .download-feedback-check').setAttribute('pathLength','1');
 const filterButton=q('[data-lbx="filter"]'),prevButton=q('[data-lbx="prev"]'),nextButton=q('[data-lbx="next"]'),saveButton=q('[data-lbx="save"]'),gotoButton=q('[data-lbx="goto"]');
 const zoomGroup=q('.lbx-zoom'),zoomOut=q('[data-lbx="zoom-out"]'),zoomIn=q('[data-lbx="zoom-in"]'),zoomLabel=q('.lbx-zoom output'),note=q('.lbx-note');
 const sound=q('.lbx-sound'),wave=q('.lbx-wave'),audio=q('.lbx-sound audio'),playButton=q('.lbx-sound-play'),soundError=q('.lbx-sound-error');
 const timeCurrent=q('[data-lbx-time="current"]'),timeTotal=q('[data-lbx-time="total"]');
 const image=document.getElementById('lightboxImage'),stage=document.getElementById('lightboxVideoStage'),video=document.getElementById('lightboxVideo');
 const caption=document.getElementById('lightboxCaption'),closeButton=document.getElementById('lightboxClose');

 let session=null,navigating=false,slide=null,noteTimer=0;
 const kindOf=m=>{const type=normType(m?.type);return KINDS.includes(type)&&hasUsableMedia(m)?type:'';};
 const keyOf=m=>messageStableKey(m);
 const idOf=m=>String(m?.messageId??m?.id??'');
 const who=m=>isArtist(m)?(state.room?.host?.nick||'아티스트'):'나';
 const clock=value=>{if(!Number.isFinite(value)||value<0)return '—:—';const s=Math.floor(value),min=Math.floor(s/60);return min>=60?`${Math.floor(min/60)}:${String(min%60).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`:`${min}:${String(s%60).padStart(2,'0')}`;};
 const current=()=>session?.list[session.index]||null;

 // Kind toggles, per account in this browser.
 const kindsKey=()=>'fromm.lightboxKinds.v1:'+currentAccountScope();
 function loadKinds(){
  try{const v=JSON.parse(localStorage.getItem(kindsKey())||'null');if(v&&KINDS.some(k=>v[k]===true))return Object.fromEntries(KINDS.map(k=>[k,v[k]!==false]));}catch{}
  return {image:true,video:true,sound:true};
 }
 function saveKinds(kinds){try{localStorage.setItem(kindsKey(),JSON.stringify(kinds));}catch{}}
 function listFor(s,kinds=s.kinds){const all=filteredMessages().filter(kindOf);return s.chips?all.filter(m=>kinds[kindOf(m)]):all;}
 // Background history may have loaded more messages: re-read the list, keeping the current item.
 function refresh(){
  const m=current(),list=listFor(session),index=list.findIndex(x=>keyOf(x)===keyOf(m));
  if(index>=0){session.list=list;session.index=index;}
 }
 const stale=()=>!session||session.room!==state.room||session.filter!==state.filter;
 const captionFor=m=>`${who(m)} · ${dateKey(m)} ${timeLabel(m)} · ${session.index+1} / ${session.list.length}`;

 function open(m){
  if(!pc.matches||!m)return false;
  const kind=kindOf(m);if(!kind)return false;
  const chips=state.filter==='all'||state.filter==='media',kinds=loadKinds();
  // Opening a kind that was turned off turns it back on.
  if(chips&&!kinds[kind]){kinds[kind]=true;saveKinds(kinds);}
  const s={chips,kinds,room:state.room,filter:state.filter,saved:new Set(),busy:'',list:[],index:0};
  s.list=listFor(s);s.index=s.list.findIndex(x=>keyOf(x)===keyOf(m));
  travel=1;
  if(s.index<0){s.list=[m];s.index=0;}
  session=s;
  if(!closeButton.querySelector('.glass-edge-light'))closeButton.insertAdjacentHTML('afterbegin',RIM);
  show(0);
  return true;
 }
 function show(dir){
  const m=current(),kind=kindOf(m),label=captionFor(m),url=kind==='image'?proxyUrl(m,false):'';
  const ready=!!url&&!!warm.get(url)?.ready;
  // A slide still running ends first, so the leaving copy starts from where the item rests.
  endSlide();
  // The save button belongs to the item in view: a finished ring or ✓ of the previous one goes.
  if(!session.busy)setDownloadButtonFeedback(saveButton);
  saveButton.classList.remove('lbx-save-draw');
  const ghost=dir&&!reduceMotion.matches?makeGhost():null;
  resetZoom();stopSound();
  navigating=true;
  try{
   if(kind==='image')openImageLightbox(url,label,mediaCardForMessage(m)?.querySelector('img')?.currentSrc||previewUrl(m)||'');
   else if(kind==='video')openVideoLightbox(proxyUrl(m,false),label,mediaCardForMessage(m)?.querySelector('video')?.poster||resolvePreviewUrl(m)||'');
   else{closeImageLightbox();openSound(m,label);}
  }finally{navigating=false;}
  // A photo prepared ahead shows within a frame or two: skip the loading text for that moment.
  if(ready&&image.hidden)caption.textContent=label;
  box.classList.add('lightbox-browse');box.classList.toggle('lightbox-sound',kind==='sound');box.dataset.lbxShows=kind;
  sound.hidden=kind!=='sound';
  paint();
  warmAround();
  if(ghost)slideIn(ghost,dir,kind,ready);
 }
 function move(delta,button){
  if(!session)return;
  if(stale()){closeImageLightbox();return;}
  refresh();
  const index=session.index+delta;
  if(index<0||index>=session.list.length)return;
  if(button)press(button);
  travel=delta<0?-1:1;session.index=index;show(delta);
 }
 // Called by closeImageLightbox(); navigation reuses it to reset the previous item.
 function closed(){
  if(navigating||!session)return;
  session=null;endSlide();resetZoom();stopSound();hideNote();warmAround();
  if(filterButton.getAttribute('aria-expanded')==='true')window.FrommMorphMenus?.close(false,true);
  setDownloadButtonFeedback(saveButton);saveButton.classList.remove('lbx-save-draw');
  box.classList.remove('lightbox-browse','lightbox-sound','lbx-zoomed','lbx-dragging');delete box.dataset.lbxShows;
  sound.hidden=true;closeButton.querySelector('.glass-edge-light')?.remove();
 }
 function paint(){
  const m=current();if(!m)return;
  paintFilter();
  prevButton.disabled=session.index<=0;nextButton.disabled=session.index>=session.list.length-1;
  zoomGroup.hidden=kindOf(m)!=='image';
  paintSave();
 }
 function paintCaption(){
  // While a photo's original loads, the lightbox shows its own loading text and sets the caption after.
  if(session&&!(box.dataset.lbxShows==='image'&&image.hidden))caption.textContent=captionFor(current());
 }
 function paintFilter(){
  const on=KINDS.filter(k=>session.kinds[k]),all=on.length===KINDS.length;
  filterButton.hidden=!session.chips;filterButton.classList.toggle('lbx-filtered',!all);
  filterButton.setAttribute('aria-label',all?'필터: 모두 보기':`필터: ${on.map(k=>LABELS[k]).join('·')}만 보기`);
 }
 function paintSave(){
  const m=current();if(!m)return;
  const key=keyOf(m),busy=session.busy===key,saved=session.saved.has(key);
  saveButton.disabled=!!session.busy;saveButton.dataset.lbxState=busy?'busy':saved?'saved':'';
  // While the ring shows, the feedback owns the label and puts the plain one back when it ends.
  if(!saveButton.dataset.downloadPhase){const label=saved?'저장됨':'저장';saveButton.title=label;saveButton.setAttribute('aria-label',label);}
 }
 function press(button){
  if(!button||button.disabled)return;
  button.classList.add('lbx-pressed');setTimeout(()=>button.classList.remove('lbx-pressed'),120);
 }
 function showNote(text){
  clearTimeout(noteTimer);note.textContent=text;note.classList.add('lbx-note-show');
  noteTimer=setTimeout(hideNote,1800);
 }
 function hideNote(){clearTimeout(noteTimer);note.classList.remove('lbx-note-show');}

 // Slide: the previous item leaves as a still copy while the next one comes in (channel album timing).
 function visual(){
  const kind=box.dataset.lbxShows;
  if(kind==='image')return image.hidden||!image.getAttribute('src')?null:image;
  if(kind==='video')return stage;
  return kind==='sound'?sound:null;
 }
 function makeGhost(){
  const el=visual(),r=el?.getBoundingClientRect();
  if(!r?.width||!r.height)return null;
  let ghost;
  if(el===image){ghost=new Image();ghost.decoding='sync';ghost.src=image.currentSrc||image.src;}
  else if(el===stage){
   ghost=document.createElement('canvas');ghost.width=Math.round(r.width);ghost.height=Math.round(r.height);
   try{const c=ghost.getContext('2d');c.fillStyle='#080b10';c.fillRect(0,0,ghost.width,ghost.height);
    if(video.videoWidth){const s=Math.min(r.width/video.videoWidth,r.height/video.videoHeight),w=video.videoWidth*s,h=video.videoHeight*s;c.drawImage(video,(r.width-w)/2,(r.height-h)/2,w,h);}}catch{}
  }else{
   // Copy the card without its <audio>: a cloned src would start loading a URL that is about to be revoked.
   ghost=el.cloneNode(false);for(const child of el.children)if(child!==audio)ghost.append(child.cloneNode(true));ghost.hidden=false;
  }
  ghost.classList.add('lbx-ghost');ghost.setAttribute('aria-hidden','true');ghost.inert=true;
  Object.assign(ghost.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});
  return ghost;
 }
 // Both move together only once the new item can be drawn. A photo still loading used to come in hidden and
 // appear part-way, off center, then glide back (user report 2026-12-09). Now a photo prepared ahead slides in
 // with the old one; one still loading lets the old one leave and fades in, in place, when it is ready.
 function slideIn(ghost,dir,kind,ready){
  const distance=innerWidth+24,s={ghost,anims:[],timer:0,observer:null};
  chrome.before(ghost);slide=s;
  // Ends once every part is done (a photo fading in early never cuts the leaving copy short).
  const finish=anim=>{s.anims.push(anim);Promise.all(s.anims.map(a=>a.finished)).then(()=>{if(slide===s)endSlide();},()=>{});};
  const leave=()=>{
   const anim=ghost.animate([{transform:'none'},{transform:`translateX(${-dir*distance}px)`}],{...SLIDE,fill:'forwards'});
   s.anims.push(anim);anim.finished.then(()=>{if(slide===s)ghost.remove();},()=>{});
  };
  const enter=target=>finish(target.animate([{transform:`translateX(${dir*distance}px)`},{transform:'none'}],SLIDE));
  if(kind!=='image'||!image.hidden){leave();enter(kind==='image'?image:kind==='video'?stage:sound);return;}
  // openImageLightbox() unhides the photo once it is decoded; this runs before that frame is drawn.
  s.observer=new MutationObserver(()=>{
   if(slide!==s||image.hidden)return;
   s.observer.disconnect();clearTimeout(s.timer);
   if(!s.anims.length){leave();enter(image);}
   else finish(image.animate([{opacity:0},{opacity:1}],{duration:180,easing:'ease-out'}));
  });
  s.observer.observe(image,{attributes:true,attributeFilter:['hidden']});
  // The old photo waits briefly only for a photo that is already prepared.
  if(ready)s.timer=setTimeout(()=>{if(slide===s&&!s.anims.length)leave();},300);else leave();
 }
 function endSlide(){
  if(!slide)return;const s=slide;slide=null;
  clearTimeout(s.timer);s.observer?.disconnect();
  for(const anim of s.anims)anim.cancel();s.ghost.remove();
 }

 // Faster moves (user requests 2026-12-09, 2026-12-10): the originals of the photos around the one in view are
 // fetched and decoded ahead, so moving to one shows it at once. Photos only, none ahead on data saver.
 // Order matters more than count: a request's priority is fixed when it starts and every download in
 // flight shares the connection. So the photo in view loads at high priority with only the next one beside
 // it; once it is there, the rest follow two at a time, nearest first in the direction of travel (3 ahead,
 // 3 behind). Measured (synthetic): with a slow server every move showed at once; on a 4 MB/s link with
 // 3 MB photos opening took 1.9 s instead of 2.7 s. Leaving the range lets them go (photos prepared by
 // hovering, below, are kept).
 const warm=new Map(),hovered=[],WARM_STEPS=[1,-1,2,3,-2,-3],WARM_PARALLEL=2;
 let travel=1;
 function warmUrl(url,priority){
  if(warm.has(url))return;
  const img=new Image(),entry={img,ready:false,done:false};
  img.decoding='async';img.fetchPriority=priority;
  const finish=()=>{entry.done=true;if(session)warmAround();};
  img.onload=async()=>{try{await img.decode();}catch{}entry.ready=img.naturalWidth>0;if(warm.get(url)===entry)finish();};
  img.onerror=()=>{if(warm.get(url)===entry)finish();};
  img.src=url;warm.set(url,entry);
 }
 function warmAround(){
  const keep=new Set(hovered),ahead=[];let inView='';
  if(session){
   const {list,index}=session,urlOf=m=>kindOf(m)==='image'&&proxyUrl(m,false)||'';
   inView=urlOf(list[index]);
   if(!constrainedMediaConnection())for(const step of WARM_STEPS){const url=urlOf(list[index+step*travel]);if(url)ahead.push(url);}
   for(const url of [inView,...ahead])if(url)keep.add(url);
  }
  for(const [url,entry] of warm)if(!keep.has(url)){entry.img.onload=entry.img.onerror=null;entry.img.removeAttribute('src');warm.delete(url);}
  if(!session)return;
  // The photo in view is already loading in the lightbox: this shares that request and keeps it for going back.
  if(inView)warmUrl(inView,'high');
  let busy=[...warm.entries()].filter(([url,entry])=>url!==inView&&!entry.done).length;
  const limit=inView&&!warm.get(inView).done?1:WARM_PARALLEL;
  for(const url of ahead){if(busy>=limit)break;if(!warm.has(url)){warmUrl(url,'low');busy++;}}
 }
 // PC: a mouse resting on a photo for a moment starts its original, so a double-click shows it sooner. The
 // lightbox shares the request through the same map; the display itself is unchanged. The last few photos
 // only, never on data saver, and a pointer that moves on first starts nothing.
 const HOVER_PHOTOS='.media-card .thumb img,#timeline .media-wrap img',HOVER_DELAY=150,HOVER_KEEP=3;
 let hoverTarget=null,hoverTimer=0;
 function hoverWarm(el){
  if(!el.isConnected||box.classList.contains('open'))return;
  const m=entryMessage(el);if(kindOf(m)!=='image'||constrainedMediaConnection())return;
  const url=proxyUrl(m,false);if(!url)return;
  const seen=hovered.indexOf(url);if(seen>=0)hovered.splice(seen,1);
  hovered.push(url);if(hovered.length>HOVER_KEEP)hovered.shift();
  warmUrl(url,'high');warmAround();
 }
 function hoverMoved(el){
  if(el===hoverTarget)return;
  clearTimeout(hoverTimer);hoverTarget=el;
  if(el)hoverTimer=setTimeout(()=>{if(hoverTarget===el)hoverWarm(el);},HOVER_DELAY);
 }
 document.addEventListener('pointerover',event=>{
  hoverMoved(event.pointerType==='mouse'&&pc.matches?event.target.closest?.(HOVER_PHOTOS)||null:null);
 },{passive:true});
 document.addEventListener('pointerout',event=>{if(!event.relatedTarget)hoverMoved(null);},{passive:true});

 // Kind filter (전체 대화 and 미디어 only): one kind stays on; turning off the one in view moves on.
 function toggleKind(kind){
  if(!session?.chips||stale())return false;
  const s=session,on=KINDS.filter(k=>s.kinds[k]);
  if(s.kinds[kind]&&on.length===1){showNote('하나는 켜 두어야 해요');return false;}
  refresh();
  const m=current(),kinds={...s.kinds,[kind]:!s.kinds[kind]},list=listFor(s,kinds),index=list.findIndex(x=>keyOf(x)===keyOf(m));
  if(index>=0){s.kinds=kinds;saveKinds(kinds);s.list=list;s.index=index;paint();paintCaption();return {...kinds};}
  const keys=new Set(list.map(keyOf));
  const after=s.list.slice(s.index+1).find(x=>keys.has(keyOf(x))),target=after||s.list.slice(0,s.index).reverse().find(x=>keys.has(keyOf(x)));
  if(!target){showNote('남은 종류는 불러온 항목이 없어요');return false;}
  s.kinds=kinds;saveKinds(kinds);s.list=list;s.index=list.findIndex(x=>keyOf(x)===keyOf(target));
  show(after?1:-1);
  return {...kinds};
 }
 // The menu stays open while ticking; a click outside only folds it (it does not also close the view).
 function openFilter(){
  if(!session?.chips||stale())return;
  window.FrommMorphMenus?.press(filterButton,()=>({label:'볼 종류',multi:true,skinClass:'morph-menu-lbx',
   items:KINDS.map(k=>({value:k,label:LABELS[k],selected:!!session.kinds[k]})),onToggle:toggleKind}));
 }
 let foldClick=false;
 window.addEventListener('pointerdown',event=>{
  foldClick=filterButton.getAttribute('aria-expanded')==='true'&&!filterButton.contains(event.target)&&!event.target.closest?.('.morph-menu-content');
 },true);
 window.addEventListener('click',event=>{if(foldClick&&box.contains(event.target)){event.stopPropagation();event.preventDefault();}foldClick=false;},true);

 // Save only the item in view, as the chat ↓ does (saveSingleMedia): the artist's media follows the folder save.
 async function saveCurrent(){
  const s=session,m=current();
  if(!s||!m||s.busy)return;
  const key=keyOf(m);s.busy=key;paintSave();
  let saved=false;
  try{
   const result=await saveSingleMedia(m,saveButton,{keepSelection:true});
   saved=!!result&&!result.failures.length&&result.ok+result.skipped>0;
  }finally{
   if(s.busy===key)s.busy='';
   if(saved)s.saved.add(key);
   // Saved: the ring gives way to a ✓ that draws itself in and stays for this item.
   if(saved&&session===s&&keyOf(current())===key){setDownloadButtonFeedback(saveButton);saveButton.classList.add('lbx-save-draw');}
   if(session===s)paintSave();
  }
 }

 // Photo zoom: wheel 100–400% around the pointer, drag to pan, − % + buttons; reset on every move.
 let zoom={z:1,x:0,y:0},drag=null;
 function applyZoom(){
  image.style.transform=zoom.z>1?`translate(${zoom.x}px,${zoom.y}px) scale(${zoom.z})`:'';
  box.classList.toggle('lbx-zoomed',zoom.z>1);
  zoomLabel.textContent=Math.round(zoom.z*100)+'%';zoomOut.disabled=zoom.z<=1;zoomIn.disabled=zoom.z>=ZOOM_MAX;
 }
 function resetZoom(){zoom={z:1,x:0,y:0};drag=null;box.classList.remove('lbx-dragging');applyZoom();}
 function clampPan(){
  const mx=image.offsetWidth*(zoom.z-1)/2,my=image.offsetHeight*(zoom.z-1)/2;
  zoom.x=Math.max(-mx,Math.min(mx,zoom.x));zoom.y=Math.max(-my,Math.min(my,zoom.y));
 }
 function zoomTo(z,px,py){
  if(!session||box.dataset.lbxShows!=='image'||image.hidden)return;
  endSlide();
  z=Math.max(1,Math.min(ZOOM_MAX,z));if(z<1.02)z=1;
  const r=image.getBoundingClientRect(),cx=r.left+r.width/2-zoom.x,cy=r.top+r.height/2-zoom.y;
  // Keep the point under the pointer (or the center) where it is.
  const dx=(px??cx+zoom.x)-cx,dy=(py??cy+zoom.y)-cy,k=z/zoom.z;
  zoom={z,x:z>1?dx-k*(dx-zoom.x):0,y:z>1?dy-k*(dy-zoom.y):0};
  clampPan();applyZoom();
 }
 box.addEventListener('wheel',event=>{
  if(!session||box.dataset.lbxShows!=='image'||image.hidden)return;
  event.preventDefault();
  const delta=Math.max(-120,Math.min(120,event.deltaMode===1?event.deltaY*33:event.deltaY));
  zoomTo(zoom.z*Math.exp(-delta*.0025),event.clientX,event.clientY);
 },{passive:false});
 zoomIn.addEventListener('click',()=>zoomTo(ZOOM_STEPS.find(step=>step>zoom.z+.01)??ZOOM_MAX));
 zoomOut.addEventListener('click',()=>zoomTo([...ZOOM_STEPS].reverse().find(step=>step<zoom.z-.01)??1));
 image.addEventListener('dragstart',event=>{if(session)event.preventDefault();});
 image.addEventListener('pointerdown',event=>{
  if(!session||zoom.z<=1||event.button!==0)return;
  event.preventDefault();endSlide();
  drag={id:event.pointerId,x:event.clientX,y:event.clientY,ox:zoom.x,oy:zoom.y};
  image.setPointerCapture?.(event.pointerId);box.classList.add('lbx-dragging');
 });
 image.addEventListener('pointermove',event=>{
  if(!drag||event.pointerId!==drag.id)return;
  zoom.x=drag.ox+event.clientX-drag.x;zoom.y=drag.oy+event.clientY-drag.y;clampPan();applyZoom();
 });
 const endDrag=event=>{
  if(!drag||event.pointerId!==drag.id)return;
  drag=null;box.classList.remove('lbx-dragging');
 };
 image.addEventListener('pointerup',endDrag);image.addEventListener('pointercancel',endDrag);
 // A zoomed photo is for looking around: clicking it, or ending a drag on it, does not close the view.
 box.addEventListener('click',event=>{if(session&&event.target===image&&zoom.z>1){event.stopPropagation();event.preventDefault();}},true);

 // Voice card: one fetch gives both the playback file and the waveform's real shape.
 const peaksCache=new Map();
 let voice=null,voiceToken=0,tickFrame=0;
 function openSound(m,label){
  box.classList.add('open');box.setAttribute('aria-hidden','false');
  document.documentElement.classList.add('image-lightbox-open');
  caption.textContent=label;
  q('.lbx-sound-name').textContent=who(m);q('.lbx-sound-when').textContent=`${dateKey(m)} ${timeLabel(m)}`;
  const key=keyOf(m),token=++voiceToken;
  voice={m,key,token,blobUrl:'',direct:false,wantPlay:false,pendingSeek:null};
  audio.preload='none';soundError.hidden=true;soundError.textContent='';
  paintBars(peaksCache.get(key)||null,false);paintSound();
  fetchMediaBlob(m).then(async({blob})=>{
   if(voice?.token!==token)return;
   const url=URL.createObjectURL(blob);voice.blobUrl=url;
   if(!audio.getAttribute('src')){audio.src=url;audio.preload='auto';}
   if(!peaksCache.has(key)){
    const peaks=await decodePeaks(blob);
    if(peaks){peaksCache.set(key,peaks);if(peaksCache.size>200)peaksCache.delete(peaksCache.keys().next().value);}
    if(voice?.token===token)paintBars(peaks,true);
   }
  }).catch(()=>{
   if(voice?.token!==token)return;
   if(!audio.getAttribute('src')){audio.src=proxyUrl(m,false);audio.preload='metadata';voice.direct=true;}
   if(!peaksCache.has(key))paintBars(null,true);
  });
 }
 async function decodePeaks(blob){
  const Context=window.OfflineAudioContext||window.webkitOfflineAudioContext;
  if(!Context||!blob?.size||blob.size>40*1024*1024)return null;
  try{
   const buffer=await new Context(1,1,44100).decodeAudioData(await blob.arrayBuffer());
   const channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i)),length=buffer.length,step=Math.max(1,Math.floor(length/BARS)),out=[];
   for(let bar=0;bar<BARS;bar++){
    const start=bar*step,end=bar===BARS-1?length:Math.min(length,start+step);let sum=0,count=0;
    for(const data of channels)for(let i=start;i<end;i+=4){sum+=data[i]*data[i];count++;}
    out.push(Math.sqrt(sum/(count||1)));
   }
   const max=Math.max(...out);
   return max>0?out.map(v=>Math.max(6,Math.round(Math.pow(v/max,.8)*100))):null;
  }catch{return null;}
 }
 // Until the shape is known the bars lie flat; then they grow into the real shape (or the decorative one).
 function paintBars(peaks,settled){
  const heights=peaks||(settled?DECOR_BARS:null);
  wave.dataset.shape=peaks?'real':settled?'decorative':'loading';
  for(const row of wave.querySelectorAll('.lbx-wave-row'))row.querySelectorAll('i').forEach((bar,i)=>bar.style.setProperty('--h',(heights?heights[i]:8)+'%'));
 }
 function paintSound(){
  const d=Number.isFinite(audio.duration)&&audio.duration>0?audio.duration:0,t=d?Math.min(audio.currentTime,d):0;
  wave.style.setProperty('--p',(d?t/d*100:0).toFixed(2)+'%');
  timeCurrent.textContent=clock(t);timeTotal.textContent=d?clock(d):'—:—';
  wave.setAttribute('aria-valuemax',String(Math.round(d)));wave.setAttribute('aria-valuenow',String(Math.round(t)));
  wave.setAttribute('aria-valuetext',`${clock(t)} / ${d?clock(d):'—:—'}`);
  const playing=!audio.paused&&!audio.ended;
  if(playButton.dataset.playing!==String(playing)){
   playButton.dataset.playing=String(playing);playButton.innerHTML=playing?ICONS.pause:ICONS.play;
   playButton.setAttribute('aria-label',playing?'음성 일시정지':'음성 재생');
  }
 }
 // timeupdate fires only a few times a second: while playing, follow every frame so the fill moves smoothly.
 function tick(){
  if(tickFrame)return;
  const step=()=>{tickFrame=0;if(voice&&!audio.paused&&!audio.ended){paintSound();tickFrame=requestAnimationFrame(step);}};
  tickFrame=requestAnimationFrame(step);
 }
 function stopSound(){
  voiceToken++;cancelAnimationFrame(tickFrame);tickFrame=0;
  const urls=[voice?.blobUrl,audio.dataset.blobUrl].filter(Boolean);
  voice=null;audio.pause();
  if(audio.getAttribute('src')){audio.removeAttribute('src');audio.load();}
  delete audio.dataset.blobUrl;delete audio.dataset.mimeRepairTried;
  for(const url of urls)URL.revokeObjectURL(url);
 }
 function soundFailed(text){soundError.textContent=text;soundError.hidden=false;}
 function ensureSource(){
  if(!audio.getAttribute('src')){audio.src=proxyUrl(voice.m,false);voice.direct=true;}
  audio.preload='auto';
 }
 async function togglePlay(){
  if(!voice)return;
  if(!audio.paused&&!audio.ended){audio.pause();return;}
  ensureSource();soundError.hidden=true;voice.wantPlay=true;
  try{await audio.play();}catch(error){if(error?.name!=='AbortError'&&voice)soundFailed('음성을 재생하지 못했습니다. 다시 눌러 주세요.');}
 }
 function seekTo(fraction){
  if(!voice)return;
  fraction=Math.max(0,Math.min(1,fraction));
  const d=audio.duration;
  if(Number.isFinite(d)&&d>0){audio.currentTime=fraction*d;paintSound();}
  else{voice.pendingSeek=fraction;ensureSource();}
 }
 const seekBy=seconds=>{
  const media=box.dataset.lbxShows==='video'?video:box.dataset.lbxShows==='sound'?audio:null;
  if(!media||!Number.isFinite(media.duration)||!(media.duration>0))return;
  media.currentTime=Math.max(0,Math.min(media.duration,media.currentTime+seconds));
  if(media===audio)paintSound();
 };
 playButton.addEventListener('click',togglePlay);
 for(const name of ['play','pause','ended','timeupdate','durationchange','seeked','emptied'])audio.addEventListener(name,()=>{paintSound();if(name==='play')tick();});
 audio.addEventListener('loadedmetadata',()=>{if(voice&&voice.pendingSeek!==null){const f=voice.pendingSeek;voice.pendingSeek=null;seekTo(f);}paintSound();});
 audio.addEventListener('play',()=>{for(const media of document.querySelectorAll('#timeline audio,#timeline video'))if(!media.paused)media.pause();});
 audio.addEventListener('error',async()=>{
  if(!voice||!audio.getAttribute('src'))return;
  const token=voice.token;
  if(voice.direct&&await repairAudioElement(audio,voice.m)){if(voice?.token===token&&voice.wantPlay)audio.play().catch(()=>{});return;}
  if(voice?.token===token)soundFailed('음성을 불러오지 못했습니다.');
 });
 wave.addEventListener('pointerdown',event=>{
  if(event.button!==0||!voice)return;
  event.preventDefault();wave.focus({preventScroll:true});
  const at=e=>{const r=wave.getBoundingClientRect();seekTo((e.clientX-r.left)/r.width);};
  at(event);wave.setPointerCapture?.(event.pointerId);
  const follow=e=>{if(e.buttons&1)at(e);},done=()=>{wave.removeEventListener('pointermove',follow);wave.removeEventListener('pointerup',done);wave.removeEventListener('pointercancel',done);};
  wave.addEventListener('pointermove',follow);wave.addEventListener('pointerup',done);wave.addEventListener('pointercancel',done);
 });
 wave.addEventListener('keydown',event=>{
  const d=audio.duration;if(!voice)return;
  const step={ArrowLeft:-5,ArrowDown:-5,ArrowRight:5,ArrowUp:5,PageDown:-10,PageUp:10}[event.key];
  if(step!==undefined){event.preventDefault();seekBy(step);}
  else if(event.key==='Home'||event.key==='End'){event.preventDefault();if(d>0){audio.currentTime=event.key==='Home'?0:d;paintSound();}}
 });

 // Controls.
 prevButton.addEventListener('click',()=>move(-1));
 nextButton.addEventListener('click',()=>move(1));
 filterButton.addEventListener('click',openFilter);
 saveButton.addEventListener('click',()=>{void saveCurrent();});
 gotoButton.addEventListener('click',()=>{
  const id=idOf(current());
  closeImageLightbox();
  if(id)void scrollToOriginalMessage(id,'',{keepSearch:true});
 });
 // ←/→ browse, Shift+←/→ seek 5 s. Range inputs and the waveform keep their own arrow keys.
 document.addEventListener('keydown',event=>{
  if(!session||!box.classList.contains('open')||event.altKey||event.ctrlKey||event.metaKey)return;
  if(event.key!=='ArrowLeft'&&event.key!=='ArrowRight')return;
  const target=event.target;
  // The view covers the page, so keys from what opened it (a double-clicked gallery card keeps focus) browse
  // too; another dialog or notice on top keeps its own keys.
  if(!box.contains(target)&&target.closest?.('dialog,[popover]'))return;
  if(target.closest?.('input,select,textarea,[contenteditable="true"],[role="slider"],.morph-menu-content'))return;
  event.preventDefault();event.stopPropagation();
  const dir=event.key==='ArrowLeft'?-1:1;
  if(event.shiftKey){seekBy(dir*5);return;}
  move(dir,event.repeat?null:dir<0?prevButton:nextButton);
 },true);

 // Voice entries (가안, 2026-12-09): on PC the small waveform of a voice bubble, and the waveform icon of a
 // voice card, open the voice in this view. Phones keep them decorative.
 const ENTRIES='.chat-sound-bubble .chat-audio-waveform,.media-card .audio-thumb .audio-icon';
 function decorate(el){
  const on=pc.matches&&(!el.matches('.audio-icon')||!!el.closest('.audio-thumb')?.querySelector('audio'));
  if(on===(el.dataset.lightboxEntry==='on'))return;
  if(on){
   el.dataset.lightboxEntry='on';el.classList.add('lightbox-entry');el.setAttribute('role','button');el.tabIndex=0;
   el.setAttribute('aria-label','음성 크게 보기');el.dataset.tip='크게 보기';el.removeAttribute('aria-hidden');
   if(!el.querySelector(':scope>.lightbox-entry-icon'))el.insertAdjacentHTML('beforeend',`<span class="lightbox-entry-icon" aria-hidden="true">${ICONS.expand}</span>`);
  }else{
   delete el.dataset.lightboxEntry;el.classList.remove('lightbox-entry');
   for(const name of ['role','tabindex','aria-label','data-tip'])el.removeAttribute(name);
   el.querySelector(':scope>.lightbox-entry-icon')?.remove();
   if(el.matches('.chat-audio-waveform'))el.setAttribute('aria-hidden','true');
  }
 }
 function decorateWithin(node){
  const host=node?.closest?.('.chat-sound-bubble,.media-card')||node||document;
  for(const el of host.querySelectorAll(ENTRIES))decorate(el);
 }
 function entryMessage(el){
  const id=el.closest('[data-message-id]')?.dataset.messageId;if(!id)return null;
  const same=m=>idOf(m)===id;
  return state.chatMessages?.find(same)||state.messages.find(same)||null;
 }
 function activate(event){
  const el=event.target.closest?.('.lightbox-entry');
  if(!el||!pc.matches)return;
  const m=entryMessage(el);if(!m)return;
  event.preventDefault();event.stopPropagation();
  open(m);
 }
 document.addEventListener('click',activate,true);
 document.addEventListener('keydown',event=>{if((event.key==='Enter'||event.key===' ')&&event.target.matches?.('.lightbox-entry'))activate(event);},true);
 pc.addEventListener('change',()=>{decorateWithin(document);if(!pc.matches&&session)closeImageLightbox();});
 decorateWithin(document);

 window.FrommLightboxBrowse=Object.freeze({open,closed,decorate:decorateWithin,move,
  // Tests only: synthetic state introspection.
  debug:()=>session?{index:session.index,total:session.list.length,kind:box.dataset.lbxShows,chips:session.chips,kinds:{...session.kinds},zoom:zoom.z,shape:wave.dataset.shape||'',prepared:[...warm.values()].filter(entry=>entry.ready).length}:null});
})();
