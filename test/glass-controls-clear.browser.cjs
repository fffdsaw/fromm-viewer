'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {serve,open}=require('./helpers/phase3-fixture.cjs');
const {plain}=require('./helpers/clear-controls.cjs'),{openArtistList}=require('./helpers/pc-header.cjs');
const output=process.env.CLEAR_CONTROLS_DIR;
(async()=>{const s=await serve(),b=await chromium.launch();try{
 for(const config of [{width:1440,height:900},{width:900,height:700,installed:true},{width:390,height:844}]){
  const {page:p,context,errors}=await open(b,s.url,config);await p.evaluate(()=>{setFilter('image');chooseDownloadItem('media',state.infiniteList[0]);});
  for(const theme of ['glow','aqua','sky','lavender','neutral','classic']){
   await p.evaluate(t=>FrommThemes.set(t),theme);await p.mouse.move(config.width-2,config.height-2);
   for(const selector of ['.card-download','#saveSelectedBtn','#selectAllBtn','#sortBtn'])if(await p.locator(selector).first().isVisible())await plain(p,selector);
   assert.equal(await p.locator('.capsule-save-control').evaluate(e=>getComputedStyle(e).backgroundColor),'rgba(0, 0, 0, 0)');
   assert.equal(await p.evaluate(()=>FrommGlowME.capsule.builds),0,'native Save never creates a capsule engine');
  }
  const action=await p.locator('.card-download').first().evaluate(e=>{window.preservedAction=e;const css=getComputedStyle(e);return {fill:css.backgroundColor,filter:css.backdropFilter,shadow:css.boxShadow};});
  const actionBuilds=await p.evaluate(()=>FrommFixedGlass.snapshot.builds);
  for(const patch of [{refraction:80,chromatic:100,blur:6,saturation:150,opacity:60,specular:60},{refraction:0,chromatic:0,blur:0,saturation:80,opacity:0,specular:0}]){
   await p.evaluate(patch=>FrommGlassSettings.set(patch,{immediate:true,persist:false}),patch);await p.waitForTimeout(120);
   assert.deepEqual(await p.locator('.card-download').first().evaluate(e=>{const css=getComputedStyle(e);return {fill:css.backgroundColor,filter:css.backdropFilter,shadow:css.boxShadow};}),action,'sliders cannot change CSS droplets');
  }
  assert.equal(await p.evaluate(()=>FrommFixedGlass.snapshot.builds),actionBuilds,'sliders do not bake ordinary action maps');assert.equal(await p.locator('.card-download').first().evaluate(e=>e===preservedAction),true);assert.equal(await p.locator('.card-download :is(feDisplacementMap,filter,.fixed-glass-surface)').count(),0);
  const selectAll=p.locator('#selectAllBtn');await selectAll.dispatchEvent('click');assert.ok(await p.evaluate(()=>state.selected.size)>1);assert.equal(await p.evaluate(()=>FrommFixedGlass.snapshot.builds),actionBuilds);
  if(config.width>700){
   assert.notEqual(await p.locator('#selectAllBtn').evaluate(e=>getComputedStyle(e,'::before').maskImage),'none','select-all uses its checkbox glyph inside the shared surface');
   const target=p.locator('#sortBtn'),box=await target.boundingBox();await p.mouse.move(box.x+4,box.y+6);await p.waitForTimeout(80);const first=await target.evaluate(e=>({x:e.style.getPropertyValue('--clear-pointer-x'),paint:getComputedStyle(e,'::before').backgroundImage}));await target.dispatchEvent('pointermove',{clientX:box.x+box.width-4,clientY:box.y+box.height-6,pointerType:'mouse'});await p.waitForFunction(x=>document.querySelector('#sortBtn').style.getPropertyValue('--clear-pointer-x')!==x,first.x);const second=await target.evaluate(e=>({x:e.style.getPropertyValue('--clear-pointer-x'),paint:getComputedStyle(e,'::before').backgroundImage}));assert.notEqual(first.x,second.x);assert.notEqual(first.paint,second.paint);assert.match(second.paint,/radial-gradient/);await plain(p,'#sortBtn');
   // PC has no rail (the artist ⌄ list replaces it): the list is one CSS pane that the global sliders cannot change.
   await openArtistList(p);const pane=()=>p.locator('#pcPicker').evaluate(e=>{const c=getComputedStyle(e);return {filter:c.backdropFilter,fill:c.backgroundColor,shadow:c.boxShadow};});
   const fixed=await pane();assert.equal(fixed.filter,'blur(24px) saturate(1.6)');
   for(const patch of [{refraction:0,thickness:4,blur:6,saturation:150,chromatic:0,opacity:0,specular:0},{refraction:20,thickness:28,chromatic:100,opacity:28,specular:60}]){await p.evaluate(patch=>FrommGlassSettings.set(patch,{immediate:true,persist:false}),patch);await p.waitForTimeout(180);assert.deepEqual(await pane(),fixed,'global sliders cannot change the artist list pane');}
   await p.keyboard.press('Escape');
   await p.evaluate(()=>FrommGlassSettings.set({enabled:false},{immediate:true,persist:false}));await p.waitForFunction(()=>FrommControlGlass.snapshot.live===0);await plain(p,'.card-download');await p.evaluate(()=>FrommGlassSettings.reset());
   await p.mouse.move(config.width-2,400);await p.evaluate(()=>scrollTo(0,900));await p.locator('#scrollTopBtn.visible').waitFor();
   // PC glass (this block is PC only, glass back on after reset): scroll-to-top wears a gentle engine lens and its clear CSS surface steps aside.
   {
    await p.waitForFunction(()=>{const e=document.querySelector('#scrollTopBtn'),face=e.querySelector(':scope>.control-glass-surface'),id=/url\(["']?#([^"')]+)/.exec(face?.style.backdropFilter||'')?.[1];return e.dataset.controlOptics==='engine'&&!!id&&!!document.getElementById(id);});
    assert.equal(await p.locator('#scrollTopBtn').evaluate(e=>[...e.querySelectorAll(':scope>.fixed-glass-surface')].every(s=>getComputedStyle(s).display==='none')),true,'scroll-to-top shows one lens, not a second clear surface');
   }
   await p.locator('#scrollTopBtn').click();await p.waitForFunction(()=>scrollY<2);
  }
  const download=p.waitForEvent('download');await p.locator('.card-download').first().click();assert.ok(fs.statSync(await(await download).path()).size>0,'native download still returns fixture bytes');
  if(output){fs.mkdirSync(output,{recursive:true});await p.screenshot({path:path.join(output,'clear-'+config.width+'.png')});}
  await p.emulateMedia({reducedMotion:'reduce'});await plain(p,'.card-download');await p.emulateMedia({forcedColors:'active'});await p.waitForFunction(()=>FrommFixedGlass.snapshot.count===0);await p.emulateMedia({forcedColors:'none'});await p.emulateMedia({reducedMotion:'no-preference'});await p.waitForTimeout(160);await plain(p,'.card-download');assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert.deepEqual(errors,[]);await context.close();console.log(config.width+': six palettes, native actions, immediate CSS droplets/zero optical maps, pointer glint, independent presets and accessibility PASS');
 }
}finally{await b.close();await s.close()}})().catch(e=>{console.error(e);process.exitCode=1});
