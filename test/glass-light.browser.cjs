'use strict';
// Synthetic fixture only. PC Liquid Glass light: glass rims rest under a top-left
// light and turn toward a nearby pointer; content dissolves under the header; the
// header and rail pick light or dark glass and their frost from what lies beneath.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {serve,open}=require('./helpers/phase3-fixture.cjs');
// The tone is decided by position only: the module never reads or copies pixels.
assert.doesNotMatch(require('node:fs').readFileSync(require('node:path').join(__dirname,'..','js/web-glass-light.js'),'utf8'),/getImageData|toDataURL|toBlob|drawImage|captureStream|html2canvas/);
const edgeVars=el=>['--edge-x','--edge-y','--edge-a'].map(name=>el.style.getPropertyValue(name));
(async()=>{const server=await serve(),browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{})});
try{
 const {page,context,errors}=await open(browser,server.url,{width:1440,height:900});
 await page.waitForFunction(()=>document.documentElement.classList.contains('glass-light'));
 const edgeShown=()=>page.evaluate(()=>{const e=document.querySelector('.pc-scroll-edge');return !!e&&!e.hidden&&getComputedStyle(e).display!=='none';});

 // The light themes have the bar alone (user, 2026-12-30): no strip under it, and what hides the page above the bar stops
 // before its round lower corners. (mirror-glass.browser.cjs looks at the pixels around the bar.)
 await page.evaluate(()=>scrollTo(0,640));await page.waitForFunction(()=>{const e=document.querySelector('.pc-scroll-edge');return e&&!e.hidden;});
 for(const theme of ['glow','lavender']){await page.evaluate(t=>FrommThemes.set(t),theme);assert.equal(await edgeShown(),false,theme+': no strip under a light bar');
  assert.ok(await page.evaluate(()=>{const h=document.querySelector('.viewer-header'),s=getComputedStyle(h,'::before');return parseFloat(s.bottom)>h.offsetHeight/3;}),theme+': what hides the page above the bar ends beside its upper half');}
 // The strip is the dark theme's.
 await page.evaluate(()=>FrommThemes.set('classic'));

 // At the top nothing sits under the header, so there is no scroll edge.
 await page.evaluate(()=>scrollTo(0,0));await page.waitForTimeout(120);
 assert.equal(await edgeShown(),false,'no scroll edge at the top');
 await page.evaluate(()=>scrollTo(0,640));
 await page.waitForFunction(()=>{const e=document.querySelector('.pc-scroll-edge');return e&&!e.hidden&&getComputedStyle(e).opacity==='1';});
 const geo=await page.evaluate(()=>{const e=document.querySelector('.pc-scroll-edge'),r=e.getBoundingClientRect(),h=document.querySelector('.viewer-header').getBoundingClientRect(),s=getComputedStyle(e);
  return {top:r.top,bottom:h.bottom,left:r.left,hLeft:h.left,right:r.right,hRight:h.right,height:r.height,blur:s.backdropFilter,mask:s.maskImage,z:+s.zIndex,events:s.pointerEvents,
   dock:+getComputedStyle(document.querySelector('#chatSearchDock')).zIndex,header:+getComputedStyle(document.querySelector('.viewer-header')).zIndex,sidebar:+getComputedStyle(document.querySelector('#sidebar')).zIndex};});
 assert.ok(Math.abs(geo.top-(geo.bottom-1))<=1,'the edge starts at the header bottom');
 assert.ok(Math.abs(geo.left-(geo.hLeft-12))<=1&&Math.abs(geo.right-(geo.hRight+12))<=1,'the edge spans the header and its gutters');
 assert.equal(geo.height,24);assert.match(geo.blur,/blur\(/);assert.match(geo.mask,/gradient/);assert.equal(geo.events,'none');
 // A header that grows (a view with a second row) carries the edge along before that frame paints,
 // so the edge is already in place when the next frame starts (not one frame late).
 const lag=await page.evaluate(()=>new Promise(done=>{const h=document.querySelector('.viewer-header');const row=document.createElement('div');row.style.height='30px';requestAnimationFrame(()=>{h.append(row);
  requestAnimationFrame(()=>{const gap=Math.abs(document.querySelector('.pc-scroll-edge').getBoundingClientRect().top-(h.getBoundingClientRect().bottom-1));row.remove();done(gap);});});}));
 assert.ok(lag<=1,'the edge follows a resized header in the same frame ('+lag+'px)');
 await page.waitForFunction(()=>{const e=document.querySelector('.pc-scroll-edge').getBoundingClientRect(),h=document.querySelector('.viewer-header').getBoundingClientRect();return Math.abs(e.top-(h.bottom-1))<=1;});
 // A trackpad bounce at the page end moves the page content, sticky header included, but not fixed layers:
 // the edge rides with the header (a translated main stands in for the bounce; 40px keeps a one-row header
 // on screen, where the edge is shown), and it takes no room.
 const bounce=await page.evaluate(()=>new Promise(done=>{const main=document.querySelector('main'),e=document.querySelector('.pc-scroll-edge'),h=document.querySelector('.viewer-header');
  main.style.transform='translateY(-40px)';requestAnimationFrame(()=>{const gap=Math.abs(e.getBoundingClientRect().top-(h.getBoundingClientRect().bottom-1)),moved=h.getBoundingClientRect().top;main.style.transform='';done({gap,moved});});}));
 assert.ok(bounce.moved<0&&bounce.gap<=1,'the edge moves with the header during a bounce '+JSON.stringify(bounce));
 const room=await page.evaluate(()=>{const e=document.querySelector('.pc-scroll-edge'),t=()=>document.querySelector('#timeline').getBoundingClientRect().top,shown=t();e.hidden=true;const hidden=t();e.hidden=false;return shown-hidden;});
 assert.equal(room,0,'showing the edge moves nothing below the header');
 // The PC rail card comes in from the window top over the header; both stay above the edge.
 assert.ok(geo.z<geo.dock&&geo.dock<geo.header&&geo.z<geo.sidebar&&geo.sidebar>geo.header,'search dock, header and sidebar card stay above the edge; the card over the header');

 // Content under the band fades toward the page; below the band it is untouched.
 const probe=async(ink='#000')=>{
  await page.evaluate(ink=>{document.querySelector('#edge-probe')?.remove();const h=document.querySelector('.viewer-header').getBoundingClientRect(),d=document.createElement('div');d.id='edge-probe';
   Object.assign(d.style,{position:'absolute',left:'340px',width:'300px',top:scrollY+h.bottom-20+'px',height:'90px',background:ink});document.body.append(d);},ink);
  await page.waitForTimeout(80);
  const bottom=await page.evaluate(()=>document.querySelector('.viewer-header').getBoundingClientRect().bottom),png=await page.screenshot({clip:{x:480,y:Math.round(bottom),width:1,height:40}});
  return page.evaluate(async b64=>{const img=new Image();img.src='data:image/png;base64,'+b64;await img.decode();const c=document.createElement('canvas');c.width=img.width;c.height=img.height;const x=c.getContext('2d');x.drawImage(img,0,0);
   const lum=y=>{const [r,g,b]=x.getImageData(0,y,1,1).data;return Math.round((r+g+b)/3);};return {top:lum(2),below:lum(34)};},png.toString('base64'));
 };
 const soft=await probe('#fff');
 assert.ok(soft.top<105,`content right under the dark header dissolves into the page (${soft.top})`);
 assert.ok(soft.below>245,`content below the band stays sharp (${soft.below})`);
 // Under a light bar it is as sharp right under the bar as below.
 await page.evaluate(()=>FrommThemes.set('glow'));
 const plain=await probe();assert.ok(plain.top<10&&plain.below<10,`content comes out from under a light bar as it is (${plain.top}, ${plain.below})`);

 // Rims: the header and glass faces carry one; the moving rail lens does not.
 assert.equal(await page.locator('.viewer-header>.glass-edge-light').count(),1);
 await page.locator('#chatToolsBtn').hover();
 await page.waitForFunction(()=>document.querySelector('#chatToolsBtn>.control-glass-surface>.glass-edge-light'));
 await page.waitForFunction(()=>document.querySelector('#scrollTopBtn>.fixed-glass-surface>.glass-edge-light'));
 assert.equal(await page.locator('.rail-lens-surface .glass-edge-light').count(),0,'the rail lens keeps its own optics');
 assert.equal(await page.locator('.glass-edge-light').evaluateAll(els=>els.every(el=>getComputedStyle(el).pointerEvents==='none')),true);

 // Top-right header glass is colorless: on light glass no rim (it vanished on the frost) but a soft neutral drop shadow, no saturation boost.
 // (PC moved the login time and logout to the rail foot; refresh stays a header droplet, LIVE/Channel are plain text beside it.)
 const topRight=await page.evaluate(()=>{const css=s=>getComputedStyle(document.querySelector(s));
  const colors=value=>[...value.matchAll(/rgba?\(([^)]+)\)/g)].map(m=>m[1].split(',').slice(0,3).map(Number));
  return {neutral:['#scanBtn'].every(s=>colors(css(s).boxShadow).every(([r,g,b])=>r===g&&g===b)),
   rims:['#scanBtn'].map(s=>css(s).borderTopColor),links:[...document.querySelectorAll('#pcViewSwitch>button:not([aria-current="page"])')].map(e=>getComputedStyle(e).boxShadow)};});
 assert.deepEqual(topRight,{neutral:true,rims:['rgba(0, 0, 0, 0)'],links:['none','none']},'refresh carries no theme color and floats on a neutral shadow on light glass; LIVE/Channel stay plain text (대화, the current view, is underlined)');

 // Rest: no pointer nearby, so no inline light and the top-left rest highlight.
 const refresh=page.locator('#scanBtn'),box=await refresh.boundingBox();
 await page.mouse.move(700,820,{steps:3});
 await page.waitForFunction(()=>!document.querySelector('#scanBtn').style.getPropertyValue('--edge-x'));
 const restShadow=await refresh.evaluate(el=>getComputedStyle(el).boxShadow);
 assert.match(restShadow,/inset/);
 // A pointer to the right lights the right rim; below lights the bottom rim.
 await page.mouse.move(box.x+box.width+30,box.y+box.height/2,{steps:4});
 await page.waitForFunction(()=>{const [x,,a]=['--edge-x','--edge-y','--edge-a'].map(n=>+document.querySelector('#scanBtn').style.getPropertyValue(n));return x>.8&&a>.8;});
 assert.notEqual(await refresh.evaluate(el=>getComputedStyle(el).boxShadow),restShadow,'the rim follows the pointer');
 await page.mouse.move(box.x+box.width/2,box.y+box.height+40,{steps:4});
 await page.waitForFunction(()=>+document.querySelector('#scanBtn').style.getPropertyValue('--edge-y')>.8);
 assert.ok(await page.evaluate(()=>+document.querySelector('.viewer-header>.glass-edge-light').style.getPropertyValue('--edge-a')>.6),'the header rim brightens near the pointer');
 // The rail's glass carries the same rim light. On PC the card rests out of view; bring it in.
 await page.evaluate(()=>{document.activeElement?.blur();FrommGlowME.setRailOpen(true);});
 await page.waitForFunction(()=>{const rail=document.querySelector('#sidebar');return Math.abs(rail.getBoundingClientRect().left-12)<0.5&&!rail.getAnimations().some(a=>a.playState==='running');});
 const railRest=await page.locator('#sidebar').evaluate(el=>getComputedStyle(el,'::after').boxShadow);
 assert.match(railRest,/inset/);
 await page.mouse.move(120,300,{steps:4});
 await page.waitForFunction(()=>+document.querySelector('#sidebar').style.getPropertyValue('--edge-a')>.8);
 assert.notEqual(await page.locator('#sidebar').evaluate(el=>getComputedStyle(el,'::after').boxShadow),railRest,'the rail rim follows the pointer');
 // The open foot's login time, settings and logout are the header's droplets (user request 2026-12-07):
 // the refresh button's tint and rim, an inset rim light, and that light turns toward a nearby pointer.
 const foot=await page.evaluate(()=>{const css=s=>getComputedStyle(document.querySelector(s)),refresh=css('#scanBtn');
  return ['#sidebar .rail-token','#sidebar .rail-foot #glassSettingsBtn','#sidebar .rail-logout'].filter(s=>document.querySelector(s)?.checkVisibility()).map(s=>{const c=css(s);return [s,c.backgroundColor===refresh.backgroundColor&&c.borderTopColor===refresh.borderTopColor,/inset/.test(c.boxShadow)];});});
 assert.ok(foot.some(([s])=>s.includes('#glassSettingsBtn')),'settings sits in the rail foot');
 assert.deepEqual(foot.filter(([,same,inset])=>!same||!inset),[],'rail foot controls wear the header droplet');
 const gear=await page.locator('#sidebar .rail-foot #glassSettingsBtn').boundingBox();
 await page.mouse.move(gear.x+gear.width/2,gear.y-30,{steps:4});
 await page.waitForFunction(()=>{const el=document.querySelector('#sidebar .rail-foot #glassSettingsBtn');return +el.style.getPropertyValue('--edge-y')<-.8&&+el.style.getPropertyValue('--edge-a')>.8;});
 // Hit boxes are unchanged: the real button still receives the pointer.
 assert.equal(await page.evaluate(([x,y])=>document.elementFromPoint(x,y).closest('#scanBtn')?.id,[box.x+box.width/2,box.y+box.height/2]),'scanBtn');
 // Leaving the window returns every rim to rest.
 await page.mouse.move(700,820,{steps:3});await page.evaluate(()=>document.documentElement.dispatchEvent(new MouseEvent('mouseleave')));
 await page.waitForFunction(()=>[...document.querySelectorAll('.glass-edge-light,.viewer-header button,#sidebar')].every(el=>!el.style.getPropertyValue('--edge-x')));

 // Reduced motion keeps the rest light still.
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.mouse.move(box.x+box.width+30,box.y+box.height/2,{steps:4});await page.waitForTimeout(300);
 assert.deepEqual(await refresh.evaluate(edgeVars),['','',''],'no pointer tracking with reduced motion');
 assert.equal(await page.locator('.viewer-header>.glass-edge-light').evaluate(el=>getComputedStyle(el).display),'block','the rest rim remains');
 await page.emulateMedia({reducedMotion:'no-preference'});

 // Turning glass OFF restores the previous hard edge and plain header.
 await page.evaluate(()=>FrommGlassSettings.set({enabled:false},{immediate:true}));
 await page.waitForFunction(()=>!document.documentElement.classList.contains('glass-light'));
 assert.equal(await edgeShown(),false);
 assert.equal(await page.locator('.viewer-header>.glass-edge-light').evaluate(el=>getComputedStyle(el).display),'none');
 assert.equal(await page.locator('#sidebar').evaluate(el=>getComputedStyle(el,'::after').content),'none','no rail rim light without glass');
 assert.equal(await page.locator('.viewer-header').evaluate(el=>getComputedStyle(el).boxShadow),'rgba(36, 75, 58, 0.03) 0px 2px 6px 0px');
 const hard=await probe();
 assert.ok(hard.top<10,`glass OFF keeps the previous hard cut (${hard.top})`);
 await page.evaluate(()=>FrommGlassSettings.set({enabled:true},{immediate:true}));
 await page.waitForFunction(()=>document.documentElement.classList.contains('glass-light'));
 await page.waitForFunction(()=>{const e=document.querySelector('.pc-scroll-edge');return e&&!e.hidden;});

 // Forced colors use the system palette without decorative light.
 await page.emulateMedia({forcedColors:'active'});
 await page.waitForFunction(()=>!document.documentElement.classList.contains('glass-light'));
 assert.equal(await page.locator('.viewer-header>.glass-edge-light').evaluate(el=>getComputedStyle(el).display),'none');
 assert.equal(await edgeShown(),false);
 await page.emulateMedia({forcedColors:'none'});
 await page.waitForFunction(()=>document.documentElement.classList.contains('glass-light'));

 // Other themes fade into their own page color.
 await page.evaluate(()=>FrommThemes.set('classic'));
 const classic=await page.evaluate(()=>[getComputedStyle(document.querySelector('.pc-scroll-edge')).getPropertyValue('--edge-color').trim(),getComputedStyle(document.documentElement).getPropertyValue('--theme-bg').trim()]);
 assert.equal(classic[0],classic[1],'classic theme fades into its own background');
 await page.evaluate(()=>FrommThemes.set('glow'));

 // Header backdrop tone (B): position-only hit tests of what lies beneath the header.
 const tone=()=>page.locator('.viewer-header').getAttribute('data-backdrop');
 await page.evaluate(()=>scrollTo(0,0));
 await page.waitForFunction(()=>document.querySelector('.viewer-header').getAttribute('data-backdrop')==='page');
 // New content under the header is noticed without a scroll event.
 await page.evaluate(()=>{const h=document.querySelector('.viewer-header').getBoundingClientRect(),img=document.createElement('img');img.id='tone-photo';
  img.src='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"><rect width="4" height="4" fill="#123"/></svg>');
  Object.assign(img.style,{position:'fixed',left:h.left+'px',top:h.top+'px',width:h.width+'px',height:h.height+'px',zIndex:'10'});document.querySelector('main').append(img);});
 await page.waitForFunction(()=>document.querySelector('.viewer-header').getAttribute('data-backdrop')==='media');
 // The rail shares the header's backdrop tone (user request 2026-12-04).
 assert.equal(await page.locator('#sidebar').getAttribute('data-backdrop'),'media','the rail follows the header frost');
 // Same frost (the WebGL card header draws its own, 2026-12-11), and since 2026-12-06 the same strength over photos as over the page (white 72%).
 await page.waitForFunction(()=>{const fill=(s,layer)=>getComputedStyle(document.querySelector(s),layer).backgroundColor;const webgl=document.querySelector('.viewer-header').hasAttribute('data-glass-ready');return (webgl||fill('#sidebar','::before')===fill('.viewer-header','::after'))&&/ 0\.72\)$/.test(fill('#sidebar','::before'));});
 // An opaque layer between the header and the photo hides it.
 await page.evaluate(()=>{const h=document.querySelector('.viewer-header').getBoundingClientRect(),d=document.createElement('div');d.id='tone-cover';
  Object.assign(d.style,{position:'fixed',left:h.left+'px',top:h.top+'px',width:h.width+'px',height:h.height+'px',zIndex:'20',background:'#fff'});document.querySelector('main').append(d);});
 await page.waitForFunction(()=>document.querySelector('.viewer-header').getAttribute('data-backdrop')==='page');
 // A see-through layer does not.
 await page.locator('#tone-cover').evaluate(e=>{e.style.background='#ffffff33';e.append(document.createElement('span'));});
 await page.waitForFunction(()=>document.querySelector('.viewer-header').getAttribute('data-backdrop')==='media');
 // Hit testing stays bounded while scrolling quickly.
 const hits=await page.evaluate(async()=>{let calls=0;const original=document.elementsFromPoint;document.elementsFromPoint=function(...a){calls++;return original.apply(this,a);};
  const start=performance.now();while(performance.now()-start<1000){scrollBy(0,(performance.now()-start)%200<100?6:-6);await new Promise(r=>requestAnimationFrame(r));}
  document.elementsFromPoint=original;return {calls};});
 assert.ok(hits.calls>0&&hits.calls<=36*((1000/120|0)+2),`at most one pass (12x2 header + 2x6 rail grid) per 120ms (${hits.calls} hit tests in 1s)`);
 // Pointer moves alone (the rim light) never re-run the hit tests.
 await page.waitForTimeout(400);
 await page.evaluate(()=>{window.__toneHits=0;const original=document.elementsFromPoint;window.__restoreHits=()=>{document.elementsFromPoint=original;};document.elementsFromPoint=function(...a){window.__toneHits++;return original.apply(this,a);};});
 for(let i=0;i<20;i++)await page.mouse.move(400+i*20,40+i%3*10);
 await page.waitForTimeout(300);
 assert.equal(await page.evaluate(()=>{window.__restoreHits();return window.__toneHits;}),0,'pointer moves do not re-run the backdrop hit tests');
 await page.evaluate(()=>{document.querySelector('#tone-photo').remove();document.querySelector('#tone-cover').remove();scrollTo(0,0);});
 await page.waitForFunction(()=>document.querySelector('.viewer-header').getAttribute('data-backdrop')==='page');
 // Light or dark glass (the engine's rule), one value for both bars: the brightness
 // of the solid CSS backgrounds beneath. A replaced panel is noticed without a scroll.
 const bars=['.viewer-header','#sidebar'];
 const schemes=()=>page.evaluate(bars=>bars.map(s=>document.querySelector(s).getAttribute('data-glass-scheme')).join('|'),bars);
 const waitSchemes=value=>page.waitForFunction(([bars,value])=>bars.every(s=>document.querySelector(s).getAttribute('data-glass-scheme')===value),[bars,value]);
 const panel=color=>page.evaluate(color=>{document.querySelector('#scheme-panel')?.remove();const d=document.createElement('div');d.id='scheme-panel';
  Object.assign(d.style,{position:'fixed',inset:'0',zIndex:'10',background:color});document.querySelector('main').append(d);},color);
 await waitSchemes('light');
 await panel('#101114');await waitSchemes('dark');
 const flipped=await page.evaluate(()=>[getComputedStyle(document.querySelector('#artistTitle')).color,getComputedStyle(document.querySelector('.glowme-nav button:not(.active)')).color]);
 assert.deepEqual(flipped,['rgb(246, 251, 249)','rgb(246, 251, 249)'],'light text on dark glass in both bars');
 // Mid-gray (0.50) sits between the thresholds: the last scheme stays, so it cannot flicker.
 await panel('#808080');await page.waitForTimeout(400);
 assert.equal(await schemes(),'dark|dark');
 await panel('#c8c8c8');await waitSchemes('light');
 await panel('#808080');await page.waitForTimeout(400);
 assert.equal(await schemes(),'light|light');
 // A new palette starts from its own default, then follows what lies beneath:
 // Classic over a light panel gets light glass with dark text.
 await panel('#c8c8c8');await page.evaluate(()=>FrommThemes.set('classic'));
 await waitSchemes('light');
 assert.equal(await page.locator('#artistTitle').evaluate(e=>getComputedStyle(e).color),'rgb(27, 29, 34)','dark text on light glass in Classic');
 await page.locator('#scheme-panel').evaluate(e=>e.remove());
 await waitSchemes('dark');
 await page.evaluate(()=>FrommThemes.set('glow'));await waitSchemes('light');
 // Photo/video under either bar thickens the frost of both (one frost, like the scheme).
 // PC: the card must be in view to have something beneath it.
 await page.evaluate(()=>FrommGlowME.setRailOpen(true));await page.waitForFunction(()=>{const rail=document.querySelector('#sidebar');return rail.getBoundingClientRect().left>=0&&!rail.getAnimations().some(a=>a.playState==='running');});
 await page.evaluate(()=>{const r=document.querySelector('#sidebar').getBoundingClientRect(),img=document.createElement('img');img.id='rail-photo';
  img.src='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"><rect width="4" height="4" fill="#123"/></svg>');
  Object.assign(img.style,{position:'fixed',left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px',zIndex:'10'});document.querySelector('main').append(img);});
 await page.waitForFunction(()=>document.querySelector('#sidebar').getAttribute('data-backdrop')==='media');
 assert.equal(await tone(),'media','the header follows the rail frost');
 await page.locator('#rail-photo').evaluate(e=>e.remove());
 await page.waitForFunction(()=>document.querySelector('#sidebar').getAttribute('data-backdrop')==='page');
 assert.equal(await tone(),'page','both bars return to the page frost');
 // Glass OFF removes the tone and the scheme from both bars.
 await page.evaluate(()=>FrommGlassSettings.set({enabled:false},{immediate:true}));
 await page.waitForFunction(()=>!document.querySelector('.viewer-header').hasAttribute('data-backdrop'));
 assert.equal(await tone(),null);
 assert.equal(await page.evaluate(()=>['.viewer-header','#sidebar'].some(s=>['data-backdrop','data-glass-scheme'].some(a=>document.querySelector(s).hasAttribute(a)))),false);
 await page.evaluate(()=>FrommGlassSettings.set({enabled:true},{immediate:true}));
 await page.waitForFunction(()=>document.querySelector('.viewer-header').getAttribute('data-backdrop')==='page');

 // Logged out: no scroll edge over the login screen.
 await page.evaluate(()=>document.querySelector('#loginGate').classList.remove('hidden'));
 await page.waitForFunction(()=>{const e=document.querySelector('.pc-scroll-edge');return !e||e.hidden;});
 await page.evaluate(()=>document.querySelector('#loginGate').classList.add('hidden'));
 assert.deepEqual(errors,[]);await context.close();

 // Phones are not PC: no light class, rims or edge.
 {const {page,context,errors}=await open(browser,server.url,{width:390,height:844});
  await page.evaluate(()=>scrollTo(0,640));await page.waitForTimeout(200);
  assert.equal(await page.evaluate(()=>document.documentElement.classList.contains('glass-light')),false);
  assert.equal(await page.evaluate(()=>{const e=document.querySelector('.pc-scroll-edge');return !e||e.hidden;}),true);
  assert.deepEqual(errors,[]);await context.close();}
 console.log(`1440: rest/pointer rims, header lift, soft scroll edge under the header, backdrop tone (new content, opaque cover, ${hits.calls} hit tests in 1s of scrolling), shared light/dark glass with hysteresis, shared frost, reduced motion, glass OFF, forced colors, themes, login and phone fallbacks PASS`);
}finally{await browser.close();await server.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
