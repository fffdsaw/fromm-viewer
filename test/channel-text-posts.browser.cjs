'use strict';
// Text-only Artist posts (PC): a text card among the media cards with nothing to select or save, and a
// window with the whole text. Phones keep the media-only list and still page past text-only pages.
// Synthetic posts only.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright'),fixture=require('./helpers/phase3-fixture.cjs');
const {contentFilter}=require('./helpers/collection-fixture.cjs');
const output=process.env.CHANNEL_TEXT_DIR||'/tmp/fromm-channel-text';

const thumb='https://fixture.test/photo.svg';
const at=hour=>`2026-12-19T${String(hour).padStart(2,'0')}:00:00+09:00`;
const SHORT='첫 줄 합성 인사 🌷\r\n둘째 줄입니다\r\n\r\n\r\n셋째 줄입니다';
const FULL=SHORT.replace(/\r\n/g,'\n')+'\n\n'+Array.from({length:30},(_,i)=>`${i+1}. 긴 합성 문장입니다.`).join('\n');
const text=(id,hour,content,author={id:'m-b',name:'합성 멤버 B'})=>({id,isVisible:true,createdAt:at(hour),author,content});
const album={id:'p1',isVisible:true,createdAt:at(9),author:{id:'m-a',name:'합성 멤버 A'},content:'합성 앨범',media:[1,2].map(i=>({mediaType:'image',url:thumb+'?a='+i,thumbnailUrl:thumb}))};
const video={id:'v1',isVisible:true,createdAt:at(8),author:{id:'m-a',name:'합성 멤버 A'},content:'합성 영상',mediaType:'video',mediaUrl:'https://fixture.test/artist.mp4',thumbnailUrl:thumb};
// The first page holds only text posts (and posts that never show); the media come on the next page.
const firstPage=[
  text('t1',12,SHORT),text('t2',11,'짧은 합성 글',{id:'m-c',name:'합성 멤버 C'}),
  {...text('hidden',10,'숨김 합성 글'),isVisible:false},{...text('official',10,'공식 합성 글'),isOfficialPost:true},
  text('blank',10,' \n  '),{id:'tail',isVisible:true,mediaType:'text'},
];

async function check(browser,server,width){
  const {page,context,errors}=await fixture.open(browser,server.url,{width,height:900});
  await context.grantPermissions(['clipboard-read','clipboard-write'],{origin:new URL(server.url).origin});
  const lists=[],details=[];
  await page.route('**/*',route=>{
    let u=new URL(route.request().url());if(u.pathname==='/__fromm_proxy')u=new URL(u.searchParams.get('url'));
    if(u.hostname!=='channel-api.frommyarti.com'||!/^\/posts(?:\/|$)/.test(u.pathname))return route.fallback();
    const json=(data,status=200)=>route.fulfill({status,headers:{'access-control-allow-origin':'*'},json:{success:status===200,data}});
    if(u.pathname==='/posts'){const cursor=u.searchParams.get('postId');lists.push(cursor);return json(cursor==='tail'?{posts:[album,video],isLast:true}:{posts:firstPage,isLast:false});}
    const id=u.pathname.split('/').at(-1);details.push(id);
    if(id==='t1')return json({post:text('t1',12,FULL)});
    if(id==='p1')return json({post:album});
    return json({},500);
  });
  await page.evaluate(async()=>{state.filter='live';await setLiveCenterMode('channel');});
  // Phones offer Artist only once chosen (a PC window made narrow), so they switch to it directly.
  if(width<700)await page.evaluate(()=>selectChannelMediaType('artist'));
  else await contentFilter(page,'artist');
  await page.waitForFunction(()=>channelVideoPage()?.isLast===true,null,{timeout:8000}).catch(async()=>{
    await page.locator('#channelLoadMore').click();await page.waitForFunction(()=>channelVideoPage()?.isLast===true);
  });
  await page.waitForFunction(()=>!channelVideoState.loading);
  assert.deepEqual(lists,[null,'tail'],'the list pages past the text-only page once');
  assert.deepEqual(await page.evaluate(()=>channelVideoPage().posts.map(p=>p.id).sort()),['artist:p1:image','artist:t1:text','artist:t2:text','artist:v1:video:-1'],
    'hidden, official and blank posts never become cards');
  const titles=()=>page.locator('.replay-card .replay-title').allTextContents();
  if(width<700){
    assert.deepEqual(await titles(),['합성 앨범','합성 영상'],'phones keep the media-only list');
    assert.equal(await page.locator('.channel-text-card').count(),0);
    assert.deepEqual(errors,[]);await context.close();return;
  }

  // The card: the start of the text with blank lines folded, the first line as title, "글" for the count.
  assert.deepEqual(await titles(),['첫 줄 합성 인사 🌷','짧은 합성 글','합성 앨범','합성 영상']);
  const card=page.locator('.channel-text-card').first();
  assert.equal(await card.locator('.channel-text-preview').textContent(),'첫 줄 합성 인사 🌷\n둘째 줄입니다\n셋째 줄입니다');
  assert.equal(await card.locator('.channel-text-badge').textContent(),'글');
  assert.match(await card.locator('.channel-photo-date').textContent(),/^합성 멤버 B · /);
  const lines=await card.locator('.channel-text-preview').evaluate(e=>Math.round(e.getBoundingClientRect().height/parseFloat(getComputedStyle(e).lineHeight)));
  assert.ok(lines>=3&&lines<=5,`the preview shows its three short lines (${lines})`);

  // Nothing to save: no save button or selection, and select all leaves text posts out.
  assert.equal(await page.locator('.channel-text-card :is(.replay-download,.selection-toggle,[data-channel-video-play])').count(),0);
  assert.equal(await page.locator('.channel-text-card.download-selectable').count(),0);
  assert.deepEqual(await page.evaluate(()=>downloadSelectionScope().items.map(p=>p.id)),['artist:p1:image','artist:v1:video:-1']);
  await page.keyboard.press('Control+a');
  await page.waitForFunction(()=>state.postSelected.size===2);
  await page.evaluate(()=>clearDownloadSelection());
  // Resting the pointer on it starts no video preview.
  await card.hover();await page.waitForTimeout(700);
  assert.equal(await page.locator('.channel-text-card .card-preview-video').count(),0);
  assert.deepEqual(details.filter(id=>id.startsWith('t')),[],'no post request before the text is opened');
  fs.mkdirSync(output,{recursive:true});await page.screenshot({path:`${output}/text-cards-${width}.png`});

  // A click anywhere on the card opens the whole text; the post itself is asked for once and its longer text shown.
  await card.locator('.replay-title').click();
  const dialog=page.getByRole('dialog',{name:'첫 줄 합성 인사 🌷'});await dialog.waitFor();
  assert.equal(await dialog.locator('.channel-text-name').textContent(),'합성 멤버 B');
  assert.match(await dialog.locator('.channel-text-when').textContent(),/ · 테스트 채널$/);
  await page.waitForFunction(full=>document.querySelector('.channel-text-body')?.textContent===full,FULL);
  assert.deepEqual(details.filter(id=>id==='t1'),['t1']);
  const box=await dialog.evaluate(d=>{const b=d.querySelector('.channel-text-body'),r=d.getBoundingClientRect();return {w:r.width,h:r.height,scrolls:b.scrollHeight>b.clientHeight,focus:document.activeElement===b};});
  assert.ok(box.w<=560.5&&box.h<=Math.min(900*.78,720)+.5&&box.scrolls,`a long text scrolls inside a 560px window (${JSON.stringify(box)})`);
  assert.ok(box.focus,'the text takes focus, so keys scroll it');
  await page.screenshot({path:`${output}/text-window-${width}.png`});
  // Select all stays inside the window; copy copies the whole text.
  await page.keyboard.press('Control+a');assert.equal(await page.evaluate(()=>state.postSelected.size),0);
  await dialog.getByRole('button',{name:'글 복사'}).click();
  await page.waitForFunction(()=>document.querySelector('.channel-text-status')?.textContent==='복사했습니다');
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),FULL);
  // Esc closes and gives focus back to the card.
  await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
  assert.equal(await page.evaluate(()=>document.activeElement?.dataset.channelTextOpen),'artist:t1:text');

  // Keyboard: Enter opens. A failed post request keeps the list's text.
  const second=page.locator('[data-channel-text-open="artist:t2:text"]');
  await second.focus();await page.keyboard.press('Enter');
  const shortDialog=page.getByRole('dialog',{name:'짧은 합성 글'});await shortDialog.waitFor();
  for(let i=0;i<50&&!details.includes('t2');i++)await page.waitForTimeout(100);
  assert.ok(details.includes('t2'));await page.waitForTimeout(300);
  assert.equal(await shortDialog.locator('.channel-text-body').textContent(),'짧은 합성 글');
  // A click outside the window closes it; so does ×.
  await page.mouse.click(30,450);await shortDialog.waitFor({state:'detached'});
  await second.click();await shortDialog.waitFor();
  await shortDialog.getByRole('button',{name:'닫기'}).click();await shortDialog.waitFor({state:'detached'});

  // Member choice applies to text posts too.
  const member=page.getByRole('button',{name:/^멤버 선택/}),memberMenu=page.getByRole('menu',{name:'Artist 멤버'});
  await member.click();await memberMenu.getByRole('menuitemradio',{name:'합성 멤버 C',exact:true}).click();await memberMenu.waitFor({state:'hidden'});
  assert.deepEqual(await titles(),['짧은 합성 글']);
  await member.click();await memberMenu.getByRole('menuitemradio',{name:'멤버 전체',exact:true}).click();await memberMenu.waitFor({state:'hidden'});

  // Leaving Channel closes an open text window.
  await card.click();await dialog.waitFor();
  await page.evaluate(()=>setLiveCenterMode('replay'));
  await page.waitForFunction(()=>!document.querySelector('.channel-text-dialog'));
  assert.deepEqual(errors,[]);
  await context.close();
}

(async()=>{
  const server=await fixture.serve(),browser=await chromium.launch({headless:true});
  try{for(const width of [1440,390]){await check(browser,server,width);console.log('Channel text posts passed',width);}}
  finally{await browser.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
