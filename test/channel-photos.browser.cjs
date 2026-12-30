'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const output=process.env.CHANNEL_PHOTO_DIR||'/tmp/fromm-channel-photos';
const {chromium}=require('playwright'),fixture=require('./helpers/phase3-fixture.cjs');
const {contentFilter}=require('./helpers/collection-fixture.cjs');
const {autoAnswerSaveFolder}=require('./helpers/save-folder-ask.cjs');
const {rim,checkRim}=require('./helpers/save-rim.cjs');
const photo=(id)=>({id,type:'image',title:'앨범 '+id,thumbnail:'https://fixture.test/photo.svg',displayStartAt:Date.parse('2026-09-07T15:00:00Z'),num:1});

// PC: the round save button beside × opens a menu (user choice, 2026-12-28).
async function saveFromMenu(page,label){
  await page.locator('[data-photo-action="download"]').click();
  await page.locator('.channel-photo-dialog .morph-menu-content.is-open').getByRole('menuitem',{name:label}).click();
}
async function checkArtistMedia(page) {
  const thumbnailUrl='https://fixture.test/photo.svg';
  const album={id:'p1',isVisible:true,createdAt:'2026-09-08T12:00:00+09:00',author:{name:'합성 아티스트'},content:'Artist 앨범\n두 번째 줄',mediaType:'image',media:[1,2].map(i=>({mediaType:'image',url:thumbnailUrl+'?artist='+i,thumbnailUrl}))};
  const video={id:'v',isVisible:true,createdAt:'2026-09-07T12:00:00+09:00',author:{id:'video-member',name:'영상 멤버'},content:'Artist 영상',mediaType:'video',mediaUrl:'https://fixture.test/artist.mp4',thumbnailUrl};
  const bytes=execFileSync(process.env.FFMPEG_PATH||'ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','testsrc2=size=160x90:rate=12','-t','2','-c:v','libx264','-pix_fmt','yuv420p','-movflags','frag_keyframe+empty_moov','-f','mp4','pipe:1']);
  const requests=[];
  let allowAlbum=false,playHls=false;
  await page.route('**/artist.mp4',route=>route.fulfill({contentType:'video/mp4',headers:{'access-control-allow-origin':'*'},body:bytes}));
  await page.route('**/*',route=>{
    const request=route.request();
    let url=new URL(request.url());
    if(url.pathname==='/__fromm_proxy')url=new URL(url.searchParams.get('url'));
    if(url.hostname!=='channel-api.frommyarti.com'||!/^\/posts(?:\/|$)/.test(url.pathname))return route.fallback();
    const {pathname,searchParams}=url;
    const cursor=searchParams.get('postId');
    requests.push({pathname,cursor,first:searchParams.get('includeId'),channel:request.headers()['channel-id'],method:request.method()});
    let data;
    if(pathname==='/posts'){
      if(request.headers()['channel-id']==='other-channel')data={posts:[],isLast:true};
      else if(cursor==='text-tail')data={posts:[album,video],isLast:true};
      else data={posts:[{...album,id:'restricted',isVisible:false},{...album,id:'official',isOfficialPost:true},{id:'text-tail',isVisible:true,mediaType:'text'}],isLast:false};
    }else if(pathname==='/posts/p1')data={post:{...album,isVisible:allowAlbum}};
    else if(pathname==='/posts/v')data={post:playHls?{...video,mediaUrl:'https://fixture.test/artist.m3u8'}:video};
    return route.fulfill({headers:{'access-control-allow-origin':'*'},json:{success:true,data}});
  });
  // The PC save notice already closed when the content menu was clicked outside it.
  await page.locator('#saveResultModal').waitFor({state:'hidden'});
  const member=page.getByRole('button',{name:/^멤버 선택/});
  const memberMenu=page.getByRole('menu',{name:'Artist 멤버'});
  async function chooseMember(label){
    await member.click();
    await memberMenu.getByRole('menuitemradio',{name:label,exact:true}).click();
    await memberMenu.waitFor({state:'hidden'});
  }
  const capsule=page.locator('.channel-member-capsule');
  const positions=()=>page.evaluate(()=>['[data-channel-content-menu]','#sortBtn'].map(selector=>document.querySelector(selector).getBoundingClientRect().x));
  const start=await positions();
  assert.equal(await capsule.isVisible(),false);
  await contentFilter(page,'artist');
  assert.equal(await page.locator('[data-channel-content-menu]').innerText(),'Artist');
  assert.deepEqual(await page.locator('.replay-card .replay-title').allTextContents(),['Artist 앨범','Artist 영상']);
  assert.deepEqual(requests.map(({cursor,first})=>[cursor,first]),[[null,'yes'],['text-tail',null]]);
  assert.match(await page.locator('.channel-photo-date').innerText(),/합성 아티스트/);
  assert.equal(await page.locator('.channel-photo-count-badge').innerText(),'2장');
  await page.waitForFunction(()=>document.querySelector('.channel-member-capsule').dataset.capsulePhase==='shown');
  assert.deepEqual(await positions(),start,'Artist and sort anchors keep their positions when the member capsule opens');
  await member.press('ArrowDown');
  await memberMenu.waitFor();
  assert.deepEqual(await memberMenu.getByRole('menuitemradio').allTextContents(),['멤버 전체','영상 멤버','합성 아티스트']);
  await page.locator('.morph-menu-vertical[data-glass-material="convex"]').waitFor();
  await page.keyboard.press('Escape');await memberMenu.waitFor({state:'hidden'});
  assert.equal(await page.locator('.channel-media-tabs + .channel-member-capsule .capsule-horizontal-skin').count(),1);
  await chooseMember('영상 멤버');
  assert.deepEqual(await page.locator('.replay-card .replay-title').allTextContents(),['Artist 영상']);
  assert.equal(await page.locator('.pc-mode-count').innerText(),'1개');
  assert.deepEqual(await positions(),start);
  await chooseMember('멤버 전체');
  await page.evaluate(()=>{
    const page=channelVideoPage(),base=page.posts[1];
    page.posts.push(...Array.from({length:8},(_,i)=>({...base,id:'count-fixture-'+i})));
    renderLiveView();
  });
  assert.equal(await page.locator('.pc-mode-count').innerText(),'10개');
  assert.deepEqual(await positions(),start,'digit growth keeps the content filter and sort fixed');
  await page.evaluate(()=>{const page=channelVideoPage();page.posts=page.posts.filter(post=>!post.id.startsWith('count-fixture-'));renderLiveView();});
  await page.screenshot({path:`${output}/artist-1440.png`});
  await page.setViewportSize({width:760,height:900});
  const narrow=await positions();
  await chooseMember('합성 아티스트');
  assert.deepEqual(await positions(),narrow,'narrow desktop keeps both controls anchored');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.locator('.channel-photo-card .replay-title').click();
  await page.waitForFunction(()=>FrommGlowME.capsule.phase==='shown');
  const close=await page.locator('#clearSelectionBtn').evaluate(button=>{
    const edge=button.closest('.media-selection-slot').getBoundingClientRect().right;
    const hit=button.getBoundingClientRect(),icon=button.querySelector('svg').getBoundingClientRect();
    return {inset:edge-hit.right,offset:icon.left+icon.width/2-hit.left-hit.width/2};
  });
  assert.deepEqual(close,{inset:8,offset:0},'the compact Artist capsule keeps its close icon inside its rim');
  await page.locator('#clearSelectionBtn').click();
  await chooseMember('멤버 전체');
  await page.setViewportSize({width:1440,height:900});
  const albumCard=page.locator('.channel-photo-card');
  const videoCard=page.locator('.channel-video-card').filter({hasText:'Artist 영상'});
  await albumCard.locator('.replay-title').click();
  await page.waitForFunction(()=>document.querySelector('.channel-photo-card').classList.contains('selected'));
  await albumCard.locator('.replay-title').dblclick();
  assert.equal(await albumCard.evaluate(card=>card.classList.contains('selected')),true,'album preview keeps the selection');
  await page.getByRole('button',{name:'다시 불러오기',exact:true}).waitFor();
  assert.equal(await page.locator('.channel-photo-image img').getAttribute('src'),null,'a denied detail never opens cached list media');
  allowAlbum=true;
  await page.getByRole('button',{name:'다시 불러오기',exact:true}).click();
  await page.getByText('1 / 2',{exact:true}).waitFor();
  assert.equal(await page.getByRole('dialog',{name:'채널 사진 앨범'}).getByRole('button',{name:'저장',exact:true}).isEnabled(),true);
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(()=>document.querySelector('.channel-photo-image img')?.currentSrc.endsWith('?artist=2'));
  assert.equal(await page.locator('.channel-photo-count').textContent(),'2 / 2');
  const photoDownload=page.waitForEvent('download');
  await saveFromMenu(page,'이 사진만 저장');
  const savedPhoto=await photoDownload;
  assert.equal(savedPhoto.suggestedFilename(),'260908_Artist 앨범_02.svg');
  assert.ok(fs.readFileSync(await savedPhoto.path(),'utf8').includes('<svg'));
  await page.keyboard.press('Escape');
  await videoCard.locator('.replay-title').dblclick();
  await page.waitForFunction(()=>document.querySelector('#channelVideo')?.videoWidth===160);
  const videoDownload=page.waitForEvent('download');
  await page.locator('#channelDownloadCurrent').click();
  const savedVideo=await videoDownload;
  assert.equal(savedVideo.suggestedFilename(),'260907 Artist 영상.mp4');
  assert.deepEqual(fs.readFileSync(await savedVideo.path()),bytes);
  await page.locator('#channelBackToList').click();
  await page.getByRole('button',{name:'Artist 영상 재생'}).waitFor();
  await page.evaluate(()=>{
    window.artistFolder=undefined;window.artistPickerModes=[];
    window.showDirectoryPicker=async options=>{
      artistPickerModes.push(options?.mode);
      return window.artistFolder??=(await navigator.storage.getDirectory()).getDirectoryHandle('artist-fixture',{create:true});
    };
  });
  await videoCard.locator('.replay-title').click();
  await page.waitForFunction(()=>state.postSelected.size===2);
  for(const width of [701,851,900,901,950,951,1100]){
    await page.setViewportSize({width,height:900});
    await page.waitForFunction(()=>FrommGlowME.capsule.phase==='shown');
    const memberBox=await capsule.boundingBox(),saveBox=await page.locator('#mediaSelectionSlot').boundingBox();
    assert.ok(memberBox.x+memberBox.width<=saveBox.x||memberBox.y+memberBox.height<=saveBox.y,`member and save capsules do not overlap at ${width}px: ${JSON.stringify({memberBox,saveBox})}`);
  }
  await page.setViewportSize({width:701,height:900});
  const saveButton=page.locator('#saveSelectedBtn');
  assert.equal(await saveButton.getAttribute('title'),null);
  await saveButton.click();
  await page.waitForFunction(()=>!state.postBulkSaving&&state.postSelected.size===0);
  assert.deepEqual(await page.evaluate(()=>artistPickerModes),['readwrite']);
  assert.equal(await saveButton.getAttribute('title'),null);
  await page.setViewportSize({width:1440,height:900});
  const files=await page.evaluate(async()=>{
    const directory=await window.artistFolder,result={};
    for await(const [name,handle] of directory.entries())result[name]=Array.from(new Uint8Array(await (await handle.getFile()).arrayBuffer()));
    return result;
  });
  assert.deepEqual(Object.keys(files).sort(),['260907 Artist 영상.mp4','260908_Artist 앨범_01.svg','260908_Artist 앨범_02.svg']);
  assert.deepEqual(Buffer.from(files['260907 Artist 영상.mp4']),bytes);

  await page.route('**/artist.m3u8',route=>route.fulfill({contentType:'application/vnd.apple.mpegurl',headers:{'access-control-allow-origin':'*'},body:'#EXTM3U\n#EXT-X-TARGETDURATION:2\n#EXTINF:2,\nartist.ts\n#EXT-X-ENDLIST\n'}));
  const transport=execFileSync(process.env.FFMPEG_PATH||'ffmpeg',['-hide_banner','-loglevel','error','-i','pipe:0','-c','copy','-f','mpegts','pipe:1'],{input:bytes});
  await page.route('**/artist.ts',route=>route.fulfill({contentType:'video/mp2t',headers:{'access-control-allow-origin':'*'},body:transport}));
  playHls=true;
  await videoCard.getByRole('button',{name:'Artist 영상 다운로드',exact:true}).click();
  await page.waitForFunction(()=>!channelVideoState.downloading && !postDownloadRunning && document.querySelector('#saveResultSummary').textContent.includes('1개'));
  const downloadedTransport=await page.evaluate(async()=>Array.from(new Uint8Array(await (await (await (await window.artistFolder).getFileHandle('260907 Artist 영상.ts')).getFile()).arrayBuffer())));
  assert.deepEqual(Buffer.from(downloadedTransport),transport);

  await page.evaluate(()=>{
    const listing=channelVideoPage(),base=listing.posts[1];
    listing.posts.push(...Array.from({length:24},(_,i)=>({...base,id:'scroll-fixture-'+i,displayStartAt:base.displayStartAt-i-1})));
    renderLiveView();window.scrollTo(0,0);
  });
  const first=await page.locator('.replay-card').first().boundingBox();
  const second=await page.locator('.replay-card').nth(1).boundingBox();
  await page.mouse.move(first.x+28,first.y+32);await page.mouse.down();
  await page.mouse.move(second.x+30,895,{steps:10});
  await page.waitForFunction(()=>scrollY>500&&state.postSelected.size>=5);
  await page.keyboard.press('Escape');await page.mouse.up();
  assert.equal(await page.evaluate(()=>state.postSelected.size),0,'Escape clears an Artist drag selection and restores its starting selection');
  await page.evaluate(()=>{const listing=channelVideoPage();listing.posts=listing.posts.filter(post=>!post.id.startsWith('scroll-fixture-'));renderLiveView();window.scrollTo(0,0);});
  await chooseMember('영상 멤버');
  await page.evaluate(()=>{state.live.channels.push({id:'other-channel',channelName:'다른 채널'});renderLiveView();});
  await page.getByRole('button',{name:'다른 채널',exact:true}).click();
  await page.getByText('불러온 아티스트 게시물에 볼 수 있는 사진이나 영상이 없습니다.',{exact:true}).waitFor();
  await member.click();await memberMenu.waitFor();assert.deepEqual(await memberMenu.getByRole('menuitemradio').allTextContents(),['멤버 전체']);await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'테스트 채널',exact:true}).click();
  assert.equal(await member.innerText(),'멤버 전체');
  await contentFilter(page,'image');
  await capsule.waitFor({state:'hidden'});
  assert.equal(await page.locator('[data-channel-photo-open="p1"]').count(),1,'official media remains separate even when the post IDs match');
  assert.deepEqual([...new Set(requests.map(r=>r.channel))],['fixture-channel','other-channel']);
  assert.ok(requests.every(r=>r.method==='GET'));
}

// Bottom: only the dots. Top right: the round button and its menu, inside the album (the page behind is inert).
async function checkSaveMenu(page,dialog){
  const save=dialog.locator('[data-photo-action="download"]'),menu=dialog.locator('.morph-menu-content'),count=()=>dialog.locator('.channel-photo-count').textContent();
  const folded=()=>page.waitForFunction(()=>!document.querySelector('.morph-menu-skin,.morph-menu-content'));
  assert.deepEqual(await dialog.locator('footer').evaluate(el=>[...el.children].filter(e=>e.checkVisibility()).map(e=>e.className)),['channel-photo-dots']);
  const opened=async()=>{await save.click();await page.waitForFunction(()=>document.querySelector('.channel-photo-dialog .morph-menu-content')?.classList.contains('is-open')&&![...document.querySelectorAll('.morph-menu-skin,.morph-menu-content button')].some(e=>e.getAnimations().some(a=>a.playState==='running')));};
  await opened();
  assert.deepEqual(await menu.getByRole('menuitem').evaluateAll(es=>es.map(e=>[e.innerText.replace(/\s+/g,' ').trim(),e.getAttribute('aria-checked')])),[['앨범 전체 저장 2장',null],['이 사진만 저장',null]]);
  assert.deepEqual(await save.evaluate(el=>[el.getAttribute('aria-haspopup'),el.getAttribute('aria-expanded')]),['menu','true']);
  assert.deepEqual(await dialog.evaluate(el=>{
    const box=s=>el.querySelector(s).getBoundingClientRect(),m=box('.morph-menu-content'),s=box('.morph-menu-skin'),b=el.querySelector('[data-photo-action="download"]').parentElement.getBoundingClientRect();
    return {right:Math.abs(m.right-(b.right-58))<=2,below:m.top>=b.bottom&&m.top-b.bottom<=10,glass:Math.abs(m.left-s.left)<1&&Math.abs(m.width-s.width)<1,outside:document.querySelectorAll('body>.morph-menu-skin,body>.morph-menu-content').length};
  }),{right:true,below:true,glass:true,outside:0},'the menu hangs under the button, inside the album');
  await page.screenshot({path:`${output}/album-save-menu.png`});
  // Its keys stay its own: ↓ → move between the rows, not the photos; Esc folds it only.
  const before=await count();await page.keyboard.press('ArrowRight');
  assert.equal(await page.evaluate(()=>document.activeElement.innerText),'이 사진만 저장');assert.equal(await count(),before,'the photo stays');
  await page.keyboard.press('Escape');await folded();
  assert.equal(await dialog.count(),1,'Esc folds the menu only');
  // The button folds it again, and a click beside the photo folds it without closing the album.
  await opened();await save.click();await folded();
  await opened();await page.mouse.click(300,450);await folded();
  assert.equal(await dialog.count(),1,'a click outside the menu folds the menu only');
}
// A post with one photo: no menu and no dots, the button saves at once. An album of 14 has no dots either.
async function checkAlbumSizes(browser,url,glass){
  const {page,context,errors}=await fixture.open({newContext:async options=>{const c=await browser.newContext(options);if(glass)await c.addInitScript(()=>{localStorage.setItem('fromm.webglGlass.v1','on');localStorage.setItem('fromm.canvasStage.v1','off');});return c;}},url,{});
  autoAnswerSaveFolder(page);const saved=[];page.on('download',d=>saved.push(d.suggestedFilename()));
  await page.route('**/*',route=>{
    let u=new URL(route.request().url());if(u.pathname==='/__fromm_proxy')u=new URL(u.searchParams.get('url'));
    const json=data=>route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({success:true,data})});
    if(!u.hostname.endsWith('frommyarti.com')||!u.pathname.startsWith('/media/posts'))return route.fallback();
    const id=u.pathname.split('/')[3];
    return id?json({post:{...photo(id),urls:Array.from({length:+id.slice(1)},(_,i)=>'https://fixture.test/photo.svg?'+i)}}):json({posts:[photo('n1'),photo('n14')],isLast:true});
  });
  await page.evaluate(async()=>{window.showDirectoryPicker=undefined;state.filter='live';await setLiveCenterMode('channel');});
  const dialog=page.locator('.channel-photo-dialog'),bar=()=>dialog.locator('footer').evaluate(el=>getComputedStyle(el).visibility);
  if(glass){
    // With the graphics card's glass on, the menu keeps the dark CSS glass: the other would show the bright page
    // behind the album, white under white words.
    await page.waitForFunction(()=>window.FrommWebglGlass?.ready);
    await page.locator('[data-channel-photo-open="n14"]').click();await page.getByText('1 / 14',{exact:true}).waitFor();
    await dialog.locator('[data-photo-action="download"]').click();
    const skin=dialog.locator('.morph-menu-skin[data-glass-material="convex"]');await skin.waitFor();
    assert.deepEqual(await skin.evaluate(el=>[el.hasAttribute('data-webgl-glass'),el.querySelectorAll('canvas').length,getComputedStyle(el).backgroundColor]),[false,0,'rgba(24, 26, 31, 0.5)']);
  }else{
    await page.locator('[data-channel-photo-open="n14"]').click();await page.getByText('1 / 14',{exact:true}).waitFor();
    assert.equal(await bar(),'hidden','no dots, so no empty bar');
    assert.equal(await dialog.locator('[data-photo-action="download"]').getAttribute('aria-haspopup'),'menu');
    await page.keyboard.press('Escape');
    await page.locator('[data-channel-photo-open="n1"]').click();await page.getByText('1 / 1',{exact:true}).waitFor();
    assert.equal(await bar(),'hidden');
    const save=dialog.locator('[data-photo-action="download"]');
    assert.equal(await save.getAttribute('aria-haspopup'),null);
    await save.click();await page.waitForFunction(()=>!state.postBulkSaving&&document.querySelector('.channel-photo-dialog #saveResultModal.open'));
    assert.equal(await page.locator('.morph-menu-content').count(),0,'one photo: nothing to choose');
    await page.waitForTimeout(100);assert.deepEqual(saved,['260908_앨범 n1_01.svg']);
  }
  assert.deepEqual(errors,[]);await context.close();console.log('Channel photo album sizes passed',glass?'(graphics card glass)':'');
}

(async()=>{
 const server=await fixture.serve(),browser=await chromium.launch({headless:true});
 try{for(const width of [1440,390]){
  const {page,context,errors}=await fixture.open(browser,server.url,{width,height:900});autoAnswerSaveFolder(page);
  const requests=[],downloads=[],alerts=[];let deny=false,delay=0;
  fs.mkdirSync(output,{recursive:true});
  page.on('dialog',async d=>{alerts.push(d.message());await d.accept();});
  page.on('download',async d=>{const file=await d.path();downloads.push({name:d.suggestedFilename(),bytes:fs.readFileSync(file)});});
  await page.route('**/*',async route=>{
   let u=new URL(route.request().url());if(u.pathname==='/__fromm_proxy')u=new URL(u.searchParams.get('url'));
   const json=(data,status=200)=>route.fulfill({status,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({success:status===200,data})});
   if(u.hostname==='channel-contents.frommyarti.com'){
    if(u.pathname.endsWith('.jpg'))return route.fulfill({status:404,body:'missing original'});
    return route.fulfill({contentType:'image/svg+xml',headers:{'access-control-allow-origin':'*'},body:'<svg xmlns="http://www.w3.org/2000/svg" width="600" height="900"><rect width="600" height="900" fill="#a0bde8"/></svg>'});
   }
   if(u.hostname.endsWith('frommyarti.com')&&u.pathname==='/media/posts'){
    const cursor=u.searchParams.get('postId');requests.push(cursor);
    if(delay)await new Promise(r=>setTimeout(r,delay));
    if(!cursor)return json({posts:[{id:'v',type:'video',title:'영상'},photo('p1'),{id:'raw-tail',type:'live_record',num:2,displayStartAt:1}],isLast:false});
    if(cursor==='raw-tail')return json({posts:[{id:'empty-photo-page',type:'video',num:3,displayStartAt:0}],isLast:false});
    return json({posts:[photo('p2'),{...photo('hidden'),isVisible:false}],isLast:true});
   }
   if(u.hostname.endsWith('frommyarti.com')&&u.pathname.startsWith('/media/posts/')){
    if(deny)return json({},403);
    const id=u.pathname.split('/').at(-1);
    return json({post:{...photo(id),urls:['https://fixture.test/photo.svg?one','https://channel-contents.frommyarti.com/album/p_720x1080.webp']}});
   }
   return route.fallback();
  });
  await page.evaluate(async()=>{window.showDirectoryPicker=undefined;state.filter='live';await setLiveCenterMode('channel');});
  await page.locator('[data-channel-content-menu]').click();await page.locator('[data-morph-value="image"]').click();
  await page.locator('[data-channel-photo-open="p2"]').waitFor();
  assert.equal(await page.locator('.channel-photo-card').count(),2);
  await page.waitForFunction(()=>[...document.querySelectorAll('.channel-photo-count-badge')].every(e=>e.textContent==='2장'));
  assert.equal(await page.locator('[data-channel-video-play]').count(),0);
  assert.ok(requests.includes('raw-tail')&&requests.includes('empty-photo-page'),'cursor follows unfiltered raw tail through photo-empty page');
  await page.screenshot({path:`${output}/list-${width}.png`});
  await page.locator('[data-channel-photo-open="p1"]').click();
  await page.getByText('1 / 2',{exact:true}).waitFor();
  const missingOriginal=page.waitForResponse(response=>response.url().includes('/album/p.jpg')&&response.status()===404);
  await page.locator('[data-photo-action="next"]').click();
  assert.equal(await page.locator('.channel-photo-count').textContent(),'2 / 2');
  await page.waitForFunction(()=>document.querySelector('.channel-photo-image img').currentSrc.endsWith('.webp'));
  await missingOriginal;
  assert.equal(await page.locator('.channel-photo-status').textContent(),'','successful fallback shows the photo without a status message');
  await page.screenshot({path:`${output}/album-${width}.png`});
  await page.keyboard.press('ArrowLeft');assert.equal(await page.locator('.channel-photo-count').textContent(),'1 / 2');
  if(width===1440){
    const dialog=page.getByRole('dialog',{name:'채널 사진 앨범'});
    for(const [key,count] of [['ArrowLeft','1 / 2'],['ArrowRight','2 / 2'],['ArrowRight','2 / 2'],['ArrowLeft','1 / 2']]){
      await page.keyboard.press(key);
      assert.equal(await dialog.locator('.channel-photo-count').textContent(),count);
      assert.equal(await dialog.evaluate(el=>getComputedStyle(el).outlineStyle),'none','arrow navigation must not outline the whole album');
    }
    // Slide "가" (user choice, 2026-12-08): the old photo leaves as a hidden copy under the glass arrows while
    // the next one comes in; the key presses its arrow like a click; nothing is left once the slide ends.
    const slide=await dialog.evaluate(el=>{
      el.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));
      const ghost=el.querySelector('.channel-photo-stage>.channel-photo-ghost'),next=el.querySelector('[data-photo-action="next"]');
      return {ghost:ghost?.getAttribute('aria-hidden'),moving:el.querySelector('.channel-photo-image').getAnimations().length,
        arrowsAbove:+getComputedStyle(next).zIndex>+getComputedStyle(ghost).zIndex,pressed:next.classList.contains('channel-photo-pressed')};
    });
    assert.deepEqual(slide,{ghost:'true',moving:1,arrowsAbove:true,pressed:true});
    // The pressed look matches the other glass controls (the last photo's arrow is disabled, so read it on ×).
    assert.equal(await dialog.locator('[data-photo-action="close"]').evaluate(button=>{
      button.style.transition='none';button.classList.add('channel-photo-pressed');
      const transform=getComputedStyle(button).transform;button.classList.remove('channel-photo-pressed');button.style.transition='';return transform;
    }),'matrix(1.04, 0, 0, 0.88, 0, 0)');
    await page.waitForFunction(()=>!document.querySelector('.channel-photo-ghost,.channel-photo-pressed')&&!document.querySelector('.channel-photo-image').getAnimations().length);
    assert.equal(await dialog.locator('.channel-photo-count').textContent(),'2 / 2');
    await page.keyboard.press('ArrowLeft');
    await page.waitForFunction(()=>!document.querySelector('.channel-photo-ghost'));
    assert.equal(await dialog.locator('.channel-photo-count').textContent(),'1 / 2');
    await page.keyboard.press('Tab');
    assert.ok(await dialog.evaluate(el=>{
      const button=document.activeElement;
      return el.contains(button)&&button.matches('button:focus-visible')&&getComputedStyle(button).outlineStyle!=='none';
    }),'Tab keeps a visible keyboard focus indicator on the active button');
    // Full screen on PC (user choice "나", 2026-12-07): the album fills the window, dots mark the photo; a click on
    // the photo or a drag keeps it open, a click beside the photo closes it.
    assert.deepEqual(await dialog.evaluate(el=>{const r=el.getBoundingClientRect();return [r.x,r.y,r.width,r.height];}),[0,0,1440,900],'the album covers the whole window, scrollbar gutter included');
    assert.deepEqual(await dialog.locator('.channel-photo-dots i').evaluateAll(es=>es.map(e=>e.classList.contains('current'))),[true,false]);
    // Title, close and arrows are 48px, 28px in from both edges, with icons centred in any font (2026-12-07).
    // Measured at rest: hovering an arrow swells it slightly (2026-12-08), so the pointer rests on the photo.
    await page.mouse.move(720,450);
    await page.waitForFunction(()=>![...document.querySelectorAll('.channel-photo-dialog .btn')].some(button=>button.getAnimations().length));
    const edges=await dialog.evaluate(el=>{
      const box=e=>e.getBoundingClientRect(),[prev,next]=el.querySelectorAll('.channel-photo-stage .btn'),close=el.querySelector('[data-photo-action="close"]'),save=el.querySelector('[data-photo-action="download"]');
      const offset=b=>{const a=box(b),i=box(b.querySelector('svg'));return Math.round(Math.abs(i.x+i.width/2-a.x-a.width/2)+Math.abs(i.y+i.height/2-a.y-a.height/2));};
      return {title:[box(el.querySelector('header>div')).left,box(el.querySelector('header>div')).height],close:[innerWidth-box(close).right,box(close).width,box(close).height],
        prev:[box(prev).left,box(prev).width],next:[innerWidth-box(next).right,box(next).width],save:[box(close).left-box(save).right,box(save).top-box(close).top,box(save).width,box(save).height],offsets:[save,close,prev,next].map(offset),
        glyphs:[...el.querySelectorAll('.channel-photo-glyph')].some(g=>g.checkVisibility()),edge:el.contains(document.elementFromPoint(innerWidth-2,innerHeight/2))};
    });
    assert.deepEqual(edges,{title:[28,48],close:[28,48,48],prev:[28,48],next:[28,48],save:[10,0,48,48],offsets:[0,0,0,0],glyphs:false,edge:true},'aligned 48px controls, centred icons, no page gutter over the right edge');
    assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).overflowY),'hidden','the page behind neither shows a scrollbar nor scrolls');
    await checkSaveMenu(page,dialog);
    await dialog.locator('.channel-photo-image img').click();
    assert.equal(await page.locator('.channel-photo-dialog').count(),1,'a click on the photo keeps the album');
    await page.mouse.move(300,450);await page.mouse.down();await page.mouse.move(180,452,{steps:4});await page.mouse.up();
    assert.equal(await page.locator('.channel-photo-dialog').count(),1,'a drag keeps the album');
    assert.equal(await dialog.locator('.channel-photo-count').textContent(),'2 / 2','a drag still turns the page');
    assert.deepEqual(await dialog.locator('.channel-photo-dots i').evaluateAll(es=>es.map(e=>e.classList.contains('current'))),[false,true]);
    await page.mouse.click(300,450);
    assert.equal(await page.locator('.channel-photo-dialog').count(),0,'a click beside the photo closes the album');
    await page.locator('[data-channel-photo-open="p1"]').click();await page.getByText('1 / 2',{exact:true}).waitFor();
  }
  if(width===390){
    const image=page.locator('.channel-photo-image');
    await image.dispatchEvent('pointerdown',{clientX:220,clientY:300});
    await image.dispatchEvent('pointerup',{clientX:80,clientY:300});
    assert.equal(await page.locator('.channel-photo-count').textContent(),'2 / 2');
    await page.keyboard.press('ArrowLeft');
    // Phones keep the card and its two save buttons: no full-screen dots, icons or round save button.
    assert.equal(await page.locator('.channel-photo-dialog').evaluate(el=>el.getBoundingClientRect().width<390),true);
    assert.equal(await page.locator('.channel-photo-dialog :is(.channel-photo-dots,.channel-photo-nav-icon,.channel-photo-download)').evaluateAll(es=>es.some(e=>e.checkVisibility())),false);
    assert.deepEqual(await page.locator('.channel-photo-dialog footer button').evaluateAll(es=>es.filter(e=>e.checkVisibility()).map(e=>e.innerText)),['이 사진 저장','앨범 전체 저장']);
  }
  const pcAlbum=width===1440,download=page.locator('[data-photo-action="download"]');
  if(pcAlbum)checkRim(await rim(download),48);
  if(pcAlbum)await download.evaluate(button=>{window.savePhases=[];new MutationObserver(()=>savePhases.push([button.dataset.downloadPhase||'',button.hasAttribute('data-download-unknown')?'?':button.style.getPropertyValue('--download-remaining')].join(':'))).observe(button,{attributes:true,attributeFilter:['data-download-phase','data-download-unknown','style']});});
  if(pcAlbum)await saveFromMenu(page,'이 사진만 저장');else await page.locator('[data-photo-action="save"]').click();
  await page.waitForFunction(()=>!state.postBulkSaving);await page.waitForTimeout(100);
  assert.equal(downloads.length,1);assert.equal(downloads[0].name,'260908_앨범 p1_01.svg');assert.ok(downloads[0].bytes.includes(Buffer.from('<svg')));
  const viewerNotice=page.locator('.channel-photo-dialog #saveResultModal.open #saveResultSummary');
  await viewerNotice.waitFor();
  assert.match(await viewerNotice.textContent(),/다운로드 요청 완료.*1장/);
  if(pcAlbum)await page.screenshot({path:`${output}/album-save-notice.png`});
  if(pcAlbum){
    // The result sits clear of the dots. A click beside the photo only clears it; the next one closes the album.
    // (Looked at once it has slid up: on a slow machine its 0.26s are not over yet.)
    await page.waitForFunction(()=>!document.querySelector('#saveResultModal').getAnimations().length);
    const clear=await page.evaluate(()=>document.querySelector('.channel-photo-dialog footer').getBoundingClientRect().top-document.querySelector('#saveResultModal .save-result-card').getBoundingClientRect().bottom);
    assert.ok(clear>=8,`the save result covers the dots: ${clear}`);
    await page.mouse.click(300,450);
    assert.equal(await page.locator('.channel-photo-dialog').count(),1,'the click that clears the save result keeps the album (user report 2026-12-28)');
    await page.waitForFunction(()=>document.querySelector('#saveResultModal').hidden);
    await page.waitForFunction(()=>!document.querySelector('[data-photo-action="download"]').dataset.downloadPhase);
    await page.evaluate(()=>savePhases.length=0);await saveFromMenu(page,'앨범 전체 저장');
  }else await page.locator('[data-photo-action="all"]').click();
  await page.waitForFunction(()=>!state.postBulkSaving);await page.waitForTimeout(100);
  assert.equal(downloads.length,3);assert.equal(downloads[2].name,'260908_앨범 p1_02.svg');
  assert.match(await viewerNotice.textContent(),/다운로드 요청 완료.*2장/);
  if(pcAlbum){
    // The ring spins until the first photo is there, fills with each one, then a ✓ shows and the arrow returns.
    const phases=await page.evaluate(()=>savePhases);
    for(const phase of ['active:?','active:50','active:0'])assert.ok(phases.includes(phase),phase+' in '+phases.join(' '));
    assert.deepEqual(await download.evaluate(el=>[el.dataset.downloadPhase,...['check','arrow'].map(k=>el.querySelector('.download-feedback-'+k).checkVisibility())]),['handed-off',true,false]);
    await page.waitForFunction(()=>{const el=document.querySelector('[data-photo-action="download"]');return !el.dataset.downloadPhase&&el.querySelector('.download-feedback-arrow').checkVisibility();},null,{timeout:3000});
    assert.deepEqual(await download.evaluate(el=>[el.disabled,el.getAttribute('aria-label'),el.title]),[false,'저장','저장']);
    await page.keyboard.press('ArrowRight');assert.equal(await page.locator('.channel-photo-count').textContent(),'2 / 2','the arrow keys work on after a save');
  }
  await page.keyboard.press('Escape');assert.equal(await page.locator('.channel-photo-dialog').count(),0);
  await page.evaluate(()=>{const post=channelVideoPage().posts[0];state.postSelected.add(downloadSelectionKey('channel-image',post));syncDownloadSelection();});
  await page.locator('[data-channel-photo-open="p1"]').click();await page.getByText('1 / 2',{exact:true}).waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(()=>state.postSelected.size),1,'closing album must preserve selection');
  await page.locator('[data-channel-photo-open="p1"]').click();await page.getByText('1 / 2',{exact:true}).waitFor();
  await page.mouse.click(3,3);
  assert.equal(await page.locator('.channel-photo-dialog').count(),0,'outside click closes album');
  // Selection and bulk save use an image-only scope; video IDs cannot collide.
  await page.evaluate(()=>selectAllMedia());
  assert.equal(await page.evaluate(()=>downloadSelectionScope().kind),'channel-image');
  assert.equal(await page.evaluate(()=>downloadSelectionScope().items.filter(p=>state.postSelected.has(downloadSelectionKey('channel-image',p))).length),2);
  await page.evaluate(()=>saveSelectedPosts());await page.waitForFunction(()=>!state.postBulkSaving);await page.waitForTimeout(100);
  assert.equal(downloads.length,7);assert.match(await page.locator('body > #saveResultModal.open #saveResultSummary').textContent(),/다운로드 요청 완료.*4장/);
  assert.deepEqual(alerts,[],'single, album and selected photo downloads never show a browser alert');
  await page.locator('[data-channel-content-menu]').click();
  // PC: a click outside the save notice closes it and still opens the menu; phones keep the notice.
  assert.equal(await page.locator('body > #saveResultModal.open').count(),width===1440?0:1);
  await page.locator('[data-morph-value="video"]').click();
  assert.equal(await page.locator('.channel-photo-card').count(),0);
  assert.ok(await page.locator('[data-channel-video-play="v"]').count());
  assert.equal(await page.evaluate(()=>downloadSelectionScope().items.filter(p=>state.postSelected.has(downloadSelectionKey('channel',p))).length),0);
  await page.locator('[data-channel-content-menu]').click();await page.locator('[data-morph-value="image"]').click();
  deny=true;await page.locator('[data-channel-photo-open="p1"]').click();
  await page.locator('[data-photo-action="retry"]:not([hidden])').waitFor();assert.equal(await page.locator(`[data-photo-action="${pcAlbum?'download':'save'}"]`).isDisabled(),true);
  deny=false;await page.locator('[data-photo-action="retry"]').click();await page.getByText('1 / 2',{exact:true}).waitFor();
  // Navigation invalidates a pending album and closes its modal.
  await page.evaluate(()=>setLiveCenterMode('replay'));await page.waitForFunction(()=>!document.querySelector('.channel-photo-dialog'));
  await page.evaluate(()=>setLiveCenterMode('channel'));
  delay=200;const switching=page.evaluate(()=>loadChannelVideos({refresh:true}));await page.waitForTimeout(30);
  await page.evaluate(()=>selectChannelMediaType('video'));await switching;
  assert.equal(await page.evaluate(()=>channelVideoState.mediaType),'video');
  assert.equal(await page.locator('.channel-photo-card').count(),0);
  if(width===1440)await checkArtistMedia(page);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);
  await context.close();console.log('Channel photo albums passed',width);
 }
 for(const glass of [false,true])await checkAlbumSizes(browser,server.url,glass);
 }finally{await browser.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
