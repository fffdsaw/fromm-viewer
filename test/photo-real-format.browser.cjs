'use strict';
// Photos are named by their real format: a server can label PNG/WebP bytes image/jpeg,
// and a .jpg name on PNG bytes breaks the macOS Finder preview. Synthetic bytes, isolated OPFS.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {serve,open}=require('./helpers/phase3-fixture.cjs');
const {seedCollection}=require('./helpers/collection-fixture.cjs');
const png=Buffer.concat([Buffer.from('89504e470d0a1a0a0000000d49484452','hex'),Buffer.alloc(48,1)]);
const webp=Buffer.concat([Buffer.from('RIFF'),Buffer.from([40,0,0,0]),Buffer.from('WEBPVP8 '),Buffer.alloc(40,2)]);
(async()=>{const server=await serve(),browser=await chromium.launch();try{
 const setup={newContext:async options=>{const c=await browser.newContext(options);await c.addInitScript(()=>{
  window.showDirectoryPicker=async()=>(await navigator.storage.getDirectory()).getDirectoryHandle('Photo-fixture',{create:true});
  FileSystemHandle.prototype.requestPermission=async()=>'granted';
 });return c;}};
 const {page,context,errors}=await open(setup,server.url,{width:1440});
 // The byte check itself, with the brands Apple and Android cameras use.
 const kinds=await page.evaluate(()=>{const b=(...parts)=>new Uint8Array(parts.flatMap(p=>typeof p==='string'?[...p].map(c=>c.charCodeAt(0)):p));return [
  imageMimeFromBytes(b([0x89],'PNG',[13,10,26,10])),imageMimeFromBytes(b([0xFF,0xD8,0xFF,0xE0])),imageMimeFromBytes(b('GIF89a')),imageMimeFromBytes(b('RIFF',[0,0,0,0],'WEBP')),
  imageMimeFromBytes(b([0,0,0,24],'ftypheic')),imageMimeFromBytes(b([0,0,0,24],'ftypmif1')),imageMimeFromBytes(b([0,0,0,24],'ftypavif')),imageMimeFromBytes(b([0,0,0,24],'ftypisom')),imageMimeFromBytes(b('<svg'))];});
 assert.deepEqual(kinds,['image/png','image/jpeg','image/gif','image/webp','image/heic','image/heic','image/avif','','']);
 await page.route('**/*',route=>{
  let url=new URL(route.request().url());if(url.pathname==='/__fromm_proxy')url=new URL(url.searchParams.get('url'));
  // Both photos are served as image/jpeg; their bytes are PNG and WebP.
  if(url.pathname==='/real-a.jpg'||url.pathname==='/chat-real.jpg')return route.fulfill({contentType:'image/jpeg',headers:{'access-control-allow-origin':'*'},body:png});
  if(url.pathname==='/real-b.jpg')return route.fulfill({contentType:'image/jpeg',headers:{'access-control-allow-origin':'*'},body:webp});
  if(url.pathname==='/media/posts/real-photo')return route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({success:true,data:{post:{id:'real-photo',_channelId:'a',type:'image',isVisible:true,title:'형식',displayStartAt:1791534600000,urls:['https://fixture.test/real-a.jpg','https://fixture.test/real-b.jpg']}}})});
  return route.fallback();
 });
 const tree=()=>page.evaluate(async()=>{const out=[];async function walk(dir,prefix){for await(const[name,handle]of dir.entries()){if(handle.kind==='directory')await walk(handle,prefix+name+'/');else out.push(prefix+name);}}await walk(await(await navigator.storage.getDirectory()).getDirectoryHandle('Photo-fixture',{create:true}),'');return out.sort();});
 // Remember the base folder and answer the Media and Chat questions ahead.
 await page.evaluate(async()=>{const account=currentAccountScope();await FrommSaveFolder.open(account,{change:true});await FrommSaveFolder.useTabDefault(account,'media');await FrommSaveFolder.useTabDefault(account,'chat');});
 // An earlier save of the WebP photo under the served type's name (.jpg) counts as saved.
 await page.evaluate(async bytes=>{const base=await(await navigator.storage.getDirectory()).getDirectoryHandle('Photo-fixture');const media=await base.getDirectoryHandle('Media',{create:true});const writer=await(await media.getFileHandle('261009_형식_002.jpg',{create:true})).createWritable();await writer.write(new Uint8Array(bytes));await writer.close();},[...webp]);
 await seedCollection(page,'channel',1,'a');
 await page.evaluate(()=>{channelVideoState.mediaType='image';channelVideoState.pages.set(channelVideoPageKey(),{loaded:true,isLast:true,posts:[{id:'real-photo',_channelId:'a',type:'image',title:'형식',displayStartAt:1791534600000,thumbnail:{url:'https://fixture.test/photo.svg'}}]});renderLiveView();});
 await page.locator('[data-channel-photo-download="real-photo"]').click();
 const sheet=page.locator('#saveResultModal');await sheet.waitFor();await sheet.locator('#saveResultClose').click();await sheet.waitFor({state:'hidden'});
 assert.deepEqual(await tree(),['Media/261009_형식_002.jpg','Media/261009_형식_01.png'],'PNG bytes saved as .png (two-digit number); the WebP saved earlier as _002.jpg is not saved twice');
 // Chat photos: the streamed save reads the first bytes before naming the file.
 await page.evaluate(async()=>{await setFilter('media');state.chatHistoryComplete=true;state.hasMoreMessages=false;state.messages=state.chatMessages=[{messageId:'chat-real',type:'image',userType:'star',createdAt:1791534600000,content:'https://fixture.test/chat-real.jpg'}];state.selected=new Set(['chat-real']);buildMediaSequences();render();});
 await page.locator('#saveSelectedBtn').click();await sheet.waitFor();assert.match(await sheet.locator('#saveResultSummary').textContent(),/새로 저장 1개/);await sheet.locator('#saveResultClose').click();
 const chat=(await tree()).filter(name=>name.startsWith('Chat/'));
 assert.equal(chat.length,1);assert.match(chat[0],/\.png$/,'chat photo named by its PNG bytes: '+chat[0]);
 const bytes=await page.evaluate(async name=>{let dir=await(await navigator.storage.getDirectory()).getDirectoryHandle('Photo-fixture');const parts=name.split('/');for(const part of parts.slice(0,-1))dir=await dir.getDirectoryHandle(part);return [...new Uint8Array(await(await(await dir.getFileHandle(parts.at(-1))).getFile()).arrayBuffer())];},chat[0]);
 assert.deepEqual(Buffer.from(bytes),png,'the first chunk read for the name is still written');
 assert.deepEqual(errors,[]);await context.close();
 console.log('Photo real format: byte check, channel album .png and legacy .jpg skip, streamed chat photo .png with intact bytes PASS');
}finally{await browser.close();await server.close();}})().catch(error=>{console.error(error);process.exitCode=1;});
