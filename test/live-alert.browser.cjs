'use strict';
// Synthetic broadcasts only. PC: who is on beside LIVE in the header, and the notification when a broadcast starts (off unless turned on).
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const {serve,open}=require('./helpers/phase3-fixture.cjs');
const out=process.env.PC_SCREENS_DIR;if(out)fs.mkdirSync(out,{recursive:true});
const cast=(n,artiName,more={})=>({channelId:'c'+n,liveRoomId:'live-'+n,artiName,profileUrl:'https://fixture.test/face.svg',streamingProvider:'agora',...more});
(async()=>{const server=await serve(),browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{})});
async function visit({viewport={width:1440,height:900},permission='granted',on=false}={}){
 const view=await open({newContext:async options=>{const c=await browser.newContext(options);await c.addInitScript(permission=>{
  window.__notices=[];window.__hidden=false;window.__focus=true;Object.defineProperty(document,'hidden',{get:()=>window.__hidden});document.hasFocus=()=>window.__focus;
  window.Notification=class{static permission=permission;static asked=0;static async requestPermission(){this.asked++;return this.permission=window.__answer||this.permission;}constructor(title,options){this.title=title;this.body=options.body;this.options=options;window.__notices.push(this);}close(){this.closed=true;}};
 },permission);return c;}},server.url,viewport),{page}=view,api={rooms:[],entered:[]};
 await page.route(/frommyarti\.com|__fromm_proxy/,async route=>{
  let url=new URL(route.request().url());if(url.pathname==='/__fromm_proxy')url=new URL(url.searchParams.get('url'));
  if(!url.hostname.endsWith('frommyarti.com'))return route.fallback();
  if(url.pathname==='/live/entrances')return route.fulfill({contentType:'application/json',body:JSON.stringify({success:true,data:{liveRooms:api.rooms}})});
  const enter=url.pathname.match(/([^/]+)\/enter$/)?.[1];if(enter){api.entered.push(enter);return route.fulfill({status:500,contentType:'application/json',body:'{"success":false}'});}
  return route.fallback();
 });
 if(on)await page.evaluate(()=>localStorage.setItem('fromm.viewer.live-alert.v1:'+currentAccountScope(),'{"on":true}'));
 const look=()=>page.evaluate(()=>probeLiveIndicator()),notices=()=>page.evaluate(()=>window.__notices.map(n=>[n.title,n.body]));
 const who=()=>page.evaluate(()=>{const b=document.querySelector('#pcViewSwitch [data-pc-view="live"]'),w=b.querySelector('.pc-view-who');return {text:w?.checkVisibility()?w.textContent:'',label:b.getAttribute('aria-label'),dot:getComputedStyle(b.querySelector('.pc-view-dot')).backgroundColor==='rgb(229, 47, 66)'};});
 return {...view,api,look,notices,who,done:async()=>{assert.deepEqual(view.errors,[]);await view.context.close();}};
}
const cases={
 async 'header name'(){
  const {page,api,look,notices,who,done}=await visit();
  assert.deepEqual(await who(),{text:'',label:'LIVE',dot:false});
  api.rooms=[cast(1,'하루')];await look();assert.deepEqual(await who(),{text:'하루',label:'LIVE 하루 방송 중',dot:true});assert.deepEqual(await notices(),[],'off unless turned on');
  if(out)await page.screenshot({path:out+'/live-name.png',clip:{x:940,y:0,width:500,height:100}});
  api.rooms=[cast(1,'하루'),cast(2,'라온')];await look();assert.equal((await who()).text,'하루 외 1명');
  // A long name does not push the header apart, and without a name only the dot shows.
  for(const width of [1440,1000,901,701]){await page.setViewportSize({width,height:800});api.rooms=[cast(3,'아주 길고 긴 합성 아티스트 이름 그리고 또 이름')];await look();
   const box=await page.evaluate(()=>{const r=s=>document.querySelector(s).getBoundingClientRect(),h=r('.viewer-header'),c=r('#pcViewSwitch'),t=r('#artistTitle');return {inside:c.right<=h.right&&c.left>=t.left,wide:c.width,over:document.documentElement.scrollWidth>innerWidth};});
   assert.equal(box.inside&&!box.over,true,width+' '+JSON.stringify(box));assert.equal((await who()).text!=='',width>900,width+': the name');}
  api.rooms=[cast(4,'')];await page.setViewportSize({width:1440,height:900});await look();assert.deepEqual(await who(),{text:'',label:'LIVE 방송 중',dot:true});
  api.rooms=[];await look();assert.deepEqual(await who(),{text:'',label:'LIVE',dot:false});await done();
 },
 async 'the notification'(){
  const {page,api,look,notices,done}=await visit({on:true});
  // The broadcasts already on when the page opens are no news.
  await page.evaluate(()=>{setActiveAuth('synthetic','synthetic','other');state.live.discoveryLoaded=false;syncHeaderLiveIndicator();localStorage.setItem('fromm.viewer.live-alert.v1:'+currentAccountScope(),'{"on":true}');});
  api.rooms=[cast(1,'하루')];await look();assert.deepEqual(await notices(),[]);
  api.rooms=[cast(1,'하루'),cast(2,'라온')];await look();await look();assert.deepEqual(await notices(),[['라온 LIVE 시작','방금 방송을 켰어요. 누르면 바로 열려요.']],'the new one, once');
  assert.deepEqual(await page.evaluate(()=>{const o=window.__notices[0].options;return [o.icon,o.tag,o.silent];}),['https://fixture.test/face.svg','fromm-viewer-live-live-2',true],'silent with the sound off');
  // Gone for a moment and back: not again. Neither when another tab has told it.
  api.rooms=[cast(1,'하루')];await look();api.rooms=[cast(1,'하루'),cast(2,'라온')];await look();assert.equal((await notices()).length,1);
  await page.evaluate(()=>{const key='fromm.viewer.live-alert.v1:'+currentAccountScope(),v=JSON.parse(localStorage.getItem(key));v.told.push('live-3');localStorage.setItem(key,JSON.stringify(v));});
  api.rooms.push(cast(3,'서아'));await look();assert.equal((await notices()).length,1,'told by another tab');
  // With an enlarged photo open and another broadcast chosen before, a click opens this one.
  await page.evaluate(()=>{state.live.entry={kind:'channel',channelId:'c1',liveRoomId:'live-1'};window.__notices[0].onclick();});
  await page.waitForFunction(()=>state.filter==='live'&&state.live.centerMode==='live'&&state.live.status==='error');assert.deepEqual(api.entered,['live-2']);assert.equal(await page.evaluate(()=>window.__notices[0].closed),true);
  // Looking at LIVE: it shows there. In another window or tab: told, and a click changes over.
  api.rooms.push(cast(4,'이든'));await page.evaluate(()=>refreshLiveStatus());assert.equal((await notices()).length,1,'LIVE is in view');
  await page.evaluate(()=>{window.__focus=false;});api.rooms.push(cast(5,'별하'));await page.evaluate(()=>refreshLiveStatus());assert.equal((await notices()).at(-1)[0],'별하 LIVE 시작');
  await page.evaluate(()=>window.__notices.at(-1).onclick());for(let i=0;i<50&&api.entered.at(-1)!=='live-5';i++)await page.waitForTimeout(100);assert.equal(api.entered.at(-1),'live-5');await page.waitForFunction(()=>state.live.entry.liveRoomId==='live-5'&&state.live.status==='error');
  // Ended before the click: LIVE without a broadcast.
  api.rooms=[];await page.evaluate(()=>setFilter('all'));await page.evaluate(()=>window.__notices.at(-1).onclick());await page.waitForFunction(()=>document.querySelector('.live-empty'));
  // Another account has its own choice.
  await page.evaluate(()=>{setActiveAuth('synthetic','synthetic','third');syncHeaderLiveIndicator();});api.rooms=[cast(6,'도담')];await look();assert.equal((await notices()).length,2);await done();
 },
 async 'the switch'(){
  const {page,api,look,notices,done}=await visit({permission:'default'});
  const box=page.locator('#conversationLiveEnabled'),state=page.locator('#conversationAlertState'),toggle=()=>page.locator('.live-alert-choice .glass-preference-switch').click();
  await page.evaluate(()=>{FrommConversation.loadFirebase=async()=>{throw new Error('Synthetic fallback');};document.querySelector('#rooms .room').click();});page.setDefaultTimeout(8000);
  await page.locator('#conversationStorage').click();await page.locator('#conversationStorageDialog[open]').waitFor();
  assert.equal(await box.isChecked(),false,'off');assert.match((await page.locator('.live-alert-choice').innerText()).replace(/\n+/g,'|'),/LIVE 시작 알림\|뷰어가 열려 있을 때 알려드려요\./);
  assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('.conversation-alert-settings input')].map(i=>i.id)),['conversationSoundEnabled','conversationDesktopEnabled','conversationLiveEnabled']);
  // Refused by the browser: it stays off.
  await page.evaluate(()=>{window.__answer='denied';});await toggle();await page.waitForFunction(()=>/허용해야/.test(document.querySelector('#conversationAlertState').textContent));assert.equal(await box.isChecked(),false);
  await page.evaluate(()=>{window.__answer='granted';});await toggle();await page.waitForFunction(()=>/알림을 켰습니다/.test(document.querySelector('#conversationAlertState').textContent));assert.equal(await box.isChecked(),true);
  assert.deepEqual(await notices(),[['LIVE 시작 알림','방송이 시작되면 이렇게 알려 드려요.']],'one to try');
  if(out){await page.waitForTimeout(400);await page.locator('#conversationStorageDialog').screenshot({path:out+'/live-switch.png'});}
  await page.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
  assert.deepEqual(await page.evaluate(async()=>(await axe.run('#conversationStorageDialog',{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}})).violations.map(v=>v.id)),[]);
  await page.locator('#conversationStorageClose').click();
  assert.deepEqual(await page.evaluate(()=>FrommUnread.prefs),{sound:false,desktop:false},'the message alerts keep their own choice');
  api.rooms=[cast(1,'하루')];await look();assert.equal((await notices()).at(-1)[0],'하루 LIVE 시작');
  await page.locator('#conversationStorage').click();assert.equal(await box.isChecked(),true,'remembered');await toggle();await page.locator('#conversationStorageClose').click();
  api.rooms.push(cast(2,'라온'));await look();assert.equal((await notices()).length,2,'off again');assert.equal(await state.count(),1);await done();
 },
 async phone(){
  const {page,api,look,notices,who,done}=await visit({viewport:{width:390,height:844},on:true});api.rooms=[cast(1,'하루')];await look();
  assert.deepEqual(await notices(),[]);assert.equal((await who()).text,'');await page.evaluate(()=>document.querySelector('#conversationStorageDialog').showModal());assert.equal(await page.locator('.live-alert-choice').isVisible(),false);await done();
 }
};
try{
 const results=await Promise.allSettled(Object.values(cases).map(run=>run())),failed=results.flatMap((r,i)=>r.status==='rejected'?[Object.keys(cases)[i]+': '+(r.reason?.stack||r.reason)]:[]);
 if(failed.length)throw new Error(failed.join('\n'));console.log('PASS LIVE start alert');
}finally{await browser.close();await server.close();}})().catch(e=>{console.error(e.message||e);process.exitCode=1;});
