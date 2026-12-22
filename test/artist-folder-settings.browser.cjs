'use strict';
// Synthetic subscriptions and real isolated OPFS. No account or OS folders.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {serve,open,seed}=require('./helpers/phase3-fixture.cjs');
// WebGL faces (liquid-glass library Switch/RangeSlider). A switch canvas is the 137x60 design track
// inside a 60/50/130 margin (257x240 design units); a range canvas spans the track plus its margins.
const designPixel=(selector,x,y)=>`(()=>{const c=document.querySelector('${selector}');return [...c.getContext('2d').getImageData(Math.floor(${x}/257*c.width),Math.floor(${y}/240*c.height),1,1).data];})()`;
const silhouette=c=>{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let top=c.height,bottom=0;for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++)if(d[(y*c.width+x)*4+3]>12){top=Math.min(top,y);bottom=Math.max(bottom,y);}return{top,bottom};};
/** Waits for the knob to swell into the clear lens while it crosses, and returns its silhouette. */
async function waitForLens(page,selector){
 const result=await page.waitForFunction(selector=>{const c=document.querySelector(selector),s=c?.glassFace?.state();return !!s&&s.press>.5&&s.pos>.05&&s.pos<.95&&s;},selector,{timeout:4000,polling:'raf'});
 const state=await result.jsonValue();
 return{state,...await page.locator(selector).evaluate(silhouette)};
}
const settle=(page,selector)=>page.waitForFunction(selector=>document.querySelector(selector)?.glassFace?.settled(),selector,{timeout:4000});

(async()=>{const server=await serve(),browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{})});
try{
 const wrapper={newContext:async options=>{const c=await browser.newContext(options);await c.addInitScript(()=>{
  localStorage.setItem('fromm.webglGlass.v1','controls'); // the library's WebGL switches and sliders, as with a GPU (not the large settings sheet: software WebGL takes most of a second a frame for it)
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
 const alpha=()=>page.locator('#memberFoldersEnabled canvas').evaluate(silhouette);
 const trackColor=()=>page.evaluate(designPixel('#memberFoldersEnabled canvas',75,80)).then(c=>c.slice(0,3));
 assert.deepEqual(await trackColor(),[22,123,101],'initial connected switch uses the active Glow palette');
 await settle(page,'#memberFoldersEnabled canvas');
 const panelTop=(await page.locator('#glassSettingsDialog').boundingBox()).y;const rest=await alpha();await toggle.click();const middle=await waitForLens(page,'#memberFoldersEnabled canvas');assert.ok(Math.abs((await page.locator('#glassSettingsDialog').boundingBox()).y-panelTop)<1,'switching retains the panel top');assert.ok(middle.bottom>=rest.bottom+3,'the knob swells into a lens below the stationary track: '+JSON.stringify({rest,middle}));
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
 await waitForLens(page,'.glass-switch-track canvas');
 await settle(page,'.glass-switch-track canvas');await page.waitForTimeout(100);assert.equal(await page.locator('#glass-refraction').isDisabled(),true);
 const restingSwitch=await page.evaluate(designPixel('.glass-switch-track canvas',105,80));
 assert.deepEqual(restingSwitch,[255,255,255,255],'the settled switch thumb is white');
 await master.press('Space');assert.equal(await master.isChecked(),true);
 await waitForLens(page,'.glass-switch-track canvas');await settle(page,'.glass-switch-track canvas');
 const slider=page.locator('#glass-refraction');
 await slider.scrollIntoViewIfNeeded();
 const range=await slider.boundingBox();
 await settle(page,'#glass-refraction + canvas');const restRange=await page.locator('#glass-refraction + canvas').evaluate(silhouette);
 await page.mouse.move(range.x+range.width*.35,range.y+range.height/2);
 await page.mouse.down();
 try{
  await page.mouse.move(range.x+range.width*.7,range.y+range.height/2,{steps:8});
  // Held: the lens opens from the 101.3x64 resting knob to 152x96 (Apple's 1.5x) around the value and follows the drag.
  const measured=await page.waitForFunction(()=>{
   const input=document.querySelector('#glass-refraction'),canvas=input.nextElementSibling,face=canvas.glassFace,s=face?.state();
   const fraction=(input.valueAsNumber-Number(input.min))/(Number(input.max)-Number(input.min));
   return !!s&&s.press>.95&&Math.abs(s.value-fraction)<.01&&{fraction,visible:getComputedStyle(canvas).visibility};
  },null,{timeout:4000});
  const geometry=await measured.jsonValue(),held=await page.locator('#glass-refraction + canvas').evaluate(silhouette);
  assert.ok(geometry.fraction>.64&&geometry.fraction<.76&&geometry.visible==='visible','the lens sits at the native value');
  assert.ok(held.top<=restRange.top-3&&held.bottom>=restRange.bottom+3,'the held lens opens above and below the resting knob: '+JSON.stringify({restRange,held}));
  if(out)await slider.locator('..').screenshot({path:path.join(out,'slider-droplet.png')});
  for(const end of [-1,1]){
   await page.mouse.move(end<0?range.x-4:range.x+range.width+4,range.y+range.height/2);
   await page.waitForFunction(end=>{
    const input=document.querySelector('#glass-refraction'),s=input.nextElementSibling.glassFace?.state();
    return input.value===(end<0?input.min:input.max)&&!!s&&Math.abs(s.value-(end<0?0:1))<.01;
   },end,{timeout:3000});
  }
 }finally{await page.mouse.up();}
 // Released: the lens settles back into the white resting knob at the value.
 await page.waitForFunction(()=>{
  const input=document.querySelector('#glass-refraction'),canvas=input.nextElementSibling,face=canvas.glassFace;
  window.__knobProbe={settled:face?.settled(),state:face?.state(),value:input.value};
  if(!face?.settled()||face.state().press!==0)return false;
  const rect=canvas.getBoundingClientRect(),track=input.parentElement.getBoundingClientRect();
  // The resting knob (101.3 units wide, Apple's 38 px at this scale) stays inside the track: its centre goes from 50.65 units from one end to as far from the other.
  const unit=rect.height/300,inset=50.65*unit,x=track.left-rect.left+inset+face.state().value*(track.width-2*inset),y=track.top+track.height/2-rect.top;
  const d=canvas.getContext('2d').getImageData(Math.floor(x*canvas.width/rect.width),Math.floor(y*canvas.height/rect.height),1,1).data;
  window.__knobProbe.pixel=[...d];window.__knobProbe.at=[x,y,rect.width,rect.height,track.width,track.height];return d[0]>=235&&d[1]>=235&&d[2]>=235&&d[3]===255;
 // (Software WebGL here draws every glass in the open dialog slowly; a GPU settles at once.)
 },null,{timeout:15000}).catch(async error=>{console.error('released knob probe',JSON.stringify(await page.evaluate(()=>window.__knobProbe)));await page.waitForTimeout(500);console.error('half a second later',JSON.stringify(await page.evaluate(()=>document.querySelector('#glass-refraction + canvas').glassFace?.state())),'page errors',JSON.stringify(errors));throw error;});
 // Every value has its own place for the knob, right to the ends (the first and last tenth of the values all drew it at the
 // end: pushed all the way it still read 4%, user report 2026-12-22), and the page's own thumb lies under it: pressed at
 // the knob's place for the least and the most value, the slider reads just that.
 const knob=part=>page.waitForFunction(part=>{const input=document.querySelector('#glass-refraction'),canvas=input.nextElementSibling,face=canvas.glassFace,span=input.max-input.min;
  if(window.__knobPart!==part){window.__knobPart=part;input.value=+input.min+part*span;input.dispatchEvent(new Event('input',{bubbles:true}));return false;}
  const value=(input.value-input.min)/span;if(!face?.settled()||Math.abs(face.state().value-value)>.002)return false;
  const rect=canvas.getBoundingClientRect(),track=input.parentElement.getBoundingClientRect(),k=canvas.width/rect.width,y=Math.floor((track.top+track.height/2-rect.top)*k),row=canvas.getContext('2d').getImageData(0,y,canvas.width,1).data;
  let best=[0,0],from=-1;for(let x=0;x<=canvas.width;x++){const white=x<canvas.width&&row[x*4]>=250&&row[x*4+1]>=250&&row[x*4+2]>=250&&row[x*4+3]===255;if(white&&from<0)from=x;if(!white&&from>=0){if(x-from>best[1]-best[0])best=[from,x];from=-1;}}
  return best[1]>best[0]&&{value,centre:(best[0]+best[1])/2/k+rect.left-track.left,width:(best[1]-best[0])/k,track:track.width};},part,{timeout:15000}).then(handle=>handle.jsonValue());
 for(const part of [0,.04,.08,.5,.94,1]){const seen=await knob(part);
  assert.ok(Math.abs(seen.centre-(19+seen.value*(seen.track-38)))<1.5,'the knob has its own place for the value: '+JSON.stringify(seen));}
 const rail=await slider.locator('..').boundingBox();
 for(const [x,end] of [[rail.x+19,'min'],[rail.x+rail.width-19,'max']]){await page.mouse.move(rail.x+rail.width/2,rail.y+rail.height/2);await page.mouse.down();await page.mouse.move(x,rail.y+rail.height/2,{steps:4});await page.mouse.up();
  assert.equal(await slider.inputValue(),await slider.getAttribute(end),'the knob pushed to the end reads '+end);}
 await page.emulateMedia({reducedMotion:'reduce'});
 await slider.press('Home');assert.equal(await slider.inputValue(),'0');
 assert.equal(await slider.locator('..').locator('.glass-range-art').evaluate(e=>getComputedStyle(e).display),'none','reduced motion keeps the native thumb');
 await page.locator('[data-settings-tab="general"]').click();
 await page.setViewportSize({width:390,height:844});assert.equal(await page.locator('.save-folder-settings').isVisible(),false,'mobile stays outside this feature');
 assert.deepEqual(errors,[]);await context.close();console.log('Tab rows and paths, wrapped long names, non-destructive reset, matched switch size, transparent rail and reflection, reversal, slider drag, keyboard, first-save question, member OFF/ON real writes with numbered folder reuse, reload/account persistence, themes, reduced motion and mobile exclusion PASS');
}finally{await browser.close();await server.close();}})().catch(error=>{console.error(error);process.exitCode=1;});
