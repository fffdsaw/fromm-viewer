'use strict';
// PC 크게 보기 (js/web-lightbox-browse.js): ‹ › and ←/→ through the loaded chat media, the 필터 menu (kinds kept per
// account), the voice card, Shift+←/→ seeking, saving the item in view with the round 저장 (folder with
// existing-file skip, and plain download), photo zoom, 대화에서 보기 keeping the search, the chat ↓ following the
// folder save, and the unchanged phone lightbox.
// Moving between photos (2026-12-09, range widened 2026-12-10): originals around are prepared ahead and reused, a prepared photo
// slides in with the old one, and one still loading fades in where it rests instead of popping in mid-slide.
// Synthetic messages, photos, a synthetic WAV and the repository's synthetic clip only.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {serve,open}=require('./helpers/phase3-fixture.cjs'),{rim,checkRim}=require('./helpers/save-rim.cjs');
const out=process.env.LIGHTBOX_BROWSE_DIR;
const clip=fs.readFileSync(path.join(__dirname,'fixtures/rich-card.mp4'));
// 4 s of a tone whose loudness rises and falls, so the real waveform has a shape.
const wav=(()=>{const n=8000*4,b=Buffer.alloc(44+n*2);b.write('RIFF',0);b.writeUInt32LE(36+n*2,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(8000,24);b.writeUInt32LE(16000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(n*2,40);for(let i=0;i<n;i++)b.writeInt16LE(Math.round(Math.sin(i/8)*9000*Math.abs(Math.sin(i/2600))),44+i*2);return b;})();
// Synthetic PNG photos (saving names them .png, which the existing-file check recognizes).
const crcTable=Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
const crc=buf=>{let c=0xffffffff;for(const b of buf)c=crcTable[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;};
const chunk=(type,data)=>{const head=Buffer.alloc(8),tail=Buffer.alloc(4),body=Buffer.concat([Buffer.from(type),data]);head.writeUInt32BE(data.length,0);head.write(type,4);tail.writeUInt32BE(crc(body),0);return Buffer.concat([head,data,tail]);};
function png(w,h,[r,g,b]){
 const raw=Buffer.alloc((w*3+1)*h);
 for(let y=0;y<h;y++){const o=y*(w*3+1),k=1-y/h*.45;for(let x=0;x<w;x++){raw[o+1+x*3]=r*k;raw[o+2+x*3]=g*k;raw[o+3+x*3]=b*k;}}
 const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(w,0);ihdr.writeUInt32BE(h,4);ihdr[8]=8;ihdr[9]=2;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('IDAT',require('node:zlib').deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);
}
const photos=[png(1500,1000,[150,214,196]),png(900,1200,[150,186,226]),png(1500,1000,[236,188,150])];
const launchChannel=process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{};
async function shot(page,name){if(out){fs.mkdirSync(out,{recursive:true});await page.screenshot({path:path.join(out,name+'.png')});}}

// Byte ranges, so the players can seek as with the real media server.
function ranged(route,contentType,body){
 const range=/bytes=(\d+)-(\d*)/.exec(route.request().headers().range||''),start=range?+range[1]:0,end=range&&range[2]?Math.min(body.length-1,+range[2]):body.length-1;
 return route.fulfill({status:range?206:200,contentType,headers:{'access-control-allow-origin':'*','accept-ranges':'bytes',...(range?{'content-range':`bytes ${start}-${end}/${body.length}`}:{})},body:body.subarray(start,end+1)});
}
async function setup(browser,url,{width=1440,height=900,folder=true}={}){
 const opened=await open({newContext:async options=>{
  const context=await browser.newContext({...options,timezoneId:'Asia/Seoul'});
  await context.addInitScript(folder=>{
   if(!folder){delete window.showDirectoryPicker;return;}
   window.showDirectoryPicker=async()=>(await navigator.storage.getDirectory()).getDirectoryHandle('Lightbox-fixture',{create:true});
   FileSystemHandle.prototype.requestPermission=async()=>'granted';
  },folder);
  return context;
 }},url,{width,height});
 const {page}=opened;
 await page.route('**/*',route=>{
  let u=new URL(route.request().url());if(u.pathname==='/__fromm_proxy')u=new URL(u.searchParams.get('url'));
  if(u.hostname!=='fixture.test')return route.fallback();
  const m=/^\/photo-(\d)(?:-thumb)?\.png$/.exec(u.pathname);
  if(m)return route.fulfill({contentType:'image/png',headers:{'access-control-allow-origin':'*'},body:photos[+m[1]]});
  if(u.pathname==='/clip.mp4')return ranged(route,'video/mp4',clip);
  if(u.pathname.startsWith('/voice-'))return ranged(route,'audio/wav',wav);
  return route.fallback();
 });
 await page.evaluate(()=>{
  const t=Date.parse('2026-10-09T08:30:00+09:00'),M=(id,type,min,content,extra={})=>({messageId:id,type,userType:'star',content,createdAt:t+min*60000,...extra});
  state.messages=[M('m1','text',-30,'합성 인사'),M('p0','image',0,'https://fixture.test/photo-0.png',{thumbnail:'https://fixture.test/photo-0-thumb.png'}),
   M('e1','text',10,'',{emoticon:{id:'synthetic'},emoticonUrl:'https://fixture.test/photo-2.png'}),
   M('v1','video',32,'https://fixture.test/clip.mp4',{thumbnail:'https://fixture.test/photo-1-thumb.png'}),M('m2','text',60,'오늘도 좋은 하루'),
   M('s1','sound',165,'https://fixture.test/voice-1.wav'),M('p1','image',310,'https://fixture.test/photo-1.png',{thumbnail:'https://fixture.test/photo-1-thumb.png'}),
   M('s2','sound',411,'https://fixture.test/voice-2.wav'),M('m3','text',500,'좋은 밤 되세요'),M('p2','image',685,'https://fixture.test/photo-2.png',{thumbnail:'https://fixture.test/photo-2-thumb.png'})];
  state.chatMessages=state.messages;state.filter='all';render();scrollTo(0,0);
 });
 await page.waitForTimeout(300);
 return opened;
}
const debug=page=>page.evaluate(()=>FrommLightboxBrowse.debug());
const innerWidthOf=page=>page.viewportSize().width;
const caption=page=>page.locator('#lightboxCaption').textContent();
async function openPhoto(page,id){
 const img=page.locator(`#timeline [data-message-id="${id}"] .media-wrap img`);await img.scrollIntoViewIfNeeded();await img.dblclick();
 await page.waitForFunction(()=>{const i=document.querySelector('#lightboxImage');return document.querySelector('#imageLightbox.lightbox-browse.open')&&i.complete&&i.naturalWidth>0&&!i.hidden;});
}
// The notice card (its sheet lets clicks through) is what a click at its middle reaches.
const onTop=page=>page.locator('#saveResultModal .save-result-card').evaluate(card=>new Promise(resolve=>setTimeout(()=>{const r=card.getBoundingClientRect();resolve(!!document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.closest('#saveResultModal'));},400)));
const settle=page=>page.waitForFunction(()=>!document.querySelector('#imageLightbox .lbx-ghost'));
async function key(page,name){await page.keyboard.press(name);await settle(page);}
async function closeLightbox(page){await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('#imageLightbox.open'));}

(async()=>{const server=await serve(),browser=await chromium.launch({headless:true,...launchChannel});try{
 {
  // A click that clears the save result does only that: the enlarged photo, voice or video stays, and the next click
  // beside it closes as before (user report 2026-12-28). The view's buttons still work with that same click.
  const {page,context,errors}=await setup(browser,server.url);
  const shown=()=>page.evaluate(()=>[document.querySelector('#imageLightbox').classList.contains('open'),document.querySelector('#saveResultModal').classList.contains('open')]);
  for(const [id,x,y] of [['p0',120,300],['p0',720,430],['s1',120,300],['v1',720,430]]){
   await page.evaluate(id=>{FrommLightboxBrowse.open(state.messages.find(m=>m.messageId===id));},id);
   await page.locator('#imageLightbox.lightbox-browse.open').waitFor();await page.evaluate(()=>showSaveNotice('저장 완료 · 1개'));
   await page.locator('#saveResultModal.open').waitFor();
   await page.mouse.click(x,y);assert.deepEqual(await shown(),[true,false],`${id} at ${x},${y}: only the save result goes`);
   if(id!=='v1'){await page.mouse.click(120,300);assert.deepEqual(await shown(),[false,false],`${id}: the next click closes`);}
   else await closeLightbox(page);
  }
  await openPhoto(page,'p0');await page.evaluate(()=>showSaveNotice('저장 완료 · 1개'));await page.locator('#saveResultModal.open').waitFor();
  await page.locator('[data-lbx="next"]').click();await settle(page);
  assert.equal((await debug(page)).index,1);assert.deepEqual(await shown(),[true,false]);
  assert.deepEqual(errors,[]);await context.close();
  console.log('1440: a click that clears the save result keeps the enlarged view PASS');
 }
 {
  const {page,context,errors}=await setup(browser,server.url);
  const scope=await page.evaluate(()=>'fromm.lightboxKinds.v1:'+currentAccountScope());
  await page.evaluate(()=>{state.selected=new Set(['synthetic-selected']);});

  // Voice entries: on PC the bubble's small waveform opens the voice; it stays decorative otherwise.
  const entries=page.locator('#timeline .chat-sound-bubble .chat-audio-waveform.lightbox-entry');
  assert.equal(await entries.count(),2);
  assert.equal(await entries.first().getAttribute('role'),'button');assert.equal(await entries.first().getAttribute('aria-label'),'음성 크게 보기');
  assert.equal(await entries.first().getAttribute('aria-hidden'),null);

  // Navigation in conversation order, skipping text and emoticons, with no wrap at the ends.
  await openPhoto(page,'p0');
  const {prepared,...opened}=await debug(page);assert.equal(typeof prepared,'number');
  assert.deepEqual(opened,{index:0,total:6,kind:'image',chips:true,kinds:{image:true,video:true,sound:true},zoom:1,shape:''});
  assert.equal(await caption(page),'테스트 아티스트 · 2026-10-09 08:30 · 1 / 6');
  assert.equal(await page.locator('[data-lbx="prev"]').isDisabled(),true);assert.equal(await page.locator('[data-lbx="next"]').isDisabled(),false);
  assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).scrollbarGutter),'auto','the page gutter does not show beside the dark view');
  await key(page,'ArrowLeft');assert.equal((await debug(page)).index,0,'no wrap before the first item');
  await shot(page,'1440-photo');
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.locator('#imageLightbox .lbx-ghost').count(),1,'the previous photo slides out');
  await settle(page);
  assert.equal((await debug(page)).kind,'video');assert.equal(await caption(page),'테스트 아티스트 · 2026-10-09 09:02 · 2 / 6');

  // Shift+←/→ seek 5 s; the item stays.
  await page.waitForFunction(()=>document.querySelector('#lightboxVideo').readyState>=1);
  await page.evaluate(()=>{const v=document.querySelector('#lightboxVideo');v.pause();v.currentTime=1;});
  await page.keyboard.press('Shift+ArrowRight');
  assert.ok(Math.abs(await page.evaluate(()=>document.querySelector('#lightboxVideo').currentTime)-6)<0.3);
  await page.keyboard.press('Shift+ArrowLeft');
  assert.ok(Math.abs(await page.evaluate(()=>document.querySelector('#lightboxVideo').currentTime)-1)<0.3);
  assert.equal((await debug(page)).index,1);
  // A focused range input keeps its own arrow keys.
  const range=page.locator('#imageLightbox input.mvc-seek[type="range"]');
  await range.focus();await page.keyboard.press('ArrowRight');assert.equal((await debug(page)).index,1,'the seek bar keeps ←/→');
  await page.evaluate(()=>document.activeElement.blur());

  // ‹ › buttons; the video stops when the voice comes in.
  await page.locator('[data-lbx="next"]').click();await settle(page);
  assert.equal((await debug(page)).kind,'sound');assert.equal(await caption(page),'테스트 아티스트 · 2026-10-09 11:15 · 3 / 6');
  assert.equal(await page.evaluate(()=>{const v=document.querySelector('#lightboxVideo');return v.paused||!v.currentSrc;}),true,'the previous video stopped');

  // Voice card: name, date and time, real waveform from the same file, play, seek by click, Shift seek.
  await page.waitForFunction(()=>FrommLightboxBrowse.debug().shape==='real');
  assert.equal(await page.locator('.lbx-sound-name').textContent(),'테스트 아티스트');
  assert.equal(await page.locator('.lbx-sound-when').textContent(),'2026-10-09 11:15');
  const heights=await page.locator('.lbx-wave-row:not(.lbx-wave-fill) i').evaluateAll(bars=>bars.map(b=>parseFloat(b.style.getPropertyValue('--h'))));
  assert.equal(heights.length,48);assert.ok(Math.max(...heights)-Math.min(...heights)>40,'bars follow the sound: '+heights.join(','));
  await page.locator('.lbx-sound-play').click();
  await page.waitForFunction(()=>parseFloat(document.querySelector('.lbx-wave').style.getPropertyValue('--p'))>5);
  assert.equal(await page.locator('.lbx-sound-play').getAttribute('aria-label'),'음성 일시정지');
  assert.equal(await page.locator('[data-lbx-time="total"]').textContent(),'0:04');
  await shot(page,'1440-voice');
  const wave=await page.locator('.lbx-wave').boundingBox();
  await page.mouse.click(wave.x+wave.width*.75,wave.y+wave.height/2);
  assert.ok(Math.abs(await page.evaluate(()=>document.querySelector('.lbx-sound audio').currentTime)-3)<0.4,'click on the waveform seeks');
  await page.locator('.lbx-sound-play').focus();
  await page.keyboard.press('Shift+ArrowLeft');
  assert.ok(await page.evaluate(()=>document.querySelector('.lbx-sound audio').currentTime)<0.5,'Shift+← seeks back 5 s');
  await page.evaluate(()=>document.activeElement.blur());
  // Leaving the voice card: its copy floats above the layout, so the photo coming in is never pushed aside and
  // does not jump back when the copy goes (user report 2026-12-09). Its place without the slide's own shift is fixed.
  await page.evaluate(()=>{window.__shift=[];const img=document.querySelector('#lightboxImage');
   const frame=()=>{if(document.querySelector('#imageLightbox').dataset.lbxShows==='image'&&!img.hidden){const ghost=document.querySelector('#imageLightbox .lbx-ghost'),m=new DOMMatrixReadOnly(getComputedStyle(img).transform);window.__shift.push({left:img.getBoundingClientRect().left-m.m41,ghost:ghost?getComputedStyle(ghost).position:''});}window.__shiftFrame=requestAnimationFrame(frame);};frame();});
  await key(page,'ArrowRight');
  const shift=await page.evaluate(()=>{cancelAnimationFrame(window.__shiftFrame);return {frames:window.__shift,rest:document.querySelector('#lightboxImage').getBoundingClientRect().left};});
  assert.ok(shift.frames.some(f=>f.ghost),'the voice card left as a copy');
  assert.ok(shift.frames.every(f=>Math.abs(f.left-shift.rest)<1&&(!f.ghost||f.ghost==='fixed')),'the photo is never pushed aside: '+JSON.stringify(shift.frames.find(f=>Math.abs(f.left-shift.rest)>=1||f.ghost&&f.ghost!=='fixed')));
  assert.equal(await page.evaluate(()=>{const a=document.querySelector('.lbx-sound audio');return a.paused&&!a.getAttribute('src');}),true,'the voice stops on move');
  for(let i=0;i<5;i++)await key(page,'ArrowRight');
  assert.deepEqual([(await debug(page)).index,await page.locator('[data-lbx="next"]').isDisabled()],[5,true],'no wrap after the last item');

  // Kind filter (필터, choice 나안): one capsule opens the Channel-style glass menu; its rows tick on and off and
  // the menu stays open while ticking. Kept per account, one stays on, turning off the kind in view moves on.
  const filter=page.locator('[data-lbx="filter"]'),menu=page.locator('.morph-menu-content.morph-menu-lbx');
  const row=kind=>menu.locator(`[data-morph-value="${kind}"]`);
  const ticks=()=>menu.locator('button').evaluateAll(b=>b.map(x=>[x.textContent,x.getAttribute('role'),x.getAttribute('aria-checked')]));
  const capsule=()=>filter.evaluate(b=>{const r=b.getBoundingClientRect();return {text:b.textContent,width:Math.round(r.width),height:r.height,top:r.top,rim:!!b.querySelector(':scope>.glass-edge-light'),blur:getComputedStyle(b).backdropFilter,dot:new DOMMatrixReadOnly(getComputedStyle(b.querySelector('.lbx-filter-dot')).transform).a,label:b.getAttribute('aria-label')};});
  await page.mouse.move(720,450);await page.waitForTimeout(400); // off the hover swell
  const plain=await capsule();
  assert.ok(plain.text==='필터'&&plain.height===40&&plain.top===22&&plain.rim&&/blur/.test(plain.blur)&&plain.dot===0&&plain.label==='필터: 모두 보기',JSON.stringify(plain));
  await filter.click();await menu.waitFor();await page.waitForFunction(()=>document.querySelector('.morph-menu-content.morph-menu-lbx')?.classList.contains('is-open'));
  assert.equal(await filter.getAttribute('aria-expanded'),'true');
  assert.deepEqual(await ticks(),[['사진','menuitemcheckbox','true'],['영상','menuitemcheckbox','true'],['음성','menuitemcheckbox','true']]);
  await page.waitForTimeout(400);await shot(page,'1440-filter-open');
  await row('sound').click();
  assert.deepEqual(await page.evaluate(()=>{const {shape,prepared,...rest}=FrommLightboxBrowse.debug();return rest;}),{index:3,total:4,kind:'image',chips:true,kinds:{image:true,video:true,sound:false},zoom:1});
  assert.equal(await caption(page),'테스트 아티스트 · 2026-10-09 19:55 · 4 / 4');
  assert.deepEqual(JSON.parse(await page.evaluate(k=>localStorage.getItem(k),scope)),{image:true,video:true,sound:false});
  assert.equal(await menu.evaluate(m=>m.classList.contains('is-open')),true,'the menu stays open while ticking');
  // The ✓ draws itself out of an unticked row and stays drawn in the others.
  await page.waitForFunction(()=>[...document.querySelectorAll('.morph-menu-lbx .morph-check path')].every(p=>!p.getAnimations().length));
  assert.deepEqual(await menu.locator('.morph-check path').evaluateAll(p=>p.map(x=>parseFloat(getComputedStyle(x).strokeDashoffset))),[0,0,1]);
  assert.deepEqual((await ticks()).map(t=>t[2]),['true','true','false']);
  await row('image').click();await settle(page);
  assert.deepEqual([(await debug(page)).kind,(await debug(page)).total],['video',1],'no next item: the previous one');
  // The last kind on cannot be turned off: its row shakes and the note says why.
  await row('video').click();
  assert.equal(await page.locator('.lbx-note').textContent(),'하나는 켜 두어야 해요');assert.equal((await debug(page)).kinds.video,true);
  assert.equal(await row('video').evaluate(b=>b.classList.contains('morph-refused')&&b.getAttribute('aria-checked')),'true');
  await row('image').click();
  assert.ok(await row('image').evaluate(b=>b.querySelector('.morph-check path').getAnimations().some(a=>a.transitionProperty==='stroke-dashoffset')),'the ✓ draws itself in');
  assert.deepEqual((await ticks()).map(t=>t[2]),['true','true','false']);
  // The capsule never changes width; a dot tells that some kind is off.
  const filtered=await capsule();
  assert.ok(filtered.width===plain.width&&filtered.text==='필터'&&filtered.label==='필터: 사진·영상만 보기',JSON.stringify(filtered));
  await page.waitForFunction(()=>new DOMMatrixReadOnly(getComputedStyle(document.querySelector('.lbx-filter-dot')).transform).a===1);
  // Esc folds only the menu; a click outside folds it without closing the view; the trigger opens and folds it.
  await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('.morph-menu-content.morph-menu-lbx.is-open'));
  assert.equal(await page.locator('#imageLightbox.open').count(),1,'Esc folds the menu, not the view');
  await page.waitForFunction(()=>!document.querySelector('.morph-menu-content.morph-menu-lbx'));
  await filter.click();await page.waitForFunction(()=>document.querySelector('.morph-menu-content.morph-menu-lbx')?.classList.contains('is-open'));
  await page.mouse.click(720,450);await page.waitForFunction(()=>!document.querySelector('.morph-menu-content.morph-menu-lbx.is-open'));
  assert.equal(await page.locator('#imageLightbox.open').count(),1,'a click outside folds the menu, not the view');
  await page.waitForFunction(()=>!document.querySelector('.morph-menu-content.morph-menu-lbx'));
  await filter.click();await page.waitForFunction(()=>document.querySelector('.morph-menu-content.morph-menu-lbx')?.classList.contains('is-open'));
  await filter.click();await page.waitForFunction(()=>!document.querySelector('.morph-menu-content.morph-menu-lbx.is-open'));
  assert.equal(await filter.getAttribute('aria-expanded'),'false');
  // The top row is 40px high, on one middle line.
  await page.mouse.move(720,450);await page.waitForFunction(()=>!document.querySelector('[data-lbx="filter"]').getAnimations().length);await page.waitForTimeout(250); // off the hover swell
  const tops=await page.evaluate(()=>['[data-lbx="filter"]','[data-lbx="goto"]','[data-lbx="save"]','#lightboxClose'].map(s=>{const r=document.querySelector(s).getBoundingClientRect();return [Math.round(r.height),Math.round(r.top+r.height/2)];}));
  assert.deepEqual(tops,[[40,42],[40,42],[40,42],[40,42]]);
  await closeLightbox(page);
  assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).scrollbarGutter),'stable');
  await openPhoto(page,'p0');assert.equal((await debug(page)).total,4,'the kinds come back from storage');
  await closeLightbox(page);
  // Opening a voice while voices are off turns them back on.
  const entry=page.locator('#timeline [data-message-id="s1"] .chat-audio-waveform');await entry.scrollIntoViewIfNeeded();await entry.click();
  await page.waitForFunction(()=>FrommLightboxBrowse.debug()?.kind==='sound');
  assert.deepEqual((await debug(page)).kinds,{image:true,video:true,sound:true});assert.equal((await debug(page)).index,2);
  await closeLightbox(page);

  // Zoom: wheel, buttons, drag without closing, reset on move.
  await openPhoto(page,'p0');
  const img=await page.locator('#lightboxImage').boundingBox();
  await page.mouse.move(img.x+img.width*.7,img.y+img.height*.4);await page.mouse.wheel(0,-300);
  await page.waitForFunction(()=>FrommLightboxBrowse.debug().zoom>1.2);
  assert.notEqual(await page.locator('.lbx-zoom output').textContent(),'100%');
  for(let i=0;i<6&&!await page.locator('[data-lbx="zoom-in"]').isDisabled();i++)await page.locator('[data-lbx="zoom-in"]').click();
  assert.equal((await debug(page)).zoom,4);assert.equal(await page.locator('.lbx-zoom output').textContent(),'400%');assert.equal(await page.locator('[data-lbx="zoom-in"]').isDisabled(),true);
  const before=await page.locator('#lightboxImage').evaluate(e=>e.style.transform);
  await page.mouse.move(img.x+img.width/2,img.y+img.height/2);await page.mouse.down();await page.mouse.move(img.x+img.width/2+140,img.y+img.height/2+70,{steps:6});await page.mouse.up();
  assert.notEqual(await page.locator('#lightboxImage').evaluate(e=>e.style.transform),before,'drag pans');
  assert.equal(await page.locator('#imageLightbox.open').count(),1,'a click ending a drag does not close');
  await page.locator('#lightboxImage').click();assert.equal(await page.locator('#imageLightbox.open').count(),1,'a click on the zoomed photo does not close');
  await shot(page,'1440-zoom');
  await key(page,'ArrowRight');await key(page,'ArrowLeft');
  assert.equal((await debug(page)).zoom,1);assert.equal(await page.locator('.lbx-zoom output').textContent(),'100%');assert.equal(await page.locator('#lightboxImage').evaluate(e=>e.style.transform),'');

  // Save into the folder: the bulk save's rules for the item in view only; the second time it is skipped.
  // 저장 (choice 나) is a round 40px button: arrow → ring → a ✓ that stays for the saved item; its size never changes.
  await page.locator('[data-lbx="next"]').click();await settle(page);await page.locator('[data-lbx="next"]').click();await settle(page);await page.locator('[data-lbx="next"]').click();await settle(page);
  assert.equal((await debug(page)).index,3);
  const save=page.locator('[data-lbx="save"]'),sheet=page.locator('#saveResultModal'),ask=page.locator('#saveFolderAskDialog');
  async function saved(){
   await save.click();
   await page.waitForFunction(()=>document.querySelector('#saveFolderAskDialog')?.open||!document.querySelector('#saveResultModal').hidden);
   if(await ask.isVisible()){await ask.locator('[name="saveAskChoice"][value="recommended"]').check();await ask.locator('.save-ask-confirm').click();}
   await sheet.waitFor();
   assert.equal(await onTop(page),true,'the save notice shows above the dark view');
   // PC notice (choice 가): a glass close mark, and 폴더 열기 as plain text apart from the folder line; it opens the
   // file window at the folder that holds the file.
   const look=await page.evaluate(()=>{const more=document.querySelector('#saveResultFileMore').getBoundingClientRect(),open=document.querySelector('#saveResultOpenFolder'),o=open.getBoundingClientRect(),cs=getComputedStyle(open),close=document.querySelector('#saveResultClose');
    return {shown:!open.hidden&&o.width>0,gap:o.left-more.right,border:cs.borderTopWidth,background:cs.backgroundColor,closeRim:!!close.querySelector(':scope>.glass-edge-light'),closeBlur:getComputedStyle(close).backdropFilter};});
   assert.ok(look.shown&&look.gap>=16&&look.border==='0px'&&look.background==='rgba(0, 0, 0, 0)'&&look.closeRim&&/blur/.test(look.closeBlur),JSON.stringify(look));
   await page.locator('#saveResultOpenFolder').click();await page.waitForFunction(()=>window.__startIn);
   // A file found already saved is named without its extension in the notice.
   assert.equal(await page.evaluate(async()=>{const name=document.querySelector('#saveResultFileName').textContent;for await(const entry of window.__startIn.keys())if(entry===name||entry.startsWith(name+'.'))return true;return false;}),true,'the file window starts in the folder that holds the file');
   await page.evaluate(()=>{window.__startIn=null;});
   const text=await sheet.textContent();await shot(page,'1440-saved');
   await page.locator('#saveResultClose').click();await sheet.waitFor({state:'hidden'});
   return text;
  }
  // The Windows file window cannot be driven here: record where it would start, then cancel as a person would.
  await page.evaluate(()=>{window.showOpenFilePicker=async options=>{window.__startIn=options.startIn;throw new DOMException('closed','AbortError');};});
  const look=()=>save.evaluate(b=>{const r=b.getBoundingClientRect(),shown=s=>getComputedStyle(b.querySelector(s)).display!=='none';return {size:[Math.round(r.width),Math.round(r.height)],arrow:shown('.download-feedback-arrow'),check:shown('.download-feedback-check'),label:b.getAttribute('aria-label')};});
  assert.deepEqual(await look(),{size:[40,40],arrow:true,check:false,label:'저장'});
  checkRim(await rim(save),40);
  // The ring shows while the file is written.
  await page.evaluate(()=>{window.__phases=[];new MutationObserver(()=>window.__phases.push(document.querySelector('[data-lbx="save"]').dataset.downloadPhase||'')).observe(document.querySelector('[data-lbx="save"]'),{attributes:true,attributeFilter:['data-download-phase']});});
  let text=await saved();
  assert.ok(await page.evaluate(()=>window.__phases.includes('active')),'the ring showed: '+await page.evaluate(()=>window.__phases.join()));
  assert.deepEqual(await look(),{size:[40,40],arrow:false,check:true,label:'저장됨'});assert.equal(await page.locator('#imageLightbox.open').count(),1);
  const files=()=>page.evaluate(async()=>{const out=[];async function walk(dir,prefix){for await(const [name,handle] of dir.entries()){if(handle.kind==='directory')await walk(handle,prefix+name+'/');else out.push(prefix+name);}}await walk(await navigator.storage.getDirectory(),'');return out.sort();});
  let stored=await files();assert.equal(stored.length,1,stored.join());assert.match(stored[0],/^Lightbox-fixture\//);
  assert.deepEqual(await page.evaluate(()=>[...state.selected]),['synthetic-selected'],'the selection is untouched');
  await key(page,'ArrowLeft');assert.equal(await save.getAttribute('aria-label'),'저장');await key(page,'ArrowRight');assert.equal(await save.getAttribute('aria-label'),'저장됨');
  await closeLightbox(page);await openPhoto(page,'p1');
  text=await saved();assert.match(text,/새 파일 없음 · 기존 파일 1개는 이미 저장되어 있습니다/);assert.equal((await look()).label,'저장됨');
  assert.deepEqual(await files(),stored,'nothing written twice');
  await closeLightbox(page);

  // 대화에서 보기 keeps the search word and its match.
  await page.evaluate(()=>{const input=document.querySelector('#chatSearchInput');input.value='좋은';input.dispatchEvent(new Event('input',{bubbles:true}));});
  await page.waitForFunction(()=>state.chatQuery==='좋은');
  await page.waitForTimeout(300);
  const match=await page.evaluate(()=>state.chatMatchKey);
  await openPhoto(page,'p0');await page.locator('[data-lbx="goto"]').click();
  await page.waitForFunction(()=>!document.querySelector('#imageLightbox.open')&&document.querySelector('.msg[data-message-id="p0"]')?.classList.contains('reply-target-flash'));
  assert.deepEqual(await page.evaluate(()=>[state.chatQuery,document.querySelector('#chatSearchInput').value,state.chatMatchKey,state.filter]),['좋은','좋은',match,'all']);
  await page.evaluate(()=>{const input=document.querySelector('#chatSearchInput');input.value='';input.dispatchEvent(new Event('input',{bubbles:true}));});

  // Kinds show only in 전체 대화 and 미디어; the voice tab's card icon opens the voice.
  await page.evaluate(()=>setFilter('image'));await page.waitForTimeout(300);
  await page.locator('.gallery-image').first().dblclick();await page.waitForFunction(()=>FrommLightboxBrowse.debug()?.kind==='image');
  assert.deepEqual([(await debug(page)).chips,(await debug(page)).total,await page.locator('[data-lbx="filter"]').isVisible()],[false,3,false]);
  await closeLightbox(page);
  await page.evaluate(()=>setFilter('media'));await page.waitForTimeout(300);
  await page.locator('.gallery-image').first().dblclick();await page.waitForFunction(()=>FrommLightboxBrowse.debug());
  assert.deepEqual([(await debug(page)).chips,(await debug(page)).total,await page.locator('[data-lbx="filter"]').isVisible()],[true,6,true]);
  await closeLightbox(page);
  await page.evaluate(()=>setFilter('sound'));await page.waitForTimeout(300);
  const icon=page.locator('.media-card .audio-icon.lightbox-entry');assert.equal(await icon.count(),2);
  await icon.first().click();await page.waitForFunction(()=>FrommLightboxBrowse.debug()?.kind==='sound');
  assert.deepEqual([(await debug(page)).chips,(await debug(page)).total],[false,2]);
  await closeLightbox(page);
  assert.deepEqual(errors,[]);await context.close();
  console.log('1440: order/no wrap/slide, Shift seek, voice card real shape/play/seek, kinds per account, zoom, folder save + skip, 대화에서 보기, tab chips PASS');
 }
 {
  // Moving between photos: prepared ahead and reused; slide only once the new photo can be drawn.
  // The photos tab lists p2, p1, p0; p0's original answers only when released.
  const {page,context,errors}=await setup(browser,server.url);
  const originals={},gate={};let release;gate.wait=new Promise(resolve=>release=resolve);
  await page.route('**/*',async route=>{
   let u=new URL(route.request().url());if(u.pathname==='/__fromm_proxy')u=new URL(u.searchParams.get('url'));
   const m=u.hostname==='fixture.test'&&/^\/photo-(\d)\.png$/.exec(u.pathname);if(!m)return route.fallback();
   originals[m[1]]=(originals[m[1]]||0)+1;
   if(m[1]==='0')await gate.wait; // the oldest photo answers late
   return route.fallback();
  });
  // Every frame from the next key on: is the photo drawn, where, how opaque, and is the leaving copy still there. (Started
  // at once, a slow runner put the photo before the key in the list too.)
  const record=()=>page.evaluate(()=>{
   window.__frames=[];const img=document.querySelector('#lightboxImage');
   const frame=()=>{const ghost=document.querySelector('#imageLightbox .lbx-ghost'),r=img.getBoundingClientRect();
    window.__frames.push({shown:!img.hidden&&r.width>0,left:r.left,opacity:+getComputedStyle(img).opacity,ghost:!!ghost,caption:document.querySelector('#lightboxCaption').textContent});
    window.__frame=requestAnimationFrame(frame);};
   cancelAnimationFrame(window.__frame);addEventListener('keydown',()=>{window.__frame=requestAnimationFrame(frame);},{capture:true,once:true});
  });
  const frames=()=>page.evaluate(()=>{cancelAnimationFrame(window.__frame);return window.__frames;});
  const resting=async()=>{await page.waitForFunction(()=>{const img=document.querySelector('#lightboxImage');return !img.hidden&&!img.getAnimations().length&&!document.querySelector('#imageLightbox .lbx-ghost');});return page.locator('#lightboxImage').evaluate(img=>img.getBoundingClientRect().left);};
  await page.evaluate(()=>setFilter('image'));await page.waitForTimeout(300);
  await page.locator('.gallery-image').first().dblclick();await page.waitForFunction(()=>FrommLightboxBrowse.debug()?.kind==='image'&&!document.querySelector('#lightboxImage').hidden);
  await page.waitForFunction(()=>FrommLightboxBrowse.debug().prepared===2);
  // The photos tab lists p2, p1, p0 (newest first); p2's original is already loaded for the chat's emoticon.
  // Since 2026-12-10 three photos ahead are prepared, so p0 is requested too (and answers late).
  assert.deepEqual([originals[1],originals[0]],[1,1],'the photos ahead are prepared, not only the next one');
  assert.equal(await page.evaluate(()=>!!document.activeElement.closest('#timeline .media-card')),true,'the double-clicked card keeps focus, and ←/→ still browse');
  // A prepared photo: no loading text, and it enters from the side together with the leaving copy.
  await record();await page.keyboard.press('ArrowRight');
  const rest=await resting(),run=await frames(),first=run.find(f=>f.shown);
  assert.equal((await debug(page)).index,1);
  assert.ok(first.ghost&&first.left>rest+innerWidthOf(page)/2,'the new photo starts at the side with the old one still there: '+JSON.stringify(first));
  assert.ok(run.filter(f=>f.shown).every((f,i,a)=>i===0||f.left<=a[i-1].left+.5),'it only moves toward its place');
  assert.equal(run.some(f=>f.caption==='원본 사진 불러오는 중…'),false,'no loading text for a prepared photo');
  assert.equal(originals[1],1,'the prepared copy is reused, not downloaded again');
  // A photo still loading: the old one leaves, then the new one fades in where it rests (never off center).
  await record();await page.keyboard.press('ArrowRight');
  await page.waitForFunction(()=>!document.querySelector('#imageLightbox .lbx-ghost'));
  assert.equal(await caption(page),'원본 사진 불러오는 중…');assert.equal(await page.locator('#lightboxImage').isHidden(),true);
  release();const rest2=await resting(),run2=await frames(),shown=run2.filter(f=>f.shown);
  assert.equal((await debug(page)).index,2);
  assert.ok(shown.length&&shown.every(f=>Math.abs(f.left-rest2)<1),'drawn only where it rests: '+JSON.stringify(shown.slice(0,3)));
  assert.ok(shown[0].opacity<.5,'it fades in');
  assert.equal(originals[0],1,'the late photo shares the preparing request');
  // Back: the previous photo was kept ready.
  await record();await page.keyboard.press('ArrowLeft');await resting();
  assert.equal((await frames()).some(f=>f.caption==='원본 사진 불러오는 중…'),false);assert.equal(originals[1],1);
  await closeLightbox(page);
  // Data saver: only the photo in view.
  await page.evaluate(()=>Object.defineProperty(navigator,'connection',{configurable:true,value:{saveData:true,effectiveType:'4g'}}));
  await page.locator('.gallery-image').first().dblclick();await page.waitForFunction(()=>FrommLightboxBrowse.debug()?.prepared===1);
  await page.waitForTimeout(400);assert.equal((await debug(page)).prepared,1,'nothing prepared ahead on data saver');
  await closeLightbox(page);
  assert.deepEqual(errors,[]);await context.close();
  console.log('1440 moves: neighbours prepared and reused, prepared photo slides in with the old one, late photo fades in place, data saver PASS');
 }
 {
  // Without folder saving: the browser download of the item in view.
  const {page,context,errors}=await setup(browser,server.url,{folder:false});
  await openPhoto(page,'p1');
  const download=page.waitForEvent('download');await page.locator('[data-lbx="save"]').click();
  const file=await (await download).path();assert.ok(fs.statSync(file).size>0);
  await page.waitForFunction(()=>document.querySelector('[data-lbx="save"]').getAttribute('aria-label')==='저장됨');
  await page.locator('#saveResultModal').waitFor();assert.equal(await onTop(page),true,'the save notice shows above the dark view');
  assert.deepEqual(errors,[]);await context.close();
  console.log('1440 download: item in view, notice above the view PASS');
 }
 {
  // Chat ↓ (user request 2026-12-09): the artist's media follows the folder save like the lightbox 저장 (first-save
  // question, tab folder, existing-file skip) with the ↓'s own ring and ✓; a fan's media stays a browser download.
  const {page,context,errors}=await setup(browser,server.url);
  await page.evaluate(()=>{state.messages.push({messageId:'f1',type:'image',userType:'fan',content:'https://fixture.test/photo-1.png',thumbnail:'https://fixture.test/photo-1-thumb.png',createdAt:Date.parse('2026-10-09T20:30:00+09:00')});state.chatMessages=state.messages;render();});
  await page.waitForTimeout(300);
  const sheet=page.locator('#saveResultModal'),ask=page.locator('#saveFolderAskDialog');
  const files=()=>page.evaluate(async()=>{const out=[];async function walk(dir,prefix){for await(const [name,handle] of dir.entries()){if(handle.kind==='directory')await walk(handle,prefix+name+'/');else out.push(prefix+name);}}await walk(await navigator.storage.getDirectory(),'');return out.sort();});
  async function press(id){
   const dl=page.locator(`#timeline [data-message-id="${id}"] .dl`);await dl.scrollIntoViewIfNeeded();
   await page.evaluate(id=>{window.__phases=[];const b=document.querySelector(`#timeline [data-message-id="${id}"] .dl`);new MutationObserver(()=>window.__phases.push(b.dataset.downloadPhase||'')).observe(b,{attributes:true,attributeFilter:['data-download-phase']});},id);
   await dl.hover();await dl.click();
   await page.waitForFunction(()=>document.querySelector('#saveFolderAskDialog')?.open||!document.querySelector('#saveResultModal').hidden);
   if(await ask.isVisible()){await ask.locator('[name="saveAskChoice"][value="recommended"]').check();await ask.locator('.save-ask-confirm').click();}
   await sheet.waitFor();const text=await sheet.textContent();
   await page.locator('#saveResultClose').click();await sheet.waitFor({state:'hidden'});
   return {text,phases:await page.evaluate(()=>window.__phases)};
  }
  let r=await press('p2');
  assert.ok(r.phases.includes('active')&&r.phases.includes('done'),'ring then ✓ on the ↓: '+r.phases.join());
  const stored=await files();assert.equal(stored.length,1,stored.join());assert.match(stored[0],/^Lightbox-fixture\/Chat\//);
  r=await press('p2');assert.match(r.text,/기존 파일 1개는 이미 저장되어 있습니다/);assert.ok(r.phases.includes('done'),r.phases.join());
  assert.deepEqual(await files(),stored,'nothing written twice');
  // A media card's ↓ does the same and, as its browser download did, takes its own item out of the selection.
  // (p0: its name cannot be taken for the earlier photo's under the legacy numbering the existing-file check also reads.)
  await page.evaluate(()=>setFilter('media'));await page.waitForTimeout(300);
  await page.evaluate(()=>{state.selected=new Set(['p1','p0']);render();});
  const cardDl=await page.evaluateHandle(()=>mediaCardForMessage(state.messages.find(x=>x.messageId==='p0')).querySelector('.card-download'));
  await page.evaluate(b=>{b.scrollIntoView({block:'center'});window.__phases=[];new MutationObserver(()=>window.__phases.push(b.dataset.downloadPhase||'')).observe(b,{attributes:true,attributeFilter:['data-download-phase']});b.click();},cardDl);
  await sheet.waitFor();const cardText=(await sheet.textContent()).replace(/\s+/g,' ');assert.match(cardText,/새로 저장 1개/,cardText);
  await page.locator('#saveResultClose').click();await sheet.waitFor({state:'hidden'});
  assert.ok(await page.evaluate(()=>window.__phases.includes('active')&&window.__phases.includes('done')),await page.evaluate(()=>window.__phases.join()));
  const afterCard=await files();assert.equal(afterCard.length,2,afterCard.join());assert.ok(afterCard.every(f=>f.startsWith('Lightbox-fixture/')),afterCard.join());
  assert.deepEqual(await page.evaluate(()=>[...state.selected]),['p1'],'the saved card leaves the selection');
  await page.evaluate(()=>{state.selected.clear();setFilter('all');});await page.waitForTimeout(300);
  // Fans' bubbles and cards have no ↓; a fan photo saved from the enlarged view stays a browser download.
  assert.equal(await page.locator('#timeline [data-message-id="f1"] .dl').count(),0);
  await openPhoto(page,'f1');
  const download=page.waitForEvent('download');await page.locator('[data-lbx="save"]').click();
  assert.ok(fs.statSync(await (await download).path()).size>0);
  assert.deepEqual(await files(),afterCard,'a fan photo is not written to the folder');
  assert.deepEqual(errors,[]);await context.close();
  console.log('1440 chat ↓: artist media into the folder with ring/✓ and skip, card ↓ too (selection cleared); fan photo from the enlarged view as a browser download PASS');
 }
 {
  // Phones keep the plain lightbox and the decorative waveform.
  const {page,context,errors}=await setup(browser,server.url,{width:390,height:844});
  assert.equal(await page.locator('.lightbox-entry').count(),0);
  assert.equal(await page.locator('#timeline [data-message-id="s1"] .chat-audio-waveform').getAttribute('aria-hidden'),'true');
  assert.equal(await page.evaluate(()=>FrommLightboxBrowse.open(state.messages.find(m=>m.messageId==='p0'))),false);
  const img=page.locator('#timeline [data-message-id="p0"] .media-wrap img');await img.scrollIntoViewIfNeeded();await img.dblclick();
  await page.locator('#imageLightbox.open').waitFor();
  assert.equal(await page.locator('#imageLightbox.lightbox-browse').count(),0);
  assert.equal(await page.locator('.lbx-chrome').evaluate(e=>getComputedStyle(e).display),'none');
  assert.equal(await page.evaluate(()=>FrommLightboxBrowse.debug()),null);
  await shot(page,'390-plain');
  assert.deepEqual(errors,[]);await context.close();
  console.log('390: plain lightbox, no browse chrome, decorative waveform PASS');
 }
}finally{await browser.close();await server.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
