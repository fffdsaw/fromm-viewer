'use strict';
// PC, the list drawn by the canvas (js/web-canvas-stage.js) and the channel menu open over it: what changes in the list
// shows inside the menu's glass in the same frame (user report 2026-12-24: a moving card showed in it about 0.1s late).
// Synthetic posts only.
//   node test/canvas-stage-menu.browser.cjs        SITE=<folder> checks another copy of the site
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const {serve,seed}=require('./helpers/phase3-fixture.cjs'),{seedCollection}=require('./helpers/collection-fixture.cjs');
(async()=>{const server=await serve(process.env.SITE?path.resolve(process.env.SITE):undefined),browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader'],...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{})});
try{
 const context=await browser.newContext({viewport:{width:900,height:600},deviceScaleFactor:1,serviceWorkers:'block'});
 await context.addInitScript(()=>{localStorage.setItem('fromm.webglGlass.v1','on');localStorage.setItem('fromm.canvasStage.v1','on');
  // Who listens to the list's drawings (an open menu; nobody once it closed).
  const add=document.addEventListener,remove=document.removeEventListener;window.__heard=new Set();
  document.addEventListener=function(type,fn,...rest){if(type==='fromm-canvas-drawn')__heard.add(fn);return add.call(this,type,fn,...rest);};
  document.removeEventListener=function(type,fn,...rest){if(type==='fromm-canvas-drawn')__heard.delete(fn);return remove.call(this,type,fn,...rest);};});
 const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/*',route=>{const u=new URL(route.request().url());
  if(u.hostname==='fixture.test')return route.fulfill({contentType:'image/svg+xml',headers:{'access-control-allow-origin':'*'},body:'<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600" fill="#89a"/></svg>'});
  return u.origin===new URL(server.url).origin?route.continue():route.abort();});
 await page.goto(server.url);await seed(page);
 if(!await page.evaluate(()=>window.FrommCanvasStage?.supported)){console.log(`canvas-stage-menu: HTML-in-Canvas unsupported in ${browser.version()}, nothing to check`);return;}
 await seedCollection(page,'channel');await page.waitForFunction(()=>FrommCanvasStage.on);await page.waitForTimeout(800);
 const open=async()=>{await page.locator('[data-channel-content-menu]').click();await page.waitForSelector('.morph-menu-skin[data-glass-ready]',{timeout:20000});await page.waitForTimeout(800);};
 await open();
 const seen=await page.evaluate(async()=>{
  const skin=document.querySelector('.morph-menu-skin'),glass=skin.querySelector('canvas[data-glass-canvas]'),stage=document.querySelector('.canvas-stage-view'),tl=document.querySelector('#timeline');
  const box=skin.getBoundingClientRect(),list=tl.getBoundingClientRect(),x=box.left+box.width/2,y=box.top+box.height*.7;
  // A tile of the list under the menu that turns from yellow to blue and back.
  const tile=document.createElement('div');Object.assign(tile.style,{position:'absolute',left:x-60-list.left+'px',top:y-35-list.top+'px',width:'120px',height:'70px',zIndex:50,background:'rgb(255,220,0)'});
  if(getComputedStyle(tl).position==='static')tl.style.position='relative';tl.append(tile);
  const mini=Object.assign(document.createElement('canvas'),{width:2,height:2}).getContext('2d',{willReadFrequently:true});
  const blue=c=>{const b=c.getBoundingClientRect(),k=c.width/b.width;mini.clearRect(0,0,2,2);mini.drawImage(c,(x-b.left)*k-2,(y-b.top)*k-2,4,4,0,0,2,2);const d=mini.getImageData(0,0,1,1).data;return d[2]>d[0];};
  const copy=()=>{const c=Object.assign(document.createElement('canvas'),{width:glass.width,height:glass.height}).getContext('2d',{willReadFrequently:true});c.drawImage(glass,0,0);return c.getImageData(0,0,glass.width,glass.height).data;};
  const frame=()=>new Promise(requestAnimationFrame),wait=ms=>new Promise(r=>setTimeout(r,ms));await wait(700);
  const late=[];let on=false;
  for(let i=0;i<12;i++){await wait(60+i*23%110);await frame();on=!on;tile.style.background=on?'rgb(0,60,255)':'rgb(255,220,0)';
   let n=0,list=-1,inside=-1;while(inside<0&&n<120){await frame();n++;if(list<0&&blue(stage)===on)list=n;if(blue(glass)===on)inside=n;}
   late.push(inside<0?'never':inside-list);}
  // That picture is the one the menu keeps: nothing in it changes when it is taken again at rest.
  const now=copy();await wait(900);const rest=copy();let most=0;for(let i=0;i<now.length;i++)most=Math.max(most,Math.abs(now[i]-rest[i]));
  tile.remove();return {late,most,heard:__heard.size};});
 console.log('Frames a change in the list comes later in the menu:',seen.late.join(' '),'| the same picture at rest within',seen.most);
 assert.ok(seen.late.length===12&&seen.late.every(n=>n===0),'the menu shows the list as it is drawn, in the same frame: '+seen.late.join(' '));
 assert.ok(seen.most<=3,'the picture taken then is the one at rest: '+seen.most);
 assert.equal(seen.heard,1,'one open menu follows the list');
 // Closed and opened again: nothing is left behind.
 for(let i=0;i<3;i++){await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('.morph-menu-skin')&&FrommWebglGlass.following===0&&__heard.size===0,null,{timeout:10000});if(i<2)await open();}
 assert.deepEqual(errors,[]);await context.close();
 console.log('Channel menu over the list canvas: same frame, same picture, nothing left once closed PASS');
}finally{await browser.close();await server.close?.();}
})().catch(error=>{console.error(error);process.exit(1);});
