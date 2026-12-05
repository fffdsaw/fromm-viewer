'use strict';
// PC header LIVE/Channel links, Replay as a Channel content kind, and the rail foot
// (login time, settings, logout). Phones keep the rail items and header controls.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {serve,open}=require('./helpers/phase3-fixture.cjs');
const mode=page=>page.evaluate(()=>state.filter==='live'?state.live.centerMode:state.filter);
const menuValues=page=>page.locator('.morph-menu-content [role="menuitemradio"]').evaluateAll(es=>es.map(e=>[e.dataset.morphValue,e.textContent.trim(),e.getAttribute('aria-checked')]));
async function openContentMenu(page){
 await page.locator('.viewer-header [data-channel-content-menu]').click();
 await page.waitForFunction(()=>document.querySelector('.morph-menu-content [role="menuitemradio"]')?.checkVisibility());
}
async function closeMenu(page){await page.keyboard.press('Escape');await page.waitForFunction(()=>!window.FrommMorphMenus?.snapshot.open);}
(async()=>{
 const server=await serve(),browser=await chromium.launch();
 try{
  const {page,context,errors}=await open(browser,server.url,{width:1440,height:900});
  await page.evaluate(()=>{localStorage.setItem(AUTH_EXPIRY_KEY,String(Date.now()+(325*60+56)*60000));syncTokenCountdown();});
  const views=page.locator('#pcViewSwitch>button');
  assert.deepEqual(await views.evaluateAll(es=>es.map(e=>[e.dataset.pcView,e.textContent.trim(),e.getAttribute('aria-current')])),[['live','LIVE','false'],['channel','Channel','false']],'two header links, nothing current on the artist feed');
  const refresh=await page.locator('#scanBtn').boundingBox(),links=await page.locator('#pcViewSwitch').boundingBox();
  assert.ok(links.x+links.width<=refresh.x,'LIVE/Channel sit before refresh');
  for(const selector of ['#tokenLifeWrap','#logoutMiniBtn'])assert.equal(await page.locator(selector).isVisible(),false,selector+' leaves the PC header');
  assert.deepEqual(await page.locator('.glowme-nav button').evaluateAll(es=>es.filter(e=>e.checkVisibility()).map(e=>e.dataset.glowNav)),['all','media','image','video','sound','vote'],'the rail keeps the artist filters only');
  // Text links (option 다): no fill or rim, the current view is underlined.
  const look=()=>page.locator('#pcViewSwitch [data-pc-view="channel"]').evaluate(e=>{const s=getComputedStyle(e);return {fill:s.backgroundColor,image:s.backgroundImage,border:s.borderTopWidth,shadow:s.boxShadow};});
  assert.deepEqual(await look(),{fill:'rgba(0, 0, 0, 0)',image:'none',border:'0px',shadow:'none'});

  await page.locator('#pcViewSwitch [data-pc-view="channel"]').click();
  await page.waitForFunction(()=>state.filter==='live'&&state.live.centerMode==='channel'&&document.querySelector('.viewer-header [data-channel-content-menu]')?.checkVisibility());
  assert.equal(await page.locator('#pcViewSwitch [data-pc-view="channel"]').getAttribute('aria-current'),'page');
  assert.match((await look()).shadow,/0px -2\.5px 0px 0px inset$/,'the current view is underlined');
  assert.equal((await look()).fill,'rgba(0, 0, 0, 0)','no pill behind the current view');
  assert.equal(await page.locator('.pc-mode-title').textContent(),'Channel');

  // Replay is the last plain item of Channel's content menu: no subtitle, no divider.
  await openContentMenu(page);
  const items=await menuValues(page);
  assert.deepEqual(items.at(-1),['replay','Replay','false'],'Replay is the last item');
  assert.equal(items.filter(([value])=>value==='replay').length,1);
  assert.equal(await page.locator('.morph-menu-content [data-morph-value="replay"]').evaluate(e=>e.children.length+getComputedStyle(e,'::before').content.replace('none','')),'0','plain Replay item');
  await page.locator('.morph-menu-content [data-morph-value="replay"]').click();
  await page.waitForFunction(()=>state.live.centerMode==='replay'&&/^Replay/.test(document.querySelector('.viewer-header [data-channel-content-menu]')?.textContent.trim()||''));
  assert.equal(await page.locator('.pc-mode-title').textContent(),'Channel','Replay keeps the Channel title');
  assert.equal(await page.locator('#pcViewSwitch [data-pc-view="channel"]').getAttribute('aria-current'),'page','Replay belongs to Channel in the header');
  assert.equal(await page.locator('.viewer-header [data-channel-content-menu]').count(),1,'one content menu button');
  assert.equal(await page.locator('.live-center-tabs').isVisible(),false,'no separate LIVE/Replay toggle');

  // The same menu goes back to a channel media kind.
  await openContentMenu(page);
  assert.deepEqual((await menuValues(page)).find(([value])=>value==='replay'),['replay','Replay','true'],'Replay is checked while it is shown');
  await page.locator('.morph-menu-content [data-morph-value="video"]').click();
  await page.waitForFunction(()=>state.live.centerMode==='channel'&&channelVideoState.mediaType==='video');
  await openContentMenu(page);
  assert.deepEqual((await menuValues(page)).filter(([,,checked])=>checked==='true').map(([value])=>value),['video']);
  await closeMenu(page);

  // LIVE shows the current broadcast only.
  await page.locator('#pcViewSwitch [data-pc-view="live"]').click();
  await page.waitForFunction(()=>state.live.centerMode==='live');
  assert.deepEqual(await views.evaluateAll(es=>es.map(e=>e.getAttribute('aria-current'))),['page','false']);
  assert.equal(await page.locator('.pc-mode-title').textContent(),'LIVE');
  assert.equal(await page.locator('[data-live-center-mode="replay"]:visible,[data-glow-nav="replay"]:visible').count(),0,'no Replay switch on the LIVE view');
  // Keyboard: the links are ordinary buttons in the header order.
  await page.locator('#pcViewSwitch [data-pc-view="live"]').focus();await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(()=>document.activeElement.dataset.pcView),'channel');
  await page.keyboard.press('Enter');await page.waitForFunction(()=>state.live.centerMode==='channel');
  await page.locator('#pcViewSwitch [data-pc-view="live"]').click();await page.waitForFunction(()=>state.live.centerMode==='live');

  // Rail foot: login time, settings, logout (the header's own logout handler).
  assert.deepEqual(await page.locator('#sidebar .rail-foot>*').evaluateAll(es=>es.map(e=>e.classList[0])),['rail-token','glass-settings-footer','rail-logout']);
  assert.match(await page.locator('#sidebar .rail-token-text').textContent(),/^325h \d+m$/);
  // Narrow rail: the three stack as icons. Open rail (the mock): one row, a "time 남음" pill then round settings and logout.
  const foot=()=>page.evaluate(()=>{const box=s=>{const r=document.querySelector('#sidebar .rail-foot '+s).getBoundingClientRect();return {x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)};};
   return {foot:Math.round(document.querySelector('#sidebar .rail-foot').getBoundingClientRect().height),token:box('.rail-token'),settings:box('#glassSettingsBtn'),logout:box('.rail-logout'),left:getComputedStyle(document.querySelector('#sidebar .rail-token-left')).display,
    avatars:[...document.querySelectorAll('#rooms .rail-avatar')].slice(0,8).map(a=>Math.round(a.getBoundingClientRect().top))};});
  const narrow=await foot();
  assert.ok(narrow.token.y<narrow.settings.y&&narrow.settings.y<narrow.logout.y,'narrow foot stacks time, settings and logout');
  assert.equal(narrow.left,'none','the narrow foot shows the time only');
  await page.evaluate(()=>FrommGlowME.setRailOpen(true));await page.waitForFunction(()=>document.documentElement.classList.contains('sidebar-open'));await page.waitForTimeout(350);
  const wide=await foot();
  assert.notEqual(wide.left,'none','the open foot reads "time 남음"');
  assert.ok(Math.abs((wide.token.y+wide.token.h/2)-(wide.settings.y+wide.settings.h/2))<1&&Math.abs(wide.settings.y-wide.logout.y)<1,'one row');
  assert.ok(wide.token.x+wide.token.w<wide.settings.x&&wide.settings.x+wide.settings.w<=wide.logout.x,'pill, then settings, then logout');
  assert.deepEqual([wide.settings.w,wide.settings.h,wide.logout.w,wide.logout.h],[36,36,36,36],'round buttons');
  assert.equal(await page.locator('#sidebar .rail-logout').evaluate(e=>getComputedStyle(e).borderTopLeftRadius),'50%');
  assert.equal(wide.foot,narrow.foot,'the open foot keeps the closed height, so the artist area keeps its size');
  assert.deepEqual(wide.avatars,narrow.avatars,'artists stay in place while the rail opens');
  await page.evaluate(()=>{window.logoutClicks=0;document.querySelector('#logoutMiniBtn').addEventListener('click',e=>{window.logoutClicks++;e.stopImmediatePropagation();},{capture:true});});
  await page.locator('#sidebar .rail-logout').click();
  assert.equal(await page.evaluate(()=>window.logoutClicks),1,'rail logout uses the header logout');
  await page.locator('#sidebar #glassSettingsBtn').click();
  await page.waitForFunction(()=>document.querySelector('#glassSettingsDialog')?.open);
  await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('#glassSettingsDialog').open);
  await page.evaluate(()=>{document.querySelector('#logoutMiniBtn').style.display='none';});
  await page.waitForFunction(()=>document.querySelector('#sidebar .rail-logout').hidden);
  // A broadcast turns the header LIVE dot red.
  await page.evaluate(()=>{state.live.entrances=[{id:'live-fixture'}];state.live.config=null;syncHeaderLiveIndicator();});
  assert.equal(await page.locator('#pcViewSwitch .pc-view-dot').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(229, 47, 66)');
  assert.deepEqual(errors,[]);await context.close();
  console.log('PC: LIVE/Channel header links, Replay in the Channel menu with the Channel title, LIVE alone, rail foot PASS');

  // Phones: the rail keeps LIVE/Replay/Channel, the header keeps its controls, and the menu has no Replay.
  const phone=await open(browser,server.url,{width:390,height:844});
  assert.equal(await phone.page.locator('#pcViewSwitch').isVisible(),false);
  assert.deepEqual(await phone.page.locator('.glowme-nav :is([data-glow-nav="live"],[data-glow-nav="replay"],[data-glow-nav="channel"])').evaluateAll(es=>es.map(e=>getComputedStyle(e).display!=='none')),[true,true,true]);
  assert.equal(await phone.page.locator('.rail-foot').isVisible(),false);
  assert.equal(await phone.page.locator('#logoutMiniBtn').isVisible(),true);
  await phone.page.evaluate(()=>{state.live.centerMode='channel';return setFilter('live');});
  await phone.page.waitForFunction(()=>document.querySelector('[data-channel-content-menu]')?.checkVisibility());
  await phone.page.locator('[data-channel-content-menu]').first().click();
  await phone.page.waitForFunction(()=>document.querySelector('.morph-menu-content [role="menuitemradio"]')?.checkVisibility());
  assert.equal((await menuValues(phone.page)).some(([value])=>value==='replay'),false,'phones keep Replay in the rail');
  assert.equal(await phone.page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  assert.deepEqual(phone.errors,[]);await phone.context.close();
  console.log('390: rail LIVE/Replay/Channel, header controls and Channel menu unchanged PASS');
 }finally{await browser.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
