'use strict';
// PC scroll-to-top under the WebGL glass (forced on with fromm.webglGlass.v1; no GPU here): its arrow turns light
// over a dark page and back as the page scrolls under it, in the same frame (user report 2026-12-21: it turned a
// beat late, 2-9 frames at 60fps). A fake clock steps 16ms (one 60fps frame) and 8px at a time, so the result
// does not depend on how fast this machine draws. Synthetic black and white stripes only.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {serve,open}=require('./helpers/phase3-fixture.cjs');
(async()=>{const server=await serve(),browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{})});
try{
 const forced={newContext:async options=>{const c=await browser.newContext(options);await c.addInitScript(()=>localStorage.setItem('fromm.webglGlass.v1','on'));await c.clock.install();return c;}};
 const {page,context,errors}=await open(forced,server.url,{width:1440,height:900});
 await page.waitForFunction(()=>document.querySelector('.viewer-header')?.hasAttribute('data-glass-ready'),null,{timeout:30000});
 // Full-width stripes on the page (the button sits at its right edge, beside the timeline).
 await page.evaluate(()=>{scrollTo(0,4000);const box=document.createElement('div');box.id='toneStripes';box.style.cssText=`position:absolute;left:0;right:0;top:${scrollY+500}px;z-index:3`;
  for(let i=0;i<8;i++){const s=document.createElement('div');s.className='tone-stripe';s.style.cssText=`height:300px;background:${i%2?'#fff':'#000'}`;box.append(s);}
  document.body.append(box);scrollTo(0,scrollY+500);});
 await page.waitForFunction(()=>{const b=document.getElementById('scrollTopBtn');return b?.hasAttribute('data-webgl-host')&&b.querySelector(':scope>.control-glass-surface')?.hasAttribute('data-glass-ready')&&b.dataset.webglUnder==='dark';},null,{timeout:30000});
 assert.equal(await page.evaluate(()=>getComputedStyle(document.getElementById('scrollTopBtn')).color),'rgb(255, 255, 255)','a light arrow over the dark stripe');
 await page.clock.pauseAt(new Date(Date.now()+2000));
 // How light the middle half of the button's page is (what the lens reads), and the arrow's side.
 const now=()=>page.evaluate(()=>{const btn=document.getElementById('scrollTopBtn'),b=btn.getBoundingClientRect(),y0=b.top+b.height/4,y1=b.bottom-b.height/4;let white=0;
  for(const [i,s] of [...document.querySelectorAll('.tone-stripe')].entries()){if(!(i%2))continue;const r=s.getBoundingClientRect();white+=Math.max(0,Math.min(y1,r.bottom)-Math.max(y0,r.top));}
  return {light:white/(y1-y0),under:btn.dataset.webglUnder};});
 let side='dark',pending=null,t=0;const lags=[];
 for(let step=0;step<130;step++){
  await page.evaluate(()=>scrollBy(0,8));await page.waitForTimeout(40); // a real frame: its scroll event wakes the glass
  await page.clock.runFor(16);t+=16;
  const s=await now(),want=s.light<.42?'dark':s.light>.55?'light':side; // the lens's own rule, with its hysteresis
  if(want!==side){side=want;pending={t,want};}
  if(pending&&s.under===pending.want){lags.push(t-pending.t);pending=null;}
 }
 assert.equal(pending,null,'the arrow followed the last crossing');
 assert.ok(lags.length>=3,'the button crossed at least three stripe edges: '+JSON.stringify(lags));
 assert.ok(lags.every(ms=>ms<=16),'the arrow turns within one 60fps frame of the page under it: '+JSON.stringify(lags));
 assert.deepEqual(errors,[]);await context.close();
 console.log('scroll-to-top arrow tone follows the page in the same frame PASS (synthetic)',JSON.stringify({crossings:lags.length,lagMs:lags}));
}finally{await browser.close();await server.close();}})().catch(e=>{console.error(e);process.exit(1);});
