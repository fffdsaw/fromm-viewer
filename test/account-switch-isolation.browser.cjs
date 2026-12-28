'use strict';
// Synthetic accounts only. An expired login for account A followed by an email
// check and login for account B must not reuse A's account scope or memory.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {serve}=require('./helpers/phase3-fixture.cjs');
const A='alpha@example.test',B='beta@example.test';
(async()=>{const server=await serve(),browser=await chromium.launch();try{
 const context=await browser.newContext({viewport:{width:1440,height:900}}),p=await context.newPage(),errors=[],signins=[];let answer;const held=new Promise(resolve=>answer=resolve);
 p.on('pageerror',e=>errors.push(e.message));
 await context.addInitScript(([A])=>{
  if(sessionStorage.getItem('seeded'))return;sessionStorage.setItem('seeded','1');
  localStorage.setItem('fromm_local_access_token_v1','synthetic-token-a');
  localStorage.setItem('fromm_local_device_id_v1','00000000-0000-4000-8000-000000000001');
  localStorage.setItem('fromm_login_email_v1',A);
  localStorage.setItem('fromm_token_expiry',String(Math.floor(Date.now()/1000)-60));
 },[A]);
 await p.route('**/*',async route=>{
  let u=new URL(route.request().url());if(u.pathname==='/__fromm_proxy')u=new URL(u.searchParams.get('url'));
  if(u.origin===new URL(server.url).origin)return route.continue();
  if(!u.hostname.endsWith('frommyarti.com'))return route.abort();
  if(u.pathname.endsWith('/auth/exist'))return route.fulfill({contentType:'application/json',body:JSON.stringify({success:true})});
  if(u.pathname.endsWith('/auth/signin')){signins.push(JSON.parse(route.request().postData()||'{}').username);await held;
   return route.fulfill({contentType:'application/json',body:JSON.stringify({success:true,data:{accessToken:'synthetic-token-b'}})});}
  return route.fulfill({contentType:'application/json',body:JSON.stringify({success:true,data:{chatRooms:[],rooms:[],channels:[],liveRooms:[]}})});
 });
 await p.goto(server.url);
 await p.locator('.login-panel').waitFor({state:'visible'});
 assert.match(await p.locator('#loginStatus').textContent(),/유효/,'expired account A asks for login');
 // Simulate account A data still present in memory from before the expiry.
 await p.evaluate(()=>{state.room={hostChatRoomId:'synthetic-room-a',host:{nick:'Synthetic A'}};state.messages=[{messageId:'synthetic-a-1',type:'text',content:'synthetic'}];});
 // PC has one button that checks the email and logs in (2026-12-28); the sign-in answer is held to look in between.
 await p.fill('#loginEmail',B);await p.fill('#loginPassword','synthetic-password');await p.click('#loginBtn');
 while(!signins.length)await p.waitForTimeout(20);
 assert.equal(await p.evaluate(()=>localStorage.getItem('fromm_login_email_v1')),A,'email check keeps the saved token paired with its own account');
 assert.equal(await p.evaluate(()=>currentAccountScope()),A,'unverified email cannot take over the saved account scope');
 answer();
 await p.locator('#loginGate').waitFor({state:'hidden'});
 assert.deepEqual(signins,[B]);
 const after=await p.evaluate(()=>({scope:currentAccountScope(),email:localStorage.getItem('fromm_login_email_v1'),token:localStorage.getItem('fromm_local_access_token_v1'),
  expiry:localStorage.getItem('fromm_token_expiry'),room:state.room,messages:state.messages.length}));
 assert.deepEqual(after,{scope:B,email:B,token:'synthetic-token-b',expiry:null,room:null,messages:0},'account B starts without account A memory or expiry');
 await p.reload();await p.locator('#loginGate').waitFor({state:'hidden'});
 assert.equal(await p.evaluate(()=>currentAccountScope()),B,'reload keeps account B and is not expired by account A expiry');
 assert.deepEqual(errors,[]);await context.close();
 console.log('account switch: saved email/token pairing, memory reset and expiry isolation PASS');
}finally{await browser.close();await server.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
