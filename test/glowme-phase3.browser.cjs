'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {serve,open,revealRail}=require('./helpers/phase3-fixture.cjs');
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
 // PC: the rail is a card below the header that the left edge brings in (no toggle); elsewhere the toggle opens it on the current item.
 const card=await page.evaluate(()=>document.documentElement.classList.contains('pc-layout'));
 if(card){
  assert.equal(await page.evaluate(()=>document.documentElement.classList.contains('sidebar-open')&&document.querySelector('#sidebar').getBoundingClientRect().right<=0),true,'PC card keeps its open form out of view at rest');
  await revealRail(page);
  assert.equal(await page.locator('#sidebarToggleBtn').isVisible(),false,'no rail toggle on PC');
  await page.locator('.glowme-nav [data-glow-nav="all"]').focus();
 }else{await page.locator('#sidebarToggleBtn').focus();await page.keyboard.press('Enter');await page.waitForTimeout(230);}
 assert.equal(await page.evaluate(()=>document.activeElement.dataset.glowNav),'all');
 const after=await page.locator('#timeline').boundingBox();assert.ok(Math.abs(after.width-base.width)<1);
 const pageY=await page.evaluate(()=>scrollY),navY=(await page.locator('.glowme-nav').boundingBox()).y;
 await page.locator('#rooms').hover();await page.mouse.wheel(0,250);await page.waitForTimeout(120);
 assert.ok(await page.locator('#rooms').evaluate(e=>e.scrollTop)>0,'wheel scrolls artists');
 await page.locator('#rooms').evaluate(e=>e.scrollTop=e.scrollHeight);await page.mouse.wheel(0,300);await page.waitForTimeout(120);
 assert.equal(await page.evaluate(()=>scrollY),pageY,'artist boundary does not scroll the conversation');
 assert.equal((await page.locator('.glowme-nav').boundingBox()).y,navY,'nine navigation entries remain fixed');
 const scroll=await page.evaluate(()=>{const e=document.querySelector('#rooms');e.scrollTop=200;return e.scrollTop;});assert.ok(scroll>0);
 if(card){
  // Escape puts the card away (its open form stays) and the focus leaves with it.
  await page.keyboard.press('Escape');await page.waitForFunction(()=>!FrommGlowME.cardShown&&document.querySelector('#sidebar').getBoundingClientRect().right<=0);
  assert.equal(await page.evaluate(()=>document.querySelector('#sidebar').contains(document.activeElement)),false);
  assert.equal(await page.evaluate(()=>document.documentElement.classList.contains('sidebar-open')),true);
  await revealRail(page);
 }else{
  await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>document.activeElement.id),'sidebarToggleBtn');
  await page.keyboard.press('Enter');await page.waitForTimeout(230);
 }
 assert.equal(await page.locator('#rooms').evaluate(e=>e.scrollTop),scroll);
 const geometry=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth,rail:document.querySelector('#sidebar').getBoundingClientRect().toJSON(),artists:document.querySelector('#rooms').getBoundingClientRect().toJSON(),nav:document.querySelector('.glowme-nav').getBoundingClientRect().toJSON()}));
 assert.equal(geometry.overflow,false);assert.ok(geometry.artists.height>=40);assert.ok(geometry.nav.bottom<=geometry.artists.top);
 if(process.env.PHASE3_SCREENSHOT_DIR){fs.mkdirSync(process.env.PHASE3_SCREENSHOT_DIR,{recursive:true});await page.screenshot({path:path.join(process.env.PHASE3_SCREENSHOT_DIR,`rail-${viewport.width}${viewport.installed?'-pwa':''}.png`)});}
 await page.keyboard.press('Escape');
 if(await page.evaluate(()=>document.documentElement.classList.contains('pc-layout'))){
  // The card sits below the header and under it in the stack (header menus open over it); pointing
  // into it changes nothing: same width, same rows, the aimed artist stays the click target.
  await page.locator('#rooms').evaluate(el=>{el.scrollTop=0;});await revealRail(page);
  const artistTarget=page.locator('#rooms .room').nth(2),before=await artistTarget.boundingBox(),railBefore=await page.locator('#sidebar').boundingBox();
  const aim={x:before.x+Math.min(24,before.width/2),y:before.y+before.height/2};
  await page.mouse.move(aim.x,aim.y,{steps:4});await page.waitForTimeout(400);
  assert.deepEqual(await artistTarget.boundingBox(),before,'artist rows stay put under the pointer');
  assert.deepEqual(await page.locator('#sidebar').boundingBox(),railBefore,'the card keeps its size');
  assert.equal(await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('#rooms .room')?.getAttribute('aria-label')||null,aim),await artistTarget.getAttribute('aria-label'));
  await page.mouse.move(900,400);await page.waitForTimeout(310);
  const layers=await page.evaluate(()=>{const rail=document.querySelector('#sidebar'),header=document.querySelector('.viewer-header');
   return {rail:Number(getComputedStyle(rail).zIndex),header:Number(getComputedStyle(header).zIndex),top:rail.getBoundingClientRect().top};});
  // The card starts at the window top, over the header's left end (it no longer follows the header's rows).
  assert.ok(layers.rail>layers.header&&Math.round(layers.top)===12,'card from the top, over the header: '+JSON.stringify(layers));
  console.log('PC rail card stays put under the pointer, from the window top PASS');
 }
 if(!viewport.installed){await page.locator('#chatToolsBtn').click();assert.equal(await page.locator('#chatToolsPanel').getAttribute('aria-hidden'),'false');
 if(!card)await page.waitForFunction(()=>document.querySelector('#sidebar').getBoundingClientRect().width<=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--rail-width'))+1);
 const panelBox=await page.locator('#chatToolsPanel').boundingBox(),railBox=await page.locator('#sidebar').boundingBox();
 assert.ok(panelBox.x>=railBox.x+railBox.width,'search preserves access to the rail');
 await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>document.activeElement.id),'chatToolsBtn');}
 const pc=await page.evaluate(()=>document.documentElement.classList.contains('pc-layout'));
 const opticalTarget=pc?'.rail-pointer-light .control-glass-surface':'#chatToolsBtn';
 await page.waitForFunction(selector=>{const e=document.querySelector(selector);return e&&getComputedStyle(e).backdropFilter.includes('url(')},opticalTarget);
 const optics=await page.locator(opticalTarget).first().evaluate(e=>getComputedStyle(e).backdropFilter);assert.match(optics,/url\(/,'Chromium uses actual SVG refraction');
 await page.emulateMedia({reducedMotion:'reduce'});await page.waitForFunction(()=>FrommGlass.count===0&&FrommControlGlass.snapshot.live===0);
 assert.deepEqual(errors,[]);results.push({viewport,geometry,optics:'SVG',keyboard:'pass'});await context.close();
 }
 for(const options of [{lowPower:true},{userAgent:'Mozilla/5.0 Version/18.0 Safari/605.1.15'}]){
  const {page,context,errors}=await open(browser,server.url,options);await page.waitForTimeout(150);
  if(options.lowPower){
   await page.waitForFunction(()=>document.querySelector('.rail-lens-surface')?.style.backdropFilter.includes('url('));
   assert.ok(await page.evaluate(()=>FrommGlass.count+FrommControlGlass.snapshot.live)>0,'low-memory devices retain actual SVG optics');
  }else{
   const filter=await page.locator('.rail-lens-surface').evaluate(e=>getComputedStyle(e).backdropFilter);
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
