'use strict';
// Header glass while scrolling, on a real machine (graphics card): synthetic page, no account, nothing stored.
// Media view (1,400 photos) and the conversation, photos as large JPEGs (24 different ones, 1080 to 4032 px,
// portrait, landscape and square, made in the browser), glass on (as the browser decides: GPU), on with the
// glass's small photo copies off (photos drawn as they are), and off. Per run: header pictures (count, ms),
// how long the header glass took to follow the page, frames (gaps), and where the main thread spent time.
//   node test/perf/header-glass-scroll.perf.cjs            installed Chrome, a visible window, DPR 2
//   PERF_CHANNEL=msedge|chromium PERF_HEADLESS=1 PERF_DPR=1.5 PERF_OUT=result.json
//   PERF_FORCE_ON=1: glass on without a graphics card too (a check of this script, not a measurement)
const fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
const {serve,open}=require('../helpers/phase3-fixture.cjs'),{measureScroll,renderer,smallCopiesOff,report}=require('./scroll-measure.cjs');
const channel=process.env.PERF_CHANNEL||'chrome',headless=process.env.PERF_HEADLESS==='1',dpr=Number(process.env.PERF_DPR||2);
const out=process.env.PERF_OUT||path.join(process.cwd(),'header-glass-perf.json');
async function photos(browser){
 const page=await browser.newPage();
 const sizes=[[1440,1920],[1920,1440],[1080,1080],[3024,4032],[1080,1920],[4032,3024]];
 const list=await page.evaluate(async sizes=>{const r=[];for(let k=0;k<24;k++){const [w,h]=sizes[k%sizes.length],c=new OffscreenCanvas(w,h),x=c.getContext('2d'),g=x.createLinearGradient(0,0,w,h);
  g.addColorStop(0,`hsl(${k*15},45%,70%)`);g.addColorStop(1,`hsl(${k*15+30},40%,30%)`);x.fillStyle=g;x.fillRect(0,0,w,h);
  for(let j=0;j<12;j++){x.fillStyle=`hsla(${k*15+j*30},60%,${30+j*4}%,.6)`;x.beginPath();x.arc((j*397)%w,(j*613)%h,w/(4+j%5),0,7);x.fill();}
  const d=x.getImageData(0,0,w,h),a=d.data;for(let i=0;i<a.length;i+=4){const n=(Math.random()-.5)*50;a[i]+=n;a[i+1]+=n;a[i+2]+=n;}x.putImageData(d,0,0);
  const b=await c.convertToBlob({type:'image/jpeg',quality:.88}),u=new Uint8Array(await b.arrayBuffer());let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode(...u.subarray(i,i+32768));r.push(btoa(s));}return r;},sizes);
 await page.close();return list.map(s=>Buffer.from(s,'base64'));
}
async function run(browser,server,jpegs,{view,glass}){
 const wrap={newContext:async o=>{const c=await browser.newContext({...o,deviceScaleFactor:dpr});await c.addInitScript(m=>{if(m)localStorage.setItem('fromm.webglGlass.v1',m);else localStorage.removeItem('fromm.webglGlass.v1');},glass==='off'?'off':process.env.PERF_FORCE_ON?'on':'');return c;}};
 const {page,context,errors}=await open(wrap,server.url,{width:1440,height:900});
 await page.route('https://big.test/**',r=>r.fulfill({contentType:'image/jpeg',headers:{'access-control-allow-origin':'*'},body:jpegs[+new URL(r.request().url()).searchParams.get('i')%jpegs.length]}));
 await page.waitForTimeout(2000);
 await page.evaluate(view=>{const t0=1791534600000;
  if(view==='media'){state.messages=Array.from({length:1400},(_,i)=>({messageId:'p'+i,type:'image',userType:'star',content:'https://big.test/p.jpg?i='+i,createdAt:t0-i*60000}));state.chatMessages=state.messages;state.filter='media';}
  else{let n=0;for(const m of state.messages)if(m.type==='image')m.content='https://big.test/p.jpg?i='+(n++);state.filter='all';}
  render();},view);
 await page.waitForTimeout(5000);
 if(glass==='gpu-nosmall')await smallCopiesOff(page,true);
 const r={view,glass,renderer:await renderer(page),...await measureScroll(page,context),errors:errors.slice(0,3)};
 await context.close();
 return r;
}
(async()=>{const server=await serve(),browser=await chromium.launch({headless,...(channel==='chromium'?{}:{channel})});const results=[];
 try{const jpegs=await photos(browser);
  for(const [view,glass] of [['media','gpu'],['media','gpu-nosmall'],['media','off'],['all','gpu'],['all','off']]){const r=await run(browser,server,jpegs,{view,glass});results.push(r);report(r);}
  fs.writeFileSync(out,JSON.stringify({channel,headless,dpr,platform:process.platform,results},null,1));console.log('\nsaved',out);
 }finally{await browser.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
