/* Scoped multi-room unread monitoring; independent of full-history loading.
   No credentials or message bodies are persisted. */
(()=>{
 'use strict';
 const PREFIX='fromm.viewer.unread.v1:',PREF='fromm.viewer.alerts.v1:';
 let scope='',seen={},prefs={sound:false,desktop:false},unread=new Map(),latest=new Map();
 let roomIds=[],session=0,started=false,closePush=null,app=null,db=null,library=null,failed=false,pollBusy=false,pollAfter=0,polledAt=0;
 let previewAudio=null,lastSound=0,heldSound=0;
 const lastAlerts=new Map(),news=new Map();
 // Rooms the realtime reader is up to date with. With an alert on (PC) the others are read from the message list every
 // 10 seconds, also while the tab is behind another one: connecting takes a while, and a lost connection says nothing.
 // With the alerts off they are read every 30 seconds, only while this tab is in view (user choice 2026-12-24: the server
 // refused the realtime connection with 401, and the other rooms were up to three minutes late).
 const live=new Set(),LOOK=10000,pc=matchMedia('(hover:hover) and (pointer:fine)').matches;
 const stats={from:0,firstLive:0,arrived:0,refusedAt:0,looks:0,sounds:0,heldSounds:0,notices:0,lastError:''};
 const $=s=>document.querySelector(s);
 const current=()=>{try{return currentAuth();}catch{return null;}};
 const authenticated=()=>!!current()?.token&&!!current()?.uuid&&$('#loginGate')?.classList.contains('hidden');
 const account=()=>{try{return currentAccountScope();}catch{return'';}};
 const rooms=()=>Array.isArray(state.rooms)?state.rooms:[];
 const hostFor=room=>String(room?.hostChatRoomId||'');
 const alerting=()=>pc&&(prefs.sound||prefs.desktop);
 // In view: not in a window that is only next to the one in use.
 const visibleRoom=host=>!document.hidden&&(!pc||document.hasFocus())&&state.filter==='all'&&host===hostFor(state.room);
 // PC: a room is read as far as its messages have been in view, not by opening it (js/web-conversation.js markRead).
 const gradual=()=>!!window.FrommConversation?.gradual;
 // PC: what has come to a room that is not open, for the moment it is opened. In memory only.
 const ahead=new Map(),looked=new Map(),soon=new Map();
 const load=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key)||'null')||fallback;}catch{return fallback;}};
 // seen: read up to here. told: the newest message of a room already announced, so a reload or a second tab does not again.
 const told=()=>load(PREFIX+scope,{}).told||{};
 const store=(news=told())=>{if(!scope)return;try{localStorage.setItem(PREFIX+scope,JSON.stringify({seen,told:news}));}catch{}};
 const timeOf=message=>Number(new Date(message?.createdAt).getTime())||Number(message?.createdAt)||0;
 const prefStore=()=>{if(!scope)return;try{localStorage.setItem(PREF+scope,JSON.stringify(prefs));}catch{}};
 function setPrefs(patch){
  prefs={sound:typeof patch?.sound==='boolean'?patch.sound:prefs.sound,desktop:typeof patch?.desktop==='boolean'?patch.desktop:prefs.desktop};
  prefStore();readyTone();window.dispatchEvent(new Event('fromm-unread-prefs'));return {...prefs};
 }
 // Everything up to this time has been in view.
 function readTo(host,time){
  if(!scope||!roomIds.includes(host)||!(time>(Number(seen[host])||0)))return;
  seen[host]=time;forget(host);store();paint();
 }
 function forget(host){
  const entry=unread.get(host),until=Number(seen[host])||0;if(!entry)return;
  for(const [key,at] of entry)if(at<=until)entry.delete(key);
  if(!entry.size)unread.delete(host);
 }
 // The open room knows all of its messages; here there may be only the newest hundred of them.
 function setLeft(host,messages,newest){
  if(!scope||!roomIds.includes(host))return;
  const before=count(host),entry=new Map([...unread.get(host)||[]].filter(([,at])=>at>newest));
  for(const message of messages)entry.set(newKey(message),timeOf(message));
  if(entry.size)unread.set(host,entry);else unread.delete(host);
  if(count(host)!==before)paint();
 }
 function markSeen(host){
  if(!scope||!host||!roomIds.includes(host)||gradual())return;
  const prev=Number(seen[host])||0;
  const next=Math.max(prev,latest.get(host)||0,Date.now());
  const had=unread.has(host);
  if(next===prev&&!had)return;
  seen[host]=next;unread.delete(host);store();paint();
 }
 function count(host){return Math.min(100,unread.get(host)?.size||0);}
 function paint(){
  const list=$('#rooms');if(!list)return;
  const buttons=[...list.querySelectorAll('.room')];
  buttons.forEach((btn,i)=>{
   const room=rooms()[i],host=hostFor(room),n=count(host);
   if(!host)return;
   btn.dataset.unreadHost=host;
   let badge=btn.querySelector('.rail-unread');
   if(!badge){badge=document.createElement('span');badge.className='rail-unread';badge.setAttribute('aria-hidden','true');btn.append(badge);}
   badge.hidden=n===0;badge.textContent=n>=100?'99+':String(n);
   btn.classList.toggle('has-unread',n>0);
   const label=room?.host?.nick||room?.chatRoomName||'아티스트';
   btn.setAttribute('aria-label',n?label+' · 새 메시지 '+(n>=100?'99개 이상':n+'개'):label);
  });
  window.FrommArtistPicker?.counts();
 }
 function newKey(message){
  const id=String(message?.messageId||message?.id||message?.code||message?._id||'');
  if(id)return id;
  const time=Number(new Date(message?.createdAt).getTime())||Number(message?.createdAt)||0;
  return time+':'+String(message?.type||message?.userType||'')+':'+String(message?.content||'').slice(0,32);
 }
 function record(host,msg){
  if(!roomIds.includes(host))return false;
  const ms=timeOf(msg);
  if(!Number.isFinite(ms)||!ms)return false;
  latest.set(host,Math.max(ms,latest.get(host)||0));
  const inView=visibleRoom(host);
  if(inView&&!gradual()){markSeen(host);return false;}
  if(ms<=(Number(seen[host])||0))return false;
  // The newest message is in view: this one will be too, as soon as the conversation has it.
  if(inView&&window.FrommConversation.upToDate)return false;
  let entry=unread.get(host);if(!entry){entry=new Map();unread.set(host,entry);}
  const key=newKey(msg);
  if(entry.has(key))return false;
  if(entry.size>=(pc?1000:100))return false;
  entry.set(key,ms);
  return !inView;
 }
 // New is what this browser has not seen yet, whichever way it comes: while still connecting and after being away too.
 function take(host,messages){
  let newest=null;
  for(const msg of messages)if(record(host,msg)&&(!newest||timeOf(msg)>timeOf(newest)))newest=msg;
  if(!newest)return false;
  announce(host,newest);paint();return true;
 }
 // Loaded ahead, while the page is in view: in a tab behind another one Chrome holds back a page's first sound file,
 // and the sound never started there.
 function readyTone(){if(pc&&prefs.sound&&!previewAudio&&!document.hidden)previewAudio=new Audio('assets/glowme/mellow-glass.mp3');}
 function tone(){
  previewAudio||=new Audio('assets/glowme/mellow-glass.mp3');
  previewAudio.pause();previewAudio.currentTime=0;return previewAudio.play();
 }
 // Whether the sound was heard. The browser refuses it before the first click or key on the page: it plays then.
 function playSound(){
  if(!prefs.sound)return Promise.resolve(false);
  if(Date.now()-lastSound<3500)return Promise.resolve(true);
  lastSound=Date.now();
  const played=(async()=>{try{await tone();stats.sounds++;return true;}catch(error){lastSound=0;if(error?.name==='NotAllowedError'){heldSound=Date.now();stats.heldSounds++;}return false;}})();
  return Promise.race([played,new Promise(done=>setTimeout(done,1000,false))]);
 }
 function releaseSound(){
  if(!heldSound)return;
  const recent=Date.now()-heldSound<60000;heldSound=0;
  if(recent&&[...unread.values()].some(entry=>entry.size))void playSound();
 }
 const allowed=()=>'Notification' in window&&Notification.permission==='granted';
 function words(message,room){
  const kind=String(message.type||'').toLowerCase(),said={image:'사진을 보냈어요.',video:'영상을 보냈어요.',sound:'음성을 보냈어요.',audio:'음성을 보냈어요.'}[kind];
  if(said)return said;
  const text=kind==='text'&&typeof message.content==='string'?messageText(message,room).trim():'';
  return text?text.slice(0,140):'새 메시지가 도착했어요.';
 }
 function show(title,options,onclick){
  try{const notice=new Notification(title,options);stats.notices++;notice.onclick=()=>{window.focus();onclick?.();notice.close();};}catch{}
 }
 function announce(host,message){
  if(!prefs.sound&&!prefs.desktop)return;
  const before=told();if(timeOf(message)<=(Number(before[host])||0))return;
  store({...before,[host]:timeOf(message)});
  const now=Date.now(),again=now-(lastAlerts.get(host)||0)>=3500;
  if(again)lastAlerts.set(host,now);
  const heard=again?playSound():Promise.resolve(true);
  if(!prefs.desktop||!allowed())return;
  news.set(host,message);const version=session;
  void heard.then(played=>{
   const room=rooms().find(r=>hostFor(r)===host);if(version!==session||!room)return;
   // The same room's notification is replaced; renotify makes it pop up again. Its own sound only when ours was not heard.
   show(room.host?.nick||room.chatRoomName||'Fromm Viewer',{body:words(news.get(host)||message,room),icon:normalizeMediaUrl(room.host?.profileUrlThumbnail||room.host?.profileUrl||room.host?.defaultProfileUrl||'')||undefined,
    tag:'fromm-viewer-'+host,renotify:again,silent:!prefs.sound||played},()=>{const index=rooms().findIndex(r=>hostFor(r)===host);if(index>=0)$('#rooms')?.querySelectorAll('.room')[index]?.click();});
  });
 }
 // Settings: what an alert is like.
 function sample(){if(prefs.desktop&&allowed())show('Fromm Viewer',{body:'새 메시지가 오면 이렇게 알려 드려요.',icon:'assets/glowme/icon-192.png',tag:'fromm-viewer-sample',renotify:true,silent:true});}
 async function preview(){sample();try{await tone();}catch{}}
 function stop(){
  session++;closePush?.();closePush=null;failed=false;live.clear();
  if(db&&library)void library.terminate(db).catch(()=>{});db=null;
  if(app&&library)void library.deleteApp(app).catch(()=>{});app=null;library=null;
  started=false;pollBusy=false;
 }
 function reset(next){
  stop();scope=next;unread.clear();latest.clear();lastAlerts.clear();news.clear();ahead.clear();looked.clear();for(const timer of soon.values())clearTimeout(timer);soon.clear();seen={};roomIds=[];heldSound=0;pollAfter=0;
  Object.assign(stats,{from:Date.now(),firstLive:0,arrived:0,refusedAt:0,looks:0,sounds:0,heldSounds:0,notices:0,lastError:''});
  if(next){
   const stored=load(PREFIX+next,{});seen=stored&&typeof stored.seen==='object'&&stored.seen?stored.seen:{};
   const saved=load(PREF+next,{});prefs={sound:saved.sound===true,desktop:saved.desktop===true};
  }else prefs={sound:false,desktop:false};
  paint();window.dispatchEvent(new Event('fromm-unread-prefs'));
 }
 async function startPush(version){
  if(started||!roomIds.length||!window.FrommConversation?.loadFirebase)return;
  started=true;
  let removers=[],model=null,base=null,lib=null;
  try{
   lib=await window.FrommConversation.loadFirebase();
   if(version!==session||!authenticated())return;
   const payload=await frommApiRequest('/v2/auth/signin/firebase/secure/reader');
   if(version!==session||!authenticated())return;
   const token=payload?.data?.accessToken;if(typeof token!=='string')throw Error('No reader token');
   const claims=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))));
   // A Firebase custom token keeps what the server added to it under "claims".
   const listed=claims.claims?.accessHostChatRoomIds,permitted=(Array.isArray(listed)?listed:[]).map(String);
   // Reuse the same per-room Firestore query as the existing live conversation.
   // A combined IN/IN query may require a different composite index.
   const readable=roomIds.filter(id=>permitted.includes(id)).slice(0,30);
   if(!readable.length)throw Error('No authorized rooms');
   base=lib.initializeApp({apiKey:'AIzaSyDtg4wP4wu7L39eWpdVWV7QQNmfR-Gbcgc',projectId:'fromm-fan-361704',appId:'1:693404733592:android:f2add53f3fd5257d71c0ed'},'fromm-unread-'+crypto.randomUUID());
   const auth=lib.initializeAuth(base,{persistence:lib.inMemoryPersistence});
   await lib.signInWithCustomToken(auth,token);
   if(version!==session||!authenticated())return;
   model=lib.initializeFirestore(base,{experimentalAutoDetectLongPolling:true},'chat5');
   for(const host of readable){
    const q=lib.query(lib.collection(model,'messages'),lib.where('hostChatRoomId','==',host),lib.where('userType','in',['star','bot']));
    const off=lib.onSnapshot(q,{includeMetadataChanges:true},snapshot=>{
     if(version!==session)return;
     // Not from the server: still catching up, or the connection was lost. What it brings is not sent again later.
     if(snapshot.metadata.fromCache)live.delete(host);
     else{live.add(host);stats.firstLive||=Date.now();}
     const messages=[];
     for(const diff of snapshot.docChanges()){
      if(diff.type!=='added'||!diff.doc||typeof diff.doc.data!=='function')continue;
      const msg=diff.doc.data()||{};
      if(msg.hostChatRoomId&&String(msg.hostChatRoomId)!==host)continue;
      if(!msg.messageId)msg.messageId=diff.doc.id;
      if(msg.createdAt&&typeof msg.createdAt.toMillis==='function')msg.createdAt=msg.createdAt.toMillis();
      messages.push(msg);
     }
     if(!snapshot.metadata.fromCache)stats.arrived+=messages.length;
     if(take(host,messages))lookSoon(host);
    },error=>{if(version===session){live.delete(host);failed=true;stats.lastError=String(error?.code||error?.name||'error');void poll();}});
    removers.push(off);
   }
   if(version!==session)return;
   closePush=()=>{for(const off of removers.splice(0))off();};
   library=lib;app=base;db=model;
  }catch(error){if(version===session){failed=true;if(error?.status===401)stats.refusedAt=Date.now();stats.lastError=String(error?.code||error?.status||error?.name||'error');}}
  finally{
   if(version!==session||!closePush){
    for(const off of removers.splice(0))off();
    if(model&&lib)void lib.terminate(model).catch(()=>{});
    if(base&&lib)void lib.deleteApp(base).catch(()=>{});
   }
  }
 }
 // The message list: every room, or only those the realtime reader is not up to date with. Being connected is not enough
 // to rely on it (on the real server a room had nothing to give, 2026-12-25): it must have brought something.
 async function poll(all=false){
  const hosts=roomIds.filter(host=>all||!stats.arrived||!live.has(host));
  if(pollBusy||!scope||!authenticated()||!hosts.length||Date.now()<pollAfter)return;
  if(document.hidden&&!alerting())return;
  pollBusy=true;polledAt=Date.now();const version=session;stats.looks++;
  try{
   for(const host of hosts){
    if(version!==session||!authenticated())break;
    if(!await look(host,version))break;
   }
  }finally{if(version===session)pollBusy=false;}
 }
 const isOpen=host=>host===hostFor(state.room)&&state.filter==='all';
 // One room. False: no more requests now.
 async function look(host,version){
  const start=Number(seen[host])||Date.now();
  if(start>=Date.now())return true;
  try{
   const from=Math.max(start-1000,Date.now()-30*86400000);
   const response=await frommApiJson(FROMM_COMPAT.endpoints.messages(host),{findStartAt:new Date(from).toISOString(),findEndAt:new Date().toISOString(),limit:'100'});
   if(version!==session)return false;
   const rows=extractMessages(response);
   take(host,rows.filter(msg=>isArtist(msg)));keep(host,from,rows);
   return true;
  }catch(error){if(error?.status===401||error?.status===403)return false;if(error?.status===429){pollAfter=Date.now()+60000;return false;}return true;}
 }
 // PC, a room with new messages that is not open: they are kept, and the pictures seen first are loaded.
 function keep(host,from,rows){
  if(!pc||isOpen(host))return;
  if(!count(host)){ahead.delete(host);return;}
  // A full answer has only the newest hundred: the ones before them are missing, so the room is not opened with these.
  ahead.set(host,{from,rows:rows.length<100?rows:null});
  if(document.hidden)return;
  const fresh=rows.filter(msg=>isArtist(msg)&&timeOf(msg)>(Number(seen[host])||0)).sort((a,b)=>timeOf(a)-timeOf(b));
  for(const message of fresh.slice(0,8))window.FrommChatLayout?.warm(message);
 }
 // The realtime reader tells that there is something new, the message list has it the way the conversation needs it:
 // asked once, and again after half a minute at the earliest. Not when more than a hundred are waiting (keep).
 function lookSoon(host){
  if(!pc||soon.has(host)||isOpen(host)||ahead.get(host)?.rows===null&&count(host)>=100)return;
  const version=session;
  soon.set(host,setTimeout(()=>{
   soon.delete(host);
   if(version!==session||!authenticated()||document.hidden||!count(host)||isOpen(host)||Date.now()<pollAfter)return;
   looked.set(host,Date.now());void look(host,version);
  },Math.max(1200,(looked.get(host)||0)+30000-Date.now())));
 }
 // After five minutes in a hidden tab Chrome lets a page's timer run once a minute; a worker's keeps its pace.
 function everyLook(look){
  try{const url=URL.createObjectURL(new Blob([`setInterval(()=>postMessage(0),${LOOK})`],{type:'text/javascript'})),clock=new Worker(url);clock.onmessage=look;URL.revokeObjectURL(url);}
  catch{setInterval(look,LOOK);}
 }
 function sync(){
  const now=authenticated()?account():'';
  if(now!==scope)reset(now);
  if(!scope)return;
  readyTone();
  const next=[...new Set(rooms().map(hostFor).filter(Boolean))];
  if(next.join('|')!==roomIds.join('|')){
   roomIds=next;
   let newRoom=false;
   for(const host of next)if(!Number.isFinite(Number(seen[host]))||!(Number(seen[host])>0)){seen[host]=Date.now();newRoom=true;}
   if(newRoom)store();
   // After a refresh the last room is opened before this file is there.
   window.FrommConversation?.unreadKnown?.();
   stop();void startPush(session);void poll(true);
  }
  paint();
  const active=hostFor(state.room);
  if(active&&visibleRoom(active)&&count(active)>0)markSeen(active);
  if(!started&&roomIds.length)void startPush(session);
 }
 window.FrommUnread=Object.freeze({
  sync,markSeen,previewSound:preview,previewNotice:sample,get prefs(){return {...prefs};},
  setPrefs,getCount:host=>count(host),readTo,setLeft,
  // Up to when this browser has seen a room; 0 when it is not known (yet). Asked as a room opens: nothing is started here.
  seenAt(host){const now=authenticated()?account():'';return now?Number((now===scope?seen:load(PREFIX+now,{}).seen)?.[host])||0:0;},
  // Kept messages of a room that follow, without a gap, on what is known of it up to this time.
  takeAhead(host,until){const kept=ahead.get(host);if(!kept?.rows||kept.from>until)return null;ahead.delete(host);return kept;},
  get connected(){return live.size>0;},
  // For checking a report of late or missing alerts: numbers only, no rooms, names or messages.
  report:()=>({sound:prefs.sound,desktop:prefs.desktop,permission:'Notification' in window?Notification.permission:'unsupported',rooms:roomIds.length,live:live.size,arrived:stats.arrived,
   firstLiveSec:stats.firstLive?Math.round((stats.firstLive-stats.from)/100)/10:null,looks:stats.looks,sounds:stats.sounds,heldSounds:stats.heldSounds,notices:stats.notices,lastError:stats.lastError})
 });
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){sync();void poll(true);}});
 if(pc)window.addEventListener('focus',sync);
 if(pc)for(const type of ['pointerdown','keydown'])window.addEventListener(type,releaseSound,{capture:true,passive:true});
 window.addEventListener('pageshow',sync);
 window.addEventListener('storage',event=>{
  if(!scope)return;
  if(event.key===PREF+scope){
   const saved=load(PREF+scope,{});
   prefs={sound:saved.sound===true,desktop:saved.desktop===true};
   // Changing sound/desktop preferences never erases unread badges.
   window.dispatchEvent(new Event('fromm-unread-prefs'));
  }else if(event.key===PREFIX+scope){
   const remembered=load(PREFIX+scope,{});
   if(!remembered.seen||typeof remembered.seen!=='object')return;
   const oldSeen=seen;seen=remembered.seen;
   for(const host of roomIds){
    if(Number(seen[host]||0)>Number(oldSeen[host]||0))forget(host);
   }
   paint();
  }
 });
 setInterval(sync,4000);
 setInterval(()=>{if(!document.hidden)void poll(true);if(failed&&!live.size&&Date.now()-stats.refusedAt>=600000){stop();void startPush(session);}},180000);
 if(pc)everyLook(()=>{if(alerting()||!document.hidden&&Math.abs(Date.now()-polledAt)>=3*LOOK-1000)void poll();});
 // A bfcache-restored page receives pageshow again; preserve the monitor timers.
 window.addEventListener('pagehide',stop);
 sync();
})();
