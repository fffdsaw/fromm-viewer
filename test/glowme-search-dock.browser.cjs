'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const {serve,open}=require('./helpers/phase3-fixture.cjs');
(async()=>{const server=await serve(),browser=await chromium.launch();
 // Frame-timed animation checks: the WebGL header (fromm.webglGlass.v1) is off, because without a GPU
 // (this machine, GitHub runners) one software-rendered glass frame takes 100ms+ and skews the timing.
 const cssBar={newContext:async options=>{const c=await browser.newContext(options);await c.addInitScript(()=>{try{localStorage.setItem('fromm.webglGlass.v1','off');}catch{}});return c;}};const shots=process.env.SEARCH_DOCK_SCREENSHOT_DIR;
try{
 const early=await browser.newPage({viewport:{width:390,height:844}});let release;const held=new Promise(r=>release=r);
 await early.route('**/web-glowme.js*',async route=>{await held;await route.continue();});
 const navigation=early.goto(server.url,{waitUntil:'domcontentloaded'});
 await early.locator('.topbar').waitFor({state:'attached'});
 await early.waitForFunction(()=>getComputedStyle(document.querySelector('.topbar')).backgroundImage.includes('237, 248, 240'));
 assert.equal(await early.evaluate(()=>!!window.FrommGlowME),false,'mint paints before shell JS loads');
 if(shots){fs.mkdirSync(shots,{recursive:true});await early.screenshot({path:shots+'/startup-before-shell.png'});}
 release();await navigation;await early.close();
 for(const viewport of [{width:320,height:740},{width:390,height:844},{width:980,height:2200},{width:1440,height:900}]){
  const {page,context,errors}=await open(cssBar,server.url,viewport);
  await page.evaluate(()=>scrollTo(0,0));await page.waitForTimeout(100);
  const search=page.locator('#chatToolsBtn'),initial=await search.boundingBox();const header=await page.locator('.viewer-header').boundingBox();assert.ok(Math.abs(initial.y-header.y-header.height-12)<2,'dock is directly below header');
  assert.equal(await page.locator('.chat-match-slot').getAttribute('aria-hidden'),'true','arrows are hidden by default');assert.equal(await page.locator('#chatSearchDock #chatMatchNext').isVisible(),false,'default arrows cannot be seen or clicked');assert.ok(initial.x>=0&&initial.x+initial.width<=viewport.width);
  if(shots)await page.screenshot({path:shots+`/default-dock-${viewport.width}.png`});
  await search.click();await page.locator('#chatSearchInput').fill('합성 대화');
  await page.waitForFunction(()=>state.chatQuery==='합성 대화');
  await page.keyboard.press('Escape');assert.equal(await page.locator('.chat-match-slot').getAttribute('aria-hidden'),'true');
  await page.evaluate(()=>{state.onlyMyReplies=true;render();});
  await page.waitForFunction(()=>document.querySelector('.chat-match-slot').classList.contains('expanded'));
  await page.waitForTimeout(330);
  await page.evaluate(()=>scrollTo(0,0));await page.waitForTimeout(80);
  for(const id of ['chatMatchPrev','chatMatchNext']){const control=page.locator('#'+id);assert.equal(await control.evaluate(el=>getComputedStyle(el).borderRadius),'50%');assert.equal(await control.locator('svg').count(),1);}
  const nav=await page.locator('#chatMatchNav').boundingBox(),button=await search.boundingBox();
  assert.ok(nav&&nav.x>=0&&Math.abs(nav.y-button.y)<2);assert.ok(nav.x+nav.width<=button.x,'navigation expands beside search without overlap');
  await page.evaluate(()=>scrollTo(0,0));const title=await page.locator('#artistTitle').boundingBox();assert.ok(nav.x+nav.width<=title.x||nav.x>=title.x+title.width||nav.y+nav.height<=title.y||nav.y>=title.y+title.height,'reply controls do not cover artist title');
  assert.ok(Math.abs(initial.x-button.x)<1&&Math.abs(initial.y-button.y)<1,'search does not move when arrows expand');
  await search.click();const panel=await page.locator('#chatToolsPanel').boundingBox();assert.ok(panel.y>=button.y+button.height,'panel clears dock');
  await page.keyboard.press('Escape');
  if(shots)await page.screenshot({path:shots+`/reply-dock-${viewport.width}.png`});
  await page.evaluate(()=>scrollTo(0,1500));await page.waitForTimeout(100);
  const scrolledHeader=await page.locator('.viewer-header').boundingBox(),scrolledButton=await search.boundingBox();assert.ok(Math.abs(scrolledButton.y-Math.max(12,scrolledHeader.y+scrolledHeader.height+12))<2,'dock tracks header and remains at top after scrolling');
  const pc=viewport.width>700;
  // Turning reply mode off with the panel open moves the arrows into the panel; on PC the slot folds first, then they move.
  await search.click();await page.locator('#chatToolsPanel.open').waitFor();
  const moving=await page.evaluate(async()=>{const slot=document.querySelector('.chat-match-slot');state.onlyMyReplies=false;render();const frames=[];const t0=performance.now();
   while(performance.now()-t0<420){await new Promise(requestAnimationFrame);frames.push({t:performance.now()-t0,width:slot.getBoundingClientRect().width,inPanel:!!document.querySelector('#chatToolsPanel #chatMatchNav')});}return frames;});
  if(pc){
   assert.ok(moving.filter(f=>f.t<250).every(f=>f.width>100&&!f.inPanel),'the arrows fold beside search before moving into the panel');
   assert.ok(moving.at(-1).inPanel&&moving.at(-1).width===0,'after the fold the arrows live in the panel');
  }else assert.ok(moving.at(-1).inPanel,'phones move the arrows into the panel');
  await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('#chatToolsPanel').classList.contains('open'));
  await page.evaluate(()=>{state.onlyMyReplies=true;render();});
  await page.waitForFunction(()=>document.querySelector('.chat-match-slot').classList.contains('expanded'));await page.waitForTimeout(330);
  // PC: closing plays the save-capsule mask back toward search (300ms); the arrows stay laid out until it ends and search never moves.
  const closing=await page.evaluate(async()=>{const slot=document.querySelector('.chat-match-slot'),button=document.querySelector('#chatToolsBtn'),x=button.getBoundingClientRect().x;state.onlyMyReplies=false;render();const frames=[];const t0=performance.now();
   while(performance.now()-t0<420){await new Promise(requestAnimationFrame);const left=parseFloat((/inset\(\S+ \S+ \S+ ([\d.e-]+)%/.exec(getComputedStyle(slot).clipPath)||[])[1]||0);frames.push({t:performance.now()-t0,width:slot.getBoundingClientRect().width,left,shift:Math.abs(button.getBoundingClientRect().x-x)});}return frames;});
  assert.ok(closing.every(f=>f.shift<.5),'search stays put while the arrows fold');
  if(pc){
   assert.ok(closing.filter(f=>f.t<250).every(f=>f.width>100),'the arrows stay laid out while folding');
   const mid=closing.filter(f=>f.t>60&&f.t<240);assert.ok(mid.some(f=>f.left>5&&f.left<90),'the mask is drawn back gradually: '+JSON.stringify(mid.map(f=>Math.round(f.left))));
   assert.ok(closing.at(-1).width===0&&closing.at(-1).left>=96,'space is released after the fold');
  }
  assert.equal(await page.locator('.chat-match-slot').getAttribute('aria-hidden'),'true');
  await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await page.locator('.chat-match-slot').evaluate(e=>getComputedStyle(e).transitionDuration),'0s');
  assert.deepEqual(errors,[]);await context.close();console.log(`${viewport.width}: upper search, reply-only expansion, stable anchor and panel clearance PASS`);
 }
}finally{await browser.close();await server.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
