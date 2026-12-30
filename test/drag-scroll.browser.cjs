'use strict';
// PC, long lists while the pointer drags over them and while a conversation is read upwards (user report 2026-12-26: a drag
// selection down the page stuttered, and text boxes lagged as they went under the top bar), and photos that came up late on the
// way back up a photo, video or media tab (2026-12-27). Synthetic messages and photos only.
//   node test/drag-scroll.browser.cjs        SITE=<folder> checks another copy of the site
// Checked as anyone has it (the page drawn by the browser) and with the list's canvas switched on; LISTS=page or canvas: one of them.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const {serve,seed}=require('./helpers/phase3-fixture.cjs');
const svg='<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480"><rect width="640" height="480" fill="#94d9c4"/></svg>';
async function open(browser,server,mode){
 const context=await browser.newContext({viewport:{width:1200,height:700},deviceScaleFactor:1,serviceWorkers:'block'});
 await context.addInitScript(mode=>{localStorage.setItem('fromm.webglGlass.v1','on');if(mode)localStorage.setItem('fromm.canvasStage.v1',mode);},mode);
 const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/*',route=>{let u=new URL(route.request().url());if(u.pathname==='/__fromm_proxy')u=new URL(u.searchParams.get('url'));
  if(u.hostname==='fixture.test')return route.fulfill({contentType:'image/svg+xml',headers:{'access-control-allow-origin':'*','cache-control':'max-age=9999'},body:svg});
  if(u.hostname.endsWith('frommyarti.com'))return route.fulfill({contentType:'application/json',body:JSON.stringify({success:true,data:{messages:[],posts:[],isLast:true,channels:[]}})});
  return u.origin===new URL(server.url).origin?route.continue():route.abort();});
 await page.goto(server.url);await seed(page);
 return {page,context,errors};
}
const show=(page,filter,messages)=>page.evaluate(async([filter,messages])=>{state.selected.clear();state.messages=eval(messages);state.chatMessages=state.messages;
 state.chatHistoryComplete=true;state.hasMoreMessages=false;state.chatAutoTopPending=false;await setFilter(filter);render();FrommViewState.cancel();},[filter,messages]);
// One in three rows is several lines long: rows of words are not the 80px they count as far from the window.
const WORDS=`Array.from({length:290},(_,i)=>({messageId:'w'+i,type:'text',userType:i%4?'star':'fan',content:'합성 대화 '+i+(i%3?'':' 여러 줄로 이어지는 합성 문장입니다.'.repeat(6)),createdAt:1791534600000+i*60000}))`;
const PHOTOS=n=>`Array.from({length:${n}},(_,i)=>({messageId:'p'+i,type:'image',userType:'star',content:'https://fixture.test/p.svg?i='+i,createdAt:1791534600000+i*60000}))`;

(async()=>{const server=await serve(process.env.SITE?path.resolve(process.env.SITE):undefined),browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader'],...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{})});
try{
 for(const mode of process.env.LISTS==='page'?['']:process.env.LISTS==='canvas'?['on']:['','on']){
 const {page,context,errors}=await open(browser,server,mode),supported=await page.evaluate(()=>!!window.FrommCanvasStage?.supported),on=supported&&mode==='on';
 if(supported)await page.waitForFunction(mode=>FrommCanvasStage.glass&&FrommCanvasStage.on===(mode==='on'),mode);else if(mode){await context.close();break;}

 // 1. A conversation read upwards. Its rows take their own height half a window of them at a time, well before they come near:
 // one at nearly every step moved the page each time, and the top bar's glass was a frame late.
 await show(page,'all',WORDS);await page.evaluate(()=>renderChatWindow(filteredMessages(),280));await page.waitForFunction(()=>document.querySelectorAll('#timeline>.msg').length>=280);
 await page.evaluate(()=>{FrommViewState.cancel();scrollTo(0,document.documentElement.scrollHeight);});await page.waitForTimeout(900);
 const up=await page.evaluate(async()=>{const rows=[...document.querySelectorAll('#timeline>.msg')],o={steps:0,grew:0,least:1e9,jump:0},high=()=>document.documentElement.scrollHeight;let last=high();
  const frame=async()=>{await new Promise(requestAnimationFrame);await new Promise(r=>setTimeout(r));};
  for(let i=0;i<60;i++){const read=rows.find(r=>r.getBoundingClientRect().top>250),was=read.getBoundingClientRect().top;scrollBy(0,-90);for(let k=0;k<2;k++)await frame();
   o.steps++;o.jump=Math.max(o.jump,Math.abs(read.getBoundingClientRect().top-was-90));if(high()!==last){last=high();o.grew++;}
   // How far above the window the first row stands that is not laid out yet.
   const out=rows.filter(r=>r.getBoundingClientRect().bottom<0&&!r.firstElementChild.checkVisibility({contentVisibilityAuto:true})).pop();if(out)o.least=Math.min(o.least,-out.getBoundingClientRect().bottom/innerHeight);}
  return o;});
 assert.ok(up.grew>=4&&up.grew<=24,'rows take their height in groups, not one at every step: '+JSON.stringify(up));
 assert.ok(up.least>1.6,'and well before they come near: '+JSON.stringify(up));
 assert.ok(up.jump<1.5,'what is being read moves with the page only: '+JSON.stringify(up));
 // A row that has been near keeps its height: going back the same way moves nothing.
 const back=await page.evaluate(async()=>{const high=()=>document.documentElement.scrollHeight,was=high();let changes=0;for(let i=0;i<30;i++){scrollBy(0,240);await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));if(high()!==was)changes++;}return {changes,near:document.querySelectorAll('.list-near').length};});
 assert.ok(back.changes===0&&back.near>0&&back.near<290,'rows left behind keep their height: '+JSON.stringify(back));

 // The rows take their height and the page follows in one step: code that runs right after it, before the browser lays the frame out,
 // finds the message being read in its place (it was 149px off, and a restored place could stay so).
 const step=await page.evaluate(async()=>{const list=filteredMessages(),o=[];
  for(const [index,by] of [[150,-300],[90,400],[200,0]]){FrommViewState.cancel();renderChatWindow([],0);renderChatWindow(list,index);
   scrollBy(0,document.querySelector(`#timeline>.msg[data-message-id="${list[index].messageId}"]`).getBoundingClientRect().top-300+by);
   await Promise.resolve();await null;const read=[...document.querySelectorAll('#timeline>.msg')].find(r=>r.getBoundingClientRect().bottom>chatHeaderInset()+8),top=()=>read.getBoundingClientRect().top;
   let near=()=>document.querySelectorAll('.list-near').length;const was=[near(),top()];
   for(let i=0;i<5&&!near();i++)await new Promise(requestAnimationFrame);
   o.push({before:was[0],near:near(),off:+(top()-was[1]).toFixed(1)});await new Promise(r=>setTimeout(r,300));o.at(-1).later=+(top()-was[1]).toFixed(1);}
  return o;});
 assert.ok(step.every(s=>s.before===0&&s.near>10&&Math.abs(s.off)<=1&&Math.abs(s.later)<=1),'heights and place change together: '+JSON.stringify(step));

 // The list has changed and, before its rows are looked at, what is above them grows: the page catches up with that in the same step the
 // rows take their height in. The rows at the place it comes to are looked at too (they stayed as they were until the next scroll).
 const caught=await page.evaluate(async()=>{const list=filteredMessages(),o=[],line=document.querySelector('#timeline');
  for(const grow of [2600,1500]){FrommViewState.cancel();renderChatWindow([],0);renderChatWindow(list,150);
   const push=document.createElement('div');line.prepend(push);
   scrollBy(0,document.querySelector(`#timeline>.msg[data-message-id="${list[150].messageId}"]`).getBoundingClientRect().top-300);
   for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);await new Promise(r=>setTimeout(r,300));
   line.append(document.createElement('i'));await Promise.resolve();await null; // (a change of the list: looked at in the next frame)
   const read=[...line.children].find(r=>r.matches('.msg')&&r.getBoundingClientRect().bottom>chatHeaderInset()+8),top=()=>read.getBoundingClientRect().top,was=top(),y=scrollY;
   push.style.height=grow+'px';
   for(let i=0;i<6;i++)await new Promise(requestAnimationFrame);await new Promise(r=>setTimeout(r,300));
   const near=[...line.querySelectorAll(':scope>.msg:not(.chat-rich-message)')].filter(r=>{const b=r.getBoundingClientRect();return b.bottom>-innerHeight*1.9&&b.top<innerHeight*2.9;});
   o.push({grow,moved:Math.round(scrollY-y),off:+(top()-was).toFixed(1),rows:near.length,missed:near.filter(r=>!r.classList.contains('list-near')).length});}
  return o;});
 assert.ok(caught.every(c=>c.moved>1000&&Math.abs(c.off)<=1&&c.rows>10&&c.missed===0),'rows near the place the page has caught up with are looked at: '+JSON.stringify(caught));

 // 2. The message at the top of the window, asked for at every step of a scroll: found without looking at each row above it.
 const top=await page.evaluate(async()=>{const own=Element.prototype.getBoundingClientRect,o=[],scrolls=[document.documentElement.scrollHeight-2500,4000,900];
  for(const y of scrolls){FrommViewState.cancel();scrollTo(0,y);await new Promise(r=>setTimeout(r,500));
   const from=chatHeaderInset()+8,el=[...document.querySelectorAll('#timeline [data-message-id]')].find(e=>own.call(e).bottom>from),place=own.call(el).top;let looks=0;
   Element.prototype.getBoundingClientRect=function(){if(this.matches?.('.msg'))looks++;return own.call(this);};FrommViewState.capture();Element.prototype.getBoundingClientRect=own;
   scrollBy(0,y>3000?-1500:1500);await new Promise(r=>setTimeout(r,300));FrommViewState.enter('all');await FrommViewState.restore();await new Promise(r=>setTimeout(r,500));
   o.push({looks,off:Math.round(Math.abs(own.call(el).top-place))});}
  FrommViewState.cancel();return o;});
 assert.ok(top.every(t=>t.looks>0&&t.looks<=16&&t.off<=2),'the row being read, in a few looks: '+JSON.stringify(top));

 // 3. A drag over the photos down the page selects the cards it covers, all of them and no other.
 await show(page,'image',PHOTOS(4000));await page.waitForFunction(()=>document.querySelectorAll('#timeline>.media-card').length>=40);await page.evaluate(()=>scrollTo(0,0));await page.waitForTimeout(600);
 const start=await page.evaluate(()=>{const b=document.querySelectorAll('#timeline>.media-card')[1].getBoundingClientRect();return {x:Math.round(b.left+30),y:Math.round(b.top+40)};});
 await page.evaluate(()=>{const own=hasUsableMedia;window.__asked=0;hasUsableMedia=m=>{__asked++;return own(m);};window.__steps=0;const sync=syncDownloadSelection;syncDownloadSelection=()=>{__steps++;sync();};});
 await page.mouse.move(start.x,start.y);await page.mouse.down();await page.mouse.move(start.x+300,start.y+200,{steps:4});await page.waitForTimeout(200);
 await page.evaluate(()=>{__asked=__steps=0;}); // (the drag itself looks through the list once, as it starts)
 await page.mouse.move(900,694,{steps:4});
 await page.waitForFunction(()=>scrollY>1500,null,{timeout:120000});await page.mouse.move(900,400,{steps:3});await page.waitForTimeout(400);
 const drag=await page.evaluate(({x,y})=>{const l=Math.min(x,900),r=Math.max(x,900),t=y,b=400+scrollY,box=document.querySelector('.download-selection-box').getBoundingClientRect();
  const want=[...document.querySelectorAll('#timeline>[data-download-selection-key]')].filter(c=>{const k=c.getBoundingClientRect();return k.right>l&&k.left<r&&k.bottom+scrollY>t&&k.top+scrollY<b;}).map(c=>c.dataset.downloadSelectionKey).sort();
  return {want,got:[...state.selected].sort(),box:[box.left,box.right,box.bottom].map(Math.round),asked:__asked,steps:__steps};},start);
 await page.mouse.up();
 assert.ok(drag.got.length>=9,'the drag went down the page: '+drag.got.length);assert.deepEqual(drag.got,drag.want,'the cards the drag covers');
 assert.deepEqual(drag.box,[start.x,900,400],'the drawn box ends at the pointer');
 assert.ok(drag.steps>=3&&drag.asked<=drag.steps*3,'the select-all label does not go through all photos at each new row: '+JSON.stringify({steps:drag.steps,asked:drag.asked}));
 const marked=await page.evaluate(()=>[...document.querySelectorAll('#timeline>[data-download-selection-key]')].every(c=>{const s=state.selected.has(c.dataset.downloadSelectionKey);return c.classList.contains('selected')===s&&c.querySelector('.selection-toggle').getAttribute('aria-pressed')===String(s);}));
 assert.equal(marked,true,'every card shows whether it is selected');
 // The label's answer is the one the whole list gives.
 const label=await page.evaluate(()=>{const t0=1791534600000,out=[],keep=[state.filter,state.messages,state.chatMessages];
  state.messages=state.chatMessages=['image','video','sound','text','image'].flatMap((type,k)=>['star','fan'].map(userType=>({messageId:`m${k}${userType}`,type,userType,content:type==='text'?'합성':`https://fixture.test/${type}`,createdAt:t0+k})));
  for(const f of ['all','image','video','sound','media'])for(const pick of [[],['m0star'],['m0star','m4star'],['m1star'],['m2star'],['m0star','m1star','m2star','m4star'],['m0star','m1star','m2star','m4star','m3star','m0fan']]){
   state.filter=f;state.selected.clear();pick.forEach(id=>state.selected.add(id));const list=currentSelectableMedia(),want=list.length>0&&list.every(m=>state.selected.has(String(m.messageId)));updateSelectedCount();
   out.push([f,pick.length,want,document.querySelector('#selectAllBtn').textContent==='전체해제']);}
  [state.filter,state.messages,state.chatMessages]=keep;state.selected.clear();syncDownloadSelection();return out;});
 assert.deepEqual(label.filter(([,,want,got])=>want!==got),[],'전체선택/전체해제');assert.ok(label.some(l=>l[2])&&label.some(l=>!l[2]));

 // 4. The list drawn by a canvas: a selection redraws the part in the window at once and the rest when the page rests.
 let drawn='no canvas';
 if(on){
  // Where the canvas has just gone on to its next stretch, with the most of the list below the window.
  await page.evaluate(async()=>{FrommViewState.cancel();const c=document.querySelector('.canvas-stage-view'),top=c.style.top;for(let i=0;i<60&&c.style.top===top;i++){scrollBy(0,20);await new Promise(requestAnimationFrame);}});
  await page.waitForTimeout(1500);
  drawn=await page.evaluate(async()=>{const c=document.querySelector('.canvas-stage-view'),wait=ms=>new Promise(r=>setTimeout(r,ms)),frame=async()=>{await new Promise(requestAnimationFrame);await new Promise(r=>setTimeout(r));};
   const cards=[...document.querySelectorAll('#timeline>.media-card')],place=el=>{const b=el.getBoundingClientRect(),k=c.getBoundingClientRect();return [b.left-k.left,b.top-k.top,b.width];};
   // The upper edge of a card in the canvas (the last card may go on below the canvas).
   const look=el=>{const [x,y,w]=place(el),k=c.width/c.getBoundingClientRect().width,o=new OffscreenCanvas(60,60).getContext('2d',{willReadFrequently:true});o.drawImage(c,(x-3)*k,(y-3)*k,(w+6)*k,40*k,0,0,60,60);return o.getImageData(0,0,60,60).data;};
   const differ=(a,b)=>{let n=0;for(let i=0;i<a.length;i++)if(Math.abs(a[i]-b[i])>10)n++;return n;};
   const all=c.getBoundingClientRect(),near=cards.find(e=>{const b=e.getBoundingClientRect();return b.top<innerHeight/2&&b.bottom>innerHeight/2;}),far=cards.filter(e=>e.getBoundingClientRect().top<all.bottom-60).pop();
   const report=()=>{const r=FrommCanvasStage.report();return [r.paints,r.partPaints];},was=report(),pictures=[look(near),look(far)],o={below:(far.getBoundingClientRect().top-innerHeight)/innerHeight};
   for(const e of [near,far])state.selected.add(e.dataset.downloadSelectionKey);
   // The clock stands still for as long as only the first drawing is looked at.
   const now=performance.now();performance.now=()=>now;syncDownloadSelection();c.requestPaint();await frame();await frame();
   const first=report();o.first=[first[0]-was[0],first[1]-was[1]];o.near=differ(pictures[0],look(near));o.farYet=differ(pictures[1],look(far));
   // Going to where the last drawing did not reach: drawn at once, though the page scrolls.
   FrommViewState.cancel();scrollBy(0,far.getBoundingClientRect().top-innerHeight*.5);await frame();await frame();o.farSeen=differ(pictures[1],look(far));
   delete performance.now;state.selected.delete(far.dataset.downloadSelectionKey);syncDownloadSelection();await frame();await frame();const then=report();await wait(1600);const end=report();o.rest=[end[0]-then[0],end[1]-then[1]];
   state.selected.clear();syncDownloadSelection();return o;});
  assert.ok(drawn.below>.47,'a card well below the window: '+JSON.stringify(drawn));
  assert.ok(drawn.first[0]>=1&&drawn.first[0]===drawn.first[1]&&drawn.near>30&&drawn.farYet===0,'a selection draws the part in the window: '+JSON.stringify(drawn));
  assert.ok(drawn.farSeen>30,'a card that comes into view is up to date: '+JSON.stringify(drawn));
  assert.ok(drawn.rest[0]-drawn.rest[1]>=1,'the whole list once the page rests: '+JSON.stringify(drawn));
 }
 // 5. Every card the canvas is drawn with has its photo in it, down the page and back up, in small steps and after a jump: nothing comes
 // into view empty and fills in at the next drawing. Cards far away are still skipped by the browser.
 const VIDEOS=PHOTOS(400).replace("type:'image'","type:i%2?'video':'image'").replace('p.svg?i=','clip.mp4?i=');
 const whole={};
 if(on)for(const [tab,list] of [['image',PHOTOS(400)],['media',VIDEOS],['video',VIDEOS]]){
  await show(page,tab,list);await page.waitForFunction(()=>document.querySelectorAll('#timeline>.media-card').length>=120);
  await page.evaluate(()=>scrollTo(0,0));await page.waitForTimeout(700);
  whole[tab]=await page.evaluate(async()=>{const c=document.querySelector('.canvas-stage-view'),own=c.onpaint,o={drawn:0,cards:0,without:0,far:0},shows=e=>e.checkVisibility({contentVisibilityAuto:true});
   c.onpaint=e=>{const n=FrommCanvasStage.report().paints,all=c.getBoundingClientRect();
    const without=[...document.querySelectorAll('#timeline>.media-card')].filter(k=>{const b=k.getBoundingClientRect();return b.bottom>all.top&&b.top<all.bottom;}).map(k=>shows(k.querySelector('.thumb>:is(img,video)')));
    own.call(c,e);if(FrommCanvasStage.report().paints>n){o.drawn++;o.cards+=without.length;o.without+=without.filter(s=>!s).length;}};
   const go=async(by,steps)=>{for(let i=0;i<steps;i++){scrollBy(0,by);await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));}};
   await go(300,20);await go(-300,14);const y=scrollY;scrollTo(0,y+4200);await go(0,3);scrollTo(0,y);await go(0,3);
   c.onpaint=own;o.far=[...document.querySelectorAll('#timeline>.media-card.list-far')].filter(k=>!shows(k.querySelector('.thumb>:is(img,video)'))).length;return o;});
  assert.ok(whole[tab].drawn>=10&&whole[tab].cards>100,tab+': the canvas went along '+JSON.stringify(whole[tab]));
  assert.equal(whole[tab].without,0,tab+': no card is drawn without its photo '+JSON.stringify(whole[tab]));
  assert.ok(whole[tab].far>20,tab+': cards far away are still skipped '+JSON.stringify(whole[tab]));
 }
 assert.deepEqual(errors,[]);await context.close();
 console.log(`drag-scroll ok in ${browser.version()} (${on?'the list in a canvas':'as anyone has it'}): ${JSON.stringify({up,back,step,caught,top,drag:{selected:drag.got.length,steps:drag.steps,asked:drag.asked},drawn,whole})}`);}
}finally{await browser.close();await server.close();}})().catch(error=>{console.error(error);process.exitCode=1;});
