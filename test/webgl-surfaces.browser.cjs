'use strict';
// PC glass that is not on a card = the liquid-glass library's WebGL engine (js/web-webgl-glass.js), forced
// on with fromm.webglGlass.v1 (no GPU here). Card play/download buttons keep their fixed glass and spring.
// Synthetic page only.
const http=require('node:http'),{chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {serve,open}=require('./helpers/phase3-fixture.cjs');
const {seedCollection}=require('./helpers/collection-fixture.cjs');
const out=process.env.WEBGL_SURFACES_DIR;
async function shot(page,name,clip){if(out){fs.mkdirSync(out,{recursive:true});await page.screenshot({path:path.join(out,name+'.png'),...(clip?{clip}:{})});}}
const drawn=(page,selector)=>page.waitForFunction(s=>{const e=document.querySelector(s);return !!e&&e.hasAttribute('data-webgl-glass')&&e.hasAttribute('data-glass-ready')&&!!e.querySelector(':scope>canvas[data-glass-canvas]');},selector,{timeout:20000});
// Under WebGL a surface keeps no CSS rim of its own (border or inset line): the WebGL glass draws the one rim
// (user report 2026-12-20: menus and panels read as two panes of glass).
const rimless=(page,selector)=>page.locator(selector).first().evaluate(e=>({border:getComputedStyle(e).borderTopColor,inset:/inset/.test(getComputedStyle(e).boxShadow)}));
const NO_RIM={border:'rgba(0, 0, 0, 0)',inset:false};
const faces=page=>page.evaluate(()=>[...document.querySelectorAll('[data-webgl-glass]')].map(e=>e.id||e.parentElement.id||e.className.split(' ')[0]));
(async()=>{const server=await serve(),browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{})});
try{
 const forced=mode=>({newContext:async options=>{const c=await browser.newContext(options);await c.addInitScript(m=>localStorage.setItem('fromm.webglGlass.v1',m),mode);return c;}});
 // Rolled back ('off', as on a machine without a GPU): the Meapri/CSS glass, no WebGL surface.
 {const {page,context,errors}=await open(forced('off'),server.url,{width:1440,height:900});await page.waitForTimeout(2500);
  assert.deepEqual(await faces(page),[],'no WebGL surface without the WebGL glass');
  // The picture module loads with the glass off too; it makes no photo copies until a glass draws.
  assert.equal(await page.evaluate(async()=>(await import(new URL('vendor/liquid-glass-webgl/dom-snapshot.js?v=webgl14-20261230',location.href).href)).smallCopies.armed),false,'no photo copies with the WebGL glass off');
  assert.deepEqual(errors,[]);await context.close();}
 const {page,context,errors}=await open(forced('on'),server.url,{width:1440,height:900});
 await page.waitForFunction(()=>document.querySelector('.viewer-header')?.hasAttribute('data-glass-ready'),null,{timeout:20000});
 // The header card: no CSS border beside its WebGL rim, in a theme that draws one (Aqua) as in Glow ME.
 await page.evaluate(()=>FrommThemes.set('aqua'));await page.waitForTimeout(200);
 assert.equal((await rimless(page,'.viewer-header')).border,'rgba(0, 0, 0, 0)','the header keeps no CSS border under its WebGL card');
 await page.evaluate(()=>FrommThemes.set('glow'));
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
 // (Where the browser bends the header itself, web-mirror-glass.js, this is the first glass that draws the page.)
 await page.waitForFunction(async()=>(await import(new URL('vendor/liquid-glass-webgl/dom-snapshot.js?v=webgl14-20261230',location.href).href)).smallCopies.armed,null,{timeout:10000});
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
 // Large photos (user report 2026-12-15: the header glass lagged over a media list): the glass draws a small
 // copy of each, the part that shows at the size it shows, made off the main thread; it looks as the photo
 // drawn as it is, a photo turned by its file (EXIF orientation 6) included.
 {const jpeg=Buffer.from(await page.evaluate(async()=>{const c=new OffscreenCanvas(1600,1200),x=c.getContext('2d');
   for(const [f,l,t] of [['#d33',0,0],['#3a3',800,0],['#33d',0,600],['#ec3',800,600]]){x.fillStyle=f;x.fillRect(l,t,800,600);}
   return [...new Uint8Array(await (await c.convertToBlob({type:'image/jpeg',quality:.9})).arrayBuffer())];}));
  const exif=Buffer.from([0xFF,0xE1,0,0x22,0x45,0x78,0x69,0x66,0,0,0x4D,0x4D,0,0x2A,0,0,0,8,0,1,0x01,0x12,0,3,0,0,0,1,0,6,0,0,0,0,0,0]);
  const turned=Buffer.concat([jpeg.subarray(0,2),exif,jpeg.subarray(2)]);
  await page.route('https://big.test/**',r=>r.fulfill({contentType:'image/jpeg',headers:{'access-control-allow-origin':'*'},body:/turned/.test(r.request().url())?turned:jpeg}));
  await page.evaluate(()=>{window.__keptMessages=[state.messages,state.chatMessages];const t0=1791534600000;state.messages=Array.from({length:24},(_,i)=>({messageId:'big'+i,type:'image',userType:'star',content:`https://big.test/${i%2?'turned':'plain'}.jpg?i=${i}`,createdAt:t0-i*60000}));state.chatMessages=state.messages;state.filter='media';render();});
  // The first row in view (a gallery photo loads once it is on the screen).
  await page.evaluate(()=>{FrommViewState.cancel();scrollTo(0,0);});
  await page.waitForFunction(()=>{const all=[...document.querySelectorAll('.gallery-image')].slice(0,2);return all.length===2&&all.every(i=>i.complete&&i.naturalWidth>0);},null,{timeout:15000});
  const small=await page.evaluate(async()=>{
   const {drawDom,smallCopies}=await import(new URL('vendor/liquid-glass-webgl/dom-snapshot.js?v=webgl14-20261230',location.href).href);
   const imgs=[...document.querySelectorAll('.gallery-image')].slice(0,2);
   for(let k=0;k<100&&!imgs.every(i=>smallCopies.copyOf(i.currentSrc)?.bitmap);k++)await new Promise(r=>setTimeout(r,50));
   const pic=(img,off)=>{const r=img.getBoundingClientRect(),c=document.createElement('canvas');c.width=Math.ceil(r.width);c.height=Math.ceil(r.height);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);
    smallCopies.stats.off=off;drawDom(x,document.body,{origin:{left:r.left,top:r.top},region:{left:r.left,top:r.top,right:r.right,bottom:r.bottom}});smallCopies.stats.off=false;return x.getImageData(0,0,c.width,c.height).data;};
   return imgs.map(img=>{const r=img.getBoundingClientRect(),copy=smallCopies.copyOf(img.currentSrc),a=pic(img,true),b=pic(img,false);let d=0;for(let k=0;k<a.length;k+=4)d+=Math.abs(a[k]-b[k])+Math.abs(a[k+1]-b[k+1])+Math.abs(a[k+2]-b[k+2]);
    return {natural:img.naturalWidth+'x'+img.naturalHeight,fits:!!copy?.bitmap&&Math.abs(copy.bitmap.width-r.width*devicePixelRatio)<=2&&Math.abs(copy.bitmap.height-r.height*devicePixelRatio)<=2,meanDiff:+(d/(a.length/4)).toFixed(1)};});});
  assert.deepEqual(small.map(x=>[x.natural,x.fits]),[['1600x1200',true],['1200x1600',true]],'each photo has a small copy cut to its tile: '+JSON.stringify(small));
  assert.ok(small.every(x=>x.meanDiff<6),'the copy looks as the photo: '+JSON.stringify(small));
  await page.unroute('https://big.test/**');await page.evaluate(()=>{[state.messages,state.chatMessages]=window.__keptMessages;});}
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
 assert.deepEqual(await rimless(page,'#saveResultModal .save-result-card'),NO_RIM,'the save card keeps no CSS rim');
 await shot(page,'save-card');
 await page.evaluate(()=>{document.querySelector('#saveResultModal').hidden=true;});
 await page.waitForFunction(()=>!document.querySelector('#saveResultModal .save-result-card[data-webgl-glass]'),null,{timeout:10000});
 // Settings dialog: WebGL sheet, preview menu/card/lens; the slider knob at rest is the switch knob's size.
 await page.evaluate(()=>FrommGlowME.setRailOpen(true));await page.waitForTimeout(300);
 await page.locator('#glassSettingsBtn').click();await page.locator('[data-settings-tab="glass"]').click();
 await drawn(page,'#glassSettingsDialog');
 await drawn(page,'#glassSettingsDialog .glass-preview-menu');await drawn(page,'#glassSettingsDialog .glass-preview-card');
 assert.deepEqual((await page.evaluate(()=>FrommWebglGlass.own)).sort(),['plain','sheet']);
 for(const sel of ['#glassSettingsDialog','#glassSettingsDialog .glass-preview-menu','#glassSettingsDialog .glass-preview-card'])assert.deepEqual(await rimless(page,sel),NO_RIM,sel+' keeps no CSS rim');
 await shot(page,'settings');
 // The sliders reach the WebGL glass: a change redraws the preview.
 const before=await page.locator('#glassSettingsDialog .glass-preview-menu>canvas').evaluate(c=>c.toDataURL().length);
 await page.evaluate(()=>FrommGlassSettings.set({refraction:80,chromatic:100,opacity:60},{immediate:true}));
 await page.waitForFunction(b=>document.querySelector('#glassSettingsDialog .glass-preview-menu>canvas').toDataURL().length!==b,before,{timeout:10000});
 await page.evaluate(()=>FrommGlassSettings.reset());
 // 광택 all the way up (user report 2026-12-22: white lines and a bent band along the rim): on every glass here it is an
 // even soft light from the upper left. Next to 광택 0 no pixel gets darker, neighbours change alike (no line), the top
 // gains the most and the bottom next to nothing.
 await page.evaluate(()=>{window.__theme=document.documentElement.dataset.frommTheme;FrommThemes.set('classic');});
 await drawn(page,'#glassSettingsDialog');await drawn(page,'#glassSettingsDialog .glass-preview-menu');await drawn(page,'#glassSettingsDialog .glass-preview-card');await drawn(page,'#scanBtn');await page.waitForTimeout(1000);
 const gloss=await page.evaluate(async()=>{
  const glass={menu:'.glass-preview-menu>canvas',card:'.glass-preview-card>canvas',sheet:'#glassSettingsDialog>canvas[data-glass-canvas]',drop:'.glass-preview-lens canvas[data-glass-canvas]',round:'#scanBtn>canvas[data-glass-canvas]'};
  // (Where the browser bends the page itself, web-mirror-glass.js: what the button's filter makes of an even grey.)
  const mirror=document.querySelector('#scanBtn>[data-mirror-glass]');
  const mirrored=async()=>{const filter=document.querySelector(mirror.style.backdropFilter.match(/#[\w-]+/)[0]),at=async name=>{const i=new Image();i.src=filter.querySelector(`feImage[result="${name}"]`).getAttribute('href');await i.decode();
     const x=Object.assign(document.createElement('canvas'),{width:i.naturalWidth,height:i.naturalHeight}).getContext('2d',{willReadFrequently:true});x.drawImage(i,0,0);return x.getImageData(0,0,i.naturalWidth,i.naturalHeight);};
   const through=await at('through'),light=await at('light'),body=await at('body'),d=new Uint8ClampedArray(light.data);for(let i=0;i<d.length;i+=4){for(let c=0;c<3;c++)d[i+c]=light.data[i+c]+through.data[i+c]/2;d[i+3]=body.data[i+3];}return {w:light.width,h:light.height,d};};
  const grab=async specular=>{FrommGlassSettings.set({specular},{immediate:true});await new Promise(r=>setTimeout(r,1000));const got={};
   for(const k in glass){if(k==='round'&&mirror){got[k]=await mirrored();continue;}const c=document.querySelector(glass[k]),x=Object.assign(document.createElement('canvas'),{width:c.width,height:c.height}).getContext('2d',{willReadFrequently:true});x.drawImage(c,0,0);got[k]={w:c.width,h:c.height,d:x.getImageData(0,0,c.width,c.height).data};}return got;};
  const none=await grab(0),full=await grab(60),out={};
  for(const k in glass){const {w,h,d:a}=none[k],b=full[k].d,rows=[];let darkest=0,step=0;
   for(let y=0;y<h;y++){let sum=0,n=0,left=null;for(let x=0;x<w;x++){const i=(y*w+x)*4;if(a[i+3]<255||b[i+3]<255){left=null;continue;}
     const was=(a[i]+a[i+1]+a[i+2])/3,d=(b[i]+b[i+1]+b[i+2])/3-was,share=d/Math.max(20,255-was);darkest=Math.min(darkest,d);if(left!==null)step=Math.max(step,Math.abs(share-left));left=share;sum+=share;n++;}
    if(n>3)rows.push(sum/n);}
   out[k]={same:full[k].w===w&&full[k].h===h,darkest:+darkest.toFixed(1),step:+step.toFixed(3),top:+rows[0].toFixed(3),middle:+rows[rows.length>>1].toFixed(3),bottom:+rows.at(-1).toFixed(3)};}
  FrommGlassSettings.reset();return out;});
 console.log('광택 0 -> 60:',JSON.stringify(gloss));
 for(const [k,g]of Object.entries(gloss))assert.ok(g.same&&g.darkest>=-1&&g.step<.08&&g.top>.1&&g.top<=.17&&g.top>g.middle&&g.middle>g.bottom&&g.bottom<.03,`광택 on the ${k} is an even light from above: ${JSON.stringify(g)}`);
 await page.evaluate(()=>FrommThemes.set(window.__theme));
 await page.keyboard.press('Escape');
 await page.waitForFunction(()=>!document.querySelector('#glassSettingsDialog[data-webgl-glass]'),null,{timeout:10000});
 // Search/date panel: a WebGL sheet without its CSS rim or its inner ring.
 await page.evaluate(()=>FrommGlowME.setRailOpen(false));
 await page.evaluate(()=>document.querySelector('#chatToolsBtn').click());
 await drawn(page,'#chatToolsPanel');
 assert.deepEqual(await rimless(page,'#chatToolsPanel'),NO_RIM,'the search panel keeps no CSS rim');
 assert.equal(await page.locator('#chatToolsPanel').evaluate(e=>getComputedStyle(e,'::before').display),'none','nor its inner ring');
 // A pressed day or button answers by itself: the glass around it stays as it was (user report 2026-12-28: on the
 // dark theme each press whitened the panel around the pointer). The same for the header's glass.
 {await page.evaluate(()=>FrommThemes.set('classic'));await drawn(page,'#chatToolsPanel');await page.waitForFunction(()=>document.querySelector('.viewer-header>:is(canvas[data-glass-canvas],[data-mirror-glass])')&&document.querySelector('.viewer-header').hasAttribute('data-glass-ready'));await page.waitForTimeout(600);
  const day=page.locator('#dateCalendar .date-day:not(.other-month)').nth(9),at=await day.evaluate(e=>{const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};}),bar=await page.locator('.viewer-header').evaluate(e=>{const r=e.getBoundingClientRect();return {x:r.left+r.width*.6,y:r.top+4};});
  // The brightness of the glass itself, 24px around the pointer. (Where the browser bends the page itself: of the screen there.)
  const light=async(host,{x,y})=>await page.locator(host+'>[data-mirror-glass]').count()?page.evaluate(async([shot,x,y])=>{const i=new Image();i.src='data:image/png;base64,'+shot;await i.decode();const c=Object.assign(document.createElement('canvas'),{width:48,height:24}).getContext('2d',{willReadFrequently:true});c.drawImage(i,24-x,-y);const d=c.getImageData(0,0,48,24).data;let sum=0;for(let k=0;k<d.length;k+=4)sum+=d[k]+d[k+1]+d[k+2];return sum/(d.length/4*3);},[(await page.screenshot()).toString('base64'),Math.round(x),Math.round(y)]):page.evaluate(([host,x,y])=>{const c=document.querySelector(host+'>canvas[data-glass-canvas]'),r=c.getBoundingClientRect(),k=c.width/r.width,d=c.getContext('2d').getImageData(Math.round((x-r.left-24)*k),Math.round((y-r.top)*k),Math.round(48*k),Math.round(24*k)).data;let sum=0;for(let i=0;i<d.length;i+=4)sum+=d[i]+d[i+1]+d[i+2];return sum/(d.length/4*3);},[host,x,y]);
  for(const [host,p] of [['#chatToolsPanel',at],['.viewer-header',bar]]){
   await page.mouse.move(p.x,p.y);await page.waitForTimeout(200);const rest=await light(host,p);await page.mouse.down();await page.waitForTimeout(450);const held=await light(host,p);
   await page.mouse.move(p.x,p.y+(host==='#chatToolsPanel'?-3:0));if(host==='#chatToolsPanel')await shot(page,'panel-held');await page.mouse.up();
   assert.ok(rest>0&&Math.abs(held-rest)<2,`${host} keeps its colour while it is held: ${rest.toFixed(1)} -> ${held.toFixed(1)}`);
  }
  // (The press on the header closed the panel.)
  await page.evaluate(()=>FrommThemes.set(window.__theme));}
 await page.keyboard.press('Escape');
 await page.waitForFunction(()=>!document.querySelector('#chatToolsPanel[data-webgl-glass]'),null,{timeout:10000});
 // Channel menu (user report 2026-12-20): one pane of glass (the CSS rim steps aside for the WebGL one), and
 // while it is open what changes under it shows inside within a moment (it had kept the picture it opened over).
 await seedCollection(page,'channel');await page.waitForTimeout(600);
 await page.locator('[data-channel-content-menu]').click();
 await drawn(page,'.morph-menu-skin');
 assert.deepEqual(await rimless(page,'.morph-menu-skin'),NO_RIM,'the WebGL glass draws the menu\'s only rim');
 assert.equal(await page.evaluate(()=>FrommWebglGlass.following),1,'the open menu follows the page under it');
 // How yellow the middle of the menu looks on screen (a screenshot: what a person sees).
 const box=await page.locator('.morph-menu-skin').boundingBox();
 const tone=async()=>{const png=await page.screenshot({clip:{x:box.x+box.width*.3,y:box.y+box.height*.55,width:box.width*.4,height:box.height*.2}});
  return page.evaluate(async b64=>{const im=new Image();im.src='data:image/png;base64,'+b64;await im.decode();
   const x=Object.assign(document.createElement('canvas'),{width:im.width,height:im.height}).getContext('2d',{willReadFrequently:true});x.drawImage(im,0,0);
   const d=x.getImageData(0,0,im.width,im.height).data;let y=0;for(let i=0;i<d.length;i+=4)y+=(d[i]+d[i+1])/2-d[i+2];return y/(d.length/4);},png.toString('base64'));};
 await page.waitForTimeout(1500);const plain=await tone();
 await page.locator('.morph-menu-skin').evaluate(e=>{const b=e.getBoundingClientRect(),p=document.createElement('div');p.id='menuProbe';
  Object.assign(p.style,{position:'fixed',left:b.left-20+'px',top:b.top+b.height*.4+'px',width:b.width+40+'px',height:b.height*.5+'px',background:'#ffd400',zIndex:5});document.body.append(p);});
 const t0=Date.now();let yellow=plain;
 while(Date.now()-t0<3000&&yellow-plain<40){await page.waitForTimeout(100);yellow=await tone();}
 console.log('Channel menu follows the page:',Math.round(plain),'->',Math.round(yellow),'in',Date.now()-t0,'ms');
 assert.ok(yellow-plain>=40,`what appears under the open menu shows inside it (${Math.round(plain)} -> ${Math.round(yellow)})`);
 await shot(page,'channel-menu');
 await page.keyboard.press('Escape');
 await page.waitForFunction(()=>!document.querySelector('.morph-menu-skin')&&FrommWebglGlass.following===0,null,{timeout:10000});
 await page.evaluate(()=>{document.querySelector('#menuProbe').remove();setFilter('all');});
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
