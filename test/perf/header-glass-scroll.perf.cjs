'use strict';
// Header glass while scrolling, on a real machine (graphics card): synthetic page, no account, nothing stored.
// Media view (1,400 photos) and the conversation, photos as large JPEGs (1440x1920, made in the browser),
// glass on (as the browser decides: GPU) and off. Per run: header pictures (count, ms), frames (gaps), frames
// where the page moved but the header glass had not followed (stale), and where the main thread spent time.
//   node test/perf/header-glass-scroll.perf.cjs            installed Chrome, a visible window, DPR 2
//   PERF_CHANNEL=msedge|chromium PERF_HEADLESS=1 PERF_DPR=1.5 PERF_OUT=result.json
const fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
const {serve,open}=require('../helpers/phase3-fixture.cjs');
const channel=process.env.PERF_CHANNEL||'chrome',headless=process.env.PERF_HEADLESS==='1',dpr=Number(process.env.PERF_DPR||2);
const out=process.env.PERF_OUT||path.join(process.cwd(),'header-glass-perf.json');
async function photos(browser){
 const page=await browser.newPage();
 const list=await page.evaluate(async()=>{const r=[];for(let k=0;k<8;k++){const c=new OffscreenCanvas(1440,1920),x=c.getContext('2d'),g=x.createLinearGradient(0,0,1440,1920);
  g.addColorStop(0,`hsl(${k*45},45%,70%)`);g.addColorStop(1,`hsl(${k*45+30},40%,30%)`);x.fillStyle=g;x.fillRect(0,0,1440,1920);
  const d=x.getImageData(0,0,1440,1920),a=d.data;for(let i=0;i<a.length;i+=4){const n=(Math.random()-.5)*70;a[i]+=n;a[i+1]+=n;a[i+2]+=n;}x.putImageData(d,0,0);
  const b=await c.convertToBlob({type:'image/jpeg',quality:.88}),u=new Uint8Array(await b.arrayBuffer());let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode(...u.subarray(i,i+32768));r.push(btoa(s));}return r;});
 await page.close();return list.map(s=>Buffer.from(s,'base64'));
}
async function run(browser,server,jpegs,{view,glass}){
 const wrap={newContext:async o=>{const c=await browser.newContext({...o,deviceScaleFactor:dpr});await c.addInitScript(m=>{if(m)localStorage.setItem('fromm.webglGlass.v1',m);else localStorage.removeItem('fromm.webglGlass.v1');},glass==='off'?'off':'');return c;}};
 const {page,context,errors}=await open(wrap,server.url,{width:1440,height:900});
 await page.route('https://big.test/**',r=>r.fulfill({contentType:'image/jpeg',headers:{'access-control-allow-origin':'*'},body:jpegs[+new URL(r.request().url()).searchParams.get('i')%jpegs.length]}));
 await page.waitForTimeout(2000);
 await page.evaluate(view=>{const t0=1791534600000;
  if(view==='media'){state.messages=Array.from({length:1400},(_,i)=>({messageId:'p'+i,type:'image',userType:'star',content:'https://big.test/p.jpg?i='+i,createdAt:t0-i*60000}));state.chatMessages=state.messages;state.filter='media';}
  else{let n=0;for(const m of state.messages)if(m.type==='image')m.content='https://big.test/p.jpg?i='+(n++);state.filter='all';}
  render();},view);
 await page.waitForTimeout(5000);
 const gpu=await page.evaluate(()=>{const c=document.createElement('canvas').getContext('webgl2'),i=c?.getExtension('WEBGL_debug_renderer_info');return {renderer:c?String(c.getParameter(i?i.UNMASKED_RENDERER_WEBGL:c.RENDERER)):'none',header:!!window.FrommCardGlass?.card};});
 const cdp=await context.newCDPSession(page);await cdp.send('Profiler.enable');await cdp.send('Profiler.setSamplingInterval',{interval:250});await cdp.send('Profiler.start');
 await page.evaluate(()=>{const card=window.FrommCardGlass?.card;window.__perf={gaps:[],stale:0,streak:0,longest:0,moved:0,pics:[]};let last=performance.now(),y=scrollY,p=card?.stats.pictures||0,ms=card?.stats.pictureMs||0,since=null;
  const f=t=>{const P=__perf;P.gaps.push(t-last);last=t;const s=card?.stats;
   if(s&&s.pictures>p){P.pics.push((s.pictureMs-ms)/(s.pictures-p));}
   const movedNow=scrollY!==y;if(movedNow)P.moved++;
   if(card){if(movedNow||since!==null&&s.pictures===p){if(s.pictures===p){P.stale++;since??=t;P.longest=Math.max(P.longest,t-since);}else since=null;}else if(s.pictures>p)since=null;}
   y=scrollY;if(s){p=s.pictures;ms=s.pictureMs;}if(!P.done)requestAnimationFrame(f);};requestAnimationFrame(f);});
 for(let k=0;k<50;k++){await page.mouse.wheel(0,90);await page.waitForTimeout(16);}
 await page.waitForTimeout(600);
 for(let k=0;k<30;k++){await page.mouse.wheel(0,-90);await page.waitForTimeout(16);}
 await page.waitForTimeout(1500);
 const perf=await page.evaluate(()=>{__perf.done=true;const g=__perf.gaps.slice(1).sort((a,b)=>a-b),p=__perf.pics.slice().sort((a,b)=>a-b),q=(a,f)=>a.length?+a[Math.min(a.length-1,Math.floor(a.length*f))].toFixed(1):null;
  return {frames:g.length,frameP50:q(g,.5),frameP95:q(g,.95),frameMax:q(g,1),over50ms:g.filter(x=>x>50).length,pictures:p.length,pictureP50:q(p,.5),pictureP95:q(p,.95),pictureMax:q(p,1),movedFrames:__perf.moved,staleFrames:__perf.stale,longestStaleMs:+__perf.longest.toFixed(0)};});
 const {profile}=await cdp.send('Profiler.stop');
 const byId=new Map(profile.nodes.map(n=>[n.id,n])),parent=new Map(),self=new Map(),callers=new Map();for(const n of profile.nodes)for(const c of n.children||[])parent.set(c,n.id);
 profile.samples.forEach((id,i)=>{const t=profile.timeDeltas[i]||0,n=byId.get(id),f=n.callFrame,k=`${f.functionName||'(anon)'} ${f.url.split('/').pop().split('?')[0]}:${f.lineNumber+1}`;self.set(k,(self.get(k)||0)+t);
  if(f.functionName==='drawImage'||f.functionName==='texSubImage2D'||f.functionName==='texImage2D'){const pn=byId.get(parent.get(id)),c=pn?`${f.functionName} < ${pn.callFrame.functionName||'(anon)'} ${pn.callFrame.url.split('/').pop().split('?')[0]}:${pn.callFrame.lineNumber+1}`:f.functionName;callers.set(c,(callers.get(c)||0)+t);}});
 const top=m=>[...m.entries()].filter(([k])=>!/^\((idle|program)\)/.test(k)).sort((a,b)=>b[1]-a[1]).slice(0,12).map(([k,t])=>[k,Math.round(t/1000)]);
 await context.close();
 return {view,glass,...gpu,...perf,mainThreadTopMs:top(self),drawCallersMs:top(callers),errors:errors.slice(0,3)};
}
(async()=>{const server=await serve(),browser=await chromium.launch({headless,...(channel==='chromium'?{}:{channel})});const results=[];
 try{const jpegs=await photos(browser);
  for(const view of ['media','all'])for(const glass of ['gpu','off']){const r=await run(browser,server,jpegs,{view,glass});results.push(r);
   console.log(`\n== ${view} / glass ${glass} (${r.renderer})`);console.table({frames:r.frames,frameP50:r.frameP50,frameP95:r.frameP95,frameMax:r.frameMax,over50ms:r.over50ms,pictures:r.pictures,pictureP50:r.pictureP50,pictureP95:r.pictureP95,pictureMax:r.pictureMax,movedFrames:r.movedFrames,staleFrames:r.staleFrames,longestStaleMs:r.longestStaleMs});
   console.log('main thread (ms):',JSON.stringify(r.mainThreadTopMs));console.log('draw callers (ms):',JSON.stringify(r.drawCallersMs));}
  fs.writeFileSync(out,JSON.stringify({channel,headless,dpr,platform:process.platform,results},null,1));console.log('\nsaved',out);
 }finally{await browser.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
