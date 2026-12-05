'use strict';
// PC header: 대화 · LIVE · Channel text links, Replay as a Channel content kind, and no rail:
// the artist is picked from the name ⌄ (the list ends with login time, settings and logout)
// and the conversation kind from "전체 대화 ⌄". Phones keep the rail and header controls.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {serve,open}=require('./helpers/phase3-fixture.cjs');
const menuValues=page=>page.locator('.morph-menu-content [role="menuitemradio"]').evaluateAll(es=>es.map(e=>[e.dataset.morphValue,e.textContent.trim(),e.getAttribute('aria-checked')]));
async function openContentMenu(page){
 await page.locator('.viewer-header [data-channel-content-menu]').click();
 await page.waitForFunction(()=>document.querySelector('.morph-menu-content [role="menuitemradio"]')?.checkVisibility());
}
async function closeMenu(page){await page.keyboard.press('Escape');await page.waitForFunction(()=>!window.FrommMorphMenus?.snapshot.open);}
const pickerItems=page=>page.locator('#pcPickerList [role="menuitemradio"]').evaluateAll(es=>es.map(e=>[e.querySelector('.pc-picker-name').textContent,e.getAttribute('aria-checked'),e.querySelector('.pc-picker-badge,.pc-picker-count')?.textContent||'']));
const pickerOpen=(page,kind)=>page.waitForFunction(kind=>{const p=document.querySelector('#pcPicker');return !p.hidden&&p.dataset.kind===kind&&p.checkVisibility()&&!p.getAnimations().some(a=>a.playState==='running');},kind);
const pickerClosed=page=>page.waitForFunction(()=>document.querySelector('#pcPicker').hidden);
const active=page=>page.evaluate(()=>document.activeElement.id||document.activeElement.className);
(async()=>{
 const server=await serve(),browser=await chromium.launch();
 try{
  const {page,context,errors}=await open(browser,server.url,{width:1440,height:900});
  await page.evaluate(()=>{localStorage.setItem(AUTH_EXPIRY_KEY,String(Date.now()+(325*60+56)*60000));syncTokenCountdown();});
  const views=page.locator('#pcViewSwitch>button');
  assert.deepEqual(await views.evaluateAll(es=>es.map(e=>[e.dataset.pcView,e.textContent.trim(),e.getAttribute('aria-current')])),[['chat','대화','page'],['live','LIVE','false'],['channel','Channel','false']],'대화 · LIVE · Channel, 대화 current on the artist feed');
  const refresh=await page.locator('#scanBtn').boundingBox(),links=await page.locator('#pcViewSwitch').boundingBox();
  assert.ok(links.x+links.width<=refresh.x,'the links sit before refresh');
  for(const selector of ['#tokenLifeWrap','#logoutMiniBtn','#sidebar','#railEdge','#sidebarToggleBtn'])assert.equal(await page.locator(selector).isVisible(),false,selector+' is not shown on PC');
  assert.equal(await page.evaluate(()=>document.querySelector('#timeline').getBoundingClientRect().left>200),true,'no rail column is reserved');
  // Text links (option 다): no fill or rim, the current view is underlined.
  const look=key=>page.locator(`#pcViewSwitch [data-pc-view="${key}"]`).evaluate(e=>{const s=getComputedStyle(e);return {fill:s.backgroundColor,image:s.backgroundImage,border:s.borderTopWidth,shadow:s.boxShadow};});
  assert.deepEqual(await look('channel'),{fill:'rgba(0, 0, 0, 0)',image:'none',border:'0px',shadow:'none'});
  assert.match((await look('chat')).shadow,/0px -2\.5px 0px 0px inset$/,'대화 is underlined on the artist feed');

  // The pickers: a plain ⌄ right after the artist name, and "전체 대화 ⌄" leading the stats line.
  const artistPick=page.locator('#pcArtistPicker'),filterPick=page.locator('#pcFilterPicker');
  const title=await page.locator('#artistTitle').boundingBox(),chevron=await artistPick.boundingBox(),filter=await filterPick.boundingBox(),stats=await page.locator('#artistMediaStats').boundingBox();
  assert.ok(chevron.x>=title.x+title.width-8&&chevron.x<title.x+title.width+16&&Math.abs((chevron.y+chevron.height/2)-(title.y+title.height/2))<4,'the ⌄ follows the name');
  assert.ok(filter.x>chevron.x+chevron.width&&filter.x+filter.width<=stats.x,'전체 대화 ⌄ before the counts');
  assert.deepEqual(await artistPick.evaluate(e=>[e.getAttribute('aria-haspopup'),e.getAttribute('aria-expanded'),e.getAttribute('aria-label')]),['menu','false','아티스트 바꾸기']);
  assert.deepEqual(await filterPick.evaluate(e=>[e.textContent.trim(),e.getAttribute('aria-label')]),['전체 대화','대화 종류 · 전체 대화']);
  assert.equal(await artistPick.evaluate(e=>getComputedStyle(e).backgroundColor),'rgba(0, 0, 0, 0)','the artist ⌄ is a plain chevron');

  // Another artist with new messages: a red dot on the ⌄ and the count in the list.
  await page.evaluate(()=>{const row=document.querySelectorAll('#rooms .room')[1];let badge=row.querySelector('.rail-unread');if(!badge){badge=document.createElement('span');badge.className='rail-unread';badge.setAttribute('aria-hidden','true');row.append(badge);}badge.hidden=false;badge.textContent='3';row.classList.add('has-unread');row.setAttribute('aria-label','아티스트 2 · 새 메시지 3개');});
  await page.waitForFunction(()=>document.querySelector('#pcArtistPicker').classList.contains('has-unread'));
  assert.equal(await artistPick.locator('.pc-picker-dot').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(229, 47, 66)');
  assert.equal(await artistPick.getAttribute('aria-label'),'아티스트 바꾸기 · 다른 아티스트에 새 메시지');

  // The artist list: every artist, the current one checked, then the account row.
  await artistPick.click();await pickerOpen(page,'artist');
  assert.equal(await artistPick.getAttribute('aria-expanded'),'true');
  const artists=await pickerItems(page);
  assert.equal(artists.length,await page.locator('#rooms .room').count(),'one item per artist');
  assert.deepEqual(artists.slice(0,3),[['테스트 아티스트','true',''],['아티스트 2','false','3'],['아티스트 3','false','']]);
  assert.equal(await page.locator('#pcPickerList [role="menuitemradio"]').nth(1).getAttribute('aria-label'),'아티스트 2 · 새 메시지 3개','the list keeps the unread label');
  assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('aria-checked')),'true','focus starts on the current artist');
  const box=await page.locator('#pcPicker').boundingBox(),header=await page.locator('.viewer-header').boundingBox();
  assert.ok(box.y>=header.y+header.height&&box.y<header.y+header.height+16&&box.x<chevron.x,'the list opens under the header at the artist');
  assert.ok(box.y+box.height<=900,'the list fits the window (it scrolls inside)');
  // Account row (the mock): a "time 남음" pill, then round settings and logout on one row.
  assert.deepEqual(await page.locator('#pcPicker .rail-foot>*').evaluateAll(es=>es.map(e=>e.classList[0])),['rail-token','glass-settings-footer','rail-logout']);
  assert.match(await page.locator('#pcPicker .rail-token-text').textContent(),/^325h \d+m$/);
  assert.equal(await page.locator('#pcPicker .rail-token-left').isVisible(),true,'the pill reads "time 남음"');
  const foot=await page.evaluate(()=>{const b=s=>{const r=document.querySelector('#pcPicker .rail-foot '+s).getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};};return {list:document.querySelector('#pcPickerList').getBoundingClientRect().bottom,token:b('.rail-token'),settings:b('#glassSettingsBtn'),logout:b('.rail-logout')};});
  assert.ok(foot.token.y>=foot.list,'the account row ends the list');
  assert.ok(Math.abs((foot.token.y+foot.token.h/2)-(foot.settings.y+foot.settings.h/2))<1&&Math.abs(foot.settings.y-foot.logout.y)<1,'one row');
  assert.ok(foot.token.x+foot.token.w<foot.settings.x&&foot.settings.x+foot.settings.w<=foot.logout.x,'pill, then settings, then logout');
  assert.deepEqual([foot.settings.w,foot.settings.h,foot.logout.w,foot.logout.h],[36,36,36,36],'round buttons');
  assert.equal(await page.locator('#pcPicker .rail-logout').evaluate(e=>getComputedStyle(e).borderTopLeftRadius),'50%');
  // Keyboard: arrows move through the artists and the account row; Escape closes and returns to the ⌄.
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.evaluate(()=>document.activeElement.querySelector('.pc-picker-name')?.textContent),'아티스트 2');
  await page.keyboard.press('End');assert.equal(await active(page),'rail-logout','End reaches logout');
  await page.keyboard.press('ArrowDown');assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('aria-checked')),'true','the arrows wrap around');
  await page.keyboard.press('Escape');await pickerClosed(page);
  assert.equal(await active(page),'pcArtistPicker');assert.equal(await artistPick.getAttribute('aria-expanded'),'false');
  // ArrowDown on the ⌄ opens the list; Tab leaves it closed.
  await page.keyboard.press('ArrowDown');await pickerOpen(page,'artist');
  await page.keyboard.press('Tab');await pickerClosed(page);assert.equal(await active(page),'pcArtistPicker');
  // A click outside closes it; the name opens it as well.
  await page.locator('#artistTitle').click();await pickerOpen(page,'artist');
  await page.mouse.click(1000,600);await pickerClosed(page);
  // Picking an artist uses the rail's own route (selectRoom).
  await artistPick.click();await pickerOpen(page,'artist');
  await page.locator('#pcPickerList [role="menuitemradio"]').nth(2).click();
  await page.waitForFunction(()=>state.room===state.rooms[2]&&document.querySelector('#artistTitle').textContent==='아티스트 3');
  await pickerClosed(page);assert.equal(await active(page),'pcArtistPicker');
  await artistPick.click();await pickerOpen(page,'artist');
  assert.deepEqual((await pickerItems(page)).filter(([,checked])=>checked==='true').map(([name])=>name),['아티스트 3']);
  // Settings and logout from the account row.
  await page.evaluate(()=>{window.logoutClicks=0;document.querySelector('#logoutMiniBtn').addEventListener('click',e=>{window.logoutClicks++;e.stopImmediatePropagation();},{capture:true});});
  await page.locator('#pcPicker .rail-logout').click();
  assert.equal(await page.evaluate(()=>window.logoutClicks),1,'the logout button uses the header logout');
  await pickerClosed(page);
  await artistPick.click();await pickerOpen(page,'artist');
  await page.locator('#pcPicker #glassSettingsBtn').click();
  await page.waitForFunction(()=>document.querySelector('#glassSettingsDialog')?.open);
  await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('#glassSettingsDialog').open);
  await page.waitForFunction(()=>document.activeElement?.id==='pcArtistPicker');
  await page.evaluate(()=>{document.querySelector('#logoutMiniBtn').style.display='none';});
  await page.waitForFunction(()=>document.querySelector('#pcPicker .rail-logout').hidden);

  // The conversation kind: 전체 대화 / 미디어 / 사진 / 영상 / 음성 / 투표 with the counts.
  await filterPick.click();await pickerOpen(page,'filter');
  const kinds=await pickerItems(page);
  assert.deepEqual(kinds.map(([name,checked])=>[name,checked]),[['전체 대화','true'],['미디어','false'],['사진','false'],['영상','false'],['음성','false'],['투표','false']]);
  assert.ok(kinds.slice(1,5).every(([,,count])=>/^\d+$/.test(count)),'media kinds show their counts');
  assert.equal(await page.locator('#pcPicker .rail-foot').isVisible(),false,'no account row in the kind menu');
  const kindBox=await page.locator('#pcPicker').boundingBox(),filterNow=await filterPick.boundingBox();
  assert.ok(Math.abs(kindBox.x-filterNow.x)<8&&kindBox.y>filterNow.y+filterNow.height,'the kind menu opens under its button');
  await page.locator('#pcPickerList [role="menuitemradio"]').nth(2).click();
  await page.waitForFunction(()=>state.filter==='image'&&document.querySelector('.pc-filter-label').textContent==='사진');
  assert.equal(await filterPick.getAttribute('aria-label'),'대화 종류 · 사진');
  assert.equal(await page.locator('#pcViewSwitch [data-pc-view="chat"]').getAttribute('aria-current'),'page','a media kind is still 대화');

  // Channel: the Channel title, no artist pickers; Replay is the last plain item of its content menu.
  await page.locator('#pcViewSwitch [data-pc-view="channel"]').click();
  await page.waitForFunction(()=>state.filter==='live'&&state.live.centerMode==='channel'&&document.querySelector('.viewer-header [data-channel-content-menu]')?.checkVisibility());
  assert.equal(await page.locator('#pcViewSwitch [data-pc-view="channel"]').getAttribute('aria-current'),'page');
  assert.match((await look('channel')).shadow,/0px -2\.5px 0px 0px inset$/,'the current view is underlined');
  assert.equal((await look('channel')).fill,'rgba(0, 0, 0, 0)','no pill behind the current view');
  assert.equal(await page.locator('.pc-mode-title').textContent(),'Channel');
  // The kind ⌄ belongs to the artist feed; the artist ⌄ follows the view title, so settings and logout stay reachable.
  assert.equal(await page.locator('#pcFilterPicker').isVisible(),false,'#pcFilterPicker belongs to the artist feed');
  assert.equal(await page.locator('#pcArtistPicker').evaluate(e=>e.checkVisibility()&&e.previousElementSibling?.classList.contains('pc-mode-title')),true,'the artist ⌄ follows the Channel title');
  await page.locator('#pcArtistPicker').click();await page.waitForFunction(()=>{const p=document.querySelector('#pcPicker');return !p.hidden&&p.dataset.kind==='artist';});
  assert.equal(await page.locator('#pcPickerList [aria-checked="true"]').count(),0,'no artist is checked outside the artist feed');assert.equal(await page.locator('#pcPicker #glassSettingsBtn').isVisible(),true,'settings is reachable from Channel');
  await page.keyboard.press('Escape');await page.waitForFunction(()=>document.querySelector('#pcPicker').hidden);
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
  assert.deepEqual(await views.evaluateAll(es=>es.map(e=>e.getAttribute('aria-current'))),['false','page','false']);
  assert.equal(await page.locator('.pc-mode-title').textContent(),'LIVE');
  assert.equal(await page.locator('[data-live-center-mode="replay"]:visible,[data-glow-nav="replay"]:visible').count(),0,'no Replay switch on the LIVE view');
  // Keyboard: the links are ordinary buttons in the header order.
  await page.locator('#pcViewSwitch [data-pc-view="live"]').focus();await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(()=>document.activeElement.dataset.pcView),'channel');
  await page.keyboard.press('Shift+Tab');await page.keyboard.press('Shift+Tab');
  assert.equal(await page.evaluate(()=>document.activeElement.dataset.pcView),'chat');
  // 대화 returns to the artist and the kind that were showing.
  await page.keyboard.press('Enter');
  await page.waitForFunction(()=>state.filter==='image'&&!document.querySelector('#pcViewSwitch [data-pc-view="chat"]').dataset.busy);
  assert.equal(await page.locator('#artistTitle').textContent(),'아티스트 3');
  assert.equal(await page.locator('.pc-filter-label').textContent(),'사진');
  assert.deepEqual(await views.evaluateAll(es=>es.map(e=>e.getAttribute('aria-current'))),['page','false','false']);
  // A broadcast turns the header LIVE dot red.
  await page.evaluate(()=>{state.live.entrances=[{id:'live-fixture'}];state.live.config=null;syncHeaderLiveIndicator();});
  assert.equal(await page.locator('#pcViewSwitch .pc-view-dot').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(229, 47, 66)');
  assert.deepEqual(errors,[]);await context.close();
  console.log('PC: 대화/LIVE/Channel links, artist ⌄ list with unread counts and the account row, kind ⌄, Replay in the Channel menu, keyboard PASS');

  // Phones: the rail keeps the filters and LIVE/Replay/Channel, the header keeps its controls, and the menu has no Replay.
  const phone=await open(browser,server.url,{width:390,height:844});
  for(const selector of ['#pcViewSwitch','#pcArtistPicker','#pcFilterPicker','#pcPicker'])assert.equal(await phone.page.locator(selector).isVisible(),false,selector+' is PC only');
  assert.deepEqual(await phone.page.locator('.glowme-nav :is([data-glow-nav="all"],[data-glow-nav="image"],[data-glow-nav="live"],[data-glow-nav="replay"],[data-glow-nav="channel"])').evaluateAll(es=>es.map(e=>getComputedStyle(e).display!=='none')),[true,true,true,true,true]);
  assert.equal(await phone.page.locator('#sidebarToggleBtn').isVisible(),true,'phones keep the rail button');
  assert.equal(await phone.page.locator('.rail-foot').isVisible(),false);
  assert.equal(await phone.page.locator('#logoutMiniBtn').isVisible(),true);
  await phone.page.locator('#artistTitle').click();
  assert.equal(await phone.page.locator('#pcPicker').isVisible(),false,'the name opens nothing on phones');
  await phone.page.evaluate(()=>{state.live.centerMode='channel';return setFilter('live');});
  await phone.page.waitForFunction(()=>document.querySelector('[data-channel-content-menu]')?.checkVisibility());
  await phone.page.locator('[data-channel-content-menu]').first().click();
  await phone.page.waitForFunction(()=>document.querySelector('.morph-menu-content [role="menuitemradio"]')?.checkVisibility());
  assert.equal((await menuValues(phone.page)).some(([value])=>value==='replay'),false,'phones keep Replay in the rail');
  assert.equal(await phone.page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  assert.deepEqual(phone.errors,[]);await phone.context.close();
  console.log('390: rail filters and LIVE/Replay/Channel, header controls and Channel menu unchanged PASS');
 }finally{await browser.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
