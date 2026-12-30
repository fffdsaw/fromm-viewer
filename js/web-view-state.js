/* Ephemeral view positions only: no messages, credentials or account data persisted. */
(() => {
 'use strict';
 const positions=new Map();let pending=null,frame=0,restoring=false,serial=0,active='',anchorCleanup=null,motionCleanup=null,latestCleanup=null,latestFollowing=false,mediaAnchor=null,mediaAligning=false;
 // Our message anchors own reload/navigation restoration, never raw browser Y.
 if('scrollRestoration' in history)history.scrollRestoration='manual';
 const key=(filter=state.filter)=>[state.room?.hostChatRoomId||state.room?.id||'',filter].join(':');
 const chatWaiting=()=>state.filter==='all'&&(((state.chatHistoryLoading||!state.chatHistoryComplete)&&!state.chatMessages.length&&!window.FrommConversation?.canShowCached())||state.chatAutoTopPending);
 // The conversation's rows lie one under another: halved until found. It is asked for at every step of a scroll, and reading the
 // box of each row above (and the header's style with it) took longer the further down one read (user report 2026-12-26).
 const row=()=>{
  if(state.filter!=='all')return [...document.querySelectorAll('#timeline [data-message-id],#timeline [data-vote-id]')].find(el=>el.getBoundingClientRect().bottom>8);
  const rows=document.querySelectorAll('#timeline>[data-message-id]:not(.arriving)'),from=chatHeaderInset()+8;
  let low=0,high=rows.length;while(low<high){const middle=low+high>>1;if(rows[middle].getBoundingClientRect().bottom>from)high=middle;else low=middle+1;}
  return rows[low];
 };
 function capture(){
  if(state.filter==='live'||pending||restoring||chatWaiting())return false;
  const el=row();
  // A loading/empty notice is not a message the reader chose to keep.
  if(state.filter==='all'&&!el)return false;
  const dockHeight=state.filter==='all'?(document.querySelector('#conversationDock')?.offsetHeight||0):0;
  const latest=state.filter==='all'&&state.infiniteRendered>=state.infiniteList.length&&(latestFollowing||document.documentElement.scrollHeight-(window.scrollY+window.innerHeight)<=Math.max(80,dockHeight+16));
  positions.set(key(),{y:scrollY,id:el?.dataset.messageId||'',vote:el?.dataset.voteId||'',offset:el?.getBoundingClientRect().top||0,...tall(el),latest});
  // Navigation history is bounded; only scalar positions/IDs are retained.
  if(positions.size>120)positions.delete(positions.keys().next().value);
  return true;
 }
 function enter(filter=state.filter,options={}){
  cancel();active=key(filter);
  const saved=positions.get(active);
  latestFollowing=filter==='all'&&!!saved?.latest;
  // New conversation entry is handled by the latest-message virtual window,
  // not by an automatic restore to scrollY 0. Keep gallery's default top.
  pending=options.autoTop===false?null:saved?{key:active,position:saved,serial}:filter==='all'?null:{key:active,position:{y:0},serial};
  return !!saved&&options.autoTop!==false;
 }
 function navigate(filter,options){capture();return enter(filter,options);}
 function beforeRender(){
  mediaAnchor=null;
  if(motionCleanup || latestCleanup || anchorCleanup || chatWaiting())return;
  if(active===key()&&!pending&&capture()){pending={key:active,position:positions.get(active)||{y:scrollY},serial:++serial};}
 }
 function cancel({keepMedia=false}={}){if(!keepMedia)mediaAnchor=null;anchorCleanup?.();anchorCleanup=null;motionCleanup?.();motionCleanup=null;latestCleanup?.();latestCleanup=null;latestFollowing=false;pending=null;opening=null;serial++;}
 async function restore(){
  if(restoring||!pending||pending.key!==key()||state.filter==='live')return;
  if(state.filter==='all'&&(state.chatHistoryLoading||!state.chatHistoryComplete)&&!state.chatMessages.length&&!window.FrommConversation?.canShowCached())return;
  const job=pending,pos=job.position;restoring=true;
  try{
   let el=pos.id?document.querySelector(`#timeline [data-message-id="${CSS.escape(pos.id)}"]`):pos.vote?document.querySelector(`#timeline [data-vote-id="${CSS.escape(pos.vote)}"]`):null;
   if(!el&&pos.id&&!pos.latest){
    const index=state.infiniteList.findIndex(m=>String(m.messageId)===pos.id);
    if(index>=0){if(state.filter==='all'){renderChatWindow(state.infiniteList,index);}
     else await appendInfiniteBatch(Math.max(1,Math.ceil((index+1-state.infiniteRendered)/state.chunkSize)),state.infiniteVersion);
     el=document.querySelector(`#timeline [data-message-id="${CSS.escape(pos.id)}"]`);
    }
   }
   // A resumed gallery may initially contain just one batch. Restore only
   // after the saved offset is reachable; never clamp it to that short batch.
   if(!['all','vote','live'].includes(state.filter)){
    while(pending===job&&job.key===key()&&document.documentElement.scrollHeight-innerHeight<pos.y&&state.infiniteRendered<state.infiniteList.length){
     const before=state.infiniteRendered;await appendInfiniteBatch(1,state.infiniteVersion);
     if(state.infiniteRendered===before)break;
    }
   }
   if(pending!==job||job.serial!==serial||job.key!==key())return;
   if(pos.latest&&state.filter==='all'){
    pending=null;settleLatest(()=>job.key===key()&&state.filter==='all');
   }else if(el){
    keepHeight(el,pos);
    scrollBy({top:el.getBoundingClientRect().top-pos.offset,behavior:'instant'});
    pending=null;
    const anchor=mediaPoint(el);
    settleRestoredMessage(anchor,anchor===el?pos.offset:anchor.getBoundingClientRect().top,()=>job.key===key()&&state.filter==='all');
   }else{
    scrollTo({top:pos.y,behavior:'instant'});
    pending=null;
   }
  }finally{restoring=false;}
 }
 // The row being read can be a photo or a video cut by the upper edge. Until its picture is there again it is only a few
 // lines high: all of it lay above the window then, the next row was taken for the one being read, and the page was
 // 250-480px off as the picture came (2026-12-24). It keeps the height it had until then.
 const PICTURES='.media-wrap img,.media-wrap video,.emoticon-img';
 function tall(row){const media=row?.classList.contains('chat-rich-message')&&row.querySelector(PICTURES);return media?{height:row.getBoundingClientRect().height,media:media.localName}:{};}
 function keepHeight(el,{height,media:kind}){
  const media=viewerDesktop.matches&&height>0&&el.querySelector(PICTURES);
  if(!media||media.localName!==kind||el.getBoundingClientRect().height>height-1||typeof ResizeObserver!=='function')return;
  const before=media.getBoundingClientRect().height,done=()=>{watch.disconnect();clearTimeout(timer);media.removeEventListener('error',done);away?.disconnect();el.style.removeProperty('min-height');};
  const watch=new ResizeObserver(()=>{if(Math.abs(media.getBoundingClientRect().height-before)>1)done();}),timer=setTimeout(done,10000);
  // Only while it is the one being read. (As it is drawn: rows above load, and a scroll event sees it 2500px away for a moment.)
  const away=typeof IntersectionObserver==='function'?new IntersectionObserver(seen=>{if(!seen.at(-1).isIntersecting)done();}):null;
  el.style.minHeight=height+'px';watch.observe(media);away?.observe(el);media.addEventListener('error',done);
 }
 // After rebuilding a virtual message window, media can gain height later.
 // Keep the same message at its prior viewport offset for a bounded period.
 function settleRestoredMessage(el,offset,valid){
  anchorCleanup?.();const ticket=serial,tl=document.querySelector('#timeline');
  let closed=false,queued=0,observer=null,timer=0,frames=0;
  const cleanup=()=>{
   if(closed)return;closed=true;cancelAnimationFrame(queued);
   observer?.disconnect();clearTimeout(timer);tl?.removeEventListener('load',schedule,true);
   document.fonts?.removeEventListener('loadingdone',schedule);
   document.fonts?.removeEventListener('loadingerror',schedule);
   if(anchorCleanup===cleanup)anchorCleanup=null;
  };
  const align=()=>{
   queued=0;
   if(closed||ticket!==serial||!el.isConnected||!valid()||document.hidden){cleanup();return;}
   const delta=el.getBoundingClientRect().top-offset;
   if(Math.abs(delta)>0.5)scrollBy({top:delta,behavior:'instant'});
   if(++frames<15)schedule();
  };
  function schedule(){if(!closed&&!queued)queued=requestAnimationFrame(align);}
  anchorCleanup=cleanup;
  if(typeof ResizeObserver==='function'&&tl){
   observer=new ResizeObserver(()=>{
    // The bookmark owns this interval. Correct PC media reflow before paint
    // rather than letting the continuous tracker wait on a deferred frame.
    if(viewerDesktop.matches&&tl.querySelector(':scope > .chat-rich-message')){cancelAnimationFrame(queued);align();}
    else schedule();
   });observer.observe(tl);
  }
  tl?.addEventListener('load',schedule,true);
  document.fonts?.addEventListener('loadingdone',schedule);
  document.fonts?.addEventListener('loadingerror',schedule);
  timer=setTimeout(()=>{align();cleanup();},4000);
  align();
 }
 function beforePrepend(start=0,end=0){
  if(!viewerDesktop.matches||state.filter!=='all'||motionCleanup||latestCleanup||pending||restoring)return null;
  const incoming=(state.infiniteList||[]).slice(start,end).some(message=>['image','video','sound'].includes(normType(message.type))||resolveEmoticonUrl(message));
  if(!incoming&&!document.querySelector('#timeline .chat-rich-message'))return null;
  const element=row();if(!element)return null;
  const offset=element.getBoundingClientRect().top,view=key(),version=state.infiniteVersion;
  return{element,settle(){
   if(element.isConnected&&view===key()&&version===state.infiniteVersion){const delta=element.getBoundingClientRect().top-offset;if(Math.abs(delta)>.5)scrollBy({top:delta,behavior:'instant'});}
   rebaseMediaAnchor();
  }};
 }
 function settleAnchor(el,inset,valid=()=>true,watchMs=0,atOnce=false){
  cancel();watchMs=Math.max(0,Math.min(2000,Number(watchMs)||0));const ticket=serial;let count=0,queued=false,closed=false,observer=null,timer=0;
  const timeline=document.querySelector('#timeline'),header=document.querySelector('.viewer-header');
  const cleanup=()=>{closed=true;observer?.disconnect();clearTimeout(timer);timeline?.removeEventListener('load',schedule,true);document.fonts?.removeEventListener('loadingdone',schedule);document.fonts?.removeEventListener('loadingerror',schedule);document.removeEventListener('keydown',cleanup,true);document.removeEventListener('visibilitychange',visibility);if(anchorCleanup===cleanup)anchorCleanup=null;};
  const visibility=()=>{if(document.hidden)cleanup();};
  const align=()=>{queued=false;if(closed)return;
   if(ticket!==serial||!el?.isConnected||!valid()){cleanup();return;}
   const delta=el.getBoundingClientRect().top-inset()-12;
   if(Math.abs(delta)>.5)scrollBy({top:delta,behavior:'instant'});
   if(++count<12)schedule();else if(!watchMs)cleanup();
  };
  function schedule(){if(!closed&&!queued){queued=true;requestAnimationFrame(align);}}
  anchorCleanup=cleanup;
  // Replies can move again when nearby media/fonts finish after the first frames.
  // Observe only a few containers for a bounded period; user input cancels it.
  if(watchMs>0){
   if(typeof ResizeObserver==='function'){observer=new ResizeObserver(atOnce?()=>{align();}:schedule);for(const node of [el,timeline,header])if(node)observer.observe(node);}
   timeline?.addEventListener('load',schedule,true);document.addEventListener('keydown',cleanup,true);document.addEventListener('visibilitychange',visibility);
   document.fonts?.addEventListener('loadingdone',schedule);document.fonts?.addEventListener('loadingerror',schedule);timer=setTimeout(()=>{align();cleanup();},watchMs);
  }
  schedule();
 }
 function travel(latest=false,valid=()=>true){
  // On the way to the newest message the reader already belongs there: the message box growing by a line of status, or a
  // message coming in, does not stop the trip halfway.
  cancel();search.away(false);state.chatAutoTopPending=false;latestFollowing=latest;
  const view=key(),chat=state.filter==='all',list=chat&&(latest||state.chatHistoryComplete)?filteredMessages():null;
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){
   if(list?.length)renderChatWindow(list,latest?list.length-1:0);
   if(latest)settleLatest(valid);else{positions.set(view,{y:0});scrollTo({top:0,behavior:'instant'});}return;
  }
  const ticket=serial,tl=document.querySelector('#timeline'),button=document.querySelector(latest?'#conversationNew':'#scrollTopBtn'),motionClass=latest?'is-returning-latest':'is-returning',pcLatest=latest&&viewerDesktop.matches;
  let animation=0,finished=false,version=null,prefix=[];
  const cleanup=()=>{
   cancelAnimationFrame(animation);button?.classList.remove(motionClass);button?.style.removeProperty('--top-return-duration');
   // During the trip only two destination chunks are added, never the entire
   // history. Reconcile the virtual window on arrival OR manual interruption.
   if(prefix.some(el=>el.parentNode===tl)&&view===key()&&version===state.infiniteVersion){
    const anchor=finished?null:row(),offset=anchor?.getBoundingClientRect().top,current=filteredMessages();
    const index=finished?(latest?current.length-1:0):current.findIndex(message=>String(message.messageId)===anchor?.dataset.messageId);
    if(current.length)renderChatWindow(current,Math.max(0,index));
    if(finished)scrollTo({top:latest?document.documentElement.scrollHeight:0,behavior:'instant'});
    else if(anchor&&index>=0){const next=tl.querySelector(`[data-message-id="${CSS.escape(anchor.dataset.messageId)}"]`);if(next)scrollBy({top:next.getBoundingClientRect().top-offset,behavior:'instant'});}
   }
   if(motionCleanup===cleanup)motionCleanup=null;
  };
  motionCleanup=cleanup;
  if(list?.length&&(latest?state.infiniteRendered<list.length:state.chatWindowStart>0)){
   // Keep the exact current message in place while adding the destination
   // alongside it. Rebuilding first would clamp scrollY and flash another message.
   const anchor=row(),offset=anchor?.getBoundingClientRect().top;
   const start=latest?Math.max(state.infiniteRendered,list.length-state.chunkSize*2):0,end=latest?list.length:Math.min(state.chatWindowStart,state.chunkSize*2);
   disconnectInfiniteObserver();version=state.infiniteVersion;
   const fragment=buildChatRangeFragment(start,end,true);prefix=[...fragment.childNodes];if(latest)tl.append(fragment);else tl.prepend(fragment);
   if(anchor)scrollBy({top:anchor.getBoundingClientRect().top-offset,behavior:'instant'});
  }
  const origin=scrollY,started=performance.now(),distance=latest?Math.max(0,document.documentElement.scrollHeight-innerHeight-origin):origin,duration=Math.min(650,Math.max(260,distance/12));
  button?.style.setProperty('--top-return-duration',`${duration}ms`);button?.classList.add(motionClass);
  const animate=now=>{
   if(!valid()||ticket!==serial||view!==key()||document.hidden||version!==null&&version!==state.infiniteVersion){cleanup();return;}
   // A frame timestamp can precede setup, and settled content can bring the
   // destination closer. Neither should reverse a PC trip toward latest.
   const progress=(now-started)/duration,t=Math.min(1,pcLatest?Math.max(0,progress):progress),ease=1-Math.pow(1-t,3),target=latest?Math.max(origin,document.documentElement.scrollHeight-innerHeight):0;
   const position=origin+(target-origin)*ease;scrollTo({top:pcLatest?Math.max(scrollY,position):position,behavior:'instant'});
   if(t<1)animation=requestAnimationFrame(animate);
   else{finished=true;cleanup();if(latest)settleLatest(valid);else{positions.set(view,{y:0});scrollTo({top:0,behavior:'instant'});}}
  };
  animation=requestAnimationFrame(animate);
 }
 function toStart(){return travel();}
 function toLatest(valid=()=>true){return travel(true,valid);}
 // Only a first chat entry follows late image/font sizing. User input cancels it.
 // soft: a message has just come in (arrive below); a picture of it that comes even later moves the page gently too.
 function settleLatest(valid=()=>true,soft=false){
  cancel();latestFollowing=true;const ticket=serial,tl=document.querySelector('#timeline');
  let closed=false,queued=0,observer=null,timer=0;
  const cleanup=()=>{
   if(closed)return;closed=true;cancelAnimationFrame(queued);observer?.disconnect();clearTimeout(timer);
   document.fonts?.removeEventListener('loadingdone',schedule);
   document.fonts?.removeEventListener('loadingerror',schedule);
   window.removeEventListener('scroll',late);
   if(latestCleanup===cleanup)latestCleanup=null;
  };
  const align=()=>{
   queued=0;
   if(closed||ticket!==serial||!valid()||document.hidden){cleanup();return;}
   const left=document.documentElement.scrollHeight-innerHeight-scrollY;if(soft&&left>8&&!far(left)){glide(valid);return;}
   scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'});
   capture();
  };
  function schedule(){if(!closed&&!queued)queued=requestAnimationFrame(align);}
  // A wheel turned down on the short way (below) is carried out by the browser a moment later, from where the page was
  // then: it stopped 8-20px before the end.
  const begun=performance.now(),late=()=>{if(performance.now()-begun>1000)window.removeEventListener('scroll',late);else if(document.documentElement.scrollHeight-innerHeight-scrollY>1)schedule();};
  if(soft&&wheeled)window.addEventListener('scroll',late,{passive:true});
  latestCleanup=cleanup;
  if(typeof ResizeObserver==='function'&&tl){observer=new ResizeObserver(soft?()=>{if(!closed)align();}:schedule);for(const node of [tl,document.querySelector('.main'),document.querySelector('#conversationDock')])if(node)observer.observe(node);}
  document.fonts?.addEventListener('loadingdone',schedule);
  document.fonts?.addEventListener('loadingerror',schedule);
  timer=setTimeout(()=>{align();cleanup();},4000);
  align();
 }
 // PC, a new message while the newest one is in view (mockup A, chosen by the user 2026-12-24): the page rolls up to it
 // and the message comes in from below. It used to be there from one frame to the next, a photo even in two steps: first a
 // small empty row, then its whole height. Now its picture is waited for, out of sight, and everything moves once.
 const GLIDE=350,WAIT=1500;
 let coming=[],gliding=false,wheeled=false,ended=0;
 const calm=()=>document.hidden||matchMedia('(prefers-reduced-motion: reduce)').matches;
 // Further than this the page goes at once. glide and settleLatest ask the same question: when only glide did, each called the
 // other without end once many messages came together (coming back to a room), the page stayed above them, and the error
 // passed for a lost connection, "연결 재시도 중…" (user report 2026-12-24).
 const far=distance=>distance>innerHeight*1.5;
 // line: the one above the first new message, on coming to a room (js/web-conversation.js). The page goes no further than to it.
 const LINE='unread-line',lineInset=()=>chatHeaderInset()+72;
 let opening=null;
 // The message box changed its height while the page goes to the line (that reckons with it), or has just come there.
 function reopen(){if(opening&&!motionCleanup)openAt(opening.line,opening.valid);}
 // placed: messages of the user's own that take the place of the bubble shown while they were sent. They are there already.
 function arrive(rows,valid=()=>true,line=null,placed=new Set()){
  if(line&&rows.length>8){glide(valid,line);return;}
  // Many at once, or only older ones in between: nothing rolls in and no picture is waited for, the newest is there at once.
  // (Counted, not measured: measuring here gives the new row its height too early, and the page went 17px back.)
  if(!rows.length||rows.length>8){settleLatest(valid);return;}
  for(const row of rows){
   const entry={row,valid,line,still:placed.has(row),ready:false},left=new Set(row.querySelectorAll(PICTURES));coming.push(entry);
   const there=media=>{left.delete(media);if(!left.size&&!entry.ready){entry.ready=true;clearTimeout(entry.timer);show();}};
   for(const media of [...left]){
    if(media.localName==='img'){if(media.complete&&media.naturalWidth){left.delete(media);continue;}media.loading='eager';for(const type of ['load','error'])media.addEventListener(type,()=>there(media),{once:true});}
    else if(media.poster){const poster=new Image();poster.onload=poster.onerror=()=>there(media);poster.src=media.poster;}
    else if(media.readyState||media.error)left.delete(media);
    else for(const type of ['loadedmetadata','error'])media.addEventListener(type,()=>there(media),{once:true});
   }
   if(!left.size)entry.ready=true;
   // In its place among the messages, but taking no room and not seen: css/conversation.css .msg.arriving.
   else{row.classList.add('arriving');if(row.previousElementSibling?.classList.contains(LINE))row.previousElementSibling.classList.add('arriving');entry.timer=setTimeout(()=>{left.clear();there();},WAIT);}
  }
  if(!show(true)&&!line)glide(valid);
 }
 // The messages come in the order they were written: a text waits for the photo before it.
 function show(now=false){
  let ready=0;while(ready<coming.length&&(coming[ready].ready||!coming[ready].row.isConnected))ready++;
  if(!ready)return false;
  const list=coming.splice(0,ready),{valid}=list.at(-1),line=list.find(entry=>entry.line)?.line;
  // A reader who has gone up meanwhile stays there.
  const follow=now||gliding||document.documentElement.scrollHeight-innerHeight-scrollY<100;
  for(const {row,timer,still} of list){
   clearTimeout(timer);row.classList.remove('arriving');if(row.previousElementSibling?.classList.contains(LINE))row.previousElementSibling.classList.remove('arriving');
   if(!row.isConnected||!valid()||!follow||calm())continue;
   // Its own height from the first frame, not the 80px of a row the browser has not looked at yet (index.html .msg).
   row.style.contentVisibility='visible';
   // From the bubble's own corner: from the row's, a sent bubble came 3px from the side.
   const own=row.classList.contains('me')?'right':'left',box=row.getBoundingClientRect(),bubble=(row.querySelector('.bubble')||row).getBoundingClientRect();
   row.style.transformOrigin=bubble[own]-box.left+'px 100%';
   const motion=row.animate(still?[{opacity:1},{opacity:1}]:[{opacity:0,transform:'translateY(10px) scale(.97)'},{opacity:1,transform:'none'}],{duration:300,delay:40,easing:'ease-out',fill:'backwards'});
   motion.onfinish=motion.oncancel=()=>{row.style.removeProperty('content-visibility');row.style.removeProperty('transform-origin');};
  }
  if(follow&&valid())glide(valid,line);
  return true;
 }
 function glide(valid,line){
  cancel();latestFollowing=!line;
  const last=()=>Math.max(0,document.documentElement.scrollHeight-innerHeight),end=()=>line?.isConnected?Math.max(0,Math.min(last(),scrollY+line.getBoundingClientRect().top-lineInset()-12)):last();
  if(line&&(calm()||far(Math.abs(end()-scrollY))||end()-scrollY<1)){openAt(line,valid);return;}
  if(calm()||far(end()-scrollY)||end()-scrollY<1){settleLatest(valid,!calm());return;}
  const ticket=serial;let frame=0,from=scrollY,goal=end(),started=performance.now();
  const cleanup=()=>{cancelAnimationFrame(frame);gliding=false;ended=performance.now();if(motionCleanup===cleanup)motionCleanup=null;};
  motionCleanup=cleanup;gliding=true;wheeled=false;if(line)opening={line,valid};
  const step=now=>{
   if(ticket!==serial||!valid()||document.hidden){cleanup();return;}
   if(end()>goal+.5){from=scrollY;started=now;}
   goal=end();
   const t=Math.min(1,Math.max(0,(now-started)/GLIDE));
   scrollTo({top:from+(goal-from)*(1-Math.pow(1-t,3)),behavior:'instant'});
   if(t<1)frame=requestAnimationFrame(step);else{cleanup();if(line)openAt(line,valid);else settleLatest(valid,true);}
  };
  frame=requestAnimationFrame(step);
 }
 // The line near the top, with a little of what was read before above it. A page that ends sooner shows its end: few new
 // messages are seen together with the line. It stays there while pictures around it get their size.
 function openAt(line,valid=()=>true){
  cancel();
  // Rows around it have their own height from the first frame, not the 80px of a row the browser has not looked at yet
  // (index.html .msg): the line was 174px off for one frame.
  const near=innerHeight*1.5,top=line.getBoundingClientRect().top;
  for(const way of ['previousElementSibling','nextElementSibling'])for(let row=line[way];row&&Math.abs(row.getBoundingClientRect().top-top)<near*2;row=row[way])if(row.classList.contains('msg'))row.style.contentVisibility='visible';
  scrollBy({top:line.getBoundingClientRect().top-lineInset()-12,behavior:'instant'});
  settleAnchor(line,lineInset,valid,2000,true);opening={line,valid};
 }
 // Track the current reader continuously, independently of navigation/bookmark
 // timers. Manual scroll changes the reader; only document-layout movement is
 // compensated, so a wheel/scrollbar action never returns to an old bookmark.
 const timeline=document.querySelector('#timeline');
 const mediaScope=()=>JSON.stringify([currentAccountScope(),key(),state.scanGeneration,state.infiniteVersion]);
 // Rows of words only too: far from the window they stand in at 80px (index.html .msg) and take their own height when they
 // come near it, which moved the message being read 12-25px, seconds after a reload on a slow PC (2026-12-22).
 const mediaReady=()=>viewerDesktop.matches&&state.filter==='all'&&!document.hidden&&!document.querySelector('#loginGate:not(.hidden)');
 const mediaRows=()=>!!timeline.querySelector(':scope > .chat-rich-message');
 function mediaPoint(element){
  if(!element||!viewerDesktop.matches||element.style.minHeight)return element; // (keepHeight: its foot is still to move down)
  // If a partially visible card gains intrinsic height, anchor its visible
  // footer. Anchoring only the row's top would still push the following text.
  const foot=element.classList.contains('chat-rich-message')?element.querySelector('.chat-message-foot'):null;
  const top=foot?.getBoundingClientRect().top;
  return foot&&top>=chatHeaderInset()&&top<innerHeight?foot:element;
 }
 function mediaRow(){return mediaPoint(row());}
 function readMediaAnchor(){
  if(!mediaReady())return null;
  const element=mediaRow();return element?{element,scope:mediaScope(),docTop:element.getBoundingClientRect().top+scrollY,y:scrollY,max:Math.max(0,document.documentElement.scrollHeight-innerHeight)}:null;
 }
 function rebaseMediaAnchor(){mediaAnchor=readMediaAnchor();}
 function alignMediaLayout(){
  if(mediaAligning)return;mediaAligning=true;
  try{
   if(!mediaReady()){mediaAnchor=null;return;}
   if(pending||restoring||motionCleanup||anchorCleanup||latestCleanup||chatWaiting()){rebaseMediaAnchor();return;}
   if(latestFollowing&&state.infiniteRendered>=state.infiniteList.length){if(mediaRows())scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'});rebaseMediaAnchor();return;}
   const previous=mediaAnchor;
   if(previous?.element.isConnected&&previous.scope===mediaScope()){
    const top=previous.element.getBoundingClientRect().top+scrollY,max=Math.max(0,document.documentElement.scrollHeight-innerHeight);
    const clamped=scrollY>=max-.5&&previous.y>max?previous.y-max:0;
    const delta=top-previous.docTop+clamped;
    if(Math.abs(delta)>.5)scrollBy({top:delta,behavior:'instant'});
   }
   rebaseMediaAnchor();
  }finally{mediaAligning=false;}
 }
 // Rows out of the window change their height in `change`: the page follows in the same step, and what is in view stays where it is.
 // (Followed only with the frame's layout, code running in between took the place 149px off for the one to keep.)
 function steady(change){
  alignMediaLayout(); // what moved before this
  const el=mediaReady()&&!motionCleanup?row():null,top=el?.getBoundingClientRect().top,y=scrollY;
  change();
  if(!el)return 0;
  const now=el.getBoundingClientRect().top,moved=now+scrollY-top-y;
  if(Math.abs(now-top)>.5)scrollBy({top:now-top,behavior:'instant'});
  rebaseMediaAnchor();
  return moved; // how far down the page `change` put it
 }
 new ResizeObserver(alignMediaLayout).observe(timeline);
 new MutationObserver(rebaseMediaAnchor).observe(timeline,{childList:true});
 window.addEventListener('scroll',alignMediaLayout,{passive:true});
 window.addEventListener('resize',alignMediaLayout,{passive:true});
 document.addEventListener('visibilitychange',()=>{mediaAnchor=null;});
 function schedule(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;void restore();});}
 new MutationObserver(schedule).observe(document.querySelector('#timeline'),{childList:true,subtree:true});
 // User-directed movement always wins over an asynchronous restore.
 for(const type of ['wheel','touchstart','pointerdown'])window.addEventListener(type,e=>{
  // The short way to a new message goes on under a click (the message box, a button) and a wheel turned down (settleLatest late).
  if((gliding||wheeled&&latestCleanup&&performance.now()-ended<1000)&&(type==='wheel'?e.deltaY>=0:type==='pointerdown'&&e.target!==document.documentElement)){wheeled||=type==='wheel';return;}
  cancel({keepMedia:true});
 },{passive:true});
 document.addEventListener('keydown',e=>{if(['PageDown','PageUp','Home','End','ArrowDown','ArrowUp'].includes(e.key)&&!e.target.matches('input,select,textarea'))cancel({keepMedia:true});});
 function resume(position){cancel();active=key();positions.set(active,position);pending={key:active,position,serial};}
 // PC: the replies view and a word search take the reader to their matches. What was being read is kept as the first of them
 // is turned on and given back as the last is turned off, unless the reader has gone somewhere else since: the quoted
 // message, a date, the first or the newest message. Then the page stays there.
 let mark=null;
 const search=Object.freeze({
  keep(){
   if(chatContextEnabled())return;mark=null;
   if(!viewerDesktop.matches||state.filter!=='all')return;
   const position=capture()?positions.get(key()):pending?.key===key()?pending.position:null;
   if(position)mark={key:key(),scan:state.scanGeneration,position:{...position},away:false};
  },
  away(yes){if(mark)mark.away=yes;},
  back(){
   if(chatContextEnabled())return;const kept=mark;mark=null;
   if(kept?.away&&kept.key===key()&&kept.scan===state.scanGeneration)resume(kept.position);
  }
 });
 window.FrommViewState=Object.freeze({search,steady,capture,enter,navigate,beforeRender,cancel,resume,restore,settleAnchor,settleLatest,arrive,openAt,reopen,get opening(){return!!(opening&&(anchorCleanup||motionCleanup));},tall,beforePrepend,rebaseMediaAnchor,resetMediaAnchor(){mediaAnchor=null;},toStart,toLatest,clear(){cancel();positions.clear();active='';window.FrommChatLayout?.clear();},get position(){return pending?.key===key()?pending.position:null;},get pending(){return !!pending;},get followingLatest(){return latestFollowing;},get returning(){return !!motionCleanup;},get gliding(){return gliding&&latestFollowing;}});
})();

/* PC chat media: reuse overlapping rows within one synchronous render and
 * keep a bounded geometry/working-HTTP-URL cache, without binary image data. */
(() => {
 'use strict';
 const geometry=new Map(),early=new Map();let scope='',pool=new Map(),ticket=0,records=new WeakMap(),images=new WeakMap();
 const enabled=()=>viewerDesktop.matches&&state.filter==='all';
 const rich=m=>['image','video','sound'].includes(normType(m.type))||!!resolveEmoticonUrl(m);
 const current=()=>JSON.stringify([currentAccountScope(),currentReplyUserId(),String(state.room?.hostChatRoomId||state.room?.id||'')]);
 function retire(node){
  if(node.isConnected)return;
  for(const img of node.querySelectorAll('.media-wrap img,.emoticon-img')){
   // An empty picture, not "no src": Chrome keeps a picture whose src was taken off, and its whole row, in memory for good.
   img.dataset.chatImageRetired='1';img.onload=img.onerror=null;cleanupImageBlobUrl(img);img.src='data:,';
  }
 }
 function note(key,value){early.delete(key);early.set(key,value);while(early.size>1024)early.delete(early.keys().next().value);}
 function release(){for(const node of pool.values())retire(node);pool.clear();}
 // The sizes stay known when the room is left: on coming back its pictures have their room at once.
 function clear(){release();scope='';for(const [key,{width,height}] of geometry)if(width&&height)note(key,{width,height});geometry.clear();records=new WeakMap();images=new WeakMap();ticket++;}
 function own(){const next=current();if(scope!==next){clear();scope=next;}return next;}
 const fingerprint=m=>JSON.stringify([m,getQuotedMessage(m),state.chatQuery,currentReplyUserId()]);
 const imageKey=m=>JSON.stringify([messageStableKey(m),resolveMediaUrl(m),previewUrl(m)]);
 function size(img,value){
  const width=Number(value?.width),height=Number(value?.height);
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)return;
  const scale=Math.min(1,560/height);
  img.width=Math.max(1,Math.round(width*scale));img.height=Math.max(1,Math.round(height*scale));
  img.style.aspectRatio=`${width} / ${height}`;img.style.height='auto';img.dataset.chatImageSized='1';
 }
 new MutationObserver(changes=>{
  if(!viewerDesktop.matches)return;
  for(const change of changes)for(const node of change.removedNodes)if(node.nodeType===1&&node.classList.contains('msg'))retire(node);
 }).observe(document.querySelector('#timeline'),{childList:true});
 viewerDesktop.addEventListener('change',()=>{
  if(viewerDesktop.matches)return;
  for(const img of document.querySelectorAll('#timeline img[data-chat-image-sized]')){
   img.removeAttribute('width');img.removeAttribute('height');img.style.removeProperty('aspect-ratio');img.style.removeProperty('height');delete img.dataset.chatImageSized;
  }
 });
 window.FrommChatLayout=Object.freeze({
  begin(timeline){
   if(!enabled())return;
   own();window.FrommViewState?.resetMediaAnchor();
   const rows=timeline.querySelectorAll(':scope > .msg');
   if(rows.length){release();pool=new Map([...rows].filter(node=>node.classList.contains('chat-rich-message')).map(node=>[node.dataset.messageId,node]));}
   const job=++ticket;queueMicrotask(()=>{if(job===ticket)release();});
  },
  commit(timeline,nodes){
   // Remove obsolete rows first, then insert only new rows around retained
   // media. Unchanged audio/video nodes never leave the document.
   const wanted=new Set(nodes);
   for(const node of [...timeline.childNodes])if(!wanted.has(node))node.remove();
   let position=timeline.firstChild;
   for(const node of nodes){if(node!==position)timeline.insertBefore(node,position);position=node.nextSibling;}
   window.FrommViewState?.rebaseMediaAnchor();
  },
  take(m){
   if(!enabled()||!rich(m))return null;
   const owner=own(),id=messageStableKey(m),node=pool.get(id),record=node&&records.get(node);
   if(!record||record.owner!==owner||record.fingerprint!==fingerprint(m))return null;
   pool.delete(id);node.classList.toggle('chat-match-active',id===state.chatMatchKey);
   const link=node.querySelector('.dl');if(link&&!link.dataset.downloadPhase){link.href=proxyUrl(m,true);link.setAttribute('aria-label',`${baseName(m)} 다운로드`);link.title='다운로드';}
   return node;
  },
  remember(node,m){if(enabled()&&rich(m)){const owner=own();records.set(node,{owner,fingerprint:fingerprint(m)});}},
  // A picture of a room that is not open yet (js/web-unread.js keep): it is in the browser's store and its size is known by then.
  warm(m){
   const type=normType(m.type),url=viewerDesktop.matches&&(type==='image'?previewUrl(m):type==='video'?resolvePreviewUrl(m):''),key=url&&imageKey(m);
   if(!url||early.has(key))return;
   note(key,null);
   const img=new Image();if(frommMediaCors())img.crossOrigin='anonymous';
   img.onload=()=>{if(type==='image')note(key,{width:img.naturalWidth,height:img.naturalHeight});};img.src=url;
  },
  source(m){if(!enabled())return '';own();return geometry.get(imageKey(m))?.url||'';},
  prepareImage(img,m){
   if(!enabled())return;
   const owner=own(),key=imageKey(m),cached=geometry.get(key)||early.get(key);
   images.set(img,{owner,key});
   if(cached){geometry.delete(key);geometry.set(key,cached);size(img,cached);if(cached.url)img.src=cached.url;}
   else size(img,{width:m.width??m.imageWidth,height:m.height??m.imageHeight});
  },
  imageLoaded(img){
   const entry=images.get(img);if(!enabled()||!entry||entry.owner!==current()||img.dataset.chatImageRetired==='1'||!img.naturalWidth||!img.naturalHeight)return;
   own();
   const value={width:img.naturalWidth,height:img.naturalHeight,url:/^https?:\/\//.test(img.src)?img.src:''};
   geometry.delete(entry.key);geometry.set(entry.key,value);while(geometry.size>512)geometry.delete(geometry.keys().next().value);
   size(img,value);
  },
  clear,
  get cachedImages(){return geometry.size;}
 });
})();
