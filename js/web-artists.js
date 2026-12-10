/* Public member names only: no birthdays or other profile data.
   Names are UI identities, never API IDs. Unknown authors remain selectable. */
(() => {
 const normalize=value=>String(value||'').normalize('NFKC').toLowerCase().replace(/[\s_\-︎️]/g,'');
 const groups=[
  {names:['fromis_9','프로미스나인'],members:[
   ['송하영','SONG HA YOUNG','SONG HAYOUNG','하영'],
   ['박지원','PARK JI WON','PARK JIWON','지원'],
   ['이채영','LEE CHAE YOUNG','LEE CHAEYOUNG','채영'],
   ['이나경','LEE NA GYUNG','LEE NAGYUNG','LEE NA KYUNG','나경'],
   ['백지헌','BAEK JI HEON','BAEK JIHEON','지헌','헌이']]},
  {names:['OH MY GIRL','오마이걸'],members:[
   ['효정','HYOJUNG','최효정','쩡이 💙'],['미미','MIMI','김미현','친절한 곰돌씨'],
   ['유아','YOOA','유시아','😗'],['승희','SEUNGHEE','현승희','승희클라미'],
   ['유빈','YUBIN','BINNIE','비니','배유빈'],['아린','ARIN','최예원']]}
 ].map(group=>({...group,members:group.members.map(([name,...aliases])=>({key:'artist:'+normalize(name),name,aliases:[name,...aliases].map(normalize)}))}));
 const roster=group=>groups.find(g=>g.names.some(name=>normalize(name)===normalize(group)))?.members||[];
 const find=(name,group)=> (group?roster(group):groups.flatMap(g=>g.members)).find(m=>m.aliases.includes(normalize(name)));
 const compare=(a,b)=>String(a||'').localeCompare(String(b||''),'ko');
 window.FrommArtists=Object.freeze({roster,find,compare,normalize,group(name){return groups.find(g=>g.members.some(m=>m.aliases.includes(normalize(name))))?.names[0]||'';}});

 /* Per-account artist order. OFF (default) sorts by name (가나다순); ON keeps
    the account's own order of subscribed rooms. Only room IDs are stored. */
 const KEY='fromm.artistOrder.v1:';
 const roomId=room=>String(room?.hostChatRoomId||room?.id||'');
 const roomName=room=>String(room?.host?.nick||room?.host?.defaultNameOverseas?.ko||room?.chatRoomName||'').trim();
 const account=()=>{try{return currentAccountScope();}catch{return'';}};
 const read=scope=>{
  if(!scope)return{custom:false,order:[]};
  try{const saved=JSON.parse(localStorage.getItem(KEY+scope)||'null');
   return{custom:saved?.custom===true,order:Array.isArray(saved?.order)?saved.order.map(String).filter(Boolean):[]};}catch{return{custom:false,order:[]};}
 };
 const write=(scope,value)=>{
  if(!scope)return;
  try{localStorage.setItem(KEY+scope,JSON.stringify({custom:!!value.custom,order:[...new Set(value.order.map(String))]}));}catch{}
  window.dispatchEvent(new CustomEvent('fromm-artist-order-change',{detail:{account:scope}}));
 };
 const byName=(a,b)=>compare(a.name,b.name)||a.id.localeCompare(b.id);
 // Sorts {id,name} entries. Custom: saved order first, then unseen entries by name.
 function arrange(entries,scope=account()){
  const list=[...entries].sort(byName),{custom,order}=read(scope);
  if(!custom)return list;
  const rank=new Map(order.map((id,index)=>[id,index]));
  return list.sort((a,b)=>(rank.has(a.id)?rank.get(a.id):Infinity)-(rank.has(b.id)?rank.get(b.id):Infinity)||byName(a,b));
 }
 function sortRooms(rooms,scope=account()){
  const entries=(Array.isArray(rooms)?rooms:[]).map((room,index)=>({id:roomId(room)||'index:'+index,name:roomName(room),room}));
  return arrange(entries,scope).map(entry=>entry.room);
 }
 // Rank channel member names by the subscribed room that names the same artist.
 function rankNames(names,rooms,group='',scope=account()){
  const ordered=sortRooms(rooms,scope),keys=ordered.map(room=>{
   const candidates=[room?.host?.nick,room?.host?.defaultNameOverseas?.ko,room?.chatRoomName].filter(Boolean);
   return{names:new Set(candidates.map(normalize)),keys:new Set(candidates.map(name=>find(name,group)?.key).filter(Boolean))};
  });
  const rankOf=name=>{const n=normalize(name),k=find(name,group)?.key;const i=keys.findIndex(entry=>entry.names.has(n)||!!k&&entry.keys.has(k));return i<0?Infinity:i;};
  const custom=read(scope).custom;
  return [...names].sort((a,b)=>(custom?rankOf(a)-rankOf(b):0)||compare(a,b));
 }
 window.FrommArtistOrder=Object.freeze({
  roomId,roomName,arrange,sortRooms,rankNames,
  custom:(scope=account())=>read(scope).custom,
  order:(scope=account())=>read(scope).order,
  setCustom(enabled,rooms,scope=account()){
   const saved=read(scope);
   // The first switch to ON starts from the current name order; OFF keeps the saved order for later.
   const order=saved.order.length?saved.order:(Array.isArray(rooms)?rooms:[]).map(room=>({id:roomId(room),name:roomName(room)})).filter(entry=>entry.id).sort(byName).map(entry=>entry.id);
   write(scope,{custom:!!enabled,order});
  },
  setOrder(ids,scope=account()){write(scope,{custom:true,order:ids});}
 });
 window.addEventListener('storage',event=>{if(event.key?.startsWith(KEY))window.dispatchEvent(new CustomEvent('fromm-artist-order-change',{detail:{account:event.key.slice(KEY.length)}}));});
})();
