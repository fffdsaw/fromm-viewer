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
 const rooms=[['j','박지원'],['c','이채영'],['h','송하영'],['n','이나경'],['b','헌이'],['oh','쩡이 💙'],['y','😗️'],['s','승희클라미'],['m','친절한 곰돌씨'],['u','유빈',{chatRoomName:'OH MY GIRL 유빈'}],['a','아린',{channelId:'synthetic-omg'}],
  // Other-group artists whose nicks equal fromis_9/OH MY GIRL short names stay as themselves.
  ['xj','지원'],['xm','미미',{channelId:'synthetic-other'}],['xc','채영',{chatRoomName:'합성 그룹 채영'}]].map(([id,nick,extra])=>({id:'fixture-'+id,hostChatRoomId:'host-'+id,host:{nick},...extra}));
 const channels=[{id:'synthetic-omg',channelName:'OH MY GIRL',isSubscribed:true},{id:'synthetic-other',channelName:'합성 그룹',isSubscribed:true}];
 const roster=()=>page.evaluate(([rooms,channels])=>{state.rooms=rooms;state.room=rooms.find(r=>r.hostChatRoomId==='host-h');state.live.channels=[...state.live.channels.filter(c=>!channels.some(s=>s.id===c.id)),...channels];},[rooms,channels]);
 const show=async()=>{await page.evaluate(()=>FrommGlowME.setRailOpen(true));await page.locator('#glassSettingsBtn').click();await page.locator('[data-settings-tab="general"]').click();};
 const close=()=>page.locator('#glassSettingsDialog .glass-settings-done').click();
 await roster();await show();await page.getByRole('button',{name:'폴더 선택',exact:true}).click();
 const hayoung=page.locator('[data-artist-folder="host-h"]'),fromis=page.locator('[data-folder-group="fromis_9"]'),toggle=page.getByRole('switch',{name:'아티스트별 저장 폴더',exact:true});
 assert.deepEqual(await fromis.locator('h4').allTextContents(),['송하영','박지원','이채영','이나경','백지헌']);
 assert.equal(await fromis.locator('.artist-folder-count').innerText(),'0/5 지정');
 const ohMyGirl=page.locator('[data-folder-group="OH MY GIRL"]');assert.deepEqual(await ohMyGirl.locator('h4').allTextContents(),['효정','미미','유아','승희','유빈','아린']);
 const others=page.locator('[data-folder-group="기타 아티스트"]');
 assert.deepEqual(await others.locator('h4').allTextContents(),['미미','지원','채영'],'colliding short nicks keep their own name and group');
 assert.equal(await others.locator('.artist-folder-count').innerText(),'0/3 지정');
 assert.deepEqual(await page.evaluate(()=>[
  ['YOOA','OH MY GIRL'],['SEUNGHEE','OH MY GIRL'],['HYOJUNG','OH MY GIRL'],['MIMI','OH MY GIRL'],['BAEK JI HEON','fromis_9'],
  ['지원','fromis_9'],['미미','OH MY GIRL'],['유빈','OH MY GIRL'],['지원','합성 그룹'],['미미','합성 그룹'],['채영','합성 그룹']
 ].map(([author,group])=>saveArtistForPost({_artistAuthor:author,_channelName:group}))),['host-y','host-s','host-oh','host-m','host-b','host-j','host-m','host-u','host-xj','host-xm','host-xc'],'canonical authors retain their subscribed folder keys and colliding nicks route to their own room');
 await page.evaluate(()=>folderPath=['Pictures','fromis_9','송하영']);await hayoung.locator('.artist-folder-choose').click();
 await page.waitForFunction(()=>document.querySelector('[data-artist-folder="host-h"] .artist-folder-path').title==='Pictures / fromis_9 / 송하영');
 assert.equal(await fromis.locator('.artist-folder-count').innerText(),'1/5 지정');
 assert.equal(await hayoung.locator('.artist-folder-choose').innerText(),'변경');
 const changeBox=await hayoung.locator('.artist-folder-choose').boundingBox(),dotsBox=await hayoung.locator('.artist-folder-more svg').boundingBox();
 assert.ok(Math.abs(changeBox.y+changeBox.height/2-dotsBox.y-dotsBox.height/2)<1,'ellipsis icon aligns with the change button center');
 assert.equal(await page.locator('[data-artist-folder="host-c"] [data-folder-value]').innerText(),'Pictures · 기본 폴더');
 // Long unrelated names remain truthful: no invented absolute parent path.
 const long='별도-'+ '긴폴더이름'.repeat(12);
 await page.evaluate(name=>folderPath=[name],long);await page.locator('[data-artist-folder="host-j"] .artist-folder-choose').click();
 await page.waitForFunction(name=>document.querySelector('[data-artist-folder="host-j"] .artist-folder-path').title===name,long);
 const overflow=await page.locator('[data-artist-folder="host-j"] [data-folder-value]').evaluate(e=>({scroll:e.scrollWidth,width:e.clientWidth,mode:getComputedStyle(e).textOverflow}));assert.ok(overflow.scroll>overflow.width);assert.equal(overflow.mode,'ellipsis');await page.locator('[data-artist-folder="host-j"] .artist-folder-path').focus();assert.equal(await page.locator('[data-artist-folder="host-j"] [data-folder-value]').evaluate(e=>getComputedStyle(e).whiteSpace),'normal','keyboard focus reveals the full path');await toggle.focus();
 assert.equal(await fromis.locator('.artist-folder-count').innerText(),'2/5 지정');
 const box=await toggle.boundingBox();assert.ok(box.width>=44&&box.height>=44);await page.waitForFunction(()=>document.querySelector('#artistFoldersEnabled').hasAttribute('data-glass-ready'));
 const folderCanvas=await toggle.locator('canvas').boundingBox();
 const alpha=()=>page.locator('#artistFoldersEnabled canvas').evaluate(canvas=>{const {data}=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height);let min=canvas.height,max=0;for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++)if(data[(y*canvas.width+x)*4+3]>12){min=Math.min(min,y);max=Math.max(max,y);}return{min,max};});
 const trackColor=()=>page.locator('#artistFoldersEnabled canvas').evaluate(c=>Array.from(c.getContext('2d').getImageData(Math.floor(c.width*76/236),Math.floor(c.height/2),1,1).data).slice(0,3));
 assert.deepEqual(await trackColor(),[22,123,101],'initial connected switch uses the active Glow palette');
 const panelTop=(await page.locator('#glassSettingsDialog').boundingBox()).y;const rest=await alpha();await toggle.click();const middle=await waitForClearThumb(page,'#artistFoldersEnabled canvas',-1,rest);assert.ok(Math.abs((await page.locator('#glassSettingsDialog').boundingBox()).y-panelTop)<1,'collapsing the list retains the panel top');assert.ok(middle.min<=rest.min-6&&middle.max>=rest.max+6,'the lens visibly extends above and below the stationary track');
 const out=process.env.ARTIST_FOLDER_DIR;if(out){fs.mkdirSync(out,{recursive:true});await toggle.screenshot({path:path.join(out,'toggle-transition.png')});}
 // Reversal is continuous within the same event turn, without a new origin.
 const reversed=await toggle.evaluate(button=>{const before=button.querySelector('canvas').toDataURL();for(let i=0;i<5;i++)button.click();return before===button.querySelector('canvas').toDataURL();});assert.equal(reversed,true);
 await page.waitForTimeout(600);const panel=await page.locator('#glassSettingsDialog').boundingBox();assert.ok(panel.y>=11&&panel.y+panel.height<=901,'expanded panel stays within viewport');assert.equal(await toggle.getAttribute('aria-checked'),'true');assert.equal(await page.locator('#artistFolderList').isVisible(),true);
 await toggle.focus();await toggle.press('Space');await page.waitForTimeout(600);assert.equal(await toggle.getAttribute('aria-checked'),'false');assert.equal(await page.locator('#artistFolderList').isVisible(),false);
 assert.equal(await page.evaluate(()=>FrommSaveFolder.name(currentAccountScope(),'host-h')),'송하영','OFF preserves handle');
 // Save real synthetic bytes with the existing media batch pipeline in OFF,
 // then ON. Check default and assigned destination without replacing writers.
 const prepareMedia=()=>page.evaluate(()=>{state.filter='media';state.chatHistoryComplete=true;state.hasMoreMessages=false;state.messages=[{messageId:'folder-toggle-photo',userType:'star',type:'image',content:'https://fixture.test/photo.svg',createdAt:1791534600000}];state.chatMessages=state.messages;state.selected=new Set(['folder-toggle-photo']);buildMediaSequences();render();});
 await close();await prepareMedia();
 async function save(){await page.locator('#saveSelectedBtn').click();await page.locator('#saveResultModal').waitFor();assert.match(await page.locator('#saveResultSummary').innerText(),/새로 저장 1개/);await page.getByRole('button',{name:'확인',exact:true}).click();await page.locator('#saveResultModal').waitFor({state:'hidden'});}
 await save();
 async function counts(){return page.evaluate(async()=>{const root=await navigator.storage.getDirectory(),base=await root.getDirectoryHandle('Pictures'),artist=await(await base.getDirectoryHandle('fromis_9')).getDirectoryHandle('송하영');const list=async dir=>{const files=[];for await(const[name,handle]of dir.entries())if(handle.kind==='file')files.push({name,size:(await handle.getFile()).size});return files;};return{base:await list(base),artist:await list(artist)};});}
 let files=await counts();assert.equal(files.base.length,1);assert.equal(files.artist.length,0);
 await page.reload();await seed(page);await roster();await page.evaluate(()=>FrommSaveFolder.ready);await prepareMedia();await show();assert.equal(await toggle.getAttribute('aria-checked'),'false','OFF restored on reload');assert.equal(await page.evaluate(()=>FrommSaveFolder.name(currentAccountScope(),'host-h')),'송하영');await toggle.press('Enter');await page.waitForTimeout(600);await close();await page.evaluate(()=>{state.selected=new Set(['folder-toggle-photo']);syncDownloadSelection();});await save();files=await counts();assert.equal(files.base.length,1);assert.equal(files.artist.length,1);assert.ok(files.artist[0].size>0);
 await show();await fromis.locator('summary').click();await page.waitForTimeout(250);await close();
 await page.reload();await seed(page);await roster();await show();assert.equal(await fromis.getAttribute('open'),null,'group state restored');assert.equal(await toggle.getAttribute('aria-checked'),'true');await fromis.locator('summary').click();
 for(const theme of ['glow','classic']){await page.evaluate(theme=>FrommThemes.set(theme),theme);await page.waitForTimeout(100);assert.deepEqual(await trackColor(),theme==='classic'?[255,91,115]:[22,123,101],'Canvas follows current theme');if(out)await page.locator('.artist-save-folders').scrollIntoViewIfNeeded();if(out)await page.screenshot({path:path.join(out,'settings-'+theme+'.png')});assert.ok((await toggle.boundingBox()).height>=44);}
 await page.emulateMedia({reducedMotion:'reduce'});await toggle.click();assert.equal(await page.locator('#artistFolderList').isVisible(),false);await toggle.click();assert.equal(await page.locator('#artistFolderList').isVisible(),true);
 // Removing an override only changes routing, leaving real files in place.
 await hayoung.getByRole('button',{name:'송하영 저장 폴더 메뉴'}).click();await page.keyboard.press('Escape');assert.equal(await page.locator('#glassSettingsDialog').isVisible(),true,'Escape dismisses only the menu');await hayoung.getByRole('button',{name:'송하영 저장 폴더 메뉴'}).click();await page.getByRole('menuitem',{name:'송하영 기본 저장 폴더 사용'}).click();assert.equal(await fromis.locator('.artist-folder-count').innerText(),'1/5 지정');assert.deepEqual(await counts(),files);
 await page.evaluate(()=>setActiveAuth('other-synthetic','other-device','other-account'));await close();await show();assert.equal(await page.evaluate(()=>FrommSaveFolder.enabled(currentAccountScope())),true);assert.equal(await fromis.locator('.artist-folder-count').innerText(),'0/5 지정');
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
   const rimBends=[16,17,18].some(offset=>!colored(-offset,-3)&&colored(-offset,3));
   const centerStaysFlat=[-25,-12,-8,-2].every(offset=>colored(offset,0)&&!colored(offset,3));
   const fill=getComputedStyle(range,'::after');
   return rimBends&&centerStaysFlat&&!colored(2,0)&&
    sample(center-25,mid+4)[3]===0&&sample(center,mid-11)[3]>10&&{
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
 await page.setViewportSize({width:390,height:844});assert.equal(await page.locator('.artist-save-folders').isVisible(),false,'mobile stays outside this feature');
 assert.deepEqual(errors,[]);await context.close();console.log('Grouped birthday roster/counts, colliding other-group nicks, truthful long paths, matched switch size, transparent rail and reflection, reversal, slider drag, keyboard, OFF/default and ON/override real writes, reload/group/account persistence, non-destructive reset, themes, reduced motion and mobile exclusion PASS');
}finally{await browser.close();await server.close();}})().catch(error=>{console.error(error);process.exitCode=1;});
