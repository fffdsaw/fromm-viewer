'use strict';
// PC header LIVE/Channel links, Replay as a Channel content kind, and the rail as a card
// from the window top that rests out of view until the pointer reaches the left edge: conversation
// kinds (with counts), artists, then the account row (login time, settings, logout).
// Phones keep the rail items and header controls.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {serve,open,revealRail}=require('./helpers/phase3-fixture.cjs');
const mode=page=>page.evaluate(()=>state.filter==='live'?state.live.centerMode:state.filter);
const menuValues=page=>page.locator('.morph-menu-content [role="menuitemradio"]').evaluateAll(es=>es.map(e=>[e.dataset.morphValue,e.textContent.trim(),e.getAttribute('aria-checked')]));
async function openContentMenu(page){
 await page.locator('.viewer-header [data-channel-content-menu]').click();
 await page.waitForFunction(()=>document.querySelector('.morph-menu-content [role="menuitemradio"]')?.checkVisibility());
}
// The refresh arrow of a round button: the drawing, how far the drawn line (not its box) is from the button's middle, and its size.
// (It was the letter ↻, up to 3px off with the font of the computer: user report 2026-12-30.)
const arrow=(page,button)=>page.locator('.viewer-header '+button).evaluate(e=>{const icon=e.querySelector('.reload-icon'),path=icon.querySelector('path'),b=e.getBoundingClientRect(),p=path.getBoundingClientRect();
 return {drawing:icon.innerHTML,seen:path.checkVisibility(),letter:[icon.textContent.trim(),getComputedStyle(e,'::after').content].join(),centred:Math.abs(p.left+p.width/2-b.left-b.width/2)<1&&Math.abs(p.top+p.height/2-b.top-b.height/2)<1,width:Math.round(p.width)};});
async function closeMenu(page){await page.keyboard.press('Escape');await page.waitForFunction(()=>!window.FrommMorphMenus?.snapshot.open);}
(async()=>{
 const server=await serve(),browser=await chromium.launch();
 try{
  const {page,context,errors}=await open(browser,server.url,{width:1440,height:900});
  await page.evaluate(()=>{localStorage.setItem(AUTH_EXPIRY_KEY,String(Date.now()+(325*60+56)*60000));syncTokenCountdown();});
  const views=page.locator('#pcViewSwitch>button');
  assert.deepEqual(await views.evaluateAll(es=>es.map(e=>[e.dataset.pcView,e.textContent.trim(),e.getAttribute('aria-current')])),[['live','LIVE','false'],['channel','Channel','false']],'two header links (no 대화), none current on the artist feed');
  const refresh=await page.locator('#scanBtn').boundingBox(),links=await page.locator('#pcViewSwitch').boundingBox();
  assert.ok(links.x+links.width<=refresh.x,'LIVE/Channel sit before refresh');
  for(const selector of ['#tokenLifeWrap','#logoutMiniBtn'])assert.equal(await page.locator(selector).isVisible(),false,selector+' leaves the PC header');
  assert.deepEqual(await page.locator('.glowme-nav button').evaluateAll(es=>es.filter(e=>e.checkVisibility()).map(e=>e.dataset.glowNav)),['all','media','image','video','sound','vote'],'the rail keeps the artist filters only');
  // At rest the card is out of view and the conversation keeps the full width.
  const rest=await page.evaluate(()=>({right:document.querySelector('#sidebar').getBoundingClientRect().right,shown:FrommGlowME.cardShown,timeline:document.querySelector('#timeline').getBoundingClientRect().left,margin:getComputedStyle(document.querySelector('.main')).marginLeft}));
  assert.ok(rest.right<=0&&!rest.shown&&rest.margin==='0px','the card rests out of view, the content keeps the full width '+JSON.stringify(rest));
  // A quick pass over the edge does not bring it in; real movement that stays a moment does.
  await page.mouse.move(400,450);await page.mouse.move(4,450);await page.mouse.move(400,450);await page.waitForTimeout(400);
  assert.equal(await page.evaluate(()=>FrommGlowME.cardShown),false,'a quick pass leaves the card out of view');
  await revealRail(page);
  // The card: from the window top (over the header's left end), kinds then artists then the account row, ending after its content.
  const card=await page.evaluate(()=>{const box=s=>document.querySelector(s).getBoundingClientRect();const rail=box('#sidebar'),header=box('.viewer-header');
   const rooms=document.querySelector('#rooms'),step=document.querySelector('#rooms .room').getBoundingClientRect().height+(parseFloat(getComputedStyle(rooms).rowGap)||0);
   return {step,left:rail.left,top:rail.top,bottom:rail.bottom,width:rail.width,gap:rail.top-header.bottom,headerLeft:header.left,timeline:box('#timeline').left,
    order:[box('.glowme-nav').bottom<=box('#sidebar .rail-artists').top,box('#sidebar .rail-artists').bottom<=box('#sidebar .rail-foot').top],
    foot:box('#sidebar .rail-foot').bottom,open:document.documentElement.classList.contains('sidebar-open'),head:document.querySelector('.rail-head').checkVisibility(),edge:!!document.querySelector('#railEdge'),
    counts:[...document.querySelectorAll('.glowme-nav button')].filter(b=>b.checkVisibility()).map(b=>b.querySelector('.rail-nav-count')?.textContent??null)};});
  assert.equal(card.left,12);assert.equal(card.headerLeft,12,'the header spans the window above the card');
  assert.equal(Math.round(card.top),12,'12px from the window top, whatever the header height');
  assert.equal(card.timeline,rest.timeline,'the card comes in over the content, which does not move');
  assert.deepEqual(card.order,[true,true],'kinds, then artists, then the account row');
  // The list shows whole rows, so the card ends within one row step of the 12px window margin.
  assert.ok(card.bottom<=900-12+1&&card.bottom>900-12-card.step&&card.bottom-card.foot<=10,'30 artists: the card stops by the window bottom '+JSON.stringify(card));
  assert.equal(await page.locator('#rooms').evaluate(e=>e.scrollHeight>e.clientHeight+1),true,'only the artist list scrolls');
  // Six artists: the card ends after the last artist and the account row.
  await page.evaluate(()=>{[...document.querySelectorAll('#rooms .room')].slice(6).forEach(e=>e.remove());});
  await page.waitForFunction(()=>document.querySelector('#sidebar').getBoundingClientRect().bottom<800);
  assert.deepEqual(await page.evaluate(()=>{const rail=document.querySelector('#sidebar').getBoundingClientRect(),rows=document.querySelectorAll('#rooms .room');return [rows.length,Math.round(rail.bottom-document.querySelector('#sidebar .rail-foot').getBoundingClientRect().bottom)<=10,document.querySelector('#rooms').scrollHeight<=document.querySelector('#rooms').clientHeight+1];}),[6,true,true],'six artists fit without scrolling');
  assert.deepEqual([card.open,card.head,card.edge],[true,false,true],'its open form, no toggle or logo, revealed from the left edge');
  const shown=await page.evaluate(()=>{let image=0,video=0,sound=0;for(const m of state.messages)if(isArtist(m)&&isMedia(m)){const t=normType(m.type);if(t==='image')image++;else if(t==='video')video++;else if(t==='sound')sound++;}return [null,String(image+video+sound),String(image),String(video),String(sound),null];});
  assert.deepEqual(card.counts,shown,'media counts beside the kinds');
  // It stays while the pointer is on it and leaves after the pointer does.
  await page.mouse.move(120,300,{steps:4});await page.waitForTimeout(400);
  assert.equal(await page.evaluate(()=>FrommGlowME.cardShown&&document.querySelector('#sidebar').getBoundingClientRect().left),12,'stays under the pointer');
  await page.mouse.move(900,450,{steps:4});await page.waitForFunction(()=>!FrommGlowME.cardShown&&document.querySelector('#sidebar').getBoundingClientRect().right<=0);
  // Escape and a click outside also put it away.
  await revealRail(page);await page.keyboard.press('Escape');await page.waitForFunction(()=>!FrommGlowME.cardShown);
  await revealRail(page);await page.mouse.click(1300,600);await page.waitForFunction(()=>!FrommGlowME.cardShown);
  // Keyboard: Tab into the card brings it in.
  await page.locator('#sidebar [data-glow-nav="media"]').focus();await page.keyboard.press('Shift+Tab');
  await page.waitForFunction(()=>FrommGlowME.cardShown&&document.querySelector('#sidebar').contains(document.activeElement));
  await page.keyboard.press('Escape');await page.waitForFunction(()=>!FrommGlowME.cardShown&&!document.querySelector('#sidebar').contains(document.activeElement));
  // Artists (user choice "합침 ②", 2026-12-07): the current one is a pill with a fading accent glow and an accent
  // photo ring, no lens; every other photo has a thin ring; one with new messages keeps that thin ring and shows only the
  // alert count (red-orange; Classic's red accent). Its gradient ring was removed by user choice on 2026-12-10.
  assert.deepEqual(await page.evaluate(()=>{
    const rows=[...document.querySelectorAll('#rooms .room')],active=rows.find(e=>e.classList.contains('active')),other=rows.find(e=>!e.classList.contains('active'));
    other.classList.add('has-unread');const badge=Object.assign(document.createElement('span'),{className:'rail-unread',textContent:'3'});other.append(badge);
    const css=(e,pseudo)=>getComputedStyle(e,pseudo),probe=document.createElement('i');probe.style.color='var(--theme-accent)';document.body.append(probe);const accent=css(probe).color;probe.remove();
    const plain=rows.find(e=>e!==active&&e!==other),out={
     active:[/^linear-gradient/.test(css(active).backgroundImage),!active.querySelector('.control-glass-surface'),css(active.querySelector('.rail-avatar')).outlineColor===accent,css(active.querySelector('.rail-avatar')).outlineWidth],
     plain:[css(plain.querySelector('.rail-avatar')).outlineStyle,css(plain.querySelector('.rail-avatar')).outlineWidth,css(plain.querySelector('.rail-avatar'),'::after').content],
     unread:[css(other.querySelector('.rail-avatar')).outlineStyle,css(other.querySelector('.rail-avatar')).outlineWidth,css(other.querySelector('.rail-avatar'),'::after').content,css(badge).backgroundColor===(document.documentElement.dataset.frommTheme==='classic'?accent:'rgb(244, 81, 30)')]};
    other.classList.remove('has-unread');badge.remove();return out;}),
   {active:[true,true,true,'2px'],plain:['solid','1px','none'],unread:['solid','1px','none',true]});
  await revealRail(page);await page.locator('.glowme-nav [data-glow-nav="image"]').click();await page.waitForFunction(()=>state.filter==='image');
  // Text links (option 다): no fill or rim, the current view is underlined.
  const look=()=>page.locator('#pcViewSwitch [data-pc-view="channel"]').evaluate(e=>{const s=getComputedStyle(e);return {fill:s.backgroundColor,image:s.backgroundImage,border:s.borderTopWidth,shadow:s.boxShadow};});
  assert.deepEqual(await look(),{fill:'rgba(0, 0, 0, 0)',image:'none',border:'0px',shadow:'none'});
  // One moving underline (.pc-view-ink): with no current link (an artist view) it has shrunk away.
  const ink=()=>page.evaluate(()=>{const ink=document.querySelector('#pcViewSwitch>.pc-view-ink'),cur=document.querySelector('#pcViewSwitch>button[aria-current="page"]'),r=ink.getBoundingClientRect(),b=cur?.getBoundingClientRect(),s=getComputedStyle(ink);
   return {on:ink.classList.contains('on'),opacity:+s.opacity,settled:!ink.getAnimations().length,width:r.width,dx:b?Math.abs(r.left-b.left)+Math.abs(r.right-b.right):null,dy:b?Math.abs(r.bottom-b.bottom):null,color:s.backgroundColor,text:cur?getComputedStyle(cur).color:null,motion:s.transitionProperty};});
  await page.waitForFunction(()=>{const ink=document.querySelector('#pcViewSwitch>.pc-view-ink');return !ink.getAnimations().length&&getComputedStyle(ink).opacity==='0';});
  assert.equal((await ink()).on,false,'no underline without a current link');
  // A thin divider sits between the links and the refresh droplet.
  assert.deepEqual(await page.evaluate(()=>{const d=getComputedStyle(document.querySelector('#pcViewSwitch'),'::after');return [d.width,d.height,+d.opacity>0];}),['1px','22px',true]);
  const chatArrow=await arrow(page,'#scanBtn');
  assert.deepEqual({...chatArrow,drawing:/<path/.test(chatArrow.drawing)},{drawing:true,seen:true,letter:',none',centred:true,width:chatArrow.width});assert.ok(chatArrow.width>=13&&chatArrow.width<=18,'arrow width '+chatArrow.width);

  // A fractional start (fonts differ between machines) must not round the underline off its link.
  await page.evaluate(()=>{document.querySelector('#pcViewSwitch').style.paddingLeft='.4px';});
  await page.locator('#pcViewSwitch [data-pc-view="channel"]').click();
  await page.waitForFunction(()=>state.filter==='live'&&state.live.centerMode==='channel'&&document.querySelector('.viewer-header [data-channel-content-menu]')?.checkVisibility());
  assert.equal(await page.locator('#pcViewSwitch [data-pc-view="channel"]').getAttribute('aria-current'),'page');
  // The underline grows in under Channel in Channel's colour; the buttons themselves carry no underline shadow.
  await page.waitForFunction(()=>{const ink=document.querySelector('#pcViewSwitch>.pc-view-ink');return !ink.getAnimations().length&&getComputedStyle(ink).opacity==='1';});
  let line=await ink();
  assert.ok(line.on&&line.dx<.5&&line.dy<.5,'the underline sits under the current view: '+JSON.stringify(line));
  assert.equal(line.color,line.text,'the underline takes the current link colour');
  assert.match(line.motion,/transform/,'the underline moves with a transition');
  assert.equal((await look()).shadow,'none');
  // The Channel refresh shows the chat refresh's arrow at the same size and in the middle too; its other arrow icon is hidden.
  assert.deepEqual(await arrow(page,'#channelRefresh'),chatArrow);assert.equal(await page.locator('.viewer-header #channelRefresh>svg').isVisible(),false);
  // ...centred in the round button like the chat refresh (it sat 10px left of centre in a block button).
  assert.deepEqual(await page.locator('.viewer-header #channelRefresh').evaluate(e=>{const b=e.getBoundingClientRect(),g=e.querySelector('.pc-reload-glyph').getBoundingClientRect();
   return [Math.abs(g.left+g.width/2-(b.left+b.width/2))<.5,Math.abs(g.top+g.height/2-(b.top+b.height/2))<.5];}),[true,true],'the Channel arrow is centred');
  // LIVE: the same underline slides over (it stays on while it moves) and settles under LIVE.
  await page.locator('#pcViewSwitch [data-pc-view="live"]').click();
  await page.waitForFunction(()=>document.querySelector('#pcViewSwitch [data-pc-view="live"]').getAttribute('aria-current')==='page');
  assert.equal((await ink()).on,true,'the underline stays visible while it slides');
  assert.deepEqual(await arrow(page,'#scanBtn'),chatArrow,'LIVE shows the same arrow in the same place');
  await page.waitForFunction(()=>!document.querySelector('#pcViewSwitch>.pc-view-ink').getAnimations().length);
  line=await ink();assert.ok(line.dx<.5&&line.dy<.5&&line.opacity===1,'the underline settles under LIVE');
  await page.locator('#pcViewSwitch [data-pc-view="channel"]').click();
  await page.waitForFunction(()=>state.live.centerMode==='channel'&&document.querySelector('.viewer-header [data-channel-content-menu]')?.checkVisibility());
  await page.waitForFunction(()=>!document.querySelector('#pcViewSwitch>.pc-view-ink').getAnimations().length);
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

  // The group picked in Channel stays when the menu switches to Replay, and the one picked in Replay stays back in Channel
  // (Replay used to fall back to the first group).
  await page.evaluate(()=>{state.live.channels=[...state.live.channels,{id:'fixture-second',channelName:'둘째 채널',isSubscribed:true}];return selectChannelVideos('fixture-second');});
  await openContentMenu(page);await page.locator('.morph-menu-content [data-morph-value="replay"]').click();
  await page.waitForFunction(()=>state.live.centerMode==='replay');
  assert.equal(await page.evaluate(()=>state.live.replayFilter),'fixture-second','Replay opens on the group picked in Channel');
  assert.equal(await page.locator('.replay-filter.active').getAttribute('data-replay-filter'),'fixture-second');
  await page.evaluate(()=>setReplayFilter('fixture-channel'));
  await openContentMenu(page);await page.locator('.morph-menu-content [data-morph-value="video"]').click();
  await page.waitForFunction(()=>state.live.centerMode==='channel');
  assert.equal(await page.evaluate(()=>channelVideoState.channelId),'fixture-channel','Channel opens on the group picked in Replay');
  assert.equal(await page.locator('.replay-filter.active').getAttribute('data-channel-video-filter'),'fixture-channel');
  await page.evaluate(()=>{state.live.channels=state.live.channels.filter(c=>c.id==='fixture-channel');renderLiveView();});

  // The card's kinds return to the artist's conversation.
  await revealRail(page);await page.locator('.glowme-nav [data-glow-nav="all"]').click();await page.waitForFunction(()=>state.filter==='all');
  assert.deepEqual(await views.evaluateAll(es=>es.map(e=>e.getAttribute('aria-current'))),['false','false']);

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
  await revealRail(page);
  assert.deepEqual(await page.locator('#sidebar .rail-foot>*').evaluateAll(es=>es.map(e=>e.classList[0])),['rail-token','glass-settings-footer','rail-logout']);
  assert.match(await page.locator('#sidebar .rail-token-text').textContent(),/^325h \d+m$/);
  // One row: a time-only pill ("325h 56m", no "남음"), then round settings and logout.
  const wide=await page.evaluate(()=>{const box=s=>{const r=document.querySelector('#sidebar .rail-foot '+s).getBoundingClientRect();return {x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)};};
   return {token:box('.rail-token'),settings:box('#glassSettingsBtn'),logout:box('.rail-logout'),left:getComputedStyle(document.querySelector('#sidebar .rail-token-left')).display};});
  assert.equal(wide.left,'none','the foot shows the time only, without "남음"');
  assert.match(await page.locator('#sidebar .rail-token').evaluate(e=>e.textContent),/로그인 남은 시간/,'screen readers still hear what the time is');
  assert.equal(await page.locator('#sidebar .rail-token').evaluate(e=>e.scrollWidth<=e.clientWidth+1),true,'the whole "325h 56m" fits, no ellipsis');
  assert.ok(Math.abs((wide.token.y+wide.token.h/2)-(wide.settings.y+wide.settings.h/2))<1&&Math.abs(wide.settings.y-wide.logout.y)<1,'one row');
  assert.ok(wide.token.x+wide.token.w<wide.settings.x&&wide.settings.x+wide.settings.w<=wide.logout.x,'pill, then settings, then logout');
  assert.deepEqual([wide.settings.w,wide.settings.h,wide.logout.w,wide.logout.h],[36,36,36,36],'round buttons');
  assert.equal(await page.locator('#sidebar .rail-logout').evaluate(e=>getComputedStyle(e).borderTopLeftRadius),'50%');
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
  console.log('PC: LIVE/Channel header links, the card from the left edge (kinds with counts, artists, account row), Replay in the Channel menu, LIVE alone PASS');

  // Phones: the rail keeps LIVE/Replay/Channel, the header keeps its controls, and the menu has no Replay.
  const phone=await open(browser,server.url,{width:390,height:844});
  assert.deepEqual(await arrow(phone.page,'#scanBtn'),chatArrow,'the phone too');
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
