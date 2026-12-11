'use strict';
// Synthetic fixture only. PC bar glass: the header and the rail share one
// colorless material (white frost, or near-black on dark glass) under one CSS
// blur, with the same rim and shadow. Content scrolling beneath shows through
// both while the gutter around the header stays opaque. Photo/video beneath
// (found by position only) thickens the frost instead of tinting it.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {serve,open}=require('./helpers/phase3-fixture.cjs');
const out=process.env.HEADER_GLASS_DIR,mint='rgb(224, 241, 233)',glass='blur(20px)';
const face=page=>page.evaluate(()=>{const h=document.querySelector('.viewer-header'),s=getComputedStyle(h,'::after');return {fill:s.backgroundColor,filter:s.backdropFilter,tone:h.getAttribute('data-backdrop')};});
// Header face and rail glass layer side by side: fill, blur, rim, corner and the bar shadow.
const material=page=>page.evaluate(()=>{const h=document.querySelector('.viewer-header'),s=document.querySelector('#sidebar');
 const one=(el,layer)=>{const l=getComputedStyle(el,layer),e=getComputedStyle(el);return {fill:l.backgroundColor,filter:l.backdropFilter,rim:l.borderTopColor+' '+l.borderTopWidth,radius:l.borderTopLeftRadius,shadow:e.boxShadow,inner:l.boxShadow};};
 return {header:one(h,'::after'),rail:one(s,'::before'),railFill:getComputedStyle(s).backgroundColor};});
// Top-right header controls: the refresh droplet's rim color and whether it floats on the soft drop shadow.
// (The login time and logout moved to the rail foot; LIVE/Channel beside refresh are plain text links.)
const controlLines=page=>page.evaluate(()=>['#scanBtn'].map(s=>getComputedStyle(document.querySelector(s)).borderTopColor));
const controlLift=page=>page.evaluate(()=>['#scanBtn'].map(s=>/0px 4px 12px -4px/.test(getComputedStyle(document.querySelector(s)).boxShadow)));
// 대화 · LIVE · Channel: no rim or fill; only the current view (대화 on the artist feed) carries its underline.
const flatLinks=page=>page.locator('#pcViewSwitch>button').evaluateAll(es=>es.length===2&&es.every(e=>{const s=getComputedStyle(e);return s.borderTopWidth==='0px'&&(e.getAttribute('aria-current')==='page'||s.boxShadow==='none')&&s.backgroundColor==='rgba(0, 0, 0, 0)';}));
const sidebarStyle=page=>page.locator('#sidebar').evaluate(e=>[getComputedStyle(e).backgroundColor,getComputedStyle(e,'::before').backdropFilter]);
// The browser resolves expected colors itself, so the test does not depend on color serialization.
const resolve=(page,value)=>page.evaluate(v=>{const i=document.createElement('i');i.style.color=v;document.body.append(i);const c=getComputedStyle(i).color;i.remove();return c;},value);
// Scroll so the first photo row lies under the header (layout independent: a fixed offset can land on a caption gap).
const photoUnderHeader=page=>page.evaluate(()=>{const t=document.querySelector('.gallery .thumb'),h=document.querySelector('.viewer-header');scrollTo(0,t.getBoundingClientRect().top+scrollY-parseFloat(getComputedStyle(h).top||'12'));});
const waitFace=(page,fill,tone)=>page.waitForFunction(([fill,tone])=>{const h=document.querySelector('.viewer-header');return getComputedStyle(h,'::after').backgroundColor===fill&&h.getAttribute('data-backdrop')===tone;},[fill,tone]);
// WCAG contrast of text over the frost composited on a backdrop color.
const channels=c=>{const m=c.match(/color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?\)/);if(m)return [+m[1]*255,+m[2]*255,+m[3]*255,m[4]===undefined?1:+m[4]];
 const n=c.match(/[\d.]+/g).map(Number);return [n[0],n[1],n[2],n[3]===undefined?1:n[3]];};
const over=(top,base)=>{const [r,g,b,a]=channels(top);return [r,g,b].map((v,i)=>v*a+base[i]*(1-a));};
const lum=rgb=>rgb.slice(0,3).map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4;}).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
const contrast=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
const neutral=value=>[...value.matchAll(/rgba?\(([^)]+)\)/g)].every(m=>{const [r,g,b]=m[1].split(',').map(Number);return r===g&&g===b;});
(async()=>{
 const server=await serve(),browser=await chromium.launch(process.env.PUBLIC_SHA?{proxy:{server:process.env.HTTPS_PROXY||process.env.HTTP_PROXY}}:{});
 const url=process.env.PUBLIC_SHA?'https://fffdsaw.github.io/fromm-viewer/?deployment='+process.env.PUBLIC_SHA:server.url;
 try{
  // This file checks the CSS bar (the fallback); the WebGL card bar has its own test (card-glass).
  const cssBar={newContext:async options=>{const c=await browser.newContext(options);await c.addInitScript(()=>{try{localStorage.setItem('fromm.webglGlass.v1','off');}catch{}});return c;}};
  for(const viewport of [{width:1440,height:900},{width:760,height:900},{width:900,height:900,installed:true}]){
   const {page,context,errors}=await open(cssBar,url,viewport);
   await page.evaluate(()=>setFilter('image'));
   await page.waitForFunction(()=>document.documentElement.classList.contains('glass-light'));
   const header=page.locator('.viewer-header'),sidebar=page.locator('#sidebar');
   // One frost strength for page and photos (2026-12-06): the bars no longer thicken and thin as content passes.
   const light=await resolve(page,'color-mix(in srgb,#fff 72%,transparent)'),frost=light;
   const ink=await resolve(page,'#193e34');

   // Top: only the page sits under the bars, so both are the same clear white glass with the usual text.
   await page.evaluate(()=>scrollTo(0,0));
   await waitFace(page,light,'page');
   assert.deepEqual(await face(page),{fill:light,filter:glass,tone:'page'});
   const top=await material(page);
   assert.deepEqual(top.rail,top.header,'header and rail share fill, blur, rim, corners and shadow');
   assert.equal(top.railFill,'rgba(0, 0, 0, 0)','the rail has no mint face of its own');
   assert.ok(neutral(top.header.rim)&&neutral(top.header.shadow),'rim and shadow carry no palette color');
   assert.equal(top.rail.inner,'none','the rail glass has no extra inner white rim (only the shared edge light)');
   const none='rgba(0, 0, 0, 0)';
   assert.deepEqual(await controlLines(page),[none],'light glass drops the white rim that vanished on the frost');
   assert.deepEqual(await controlLift(page),[true],'light glass floats the top-right controls on a soft shadow');assert.equal(await flatLinks(page),true,'LIVE/Channel stay plain text on light glass');
   assert.equal(await page.locator('.header-glass-surface,.sidebar-glass-surface').count(),0,'no SVG lens panes or content capture');
   const pageText=await page.evaluate(()=>['#artistTitle','#artistMediaStats','.glowme-nav button:not(.active)'].map(s=>getComputedStyle(document.querySelector(s)).color));
   for(const color of pageText)assert.ok(contrast(channels(color),over(light,[240,248,243]))>=4.5,'bar text stays readable on the light glass over the page');

   // Scrolled: photo cells pass under the header; its frost keeps the same strength and stays colorless, text keeps its color.
   await photoUnderHeader(page);
   assert.equal((await header.boundingBox()).y,12);
   await waitFace(page,frost,'media');
   assert.equal((await face(page)).filter,glass);
   assert.equal(await page.locator('#artistTitle').evaluate(e=>getComputedStyle(e).color),ink,'text keeps the palette color over photos');
   const mediaText=await page.evaluate(()=>['#artistTitle','#sortBtn','#artistMediaStats','#pcViewSwitch [data-pc-view="live"]','.pc-list-info'].map(s=>getComputedStyle(document.querySelector(s)).color));
   // Worst case is a black area under the frost; dark text must still pass AA.
   for(const color of mediaText)assert.ok(contrast(channels(color),over(frost,[0,0,0]))>=4.5,'dark text passes AA over the frost on black');

   // A colored layer beneath: both bars show it, the gutter above the header does not.
   await page.evaluate(()=>FrommGlowME.setRailOpen(true));
   await page.waitForFunction(()=>!FrommGlowME.railAnimating);
   assert.deepEqual(await sidebarStyle(page),['rgba(0, 0, 0, 0)',glass]);
   await page.evaluate(()=>{
    const backdrop=document.createElement('div');
    backdrop.id='pane-fixture';
    Object.assign(backdrop.style,{position:'fixed',inset:'0',zIndex:'300',pointerEvents:'none',background:'#aa174e'});
    document.body.append(backdrop);
   });
   // PC: bring the card in (it rests out of view) so the rail sample lies on screen.
   await page.evaluate(()=>FrommGlowME.setRailOpen(true));await page.waitForFunction(()=>{const rail=document.querySelector('#sidebar');return rail.getBoundingClientRect().left>=0&&!rail.getAnimations().some(a=>a.playState==='running');});
   const h=await header.boundingBox(),s=await sidebar.boundingBox();
   const clips={face:{x:Math.round(h.x+h.width/2),y:Math.round(h.y+h.height-14),width:40,height:6},gutter:{x:Math.round(h.x+h.width/2),y:2,width:40,height:6},sidebar:{x:Math.ceil(s.x+16),y:Math.ceil(s.y+14),width:40,height:12}};
   const shoot=async()=>{const shots={};for(const [name,clip] of Object.entries(clips))shots[name]=await page.screenshot({clip,animations:'disabled'});return shots;};
   const red=await shoot();
   await page.locator('#pane-fixture').evaluate(e=>e.style.background='#00682c');
   const green=await shoot();
   assert.ok(!red.face.equals(green.face),'content beneath shows through the header glass');
   assert.ok(!red.sidebar.equals(green.sidebar),'content beneath shows through the rail glass');
   assert.ok(red.gutter.equals(green.gutter),'the gutter above the header stays opaque');

   // Dark surface beneath both bars: they switch together to neutral dark glass with light text.
   // (Hit tests skip pointer-events:none layers, so this panel takes the pointer.)
   await page.locator('#pane-fixture').evaluate(e=>{e.remove();const d=document.createElement('div');d.id='pane-fixture';
    Object.assign(d.style,{position:'fixed',inset:'0',zIndex:'300',background:'#101114'});document.querySelector('main').append(d);});
   const dark=await resolve(page,'color-mix(in srgb,#16171b 75%,transparent)');
   await page.waitForFunction(dark=>['.viewer-header','#sidebar'].every(s=>document.querySelector(s).getAttribute('data-glass-scheme')==='dark')&&getComputedStyle(document.querySelector('.viewer-header'),'::after').backgroundColor===dark,dark);
   const night=await material(page);
   assert.deepEqual(night.rail,night.header,'dark glass is shared too');
   assert.ok(neutral(night.header.shadow),'dark glass shadow is neutral');
   const whiteLine=await resolve(page,'#ffffff99');
   assert.deepEqual(await controlLines(page),[whiteLine],'dark glass keeps the white control rim');
   assert.deepEqual(await controlLift(page),[false],'dark glass keeps the previous control shadows');assert.equal(await flatLinks(page),true,'LIVE/Channel stay plain text on dark glass');
   const lightText=await page.evaluate(()=>['#artistTitle','#artistMediaStats','.glowme-nav button:not(.active)','.room:not(.active) .rail-artist-name'].map(s=>getComputedStyle(document.querySelector(s)).color));
   // Worst case for light text is a white area under the dark glass.
   for(const color of lightText)assert.ok(contrast(over(color,over(dark,[255,255,255])),over(dark,[255,255,255]))>=4.5,'light text passes AA over the dark glass on white');
   await page.locator('#pane-fixture').evaluate(e=>e.style.background='#aa174e');

   // Glass OFF restores the previous opaque bars: nothing shows through.
   await page.evaluate(()=>{FrommGlassSettings.set({enabled:false},{immediate:true});FrommGlowME.setRailOpen(false);});
   await page.waitForFunction(()=>!document.documentElement.classList.contains('glass-light'));
   assert.deepEqual(await face(page),{fill:mint,filter:'none',tone:null});
   assert.deepEqual(await sidebarStyle(page),[mint,'none'],'the rail returns to its opaque mint face');
   const off=await page.screenshot({clip:clips.face,animations:'disabled'});
   await page.locator('#pane-fixture').evaluate(e=>e.style.background='#00682c');
   assert.ok(off.equals(await page.screenshot({clip:clips.face,animations:'disabled'})),'background changes cannot bleed through the opaque header');
   await page.locator('#pane-fixture').evaluate(e=>e.remove());

   // Reduced motion keeps the glass but changes frost without a transition.
   await page.evaluate(()=>FrommGlassSettings.set({enabled:true},{immediate:true}));
   await page.emulateMedia({reducedMotion:'reduce'});
   await waitFace(page,frost,'media');
   assert.deepEqual(await page.evaluate(()=>[getComputedStyle(document.querySelector('.viewer-header'),'::after').transitionProperty,getComputedStyle(document.querySelector('#sidebar'),'::before').transitionProperty]),['none','none']);
   await page.emulateMedia({reducedMotion:'no-preference'});

   // Classic (dark palette): the same neutral dark glass on both bars, as strong over photos as over the page, light text.
   await page.evaluate(()=>FrommThemes.set('classic'));
   const night84=dark;
   await waitFace(page,night84,'media');
   assert.equal(await page.locator('#artistTitle').evaluate(e=>getComputedStyle(e).color),'rgb(245, 246, 248)');
   const classicText=await page.evaluate(()=>['#artistTitle','#sortBtn','#artistMediaStats','#pcViewSwitch [data-pc-view="live"]','.pc-list-info'].map(s=>getComputedStyle(document.querySelector(s)).color));
   for(const color of classicText)assert.ok(contrast(over(color,over(night84,[255,255,255])),over(night84,[255,255,255]))>=4.5,'Classic text passes AA over the dark frost on white');
   await page.evaluate(()=>scrollTo(0,0));
   await waitFace(page,dark,'page');
   const classic=await material(page);
   assert.deepEqual(classic.rail,classic.header,'Classic header and rail share one material');
   await page.evaluate(()=>FrommThemes.set('glow'));

   // Reduced transparency: the opaque header returns and no tone is computed.
   const cdp=await context.newCDPSession(page);
   await cdp.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-transparency',value:'reduce'}]});
   await page.waitForFunction(()=>!document.documentElement.classList.contains('glass-light'));
   assert.deepEqual(await face(page),{fill:mint,filter:'none',tone:null});
   assert.deepEqual(await sidebarStyle(page),[mint,'none']);
   await cdp.send('Emulation.setEmulatedMedia',{features:[]});
   await page.waitForFunction(()=>document.documentElement.classList.contains('glass-light'));
   if(out){
    fs.mkdirSync(out,{recursive:true});
    await photoUnderHeader(page);await waitFace(page,frost,'media');
    await page.screenshot({path:path.join(out,'glass-'+viewport.width+(viewport.installed?'-pwa':'')+'.png')});
   }
   assert.deepEqual(errors,[]);
   await context.close();
   console.log(viewport.width+': header and rail share one colorless glass (white frost, thicker over photos; shared dark glass over dark surfaces), AA text, opaque gutter, glass OFF/reduced motion/Classic/reduced transparency PASS');
  }
  // Phones keep the existing header: no glass, no tone.
  {const {page,context,errors}=await open(browser,url,{width:390,height:844});
   await page.evaluate(()=>setFilter('image'));await page.evaluate(()=>scrollTo(0,400));await page.waitForTimeout(300);
   assert.equal(await page.evaluate(()=>document.documentElement.classList.contains('glass-light')),false);
   assert.equal(await page.locator('.viewer-header').evaluate(e=>[getComputedStyle(e,'::after').backdropFilter,e.getAttribute('data-backdrop'),e.getAttribute('data-glass-scheme')].join('|')),'none||');
   assert.deepEqual(errors,[]);await context.close();
   console.log('390: phone header unchanged PASS');}
 }finally{await browser.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
