/* PC: with no artist open, the middle of the page is the list of artists to pick from. */
(()=>{
 'use strict';
 const pc=matchMedia('(min-width:701px) and (hover:hover) and (pointer:fine)');
 const kinds=['all','media','image','video','sound'];
 const timeline=()=>document.querySelector('#timeline');
 const make=(tag,className,text)=>{const el=document.createElement(tag);if(className)el.className=className;if(text!=null)el.textContent=text;return el;};
 const hostOf=room=>String(room?.hostChatRoomId||'');
 const nameOf=(room,i)=>room?.host?.nick||room?.host?.defaultNameOverseas?.ko||room?.chatRoomName||`채팅방 ${i+1}`;
 const available=()=>pc.matches&&!state.room&&state.rooms.length>0&&kinds.includes(state.filter);

 function open(host){
  // The list may have been refreshed since these cards were drawn: look the artist up again.
  const index=state.rooms.findIndex(room=>hostOf(room)===host),button=document.querySelectorAll('#rooms .room')[index];
  if(index>=0&&button)selectRoom(index,button);
 }
 function avatar(room,name){
  const box=make('span','artist-pick-photo'),letter=make('span','',name[0]||'F');box.append(letter);
  const url=normalizeMediaUrl(room?.host?.profileUrlThumbnail||room?.host?.profileUrl||room?.host?.defaultProfileUrl||'');
  if(!url)return box;
  // The same request as the sidebar photo, so it comes from the browser's cache.
  const img=new Image();img.alt='';img.decoding='async';
  if(window.frommMediaCors?.()){img.crossOrigin='anonymous';img.dataset.mediaCors='';}
  img.onerror=()=>img.remove();img.src=url;box.append(img);return box;
 }
 function paintCount(card){
  const n=window.FrommUnread?.getCount(card.dataset.host)||0,text=n>=100?'새 대화 99개 이상':n?`새 대화 ${n}개`:'새 대화 없음',line=card.querySelector('.artist-pick-count');
  if(line.textContent!==text)line.textContent=text;
  card.classList.toggle('has-new',n>0);
 }
 function render(target){
  if(!available())return false;
  target.className='timeline';
  // A saved artist is about to open once the account is known: no list for that moment.
  if(window.FrommConversation?.resuming){target.innerHTML='<div class="empty stable-loading-slot">불러오는 중…</div>';return true;}
  const first=!target.querySelector('.artist-picker'),box=make('section','artist-picker'),title=make('h1','','누구의 대화를 볼까요?');
  title.id='artistPickerTitle';box.setAttribute('aria-labelledby',title.id);
  // The class name keeps this line in each theme's quiet text color.
  box.append(title,make('p','artist-select-prompt','고르고 나면 마우스를 화면 왼쪽 끝에 대서 바꿀 수 있어요.'));
  const list=make('div','artist-pick-list');
  state.rooms.forEach((room,i)=>{
   const name=nameOf(room,i),card=make('button','artist-pick');
   card.type='button';card.dataset.host=hostOf(room);card.onclick=()=>open(card.dataset.host);
   card.append(avatar(room,name),make('b','',name),make('span','artist-pick-count'));
   paintCount(card);list.append(card);
  });
  box.append(list);target.replaceChildren(box);
  // The page may still be where the last conversation was being read.
  if(first)scrollTo({top:0,behavior:'instant'});
  return true;
 }
 // Called at the start of every page render, and by the unread counter.
 function sync(){document.documentElement.classList.toggle('picking-artist',available());}
 function counts(){timeline()?.querySelectorAll('.artist-pick').forEach(paintCount);}
 function refresh(){if(!state.room&&kinds.includes(state.filter)&&(available()||timeline()?.querySelector('.artist-picker')))window.render();}

 // The account check began or ended (js/web-conversation.js sync, which every page render calls): only this list changes.
 // A whole page render here would ask for the check again, without end when it fails.
 function settle(){const target=timeline();if(target&&available()&&!target.querySelector(window.FrommConversation?.resuming?'.stable-loading-slot':'.artist-picker'))render(target);}

 pc.addEventListener('change',refresh);
 window.FrommArtistPicker=Object.freeze({render,sync,counts,refresh,settle});
 // The saved artist list may have been drawn before this file was here.
 refresh();
})();
