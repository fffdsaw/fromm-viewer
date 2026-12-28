'use strict';
// PC theme settings: light and dark themes apart, and following the computer's dark mode (off unless turned on).
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const {serve,open}=require('./helpers/phase3-fixture.cjs');
const out=process.env.PC_SCREENS_DIR;if(out)fs.mkdirSync(out,{recursive:true});
(async()=>{const server=await serve(),browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{})});
const show=async page=>{await page.evaluate(()=>FrommGlowME.setRailOpen(true));await page.locator('#glassSettingsBtn').click();await page.locator('#glassSettingsDialog[open]').waitFor();await page.locator('[data-settings-tab="theme"]').click();};
const look=page=>page.evaluate(()=>({theme:document.documentElement.dataset.frommTheme,scheme:document.documentElement.style.colorScheme,follow:FrommThemes.follow,shown:document.querySelector('#themeFollow')?.checked,pressed:[...document.querySelectorAll('[data-theme-choice][aria-pressed=true]')].map(b=>b.dataset.themeChoice)}));
const is=async(page,theme,follow,what)=>{const now=await look(page);assert.deepEqual(now,{theme,scheme:theme==='classic'?'dark':'light',follow,shown:follow,pressed:[theme]},what);};
try{
 {
  const {page,context,errors}=await open(browser,server.url,{width:1440,height:900});await page.emulateMedia({colorScheme:'dark'});await show(page);
  await is(page,'glow',false,'off by default, also on a dark computer');
  // Groups.
  const groups=await page.evaluate(()=>{const top=e=>e.getBoundingClientRect().top,kinds=[...document.querySelectorAll('.theme-kind')];return {titles:kinds.map(k=>k.textContent.trim()),dark:[...document.querySelectorAll('[data-theme-choice]')].filter(b=>top(b)>top(kinds[1])).map(b=>b.innerText.trim().split('\n').filter(Boolean)),light:[...document.querySelectorAll('[data-theme-choice]')].filter(b=>top(b)<top(kinds[1])).map(b=>b.innerText.trim())};});
  assert.deepEqual(groups,{titles:['밝은 테마','어두운 테마'],light:['Glow ME','Aqua','Sky','Lavender','Neutral'],dark:[['Classic','검정 · 핑크']]});
  await page.locator('[data-theme-choice="sky"]').click();await is(page,'sky',false);
  // On: dark now, and back to the chosen theme when the computer is light again.
  const toggle=page.getByRole('switch',{name:'컴퓨터의 다크 모드 따라가기'});await toggle.click();await is(page,'classic',true,'the computer is dark');
  if(out){await page.waitForTimeout(500);await page.screenshot({path:out+'/theme-dark.png'});}
  await page.emulateMedia({colorScheme:'light'});await page.waitForFunction(()=>FrommThemes.value==='sky');await is(page,'sky',true,'the original theme');
  if(out){await page.waitForTimeout(500);await page.screenshot({path:out+'/theme-light.png'});}
  // Another light theme while light keeps following; it is the one that comes back.
  await page.locator('[data-theme-choice="aqua"]').click();await is(page,'aqua',true);
  await page.emulateMedia({colorScheme:'dark'});await page.waitForFunction(()=>FrommThemes.value==='classic');await page.emulateMedia({colorScheme:'light'});await page.waitForFunction(()=>FrommThemes.value==='aqua');
  // A pick the computer's mode would hide shows at once and ends the following.
  await page.locator('[data-theme-choice="classic"]').click();await is(page,'classic',false,'picked by hand');
  // Following from Classic on a light computer: the last light theme.
  await toggle.click();await is(page,'aqua',true);await toggle.click();await is(page,'classic',false,'off: what was picked');await toggle.click();
  // Saved, and applied before the page is drawn.
  await page.emulateMedia({colorScheme:'dark'});await page.reload();assert.equal(await page.evaluate(()=>FrommThemes.value+FrommThemes.follow),'classictrue');
  await page.emulateMedia({colorScheme:'light'});await page.waitForFunction(()=>FrommThemes.value==='aqua');
  assert.deepEqual(errors,[]);await context.close();
 }
 {
  // Keyboard, accessibility names and the reset button.
  const {page,context,errors}=await open(browser,server.url,{width:900,height:700});await show(page);await page.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
  await page.locator('#themeFollow').focus();await page.keyboard.press('Space');assert.equal(await page.evaluate(()=>FrommThemes.follow),true);
  for(const theme of ['glow','classic']){await page.emulateMedia({colorScheme:theme==='classic'?'dark':'light'});await page.waitForFunction(t=>FrommThemes.value===t,theme);await page.waitForTimeout(300);
   assert.deepEqual(await page.evaluate(async()=>(await axe.run('#glassSettingsDialog',{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}})).violations.map(v=>v.id+' '+v.nodes.map(n=>n.target).join())),[],theme);}
  await page.locator('.glass-settings-reset').click();await is(page,'glow',false,'reset turns it off');assert.deepEqual(errors,[]);await context.close();
 }
 {
  // An older choice without the new entries: nothing changes by itself.
  const context=await browser.newContext({viewport:{width:1440,height:900},colorScheme:'dark'});await context.addInitScript(()=>localStorage.setItem('fromm.theme.v1','lavender'));const page=await context.newPage();await page.goto(server.url);
  assert.equal(await page.evaluate(()=>FrommThemes.value+FrommThemes.follow),'lavenderfalse');await context.close();
 }
 {
  const {page,context,errors}=await open(browser,server.url,{width:390,height:844});await show(page);
  assert.equal(await page.locator('.theme-kind').first().isVisible(),false);assert.equal(await page.locator('#themeFollow').isVisible(),false,'phones keep the plain list');
  assert.equal((await page.locator('[data-theme-choice="classic"]').innerText()).trim(),'Classic · 그레이/핑크');assert.equal(await page.locator('.theme-storage-note').isVisible(),true);
  assert.deepEqual(errors,[]);await context.close();
 }
 console.log('PASS theme groups and following the computer');
}finally{await browser.close();await server.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
