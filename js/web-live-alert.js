/* PC: who is broadcasting, beside LIVE in the header, and a notification when a broadcast starts (off unless turned on). */
(() => {
 'use strict';
 const PREF='fromm.viewer.live-alert.v1:',pc=matchMedia('(min-width:701px) and (hover:hover) and (pointer:fine)');
 // known: the broadcasts seen since this page was opened for an account. The ones already on then are no news.
 let scope='',known=null,choice=null;
 const $=s=>document.querySelector(s);
 const account=()=>{try{return $('#loginGate')?.classList.contains('hidden')&&currentAuth().token?currentAccountScope():'';}catch{return'';}};
 // told: broadcasts another tab has announced already.
 const load=()=>{try{const saved=JSON.parse(localStorage.getItem(PREF+scope)||'null');return {on:saved?.on===true,told:Array.isArray(saved?.told)?saved.told:[]};}catch{return {on:false,told:[]};}};
 const save=value=>{try{localStorage.setItem(PREF+scope,JSON.stringify(value));return true;}catch{return false;}};
 const allowed=()=>'Notification' in window&&Notification.permission==='granted';
 const nameOf=room=>room?.artiName&&room.artiName!=='라이브 방송'?String(room.artiName):'';
 const watching=()=>!document.hidden&&document.hasFocus()&&state.filter==='live'&&state.live.centerMode==='live';
 function show(title,options,onclick){try{const notice=new Notification(title,options);notice.onclick=()=>{window.focus();onclick?.();notice.close();};}catch{}}
 async function open(room){
  const live=state.live,there=()=>state.filter==='live'&&live.centerMode==='live';
  if(document.documentElement.classList.contains('image-lightbox-open'))$('#lightboxClose')?.click();
  if(!there()){
   // A broadcast going on in the small window keeps its place until this one is chosen.
   if(!window.FrommLivePip?.isParked())live.entry={kind:'channel',channelId:room.channelId,liveRoomId:room.liveRoomId};
   if(state.filter!=='live'){live.centerMode='live';await setFilter('live');}else await setLiveCenterMode('live');
  }
  if(!there()||live.currentLiveRoomId===room.liveRoomId)return;
  const index=live.entrances.findIndex(item=>item.liveRoomId===room.liveRoomId);
  if(index>=0&&live.entry?.liveRoomId!==room.liveRoomId)await chooseLiveEntrance(index);
 }
 function announce(room){
  const saved=load();
  if(!pc.matches||!saved.on||!allowed()||watching()||saved.told.includes(room.liveRoomId))return;
  save({on:true,told:[...saved.told,room.liveRoomId].slice(-20)});
  const name=nameOf(room);
  show(name?name+' LIVE 시작':'LIVE 시작',{body:'방금 방송을 켰어요. 누르면 바로 열려요.',icon:normalizeMediaUrl(room.profileUrl||'')||'assets/glowme/icon-192.png',
   tag:'fromm-viewer-live-'+room.liveRoomId,silent:!window.FrommUnread?.prefs.sound},()=>void open(room).catch(()=>{}));
 }
 // Called with every answer about the broadcasts (syncHeaderLiveIndicator). Returns who is on: '하루', '하루 외 1명' or ''.
 function sync(){
  const live=state.live,now=account();
  if(now!==scope){scope=now;known=null;if(choice)choice.checked=load().on&&allowed();}
  if(scope&&live.discoveryLoaded){
   const rooms=live.entrances.filter(room=>room.liveRoomId);
   if(!known)known=new Set(rooms.map(room=>room.liveRoomId));
   else for(const room of rooms)if(!known.has(room.liveRoomId)){known.add(room.liveRoomId);announce(room);}
  }
  const first=live.entrances.map(nameOf).find(Boolean)||'',more=live.entrances.length-1,who=first&&more>0?`${first} 외 ${more}명`:first;
  const button=$('#pcViewSwitch [data-pc-view="live"]');
  if(button){
   let label=button.querySelector('.pc-view-who');
   if(!label&&who){label=document.createElement('span');label.className='pc-view-who';button.append(label);}
   if(label){label.hidden=!who;if(label.textContent!==who)label.textContent=who;}
  }
  return who;
 }
 // The chat settings window has the switch, under the one for browser notifications.
 function mount(){
  const above=$('#conversationDesktopEnabled')?.closest('label'),status=$('#conversationAlertState');if(!above)return false;
  const row=document.createElement('label');row.className='live-alert-choice';
  row.innerHTML='<input id="conversationLiveEnabled" type="checkbox"><span>LIVE 시작 알림<small>뷰어가 열려 있을 때 알려드려요.</small></span>';
  above.after(row);choice=row.querySelector('input');
  const paint=on=>{choice.checked=on;window.FrommPreferenceSwitch?.sync(choice);};
  // Before the window opens and draws its switches.
  $('#conversationStorage')?.addEventListener('click',()=>{sync();choice.checked=load().on&&allowed();},{capture:true});
  choice.addEventListener('change',async()=>{
   sync();if(!scope){paint(false);return;}
   if(!choice.checked){save({...load(),on:false});return;}
   if(!('Notification' in window)){paint(false);status.textContent='이 브라우저는 데스크톱 알림을 지원하지 않습니다.';return;}
   const asked=scope,permission=Notification.permission==='granted'?'granted':await Notification.requestPermission();
   if(asked!==scope)return;
   if(permission!=='granted'){paint(false);status.textContent='주소창 왼쪽 버튼에서 이 사이트의 알림을 허용해야 사용할 수 있습니다.';return;}
   if(!save({...load(),on:true})){paint(false);status.textContent='브라우저 저장 공간을 확인해주세요.';return;}
   paint(true);show('LIVE 시작 알림',{body:'방송이 시작되면 이렇게 알려 드려요.',icon:'assets/glowme/icon-192.png',tag:'fromm-viewer-sample',renotify:true,silent:true});
   status.textContent='알림을 켰습니다. 방금 화면에 알림이 안 떴다면 컴퓨터 설정에서 Chrome 알림을 허용해 주세요.';
  });
  return true;
 }
 window.FrommLiveAlert=Object.freeze({sync,open});
 if(!mount()){const watch=new MutationObserver(()=>{if(mount())watch.disconnect();});watch.observe(document.body,{childList:true});}
})();
