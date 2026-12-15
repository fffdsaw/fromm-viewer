'use strict';
// PC glass that is not on a card = the liquid-glass library's WebGL engine (js/web-webgl-glass.js), forced
// on with fromm.webglGlass.v1 (no GPU here). Card play/download buttons keep their fixed glass and spring.
// Synthetic page only.
const http=require('node:http'),{chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {serve,open}=require('./helpers/phase3-fixture.cjs');
const out=process.env.WEBGL_SURFACES_DIR;
async function shot(page,name,clip){if(out){fs.mkdirSync(out,{recursive:true});await page.screenshot({path:path.join(out,name+'.png'),...(clip?{clip}:{})});}}
const drawn=(page,selector)=>page.waitForFunction(s=>{const e=document.querySelector(s);return !!e&&e.hasAttribute('data-webgl-glass')&&e.hasAttribute('data-glass-ready')&&!!e.querySelector(':scope>canvas[data-glass-canvas]');},selector,{timeout:20000});
const faces=page=>page.evaluate(()=>[...document.querySelectorAll('[data-webgl-glass]')].map(e=>e.id||e.parentElement.id||e.className.split(' ')[0]));
(async()=>{const server=await serve(),browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{})});
try{
 const forced=mode=>({newContext:async options=>{const c=await browser.newContext(options);await c.addInitScript(m=>localStorage.setItem('fromm.webglGlass.v1',m),mode);return c;}});
 // Rolled back ('off', as on a machine without a GPU): the Meapri/CSS glass, no WebGL surface.
 {const {page,context,errors}=await open(forced('off'),server.url,{width:1440,height:900});await page.waitForTimeout(2500);
  assert.deepEqual(await faces(page),[],'no WebGL surface without the WebGL glass');
  assert.deepEqual(errors,[]);await context.close();}
 const {page,context,errors}=await open(forced('on'),server.url,{width:1440,height:900});
 await page.waitForFunction(()=>document.querySelector('.viewer-header')?.hasAttribute('data-glass-ready'),null,{timeout:20000});
 // Header round control: a lens without a fringe over the bar's own colour; its CSS drop steps aside.
 await drawn(page,'#scanBtn');
 const scan=await page.locator('#scanBtn').evaluate(e=>({bg:getComputedStyle(e).backgroundColor,shadow:getComputedStyle(e).boxShadow,canvas:getComputedStyle(e.querySelector(':scope>canvas')).pointerEvents}));
 assert.deepEqual(scan,{bg:'rgba(0, 0, 0, 0)',shadow:'none',canvas:'none'},'the WebGL lens replaces the CSS drop and never takes clicks');
 assert.deepEqual(await page.evaluate(()=>FrommWebglGlass.own),['plain']);
 // Held, the button is squashed (scale 1.04×.88): its lens stays on while the header changes meanwhile
 // (user report 2026-12-15: after a click the refresh button lost its glass until a click elsewhere).
 {const b=await page.locator('#scanBtn').boundingBox();
  await page.locator('#scanBtn').evaluate(e=>{e.disabled=false;e.addEventListener('click',ev=>{ev.preventDefault();ev.stopImmediatePropagation();},{capture:true,once:true});});
  await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();
  await page.waitForFunction(()=>/0\.88/.test(getComputedStyle(document.querySelector('#scanBtn')).transform),null,{timeout:5000});
  await page.evaluate(()=>{document.querySelector('#scanState').textContent+=' ';});await page.waitForTimeout(300);
  assert.equal(await page.locator('#scanBtn>canvas[data-glass-canvas]').count(),1,'the held button keeps its lens');
  await page.mouse.up();await page.mouse.move(900,500);}
 // Sidebar: the moving lens follows the pointer and is a WebGL lens over the menu.
 await page.evaluate(()=>FrommGlowME.setRailOpen(true));await page.waitForTimeout(400);
 const row=await page.locator('[data-glow-nav="image"]').boundingBox();
 await page.mouse.move(row.x+row.width/2,row.y+row.height/2);
 await drawn(page,'.rail-pointer-light>.rail-lens-surface');
 const lens=await page.locator('.rail-pointer-light').evaluate(e=>{const r=e.getBoundingClientRect();return {top:r.top,height:r.height,host:e.hasAttribute('data-webgl-host'),border:getComputedStyle(e).borderTopColor};});
 assert.ok(Math.abs(lens.top+lens.height/2-(row.y+row.height/2))<8,'the lens sits on the hovered row: '+JSON.stringify(lens));
 assert.equal(lens.host,true);assert.equal(lens.border,'rgba(0, 0, 0, 0)','the CSS lens rim steps aside');
 const nav=await page.locator('.glowme-nav').boundingBox();
 await shot(page,'rail',{x:nav.x-6,y:row.y-60,width:nav.width+12,height:170});
 // The artist rows are in the lens's picture too (user report, 2026-12-15: an empty pill over them).
 const artist=await page.locator('#rooms .room').nth(1).boundingBox();
 await page.mouse.move(artist.x+artist.width*.6,artist.y+artist.height/2);
 await page.waitForFunction(y=>{const r=document.querySelector('.rail-pointer-light').getBoundingClientRect();return Math.abs(r.top+r.height/2-y)<8;},artist.y+artist.height/2,{timeout:10000});
 await page.waitForTimeout(1500);
 const ink=await page.locator('.rail-lens-surface>canvas[data-glass-canvas]').evaluate(c=>{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i+3]>200&&d[i]+d[i+1]+d[i+2]<300)n++;return n;});
 assert.ok(ink>40,'the artist row shows in the lens: '+ink+' dark pixels');
 // It reaches a little past the row, so the avatar sits inside the glass (user request 2026-12-15).
 const reach=await page.evaluate(()=>{const l=document.querySelector('.rail-pointer-light').getBoundingClientRect(),r=document.querySelectorAll('#rooms .room')[1].getBoundingClientRect();return [Math.round(r.left-l.left),Math.round(l.right-r.right),Math.round(l.height-r.height)];});
 assert.deepEqual(reach,[6,6,4],'the lens is a little wider and taller than the row');
 await shot(page,'rail-artist',{x:nav.x-6,y:artist.y-60,width:nav.width+12,height:170});
 await page.mouse.move(900,500);
 // Photos load with CORS so the glass draws them as they are, without a second download.
 await page.evaluate(()=>{state.filter='image';render();});
 await page.waitForFunction(()=>{const all=[...document.querySelectorAll('.gallery-image')].slice(0,6);return all.length===6&&all.every(i=>i.complete&&i.naturalWidth>0);},null,{timeout:15000});
 const photos=await page.evaluate(()=>[...document.querySelectorAll('.gallery-image')].slice(0,6).map(i=>{let clean=true;try{const c=document.createElement('canvas').getContext('2d');c.drawImage(i,0,0,1,1);c.getImageData(0,0,1,1);}catch{clean=false;}return i.getAttribute('crossorigin')+','+clean;}));
 assert.deepEqual([...new Set(photos)],['anonymous,true'],'photos are drawable: '+JSON.stringify(photos));
 // A server without CORS: the photo loads again without it, before the site's own recovery.
 {const plain=http.createServer((q,r)=>{r.writeHead(200,{'content-type':'image/svg+xml'});r.end('<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="#c33"/></svg>');});
  await new Promise(r=>plain.listen(0,'localhost',r));const at='http://localhost:'+plain.address().port;
  await page.route(at+'/**',r=>r.continue());
  const fallback=await page.evaluate(async src=>{const i=document.createElement('img');i.onerror=()=>{i.dataset.siteRecovery='1';};i.setAttribute('crossorigin','anonymous');i.dataset.mediaCors='';i.src=src;document.body.append(i);
   for(let k=0;k<100&&!(i.complete&&i.naturalWidth);k++)await new Promise(r=>setTimeout(r,50));const out=[i.naturalWidth,i.hasAttribute('crossorigin'),i.dataset.siteRecovery||'none'];i.remove();return out;},at+'/plain.svg');
  plain.close();
  assert.deepEqual(fallback,[8,false,'none'],'a photo without CORS loads plainly');}
 await page.evaluate(()=>{state.filter='all';render();});
 // Scroll-to-top: one WebGL lens (its fixed clear face draws nothing more).
 await page.evaluate(()=>scrollTo(0,900));
 await drawn(page,'#scrollTopBtn>.control-glass-surface');
 assert.equal(await page.locator('#scrollTopBtn canvas[data-glass-canvas]').count(),1,'one lens on scroll-to-top');
 // Save-result card: frosted WebGL panel.
 await page.evaluate(()=>showSaveResult(10,[],10));
 await drawn(page,'#saveResultModal .save-result-card');
 const card=await page.locator('#saveResultModal .save-result-card').evaluate(e=>({bg:getComputedStyle(e).backgroundColor,filter:getComputedStyle(e).backdropFilter}));
 assert.deepEqual(card,{bg:'rgba(0, 0, 0, 0)',filter:'none'});
 await shot(page,'save-card');
 await page.evaluate(()=>{document.querySelector('#saveResultModal').hidden=true;});
 await page.waitForFunction(()=>!document.querySelector('#saveResultModal .save-result-card[data-webgl-glass]'),null,{timeout:10000});
 // Settings dialog: WebGL sheet, preview menu/card/lens; the slider knob at rest is the switch knob's size.
 await page.evaluate(()=>FrommGlowME.setRailOpen(true));await page.waitForTimeout(300);
 await page.locator('#glassSettingsBtn').click();await page.locator('[data-settings-tab="glass"]').click();
 await drawn(page,'#glassSettingsDialog');
 await drawn(page,'#glassSettingsDialog .glass-preview-menu');await drawn(page,'#glassSettingsDialog .glass-preview-card');
 assert.deepEqual((await page.evaluate(()=>FrommWebglGlass.own)).sort(),['plain','sheet']);
 await shot(page,'settings');
 // The sliders reach the WebGL glass: a change redraws the preview.
 const before=await page.locator('#glassSettingsDialog .glass-preview-menu>canvas').evaluate(c=>c.toDataURL().length);
 await page.evaluate(()=>FrommGlassSettings.set({refraction:80,chromatic:100,opacity:60},{immediate:true}));
 await page.waitForFunction(b=>document.querySelector('#glassSettingsDialog .glass-preview-menu>canvas').toDataURL().length!==b,before,{timeout:10000});
 await page.evaluate(()=>FrommGlassSettings.reset());
 await page.keyboard.press('Escape');
 await page.waitForFunction(()=>!document.querySelector('#glassSettingsDialog[data-webgl-glass]'),null,{timeout:10000});
 // Glass off: every WebGL surface goes.
 await page.evaluate(()=>FrommGlassSettings.set({enabled:false},{immediate:true}));
 await page.waitForFunction(()=>!document.querySelector('[data-webgl-glass]'),null,{timeout:10000});
 await page.evaluate(()=>FrommGlassSettings.set({enabled:true},{immediate:true}));
 assert.deepEqual(errors,[]);await context.close();
 // Card buttons: spring on hover/press, the voice card's download stays light under the pointer.
 {const {page,context,errors}=await open(forced('off'),server.url,{width:1440,height:900});await page.waitForTimeout(1200);
  await page.evaluate(()=>{state.chatHistoryComplete=true;state.hasMoreMessages=false;state.messages=[{messageId:'v1',userType:'star',type:'sound',content:'https://fixture.test/voice.wav',createdAt:1791534600000}];state.chatMessages=state.messages;setFilter('all');FrommViewState.cancel();scrollTo(0,0);});
  const dl=page.locator('.chat-sound-download').first();await dl.waitFor();await dl.scrollIntoViewIfNeeded();
  const b=await dl.boundingBox();await page.mouse.move(b.x+b.width/2,b.y+b.height/2);
  await page.waitForFunction(()=>getComputedStyle(document.querySelector('.chat-sound-download')).scale==='1.1',null,{timeout:5000});
  const bg=await dl.evaluate(e=>getComputedStyle(e).backgroundColor.match(/[\d.]+/g).map(Number));
  assert.ok((bg[3]??1)<.3||bg[0]>200&&bg[1]>200&&bg[2]>200,'download hover stays light: '+bg);
  await dl.evaluate(e=>e.addEventListener('click',ev=>{ev.preventDefault();ev.stopImmediatePropagation();},{capture:true,once:true}));
  await page.mouse.down();
  await page.waitForFunction(()=>getComputedStyle(document.querySelector('.chat-sound-download')).scale==='0.88',null,{timeout:5000});
  await page.mouse.up();
  assert.equal(await page.locator('.chat-sound-download[data-webgl-glass],.chat-sound-download [data-webgl-glass]').count(),0,'card buttons never take WebGL');
  assert.deepEqual(errors,[]);await context.close();}
 // Phones keep their glass.
 {const {page,context,errors}=await open(forced('on'),server.url,{width:390,height:844});await page.waitForTimeout(2500);
  assert.deepEqual(await faces(page),[],'no WebGL surface on a phone');assert.deepEqual(errors,[]);await context.close();}
 console.log('webgl surfaces: ok');
}finally{await browser.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
