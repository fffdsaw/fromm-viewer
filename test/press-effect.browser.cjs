'use strict';
// PC: the header refresh and the save-result ✕ swell on hover and squash while held, like the
// Channel album controls (user request 2026-12-10). Phones keep their buttons unchanged.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {serve,open}=require('./helpers/phase3-fixture.cjs');
const scales=t=>{const m=/matrix\(([^)]+)\)/.exec(t);if(!m)return{x:1,y:1};const [a,b,c,d]=m[1].split(',').map(Number);return{x:Math.hypot(a,b),y:Math.hypot(c,d)};};
(async()=>{const server=await serve(),browser=await chromium.launch();try{
 const {page,errors}=await open(browser,server.url,{width:1440,height:900});
 const transform=sel=>page.locator(sel).evaluate(n=>getComputedStyle(n).transform);
 async function check(sel,label){
  const box=await page.locator(sel).boundingBox();assert.ok(box,label+' is on screen');
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.waitForTimeout(260);
  const hover=scales(await transform(sel));
  assert.ok(hover.x>1.02&&Math.abs(hover.x-hover.y)<.01,`${label} swells on hover (${hover.x},${hover.y})`);
  await page.mouse.down();await page.waitForTimeout(200);
  const held=scales(await transform(sel));
  assert.ok(held.y<.92&&held.x>1.02,`${label} squashes while held (${held.x},${held.y})`);
  // Release outside the button so the test does not trigger the action.
  await page.mouse.move(4,box.y+box.height+300);await page.mouse.up();await page.waitForTimeout(260);
  const rest=scales(await transform(sel));
  assert.ok(Math.abs(rest.x-1)<.01&&Math.abs(rest.y-1)<.01,`${label} returns to rest (${rest.x},${rest.y})`);
 }
 // The fixture leaves refresh disabled (nothing to scan); a signed-in reader sees it enabled.
 await page.evaluate(()=>{document.querySelector('.viewer-header #scanBtn').disabled=false;});
 await page.mouse.move(700,500);
 await check('.viewer-header #scanBtn','header refresh');
 await page.evaluate(()=>showSaveResult(0,[],1,1));await page.waitForTimeout(700);
 await check('#saveResultClose','save-result close');
 assert.deepEqual(errors,[]);
 const phone=await open(browser,server.url,{width:390,height:844});
 assert.equal(await phone.page.locator('#scanBtn').evaluate(n=>getComputedStyle(n).transitionProperty.includes('transform')),false,'phones keep their refresh button unchanged');
 await phone.context.close();
 console.log('PC header refresh and save-result close: hover swell, held squash, rest PASS');
}finally{await browser.close();await server.close();}})().catch(error=>{console.error(error);process.exitCode=1;});
