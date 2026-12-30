/* Glow ME presentation shell: existing routes, data and media engines stay authoritative. */
(() => {
  'use strict';
  // Match the saved switch before the asynchronous optics module can load.
  try{document.documentElement.classList.toggle('glass-disabled',JSON.parse(localStorage.getItem('fromm.pcGlass.v1')||'null')?.enabled===false);}catch{}
  const $=s=>document.querySelector(s),sidebar=$('#sidebar'),panel=$('#chatToolsPanel'),toggle=$('#sidebarToggleBtn'),search=$('#chatToolsBtn');
  if(!sidebar||!panel||!toggle||!search)return;
  const installed=matchMedia('(display-mode: standalone)'),wide=matchMedia('(min-width:1200px)'),hover=matchMedia('(hover:hover) and (pointer:fine)');
  let appWindow=installed.matches,expanded=false,closeTimer=0,blurTimer=0,promptEvent=null,headerKey='',headerMessages=null,profileKey='',searchWasOpen=false,railMotionUntil=0,keyboardFocus=false;
  document.documentElement.classList.add('glowme','glowme-phase3');
  const svg=path=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
  const paths={all:'M5 5h14v10H9l-4 4V5Z',media:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',image:'M4 4h16v16H4z M4 16l5-6 4 4 3-3 4 5 M15 8h.01',video:'M3 4h18v16H3z M10 8l6 4-6 4V8Z',sound:'M3 10v4 M7 6v12 M12 3v18 M17 7v10 M21 10v4',vote:'M4 20V10h4v10 M10 20V4h4v16 M16 20v-7h4v7',live:'M3 6h12v12H3z M15 10l6-3v10l-6-3',replay:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18 M10 8l6 4-6 4V8Z',channel:'M3 10l9-7 9 7v11h-7v-7h-4v7H3V10Z'};
  const labels={all:'전체 대화',media:'미디어',image:'사진',video:'영상',sound:'음성',vote:'투표',live:'LIVE',replay:'Replay',channel:'Channel'};
  const brand=sidebar.querySelector('.brand');
  brand.replaceChildren(Object.assign(document.createElement('img'),{src:'assets/glowme/logo.png',alt:'Fromm Viewer',width:210,height:116}));
  sidebar.querySelector('.sub')?.remove();
  $('.sidebar-toggle-slot')?.remove();
  toggle.className='rail-toggle';toggle.innerHTML=svg('m9 6 6 6-6 6');toggle.removeAttribute('style');
  const railHead=document.createElement('div');railHead.className='rail-head';sidebar.prepend(railHead);railHead.append(toggle,brand);
  const nav=document.createElement('nav');nav.className='glowme-nav';nav.setAttribute('aria-label','주요 화면');
  const showCollection=key=>state.filter==='live'?setLiveCenterMode(key):(state.live.centerMode=key,setFilter('live'));
  for(const [key,label] of Object.entries(labels)){
    const button=document.createElement('button');button.type='button';button.dataset.glowNav=key;button.className='pill';
    if(!['live','replay','channel'].includes(key))button.dataset.filter=key;
    button.title=label;button.setAttribute('aria-label',label);button.innerHTML=svg(paths[key])+`<span>${label}</span>`+(['media','image','video','sound'].includes(key)?'<b class="rail-nav-count" aria-hidden="true"></b>':'');
    button.addEventListener('click',async()=>{
      if(button.disabled)return;clearRailLight();button.disabled=true;
      try{if(['live','replay','channel'].includes(key))await showCollection(key);else await setFilter(key);}finally{button.disabled=false;syncNavigation();
        // PC keeps the card open: keyboard focus stays on the item it chose.
        if(mediaPC.matches){if(keyboardFocus)button.focus({preventScroll:true});else if(document.activeElement===button)button.blur();}
        else{setRailOpen(false);toggle.focus({preventScroll:true});}}
    });nav.append(button);
  }
  railHead.after(nav);
  // PC header: LIVE and Channel as text links beside the refresh button. Replay
  // is a kind of Channel content there, so the rail drops these three items on PC.
  const viewSwitch=document.createElement('div');viewSwitch.id='pcViewSwitch';viewSwitch.setAttribute('role','group');viewSwitch.setAttribute('aria-label','LIVE · Channel');
  for(const key of ['live','channel']){
    const button=document.createElement('button');button.type='button';button.dataset.pcView=key;button.setAttribute('aria-current','false');
    button.innerHTML=(key==='live'?'<span class="pc-view-dot" aria-hidden="true"></span>':svg(paths.channel))+`<span>${labels[key]}</span>`;
    button.addEventListener('click',async()=>{
      if(button.dataset.busy)return;button.dataset.busy='true';
      // The mode changes before the list loads; show the new selection at once.
      try{const done=showCollection(key);syncNavigation();await done;}finally{delete button.dataset.busy;syncNavigation();}
    });viewSwitch.append(button);
  }
  $('.header-icon-cluster').prepend(viewSwitch);
  // One underline for the current link: it slides between LIVE and Channel, shrinks to its
  // middle when another view opens, and grows from the link's middle when one is chosen again.
  const viewInk=document.createElement('span');viewInk.className='pc-view-ink';viewInk.setAttribute('aria-hidden','true');viewSwitch.append(viewInk);
  let inkView='';
  function placeViewInk(view){
    const button=view&&viewSwitch.querySelector(`[data-pc-view="${view}"]`);
    inkView=view;
    // No current link, or a hidden layout (phones, tablets) with no box to follow: the ink shrinks away.
    if(!button||!button.offsetWidth){viewInk.classList.remove('on');return;}
    // Box geometry keeps fractional pixels (offsetLeft/offsetWidth round to whole ones).
    const place=()=>{const s=viewSwitch.getBoundingClientRect(),b=button.getBoundingClientRect();viewInk.style.setProperty('--ink-x',b.left-s.left-viewSwitch.clientLeft+'px');viewInk.style.setProperty('--ink-w',b.width+'px');viewInk.style.setProperty('--ink-y',b.bottom-s.top-viewSwitch.clientTop+'px');};
    if(!viewInk.classList.contains('on')){viewInk.classList.add('jump');place();viewInk.getBoundingClientRect();viewInk.classList.remove('jump');}
    place();viewInk.classList.add('on');inkView=view;
  }
  if(typeof ResizeObserver==='function')new ResizeObserver(()=>placeViewInk(inkView)).observe(viewSwitch);
  // A single decoration follows the pointer independently of the optional lens.
  const railLight=document.createElement('span');railLight.className='rail-pointer-light';railLight.dataset.phase='idle';railLight.setAttribute('aria-hidden','true');nav.append(railLight);
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');let lightFrame=0,lightPoint=null;
  // Liquid motion (user request, 2026-12-11): the lens stretches along its movement and springs back
  // with a small wobble when the pointer slows or stops. Position still follows the pointer directly.
  let stretch=0,stretchSpeed=0,stretchTarget=0,stretchFrame=0,lensPose=null,lastLens=null;
  function poseRailLight(){
    if(!lensPose)return;
    // The stretch grows around the centre: over the artists, lift the lens so its stretched bottom stays inside the list.
    const {left,size,limit}=lensPose,sy=1+.24*stretch;let {top}=lensPose;
    if(limit!=null)top=Math.min(top,limit-size/2-size*sy/2);
    railLight.style.transform=`translate3d(${left}px,${top}px,0) scale(${1-.07*stretch},${sy})`;
  }
  function stepStretch(){
    stretchSpeed=(stretchSpeed+(stretchTarget-stretch)*.3)*.62;stretch=Math.max(-.35,Math.min(1,stretch+stretchSpeed));
    if(Math.abs(stretch)<.004&&Math.abs(stretchSpeed)<.004&&!stretchTarget){stretch=stretchSpeed=0;}
    poseRailLight();
  }
  function settleRailLight(){
    stretchFrame=0;stretchTarget*=.35;if(stretchTarget<.02)stretchTarget=0;stepStretch();
    if(stretch||stretchSpeed||stretchTarget)stretchFrame=requestAnimationFrame(settleRailLight);
  }
  function clearRailLight(){cancelAnimationFrame(lightFrame);lightFrame=0;lightPoint=null;cancelAnimationFrame(stretchFrame);stretchFrame=0;stretch=stretchSpeed=stretchTarget=0;poseRailLight();lensPose=lastLens=null;nav.classList.remove('rail-pointer-tracking');sidebar.classList.remove('rail-lens-artists');railLight.dataset.phase='idle';delete railLight.dataset.target;}
  // PC (user choice 가안, 2026-12-10): the same lens continues from the kinds down the artist list, always
  // the size of an artist row (width, and height too since user choice A, 2026-12-11), so it no longer grows
  // when it passes from a kind to an artist. Phones and tablets keep it on the kinds only, at the kind's size.
  const lensOnArtists=()=>document.documentElement.classList.contains('pc-layout');
  function lensRow(target){
    const row=target instanceof Element?target.closest('.glowme-nav button,#rooms .room'):null;
    if(!row||!sidebar.contains(row))return null;
    return row.matches('.room')&&!lensOnArtists()?null:row;
  }
  function paintRailLight(){
    lightFrame=0;if(!lightPoint||!hover.matches||reducedMotion.matches||document.hidden)return clearRailLight();
    const {button,x,y}=lightPoint;if(!button.isConnected)return clearRailLight();
    const box=button.getBoundingClientRect(),parent=nav.getBoundingClientRect(),artist=button.matches('.room');
    const ref=lensOnArtists()&&[...sidebar.querySelectorAll('#rooms .room')].find(row=>row.offsetWidth)?.getBoundingClientRect()||box;
    // The WebGL lens bends near its rim: it reaches a little past the row so the avatar sits inside the clear
    // middle (user request 2026-12-15). The CSS lens keeps the row's size.
    const padX=railLight.hasAttribute('data-webgl-host')?6:0,padY=padX?2:0,size=ref.height+2*padY,wide=ref.width+2*padX;
    // Over the artists the lens stays inside the list's visible part (not over the account row below).
    let centre=y,limit=null;if(artist){const list=button.parentElement.getBoundingClientRect();centre=Math.min(centre,list.bottom-size/2);limit=list.bottom-parent.top+nav.scrollTop;}
    const left=ref.left-parent.left+nav.scrollLeft-padX,top=centre-parent.top+nav.scrollTop-size/2;
    // Follow the actual pointer once per input frame; only the stretch springs.
    const now=performance.now(),speed=lastLens?Math.abs(top-lastLens.top)/Math.max(8,now-lastLens.time):0;lastLens={top,time:now};
    stretchTarget=Math.min(1,speed/1.6);lensPose={left,top,size,limit};stepStretch();
    cancelAnimationFrame(stretchFrame);stretchFrame=requestAnimationFrame(settleRailLight);
    railLight.style.width=`${wide}px`;railLight.style.height=`${size}px`;
    railLight.style.setProperty('--rail-light-x',`${Math.max(0,Math.min(wide,x-ref.left+padX))}px`);
    railLight.style.setProperty('--rail-light-y',`${size/2}px`);
    railLight.dataset.target=artist?'artist':button.dataset.glowNav;railLight.dataset.phase='idle';nav.classList.add('rail-pointer-tracking');sidebar.classList.toggle('rail-lens-artists',artist);
  }
  function scheduleRailLight(){if(!lightFrame)lightFrame=requestAnimationFrame(paintRailLight);}
  // Between rows (and across the line above the artists) the lens keeps following the pointer with the last row's size.
  const lensZone=()=>lensOnArtists()?[nav,sidebar.querySelector('.rail-artists')]:[nav];
  sidebar.addEventListener('pointermove',event=>{
    const zone=lensZone().find(el=>el?.contains(event.target)),artists=sidebar.querySelector('.rail-artists');
    const between=!zone&&lightPoint&&lensOnArtists()&&artists&&event.clientY>=nav.getBoundingClientRect().bottom&&event.clientY<=artists.getBoundingClientRect().top;
    if(!zone&&!between){if(lightPoint)clearRailLight();return;}
    if(event.pointerType==='touch'||!hover.matches||reducedMotion.matches)return clearRailLight();
    const button=lensRow(event.target)||lightPoint?.button;
    if(!button)return;
    lightPoint={button,x:event.clientX,y:event.clientY};scheduleRailLight();
  },{passive:true});
  sidebar.addEventListener('pointerleave',clearRailLight);sidebar.addEventListener('pointercancel',clearRailLight);window.addEventListener('blur',clearRailLight);
  nav.addEventListener('scroll',clearRailLight,{passive:true});
  // Scrolling the artists under a resting pointer: the lens moves to the row now beneath it.
  $('#rooms').addEventListener('scroll',()=>{
    if(!lightPoint?.button.matches('.room'))return;
    const row=lensRow(document.elementFromPoint(lightPoint.x,lightPoint.y));
    if(!row)return clearRailLight();
    lightPoint.button=row;scheduleRailLight();
  },{passive:true});
  // The lens takes an artist row's size on PC, and the rows are refitted to the window (40-46px) as the card
  // opens or the window changes: follow the list's size as well as the kinds'.
  const lensResize=new ResizeObserver(()=>{if(lightPoint)scheduleRailLight();});lensResize.observe(nav);lensResize.observe($('#rooms'));
  sidebar.addEventListener('transitionend',()=>{if(lightPoint)scheduleRailLight();});
  document.addEventListener('keydown',clearRailLight,true);document.addEventListener('visibilitychange',()=>{if(document.hidden)clearRailLight();});
  reducedMotion.addEventListener('change',clearRailLight);hover.addEventListener('change',clearRailLight);window.addEventListener('resize',clearRailLight,{passive:true});window.addEventListener('pagehide',clearRailLight);
  // Remove duplicate controls, keeping their existing filters and routes on the rail.
  $('.toolbar').querySelectorAll(':scope > [data-filter]').forEach(el=>el.remove());
  const batchTools=document.createElement('div');batchTools.className='batch-selection-tools';batchTools.setAttribute('role','group');batchTools.setAttribute('aria-label','선택 항목 저장');batchTools.hidden=true;
  $('.toolbar').append(batchTools);
  for(const id of ['selectedCount','selectAllBtn','saveSelectedBtn'])batchTools.append($('#'+id));
  const clearSelection=document.createElement('button');clearSelection.id='clearSelectionBtn';clearSelection.className='btn';clearSelection.type='button';clearSelection.innerHTML=svg('m6 6 12 12M18 6 6 18');clearSelection.setAttribute('aria-label','선택 모두 해제');clearSelection.title='현재 선택 모두 해제 (Esc)';clearSelection.onclick=()=>{clearDownloadSelection();if(mediaDockActive())(state.filter==='live'?document.querySelector('.replay-filter.active,#channelRefresh'):$('#sortBtn'))?.focus({preventScroll:true});};batchTools.append(clearSelection);
  const mediaPC=matchMedia('(min-width:701px) and (hover:hover) and (pointer:fine)'),sortControls=$('#sortControls');
  const mediaDock=document.createElement('div');mediaDock.id='mediaActionDock';mediaDock.setAttribute('role','group');mediaDock.setAttribute('aria-label','미디어 정렬 및 선택');mediaDock.hidden=true;
  const mediaGap=document.createElement('div');mediaGap.className='media-action-gap';mediaGap.hidden=true;mediaGap.setAttribute('aria-hidden','true');$('.viewer-header').after(mediaGap);
  const selectionSlot=document.createElement('div');selectionSlot.id='mediaSelectionSlot';selectionSlot.className='media-selection-slot';mediaDock.append(selectionSlot);document.body.append(mediaDock);
  let selectionCount=0,capsuleMotion=null,saveDisabledForCount=false;
  const saveControl=document.createElement('span');saveControl.className='capsule-save-control';$('#saveSelectedBtn').before(saveControl);saveControl.append($('#saveSelectedBtn'));
  // Stable decorative content is a sibling of the native button: legacy savers
  // may replace button.textContent without removing animated nodes or hit targets.
  const saveVisual=document.createElement('span');saveVisual.className='selection-save-visual';saveVisual.setAttribute('aria-hidden','true');
  saveVisual.innerHTML=`<svg class="selection-save-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path class="save-icon-stem" d="M12 3v14"/><path class="save-icon-morph" d="M6 11 12 17 18 11"/><path class="save-icon-tray" d="M4 21h16"/><path class="save-icon-check" d="M6 12 10 16 18 7"/></svg><span class="selection-save-body"><span class="selection-save-label">저장</span><span class="selection-save-number"></span><span class="selection-save-complete"></span><span class="selection-save-track"><span></span></span></span>`;
  saveControl.append(saveVisual);saveControl.dataset.saveState='idle';
  const saveNumber=saveVisual.querySelector('.selection-save-number'),saveComplete=saveVisual.querySelector('.selection-save-complete');
  let saveJob=null,terminalSaveProgress=null;
  function setBulkSaveProgress(progress){
    if(!mediaPC.matches)return;
    if(Number.isFinite(progress)){
      if(!saveJob){
        const scope=downloadSelectionScope(),selected=downloadSelectionSet(scope.kind);
        const keys=scope.kind==='media'?new Set(selected):new Set(scope.items.map(item=>downloadSelectionKey(scope.kind,item)).filter(key=>selected.has(key)));
        saveJob={scope:capsuleScope(),keys,total:keys.size,done:new Set()};
        saveControl.dataset.saveState='saving';
        paintSaveProgress();
      }
    }else{
      syncSaveResult(state.replayBulkSaveProgress);
      saveJob=null;
      if(saveControl.dataset.saveState==='saving')saveControl.dataset.saveState='idle';
    }
  }
  function paintSaveProgress(){
    if(!saveJob)return;
    // Channel photo albums report photos (saved or already there), not posts.
    const units=saveJob.units,done=units?units.done:saveJob.done.size,total=units?units.total:saveJob.total;
    saveNumber.textContent=`${done}/${total}`;
    saveControl.style.setProperty('--selection-save-progress',`${total?done/total*100:0}%`);
    $('#saveSelectedBtn').setAttribute('aria-label',`저장 중 · 저장 또는 기존 파일 확인 ${done}/${total}${units?'장':''}`);
  }
  function setBulkSaveUnits(done,total){
    if(!saveJob||!Number.isFinite(done)||!Number.isFinite(total))return;
    saveJob.units={done:Math.min(done,total),total};paintSaveProgress();
  }
  function confirmBulkSaveItem(kind,item){
    if(!saveJob||saveJob.scope!==capsuleScope())return;
    const key=downloadSelectionKey(kind,item);
    if(saveJob.keys.has(key)){saveJob.done.add(key);paintSaveProgress();}
  }
  // The save notice waits for the capsule's finishing bar and 240ms check
  // mark, so the two motions do not share frames (the glass card is costly).
  let finishingSave=null,checkMotionUntil=0;
  function saveCheckSettled(){
    if(!mediaPC.matches)return null;
    // A save's closing notice comes just before its capsule leaves 'saving'
    // (a microtask or the save's finally block); look again after that.
    if(saveControl.dataset.saveState==='saving')return Promise.resolve().then(()=>saveControl.dataset.saveState==='saving'?null:saveCheckSettled());
    if(saveControl.dataset.saveState==='finishing'&&finishingSave)return finishingSave.then(()=>new Promise(resolve=>setTimeout(resolve,240)));
    const left=checkMotionUntil-performance.now();
    return left>0?new Promise(resolve=>setTimeout(resolve,left)):null;
  }
  function syncSaveResult(progress){
    if(!mediaPC.matches)return;
    const valid=progress?.current();
    const terminal=valid&&['done','handed-off','error'].includes(progress.phase);
    if(terminal){
      if(terminalSaveProgress===progress)return;
      terminalSaveProgress=progress;
      const next=progress.phase==='done'?'complete':progress.phase;
      saveComplete.textContent=progress.phase==='done'?'저장 완료':progress.phase==='handed-off'?'요청 완료':progress.label;
      if(progress.phase!=='error')saveControl.style.setProperty('--selection-save-progress','100%');
      if(progress.phase==='done'&&saveControl.dataset.saveState==='saving'&&!reducedMotion.matches){
        saveControl.dataset.saveState='finishing';
        const finish=()=>{if(terminalSaveProgress===progress&&progress.current()){saveControl.dataset.saveState=next;checkMotionUntil=performance.now()+240;}};
        const fill=saveVisual.querySelector('.selection-save-track>span');
        const transition=(fill.getAnimations?.()||[]).find(animation=>animation.transitionProperty==='width');
        finishingSave=transition?transition.finished.then(finish,finish):null;
        if(!transition)finish();
      }else{saveControl.dataset.saveState=next;if(next==='complete'&&!reducedMotion.matches)checkMotionUntil=performance.now()+240;}
    }else if(saveJob&&saveJob.scope===capsuleScope())saveControl.dataset.saveState='saving';
    else{
      terminalSaveProgress=null;
      saveControl.dataset.saveState='idle';
      if(!saveJob)$('#saveSelectedBtn').setAttribute('aria-label','선택 항목 저장');
    }
  }
  const capsuleScope=()=>downloadSelectionContext()+':'+state.scanGeneration;
  function connectCapsule(){if(capsuleMotion||!window.FrommCapsuleMaterializer)return;capsuleMotion=window.FrommCapsuleMaterializer(selectionSlot,()=>{},()=>syncSelection(selectionCount),{axis:'x',optical:false});syncSelection(selectionCount);}
  window.addEventListener('fromm-capsule-ready',connectCapsule,{once:true});
  function mediaDockActive(){return ['media','image','video','sound'].includes(state.filter)||(state.filter==='live'&&((state.live.centerMode==='replay'&&!state.live.replaySelected)||(state.live.centerMode==='channel'&&!channelVideoState.selected)));}
  // PC presentation reuses the real toolbar and its handlers. Park it before a
  // renderer patches/replaces the list, then mount it in the persistent header.
  const pcModeTitle=document.createElement('h1');pcModeTitle.className='pc-mode-title';pcModeTitle.hidden=true;
  const pcHeading=document.createElement('div');pcHeading.className='pc-mode-heading';pcHeading.hidden=true;
  const pcModeCount=document.createElement('span');pcModeCount.className='pc-mode-count';pcModeCount.hidden=true;pcHeading.append(pcModeTitle,pcModeCount);
  const pcListHost=document.createElement('div');pcListHost.className='pc-list-host';
  $('.topbar').prepend(pcHeading);$('.topbar').insertBefore(pcListHost,$('.top-auth-controls'));
  const pcMediaRow=document.createElement('div');pcMediaRow.className='pc-media-row collection-action-row';pcMediaRow.hidden=true;
  const pcListInfo=document.createElement('span');pcListInfo.className='pc-list-info';pcMediaRow.append(pcListInfo);$('.viewer-header').append(pcMediaRow);
  const memberSlot=document.createElement('div');memberSlot.className='channel-member-capsule';memberSlot.hidden=true;
  const memberButton=document.createElement('button');memberButton.type='button';memberButton.dataset.channelMemberMenu='';
  memberButton.setAttribute('aria-haspopup','menu');memberButton.setAttribute('aria-expanded','false');
  const memberLabel=document.createElement('span');memberButton.append(memberLabel);memberButton.insertAdjacentHTML('beforeend',filterChevronIcon());
  memberSlot.append(memberButton);pcMediaRow.append(memberSlot);
  let memberMotion=null;
  function syncArtistMemberFilter(active){
    const show=active&&channelVideoState.mediaType==='artist';
    if(show){
      const selected=channelVideoState.artistMember;
      const label=selected?.channelId===channelVideoState.channelId?selected.name:'멤버 전체';
      if(memberLabel.textContent!==label){memberLabel.textContent=label;memberButton.setAttribute('aria-label','멤버 선택 · '+label);}
    }
    if(show&&!memberMotion&&window.FrommCapsuleMaterializer){
      memberMotion=window.FrommCapsuleMaterializer(memberSlot,null,syncPCLayout,{axis:'x',from:'left'});
      memberMotion.sync(false,'artist-members',active);
    }
    if(memberMotion)memberMotion.sync(show,'artist-members',active);
    else memberSlot.hidden=!show;
  }
  window.addEventListener('fromm-capsule-ready',syncPCLayout,{once:true});
  let pcToolbar=null,pcToolbarHome=null,pcRenderDepth=0,pcRefresh=null,pcRefreshHome=null,pcChannelTabs=null,pcChannelTabsHome=null;
  const pcFilterScroll=new WeakMap();
  function restoreChannelTabs(){
    if(!pcChannelTabs)return;
    const focused=pcChannelTabs.contains(document.activeElement)?document.activeElement:null;
    if(pcChannelTabsHome?.isConnected)pcChannelTabsHome.replaceWith(pcChannelTabs);else pcChannelTabs.remove();
    pcChannelTabs=null;pcChannelTabsHome=null;focused?.isConnected&&focused.focus({preventScroll:true});
  }
  function restorePCToolbar(){
    restoreChannelTabs();
    if(pcToolbar)pcFilterScroll.set(pcToolbar,pcToolbar.querySelector('.replay-filter-strip')?.scrollLeft||0);
    const focused=pcToolbar?.contains(document.activeElement)||pcRefresh===document.activeElement?document.activeElement:null;
    if(pcRefresh){if(pcRefreshHome?.isConnected)pcRefreshHome.replaceWith(pcRefresh);else pcToolbar?.append(pcRefresh);}pcRefresh=null;pcRefreshHome=null;
    if(selectionSlot.parentElement!==mediaDock)mediaDock.prepend(selectionSlot);
    if(pcToolbar){if(pcToolbarHome?.isConnected)pcToolbarHome.replaceWith(pcToolbar);else pcToolbar.remove();}
    pcToolbar=null;pcToolbarHome=null;focused?.isConnected&&focused.focus({preventScroll:true});
  }
  function syncPCLayout(){
    if(pcRenderDepth)return;
    const pc=mediaPC.matches,active=mediaDockActive(),collection=state.filter==='live',list=active&&collection,channelList=list&&state.live.centerMode==='channel';
    // PC presents Replay as Channel content: the Channel title and the same content menu.
    const replayAsChannel=pc&&collection&&state.live.centerMode==='replay',contentList=channelList||replayAsChannel&&list;
    document.documentElement.classList.toggle('pc-layout',pc);
    document.documentElement.classList.toggle('pc-collection',pc&&collection);
    document.documentElement.classList.toggle('collection-list',active);
    document.documentElement.classList.toggle('collection-live-list',list);
    document.documentElement.dataset.collectionKind=list?state.live.centerMode:state.filter;
    document.documentElement.dataset.pcMode=collection?state.live.centerMode:'';
    document.documentElement.classList.toggle('pc-video-list',pc&&list);
    document.documentElement.classList.toggle('pc-channel-list',pc&&contentList);
    pcHeading.hidden=!(list||pc&&collection);pcModeCount.hidden=!list;pcModeTitle.hidden=pcHeading.hidden;
    pcModeTitle.textContent=collection?labels[replayAsChannel?'channel':state.live.centerMode]||'LIVE':'';
    let mounted=null;
    const candidate=list?document.querySelector('#timeline .replay-toolbar')||pcToolbar:null;
    if(!candidate)restorePCToolbar();
    else{
      if(candidate!==pcToolbar){restorePCToolbar();pcToolbar=candidate;pcToolbarHome=document.createComment('Collection toolbar home');candidate.before(pcToolbarHome);}
      const focused=candidate.contains(document.activeElement)?document.activeElement:null;
      if(candidate.parentElement!==pcListHost){pcListHost.append(candidate);mounted=candidate;}
      const refresh=candidate.querySelector('#channelRefresh')||pcRefresh;
      if(refresh){
        refresh.title='Channel 새로고침';refresh.setAttribute('aria-label','Channel 새로고침');
        // PC shows the chat refresh's arrow (one look in every view); other layouts keep the arrow icon.
        if(!refresh.querySelector('svg'))refresh.innerHTML=svg('M20 7v5h-5 M20 12a8 8 0 1 0-2 5 M20 12l-5-5')+'<span class="reload-icon pc-reload-glyph" aria-hidden="true">'+$('#scanBtn .reload-icon').innerHTML+'</span>';
        if(!pcRefresh){pcRefresh=refresh;pcRefreshHome=document.createComment('Collection refresh home');refresh.before(pcRefreshHome);}
        const cluster=$('.header-icon-cluster');if(refresh.parentElement!==cluster)cluster.append(refresh);
      }
      const count=candidate.querySelector('.replay-count'),value=Number((count?.textContent.match(/([\d,]+)\s*개/)?.[1]||'0').replaceAll(',','')).toLocaleString();
      const text=value+'개';if(pcModeCount.textContent!==text)pcModeCount.textContent=text;pcModeCount.setAttribute('aria-label',(labels[state.live.centerMode]||'')+' '+text);
      focused?.focus({preventScroll:true});
    }
    document.documentElement.classList.toggle('pc-has-list-refresh',!!(list&&pcRefresh));
    if(mounted){const strip=mounted.querySelector('.replay-filter-strip');if(strip){if(pcFilterScroll.has(mounted))strip.scrollLeft=pcFilterScroll.get(mounted);else window.revealSubscribedChannelFilter?.(strip.querySelector('.replay-filter.active'));}}
    pcMediaRow.hidden=!active;pcListInfo.hidden=list;
    const countParent=pc&&list?pcMediaRow:pcHeading;
    if(pcModeCount.parentElement!==countParent)countParent.prepend(pcModeCount);
    if(contentList){
      const tabs=document.querySelector('#timeline .channel-media-tabs')||pcChannelTabs;
      if(tabs&&tabs!==pcChannelTabs){restoreChannelTabs();pcChannelTabs=tabs;pcChannelTabsHome=document.createComment('Channel content filter home');tabs.before(pcChannelTabsHome);}
      if(pcChannelTabs&&pcChannelTabs.parentElement!==pcMediaRow){
        if(pc&&list)pcModeCount.after(pcChannelTabs);else pcMediaRow.prepend(pcChannelTabs);
      }
      if(pcChannelTabs&&pcChannelTabs.nextElementSibling!==memberSlot)pcChannelTabs.after(memberSlot);
    }else restoreChannelTabs();
    syncArtistMemberFilter(pc&&channelList);
    if(active){
      if(!list){const text=`${labels[state.filter]} ${state.infiniteList.length.toLocaleString()}`;if(pcListInfo.textContent!==text)pcListInfo.textContent=text;}
      window.FrommPhotoDates?.sync();
      if(mediaDock.parentElement!==pcMediaRow)pcMediaRow.append(mediaDock);
      if(selectionSlot.parentElement!==mediaDock)mediaDock.prepend(selectionSlot);
    }else if(mediaDock.parentElement!==document.body)document.body.append(mediaDock);
  }
  function syncMediaDock(){
    syncPCLayout();
    const active=mediaDockActive(),videoList=active&&state.filter==='live',destination=active?selectionSlot:$('.toolbar');
    clearSelection.hidden=active?false:!mediaPC.matches||!selectionCount;
    document.documentElement.classList.toggle('media-action-mode',active);document.documentElement.classList.toggle('media-header-pinned',active);
    document.documentElement.classList.toggle('video-list-actions',videoList);document.documentElement.classList.toggle('video-selection-visible',videoList&&selectionCount>0);mediaDock.hidden=!active;mediaGap.hidden=true;
    if(batchTools.parentElement!==destination)destination.append(batchTools);
    const sortParent=active?mediaDock:$('.toolbar');if(sortControls.parentElement!==sortParent)sortParent.append(sortControls);
    if(active){
      sortControls.style.display='';
      const sort=$('#sortBtn');
      if(!sort.disabled){
        const direction=videoList?state.collectionSort?.[state.live.centerMode]||'desc':state.sortDirection;
        if(window.setSortButtonLabel)window.setSortButtonLabel(direction);
        else sort.textContent=direction==='asc'?'과거순 ⌄':'최근순 ⌄';
      }
    }
    // Nothing to save in the conversation, a player and the votes: what was chosen in another tab waits there.
    const playerOrLive=mediaPC.matches&&((state.filter==='live'&&!active)||state.filter==='all'||state.filter==='vote');
    batchTools.hidden=playerOrLive||(!active&&!selectionCount);batchTools.inert=playerOrLive||(!active&&selectionCount===0);
    const save=$('#saveSelectedBtn'),busy=!!(state.mediaBulkSaving||state.postBulkSaving);
    const replayProgress=syncReplaySaveButton(save,active);
    if(active){
      for(const id of ['selectedCount','selectAllBtn','saveSelectedBtn']){const el=$('#'+id);el.hidden=false;el.inert=false;}
      const disabled=!selectionCount||busy||replayProgress;if(save.disabled!==disabled)save.disabled=disabled;saveDisabledForCount=!selectionCount&&!busy;
    }else if(saveDisabledForCount&&!busy){save.disabled=false;saveDisabledForCount=false;}
    clearSelection.disabled=active&&selectionCount===0;saveControl.classList.toggle('save-ready',selectionCount>0);
    const show=active&&(selectionCount>0||replayProgress||(mediaPC.matches&&(['finishing','complete','handed-off','error'].includes(saveControl.dataset.saveState)||(busy&&save.classList.contains('bulk-saving')))));selectionSlot.classList.toggle('expanded',show);
    if(capsuleMotion)capsuleMotion.sync(show,capsuleScope(),active);
    else{selectionSlot.hidden=!show;selectionSlot.inert=!show;selectionSlot.setAttribute('aria-hidden',String(!show));}
  }
  function showBulkSaveDone(handedOff=false){
    if(!mediaPC.matches||!mediaDockActive())return;
    const scope=capsuleScope();
    const progress={current:()=>capsuleScope()===scope,phase:handedOff?'handed-off':'done',label:handedOff?'요청 완료':'저장 완료',detail:handedOff?'선택 항목 다운로드 요청 완료':'선택 항목 저장 완료'};
    state.replayBulkSaveProgress=progress;
    queueMicrotask(syncMediaDock);
    setTimeout(()=>{if(state.replayBulkSaveProgress===progress){state.replayBulkSaveProgress=null;syncMediaDock();}},1100);
  }
  function syncReplaySaveButton(button,active){
    const progress=state.replayBulkSaveProgress;
    syncSaveResult(progress);
    let label=button.querySelector('.replay-bulk-save-label');
    if(!active||!mediaPC.matches||!progress?.current()){
      if(button.hasAttribute('data-replay-bulk-save')){
        setDownloadButtonFeedback(button);
        if(label)button.textContent='저장';
        delete button.dataset.replayBulkSave;
      }
      return false;
    }
    if(button.dataset.downloadPhase!==progress.phase)setDownloadButtonFeedback(button,progress.phase,null,{retain:true});
    if(!label){
      button.dataset.replayBulkSave='';
      button.innerHTML=downloadFeedbackIcon()+'<span class="replay-bulk-save-label"></span>';
      label=button.lastElementChild;
    }
    if(label.textContent!==progress.label)label.textContent=progress.label;
    label.toggleAttribute('data-compact-label',progress.label.length>4);
    if(!mediaPC.matches)button.title=progress.detail;
    button.setAttribute('aria-label',progress.detail);
    return true;
  }
  new MutationObserver(()=>syncMediaDock()).observe($('#saveSelectedBtn'),{attributes:true,attributeFilter:['disabled']});
  window.addEventListener('fromm-glass-enabled',syncMediaDock);
  mediaPC.addEventListener('change',()=>{for(const row of document.querySelectorAll('#rooms .room[data-rail-artist]'))if(mediaPC.matches)row.removeAttribute('title');else row.title=row.getAttribute('aria-label')||'';setRailOpen(false);fitArtistRail();if(!mediaPC.matches){saveJob=null;terminalSaveProgress=null;saveControl.dataset.saveState='idle';}restorePCToolbar();placeRailSettings();if(state.filter==='all')render();syncDownloadSelection();syncMediaDock();fitPanel();});

  const artists=sidebar.querySelector('.card');artists.classList.add('rail-artists');
  $('#rooms').setAttribute('aria-label','아티스트 목록');
  function decorateRooms(){
    const rooms=$('#rooms'),scroll=rooms.scrollTop;
    [...rooms.querySelectorAll('.room')].forEach((button,index)=>{
      if(button.dataset.railArtist)return;
      const room=state.rooms[index],host=room?.host||{},name=host.nick||button.textContent.trim()||'아티스트';
      button.dataset.railArtist='1';button.setAttribute('aria-label',name);
      // No hover name tag on PC (user choice, 2026-12-10): the name is already on the row; phones keep the title.
      if(!mediaPC.matches)button.title=name;
      const avatar=document.createElement('span');avatar.className='rail-avatar';avatar.innerHTML=svg('M20 21v-2a6 6 0 0 0-6-6h-4a6 6 0 0 0-6 6v2 M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8');
      const url=normalizeMediaUrl(host.profileUrlThumbnail||host.profileUrl||host.defaultProfileUrl||'');
      if(url){const img=new Image();img.alt='';img.loading='lazy';img.decoding='async';if(window.frommMediaCors?.()){img.crossOrigin='anonymous';img.dataset.mediaCors='';}img.onerror=()=>img.remove();img.src=url;avatar.append(img);}
      const text=document.createElement('span');text.className='rail-artist-name';text.textContent=name;button.replaceChildren(avatar,text);
    });rooms.scrollTop=scroll;fitArtistRail();
  }
  // Fit the actual artist count, including the ninth row. When the list is
  // longer than the viewport, reserve whole rows and expose its scrollbar.
  function fitArtistRail(){
    const rooms=$('#rooms'),rows=[...rooms.querySelectorAll('.room')],buttons=[...nav.querySelectorAll('button')].filter(button=>button.checkVisibility());
    if(!rows.length||!buttons.length)return;
    // PC card: rows keep their own height; the card ends after the last artist, and
    // only a list taller than the window scrolls (the card's height is capped in CSS).
    rooms.style.removeProperty('height');
    if(mediaPC.matches){
      for(const name of ['--rail-nav-height','--rail-room-height','--pc-nav-height','--pc-room-height'])sidebar.style.removeProperty(name);
      for(const name of ['--rail-room-gap','--rail-rooms-height'])rooms.style.removeProperty(name);
      // Too tall for the window: artist rows give up to 6px each (46 -> 40), then the kinds up to 4px (40 -> 36),
      // so nine artists still fit at 1536x838; past that the list scrolls and shows whole rows only.
      let deficit=rooms.scrollHeight-rooms.clientHeight;
      if(deficit>1){
        const room=Math.max(40,46-Math.ceil(deficit/rows.length));sidebar.style.setProperty('--pc-room-height',room+'px');deficit-=(46-room)*rows.length;
        if(deficit>1)sidebar.style.setProperty('--pc-nav-height',Math.max(36,40-Math.ceil(deficit/buttons.length))+'px');
        if(rooms.scrollHeight>rooms.clientHeight+1){
          const css=getComputedStyle(rooms),gap=parseFloat(css.rowGap)||0,padding=parseFloat(css.paddingTop)+parseFloat(css.paddingBottom),row=rows[0].getBoundingClientRect().height;
          const fit=Math.max(1,Math.floor((rooms.clientHeight-padding+gap)/(row+gap)));rooms.style.height=fit*row+(fit-1)*gap+padding+'px';
        }
      }
      sidebar.classList.toggle('rail-artists-scrollable',rooms.scrollHeight>rooms.clientHeight+1);return;
    }
    const roomCSS=getComputedStyle(rooms),artistCSS=getComputedStyle(artists),navCSS=getComputedStyle(nav);
    const desktop=mediaPC.matches&&innerHeight>600,count=rows.length,baseGap=desktop&&count>=9?2:3;
    let gap=baseGap;
    const padding=parseFloat(roomCSS.paddingTop)+parseFloat(roomCSS.paddingBottom);
    const inset=parseFloat(artistCSS.paddingTop)+parseFloat(artistCSS.paddingBottom);
    const scale=sidebar.getBoundingClientRect().height/sidebar.offsetHeight||1;
    const total=(nav.getBoundingClientRect().height+artists.getBoundingClientRect().height)/scale;
    const navGaps=(parseFloat(navCSS.rowGap)||0)*(buttons.length-1)+buttons.reduce((sum,button)=>{const css=getComputedStyle(button);return sum+(parseFloat(css.marginTop)||0)+(parseFloat(css.marginBottom)||0);},0);
    let navHeight=nav.getBoundingClientRect().height/scale,rowHeight=44;
    if(desktop){
      const needed=count*44+(count-1)*gap+padding+inset+4;
      const height=Math.max(34,Math.min(42,Math.floor((total-needed-navGaps)/buttons.length)));
      sidebar.style.setProperty('--rail-nav-height',height+'px');navHeight=height*buttons.length+navGaps;
      rowHeight=Math.max(40,Math.min(44,Math.floor((total-navHeight-inset-padding-(count-1)*gap-4)/count)));
    }else sidebar.style.removeProperty('--rail-nav-height');
    const available=Math.max(0,total-navHeight-inset-4);
    const visible=Math.max(1,Math.min(count,Math.floor((available-padding+gap)/(rowHeight+gap))));
    // Spread complete rows through the available artist area. Keep only very
    // short lists grouped; ordinary artist lists reach the bottom breathing rim.
    if(visible>1){
      gap=Math.max(baseGap,Math.floor((available-padding-visible*rowHeight)/(visible-1)*100)/100);
      if(count<4)gap=Math.min(12,gap);
    }
    const height=visible*rowHeight+(visible-1)*gap+padding;
    sidebar.style.setProperty('--rail-room-height',rowHeight+'px');
    rooms.style.setProperty('--rail-room-gap',gap+'px');
    rooms.style.setProperty('--rail-rooms-height',height+'px');
    sidebar.classList.toggle('rail-artists-scrollable',visible<count);
  }
  new ResizeObserver(fitArtistRail).observe(artists);
  // The PC card starts 12px below the header (sticky at 12px), whose height changes with the view.
  // The card's whole-row list height depends on its top and the window height: refit when either changes and after the glide.
  new ResizeObserver(()=>{if(mediaPC.matches)fitArtistRail();}).observe($('.viewer-header'));
  window.addEventListener('resize',()=>{if(mediaPC.matches)fitArtistRail();},{passive:true});
  sidebar.addEventListener('transitionend',event=>{if(event.target===sidebar&&mediaPC.matches&&['top','max-height'].includes(event.propertyName))fitArtistRail();});
  new MutationObserver(decorateRooms).observe($('#rooms'),{childList:true});decorateRooms();
  const installButton=document.createElement('button');installButton.type='button';installButton.id='installAppBtn';installButton.className='btn glowme-install';installButton.textContent='앱으로 설치';installButton.hidden=true;sidebar.append(installButton);
  window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();promptEvent=event;installButton.hidden=appWindow;});
  window.addEventListener('appinstalled',()=>{promptEvent=null;installButton.hidden=true;});
  installButton.onclick=async()=>{const pending=promptEvent;if(!pending)return;promptEvent=null;installButton.hidden=true;await pending.prompt();await pending.userChoice;};
  // PC rail foot: login time, settings and logout. The header's own token and
  // logout stay authoritative (and in place on phones); the foot mirrors them.
  const railFoot=document.createElement('div');railFoot.className='rail-foot';
  const railToken=document.createElement('div');railToken.className='rail-token';railToken.title='로그인 토큰 남은 유효시간';
  railToken.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg><span class="glowme-sr">로그인 남은 시간 </span><span class="rail-token-text"></span><span class="rail-token-left" aria-hidden="true">남음</span>';
  const railLogout=document.createElement('button');railLogout.type='button';railLogout.className='rail-logout';railLogout.title='로그아웃';railLogout.setAttribute('aria-label','로그아웃');
  railLogout.innerHTML=$('#logoutMiniBtn svg')?.outerHTML||'';
  railLogout.onclick=()=>$('#logoutMiniBtn').click();
  railFoot.append(railToken,railLogout);sidebar.append(railFoot);
  const tokenWrap=$('#tokenLifeWrap'),tokenText=$('#tokenLifeText'),headerLogout=$('#logoutMiniBtn'),railTokenText=railToken.querySelector('.rail-token-text');
  function syncRailAccount(){
    railToken.hidden=tokenWrap.style.display==='none';railLogout.hidden=headerLogout.style.display==='none';
    if(railTokenText.textContent!==tokenText.textContent)railTokenText.textContent=tokenText.textContent;
  }
  new MutationObserver(syncRailAccount).observe(tokenWrap,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['style']});
  new MutationObserver(syncRailAccount).observe(headerLogout,{attributes:true,attributeFilter:['style']});syncRailAccount();
  // Settings mounts later in the rail head (its own module returns it there on PC); PC keeps it in the foot.
  function placeRailSettings(){
    const footer=sidebar.querySelector('.glass-settings-footer');if(!mediaPC.matches||!footer||footer.parentElement===railFoot)return;
    const focused=footer.contains(document.activeElement)?document.activeElement:null;
    railLogout.before(footer);focused?.focus({preventScroll:true});
  }
  new MutationObserver(placeRailSettings).observe(railHead,{childList:true});
  function setRailOpen(open,{focus=false,restore=false}={}){
    // PC keeps the rail in its open (card) form; opening and closing slide the card in and out.
    if(mediaPC.matches){showCard(open);open=true;}
    clearTimeout(closeTimer);clearTimeout(blurTimer);if(!open)keyboardFocus=false;if(expanded!==!!open)railMotionUntil=performance.now()+220;
    // PC: the open foot is one row, shorter than the closed stack. Keep the closed height so the
    // artist area keeps its size and nothing in the rail moves while it opens.
    if(open&&!expanded)railFoot.style.minHeight=railFoot.offsetHeight?railFoot.offsetHeight+'px':'';else if(!open)railFoot.style.minHeight='';
    expanded=!!open;document.body.classList.toggle('sidebar-open',expanded);document.documentElement.classList.toggle('sidebar-open',expanded);
    if(!expanded){clearRailLight();clearTimeout(intentTimer);}
    sidebar.inert=false;sidebar.setAttribute('aria-hidden','false');
    toggle.setAttribute('aria-expanded',String(expanded));toggle.setAttribute('aria-controls','sidebar');toggle.setAttribute('aria-label',expanded?'탐색 메뉴 접기':'탐색 메뉴 펼치기');toggle.title=expanded?'메뉴 접기':'메뉴 펼치기';
    if(focus&&expanded){const shown=[...nav.querySelectorAll('button')].filter(button=>button.checkVisibility());(shown.find(button=>button.getAttribute('aria-current')==='page')||shown[0])?.focus({preventScroll:true});}
    if(restore&&!expanded)toggle.focus({preventScroll:true});
    window.FrommGlass?.sync();
  }
  toggle.onclick=event=>setRailOpen(!expanded,{focus:event.detail===0,restore:expanded});
  // PC: the card rests out of view. Real pointer movement on the left edge (below the header) for a
  // moment brings it in; leaving the card hides it again. Keyboard focus also brings it in.
  let intentTimer=0,cardShown=false,cardTimer=0;
  const railEdge=document.createElement('div');railEdge.id='railEdge';railEdge.setAttribute('aria-hidden','true');document.body.append(railEdge);
  function showCard(on){
    clearTimeout(cardTimer);on=!!on&&mediaPC.matches;
    // Bringing the card in cancels a pending hide from focus that just left it (Escape, then the edge);
    // a late hide of a card already out of view keeps a pending edge reveal.
    if(on)clearTimeout(blurTimer);if(cardShown===on)return;
    clearTimeout(intentTimer);intentTimer=0;
    cardShown=on;document.documentElement.classList.toggle('pc-rail-shown',on);if(!on)clearRailLight();window.FrommGlass?.sync();
  }
  const keyboardInside=()=>keyboardFocus&&sidebar.contains(document.activeElement);
  const hideCardSoon=delay=>{clearTimeout(cardTimer);cardTimer=setTimeout(()=>{if(!sidebar.matches(':hover')&&!railEdge.matches(':hover')&&!keyboardInside())showCard(false);},delay);};
  // Only real movement counts: Chromium sends still pointer moves at the last position after layout changes (0,0 after a load).
  railEdge.addEventListener('pointermove',event=>{if(cardShown){clearTimeout(cardTimer);return;}if(mediaPC.matches&&event.pointerType==='mouse'&&(event.movementX||event.movementY)&&!intentTimer)intentTimer=setTimeout(()=>{intentTimer=0;if(railEdge.matches(':hover'))showCard(true);},120);});
  railEdge.addEventListener('pointerleave',()=>{clearTimeout(intentTimer);intentTimer=0;if(cardShown)hideCardSoon(260);});
  railEdge.addEventListener('click',()=>showCard(true));
  // A quick move to the left can cross the 20px strip within one frame and leave the window. When the window
  // does not touch its screen's left edge (a desktop or Dock beside it), leaving through the left side counts as
  // reaching the edge; the card then goes once the pointer is back anywhere else, or after a few seconds away.
  // A window at the screen edge stops the pointer on the strip, and there leaving means moving to another screen.
  let exitReveal=false;
  document.addEventListener('pointerout',event=>{
   if(event.relatedTarget||event.pointerType!=='mouse'||!mediaPC.matches||cardShown||event.clientX>24||event.clientY<12)return;
   if(window.screenX-(screen.availLeft||0)<=1||document.querySelector('#imageLightbox.open,dialog[open]'))return;
   showCard(true);exitReveal=true;hideCardSoon(4000);
  },{passive:true});
  document.addEventListener('pointerover',event=>{
   if(!exitReveal)return;exitReveal=false;
   if(cardShown&&!sidebar.contains(event.target)&&event.target!==railEdge)hideCardSoon(260);
  },{passive:true});
  sidebar.addEventListener('pointerenter',event=>{if(!hover.matches||event.pointerType==='touch')return;clearTimeout(closeTimer);clearTimeout(cardTimer);if(!mediaPC.matches)setRailOpen(true);});
  sidebar.addEventListener('pointerleave',()=>{if(mediaPC.matches){if(cardShown)hideCardSoon(260);return;}if(hover.matches)closeTimer=setTimeout(()=>{if(!keyboardFocus||!sidebar.contains(document.activeElement)||document.activeElement===toggle)setRailOpen(false);},260);});
  // Restoring an old item focus after selection must not reopen the rail.
  document.addEventListener('keydown',()=>{keyboardFocus=true;document.documentElement.classList.add('rail-keyboard-entry');},true);
  document.addEventListener('pointerdown',()=>{keyboardFocus=false;document.documentElement.classList.remove('rail-keyboard-entry');},{capture:true,passive:true});
  sidebar.addEventListener('focusin',event=>{clearTimeout(closeTimer);clearTimeout(blurTimer);if(mediaPC.matches){if(keyboardFocus)showCard(true);}else if(event.target!==toggle&&(expanded||keyboardFocus))setRailOpen(true);});
  // Its own timer: the pointer-leave timer must not overwrite it, or opening the rail could not cancel it.
  sidebar.addEventListener('focusout',()=>{clearTimeout(blurTimer);blurTimer=setTimeout(()=>{if(!sidebar.contains(document.activeElement)&&!sidebar.matches(':hover')&&!railEdge.matches(':hover'))setRailOpen(false);},160);});
  document.addEventListener('keydown',event=>{
    if(event.key!=='Escape')return;
    if(document.querySelector('#glassSettingsDialog[open]'))return;
    event.frommSelectionOverlay=!!document.fullscreenElement||!!event.target.closest('input,textarea,select,[contenteditable="true"]')||!!document.querySelector('#imageLightbox.open,#saveResultModal.open,dialog[open],details[open]');
    if(panel.contains(document.activeElement)&&panel.classList.contains('open')&&!isSearchPinned()){
      event.stopImmediatePropagation();closeChatToolsPanel();search.focus({preventScroll:true});
    }else if(mediaPC.matches&&cardShown){
      // The card hides; focus inside it leaves with it.
      event.stopImmediatePropagation();const inside=sidebar.contains(document.activeElement);showCard(false);if(inside)document.activeElement.blur();
    }else if(expanded&&!mediaPC.matches){event.stopImmediatePropagation();setRailOpen(false,{restore:true});}
  },true);
  // Existing modal and marquee Escape handlers run first and retain priority.
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&!event.defaultPrevented&&!event.frommSelectionOverlay&&mediaDockActive()&&selectionCount>0){event.preventDefault();clearDownloadSelection();(state.filter==='live'?document.querySelector('.replay-filter.active,#channelRefresh'):$('#sortBtn'))?.focus({preventScroll:true});}
  });
  document.addEventListener('pointerdown',event=>{if(!sidebar.contains(event.target)&&event.target!==railEdge){if(expanded||cardShown)setRailOpen(false);}});
  const context=document.createElement('div');context.id='viewContext';$('.artist-copy').prepend(context);
  const stats=document.createElement('div');stats.id='artistMediaStats';stats.setAttribute('role','status');stats.setAttribute('aria-live','polite');$('#artistTitle').after(stats);
  const loadStatus=document.createElement('div');loadStatus.id='artistLoadStatus';loadStatus.setAttribute('role','status');stats.after(loadStatus);
  const metaLine=document.createElement('div');metaLine.className='artist-meta-line';stats.before(metaLine);metaLine.append(stats,loadStatus);
  function syncHeader(){
    const key=state.filter==='live'?state.live.centerMode:state.filter,host=state.room?.host||{},name=host.nick||host.defaultNameOverseas?.ko||state.room?.chatRoomName||'';
    const setText=(el,text)=>{if(el.textContent!==text)el.textContent=text;};
    setText(context,key==='all'?'현재 보고 있는 대화':`현재 보고 있는 ${labels[key]||'대화'}`);
    loadStatus.dataset.loading=String(!!state.room&&state.loadingMessages&&!state.historyError);
    setText(loadStatus,state.room&&state.historyError?'기록 준비 일시 중지 · 새로고침으로 재시도':state.room&&state.loadingMessages?(mediaPC.matches?'불러오는 중…':'기록 불러오는 중…'):'');
    setText($('#artistTitle'),name||(['live','replay','channel'].includes(key)?labels[key]:document.documentElement.classList.contains('picking-artist')?'Fromm Viewer':'아티스트를 선택하세요'));
    const profile=String(state.room?.hostChatRoomId||state.room?.id||'')+'|'+(host.profileUrlThumbnail||host.profileUrl||host.defaultProfileUrl||'');
    if(profile!==profileKey){profileKey=profile;syncArtistHeaderProfile();}$('#artistProfileWrap').style.display=name?'':'none';
    const signature=[profile,state.messages.length,state.hasMoreMessages,state.loadingMessages,state.historyError,state.scanGeneration].join('|');
    if(signature!==headerKey||headerMessages!==state.messages){headerKey=signature;headerMessages=state.messages;const counts={image:0,video:0,sound:0};
      for(const message of state.messages)if(isArtist(message)&&isMedia(message)){const type=normType(message.type);if(type in counts)counts[type]++;}
      const total=counts.image+counts.video+counts.sound,fmt=n=>n.toLocaleString();
      // PC card: the same counts beside the conversation kinds.
      const shown=state.room&&!(state.loadingMessages&&!state.messages.length),navCounts={media:total,image:counts.image,video:counts.video,sound:counts.sound};
      for(const count of nav.querySelectorAll('.rail-nav-count')){const text=shown?fmt(navCounts[count.parentElement.dataset.glowNav]):'';if(count.textContent!==text)count.textContent=text;}
      setText(stats,!state.room?'아티스트 선택 후 미디어 통계를 표시합니다.':state.loadingMessages&&!state.messages.length?'미디어 통계 불러오는 중…':`${state.hasMoreMessages?'현재 ':''}미디어 ${fmt(total)} · 사진 ${fmt(counts.image)} · 영상 ${fmt(counts.video)} · 음성 ${fmt(counts.sound)}`);
      stats.title=state.historyError?'기록 준비가 일시 중지되어 불러온 항목만 집계했습니다.':state.hasMoreMessages?'불러온 기록 기준 · 나머지 기록 준비 중':'불러온 전체 기록 기준';
    }
  }
  const fields=document.createElement('fieldset');fields.className='glowme-search-fields';
  const panelTitle=panel.querySelector('.chat-tools-title');panelTitle.remove();
  const legend=document.createElement('legend');legend.className='glowme-sr';legend.textContent='대화 검색 및 날짜 선택';fields.append(legend,...panel.childNodes);
  const close=document.createElement('button');close.type='button';close.className='glowme-search-close';close.setAttribute('aria-label','검색 패널 닫기');close.innerHTML=svg('m6 6 12 12M18 6 6 18');close.onclick=()=>{closeChatToolsPanel();search.focus({preventScroll:true});};
  const panelHeading=document.createElement('div');panelHeading.className='search-panel-heading';panelHeading.append(panelTitle,close);
  const fieldScroll=document.createElement('div');fieldScroll.className='search-panel-scroll';fieldScroll.append(fields);panel.append(panelHeading,fieldScroll);panel.setAttribute('role','complementary');panel.setAttribute('aria-label','대화 찾기');$('.main').append(panel);
  const searchDock=document.createElement('div');searchDock.id='chatSearchDock';
  const matchSlot=document.createElement('div');matchSlot.className='chat-match-slot';
  searchDock.append(search,matchSlot);document.body.append(searchDock);
  search.setAttribute('aria-controls','chatToolsPanel');search.classList.add('glowme-search-toggle');
  const matchNav=$('#chatMatchNav'),optionRow=document.createElement('div');optionRow.className='search-option-row';
  let matchFoldTimer=0;
  function syncMatchNav(){
    const inside=!panel.hidden&&panel.classList.contains('open')&&(isSearchPinned()||!state.onlyMyReplies);
    // PC: when the arrows move into the opening panel (or the dock hides), the
    // slot folds back toward the search button first; the move follows the fold.
    const leaving=(inside||search.hidden)&&matchNav.parentElement===matchSlot&&matchSlot.classList.contains('expanded');
    if(leaving&&mediaPC.matches&&!reducedMotion.matches){
      clearTimeout(matchFoldTimer);
      matchSlot.classList.remove('expanded');matchSlot.inert=true;matchSlot.setAttribute('aria-hidden','true');
      document.documentElement.classList.remove('chat-reply-navigation');
      matchFoldTimer=setTimeout(()=>{matchFoldTimer=0;syncMatchNav();},300);
      return;
    }
    if(matchFoldTimer){if(inside||search.hidden)return;clearTimeout(matchFoldTimer);matchFoldTimer=0;}
    const target=inside?optionRow:matchSlot;
    const focused=matchNav.contains(document.activeElement)?document.activeElement:null;
    if(matchNav.parentElement!==target){
      target.append(matchNav);
      focused?.focus({preventScroll:true});
    }
    const expanded=!inside&&state.filter==='all'&&state.onlyMyReplies&&!matchNav.hidden;
    matchSlot.classList.toggle('expanded',expanded);matchSlot.inert=!expanded;
    document.documentElement.classList.toggle('chat-reply-navigation',expanded);
    matchSlot.setAttribute('aria-hidden',String(!expanded));
    // Nothing to search until an artist is open.
    searchDock.hidden=search.hidden||document.documentElement.classList.contains('picking-artist');
  }
  $('.chat-tools-title').textContent='대화 검색 / 날짜 찾기';
  const searchRow=$('#chatSearchInput').closest('.chat-tools-row'),searchLabel=searchRow.previousElementSibling;
  const searchLabelId='chatSearchLabel';searchLabel.id=searchLabelId;$('#chatSearchInput').setAttribute('aria-labelledby',searchLabelId);$('#chatSearchInput').placeholder=mediaPC.matches?'찾을 말을 입력하세요':'키워드를 입력하세요';
  // PC: the match count and arrows share the row of '내 글에 온 답장', so the field itself stays clear.
  optionRow.append($('#myRepliesBtn').closest('label'));searchRow.after(optionRow,$('#myReplyStatus'),$('#myReplyRetry'));
  const dateLabel=$('.date-picker-row').previousElementSibling;dateLabel.id='calendarSectionLabel';$('#dateCalendar').setAttribute('aria-labelledby',dateLabel.id);
  const dateAction=document.createElement('div');dateAction.className='search-panel-footer';dateAction.append($('#dateJumpBtn'));panel.append(dateAction);$('.date-picker-row').hidden=true;
  const status=$('#myReplyStatus');new MutationObserver(()=>{status.hidden=!['loading','error'].includes(replyIdentity.status);}).observe(status,{childList:true});

  function isSearchPinned(){return appWindow&&wide.matches&&state.filter==='all';}
  const calendar=$('#dateCalendar');
  let calendarRevealFrame=0;
  function ensureCalendarInScrollView(){
    calendarRevealFrame=0;
    if(panel.hidden||!panel.classList.contains('open')||!calendar.classList.contains('open'))return;
    // The panel itself clips its rounded corners; the nested fieldScroll is
    // the actual scroll container. Never attempt to scroll the outer panel.
    const scroller=fieldScroll,viewport=scroller.getBoundingClientRect(),rect=calendar.getBoundingClientRect();
    if(viewport.height<40||!rect.height)return;
    const inset=10;
    if(rect.height>viewport.height-2*inset){
      // A short viewport cannot show a full six-week calendar at once.
      // Start at its heading; the remaining rows stay reachable by scrolling.
      if(rect.top<viewport.top+inset||rect.top>viewport.bottom-inset)
        scroller.scrollTop+=rect.top-viewport.top-inset;
    }else if(rect.bottom>viewport.bottom-inset){
      scroller.scrollTop+=rect.bottom-viewport.bottom+inset;
    }else if(rect.top<viewport.top+inset){
      scroller.scrollTop+=rect.top-viewport.top-inset;
    }
  }
  function scheduleCalendarReveal(){
    if(!calendarRevealFrame)calendarRevealFrame=requestAnimationFrame(ensureCalendarInScrollView);
  }
  new MutationObserver(scheduleCalendarReveal).observe(calendar,{attributes:true,attributeFilter:['class']});
  new ResizeObserver(scheduleCalendarReveal).observe(calendar);
  new MutationObserver(scheduleCalendarReveal).observe(panel,{attributes:true,attributeFilter:['class','hidden']});
  function fitPanel(){
    const header=$('.viewer-header').getBoundingClientRect();
    document.documentElement.style.setProperty('--list-tools-top',`${Math.max(12,header.bottom+12)}px`);
    sidebar.style.setProperty('--rail-top',`${mediaPC.matches?12:Math.max(12,header.bottom+12)}px`);
    searchDock.style.top=`${Math.max(12,header.bottom+12)}px`;
    const listTools=document.documentElement.classList.contains('video-list-actions')?document.querySelector('.replay-toolbar'):null;
    mediaDock.style.top=`${listTools?listTools.getBoundingClientRect().top:Math.max(12,header.bottom+12)}px`;
    mediaDock.style.right=listTools?`${Math.max(12,innerWidth-listTools.getBoundingClientRect().right)}px`:'12px';
    // PC: measured from the button, because the folded arrows beside it made the panel open 6px lower at times.
    const dockBox=searchDock.getBoundingClientRect(),dockBottom=searchDock.hidden?0:mediaPC.matches&&search.offsetHeight?dockBox.top+search.offsetHeight:dockBox.bottom;const top=Math.max(dockBottom+12,12,Math.min(header.bottom+12,innerHeight-200));
    panel.style.setProperty('--glow-tools-top',`${top}px`);search.style.removeProperty('visibility');
  }
  function syncSelection(n){
    selectionCount=n;if(mediaPC.matches)$('#selectedCount').innerHTML=`<strong>${n.toLocaleString()}</strong><span>개 선택</span>`;else $('#selectedCount').textContent=`선택 ${n.toLocaleString()}개`;$('#selectedCount').dataset.selectionCount=n.toLocaleString();$('#selectedCount').title=$('#selectedCount').textContent;batchTools.inert=!mediaDockActive()&&n===0;
    const hide=!mediaDockActive()&&n===0;
    const toolbar=$(".toolbar");toolbar.classList.toggle("has-download-selection",n>0);batchTools.hidden=hide;
    for(const id of ["selectedCount","selectAllBtn","saveSelectedBtn"]){const el=$("#"+id);el.hidden=hide;el.inert=!mediaDockActive()&&n===0;}
    syncMediaDock();
  }
  function syncNavigation(){
    // Initial shell creation also reflects a LIVE event discovered before nav mounted.
    window.syncHeaderLiveIndicator?.();
    const key=state.filter==='live'?state.live.centerMode:state.filter,all=state.filter==='all',pinned=isSearchPinned();
    for(const button of nav.querySelectorAll('button')){const selected=button.dataset.glowNav===key;button.setAttribute('aria-current',selected?'page':'false');button.classList.toggle('active',selected);}
    const view=state.filter!=='live'?'':state.live.centerMode==='live'?'live':'channel';
    for(const button of viewSwitch.querySelectorAll('button')){const selected=button.dataset.pcView===view;button.setAttribute('aria-current',selected?'page':'false');button.classList.toggle('active',selected);}
    placeViewInk(view);
    fields.disabled=!all;search.hidden=!all||pinned;panel.hidden=!all;
    document.documentElement.classList.toggle('chat-search-available',all&&!pinned);
    document.documentElement.dataset.glowLayout=pinned?'pinned':'web';
    if(pinned){if(!panel.classList.contains('open')){openChatToolsPanel();openDateCalendar();}}
    else if(!all&&panel.classList.contains('open')){panel.classList.remove('open');panel.setAttribute('aria-hidden','true');}
    if(all&&panel.classList.contains('open')&&!calendar.classList.contains('open'))openDateCalendar();
    panel.inert=!all||!panel.classList.contains('open');search.setAttribute('aria-expanded',String(panel.classList.contains('open')));
    close.hidden=pinned;installButton.hidden=appWindow||!promptEvent;
    if(searchWasOpen&&!panel.classList.contains('open')&&panel.contains(document.activeElement)&&all)search.focus({preventScroll:true});searchWasOpen=panel.classList.contains('open');
    syncHeader();syncMediaDock();fitPanel();syncMatchNav();window.FrommGlass?.sync();
  }
  window.FrommGlowME=Object.freeze({saveCheckSettled,get capsule(){return capsuleMotion?.snapshot||null;},get pinned(){return isSearchPinned();},get rail(){return true;},get cardShown(){return cardShown;},showCard,get railAnimating(){return performance.now()<railMotionUntil;},get calendarInline(){return true;},setRailOpen,fitPanel,syncNavigation,syncHeader,decorateRooms,syncSelection,showBulkSaveDone,setBulkSaveProgress,setBulkSaveUnits,confirmBulkSaveItem,syncReplaySaveProgress:syncMediaDock});
  installed.addEventListener('change',()=>{if(installed.matches)appWindow=true;syncNavigation();});wide.addEventListener('change',syncNavigation);
  window.addEventListener('resize',fitPanel,{passive:true});let frame=0;
  window.addEventListener('scroll',()=>{if(!frame)frame=requestAnimationFrame(()=>{frame=0;fitPanel();});},{passive:true});
  new ResizeObserver(fitPanel).observe($('.viewer-header'));
  new MutationObserver(syncNavigation).observe($('.toolbar'),{subtree:true,attributes:true,attributeFilter:['class','style']});
  // PC: a closing panel stays drawn for its 200ms fold (closed and inert meanwhile).
  let panelWasOpen=panel.classList.contains('open'),panelFold=0;
  const foldMotion=matchMedia('(min-width:701px) and (hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)');
  new MutationObserver(()=>{
    const open=panel.classList.contains('open');if(open===panelWasOpen)return;panelWasOpen=open;clearTimeout(panelFold);
    if(open||!foldMotion.matches||panel.hidden){panel.classList.remove('closing');return;}
    panel.classList.add('closing');panelFold=setTimeout(()=>panel.classList.remove('closing'),200);
  }).observe(panel,{attributes:true,attributeFilter:['class']});
  new MutationObserver(()=>{panel.inert=!panel.classList.contains('open')||panel.hidden;search.setAttribute('aria-expanded',String(!panel.inert));if(!panel.inert&&!calendar.classList.contains('open'))openDateCalendar();syncMatchNav();}).observe(panel,{attributes:true,attributeFilter:['class']});
  new MutationObserver(syncMatchNav).observe(matchNav,{attributes:true,attributeFilter:['hidden']});
  // These functions remain the authoritative data/render paths; only the PC
  // toolbar's DOM location is restored before their existing patch logic runs.
  for(const name of ['renderLiveView','renderReplayView','renderChannelVideosView','renderReplayPlayerView']){
    const original=window[name];if(typeof original!=='function')continue;
    window[name]=function(...args){if(!pcRenderDepth)restorePCToolbar();pcRenderDepth++;try{return original.apply(this,args);}finally{if(!--pcRenderDepth){syncMediaDock();fitPanel();}}};
  }
  connectCapsule();window.addEventListener('pageshow',()=>syncSelection(selectionCount));
  setRailOpen(false);placeRailSettings();syncNavigation();updateSelectedCount();
  document.documentElement.classList.add('glowme-shell-ready');
  document.documentElement.classList.remove('glowme-shell-failed');
})();
