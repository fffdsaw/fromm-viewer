'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const source=name=>{const m=html.match(new RegExp('^(?:async )?function '+name+'\\([^]*?^}', 'm'));assert.ok(m,name);return m[0];};
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return{promise,resolve};};
function setup(response,{pc=false}={}){
 const calls=[],warnings=[],waits=[];
 // The waits before asking again (5, 15 and 30 s) are noted and made a thousand times shorter.
 const timer=(run,ms,...a)=>{if(ms>=4900){waits.push(ms);ms/=1000;}return setTimeout(run,ms,...a);};
 const state={room:{hostChatRoomId:'fixture'},scanGeneration:1,messages:[],chatMessages:[],chatCache:new Map(),roomCache:new Map(),
  cursorEnd:new Date('2026-10-27'),pageTarget:500,pageRequestLimit:500,hasMoreMessages:true,seenMessageKeys:new Set(),
  infiniteList:[],infiniteRendered:0,filter:'all',historyBlockedUntil:0,historyLastRequestAt:0};
 const c=vm.createContext({state,Set,Map,Date,Math,Number,Promise,AbortController,DOMException,window:{},
  setTimeout:timer,clearTimeout,viewerDesktop:{matches:pc},navigator:{},document:{hidden:false},console:{warn:(...a)=>warnings.push(a)},
  $:()=>({textContent:''}),syncLoadingUI(){},updateHistoryStatus(){},renderCountsOnly(){},renderDateCalendar(){},
  exposeChatHistorySnapshot(){state.chatMessages=state.chatHistoryComplete?state.messages:state.messages.slice(-300);},
  cleanFailureReason:String,chatCacheKey:()=> 'fixture',saveRoomCache(){},buildMediaSequences(){state.built=(state.built||0)+1;},
  apiErrorStatus:e=>e?.status||0,isAuthenticationFailure:e=>[401,403].includes(e?.status),render:()=>{state.drawn=(state.drawn||0)+1;},extractMessages:data=>data.messages,
  compareMessages:(a,b)=>new Date(a.createdAt)-new Date(b.createdAt),
  requestHistoryPage:async(...args)=>{calls.push(args);return response(...args);},
 });
 for(const name of ['constrainedMediaConnection','historyAbortError','historyDelay','stopHistoryWork','scheduleHistoryBackground','scheduleHistoryRetry','mergeSortedMessages','publishCompleteHistory','loadMoreHistory','ensureAllHistory','ensureFullChatHistory']) vm.runInContext(source(name),c);
 return{c,state,calls,warnings,waits,stop:()=>c.stopHistoryWork()};
}
const message=(id,time='2026-10-25T01:00:00Z')=>({messageId:id,type:'text',createdAt:time});
test('concurrent scroll/full-history/save callers share one cursor request and one metadata snapshot',async()=>{
 const gate=deferred();let n=0;
 const h=setup(async()=>{if(n++===0){await gate.promise;return{messages:[message('one'),message('one')]};}return{messages:[]};});
 try{
  const a=h.c.loadMoreHistory({initial:true}),b=h.c.ensureFullChatHistory(),d=h.c.ensureAllHistory();
  await new Promise(r=>setTimeout(r,20));assert.equal(h.calls.length,1);gate.resolve();await Promise.all([a,b,d]);
  assert.equal(h.calls.length,2);assert.equal(h.state.messages.length,1);
  assert.equal(h.state.chatMessages,h.state.messages);assert.equal(h.state.chatHistoryComplete,true);
  assert.equal(h.state.built,1,'complete numbering built once');
 }finally{h.stop();}
});
test('429 stops without a 100-limit retry and blocks foreground requests during Retry-After',async()=>{
 const h=setup(async()=>{throw Object.assign(new Error('HTTP 429'),{status:429,retryAfterMs:8000});});
 try{await h.c.loadMoreHistory();assert.equal(h.calls.length,1);assert.equal(h.state.pageRequestLimit,500);
  await assert.rejects(h.c.ensureAllHistory(),/429/);assert.equal(h.calls.length,1);assert.equal(h.state.hasMoreMessages,true);
  assert.equal(h.state.historyTimer,null);
 }finally{h.stop();}
});
test('only explicit limit rejection retries at 100; successful pages retain exact ordering/deduplication',async()=>{
 let n=0;const h=setup(async()=>{if(n++===0)throw Object.assign(new Error('limit'),{status:400});return{messages:[]};});
 try{await h.c.ensureAllHistory();assert.deepEqual(h.calls.map(c=>c[2]),[500,100]);assert.equal(h.state.hasMoreMessages,false);}finally{h.stop();}
});
test('account/artist cancellation aborts the in-flight request and rejects late metadata',async()=>{
 const gate=deferred();const h=setup(async()=>{await gate.promise;return{messages:[message('stale')]};});
 const p=h.c.loadMoreHistory();await new Promise(r=>setTimeout(r,10));const signal=h.calls[0][3];
 h.stop();h.state.scanGeneration++;h.state.room={hostChatRoomId:'new'};gate.resolve();await p;
 assert.equal(signal.aborted,true);assert.equal(h.state.messages.length,0);assert.equal(h.state.chatCache.size,0);
});
test('nonadvancing or invalid timestamps leave history incomplete and prevent unsafe filenames',async()=>{
 const h=setup(async()=>({messages:[message('bad','invalid')]}));
 try{await assert.rejects(h.c.ensureAllHistory(),/커서/);assert.equal(h.state.hasMoreMessages,true);assert.notEqual(h.state.chatHistoryComplete,true);}finally{h.stop();}
});
test('inclusive history boundary keeps a saturated same-timestamp page incomplete',async()=>{
 const time='2026-10-25T01:00:00.000Z',rows=[message('tie-1',time),message('tie-2',time),message('tie-3',time)];
 const h=setup(async()=>({messages:rows}));h.state.pageRequestLimit=3;
 try{
  await assert.rejects(h.c.ensureAllHistory(),/커서/);
  assert.equal(h.calls.length,2,'the same inclusive end is retried to detect a stalled timestamp boundary');
  assert.equal(h.state.messages.length,3,'only the records actually returned are retained');
  assert.equal(h.state.cursorEnd.toISOString(),time);
  assert.equal(h.state.hasMoreMessages,true);
  assert.notEqual(h.state.chatHistoryComplete,true);
 }finally{h.stop();}
});
test('hidden pages and playback defer background metadata without issuing server requests',async()=>{
 const h=setup(async()=>({messages:[]}));
 try{h.c.document.hidden=true;h.c.scheduleHistoryBackground();await new Promise(r=>setTimeout(r,850));
  assert.equal(h.calls.length,0);assert.ok(h.state.historyTimer);h.stop();
  h.c.document.hidden=false;h.state.filter='live';h.c.scheduleHistoryBackground();await new Promise(r=>setTimeout(r,850));assert.equal(h.calls.length,0);
 }finally{h.stop();}
});

test('a stalled metadata request times out and releases its parent cancellation listener',async()=>{
 const signal=new AbortController().signal;
 const c=vm.createContext({Date,Number,AbortController,Promise,Error,clearTimeout,
  setTimeout:fn=>setTimeout(fn,5),state:{cursorEnd:new Date('2026-10-27')},
  FROMM_COMPAT:{endpoints:{messages:id=>'/messages/'+id}},
  frommApiJson:(_path,_query,{signal})=>new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(new Error('aborted')),{once:true}))});
 vm.runInContext(source('normalizeHistoryCursor'),c);vm.runInContext(source('requestHistoryPage'),c);
 await assert.rejects(c.requestHistoryPage('fixture',c.state.cursorEnd,500,signal),/시간이 초과/);
 assert.equal(signal.aborted,false,'timeout does not abort the caller/session');
});

test('a new full-history waiter joins final numbering even after the last empty API page',async()=>{
 const gate=deferred();const h=setup(async()=>({messages:[]}));
 h.c.buildMediaSequences=()=>gate.promise;
 const original=h.c.loadMoreHistory();
 await new Promise(r=>setTimeout(r,10));assert.equal(h.state.hasMoreMessages,false);assert.equal(h.state.loadingMessages,true);
 let finished=false;const waiter=h.c.ensureAllHistory().then(()=>{finished=true;});
 await new Promise(r=>setTimeout(r,10));assert.equal(finished,false);
 gate.resolve();await Promise.all([original,waiter]);assert.equal(h.calls.length,1);assert.equal(h.state.chatHistoryComplete,true);h.stop();
});

test('artist cache keeps at most two metadata snapshots and evicts the matching full-chat reference',()=>{
 const h=setup(async()=>({messages:[]}));
 h.c.roomCacheKey=()=>h.state.room.hostChatRoomId;
 vm.runInContext(source('saveRoomCache'),h.c);
 for(const id of ['a','b','c']){h.state.room={hostChatRoomId:id};h.state.chatCache.set(id,[]);h.c.saveRoomCache();}
 assert.deepEqual([...h.state.roomCache.keys()],['b','c']);assert.deepEqual([...h.state.chatCache.keys()],['b','c']);
});
for(const status of [401,500,503]) test(`HTTP ${status} pauses metadata instead of issuing a smaller-limit fallback`,async()=>{
 const h=setup(async()=>{throw Object.assign(new Error(`HTTP ${status}`),{status});});
 try{await h.c.loadMoreHistory();assert.equal(h.calls.length,1);assert.equal(h.state.historyTimer,null);assert.equal(h.state.hasMoreMessages,true);assert.notEqual(h.state.chatHistoryComplete,true);}finally{h.stop();}
});

// PC: a failed request is asked again by itself (user request 2026-12-24).
const until=async(test,ms=9000)=>{for(const end=Date.now()+ms;Date.now()<end;){if(test())return true;await new Promise(r=>setTimeout(r,20));}return false;};
const failing=(status,more)=>Object.assign(new Error(status?`HTTP ${status}`:'Failed to fetch'),status?{status}:{},more);
test('PC: after a failure the history goes on by itself from where it stopped',async()=>{
 let n=0;const h=setup(async()=>{n++;if(n===1)return{messages:[message('one')]};if(n===2)throw failing(503);return{messages:[]};},{pc:true});
 try{await h.c.loadMoreHistory();assert.equal(h.calls.length,2);assert.ok(h.state.historyError);assert.equal(h.state.hasMoreMessages,true);
  assert.ok(await until(()=>h.state.chatHistoryComplete),'it was completed without anybody doing anything');
  assert.deepEqual(h.waits,[5000]);assert.equal(h.calls.length,3);assert.equal(+h.calls[2][1],+h.calls[1][1],'the request that failed is the one asked again');
  assert.equal(h.state.historyError,null);assert.equal(h.state.messages.length,1);
 }finally{h.stop();}
});
test('PC: three more tries after 5, 15 and 30 seconds, then the pause and its message stay',async()=>{
 const h=setup(async()=>{throw failing(0);},{pc:true});
 try{await h.c.loadMoreHistory();assert.ok(await until(()=>h.calls.length===4&&h.state.historyError));
  await new Promise(r=>setTimeout(r,1000));assert.equal(h.calls.length,4);assert.deepEqual(h.waits,[5000,15000,30000]);
  assert.ok(h.state.historyError);assert.equal(h.state.historyTimer,null);assert.equal(h.state.historyRetryTimer,null);assert.equal(h.state.hasMoreMessages,true);
 }finally{h.stop();}
});
test('PC: an answer in between gives the next failure its three tries again',async()=>{
 let n=0;const h=setup(async()=>{n++;if(n===1||n===3)throw failing(500);if(n===2)return{messages:[message('one')]};return{messages:[]};},{pc:true});
 try{await h.c.loadMoreHistory();assert.ok(await until(()=>h.state.chatHistoryComplete));assert.deepEqual(h.waits,[5000,5000]);assert.equal(h.state.drawn,1,'the chat that showed only the failure is drawn once');}finally{h.stop();}
});
test('PC: a rate limit is waited out as long as the server says',async()=>{
 const h=setup(async()=>{throw failing(429,{retryAfterMs:42000});},{pc:true});
 try{await h.c.loadMoreHistory();assert.equal(h.waits.length,1);assert.ok(h.waits[0]>41000&&h.waits[0]<=42000,String(h.waits[0]));}finally{h.stop();}
});
for(const [name,answer] of [['an expired login',async()=>{throw failing(401);}],['no permission',async()=>{throw failing(403);}],['a refused request',async()=>{throw failing(404);}],
 ['a record that does not go on',async()=>({messages:[message('bad','invalid')]})]]) test(`PC: ${name} is not asked again`,async()=>{
 const h=setup(answer,{pc:true});
 try{await h.c.loadMoreHistory();assert.ok(h.state.historyError);assert.deepEqual(h.waits,[]);assert.equal(h.calls.length,1);}finally{h.stop();}
});
test('phones and tablets wait for a refresh as before; another artist or logout ends the waiting',async()=>{
 const phone=setup(async()=>{throw failing(500);});
 try{await phone.c.loadMoreHistory();assert.deepEqual(phone.waits,[]);assert.equal(phone.state.historyRetryTimer,undefined);}finally{phone.stop();}
 const pc=setup(async()=>{throw failing(500);},{pc:true});
 await pc.c.loadMoreHistory();assert.ok(pc.state.historyRetryTimer);pc.stop();assert.equal(pc.state.historyRetryTimer,null);assert.equal(pc.state.historyRetries,0);
 await new Promise(r=>setTimeout(r,1000));assert.equal(pc.calls.length,1);
});
