'use strict';
const{chromium}=require('playwright'),assert=require('node:assert/strict');
const{serve,open,seed}=require('./helpers/phase3-fixture.cjs');const{openArtistList}=require('./helpers/pc-header.cjs');
(async()=>{const s=await serve(),b=await chromium.launch();let release=()=>{};try{
 const high={newContext:async options=>{const c=await b.newContext(options);await c.addInitScript(()=>{Object.defineProperty(navigator,'deviceMemory',{get:()=>8});Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>8});});return c;}};
 const{page:p,context,errors}=await open(high,s.url,{login:true});
 assert.equal(await p.evaluate(()=>performance.getEntriesByType('resource').filter(e=>e.name.includes('/vendor/meapri/')).length),0,'login does not load unused optics');
 let requested;const seen=new Promise(r=>requested=r),held=new Promise(r=>release=r);await p.route('**/vendor/meapri/liquid-glass.js*',async route=>{requested();await held;await route.continue()});
 await seed(p);await Promise.race([seen,new Promise((_,reject)=>setTimeout(()=>reject(Error('missing delayed optics request')),7000))]);
 // PC has no rail: the artist list (name ⌄) answers before the optics arrive.
 await openArtistList(p);assert.equal(await p.locator('#pcArtistPicker').getAttribute('aria-expanded'),'true');
 assert.equal(await p.evaluate(()=>FrommControlGlass.snapshot.live),0);await p.keyboard.press('Escape');assert.equal(await p.locator('#pcArtistPicker').getAttribute('aria-expanded'),'false');
 await p.evaluate(()=>{setFilter('image');chooseDownloadItem('media',state.infiniteList[0]);});assert.equal(await p.locator('#saveSelectedBtn').isEnabled(),true,'selection works before maps are downloaded');
 // The optics arrive once released: back on the conversation, the search droplet gets its SVG lens (PC has no rail lens to show).
 release();await p.evaluate(()=>setFilter('all'));await p.waitForFunction(()=>{const e=document.querySelector('#chatToolsBtn .control-glass-surface');return e?.checkVisibility()&&e.style.backdropFilter.includes('url(');},null,{timeout:7000});
 assert.equal(await p.locator('.header-glass-surface,.sidebar-glass-surface').count(),0);
 // A short PC window: the artist list stays inside the window and scrolls inside to the last artist; the account row stays in view.
 await p.setViewportSize({width:900,height:560});await openArtistList(p);
 const list=await p.evaluate(()=>{const picker=document.querySelector('#pcPicker').getBoundingClientRect(),list=document.querySelector('#pcPickerList');list.scrollTop=list.scrollHeight;
  const last=[...list.querySelectorAll('[role="menuitemradio"]')].at(-1).getBoundingClientRect(),area=list.getBoundingClientRect(),foot=document.querySelector('#pcPicker .rail-foot').getBoundingClientRect();
  return {inWindow:picker.bottom<=innerHeight,scrolls:list.scrollHeight>list.clientHeight,last:last.top>=area.top-1&&last.bottom<=area.bottom+1,foot:foot.top>=area.bottom&&foot.bottom<=picker.bottom};});
 assert.deepEqual(list,{inWindow:true,scrolls:true,last:true,foot:true},'short-window artist list');
 assert.deepEqual(errors,[]);await context.close();console.log('Mint PC cold start: no login engine load, responsive delayed-import artist list/selection, small controls ready and short-window artist list PASS');
}finally{release();await b.close();await s.close()}})().catch(e=>{console.error(e);process.exitCode=1});
