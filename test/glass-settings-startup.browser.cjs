'use strict';
const{chromium}=require('playwright'),assert=require('node:assert/strict');
const{serve,open,seed,openRail}=require('./helpers/phase3-fixture.cjs');
(async()=>{const s=await serve(),b=await chromium.launch();let release=()=>{};try{
 const high={newContext:async options=>{const c=await b.newContext(options);await c.addInitScript(()=>{Object.defineProperty(navigator,'deviceMemory',{get:()=>8});Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>8});});return c;}};
 const{page:p,context,errors}=await open(high,s.url,{login:true});
 assert.equal(await p.evaluate(()=>performance.getEntriesByType('resource').filter(e=>e.name.includes('/vendor/meapri/')).length),0,'login does not load unused optics');
 let requested;const seen=new Promise(r=>requested=r),held=new Promise(r=>release=r);await p.route('**/vendor/meapri/liquid-glass.js*',async route=>{requested();await held;await route.continue()});
 await seed(p);await Promise.race([seen,new Promise((_,reject)=>setTimeout(()=>reject(Error('missing delayed optics request')),7000))]);
 await openRail(p);assert.equal(await p.locator('#sidebarToggleBtn').getAttribute('aria-expanded'),'true');
 assert.equal(await p.evaluate(()=>FrommControlGlass.snapshot.live),0);await p.keyboard.press('Escape');
 // PC: the rail is an always-open card, so Escape leaves it open.
 assert.equal(await p.locator('#sidebarToggleBtn').getAttribute('aria-expanded'),String(await p.evaluate(()=>document.documentElement.classList.contains('pc-layout'))));
 await p.evaluate(()=>{setFilter('image');chooseDownloadItem('media',state.infiniteList[0]);});assert.equal(await p.locator('#saveSelectedBtn').isEnabled(),true,'selection works before maps are downloaded');
 release();await p.waitForFunction(()=>document.querySelector('.rail-lens-surface')?.style.backdropFilter.includes('url('),null,{timeout:7000});
 assert.equal(await p.locator('.header-glass-surface,.sidebar-glass-surface').count(),0);
 await p.setViewportSize({width:900,height:560});await p.evaluate(()=>FrommGlowME.setRailOpen(true));await p.waitForTimeout(250);
 await p.locator('.glowme-nav').evaluate(e=>e.scrollTop=e.scrollHeight);await p.locator('[data-glow-nav="vote"]').hover();await p.waitForFunction(()=>document.querySelector('.glowme-nav').classList.contains('rail-pointer-tracking'));
 const light=await p.locator('.rail-pointer-light').boundingBox(),button=await p.locator('[data-glow-nav="vote"]').boundingBox();assert.ok(Math.abs(light.y+light.height/2-(button.y+button.height/2))<1,'hover capsule centres on the scrolled navigation row');
 assert.deepEqual(errors,[]);await context.close();console.log('Mint PC cold start: no login engine load, responsive delayed-import rail/selection, small controls ready and short-window hover alignment PASS');
}finally{release();await b.close();await s.close()}})().catch(e=>{console.error(e);process.exitCode=1});
