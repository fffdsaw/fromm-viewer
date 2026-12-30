'use strict';
// The supplied calendar clip is reference only; recording contains synthetic Viewer data.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {serve,open,openRail,revealRail}=require('./helpers/phase3-fixture.cjs');
(async()=>{
 const server=await serve(),browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{})}),out=process.env.CONVERSATION_DIR;
 const high={newContext:async options=>{const context=await browser.newContext({...options,...(out?{recordVideo:{dir:path.join(out,'rail-motion'),size:{width:1440,height:900}}}:{})});await context.addInitScript(()=>{Object.defineProperty(navigator,'deviceMemory',{get:()=>8});Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>8})});return context}};
 try{for(const cfg of [{width:1440},{width:780,installed:true}]){
  const {page,context,errors}=await open(high,server.url,cfg);await openRail(page);await page.waitForTimeout(350);
  const artist=await page.locator('.room.active').evaluate(e=>({background:getComputedStyle(e).backgroundColor,shadow:getComputedStyle(e).boxShadow,outline:getComputedStyle(e.querySelector('.rail-avatar')).outline}));
  await page.locator('[data-glow-nav="sound"]').hover();await page.waitForFunction(()=>{const face=document.querySelector('.rail-lens-surface'),id=/url\(["']?#([^"')]+)/.exec(face?.style.backdropFilter)?.[1];return document.querySelector('.rail-pointer-light')?.dataset.controlOptics==='engine'&&document.getElementById(id)?.querySelector('feImage[result="specMap"]')});await page.waitForTimeout(350);
  const single=await page.evaluate(()=>{
   const carrier=document.querySelector('.rail-pointer-light'),face=carrier.querySelector('.rail-lens-surface'),css=getComputedStyle(carrier),faces=[...document.querySelectorAll('.glowme-nav .control-glass-surface')].filter(el=>getComputedStyle(el).visibility!=='hidden'&&Number(getComputedStyle(el).opacity)>0&&Number(getComputedStyle(el.parentElement).opacity)>0);
   return{faces:faces.length,carrierShadow:css.boxShadow,carrierBorder:css.borderColor,pseudo:[carrier,face].flatMap(el=>['::before','::after'].map(p=>getComputedStyle(el,p).content)),padding:getComputedStyle(face).padding,mask:getComputedStyle(face).maskImage};
  });
  assert.equal(single.faces,1,'one visible menu optical face while tracking');assert.ok(single.carrierShadow.includes('inset'),'moving carrier has a visible theme rim');assert.notEqual(single.carrierBorder,'rgba(0, 0, 0, 0)','hover outline remains distinct from the selected row');assert.ok(single.pseudo.every(content=>content==='none'),'no nested rim decorations');assert.equal(single.padding,'0px');assert.equal(single.mask,'none','continuous displacement replaces the thin alpha-mask crossfade');
  // Its size at rest is measured once the lens has sprung back: on a slow machine 0.35s is not enough for that.
  await page.waitForFunction(()=>{const lens=document.querySelector('.rail-pointer-light');return lens.dataset.target==='sound'&&/scale\(1, 1\)/.test(lens.style.transform);});
  const mapId=await page.locator('.rail-lens-surface').evaluate(e=>/url\(["']?#([^"')]+)/.exec(e.style.backdropFilter)[1]),before=await page.locator('.rail-pointer-light').boundingBox(),builds=await page.evaluate(()=>FrommControlGlass.snapshot.builds);
  await page.locator('[data-glow-nav="image"]').hover();
  const samples=await page.evaluate(async()=>{const light=document.querySelector('.rail-pointer-light'),samples=[],start=performance.now();return new Promise(resolve=>{function frame(){const box=light.getBoundingClientRect();samples.push({time:performance.now()-start,top:box.top,height:box.height});if(performance.now()-start<400)requestAnimationFrame(frame);else resolve(samples)}requestAnimationFrame(frame)})});
  const target=await page.locator('[data-glow-nav="image"]').boundingBox(),last=samples.at(-1);assert.ok(samples.length>=5);// Centred on the pointer; on PC the lens is an artist row high (user choice A, 2026-12-11), so compare centres.
  const mid=target.y+target.height/2;assert.ok(samples.every(sample=>Math.abs(sample.top+sample.height/2-mid)<1),'lens tracks the completed pointer input without a settling loop');assert.ok(Math.abs(last.top+last.height/2-mid)<4,JSON.stringify({last,target}));// Liquid look (2026-12-11): it may stretch along the move (bounded), then springs back to its size.
  assert.ok(samples.every(sample=>sample.height<before.height*1.3),'bounded stretch');await page.waitForFunction(()=>/scale\(1, 1\)/.test(document.querySelector('.rail-pointer-light').style.transform));assert.ok(Math.abs((await page.locator('.rail-pointer-light').boundingBox()).height-before.height)<.1,'back to its size at rest');
  assert.equal(await page.evaluate(()=>FrommControlGlass.snapshot.builds),builds);assert.equal(await page.locator('.rail-lens-surface').evaluate(e=>/url\(["']?#([^"')]+)/.exec(e.style.backdropFilter)[1]),mapId);
  // Liquid look (user request, 2026-12-11): the settled lens magnifies the menu text under its centre,
  // so taking the displacement away changes it.
  await page.locator('[data-glow-nav="sound"]').hover();await page.waitForTimeout(350);
  const centre=await page.locator('[data-glow-nav="sound"] span').boundingBox(),centreClip={x:centre.x,y:centre.y,width:centre.width,height:centre.height},displacement=page.locator(`#${mapId} feDisplacementMap`),normalScales=await displacement.evaluateAll(es=>es.map(e=>e.getAttribute('scale')));
  const centreOptical=await page.screenshot({clip:centreClip});
  if(out)await page.screenshot({path:path.join(out,'clear-centre-'+cfg.width+'.png')});
  await displacement.evaluateAll(es=>es.forEach(e=>e.setAttribute('scale','0')));await page.waitForTimeout(80);
  assert.ok(!centreOptical.equals(await page.screenshot({clip:centreClip})),'the settled lens magnifies the menu text under its centre');
  await displacement.evaluateAll((es,values)=>es.forEach((e,i)=>e.setAttribute('scale',values[i])),normalScales);
  // Freeze the live carrier precisely where its top edge crosses a text glyph.
  await page.locator('[data-glow-nav="sound"]').hover();await page.waitForTimeout(350);
  const videoLabel=await page.locator('[data-glow-nav="video"] span').boundingBox(),lensHeight=(await page.locator('.rail-pointer-light').boundingBox()).height;
  await page.locator('[data-glow-nav="video"]').hover();await page.mouse.move(videoLabel.x+videoLabel.width/2,videoLabel.y+videoLabel.height/2+lensHeight/2,{steps:12});await page.waitForTimeout(100);
  assert.equal(await page.locator('.rail-pointer-light').evaluate(e=>getComputedStyle(e).pointerEvents),'none');
  const label=await page.locator('[data-glow-nav="video"] span').boundingBox(),clip={x:Math.max(0,label.x-4),y:Math.max(0,label.y-5),width:label.width+8,height:label.height+10};
  const refracted=await page.screenshot({clip}),map=page.locator(`#${mapId} feDisplacementMap`),scales=await map.evaluateAll(es=>es.map(e=>e.getAttribute('scale')));assert.equal(scales.length,3);assert.ok(scales.every(value=>Number(value)>0));
  if(out){fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'glyph-refracted-'+cfg.width+'.png'),refracted)}
  await map.evaluateAll(es=>es.forEach(e=>e.setAttribute('scale','0')));await page.waitForTimeout(80);const plain=await page.screenshot({clip});assert.equal(refracted.equals(plain),false,'real SVG displacement bends menu lettering, without an injected light field');
  if(out)fs.writeFileSync(path.join(out,'glyph-zero-'+cfg.width+'.png'),plain);
  await map.evaluateAll((es,values)=>es.forEach((e,i)=>e.setAttribute('scale',values[i])),scales);
  await page.mouse.move(600,350);await page.mouse.up();
  // The menu click finishes asynchronously: it re-enables the button, closes the rail and lets the button lose focus,
  // which arms the rail's 160ms focus-leave close. Wait for all of that so it cannot close the rail reopened below.
  await page.evaluate(()=>{const rail=document.querySelector('#sidebar');window.__railFocus=window.__railBlur=false;rail.addEventListener('focusin',()=>window.__railFocus=true,{once:true});rail.addEventListener('focusout',()=>window.__railBlur=true,{once:true});});
  // PC: the pointer left the card above, so it slides out; bring it back from the left edge first.
  await revealRail(page);
  await page.locator('[data-glow-nav="video"]').click();await page.waitForFunction(()=>{const b=document.querySelector('[data-glow-nav="video"]');return state.filter==='video'&&b?.getAttribute('aria-current')==='page'&&!b.disabled&&(!document.documentElement.classList.contains('sidebar-open')||document.documentElement.classList.contains('pc-layout'))&&(!window.__railFocus||window.__railBlur);});assert.equal(await page.locator('[data-glow-nav="video"]').getAttribute('aria-current'),'page','lens never intercepts menu clicks');
  // PC: the card never collapses; its current artist is a glow pill with a 2px accent photo ring (user choice "합침 ②"); a collapsed rail rings the avatar.
  if(await page.evaluate(()=>document.documentElement.classList.contains('pc-layout')))assert.deepEqual(await page.locator('.room.active .rail-avatar').evaluate(e=>[getComputedStyle(e).outlineStyle,getComputedStyle(e).outlineWidth]),['solid','2px'],'the PC card rings the current artist in the accent');
  else assert.equal(await page.locator('.room.active .rail-avatar').evaluate(e=>getComputedStyle(e).outlineWidth),'2px','collapsed artist uses its single outline');await page.evaluate(()=>FrommGlowME.setRailOpen(true));
  // Measure the open rail only after its width transition has really ended (a busy machine can start it late).
  await page.waitForFunction(()=>document.documentElement.classList.contains('sidebar-open')&&!FrommGlowME.railAnimating&&!document.querySelector('#sidebar').getAnimations({subtree:true}).some(a=>a instanceof CSSTransition&&a.playState==='running'));
  assert.deepEqual(await page.locator('.room.active').evaluate(e=>({background:getComputedStyle(e).backgroundColor,shadow:getComputedStyle(e).boxShadow,outline:getComputedStyle(e.querySelector('.rail-avatar')).outline})),artist);
  await page.mouse.move(600,350);
  assert.ok(await page.evaluate(()=>[...document.querySelectorAll('.glowme-nav .control-glass-surface')].filter(el=>getComputedStyle(el).visibility!=='hidden'&&Number(getComputedStyle(el).opacity)>0&&Number(getComputedStyle(el.parentElement).opacity)>0).length)<=1,'leave hands back to the selected face without a second fading lens');
  await page.emulateMedia({reducedMotion:'reduce'});await openRail(page);await page.locator('[data-glow-nav="sound"]').hover();assert.equal(await page.locator('.rail-pointer-light').isVisible(),false);assert.deepEqual(errors,[]);
  await context.close();console.log(`${cfg.width}${cfg.installed?' PWA simulation':''}: direct pointer tracking, no stretch/settle, real glyph refraction, one stable map, clickable routes, unchanged artists and reduced motion PASS`);
 }}finally{await browser.close();await server.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
