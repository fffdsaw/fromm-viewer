'use strict';
// Startup timing and the early room list request (2026-12-03).
// 1) Records when each startup step happens, which work froze the page and which
//    files were slow, so a slow first entry can be traced: run FrommStartup() in
//    the console. Records times, counts and file names only: no tokens, IDs,
//    query strings, request bodies or chat content.
// 2) With a saved, unexpired login, asks for the room list before the rest of the
//    page loads. index.html uses that answer only when the URL and login match,
//    and asks again on its own when this request fails.
(function(){
 if(window.FrommStartup)return;
 const now=()=>Math.round(performance.now());
 const marks=new Map(),stalls=[],STALL_LIMIT=300,WATCH_MS=60000;
 let lcp=0;
 function mark(name){
  if(marks.has(name))return;
  marks.set(name,now());
  try{performance.mark('fromm:'+name);}catch{}
 }
 mark('script');

 // Work that froze the page for more than 50ms. Long animation frames name the
 // script file; older browsers only report the length.
 const watching=()=>performance.now()<WATCH_MS;
 // Same-site files by name; other sites by host plus the letters-only parts of the
 // path (IDs, numbers, file names and query strings are left out).
 const file=url=>{
  try{let u=new URL(url,location.href);
   if(u.origin===location.origin&&u.pathname.endsWith('/__fromm_proxy'))u=new URL(u.searchParams.get('url')||'');
   if(u.origin===location.origin)return u.pathname.split('/').pop()||'index.html';
   return [u.hostname,...u.pathname.split('/').filter(part=>/^[a-zA-Z]+$/.test(part))].slice(0,4).join('/');
  }catch{return '';}
 };
 try{
  const types=PerformanceObserver.supportedEntryTypes||[];
  if(types.includes('long-animation-frame'))new PerformanceObserver(list=>{
   for(const e of list.getEntries()){
    if(!watching()||stalls.length>=STALL_LIMIT)continue;
    const blocking=e.blockingDuration??Math.max(0,e.duration-50);
    const files={};
    for(const s of e.scripts||[]){const name=file(s.sourceURL)||s.invoker||'';if(name)files[name]=(files[name]||0)+s.duration;}
    stalls.push({at:Math.round(e.startTime),ms:Math.round(e.duration),blocking:Math.round(blocking),files});
   }
  }).observe({type:'long-animation-frame',buffered:true});
  else if(types.includes('longtask'))new PerformanceObserver(list=>{
   for(const e of list.getEntries())if(watching()&&stalls.length<STALL_LIMIT)stalls.push({at:Math.round(e.startTime),ms:Math.round(e.duration),blocking:Math.max(0,Math.round(e.duration-50)),files:{}});
  }).observe({type:'longtask',buffered:true});
  if(types.includes('largest-contentful-paint'))new PerformanceObserver(list=>{
   for(const e of list.getEntries())if(watching())lcp=Math.round(e.startTime);
  }).observe({type:'largest-contentful-paint',buffered:true});
 }catch{}

 // Steps seen from the page itself, so index.html needs only a few explicit marks.
 const root=document.documentElement;
 const rootWatch=new MutationObserver(()=>{
  if(root.classList.contains('glass-light'))mark('glass');
  if(!root.classList.contains('auth-pending'))mark(root.classList.contains('login-screen')?'login-form':'screen');
 });
 rootWatch.observe(root,{attributes:true,attributeFilter:['class']});
 const CONTENT='.chat-message-frame,.card,.thumb';
 const contentWatch=new MutationObserver(()=>{
  const timeline=document.getElementById('timeline');
  if(timeline&&!root.classList.contains('auth-pending')&&!root.classList.contains('login-screen')&&timeline.querySelector(CONTENT)){mark('content');contentWatch.disconnect();}
 });
 contentWatch.observe(root,{childList:true,subtree:true});
 setTimeout(()=>{contentWatch.disconnect();rootWatch.disconnect();},WATCH_MS);
 document.addEventListener('DOMContentLoaded',()=>mark('dom-ready'),{once:true});
 window.addEventListener('load',()=>mark('load'),{once:true});

 // Early room list request. Same keys, expiry rule and request as index.html.
 let early=null;
 try{
  const get=key=>localStorage.getItem(key)||'';
  const token=get('fromm_local_access_token_v1')||get('fromm_access_token');
  const uuid=get('fromm_local_device_id_v1')||get('fromm_device_id');
  let expiry=Number(get('fromm_token_expiry'));
  expiry=Number.isFinite(expiry)&&expiry>0?(expiry<10_000_000_000?expiry*1000:expiry):0;
  if(token&&uuid&&!(expiry&&expiry<=Date.now())){
   const url='https://api.frommyarti.com/v2/chat/fanFriendAndChatRooms';
   const local=['127.0.0.1','localhost','::1'].includes(location.hostname);
   mark('rooms-request');
   const response=fetch(local?location.origin+'/__fromm_proxy?url='+encodeURIComponent(url):url,{
    method:'GET',headers:{Authorization:token,uuid,Accept:'application/json'},cache:'no-store'
   });
   response.catch(()=>{});
   early={url,token,uuid,at:now(),response};
  }
 }catch{}
 // Hands the early answer over once, only for the same URL and login, within 30s.
 function takeRooms(url,token,uuid){
  if(!early||early.url!==url)return null;
  const request=early;early=null;
  if(request.token!==token||request.uuid!==uuid||now()-request.at>30000)return null;
  return request.response;
 }

 const STEPS=[
  ['html','페이지 파일 받음'],['fcp','첫 화면 그림'],['rooms-request','채팅방 목록 요청 시작'],
  ['rooms-cache','저장해 둔 채팅방 목록 표시'],['screen','로그인 확인 · 화면 열림'],['login-form','로그인 화면 표시'],
  ['dom-ready','페이지 구조 준비'],['rooms-response','채팅방 목록 받음'],['room','아티스트 선택'],
  ['content','대화·사진 처음 보임'],['glass','유리 효과 켜짐'],['lcp','가장 큰 화면 요소 그림'],['load','페이지 다 불러옴']
 ];
 const seconds=ms=>(ms/1000).toFixed(2)+'초';
 function data(){
  const nav=performance.getEntriesByType('navigation')[0];
  const paint=performance.getEntriesByName('first-contentful-paint')[0];
  const steps={...Object.fromEntries(marks)};
  delete steps.script;
  if(nav?.responseEnd)steps.html=Math.round(nav.responseEnd);
  if(paint)steps.fcp=Math.round(paint.startTime);
  if(lcp)steps.lcp=lcp;
  const byFile={};
  for(const s of stalls)for(const [name,ms] of Object.entries(s.files))byFile[name]=(byFile[name]||0)+ms;
  const longest=stalls.reduce((a,b)=>b.ms>(a?.ms||0)?b:a,null);
  const slowFiles=performance.getEntriesByType('resource')
   .filter(e=>e.startTime<WATCH_MS)
   .map(e=>({file:file(e.name),start:Math.round(e.startTime),ms:Math.round(e.duration)}))
   .filter(e=>e.file).sort((a,b)=>b.ms-a.ms).slice(0,6);
  return {
   steps,
   stalls:{count:stalls.length,totalMs:stalls.reduce((s,e)=>s+e.ms,0),blockingMs:stalls.reduce((s,e)=>s+e.blocking,0),
    longest:longest?{ms:longest.ms,at:longest.at}:null,
    byFile:Object.entries(byFile).map(([file,ms])=>({file,ms:Math.round(ms)})).sort((a,b)=>b.ms-a.ms).slice(0,6)},
   slowFiles
  };
 }
 function report(){
  const d=data(),lines=['Fromm Viewer 시작 기록 (페이지를 연 순간부터)'];
  const order=STEPS.filter(([key])=>Number.isFinite(d.steps[key])).sort((a,b)=>d.steps[a[0]]-d.steps[b[0]]);
  for(const [key,label] of order)lines.push('  '+seconds(d.steps[key]).padStart(7)+'  '+label);
  const s=d.stalls;
  lines.push(s.count?`화면 멈춤(0.05초 넘게 걸린 작업): ${s.count}번 · 합계 ${seconds(s.totalMs)} · 가장 긴 것 ${seconds(s.longest.ms)}(${seconds(s.longest.at)} 시점)`:'화면 멈춤(0.05초 넘게 걸린 작업): 없음');
  if(s.byFile.length)lines.push('  멈춤을 만든 파일: '+s.byFile.map(e=>`${e.file} ${seconds(e.ms)}`).join(' · '));
  if(d.slowFiles.length)lines.push('오래 걸린 파일 받기: '+d.slowFiles.map(e=>`${e.file} ${seconds(e.ms)}(${seconds(e.start)} 시작)`).join(' · '));
  return lines.join('\n');
 }
 const api=()=>{const text=report();console.log(text);return data();};
 api.mark=mark;api.data=data;api.report=report;api.takeRooms=takeRooms;
 window.FrommStartup=Object.freeze(api);
})();
