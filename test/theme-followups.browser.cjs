'use strict';
// Synthetic fixture only. Palette follow-ups: no white glass lines on the search/date
// panel, a palette-colored chat input focus ring, palette text for the empty artist
// prompt and a palette box for the login advanced options. Glow keeps its own look.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {serve,open}=require('./helpers/phase3-fixture.cjs');
const white=/255, 255, 255/;
(async()=>{const server=await serve(),browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{})});
try{
 for(const width of [1440,390]){
  const {page,context,errors}=await open(browser,server.url,{width,height:900});
  const palette=()=>page.evaluate(()=>{const root=getComputedStyle(document.documentElement),probe=document.createElement('i');document.body.append(probe);
   const color=name=>{probe.style.color=root.getPropertyValue(name);return getComputedStyle(probe).color;};
   const out={accent:color('--theme-accent'),muted:color('--theme-muted'),bg:color('--theme-bg'),line:color('--theme-line')};probe.remove();return out;});
  for(const theme of ['classic','sky','glow']){
   await page.evaluate(t=>FrommThemes.set(t),theme);
   const want=await palette();
   // 1) Search/date panel: only the palette border, no white rims or inset highlights.
   await page.evaluate(()=>openChatToolsPanel());
   await page.locator('#chatToolsPanel').waitFor({state:'visible'});
   const panel=await page.evaluate(()=>{const p=document.querySelector('#chatToolsPanel'),before=getComputedStyle(p,'::before'),css=s=>getComputedStyle(document.querySelector(s));
    return {shadow:css('#chatToolsPanel').boxShadow,ring:before.borderTopColor+' '+before.boxShadow,input:css('#chatSearchInput').boxShadow,jump:css('#dateJumpBtn').boxShadow,border:css('#chatToolsPanel').borderTopColor};});
   if(theme==='glow')assert.match(panel.ring,white,'Glow keeps its liquid panel rim');
   else{
    for(const [name,value] of Object.entries(panel))if(name!=='border')assert.doesNotMatch(value,white,`${theme}: no white line on the panel ${name}`);
    assert.equal(panel.border,want.line,`${theme}: the panel keeps its palette border`);
   }
   await page.keyboard.press('Escape');
   // 2) Chat input focus ring follows the palette accent.
   const ring=await page.evaluate(()=>{const input=document.querySelector('#conversationInput');for(let e=input;e&&e!==document.body;e=e.parentElement)e.hidden=false;
    input.closest('#conversationDock')?.style.setProperty('display','flex');input.focus();const s=getComputedStyle(input);const out=[input.matches(':focus-visible'),s.outlineColor,s.outlineStyle];input.blur();return out;});
   assert.deepEqual(ring,[true,theme==='glow'?'rgb(8, 126, 131)':want.accent,'solid'],`${theme}: chat input focus ring`);
   // 3) Empty artist prompt uses the palette's muted text.
   const prompt=await page.evaluate(()=>{const room=state.room;state.room=null;render();const el=document.querySelector('.artist-select-prompt'),c=el&&getComputedStyle(el).color;state.room=room;render();return c;});
   assert.equal(prompt,theme==='glow'?'rgb(72, 103, 94)':want.muted,`${theme}: artist prompt color`);
   // 4) Login advanced options box follows the palette.
   await page.evaluate(()=>showLoginGate());
   if(await page.locator('#authAdvanced').isHidden())await page.locator('#authAdvancedToggle').click();
   const box=await page.locator('#authAdvanced').evaluate(e=>[getComputedStyle(e).backgroundColor,getComputedStyle(e).borderTopColor,getComputedStyle(e.querySelector('label')).color,getComputedStyle(e.querySelector('.pages-bridge-note')).color]);
   if(theme==='glow')assert.equal(box[0],'rgb(237, 247, 244)','Glow keeps its mint advanced box');
   else assert.deepEqual(box,[want.bg,want.line,want.muted,want.muted],`${theme}: login advanced box`);
   await page.locator('#authAdvancedToggle').click();
   await page.evaluate(()=>hideLoginGate());
  }
  assert.deepEqual(errors,[]);await context.close();
  console.log(`${width}: search/date panel without white lines, chat input ring, artist prompt and login advanced box follow Classic/Sky; Glow unchanged PASS`);
 }
}finally{await browser.close();await server.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
