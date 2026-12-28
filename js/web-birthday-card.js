/* PC: the birthday card an artist sends, as a pink card in the conversation that opens (the official app has the same one).
 * Nobody has seen a filled `birthdayCard` field yet (it was null in every message, 2026-12-10), so its parts are looked
 * for by their usual names, and what is not found is left out or said to be missing. The messages themselves stay as they are. */
(() => {
 'use strict';
 const URLISH=/^(https?:)?\/\//i,ID=/^[\w-]{16,}$|^\d+$/,DATE=/^\d{4}-\d\d-\d\d/;
 const TEXT=['content','contents','message','text','letter','body','cardcontent','cardmessage','cardtext','description','comment'];
 const TO=/^(to|receiver|recipient|fan|user)(_?(name|nick|nickname))?$/i,FROM=/^(from|sender|host|star|artist|arti)(_?(name|nick|nickname))?$/i;
 const words=value=>typeof value==='string'&&value.trim()&&!URLISH.test(value.trim())?value.trim():'';
 const named=value=>{const name=words(typeof value==='object'&&value?value.nick||value.nickname||value.name:value);return name&&name.length<=80&&!ID.test(name)&&!DATE.test(name)?name:'';};
 // Every [name, value] in it, the outer ones first.
 function parts(value){
  const all=[];let level=[value];
  for(let depth=0;depth<4&&level.length;depth++){const next=[];for(const item of level)if(item&&typeof item==='object')for(const [name,inner] of Object.entries(item)){all.push([name,inner]);next.push(inner);}level=next;}
  return all;
 }
 const filled=value=>value===true||typeof value==='number'&&value!==0||typeof value==='string'&&!!value.trim();
 // The card of a message, or null. An empty one (null, {}, only empty fields) is none.
 function of(m){
  if(!viewerDesktop.matches||!m||typeof m!=='object')return null;
  let raw=m.birthdayCard;
  if(typeof raw==='string'&&/^\s*[{[]/.test(raw))try{raw=JSON.parse(raw);}catch{}
  const all=parts(raw),typed=/birth/i.test(String(m.type||''));
  if(!typed&&!filled(raw)&&!all.some(([,value])=>filled(value)))return null;
  const person=test=>all.map(([name,value])=>test.test(name)?named(value):'').find(Boolean)||'';
  const to=person(TO)||window.FrommFanNick?.nick()||'',from=person(FROM)||state.room?.host?.nick||state.room?.chatRoomName||'아티스트',said=messageText(m).trim();
  let text=typeof raw==='string'&&!ID.test(raw.trim())?words(raw):'';
  for(const name of TEXT)text||=all.map(([key,value])=>key.toLowerCase()===name?words(value):'').find(value=>value&&!ID.test(value))||'';
  text||=all.map(([,value])=>words(value)).filter(value=>/[^\x21-\x7e]/.test(value)&&!DATE.test(value)&&value!==to&&value!==from).sort((a,b)=>b.length-a.length)[0]||'';
  if(to)text=text.split('@@@').join(to);
  return {text:text||said,to,from,also:text&&said&&said!==text?said:''};
 }

 const icon=(path,size,width=2)=>`<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${path}"/></svg>`;
 const picture='<svg class="birthday-picture" viewBox="0 0 240 155" fill="none" aria-hidden="true" focusable="false"><path d="M120 92C92 70 76 52 76 31c0-16 12-26 25-26 8 0 15 4 19 12 4-8 11-12 19-12 13 0 25 10 25 26 0 21-16 39-44 61z" fill="#ac1035"/><path d="M120 90l-9 10h18z" fill="#ac1035"/><path d="M120 100c-12 18 18 24 8 55" stroke="#ac1035" stroke-width="3"/><circle cx="61" cy="5" r="4.500" fill="#fff"/><circle cx="174" cy="112" r="4.500" fill="#fff"/><path d="m186 0 11 11m0-11-11 11M50 94l11 11m0-11-11 11" stroke="#fff" stroke-width="3" stroke-linecap="round"/></svg>';
 const mail='<svg viewBox="0 0 22 18" width="22" height="18" aria-hidden="true" focusable="false"><rect x="1" y="1" width="20" height="16" rx="3" fill="#fff" stroke="#e0315d" stroke-width="1.600"/><path d="M11 13.500C7.600 11 6 9.300 6 7.400 6 5.900 7.100 5 8.400 5c1.100 0 2 .6 2.600 1.500C11.600 5.600 12.500 5 13.600 5 14.900 5 16 5.900 16 7.400c0 1.900-1.600 3.600-5 6.100z" fill="#e0315d"/></svg>';
 const markup=card=>`<div class="birthday-card"><div class="birthday-top">${picture}</div><div class="birthday-words"><b>${mail}생일 카드가 도착했어요.</b><span>${card.to?esc(card.to)+' 에게 ':''}특별한 카드를 보냈어요.</span></div><button type="button" class="birthday-open" aria-haspopup="dialog">카드 열기${icon('m9 18 6-6-6-6',18)}</button></div>${card.also?`<div class="text">${esc(card.also)}</div>`:''}`;

 let dialog=null;
 function open(m){
  const card=of(m);if(!card)return;
  if(!dialog){
   dialog=document.createElement('dialog');dialog.id='birthdayCardDialog';dialog.setAttribute('aria-labelledby','birthdayCardTitle');document.body.append(dialog);
   dialog.addEventListener('click',event=>{if(event.target===dialog||event.target.closest('.birthday-close'))dialog.close();});
  }
  const day=new Date(m.createdAt),face=normalizeMediaUrl(state.room?.host?.profileUrlThumbnail||state.room?.host?.profileUrl||'');
  dialog.innerHTML=`<div class="birthday-sheet"><header><h2 id="birthdayCardTitle">생일 카드</h2><button type="button" class="birthday-close" aria-label="닫기">${icon('M6 6l12 12M18 6 6 18',20)}</button></header>
   <p class="birthday-from">${face?`<img src="${esc(face)}" alt="">`:''}${esc(card.from)}님이 보냈어요.</p>
   ${Number.isNaN(day.getTime())?'':`<p class="birthday-day">${icon('M21 3 10.500 13.500M21 3l-6.500 18-4-7.500L3 9.500z',18,1.8)}${day.getMonth()+1}월 ${day.getDate()}일</p>`}
   <div class="birthday-paper">${picture}${card.to?`<p class="birthday-to">To. ${esc(card.to)}</p>`:''}<p class="birthday-text">${card.text?esc(card.text):'카드 글을 여기서는 읽지 못했어요. Fromm 앱에서 확인해 주세요.'}</p><p class="birthday-sign">From. ${esc(card.from)}</p></div></div>`;
  const img=dialog.querySelector('.birthday-from img');if(img)img.onerror=()=>img.remove();
  dialog.showModal();dialog.scrollTop=0;
 }
 document.querySelector('#timeline')?.addEventListener('click',event=>{
  const id=event.target.closest?.('.birthday-open')?.closest('.msg')?.dataset.messageId;if(!id)return;
  const m=(state.chatMessages||[]).find(item=>messageStableKey(item)===id);if(m)open(m);
 });
 window.FrommBirthdayCard=Object.freeze({of,markup});
})();
