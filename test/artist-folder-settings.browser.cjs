'use strict';
// Synthetic subscriptions and real isolated OPFS. No account or OS folders.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {serve,open,seed}=require('./helpers/phase3-fixture.cjs');
async function waitForClearThumb(page,selector,direction,rest){
 const result=await page.waitForFunction(({selector,direction,rest})=>{
  const canvas=document.querySelector(selector);
  const ctx=canvas.getContext('2d');
  const sample=(x,y)=>[...ctx.getImageData(Math.floor(x*canvas.width/236),Math.floor(y*canvas.height/118),1,1).data];
  const leading=sample(118+direction*88,59),trail=sample(118-direction*58,59);
  const center=sample(118,59),outsideCenter=sample(118,30),above=sample(118,17),below=sample(118,101);
  const shoulders=[sample(118,35)[3],sample(118,83)[3]];
  const transparent=leading[3]>25&&leading[3]<175&&trail[3]>235&&center[3]>245&&
   shoulders.every(alpha=>alpha<155)&&outsideCenter[3]<125&&above[3]>8&&below[3]>8&&sample(118-direction*58,17)[3]<8&&
   center.slice(0,3).every((n,i)=>Math.abs(n-trail[i])<=30);
  if(!transparent||!rest)return transparent;
  // Measure the silhouette and the transmitted color in the very same frame.
  const {data}=ctx.getImageData(0,0,canvas.width,canvas.height);
  let min=canvas.height,max=0;
  for(let i=3;i<data.length;i+=4)if(data[i]>12){
   const y=Math.floor((i/4)/canvas.width);min=Math.min(min,y);max=Math.max(max,y);
  }
  return min<=rest.min-6&&max>=rest.max+6&&{min,max};
 },{selector,direction,rest},{timeout:3000});
 return result.jsonValue();
}

(async()=>{const server=await serve(),browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{})});
try{
 const wrapper={newContext:async options=>{const c=await browser.newContext(options);await c.addInitScript(()=>{
  window.folderPath=['Pictures'];window.denyFolder=false;
  window.showDirectoryPicker=async()=>{let dir=await navigator.storage.getDirectory();for(const part of folderPath)dir=await dir.getDirectoryHandle(part,{create:true});return dir;};
  FileSystemHandle.prototype.requestPermission=async()=>denyFolder?'denied':'granted';
 });return c;}};
 const {page,context,errors}=await open(wrapper,server.url,{width:1440});
 const rooms=[['j','박지원'],['c','이채영'],['h','송하영'],['n','이나경'],['b','헌이'],['oh','쩡이 💙'],['y','😗️'],['s','승희클라미'],['m','친절한 곰돌씨'],['u','유빈'],['a','아린']].map(([id,nick])=>({id:'fixture-'+id,hostChatRoomId:'host-'+id,host:{nick}}));
 const roster=()=>page.evaluate(rooms=>{state.rooms=rooms;state.room=rooms.find(r=>r.hostChatRoomId==='host-h');},rooms);
 const show=async()=>{await page.evaluate(()=>FrommGlowME.setRailOpen(true));await page.locator('#glassSettingsBtn').click();await page.locator('[data-settings-tab="general"]').click();};
 const close=()=>page.locator('#glassSettingsDialog .glass-settings-done').click();
 // PC save locations: a base folder with a row per tab (Chat, Artist, Live, Media).
 const card=page.locator('.save-folder-settings'),toggle=page.getByRole('switch',{name:'멤버별 폴더로 나누기',exact:true});
 const rowPath=tab=>card.locator(`[data-save-tab="${tab}"] [data-tab-path]`);
 const pathIs=(tab,text)=>page.waitForFunction(([tab,text])=>document.querySelector(`[data-save-tab="${tab}"] [data-tab-path]`)?.textContent===text,[tab,text]);
 await roster();await show();
 assert.equal(await card.locator('[data-base-path]').innerText(),'아직 선택한 폴더가 없습니다.');
 assert.deepEqual(await card.locator('[data-save-tab] h4').allTextContents(),['채팅','아티스트','라이브','미디어']);
 await pathIs('chat','기본 폴더 › Chat › 멤버');await pathIs('live','기본 폴더 › Live');
 await page.getByRole('button',{name:'폴더 선택',exact:true}).click();
 await pathIs('media','Pictures › Media');await pathIs('artist','Pictures › Artist › 멤버');
 assert.equal(await card.locator('[data-base-path]').innerText(),'Pictures');assert.equal(await page.getByRole('button',{name:'폴더 변경',exact:true}).count(),1);
 assert.deepEqual(await page.evaluate(()=>[
  ['YOOA','OH MY GIRL'],['SEUNGHEE','OH MY GIRL'],['HYOJUNG','OH MY GIRL'],['MIMI','OH MY GIRL'],['BAEK JI HEON','fromis_9']
 ].map(([author,group])=>saveArtistForPost({_artistAuthor:author,_channelName:group}))),['host-y','host-s','host-oh','host-m','host-b'],'canonical authors retain their subscribed member keys');
 // A tab folder inside the base reads as a path; a long unrelated name wraps whole; 기본으로 only changes routing.
 await page.evaluate(()=>folderPath=['Pictures','Replays']);await page.getByRole('button',{name:'라이브 저장 폴더 변경',exact:true}).click();
 await pathIs('live','Pictures › Replays');
 const liveReset=page.getByRole('button',{name:'라이브 기본 위치로',exact:true});assert.equal(await liveReset.isVisible(),true);
 assert.equal(await page.getByRole('button',{name:'채팅 기본 위치로',exact:true}).isVisible(),false);
 const long='별도-'+'긴폴더이름'.repeat(12);
 await page.evaluate(name=>folderPath=[name],long);await page.getByRole('button',{name:'미디어 저장 폴더 변경',exact:true}).click();
 await pathIs('media',long);
 const wrapped=await rowPath('media').evaluate(e=>({scroll:e.scrollWidth,width:e.clientWidth,height:e.getBoundingClientRect().height,line:parseFloat(getComputedStyle(e).lineHeight)}));
 assert.ok(wrapped.scroll<=wrapped.width&&wrapped.height>wrapped.line*1.5,'a long folder name wraps instead of being cut off: '+JSON.stringify(wrapped));
 const mediaRow=await card.locator('[data-save-tab="media"]').boundingBox(),mediaChange=await page.getByRole('button',{name:'미디어 저장 폴더 변경',exact:true}).boundingBox();
 assert.ok(mediaChange.x+mediaChange.width<=mediaRow.x+mediaRow.width,'the change button stays inside its row');
 await liveReset.click();await pathIs('live','Pictures › Live');assert.equal(await liveReset.isVisible(),false);
 assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('aria-label')),'라이브 저장 폴더 변경','focus moves to the row change button');
 await page.getByRole('button',{name:'미디어 기본 위치로',exact:true}).click();await pathIs('media','Pictures › Media');
 assert.equal(await page.evaluate(async()=>{const root=await navigator.storage.getDirectory();await(await root.getDirectoryHandle('Pictures')).getDirectoryHandle('Replays');return true;}),true,'reset keeps the folder itself');
 const box=await toggle.boundingBox();assert.ok(box.width>=44&&box.height>=44);await page.waitForFunction(()=>document.querySelector('#memberFoldersEnabled').hasAttribute('data-glass-ready'));
 const folderCanvas=await toggle.locator('canvas').boundingBox();
 const alpha=()=>page.locator('#memberFoldersEnabled canvas').evaluate(canvas=>{const {data}=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height);let min=canvas.height,max=0;for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++)if(data[(y*canvas.width+x)*4+3]>12){min=Math.min(min,y);max=Math.max(max,y);}return{min,max};});
 const trackColor=()=>page.locator('#memberFoldersEnabled canvas').evaluate(c=>Array.from(c.getContext('2d').getImageData(Math.floor(c.width*76/236),Math.floor(c.height/2),1,1).data).slice(0,3));
 assert.deepEqual(await trackColor(),[22,123,101],'initial connected switch uses the active Glow palette');
 const panelTop=(await page.locator('#glassSettingsDialog').boundingBox()).y;const rest=await alpha();await toggle.click();const middle=await waitForClearThumb(page,'#memberFoldersEnabled canvas',-1,rest);assert.ok(Math.abs((await page.locator('#glassSettingsDialog').boundingBox()).y-panelTop)<1,'switching retains the panel top');assert.ok(middle.min<=rest.min-6&&middle.max>=rest.max+6,'the lens visibly extends above and below the stationary track');
 const out=process.env.ARTIST_FOLDER_DIR;if(out){fs.mkdirSync(out,{recursive:true});await toggle.screenshot({path:path.join(out,'toggle-transition.png')});}
 // Reversal is continuous within the same event turn, without a new origin.
 const reversed=await toggle.evaluate(button=>{const before=button.querySelector('canvas').toDataURL();for(let i=0;i<5;i++)button.click();return before===button.querySelector('canvas').toDataURL();});assert.equal(reversed,true);
 await page.waitForTimeout(600);const panel=await page.locator('#glassSettingsDialog').boundingBox();assert.ok(panel.y>=11&&panel.y+panel.height<=901,'panel stays within viewport');assert.equal(await toggle.getAttribute('aria-checked'),'true');await pathIs('chat','Pictures › Chat › 멤버');
 await toggle.focus();await toggle.press('Space');await page.waitForTimeout(600);assert.equal(await toggle.getAttribute('aria-checked'),'false');await pathIs('chat','Pictures › Chat');await pathIs('artist','Pictures › Artist');
 assert.equal(await page.evaluate(()=>FrommSaveFolder.memberSplit(currentAccountScope())),false);
 // Save real synthetic bytes with the existing media batch pipeline, split OFF
 // then ON. The first Chat save asks once; ON reuses a numbered member folder.
 await page.evaluate(async()=>{const root=await navigator.storage.getDirectory();await(await(await root.getDirectoryHandle('Pictures')).getDirectoryHandle('Chat',{create:true})).getDirectoryHandle('3.송하영',{create:true});});
 const prepareMedia=()=>page.evaluate(()=>{state.filter='media';state.chatHistoryComplete=true;state.hasMoreMessages=false;state.messages=[{messageId:'folder-toggle-photo',userType:'star',type:'image',content:'https://fixture.test/photo.svg',createdAt:1791534600000}];state.chatMessages=state.messages;state.selected=new Set(['folder-toggle-photo']);buildMediaSequences();render();});
 await close();await prepareMedia();
 const ask=page.locator('#saveFolderAskDialog');
 async function save({asked=false}={}){
  await page.locator('#saveSelectedBtn').click();
  if(asked){
   await ask.waitFor();assert.equal(await ask.locator('#saveAskTitle').innerText(),'채팅 사진·영상을 처음 저장해요');
   assert.equal(await ask.locator('[data-ask-path]').innerText(),'Pictures › Chat');assert.equal(await ask.locator('#saveAskSplit').getAttribute('aria-checked'),'false','the question shows the current member setting');
   await ask.locator('.save-ask-confirm').click();
  }
  await page.locator('#saveResultModal').waitFor();assert.match(await page.locator('#saveResultSummary').innerText(),/새로 저장 1개/);await page.locator('#saveResultClose').click();await page.locator('#saveResultModal').waitFor({state:'hidden'});
  assert.equal(await ask.isVisible(),false);
 }
 await save({asked:true});
 async function counts(){return page.evaluate(async()=>{const root=await navigator.storage.getDirectory(),chat=await(await root.getDirectoryHandle('Pictures')).getDirectoryHandle('Chat'),member=await chat.getDirectoryHandle('3.송하영');const list=async dir=>{const files=[],folders=[];for await(const[name,handle]of dir.entries())if(handle.kind==='file')files.push({name,size:(await handle.getFile()).size});else folders.push(name);return{files,folders};};return{chat:await list(chat),member:await list(member)};});}
 let files=await counts();assert.equal(files.chat.files.length,1);assert.equal(files.member.files.length,0);
 await page.reload();await seed(page);await roster();await page.evaluate(()=>FrommSaveFolder.ready);await prepareMedia();await show();assert.equal(await toggle.getAttribute('aria-checked'),'false','OFF restored on reload');await toggle.press('Enter');await page.waitForTimeout(600);await close();await page.evaluate(()=>{state.selected=new Set(['folder-toggle-photo']);syncDownloadSelection();});await save();files=await counts();
 assert.equal(files.chat.files.length,1);assert.deepEqual(files.chat.folders,['3.송하영'],'the numbered member folder is reused, not duplicated');assert.equal(files.member.files.length,1);assert.ok(files.member.files[0].size>0);
 await show();
 for(const theme of ['glow','classic']){await page.evaluate(theme=>FrommThemes.set(theme),theme);await page.waitForTimeout(100);assert.deepEqual(await trackColor(),theme==='classic'?[255,91,115]:[22,123,101],'Canvas follows current theme');if(out)await page.locator('.save-folder-settings').scrollIntoViewIfNeeded();if(out)await page.screenshot({path:path.join(out,'settings-'+theme+'.png')});assert.ok((await toggle.boundingBox()).height>=44);}
 await page.emulateMedia({reducedMotion:'reduce'});await toggle.click();assert.equal(await toggle.getAttribute('aria-checked'),'false');await toggle.click();assert.equal(await toggle.getAttribute('aria-checked'),'true');
 assert.deepEqual(await counts(),files,'switching member folders never moves or deletes files');
 await page.evaluate(()=>setActiveAuth('other-synthetic','other-device','other-account'));await close();await show();
 assert.equal(await card.locator('[data-base-path]').innerText(),'아직 선택한 폴더가 없습니다.');assert.equal(await toggle.getAttribute('aria-checked'),'true');
 assert.equal(await page.evaluate(()=>FrommSaveFolder.asked(currentAccountScope(),'chat')),false,'each account is asked separately');
 await page.emulateMedia({reducedMotion:'no-preference'});
 await page.locator('[data-settings-tab="glass"]').click();
 const master=page.locator('#glassEnabled'),masterTrack=page.locator('.glass-switch-track');
 await page.waitForFunction(()=>document.querySelector('.glass-switch-track').hasAttribute('data-glass-ready'));
 assert.equal(await masterTrack.locator('.glass-switch-thumb').evaluate(e=>getComputedStyle(e).visibility),'hidden','the native switch has one visible glass face');
 const masterCanvas=await masterTrack.locator('canvas').boundingBox();
 assert.ok(Math.abs(folderCanvas.width-masterCanvas.width)<.1&&Math.abs(folderCanvas.height-masterCanvas.height)<.1,'both painted switches use the master switch scale');
 await master.focus();await master.press('Space');assert.equal(await master.isChecked(),false);
 await waitForClearThumb(page,'.glass-switch-track canvas',-1);
 await page.waitForTimeout(550);assert.equal(await page.locator('#glass-refraction').isDisabled(),true);
 const restingSwitch=await masterTrack.locator('canvas').evaluate(canvas=>[...canvas.getContext('2d').getImageData(Math.floor(canvas.width*94/236),Math.floor(canvas.height/2),1,1).data]);
 assert.deepEqual(restingSwitch,[255,255,255,255],'the settled switch thumb is white');
 await master.press('Space');assert.equal(await master.isChecked(),true);
 await waitForClearThumb(page,'.glass-switch-track canvas',1);
 const slider=page.locator('#glass-refraction');
 await slider.scrollIntoViewIfNeeded();
 const range=await slider.boundingBox();
 await page.mouse.move(range.x+range.width*.35,range.y+range.height/2);
 await page.mouse.down();
 try{
  await page.mouse.move(range.x+range.width*.7,range.y+range.height/2,{steps:8});
  const measured=await page.waitForFunction(()=>{
   const input=document.querySelector('#glass-refraction'),canvas=input.nextElementSibling,range=input.parentElement;
   const rect=canvas.getBoundingClientRect(),ctx=canvas.getContext('2d');
   const track=input.getBoundingClientRect();
   const fraction=(input.valueAsNumber-Number(input.min))/(Number(input.max)-Number(input.min)),valueCenter=8+(track.width-16)*fraction;
   const center=track.left-rect.left+valueCenter,mid=rect.height/2;
   const sample=(x,y)=>[...ctx.getImageData(Math.floor(x*canvas.width/rect.width),Math.floor(y*canvas.height/rect.height),1,1).data];
   const colored=(x,y)=>{
    const [r,g,,a]=sample(center+x,mid+y);
    return a>190&&r>210&&g<130;
   };
   // Liquid look (2026-12-11): the held thumb opens into a wider lens (50 units, rim 23-24 from its centre).
   const rimBends=[22,23,24].some(offset=>!colored(-offset,-3)&&colored(-offset,3));
   const centerStaysFlat=[-34,-12,-8,-2].every(offset=>colored(offset,0)&&!colored(offset,3));
   const fill=getComputedStyle(range,'::after');
   return rimBends&&centerStaysFlat&&!colored(2,0)&&
    sample(center-34,mid+4)[3]===0&&sample(center,mid-11)[3]>10&&{
    fraction,cap:parseFloat(fill.borderTopRightRadius),fillOffset:Math.abs(parseFloat(fill.width)-valueCenter),
    visible:getComputedStyle(canvas).visibility
   };
  },null,{timeout:3000});
  const geometry=await measured.jsonValue();
  assert.ok(geometry.fraction>.64&&geometry.fraction<.76&&geometry.fillOffset<1&&geometry.cap>=3&&geometry.visible==='visible','only the left rim deflects the stripe, and the original thickness and tip stay intact at the native value');
  if(out)await slider.locator('..').screenshot({path:path.join(out,'slider-droplet.png')});
  for(const end of [-1,1]){
   await page.mouse.move(end<0?range.x-4:range.x+range.width+4,range.y+range.height/2);
   await page.waitForFunction(end=>{
    const input=document.querySelector('#glass-refraction'),canvas=input.nextElementSibling;
    if(input.value!==(end<0?input.min:input.max))return false;
    const art=canvas.getBoundingClientRect(),track=input.getBoundingClientRect();
    const center=track.left-art.left+(end<0?8:track.width-8);
    const pixel=Math.floor((center+end*17)*canvas.width/art.width);
    const data=canvas.getContext('2d').getImageData(pixel,Math.floor(canvas.height/2),1,1).data;
    return pixel>0&&pixel<canvas.width-1&&data[3]>12;
   },end,{timeout:3000});
  }
 }finally{await page.mouse.up();}
 await page.waitForFunction(()=>{
  const input=document.querySelector('#glass-refraction'),canvas=input.nextElementSibling,rect=canvas.getBoundingClientRect();
  const track=input.getBoundingClientRect();
  const cx=track.left-rect.left+8+(track.width-16)*input.valueAsNumber/80;
  const ctx=canvas.getContext('2d'),x=Math.floor(cx*canvas.width/rect.width);
  return ctx.getImageData(x,Math.floor(canvas.height*.22),1,1).data[3]===0&&[...ctx.getImageData(x,Math.floor(canvas.height*.5),1,1).data].every(channel=>channel===255);
 });
 await page.emulateMedia({reducedMotion:'reduce'});
 await slider.press('Home');assert.equal(await slider.inputValue(),'0');
 assert.equal(await slider.locator('..').locator('.glass-range-art').evaluate(e=>getComputedStyle(e).display),'none','reduced motion keeps the native thumb');
 await page.locator('[data-settings-tab="general"]').click();
 await page.setViewportSize({width:390,height:844});assert.equal(await page.locator('.save-folder-settings').isVisible(),false,'mobile stays outside this feature');
 assert.deepEqual(errors,[]);await context.close();console.log('Tab rows and paths, wrapped long names, non-destructive reset, matched switch size, transparent rail and reflection, reversal, slider drag, keyboard, first-save question, member OFF/ON real writes with numbered folder reuse, reload/account persistence, themes, reduced motion and mobile exclusion PASS');
}finally{await browser.close();await server.close();}})().catch(error=>{console.error(error);process.exitCode=1;});
