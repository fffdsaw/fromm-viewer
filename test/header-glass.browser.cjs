'use strict';
// Synthetic fixture only. PC header glass (A): content scrolling beneath the
// header shows through one CSS blur while the gutter around it and the sidebar
// stay opaque. Backdrop tone (B): photo/video cells under the header, found by
// position only, switch light palettes to a deeper tint with light text.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {serve,open}=require('./helpers/phase3-fixture.cjs');
const out=process.env.HEADER_GLASS_DIR,mint='rgb(224, 241, 233)',glass='blur(18px) saturate(1.4)';
const face=page=>page.evaluate(()=>{const h=document.querySelector('.viewer-header'),s=getComputedStyle(h,'::after');return {fill:s.backgroundColor,filter:s.backdropFilter,tone:h.getAttribute('data-backdrop')};});
const sidebarStyle=page=>page.locator('#sidebar').evaluate(e=>[getComputedStyle(e).backgroundColor,getComputedStyle(e).backdropFilter]);
// The browser resolves expected colors itself, so the test does not depend on color serialization.
const resolve=(page,value)=>page.evaluate(v=>{const i=document.createElement('i');i.style.color=v;document.body.append(i);const c=getComputedStyle(i).color;i.remove();return c;},value);
const waitFace=(page,fill,tone)=>page.waitForFunction(([fill,tone])=>{const h=document.querySelector('.viewer-header');return getComputedStyle(h,'::after').backgroundColor===fill&&h.getAttribute('data-backdrop')===tone;},[fill,tone]);
// WCAG contrast of text over the tint composited on a backdrop color.
const channels=c=>{const m=c.match(/color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?\)/);if(m)return [+m[1]*255,+m[2]*255,+m[3]*255,m[4]===undefined?1:+m[4]];
 const n=c.match(/[\d.]+/g).map(Number);return [n[0],n[1],n[2],n[3]===undefined?1:n[3]];};
const over=(top,base)=>{const [r,g,b,a]=channels(top);return [r,g,b].map((v,i)=>v*a+base[i]*(1-a));};
const lum=rgb=>rgb.slice(0,3).map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4;}).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
const contrast=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
(async()=>{
 const server=await serve(),browser=await chromium.launch(process.env.PUBLIC_SHA?{proxy:{server:process.env.HTTPS_PROXY||process.env.HTTP_PROXY}}:{});
 const url=process.env.PUBLIC_SHA?'https://fffdsaw.github.io/fromm-viewer/?deployment='+process.env.PUBLIC_SHA:server.url;
 try{
  for(const viewport of [{width:1440,height:900},{width:760,height:900},{width:900,height:900,installed:true}]){
   const {page,context,errors}=await open(browser,url,viewport);
   await page.evaluate(()=>setFilter('image'));
   await page.waitForFunction(()=>document.documentElement.classList.contains('glass-light'));
   const header=page.locator('.viewer-header'),sidebar=page.locator('#sidebar');
   const light=await resolve(page,'color-mix(in srgb,#e0f1e9 68%,transparent)'),dark=await resolve(page,'color-mix(in srgb,color-mix(in srgb,#193e34 70%,#000) 72%,transparent)');
   const white=await resolve(page,'#f6fbf9'),soft=await resolve(page,'#ffffffde');

   // Top: only the page sits under the header, so it is clear mint glass with the usual text.
   await page.evaluate(()=>scrollTo(0,0));
   await waitFace(page,light,'page');
   assert.deepEqual(await face(page),{fill:light,filter:glass,tone:'page'});
   assert.deepEqual(await sidebarStyle(page),[mint,'none'],'the sidebar stays opaque');
   assert.equal(await page.locator('.header-glass-surface,.sidebar-glass-surface').count(),0,'no SVG lens panes or content capture');
   const pageText=await page.evaluate(()=>['#artistTitle','#artistMediaStats'].map(s=>getComputedStyle(document.querySelector(s)).color));
   for(const color of pageText)assert.ok(contrast(channels(color),over(light,[240,248,243]))>=4.5,'header text stays readable on the light glass over the page');

   // Scrolled: photo cells pass under the header and the glass deepens with light text.
   await page.evaluate(()=>scrollTo(0,400));
   assert.equal((await header.boundingBox()).y,12);
   await waitFace(page,dark,'media');
   assert.equal((await face(page)).filter,glass);
   const mediaText=await page.evaluate(()=>['#artistTitle','#sortBtn','#artistMediaStats'].map(s=>getComputedStyle(document.querySelector(s)).color));
   assert.deepEqual(mediaText,[white,white,soft]);
   // Worst case is a white area under the glass; light text must still pass AA.
   for(const color of [white,soft])assert.ok(contrast(over(color,over(dark,[255,255,255])),over(dark,[255,255,255]))>=4.5,'light text passes AA over the deep tint on white');

   // A colored layer beneath: the glass shows it, the gutter above the header and the sidebar do not.
   await page.evaluate(()=>FrommGlowME.setRailOpen(true));
   await page.waitForFunction(()=>!FrommGlowME.railAnimating);
   assert.deepEqual(await sidebarStyle(page),[mint,'none']);
   await page.evaluate(()=>{
    const backdrop=document.createElement('div');
    backdrop.id='pane-fixture';
    Object.assign(backdrop.style,{position:'fixed',inset:'0',zIndex:'300',pointerEvents:'none',background:'#aa174e'});
    document.body.append(backdrop);
   });
   const h=await header.boundingBox(),s=await sidebar.boundingBox();
   const clips={face:{x:Math.round(h.x+h.width/2),y:Math.round(h.y+h.height-14),width:40,height:6},gutter:{x:Math.round(h.x+h.width/2),y:2,width:40,height:6},sidebar:{x:Math.ceil(s.x+16),y:Math.ceil(s.y+14),width:40,height:12}};
   const shoot=async()=>{const shots={};for(const [name,clip] of Object.entries(clips))shots[name]=await page.screenshot({clip,animations:'disabled'});return shots;};
   const red=await shoot();
   await page.locator('#pane-fixture').evaluate(e=>e.style.background='#00682c');
   const green=await shoot();
   assert.ok(!red.face.equals(green.face),'content beneath shows through the header glass');
   assert.ok(red.gutter.equals(green.gutter),'the gutter above the header stays opaque');
   assert.ok(red.sidebar.equals(green.sidebar),'the sidebar stays opaque');

   // Glass OFF restores the previous opaque header: nothing shows through.
   await page.evaluate(()=>{FrommGlassSettings.set({enabled:false},{immediate:true});FrommGlowME.setRailOpen(false);});
   await page.waitForFunction(()=>!document.documentElement.classList.contains('glass-light'));
   assert.deepEqual(await face(page),{fill:mint,filter:'none',tone:null});
   const off=await page.screenshot({clip:clips.face,animations:'disabled'});
   await page.locator('#pane-fixture').evaluate(e=>e.style.background='#aa174e');
   assert.ok(off.equals(await page.screenshot({clip:clips.face,animations:'disabled'})),'background changes cannot bleed through the opaque header');
   await page.locator('#pane-fixture').evaluate(e=>e.remove());

   // Reduced motion keeps the glass but switches tone without a transition.
   await page.evaluate(()=>FrommGlassSettings.set({enabled:true},{immediate:true}));
   await page.emulateMedia({reducedMotion:'reduce'});
   await waitFace(page,dark,'media');
   assert.equal(await header.evaluate(e=>getComputedStyle(e,'::after').transitionProperty),'none');
   await page.emulateMedia({reducedMotion:'no-preference'});

   // Classic (dark palette) deepens its own tint and keeps its light text.
   await page.evaluate(()=>FrommThemes.set('classic'));
   const classic=await resolve(page,'color-mix(in srgb,#0f1115 86%,transparent)');
   await waitFace(page,classic,'media');
   assert.equal(await page.locator('#artistTitle').evaluate(e=>getComputedStyle(e).color),'rgb(245, 246, 248)');
   await page.evaluate(()=>scrollTo(0,0));
   await waitFace(page,await resolve(page,'color-mix(in srgb,#171a21 68%,transparent)'),'page');
   await page.evaluate(()=>FrommThemes.set('glow'));

   // Reduced transparency: the opaque header returns and no tone is computed.
   const cdp=await context.newCDPSession(page);
   await cdp.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-transparency',value:'reduce'}]});
   await page.waitForFunction(()=>!document.documentElement.classList.contains('glass-light'));
   assert.deepEqual(await face(page),{fill:mint,filter:'none',tone:null});
   await cdp.send('Emulation.setEmulatedMedia',{features:[]});
   await page.waitForFunction(()=>document.documentElement.classList.contains('glass-light'));
   if(out){
    fs.mkdirSync(out,{recursive:true});
    await page.evaluate(()=>scrollTo(0,400));await waitFace(page,dark,'media');
    await page.screenshot({path:path.join(out,'glass-'+viewport.width+(viewport.installed?'-pwa':'')+'.png')});
   }
   assert.deepEqual(errors,[]);
   await context.close();
   console.log(viewport.width+': clear glass header over the page, deep tint and light text over photos, opaque gutter/sidebar, glass OFF/reduced motion/Classic/reduced transparency PASS');
  }
  // Phones keep the existing header: no glass, no tone.
  {const {page,context,errors}=await open(browser,url,{width:390,height:844});
   await page.evaluate(()=>setFilter('image'));await page.evaluate(()=>scrollTo(0,400));await page.waitForTimeout(300);
   assert.equal(await page.evaluate(()=>document.documentElement.classList.contains('glass-light')),false);
   assert.equal(await page.locator('.viewer-header').evaluate(e=>[getComputedStyle(e,'::after').backdropFilter,e.getAttribute('data-backdrop')].join('|')),'none|');
   assert.deepEqual(errors,[]);await context.close();
   console.log('390: phone header unchanged PASS');}
 }finally{await browser.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
