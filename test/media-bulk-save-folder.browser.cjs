'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {serve,open,seed}=require('./helpers/phase3-fixture.cjs');
const {seedCollection}=require('./helpers/collection-fixture.cjs');

(async()=>{
 const server=await serve(),browser=await chromium.launch();
 try{
  const setup={newContext:async options=>{
   const context=await browser.newContext(options);
   await context.addInitScript(()=>{
    localStorage.setItem('fromm.glassEngine.v1',JSON.stringify({engine:'ybouane'}));
    window.pickerCalls=[];window.permissionCalls=[];
    window.folderName='Pictures-fixture';window.writePermission='granted';
    window.showDirectoryPicker=async ({mode})=>{
     pickerCalls.push({mode,active:navigator.userActivation.isActive});
     return (await navigator.storage.getDirectory()).getDirectoryHandle(folderName,{create:true});
    };
    FileSystemHandle.prototype.requestPermission=async function({mode}){
     permissionCalls.push({name:this.name,mode,active:navigator.userActivation.isActive});
     return writePermission;
    };
   });
   return context;
  }};
  const {page,context,errors}=await open(setup,process.env.FROMM_SAVE_FOLDER_PUBLIC_URL||server.url,{width:1440});
  const image='https://fixture.test/save-folder.svg';
  let detailCalls=0;
  const photo={id:'folder-photo',_channelId:'a',type:'image',isVisible:true,title:'폴더 사진',displayStartAt:1791534600000,urls:[image],thumbnail:{url:image}};
  await page.route('**/*',route=>{
   let url=new URL(route.request().url());if(url.pathname==='/__fromm_proxy')url=new URL(url.searchParams.get('url'));
   if(url.href===image)return route.fulfill({contentType:'image/svg+xml',headers:{'access-control-allow-origin':'*'},body:'<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12"><rect width="12" height="12" fill="#217b63"/></svg>'});
   if(url.pathname==='/media/posts/folder-photo'){detailCalls++;return route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({success:true,data:{post:photo}})});}
   return route.fallback();
  });
  async function channelPhoto(){
   await seedCollection(page,'channel',2,'a');
   await page.evaluate(post=>{channelVideoPage().posts.unshift(post);renderLiveView();},photo);
  }
  // Wraps the first-save question to count it; the dialog itself is answered with real clicks.
  const watchAsk=()=>page.evaluate(()=>{const ask=window.FrommSaveFolderAsk;window.askCalls=[];window.FrommSaveFolderAsk=options=>{askCalls.push(options);return ask(options);};});
  const ask=page.locator('#saveFolderAskDialog');
  const click=()=>page.locator('[data-channel-photo-download="folder-photo"]').click();
  async function result(message,folder){
   const sheet=page.locator('#saveResultModal');await sheet.waitFor();
   assert.match(await sheet.locator('#saveResultSummary').textContent(),message);
   const open=sheet.locator('#saveResultOpenFolder');
   if(folder){
    // PC folder saves offer 폴더 열기: the file window starts in the folder the photo went to (closing it changes nothing).
    await page.evaluate(()=>{window.openCalls=[];window.showOpenFilePicker=async options=>{openCalls.push(options.startIn?.name);throw new DOMException('closed','AbortError');};});
    await open.click();await page.waitForFunction(()=>openCalls.length===1);
    assert.deepEqual(await page.evaluate(()=>openCalls),[folder]);
    assert.equal(await sheet.isVisible(),true,'opening the folder keeps the sheet');
   }else if(folder===null)assert.equal(await open.isVisible(),false,'no 폴더 열기 without a saved file');
   await sheet.locator('#saveResultClose').click();await sheet.waitFor({state:'hidden'});
  }
  async function save(message,folder){await click();await result(message,folder);assert.equal(await ask.isVisible(),false);}
  async function settings(){
   await page.evaluate(()=>FrommGlowME.setRailOpen(true));
   await page.locator('#glassSettingsBtn').click();
  }
  const list=name=>page.evaluate(async path=>{
   let folder=await navigator.storage.getDirectory();for(const part of path)folder=await folder.getDirectoryHandle(part);
   const result=[];for await(const [file,handle] of folder.entries())if(handle.kind==='file')result.push({file,text:await (await handle.getFile()).text()});return result;
  },name);
  await channelPhoto();await watchAsk();
  // The first channel photo save asks once, with base › Media preselected. Closing it saves nothing.
  await click();await ask.waitFor();
  assert.equal(await ask.locator('#saveAskTitle').textContent(),'채널 사진·영상을 처음 저장해요');
  assert.equal(await ask.locator('[data-ask-path]').textContent(),'기본 폴더 › Media');
  assert.match(await ask.locator('[data-ask-hint]').textContent(),/기본 폴더를 고르고/);
  assert.equal(await ask.locator('[value="recommended"]').isChecked(),true);
  assert.equal(await ask.locator('.save-ask-split').isVisible(),false,'channel media is never split by member');
  assert.equal(await page.evaluate(()=>document.activeElement?.className),'btn save-ask-confirm');
  await page.keyboard.press('Escape');await ask.waitFor({state:'hidden'});
  await page.waitForFunction(()=>!state.postBulkSaving);
  assert.deepEqual(await page.evaluate(()=>pickerCalls),[]);assert.equal(detailCalls,0,'a closed question requests nothing');
  assert.equal(await page.evaluate(()=>FrommSaveFolder.asked(currentAccountScope(),'media')),false);
  await click();await ask.waitFor();await ask.locator('.save-ask-confirm').click();await result(/저장 완료/,'Media');
  assert.deepEqual(await page.evaluate(()=>pickerCalls),[{mode:'readwrite',active:true}],'the base folder picker keeps the confirm click');
  let files=await list(['Pictures-fixture','Media']);assert.equal(files.length,1);assert.match(files[0].text,/<svg/);
  assert.deepEqual(await list(['Pictures-fixture']),[],'the base folder itself stays tidy');
  await save(/기존 파일/,'Media');
  assert.equal(await page.evaluate(()=>pickerCalls.length),1);assert.equal(await page.evaluate(()=>askCalls.length),2,'asked once per tab, then never again');
  await page.reload();await seed(page);await channelPhoto();
  await page.evaluate(()=>FrommSaveFolder.ready);await watchAsk();
  await save(/기존 파일/);
  assert.deepEqual(await page.evaluate(()=>pickerCalls),[]);assert.deepEqual(await page.evaluate(()=>askCalls),[]);
  assert.deepEqual(await page.evaluate(()=>permissionCalls),[{name:'Pictures-fixture',mode:'readwrite',active:true}]);
  const fetched=detailCalls;
  await page.evaluate(()=>{window.writePermission='denied';});
  await save(/쓰기 권한/,null);
  assert.equal(detailCalls,fetched,'denying permission stops the save before requesting media');
  assert.equal(await page.evaluate(()=>pickerCalls.length),0);
  await page.evaluate(()=>{window.writePermission='granted';window.folderName='Changed-fixture';});
  await settings();await page.locator('[data-settings-tab="general"]').click();
  await page.getByRole('button',{name:'폴더 변경',exact:true}).click();
  await page.locator('#settings-panel-general [data-base-path]').getByText('Changed-fixture',{exact:true}).waitFor();
  await page.waitForFunction(()=>document.querySelector('[data-save-tab="media"] [data-tab-path]')?.textContent==='Changed-fixture › Media');
  await page.locator('[data-settings-tab="glass"]').click();
  await page.locator('.glass-preview-lens [data-glass-material="convex"]').waitFor();
  assert.equal(await page.getByLabel('광학 엔진').count(),0,'a saved experimental selection no longer replaces Meapri');
  await page.locator('#glassSettingsDialog .glass-settings-done').click();
  await save(/저장 완료/);
  files=await list(['Changed-fixture','Media']);
  assert.equal(files.length,1);assert.match(files[0].text,/<svg/);
  assert.equal((await list(['Pictures-fixture','Media'])).length,1,'changing the base keeps files in the old one');
  await page.evaluate(()=>setActiveAuth('other-token','other-device','other-fixture'));
  await settings();await page.locator('[data-settings-tab="general"]').click();
  await page.getByRole('button',{name:'폴더 선택',exact:true}).waitFor();
  assert.equal(await page.locator('[data-save-tab="media"] [data-tab-path]').textContent(),'기본 폴더 › Media');
  assert.equal(await page.evaluate(()=>FrommSaveFolder.asked(currentAccountScope(),'media')),false,'another account is asked again');
  assert.deepEqual(errors,[]);await context.close();
  console.log('Desktop first-save question and cancel, base › Media folder, reuse, IndexedDB reload, denied write, change base folder, account scope, and Meapri migration PASS');
 }finally{await browser.close();await server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
