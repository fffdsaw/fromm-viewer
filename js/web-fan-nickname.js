/* PC: the fan's own nickname in the artist's messages (user report 2026-12-22).
 * The server does not write it into the text. It marks the message (`hasNick`: the nickname goes in front) or leaves
 * `@@@` where it belongs, and the official app fills it in. Only what is shown, searched and announced changes here:
 * the message objects, as received and as saved on this device, stay as they are.
 *
 * The nickname belongs to one chat room: from the room list when it has one, otherwise from the room's details, which
 * web-conversation.js asks for anyway (the sending rules). It is kept with that room's saved conversation, so the first
 * drawing after a reload has it. room.host.nick is the artist's name, never this one. */
(()=>{
 'use strict';
 const known=new Map();
 const clean=value=>typeof value==='string'&&value.trim()&&value.trim().length<=80?value.trim():'';
 const key=room=>JSON.stringify([currentAccountScope(),String(room?.hostChatRoomId||room?.id||'')]);
 const nick=(room=state.room)=>room?clean(room.nick)||clean(room.fanChatRoom?.nick)||known.get(key(room))||'':'';
 const front=m=>m.hasNick===true||m.hasNick===1||m.hasNick==='true';
 const wanted=m=>!!m&&typeof m==='object'&&isArtist(m)&&normType(m.type)==='text'&&(front(m)||String(m.content??'').includes('@@@'));
 function text(m,room=state.room){
  const original=String(m?.content??'');
  if(!viewerDesktop.matches||!wanted(m))return original;
  const name=nick(room);
  if(!name)return original;
  if(original.includes('@@@'))return original.split('@@@').join(name);
  return original.startsWith(name)?original:name+original;
 }
 // The name came after the messages were drawn: their text is filled in, and the page stays where the reader is.
 function refresh(){
  const timeline=document.querySelector('#timeline');
  if(state.filter!=='all'||!timeline)return;
  const rows=[...timeline.querySelectorAll(':scope>.msg.star')];
  if(!rows.length)return;
  const messages=new Map((state.infiniteList||[]).filter(wanted).map(m=>[messageStableKey(m),m]));
  const gap=document.documentElement.scrollHeight-scrollY-innerHeight,all=timeline.querySelectorAll(':scope>.msg');
  const anchor=[...all].find(row=>row.getBoundingClientRect().bottom>chatHeaderInset()+8),top=anchor?.getBoundingClientRect().top;
  let changed=false;
  for(const row of rows){
   const m=messages.get(row.dataset.messageId),shown=m&&row.querySelector('.bubble>.text');
   if(!shown||shown.textContent===text(m))continue;
   shown.innerHTML=highlightText(text(m),state.chatQuery);changed=true;
  }
  if(!changed)return;
  const by=gap<100?document.documentElement.scrollHeight-scrollY-innerHeight-gap:anchor.getBoundingClientRect().top-top;
  if(Math.abs(by)>.5)scrollBy({top:by,behavior:'instant'});
 }
 function set(room,value){
  const name=clean(value);
  if(!room||!name||known.get(key(room))===name)return false;
  known.set(key(room),name);
  if(room===state.room)refresh();
  return true;
 }
 window.FrommFanNick=Object.freeze({
  text,nick,set,
  // The answer of /v2/chat/fanChatRooms/{id}. True when it brought a name not known yet.
  learn(room,payload){
   const data=payload?.data??payload?.result??payload;
   return set(room,[data?.chatRoom,data?.fanChatRoom,data].map(value=>clean(value?.nick)).find(Boolean));
  },
 });
})();
