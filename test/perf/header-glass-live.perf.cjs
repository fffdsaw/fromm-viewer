'use strict';
// Header glass while scrolling on the production site, with the user's own Fromm login, on their machine.
// A separate Chrome window with an empty temporary profile opens the site; the user logs in there
// themselves and opens 미디어 (media). The script then scrolls and records numbers only: no message,
// name, address or token is read out or stored, and the temporary profile is deleted at the end.
// Runs: media and conversation, glass as the browser decides (media also with the glass's small photo copies
// off: photos drawn as they are), then glass off (fromm.webglGlass.v1). Also whether the photo server lets the
// browser keep photos (its cache headers: the small copies read the photo file again from that cache).
//   node test/perf/header-glass-live.perf.cjs        PERF_CHANNEL=msedge  PERF_OUT=result.json
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{chromium}=require('playwright');
const {measureScroll,renderer,smallCopiesOff,report}=require('./scroll-measure.cjs');
const SITE=process.env.PERF_SITE||'https://fffdsaw.github.io/fromm-viewer/';
const channel=process.env.PERF_CHANNEL||'chrome',out=process.env.PERF_OUT||path.join(process.cwd(),'header-glass-live.json');
const ready=view=>`(()=>{try{return typeof state==='object'&&!!state.room&&state.filter===${JSON.stringify(view)}&&document.querySelectorAll('${view==='all'?'#timeline .msg':'.gallery-image'}').length>=12;}catch{return false}})()`;
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fromm-perf-'));
 const context=await chromium.launchPersistentContext(dir,{channel:channel==='chromium'?undefined:channel,headless:false,viewport:null,args:['--window-size=1440,960']});
 const results=[];
 try{
  const page=context.pages()[0]||await context.newPage();
  await page.goto(SITE);
  // Checks this script on the local copy with synthetic data (no login): PERF_TEST_SEED=1 PERF_SITE=<local>.
  const seeded=async()=>{if(!process.env.PERF_TEST_SEED)return;const {seed}=require('../helpers/phase3-fixture.cjs');await seed(page);
   await page.evaluate(()=>{const t0=1791534600000;state.messages=Array.from({length:300},(_,i)=>({messageId:'p'+i,type:i%3?'image':'text',userType:'star',content:i%3?'https://fixture.test/photo.svg?i='+i:'합성 '+i,createdAt:t0-i*60000}));state.chatMessages=state.messages;state.filter='media';render();});};
  await seeded();
  console.log('\n[안내] 열린 Chrome 창에서 직접 로그인하고, 아티스트를 고른 뒤 왼쪽 메뉴에서 "미디어"를 열어 주세요.');
  console.log('[안내] 사진이 뜨면 측정이 자동으로 시작됩니다(최대 15분 기다림). 측정 중에는 그 창에서 마우스를 움직이지 마세요.\n');
  await page.waitForFunction(ready('media'),null,{timeout:15*60*1000,polling:1000});
  await page.waitForTimeout(4000);
  const gpu=await renderer(page);
  const cache=await page.evaluate(async()=>{const i=[...document.querySelectorAll('.gallery-image')].find(x=>x.complete&&x.naturalWidth);if(!i)return null;
   try{const r=await fetch(i.currentSrc,{mode:'cors'});await r.body?.cancel();return {status:r.status,cacheControl:r.headers.get('cache-control'),expires:!!r.headers.get('expires'),lastModified:!!r.headers.get('last-modified')};}catch(e){return {error:String(e.name)};}});
  console.log('photo cache headers:',JSON.stringify(cache));
  const runs=[['media','gpu'],['media','gpu-nosmall'],['all','gpu'],['media','off'],['all','off']];
  for(const [view,glass] of runs){
   if(glass==='off'&&!results.some(r=>r.glass==='off')){
    await page.evaluate(()=>localStorage.setItem('fromm.webglGlass.v1','off'));await page.reload();await seeded();
    await page.waitForFunction(`(()=>{try{return typeof state==='object'&&!!state.room&&state.messages.length>0}catch{return false}})()`,null,{timeout:5*60*1000,polling:1000}).catch(()=>{});
   }
   const switched=await page.evaluate(([v,local])=>{try{if(state.filter!==v){if(local){state.filter=v;render();}else setFilter(v);}return true;}catch{return false;}},[view,!!process.env.PERF_TEST_SEED]);
   const ok=switched&&await page.waitForFunction(ready(view),null,{timeout:120000,polling:500}).then(()=>true,()=>false);
   if(!ok){console.log(`\n== ${view} / glass ${glass}: 화면을 열지 못해 건너뜀`);results.push({view,glass,skipped:true});continue;}
   await page.evaluate(()=>scrollTo(0,0));await page.waitForTimeout(4000);
   if(glass.startsWith('gpu'))await smallCopiesOff(page,glass==='gpu-nosmall');
   const r={view,glass,renderer:gpu,...await measureScroll(page,context)};results.push(r);report(r);
  }
  await page.evaluate(()=>localStorage.removeItem('fromm.webglGlass.v1'));
  fs.writeFileSync(out,JSON.stringify({site:SITE,channel,platform:process.platform,cache,results},null,1));console.log('\nsaved',out);
 }finally{await context.close();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
