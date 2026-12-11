'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {serve,open}=require('./helpers/phase3-fixture.cjs');
const out=process.env.GLASS_SETTINGS_DIR;
const preview='.glass-preview-lens';
async function show(page){await page.evaluate(()=>FrommGlowME.setRailOpen(true));await page.locator('#glassSettingsBtn').click();await page.locator('[data-settings-tab="glass"]').click();}
async function optics(page){return page.locator(preview).evaluate(el=>{
 const face=el.querySelector('.control-glass-surface')||el,id=/url\(["']?#([^"')]+)/.exec(face.style.backdropFilter)?.[1],filter=document.getElementById(id);
 return {scales:[...filter?.querySelectorAll('feDisplacementMap')||[]].map(node=>Number(node.getAttribute('scale'))),blur:Number(filter?.querySelector('feGaussianBlur')?.getAttribute('stdDeviation')),tint:face.style.backgroundColor};
});}
async function channels(page,expected,selector=preview){await page.waitForFunction(({selector,expected})=>{
 const el=document.querySelector(selector),face=el?.querySelector('.control-glass-surface')||el,id=/url\(["']?#([^"')]+)/.exec(face?.style.backdropFilter)?.[1],filter=document.getElementById(id),scales=[...filter?.querySelectorAll('feDisplacementMap')||[]].map(e=>Number(e.getAttribute('scale')));
 return scales.length===expected.length&&scales.every((n,i)=>Math.abs(n-expected[i])<.001);
},{selector,expected});}
// Displacement per colour channel: twice the refraction, spread by the fringe (chromatic %).
const rgb=(scale,fringe)=>fringe?[scale-scale*fringe*.0035,scale,scale+scale*fringe*.0035]:[scale];
(async()=>{const server=await serve(),browser=await chromium.launch(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{});try{
 for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
  const {page,context,errors}=await open(browser,server.url,{...viewport,lowPower:true}),pc=viewport.width>700;
  // PC preview (2026-12-07): the round sample stands for the scroll-top, ↓ and search buttons,
  // so it takes half the refraction and a fixed 35% fringe; the filter-menu sample takes the
  // menu's own recipe (+1 blur, +15 fringe). Touch keeps the plain lens with the raw values.
  const lens=(r,c)=>pc?rgb(2*Math.round(r/2),35):rgb(2*r,c),menu=(r,c)=>rgb(2*r,Math.min(100,c+15));
  const both=async(r,c)=>{await channels(page,lens(r,c));if(pc)await channels(page,menu(r,c),'.glass-preview-menu');};
  await page.evaluate(()=>setFilter('image'));
  await show(page);
  if(viewport.width>700){await page.waitForFunction(()=>FrommControlGlass.snapshot.live>0);const resources=await page.evaluate(()=>FrommControlGlass.snapshot);assert.equal(resources.limit,null,'no engine count limit');assert.equal(resources.builds-resources.disposed,resources.live);}
  else await page.waitForFunction(()=>FrommGlass.count>0,null,{timeout:3000});
  await both(34,0);
  const box=await page.locator('#glassSettingsDialog').boundingBox();assert.ok(box.width<=(pc?820:400)&&box.x>=0&&box.y>=0&&box.y+box.height<=viewport.height+1,'panel fits screen');
  assert.equal(await page.locator('#glassSettingsDialog').evaluate(el=>el.matches(':modal')),true);
  if(pc){
   // The PC window sits in the middle over a dimmed, blurred page (user request 2026-12-07).
   assert.ok(Math.abs(box.x+box.width/2-viewport.width/2)<2&&Math.abs(box.y+box.height/2-viewport.height/2)<2,'PC settings open centred');
   assert.equal(await page.evaluate(()=>{const r=document.querySelector('#sortBtn').getBoundingClientRect();return document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.id;}),'glassSettingsDialog','the page behind is covered while settings are open');
  }
  assert.equal(await page.locator('#glassSettingsDialog').evaluate(el=>getComputedStyle(el,'::backdrop').backdropFilter),pc?'blur(4px)':'none');
  await page.locator('[name="refraction"]').fill('80');await both(80,0);
  await page.locator('[name="blur"]').fill('6');await page.waitForFunction(selector=>{const el=document.querySelector(selector),face=el?.querySelector('.control-glass-surface')||el,id=/url\(["']?#([^"')]+)/.exec(face?.style.backdropFilter)?.[1];return Number(document.getElementById(id)?.querySelector('feGaussianBlur')?.getAttribute('stdDeviation'))===6;},preview);assert.equal((await optics(page)).blur,6,'small-control blur is not silently reduced');
  if(pc)await page.waitForFunction(()=>{const e=document.querySelector('.glass-preview-menu'),id=/url\(["']?#([^"')]+)/.exec(e?.style.backdropFilter)?.[1];return Number(document.getElementById(id)?.querySelector('feGaussianBlur')?.getAttribute('stdDeviation'))===7;});
  await page.locator('[name="blur"]').fill('0');
  await page.locator('[name="chromatic"]').fill('1');await both(80,1);
  await page.locator('[name="refraction"]').fill('20');await both(20,1);
  await page.locator('[name="chromatic"]').fill('50');await both(20,50);
  assert.match((await optics(page)).tint,/, 0\)$/,'RGB separation never adds a material tint');
  if(out){fs.mkdirSync(out,{recursive:true});await page.screenshot({path:path.join(out,'live-settings-'+viewport.width+'.png')});}
  await page.locator('[name="chromatic"]').fill('0');await both(20,0);
  // A range whose minimum is nonzero still paints exactly 0% at its minimum.
  for(const value of [80,150]){
   const slider=page.locator('[name="saturation"]');await slider.fill(String(value));await slider.scrollIntoViewIfNeeded();
   assert.equal(await slider.evaluate(el=>el.style.getPropertyValue('--glass-range-fill')),value===80?'0%':'100%');
   // The WebGL knob rests at the end the value names: sample the track on the other side, once it settles.
   await slider.evaluate(el=>new Promise(done=>{const t0=performance.now(),poll=()=>{const face=el.nextElementSibling?.glassFace;if(!face||face.settled()||performance.now()-t0>4000)done();else requestAnimationFrame(poll);};poll();}));
   const rect=await slider.boundingBox(),png=(await page.screenshot()).toString('base64');
   const sample=await page.evaluate(async({rect,png,value})=>{const image=new Image();image.src='data:image/png;base64,'+png;await image.decode();const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);const pixel=[...ctx.getImageData(Math.floor(rect.x+rect.width*(value===80?.85:.15)),Math.floor(rect.y+rect.height/2),1,1).data].slice(0,3),probe=document.createElement('span');probe.style.color=value===80?'var(--theme-selected)':'var(--theme-accent)';document.body.append(probe);const expected=getComputedStyle(probe).color.match(/[\d.]+/g).slice(0,3).map(Number);probe.remove();return{pixel,expected};},{rect,png,value});
   assert.ok(sample.pixel.every((channel,i)=>Math.abs(channel-sample.expected[i])<5),'actual track pixels agree with min/max fill: '+JSON.stringify(sample));
  }
  for(const theme of ['glow','aqua','sky','lavender','neutral','classic']){
   await page.evaluate(theme=>FrommThemes.set(theme),theme);
   await both(20,0);assert.equal(await page.locator('#scrollTopBtn').evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)',theme+' top button remains clear');
  }
  await page.locator('#glassEnabled').uncheck();await page.waitForFunction(()=>FrommControlGlass.snapshot.live===0&&FrommGlass.count===0&&FrommGlass.preview===0);
  await page.locator('#glassEnabled').check();await both(20,0);
  await page.emulateMedia({reducedMotion:'reduce'});await page.waitForFunction(()=>FrommControlGlass.snapshot.live===0&&FrommGlass.count===0&&FrommGlass.preview===0);
  assert.deepEqual(errors,[]);await context.close();console.log(viewport.width+': low-memory full-strength optics, 1%/50%/0% RGB, exact range endpoints, six clear themes, live preview and accessibility PASS');
 }
}finally{await browser.close();await server.close();}})().catch(error=>{console.error(error);process.exitCode=1;});
