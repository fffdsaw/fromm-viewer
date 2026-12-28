'use strict';
// Synthetic accounts and replies only. PC login: one button, and what the screen says about the extension.
// The page is served under its public address so the extension check runs; nothing leaves this machine.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),site='https://fffdsaw.github.io/fromm-viewer/',out=process.env.PC_SCREENS_DIR;if(out)fs.mkdirSync(out,{recursive:true});
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/json'};
(async()=>{const browser=await chromium.launch();
async function visit({extension='script',viewport={width:1440,height:900},...options}={}){
 const context=await browser.newContext({viewport,...options}),page=await context.newPage(),errors=[],calls=[];
 const api={extension,exist:{success:true},signin:[200,{success:true,data:{accessToken:'synthetic-token'}}],hold:null};
 page.on('pageerror',e=>errors.push(e.message));
 // What the extension's page script does.
 if(extension==='script')await context.addInitScript(()=>window.addEventListener('message',e=>{const m=e.data;if(m?.protocol==='fromm-folder-v1'&&m.direction==='page'&&m.value.method==='extension')window.postMessage({protocol:'fromm-folder-v1',direction:'extension',value:{ok:true,extensionVersion:'1.1.1',id:m.value.id}},location.origin);}));
 await context.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url());
  if(url.hostname==='fffdsaw.github.io'){const name=decodeURIComponent(url.pathname.replace('/fromm-viewer/',''))||'index.html',file=path.join(root,name);
   return fs.existsSync(file)?route.fulfill({contentType:types[path.extname(file)]||'application/octet-stream',body:fs.readFileSync(file)}):route.fulfill({status:404,body:''});}
  if(!url.hostname.endsWith('frommyarti.com')||api.extension==='none')return route.abort();
  const reply=(status,body)=>route.fulfill({status,contentType:'application/json',headers:{'access-control-allow-origin':'https://fffdsaw.github.io','access-control-allow-headers':'*','access-control-allow-methods':'GET, POST, OPTIONS'},body:JSON.stringify(body)});
  if(request.method()!=='OPTIONS'&&url.pathname.startsWith('/auth/'))calls.push(request.method()+' '+url.pathname);
  if(url.pathname==='/auth/exist')return request.method()==='GET'?reply(405,{}):reply(200,api.exist);
  if(url.pathname==='/auth/signin'){if(api.hold)await api.hold;return reply(...api.signin);}
  return reply(200,{success:true,data:{chatRooms:[],rooms:[],channels:[],liveRooms:[]}});
 });
 await page.goto(site);await page.locator('.login-panel').waitFor({state:'visible'});
 const state=want=>page.waitForFunction(want=>FrommLoginHelp.state===want,want,{timeout:9000});
 const shot=name=>out&&page.screenshot({path:`${out}/${name}.png`});
 return {context,page,errors,calls,api,state,shot,status:()=>page.locator('#loginStatus').textContent()};
}
const cases={
 async 'one button with the extension'(){
  const {context,page,errors,calls,api,state,shot,status}=await visit();await state('ready');
  assert.deepEqual(calls,[],'the extension answered, so nothing was asked of Fromm');
  assert.equal(await page.locator('#checkEmailBtn').isVisible(),false);assert.equal(await page.locator('#loginBtn').isEnabled(),true);
  assert.equal(await status(),'','no step to announce');assert.equal(await page.locator('#loginExtensionState').textContent(),'확장프로그램 연결됨');
  assert.equal(await page.locator('#loginExtensionBox').isVisible(),false);
  assert.equal((await page.locator('.login-privacy-note').innerText()).trim(),'로그인 상태는 이 브라우저에만 저장돼요.\n비밀번호는 저장하지 않아요.');
  await shot('login');
  // Help holds what 'advanced options' held.
  await page.click('text=로그인이 안 되나요?');assert.equal(await page.locator('#copyDiagBtn').isVisible(),true);assert.equal(await page.locator('#authAdvancedToggle').getAttribute('aria-expanded'),'true');
  await page.click('text=로그인이 안 되나요?');assert.equal(await page.locator('#authAdvanced').isVisible(),false);
  // Each missing piece is said before anything is sent.
  await page.click('#loginBtn');assert.match(await status(),/이메일 형식/);
  await page.fill('#loginEmail','fan@example.test');await page.press('#loginEmail','Enter');assert.equal(await page.evaluate(()=>document.activeElement.id),'loginPassword','Enter goes on to the password');
  await page.click('#loginBtn');assert.match(await status(),/비밀번호를 입력/);assert.deepEqual(calls,[]);
  // Unknown account: no password is sent.
  api.exist={success:false,message:'합성 없는 계정'};await page.fill('#loginPassword','synthetic-password');await page.press('#loginPassword','Enter');
  await page.waitForFunction(()=>document.querySelector('#loginStatus').textContent==='합성 없는 계정');assert.deepEqual(calls,['POST /auth/exist']);
  assert.equal(await page.locator('#loginBtn').isEnabled(),true,'ready to try again');
  // Wrong password.
  api.exist={success:true};api.signin=[401,{success:false,message:'합성 비밀번호 오류'}];await page.click('#loginBtn');
  await page.waitForFunction(()=>document.querySelector('#loginStatus').textContent==='합성 비밀번호 오류');assert.deepEqual(calls.slice(1),['POST /auth/exist','POST /auth/signin']);
  assert.equal(await page.locator('#loginStatus').evaluate(e=>e.classList.contains('error')),true);await shot('login-error');
  // Pressing twice logs in once.
  api.signin=[200,{success:true,data:{accessToken:'synthetic-token'}}];let release;api.hold=new Promise(r=>release=r);calls.length=0;
  await page.click('#loginBtn');await page.press('#loginPassword','Enter');await page.waitForTimeout(150);assert.equal(await page.locator('#loginBtn').isDisabled(),true);assert.equal(await status(),'로그인 중...');release();
  await page.locator('#loginGate').waitFor({state:'hidden'});assert.deepEqual(calls,['POST /auth/exist','POST /auth/signin']);
  const saved=await page.evaluate(()=>({all:JSON.stringify(localStorage),email:localStorage.getItem('fromm_login_email_v1'),field:document.querySelector('#loginPassword').value}));
  assert.equal(saved.email,'fan@example.test');assert.equal(saved.field,'');assert.doesNotMatch(saved.all,/synthetic-password/,'the password is not kept');
  // Logging out comes back to a ready button.
  await page.evaluate(()=>forgetSavedAuth());await page.locator('.login-panel').waitFor({state:'visible'});assert.equal(await page.locator('#loginBtn').isEnabled(),true);
  assert.deepEqual(errors,[]);await context.close();
 },
 async 'an older extension'(){
  const {context,page,errors,calls,state}=await visit({extension:'headers'});await state('ready');
  assert.deepEqual(calls,['GET /auth/exist'],'one look without account data');assert.equal(await page.locator('#loginExtensionBox').isVisible(),false);assert.equal(await page.locator('#loginEmail').isEnabled(),true);
  assert.deepEqual(errors,[]);await context.close();
 },
 async 'no extension, then installed'(){
  const {context,page,errors,api,state,shot}=await visit({extension:'none'});await state('missing');
  const box=page.locator('#loginExtensionBox');assert.equal(await box.isVisible(),true);assert.match(await box.innerText(),/먼저 확장프로그램이 필요해요/);
  assert.match(await box.getByRole('link',{name:'내려받기'}).getAttribute('href'),/downloads\/chrome_extension\.zip$/);assert.equal(fs.existsSync(path.join(root,'downloads/chrome_extension.zip')),true);
  assert.equal(await box.getByRole('link',{name:'설치 방법 보기'}).getAttribute('target'),'_blank');assert.match(fs.readFileSync(path.join(root,'README.md'),'utf8'),/^## 설치$/m,'the linked section exists');
  assert.equal(await page.locator('#loginBtn').isVisible(),false);assert.equal(await page.locator('#loginEmail').isDisabled(),true);
  assert.equal(await page.evaluate(()=>document.activeElement.classList.contains('login-extension-get')),true,'the keyboard is on the first thing to do');
  await shot('login-no-extension');
  await page.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
  for(const theme of ['glow','classic']){await page.evaluate(theme=>FrommThemes.set(theme),theme);await page.waitForTimeout(200);assert.deepEqual(await page.evaluate(async()=>(await axe.run('#loginGate',{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}})).violations.map(v=>v.id+' '+v.nodes.map(n=>n.target).join())),[],theme);}
  // Back from installing it: the form opens by itself.
  api.extension='headers';await page.waitForTimeout(3100);await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await state('ready');
  assert.equal(await box.isVisible(),false);assert.equal(await page.locator('#loginBtn').isEnabled(),true);assert.equal(await page.locator('#loginEmail').isEnabled(),true);
  await page.evaluate(()=>FrommThemes.set('glow'));await page.waitForTimeout(200);
  for(const theme of ['glow','sky','classic']){await page.evaluate(theme=>FrommThemes.set(theme),theme);await page.waitForTimeout(200);assert.deepEqual(await page.evaluate(async()=>(await axe.run('#loginGate',{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}})).violations.map(v=>v.id+' '+v.nodes.map(n=>n.target).join())),[],theme);}
  assert.deepEqual(errors,[]);await context.close();
 },
 async 'offline is not a missing extension'(){
  const {context,page,errors}=await visit({extension:'none'});await context.setOffline(true);
  await page.waitForFunction(()=>FrommLoginHelp.state==='unknown'||FrommLoginHelp.state==='missing',null,{timeout:9000});
  if(await page.evaluate(()=>FrommLoginHelp.state)==='missing'){await page.waitForTimeout(3100);await page.evaluate(()=>FrommLoginHelp.check());await page.waitForFunction(()=>FrommLoginHelp.state==='unknown');}
  assert.equal(await page.locator('#loginExtensionBox').isVisible(),false);assert.equal(await page.locator('#loginBtn').isEnabled(),true);assert.deepEqual(errors,[]);await context.close();
 },
 async 'phones keep their two steps'(){
  const {context,page,errors,calls,status}=await visit({extension:'none',viewport:{width:390,height:844},isMobile:true,hasTouch:true});await page.waitForTimeout(1600);
  assert.equal(await page.locator('#loginExtensionBox').isVisible(),false);assert.deepEqual(calls,[]);assert.equal(await status(),'먼저 이메일을 확인해주세요.');
  assert.equal(await page.locator('#checkEmailBtn').isVisible(),true);assert.equal(await page.locator('#loginBtn').isDisabled(),true);assert.equal(await page.locator('#authAdvancedToggle').textContent(),'고급 옵션');
  assert.equal(await page.evaluate(()=>{const y=s=>document.querySelector(s).getBoundingClientRect().top;return y('#authAdvancedToggle')<y('#loginStatus')&&y('#loginStatus')<y('#checkEmailBtn');}),true,'the old order');
  assert.deepEqual(errors,[]);await context.close();
 },
};
try{await Promise.all(Object.entries(cases).map(async([name,run])=>{try{await run();console.log('ok '+name);}catch(error){error.message=name+': '+error.message;throw error;}}));console.log('PASS PC login');}
finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
