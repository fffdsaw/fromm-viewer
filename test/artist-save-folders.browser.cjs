'use strict';
// PC save folders per tab (Chat, Artist, Live, Media) inside one base folder, split
// by member. Synthetic subscriptions and posts, real isolated OPFS writes.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const {serve,open,seed}=require('./helpers/phase3-fixture.cjs');
const {seedCollection}=require('./helpers/collection-fixture.cjs');
(async()=>{const server=await serve(),browser=await chromium.launch();try{
 const setup={newContext:async options=>{const c=await browser.newContext(options);await c.addInitScript(()=>{
  window.folderName='Default-fixture';window.pickerCalls=[];window.writePermission='granted';window.permissionCalls=[];
  window.showDirectoryPicker=async()=>{const name=folderName;pickerCalls.push({name,active:navigator.userActivation.isActive});return(await navigator.storage.getDirectory()).getDirectoryHandle(name,{create:true});};
  FileSystemHandle.prototype.requestPermission=async function(){permissionCalls.push({name:this.name,active:navigator.userActivation.isActive});return writePermission;};
 });return c;}};
 const {page,context,errors}=await open(setup,server.url,{width:1440});
 async function artists(){await page.evaluate(()=>{state.rooms=[{id:'synthetic-h',hostChatRoomId:'host-h',host:{nick:'송하영'}},{id:'synthetic-j',hostChatRoomId:'host-j',host:{nick:'박지원'}}];state.room=state.rooms[0];});}
 async function settings(){await page.evaluate(()=>FrommGlowME.setRailOpen(true));await page.locator('#glassSettingsBtn').click();await page.locator('[data-settings-tab="general"]').click();}
 async function close(){await page.locator('#glassSettingsDialog .glass-settings-done').click();}
 // Counts the first-save questions; each is answered with real clicks below.
 const watchAsk=()=>page.evaluate(()=>{const ask=window.askOriginal??=window.FrommSaveFolderAsk;window.askCalls=[];window.FrommSaveFolderAsk=options=>{askCalls.push(options.tab);return ask(options);};});
 const ask=page.locator('#saveFolderAskDialog');
 async function answer(expect,{choice='recommended'}={}){
  await ask.waitFor();
  for(const [selector,text] of Object.entries(expect))assert.equal(await ask.locator(selector).textContent(),text);
  // A queued question reuses this dialog and can reopen it within milliseconds,
  // faster than a visibility poll; the dialog's own close event proves this
  // question was answered and closed.
  await ask.evaluate(dialog=>{dialog.__answered=false;dialog.addEventListener('close',()=>{dialog.__answered=true;},{once:true});});
  await ask.locator(`[name="saveAskChoice"][value="${choice}"]`).check();await ask.locator('.save-ask-confirm').click();
  await page.waitForFunction(()=>document.querySelector('#saveFolderAskDialog')?.__answered===true);
 }
 async function result(){const sheet=page.locator('#saveResultModal');await sheet.waitFor();const summary=await sheet.locator('#saveResultSummary').textContent(),text=await sheet.textContent();await sheet.locator('#saveResultClose').click();await sheet.waitFor({state:'hidden'});return {summary,text};}
 const tree=()=>page.evaluate(async()=>{const result=[];async function walk(dir,prefix){for await(const[name,handle]of dir.entries()){if(handle.kind==='directory')await walk(handle,prefix+name+'/');else if(/fixture|old|pick/.test(prefix))result.push(prefix+name+(((await handle.getFile()).size)?'':' (empty)'));}}await walk(await navigator.storage.getDirectory(),'');return result.sort();});
 // A base folder and a former per-artist folder for 박지원 from before tab folders,
 // plus a numbered member folder the user already keeps under Artist.
 await artists();
 await page.evaluate(async()=>{const account=currentAccountScope();await FrommSaveFolder.open(account,{change:true});folderName='Jiwon-old';await FrommSaveFolder.open(account,{change:true,artist:'host-j'});folderName='Default-fixture';pickerCalls.length=0;
  const root=await navigator.storage.getDirectory();await(await(await root.getDirectoryHandle('Default-fixture')).getDirectoryHandle('Artist',{create:true})).getDirectoryHandle('1.송하영',{create:true});});
 await settings();
 await page.waitForFunction(()=>document.querySelector('[data-save-tab="artist"] [data-tab-path]')?.textContent==='Default-fixture › Artist › 멤버');
 assert.match(await page.locator('.save-folder-legacy').textContent(),/아티스트별로 정한 폴더 1개는 이제 새 저장에 쓰지 않아요/);
 if(process.env.DESKTOP_FOLLOWUP_SCREENSHOT_DIR){fs.mkdirSync(process.env.DESKTOP_FOLLOWUP_SCREENSHOT_DIR,{recursive:true});await page.screenshot({path:process.env.DESKTOP_FOLLOWUP_SCREENSHOT_DIR+'/save-folders.png'});}
 await close();
 let requests=0;
 await page.route('**/*',route=>{
  let u=new URL(route.request().url());if(u.pathname==='/__fromm_proxy')u=new URL(u.searchParams.get('url'));
  if(u.pathname.startsWith('/media/posts/folder-')){requests++;return route.fulfill({contentType:'application/json',body:JSON.stringify({success:true,data:{post:{id:u.pathname.split('/').at(-1),type:'image',isVisible:true,urls:['https://fixture.test/photo.svg']}}})});}
  return route.fallback();
 });
 async function feed(){await seedCollection(page,'channel',1,'a');await page.evaluate(()=>{
  channelVideoState.mediaType='image';channelVideoState.pages.set(channelVideoPageKey(),{loaded:true,isLast:true,posts:[{id:'folder-h',_channelId:'a',type:'image',title:'합성 H',displayStartAt:1791534600000,_artistAuthor:'SONG HA YOUNG',thumbnail:{url:'https://fixture.test/photo.svg'}},{id:'folder-j',_channelId:'a',type:'image',title:'합성 J',displayStartAt:1791534600001,_artistAuthor:'PARK JI WON',thumbnail:{url:'https://fixture.test/photo.svg'}},{id:'folder-m',_channelId:'a',type:'image',title:'합성 M',displayStartAt:1791534600002,thumbnail:{url:'https://fixture.test/photo.svg'}}]});renderLiveView();
 });}
 const click=id=>page.locator(`[data-channel-photo-download="${id}"]`).click();
 async function save(id){await click(id);const done=await result();assert.equal(await ask.isVisible(),false);return done;}
 async function select(...ids){await page.evaluate(ids=>{state.postSelected=new Set(channelVideoPage().posts.filter(post=>ids.includes(post.id)).map(post=>downloadSelectionKey('channel-image',post)));syncDownloadSelection();},ids);await page.locator('#saveSelectedBtn').click();}
 await watchAsk();await feed();
 // The first Artist save asks once; the numbered member folder is reused.
 await click('folder-h');
 await answer({'#saveAskTitle':'Artist 게시물을 처음 저장해요','[data-ask-path]':'Default-fixture › Artist','[data-ask-hint]':'기본 폴더 안에 Artist 폴더 (이미 있으면 그대로 써요)','[data-ask-split-hint]':'예) Artist › 송하영 — 이미 있는 폴더를 찾아 써요'});
 let done=await result();assert.match(done.summary,/저장 완료/);assert.match(done.text,/저장 폴더 Default-fixture › Artist › 1\.송하영/);
 assert.deepEqual(await page.evaluate(()=>pickerCalls),[],'the remembered base folder needs no picker');
 assert.deepEqual(await page.evaluate(()=>permissionCalls.at(-1)),{name:'Default-fixture',active:true});
 done=await save('folder-j');assert.match(done.summary,/저장 완료/);assert.match(done.text,/Default-fixture › Artist › 박지원/);
 assert.deepEqual(await page.evaluate(()=>askCalls),['artist']);
 let stored=await tree();
 assert.equal(stored.filter(name=>name.startsWith('Default-fixture/Artist/1.송하영/')).length,1);assert.equal(stored.filter(name=>name.startsWith('Default-fixture/Artist/박지원/')).length,1);assert.ok(stored.every(name=>!name.endsWith('(empty)')));
 // Files saved before the tab folders, in the base root or the former per-artist folder, are not saved again.
 await page.evaluate(async()=>{const root=await navigator.storage.getDirectory(),base=await root.getDirectoryHandle('Default-fixture'),artist=await base.getDirectoryHandle('Artist');
  async function move(from,to){for await(const[name,handle]of from.entries())if(handle.kind==='file'){const writer=await(await to.getFileHandle(name,{create:true})).createWritable();await writer.write(await handle.getFile());await writer.close();await from.removeEntry(name);}}
  await move(await artist.getDirectoryHandle('박지원'),await root.getDirectoryHandle('Jiwon-old'));await move(await artist.getDirectoryHandle('1.송하영'),base);});
 stored=await tree();
 assert.match((await save('folder-h')).summary,/기존 파일/);assert.match((await save('folder-j')).summary,/기존 파일/);assert.deepEqual(await tree(),stored);
 await select('folder-h','folder-j');done=await result();assert.match(done.summary,/기존 파일 2장/);assert.deepEqual(await tree(),stored,'a mixed member batch resolves both destinations before duplicate checks');
 await page.reload();await seed(page);await artists();await page.evaluate(()=>FrommSaveFolder.ready);await watchAsk();await feed();
 assert.match((await save('folder-h')).summary,/기존 파일/);assert.equal(await page.evaluate(()=>pickerCalls.length),0,'persisted folders, no picker on reload');assert.deepEqual(await page.evaluate(()=>askCalls),[]);
 await page.evaluate(()=>writePermission='denied');const before=requests;assert.match((await save('folder-h')).summary,/쓰기 권한/);assert.equal(requests,before,'denied permission before details');await page.evaluate(()=>writePermission='granted');
 // Media is asked separately; "another folder" saves straight into it until 기본으로.
 await page.evaluate(()=>folderName='Media-pick');await click('folder-m');
 await answer({'#saveAskTitle':'채널 사진·영상을 처음 저장해요','[data-ask-path]':'Default-fixture › Media'},{choice:'other'});
 done=await result();assert.match(done.summary,/저장 완료/);assert.match(done.text,/저장 폴더 Media-pick/);
 assert.deepEqual(await page.evaluate(()=>pickerCalls),[{name:'Media-pick',active:true}],'the picker keeps the confirm click');
 await settings();const mediaPath=page.locator('[data-save-tab="media"] [data-tab-path]');
 await page.waitForFunction(()=>document.querySelector('[data-save-tab="media"] [data-tab-path]')?.textContent==='Media-pick');
 assert.equal(await page.locator('[data-save-tab="media"]').getAttribute('data-custom'),'true');
 await page.getByRole('button',{name:'미디어 기본 위치로',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('[data-save-tab="media"] [data-tab-path]')?.textContent==='Default-fixture › Media');assert.equal(await mediaPath.textContent(),'Default-fixture › Media');
 await close();
 done=await save('folder-m');assert.match(done.summary,/저장 완료/);assert.match(done.text,/Default-fixture › Media/);
 stored=await tree();assert.equal(stored.filter(name=>name.startsWith('Media-pick/')).length,1,'기본으로 keeps files in the picked folder');assert.equal(stored.filter(name=>name.startsWith('Default-fixture/Media/')).length,1);
 // Chat: closing the question keeps the selection; the next save asks again and writes per member.
 await page.route('**/artist-file/*',route=>route.fulfill({contentType:route.request().url().endsWith('sound')?'audio/mp4':route.request().url().endsWith('video')?'video/mp4':'image/jpeg',body:Buffer.alloc(2048,0x5a)}));
 await page.evaluate(async()=>{await setFilter('media');state.chatHistoryComplete=true;state.hasMoreMessages=false;state.messages=['image','video','sound'].map((type,i)=>({messageId:'artist-file-'+i,type,userType:'star',createdAt:1791534600000+i*1000,content:location.origin+'/artist-file/'+type}));state.chatMessages=state.messages;state.selected=new Set(state.messages.map(m=>m.messageId));buildMediaSequences();render();});
 await page.locator('#saveSelectedBtn').click();await ask.waitFor();assert.equal(await ask.locator('#saveAskTitle').textContent(),'채팅 사진·영상을 처음 저장해요');
 await page.keyboard.press('Escape');await ask.waitFor({state:'hidden'});await page.waitForFunction(()=>!state.mediaBulkSaving);
 assert.equal(await page.evaluate(()=>state.selected.size),3,'a closed question keeps the selection');assert.deepEqual(await tree(),stored);
 await page.locator('#saveSelectedBtn').click();await answer({'[data-ask-path]':'Default-fixture › Chat'});
 done=await result();assert.match(done.summary,/새로 저장 3개/);
 const chat=(await tree()).filter(name=>name.startsWith('Default-fixture/Chat/'));
 assert.equal(chat.length,3);assert.equal(chat.filter(name=>name.startsWith('Default-fixture/Chat/송하영/audio/')).length,1);assert.ok(chat.every(name=>name.startsWith('Default-fixture/Chat/송하영/')&&!name.endsWith('(empty)')));
 assert.deepEqual(await page.evaluate(()=>askCalls),['media','chat','chat']);
 // A former per-artist folder deleted on disk since then is skipped, not a stop (save notice NotFoundError).
 await page.evaluate(async()=>{await(await navigator.storage.getDirectory()).removeEntry('Jiwon-old',{recursive:true});state.room=state.rooms[1];state.selected=new Set(state.messages.map(m=>m.messageId));render();});
 await page.locator('#saveSelectedBtn').click();done=await result();assert.match(done.summary,/새로 저장 3개/);
 assert.equal((await tree()).filter(name=>name.startsWith('Default-fixture/Chat/박지원/')).length,3);
 await page.evaluate(()=>{state.room=state.rooms[0];});
 // Another account starts without folders. Two questions in one batch come one at a time;
 // closing the first cancels the one behind it.
 await page.evaluate(()=>{setActiveAuth('other-synthetic','other-device','other-account');pickerCalls.length=0;});await artists();await watchAsk();
 assert.equal(await page.evaluate(()=>FrommSaveFolder.name(currentAccountScope())),'');
 await page.evaluate(async()=>{await setFilter('live');});await feed();
 await select('folder-h','folder-m');await ask.waitFor();await page.keyboard.press('Escape');await page.waitForFunction(()=>!state.postBulkSaving);await page.waitForTimeout(150);
 assert.equal(await ask.isVisible(),false);assert.deepEqual(await page.evaluate(()=>askCalls),['media'],'the queued Artist question is cancelled too');assert.equal(await page.evaluate(()=>pickerCalls.length),0);
 await page.evaluate(()=>folderName='Other-fixture');await select('folder-h','folder-m');
 await answer({'#saveAskTitle':'채널 사진·영상을 처음 저장해요','[data-ask-path]':'기본 폴더 › Media'});
 await answer({'#saveAskTitle':'Artist 게시물을 처음 저장해요','[data-ask-path]':'Other-fixture › Artist'});
 done=await result();assert.match(done.summary,/저장 완료 · 2장/);
 const other=(await tree()).filter(name=>name.startsWith('Other-fixture/'));
 assert.equal(other.length,2);assert.equal(other.filter(name=>name.startsWith('Other-fixture/Artist/송하영/')).length,1);assert.equal(other.filter(name=>name.startsWith('Other-fixture/Media/')).length,1);
 // The remembered base folder was moved or deleted: forget it and ask again, saying so, instead of stopping.
 await page.evaluate(async()=>{await(await navigator.storage.getDirectory()).removeEntry('Other-fixture',{recursive:true});folderName='Other-moved';pickerCalls.length=0;});
 await click('folder-h');
 await answer({'#saveAskLead':'전에 고른 Other-fixture 폴더를 찾을 수 없어요. 다시 골라주세요','[data-ask-path]':'기본 폴더 › Artist'});
 done=await result();assert.match(done.summary,/저장 완료/);assert.match(done.text,/Other-moved › Artist › 송하영/);
 assert.deepEqual(await page.evaluate(()=>pickerCalls.map(call=>call.name)),['Other-moved']);
 done=await save('folder-m');assert.match(done.summary,/저장 완료/);assert.match(done.text,/Other-moved › Media/);
 assert.equal(await page.evaluate(()=>FrommSaveFolder.name(currentAccountScope())),'Other-moved');
 // The next question in this account has the usual lead again.
 await page.evaluate(async()=>{await setFilter('media');state.chatHistoryComplete=true;state.hasMoreMessages=false;state.messages=state.chatMessages=['image'].map((type,i)=>({messageId:'artist-file-other-'+i,type,userType:'star',createdAt:1791534700000+i*1000,content:location.origin+'/artist-file/'+type}));state.selected=new Set(state.messages.map(m=>m.messageId));buildMediaSequences();render();});await page.locator('#saveSelectedBtn').click();
 await answer({'#saveAskLead':'어디에 저장할까요? 한 번만 물어볼게요','[data-ask-path]':'Other-moved › Chat'});await result();
 assert.deepEqual(errors,[]);await context.close();console.log('PC tab folders: first-save questions, numbered member reuse, former per-artist and base-root duplicates, mixed batch, IDB reload, denial before details, other folder and 기본으로, chat cancel and member audio, queued questions, account isolation and moved/deleted folders PASS');
}finally{await browser.close();await server.close();}})().catch(error=>{console.error(error);process.exitCode=1;});
