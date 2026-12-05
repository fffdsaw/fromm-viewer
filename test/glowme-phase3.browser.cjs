'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {serve,open}=require('./helpers/phase3-fixture.cjs');
(async()=>{const server=await serve(),browser=await chromium.launch(),results=[];try{
 for(const viewport of [{width:320,height:740},{width:390,height:844},{width:844,height:390},{width:1440,height:900},{width:1440,height:900,installed:true}]){
 const{page,context,errors}=await open(browser,server.url,viewport);
 const base=await page.locator('#timeline').boundingBox();
 assert.equal(await page.locator('.glowme-nav button').count(),9);assert.equal(await page.locator('.toolbar [data-filter]').count(),0);
 assert.match(await page.locator('#artistMediaStats').textContent(),/미디어 71 · 사진 45 · 영상 15 · 음성 11/);
 assert.equal(await page.locator('#artistTitle').textContent(),'테스트 아티스트');
 await page.waitForFunction(()=>document.querySelector('.rail-avatar img')?.naturalWidth>0);
 assert.equal(await page.locator('#rooms .room').count(),30);
 assert.equal(await page.locator('#sidebar .rail-artists > strong').count(),0,'artist section label is removed while retaining aria-label on the room list');
 const pcView=await page.evaluate(()=>document.documentElement.classList.contains('pc-layout'));let geometry;
 if(pcView){
  // PC has no rail: the artist list opens from the ⌄ after the name (keyboard: Enter), starting on the current artist.
  await page.locator('#pcArtistPicker').focus();await page.keyboard.press('Enter');
  await page.waitForFunction(()=>{const p=document.querySelector('#pcPicker');return !p.hidden&&p.dataset.kind==='artist'&&!p.getAnimations().some(a=>a.playState==='running');});
  assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('aria-checked')),'true');assert.equal(await page.locator('#pcPickerList .pc-picker-item').count(),30);
  const after=await page.locator('#timeline').boundingBox();assert.ok(Math.abs(after.width-base.width)<1);
  const pageY=await page.evaluate(()=>scrollY),list=page.locator('#pcPickerList');
  await list.evaluate(e=>e.scrollTop=0);await list.hover();await page.mouse.wheel(0,250);await page.waitForTimeout(120);
  assert.ok(await list.evaluate(e=>e.scrollTop)>0,'wheel scrolls artists');
  await list.evaluate(e=>e.scrollTop=e.scrollHeight);await page.mouse.wheel(0,300);await page.waitForTimeout(120);
  assert.equal(await page.evaluate(()=>scrollY),pageY,'artist boundary does not scroll the conversation');
  await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>document.activeElement.id),'pcArtistPicker');
  await page.keyboard.press('Enter');await page.waitForFunction(()=>!document.querySelector('#pcPicker').hidden);
  geometry=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth,list:document.querySelector('#pcPicker').getBoundingClientRect().toJSON(),artists:document.querySelector('#pcPickerList').getBoundingClientRect().toJSON(),header:document.querySelector('.viewer-header').getBoundingClientRect().toJSON()}));
  assert.equal(geometry.overflow,false);assert.ok(geometry.artists.height>=40);assert.ok(geometry.header.bottom<=geometry.list.top,'the list opens under the header');
  if(process.env.PHASE3_SCREENSHOT_DIR){fs.mkdirSync(process.env.PHASE3_SCREENSHOT_DIR,{recursive:true});await page.screenshot({path:path.join(process.env.PHASE3_SCREENSHOT_DIR,`artist-list-${viewport.width}${viewport.installed?'-pwa':''}.png`)});}
  await page.keyboard.press('Escape');
 }else{
  await page.locator('#sidebarToggleBtn').focus();await page.keyboard.press('Enter');await page.waitForTimeout(230);
  assert.equal(await page.evaluate(()=>document.activeElement.dataset.glowNav),'all');
  const after=await page.locator('#timeline').boundingBox();assert.ok(Math.abs(after.width-base.width)<1);
  const pageY=await page.evaluate(()=>scrollY),navY=(await page.locator('.glowme-nav').boundingBox()).y;
  await page.locator('#rooms').hover();await page.mouse.wheel(0,250);await page.waitForTimeout(120);
  assert.ok(await page.locator('#rooms').evaluate(e=>e.scrollTop)>0,'wheel scrolls artists');
  await page.locator('#rooms').evaluate(e=>e.scrollTop=e.scrollHeight);await page.mouse.wheel(0,300);await page.waitForTimeout(120);
  assert.equal(await page.evaluate(()=>scrollY),pageY,'artist boundary does not scroll the conversation');
  assert.equal((await page.locator('.glowme-nav').boundingBox()).y,navY,'nine navigation entries remain fixed');
  const scroll=await page.evaluate(()=>{const e=document.querySelector('#rooms');e.scrollTop=200;return e.scrollTop;});assert.ok(scroll>0);
  await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>document.activeElement.id),'sidebarToggleBtn');
  await page.keyboard.press('Enter');await page.waitForTimeout(230);assert.equal(await page.locator('#rooms').evaluate(e=>e.scrollTop),scroll);
  geometry=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth,rail:document.querySelector('#sidebar').getBoundingClientRect().toJSON(),artists:document.querySelector('#rooms').getBoundingClientRect().toJSON(),nav:document.querySelector('.glowme-nav').getBoundingClientRect().toJSON()}));
  assert.equal(geometry.overflow,false);assert.ok(geometry.artists.height>=40);assert.ok(geometry.nav.bottom<=geometry.artists.top);
  if(process.env.PHASE3_SCREENSHOT_DIR){fs.mkdirSync(process.env.PHASE3_SCREENSHOT_DIR,{recursive:true});await page.screenshot({path:path.join(process.env.PHASE3_SCREENSHOT_DIR,`rail-${viewport.width}${viewport.installed?'-pwa':''}.png`)});}
  await page.keyboard.press('Escape');
 }
 if(pcView){
  // The name and the face open the same list; it stacks above the pinned header and moves nothing.
  const header=await page.locator('.viewer-header').boundingBox();
  for(const target of ['#artistTitle','#artistProfileWrap']){
   await page.locator(target).click();await page.waitForFunction(()=>{const p=document.querySelector('#pcPicker');return !p.hidden&&p.dataset.kind==='artist';});
   assert.deepEqual(await page.locator('.viewer-header').boundingBox(),header,'opening the list does not move the header');
   assert.ok(await page.evaluate(()=>Number(getComputedStyle(document.querySelector('#pcPicker')).zIndex)>Number(getComputedStyle(document.querySelector('.viewer-header')).zIndex)),'list stays over the header');
   await page.keyboard.press('Escape');await page.waitForFunction(()=>document.querySelector('#pcPicker').hidden);
  }
  console.log('PC artist list from name, face and ⌄ stays above pinned header PASS');
 }
 if(!viewport.installed){await page.locator('#chatToolsBtn').click();assert.equal(await page.locator('#chatToolsPanel').getAttribute('aria-hidden'),'false');
 if(pcView){
  // With search open the artist ⌄ stays reachable (nothing covers it).
  const pick=await page.locator('#pcArtistPicker').boundingBox();
  assert.equal(await page.evaluate(({x,y})=>!!document.elementFromPoint(x,y)?.closest('#pcArtistPicker'),{x:pick.x+pick.width/2,y:pick.y+pick.height/2}),true,'search preserves access to the artist ⌄');
 }else{
 await page.waitForFunction(()=>document.querySelector('#sidebar').getBoundingClientRect().width<=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--rail-width'))+1);
 const panelBox=await page.locator('#chatToolsPanel').boundingBox(),railBox=await page.locator('#sidebar').boundingBox();
 assert.ok(panelBox.x>=railBox.x+railBox.width,'search preserves access to collapsed rail');
 }
 await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>document.activeElement.id),'chatToolsBtn');}
 const pc=await page.evaluate(()=>document.documentElement.classList.contains('pc-layout'));
 // PC has no rail lens: the search button's lens is the PC optical sample. The installed layout has no
 // search button, so there the scroll-to-top button (shown once the conversation is scrolled) is sampled.
 const tools=await page.locator('#chatToolsBtn').isVisible();if(pc&&!tools)await page.evaluate(()=>scrollTo(0,900));
 const opticalTarget=pc?(tools?'#chatToolsBtn':'#scrollTopBtn')+' .control-glass-surface':'#chatToolsBtn';
 await page.waitForFunction(selector=>{const e=document.querySelector(selector);return e&&getComputedStyle(e).backdropFilter.includes('url(')},opticalTarget);
 const optics=await page.locator(opticalTarget).first().evaluate(e=>getComputedStyle(e).backdropFilter);assert.match(optics,/url\(/,'Chromium uses actual SVG refraction');
 await page.emulateMedia({reducedMotion:'reduce'});await page.waitForFunction(()=>FrommGlass.count===0&&FrommControlGlass.snapshot.live===0);
 assert.deepEqual(errors,[]);results.push({viewport,geometry,optics:'SVG',keyboard:'pass'});await context.close();
 }
 for(const options of [{lowPower:true},{userAgent:'Mozilla/5.0 Version/18.0 Safari/605.1.15'}]){
  const {page,context,errors}=await open(browser,server.url,options);await page.waitForTimeout(150);
  if(options.lowPower){
   await page.waitForFunction(()=>document.querySelector('#chatToolsBtn .control-glass-surface')?.style.backdropFilter.includes('url('));
   assert.ok(await page.evaluate(()=>FrommGlass.count+FrommControlGlass.snapshot.live)>0,'low-memory devices retain actual SVG optics');
  }else{
   const filter=await page.locator('#chatToolsBtn .control-glass-surface').evaluate(e=>getComputedStyle(e).backdropFilter);
   assert.ok(!filter.includes('url('),'unsupported Safari-UA keeps its browser fallback');
  }
  assert.deepEqual(errors,[]);await context.close();
 }
 const accessibility=await open(browser,server.url);
 const cdp=await accessibility.context.newCDPSession(accessibility.page);
 await cdp.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-transparency',value:'reduce'}]});
 await accessibility.page.waitForFunction(()=>matchMedia('(prefers-reduced-transparency: reduce)').matches&&FrommGlass.count===0&&FrommControlGlass.snapshot.live===0);
 await accessibility.page.emulateMedia({forcedColors:'active'});await accessibility.page.waitForTimeout(80);
 assert.equal(await accessibility.page.evaluate(()=>FrommGlass.count+FrommControlGlass.snapshot.live),0);
 await accessibility.context.close();
 console.log(JSON.stringify(results));
}finally{await browser.close();await server.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
