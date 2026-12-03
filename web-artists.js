/* Public profile dates: fromis9.fanpla.jp/news/2/ and sonymusic.co.jp/artist/ohmygirl/profile/.
   Names are UI identities, never API IDs. Unknown authors remain selectable. */
(() => {
 const normalize=value=>String(value||'').normalize('NFKC').toLowerCase().replace(/[\s_\-︎️]/g,'');
 // [name, birthday, identifying names, given/stage names shared with idols in other groups].
 // A shared name maps to a member only inside a known roster (a channel or a group named on the room).
 const groups=[
  {names:['fromis_9','프로미스나인'],members:[
   ['송하영','1997-09-29',['SONG HA YOUNG','SONG HAYOUNG'],['하영']],
   ['박지원','1998-03-20',['PARK JI WON','PARK JIWON'],['지원']],
   ['이채영','2000-05-14',['LEE CHAE YOUNG','LEE CHAEYOUNG'],['채영']],
   ['이나경','2000-06-01',['LEE NA GYUNG','LEE NAGYUNG','LEE NA KYUNG'],['나경']],
   ['백지헌','2003-04-17',['BAEK JI HEON','BAEK JIHEON','헌이'],['지헌']]]},
  {names:['OH MY GIRL','오마이걸'],members:[
   ['효정','1994-07-28',['최효정','쩡이 💙'],['효정','HYOJUNG']],['미미','1995-05-01',['김미현','친절한 곰돌씨'],['미미','MIMI']],
   ['유아','1995-09-17',['유시아','😗'],['유아','YOOA']],['승희','1996-01-25',['현승희','승희클라미'],['승희','SEUNGHEE']],
   ['유빈','1997-09-09',['배유빈'],['유빈','YUBIN','BINNIE','비니']],['아린','1999-06-18',['최예원'],['아린','ARIN']]]}
 ].map(group=>({...group,members:group.members.map(([name,birthday,full,shared])=>{
  const given=shared.map(normalize),aliases=[...new Set([name,...full,...shared].map(normalize))];
  return {key:'artist:'+normalize(name),name,birthday,group:group.names[0],aliases,distinct:aliases.filter(alias=>!given.includes(alias))};
 })}));
 const members=groups.flatMap(g=>g.members);
 const roster=group=>groups.find(g=>g.names.some(name=>normalize(name)===normalize(group)))?.members||[];
 const find=(name,group)=> (group?roster(group):members).find(m=>m.aliases.includes(normalize(name)));
 // Subscribed rooms carry no group ID. Return a member only for unambiguous evidence:
 // one roster named in the room/channel text, or else a full name/personal nickname
 // that exactly one member owns. Conflicting names or rosters return undefined.
 const identify=(names,hints=[])=>{
  const texts=[...names,...hints].map(normalize).filter(Boolean);
  const hinted=groups.filter(g=>g.names.some(name=>texts.some(text=>text.includes(normalize(name)))));
  if(hinted.length>1)return undefined;
  const found=new Set();
  for(const name of names.map(normalize).filter(Boolean))for(const m of hinted.length?hinted[0].members:members)if((hinted.length?m.aliases:m.distinct).includes(name))found.add(m);
  return found.size===1?[...found][0]:undefined;
 };
 const compare=(a,b)=>(find(a)?.birthday||'9999').localeCompare(find(b)?.birthday||'9999')||a.localeCompare(b,'ko');
 window.FrommArtists=Object.freeze({roster,find,identify,compare,normalize,group(name){return groups.find(g=>g.members.some(m=>m.aliases.includes(normalize(name))))?.names[0]||'';}});
})();
