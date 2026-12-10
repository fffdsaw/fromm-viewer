import {mountLiquidGlassSwitch,mountLiquidGlassRange} from './web-artist-folder-switch.js?v=glass-preferences-20261127';
/* PC material preferences. Values only; no account or media data is stored. */
export const GLASS_KEY='fromm.pcGlass.v1';
export const glassPC=matchMedia('(min-width:701px) and (hover:hover) and (pointer:fine)');
const controls=[
 ['refraction','굴절',0,80,1,34,''],
 ['thickness','유리 두께',4,60,1,28,''],
 ['blur','흐림',0,6,.2,0,''],
 ['saturation','채도',80,150,1,100,'%'],
 ['chromatic','색수차',0,100,1,0,'%'],
 ['opacity','유리 밝기',0,60,1,28,'%'],
 ['specular','광택',0,60,2,0,'%']
];
const defaults=Object.freeze(Object.fromEntries([['enabled',true],...controls.map(([key,,,,,value])=>[key,value])]));
function normalize(input={}){
 const next={enabled:typeof input?.enabled==='boolean'?input.enabled:defaults.enabled};
 for(const[key,,min,max,step,value]of controls){
  const n=input?.[key];next[key]=typeof n==='number'&&Number.isFinite(n)?Number((Math.round(Math.max(min,Math.min(max,n))/step)*step).toFixed(2)):value;
 }
 return next;
}
let values={...defaults},stored=true,dialog=null,trigger=null,notifyTimer=0;
try{const saved=JSON.parse(localStorage.getItem(GLASS_KEY)||'null');if(saved)values=normalize(saved);}catch{stored=false;}
document.documentElement.classList.toggle('glass-disabled',!values.enabled);
const listeners=new Set();
let lastEnabled=values.enabled;
function emit(){
 cancelAnimationFrame(notifyTimer);notifyTimer=0;
 document.documentElement.classList.toggle('glass-disabled',!values.enabled);
 for(const fn of listeners)fn();
 if(lastEnabled!==values.enabled){
  lastEnabled=values.enabled;
  window.dispatchEvent(new Event('fromm-glass-enabled'));
 }
}
function save(){try{localStorage.setItem(GLASS_KEY,JSON.stringify(values));stored=true;}catch{stored=false;}}
function set(patch,{immediate=false,persist=true}={}){
 const next=normalize({...values,...patch});if(JSON.stringify(next)===JSON.stringify(values))return;
 values=next;if(persist)save();renderControls();
 // Coalesce only within a paint; a held slider remains live throughout a drag.
 if(immediate)emit();else if(!notifyTimer)notifyTimer=requestAnimationFrame(emit);
}
export const glassPreferences=Object.freeze({
 get value(){return {...values};},defaults,
 set,reset(){set(defaults,{immediate:true});},
 subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},
 get persistent(){return stored;}
});
window.FrommGlassSettings=glassPreferences;
const preferenceFaces=new WeakMap();
function syncPreferenceSwitch(input,options){
 if(!input)return;
 if(!preferenceFaces.has(input)){
  const track=document.createElement('span');
  track.className='glass-preference-switch';
  const canvas=document.createElement('canvas');
  canvas.className='glass-switch-art';
  canvas.setAttribute('aria-hidden','true');
  input.before(track);
  track.append(input,canvas);
  const face=mountLiquidGlassSwitch(track,{input,effectsEnabled:()=>values.enabled,canRender:()=>glassPC.matches});
  const change=()=>face.setChecked(input.checked);
  input.addEventListener('change',change);
  const refresh=face.refreshTheme,unsubscribe=glassPreferences.subscribe(refresh);
  window.addEventListener('fromm-theme-change',refresh);
  preferenceFaces.set(input,{
   face,
   destroy(){
    input.removeEventListener('change',change);
    window.removeEventListener('fromm-theme-change',refresh);
    unsubscribe();face.destroy();
    track.replaceWith(input);
   },
  });
 }
 preferenceFaces.get(input).face.setChecked(input.checked,options);
}
window.FrommPreferenceSwitch=Object.freeze({
 sync:syncPreferenceSwitch,
 destroy(input){preferenceFaces.get(input)?.destroy();preferenceFaces.delete(input);}
});
for(const input of document.querySelectorAll('#conversationStorageDialog[open] input[type=checkbox],.video-playlist-auto input'))syncPreferenceSwitch(input,{animate:false});
function statusText(){
 if(!stored)return '설정은 현재 창에 적용됩니다.';
 if(!values.enabled)return '유리 효과를 끕니다. 설정은 자동으로 저장됩니다.';
 if(['prefers-reduced-motion: reduce','prefers-reduced-transparency: reduce','forced-colors: active'].some(query=>matchMedia('('+query+')').matches))return '기기의 접근성 설정을 우선 적용합니다. 조절한 값은 저장됩니다.';
 return '사이드바와 동작 버튼은 고정 효과로 표시합니다. 버튼에는 굴절·색수차를 적용하지 않습니다. 조절 값은 나머지 유리 효과에 적용하고 자동 저장합니다.';
}
const rangeFaces=new Map();
function renderControls(){
 if(!dialog)return;
 dialog.querySelector('#glassEnabled').checked=values.enabled;
 glassSwitch?.setChecked(values.enabled,{animate:dialog.open&&category==='glass'});
 dialog.querySelector('fieldset').disabled=!values.enabled;
 for(const[key,,min,max,,,unit]of controls){
  const input=dialog.querySelector(`[name="${key}"]`);if(input.value!==String(values[key]))input.value=values[key];
  const fraction=(values[key]-min)/(max-min);
  input.style.setProperty('--glass-range-fill',`${fraction*100}%`);
  const range=input.parentElement;
  range.style.setProperty('--glass-range-position',fraction);
  const fillWidth=fraction===0?'0px':fraction===1?'100%':'var(--glass-range-center)';
  range.style.setProperty('--glass-range-fill-width',fillWidth);
  rangeFaces.get(input)?.update(fraction);
  dialog.querySelector(`[data-value="${key}"]`).textContent=values[key]+unit;
 }
 const note=dialog.querySelector('.glass-settings-note'),text=statusText();if(note.textContent!==text)note.textContent=text;
}
// v2: the PC window became a wide centred panel (2026-12-07), so a spot
// dragged for the old narrow panel is dropped; the last category is kept.
const POSITION_KEY='fromm.settingsPosition.v2',OLD_POSITION_KEY='fromm.settingsPosition.v1';
let glassSwitch=null,footer=null,position=null,category='general';
try{const saved=JSON.parse(localStorage.getItem(POSITION_KEY)||'null');if(Number.isFinite(saved?.x)&&Number.isFinite(saved?.y))position={x:saved.x,y:saved.y};const last=saved||JSON.parse(localStorage.getItem(OLD_POSITION_KEY)||'null');if(['general','theme','glass','advanced'].includes(last?.category))category=last.category;}catch{}
function bounds(){const v=window.visualViewport;return{x:v?.offsetLeft||0,y:v?.offsetTop||0,w:v?.width||innerWidth,h:v?.height||innerHeight};}
function placePanel(){
 if(!dialog?.open)return;
 const area=bounds(),r=dialog.getBoundingClientRect(),margin=12;
 // PC opens in the middle of the window; touch layouts keep their top-right spot.
 const desired=position||(glassPC.matches?{x:area.x+(area.w-r.width)/2,y:area.y+(area.h-r.height)/2}:{x:area.x+area.w-r.width-margin,y:area.y+Math.min(76,Math.max(margin,area.h-r.height-margin))});
 const x=Math.max(area.x+margin,Math.min(desired.x,area.x+area.w-r.width-margin));
 const y=Math.max(area.y+margin,Math.min(desired.y,area.y+area.h-r.height-margin));
 dialog.style.left=x+'px';dialog.style.top=y+'px';
}
function persistPosition(){try{localStorage.setItem(POSITION_KEY,JSON.stringify(position?{...position,category}:null));}catch{}}
function selectCategory(value,{focus=false}={}){
 category=value;
 dialog.dataset.category=value;
 for(const tab of dialog.querySelectorAll('[data-settings-tab]')){const active=tab.dataset.settingsTab===value;tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1;if(active&&focus)tab.focus();}
 for(const panel of dialog.querySelectorAll('[data-settings-panel]'))panel.hidden=panel.dataset.settingsPanel!==value;
 if(position)persistPosition();
 placePanel();
 window.FrommGlass?.sync();
}
function renderThemes(){
 if(!dialog)return;
 const themes=window.FrommThemes;
 for(const button of dialog.querySelectorAll('[data-theme-choice]'))button.setAttribute('aria-pressed',String(button.dataset.themeChoice===themes?.value));
 const note=dialog.querySelector('.theme-storage-note');
 note.textContent=themes?.persistent===false?'테마는 현재 창에 적용됩니다.':'선택한 테마는 이 브라우저에 저장됩니다.';
}
function placeInstall(){
 const button=document.querySelector('#installAppBtn');
 if(button&&dialog)dialog.querySelector('.settings-install').append(button);
 // Keep the existing desktop header placement; touch layouts get a footer
 // action so settings remain reachable with the narrow rail collapsed.
 if(footer){if(glassPC.matches)document.querySelector('#sidebar .rail-head')?.append(footer);else document.querySelector('#sidebar')?.append(footer);}
}
let cancelOrderDrag=()=>false;
function mountArtistOrderSettings(panel){
 const order=window.FrommArtistOrder;
 if(!order)return null;
 const section=document.createElement('section');section.className='artist-order-settings';
 const heading=document.createElement('div');heading.className='artist-folders-heading';
 const title=document.createElement('h3');title.id='artistOrderLabel';title.textContent='아티스트 순서 직접 정하기';
 const toggle=document.createElement('button');toggle.type='button';toggle.className='artist-folder-switch';toggle.id='artistOrderCustom';toggle.setAttribute('role','switch');toggle.setAttribute('aria-labelledby',title.id);toggle.setAttribute('aria-controls','artistOrderList');toggle.setAttribute('aria-checked','false');toggle.innerHTML='<canvas class="glass-switch-art" aria-hidden="true"></canvas>';
 heading.append(title,toggle);
 const note=document.createElement('p');note.setAttribute('role','status');
 const list=document.createElement('ol');list.className='artist-order-list';list.id='artistOrderList';list.setAttribute('aria-label','아티스트 순서');
 section.append(heading,note,list);panel.append(section);
 const switchControl=mountLiquidGlassSwitch(toggle,{onToggle:checked=>{order.setCustom(checked,state.rooms);},effectsEnabled:()=>values.enabled,canRender:()=>glassPC.matches});
 window.addEventListener('fromm-theme-change',()=>switchControl.refreshTheme());glassPreferences.subscribe(()=>switchControl.refreshTheme());
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let shown=null,listAnimation=null,drag=null,settle=null;
 const rows=()=>[...list.querySelectorAll('[data-artist-order]')];
 const ids=()=>rows().map(row=>row.dataset.artistOrder);
 function commit(next,focusId){
  order.setOrder(next);
  if(focusId)list.querySelector(`[data-artist-order="${CSS.escape(focusId)}"]`)?.focus({preventScroll:false});
 }
 // Pointer drag: the held card follows the pointer and the others slide aside.
 function begin(row,event){
  const items=rows(),from=items.indexOf(row),listTop=list.getBoundingClientRect().top;
  drag={row,id:event.pointerId,from,to:from,startY:event.clientY,offset:0,moved:false,items,
   tops:items.map(item=>item.getBoundingClientRect().top-listTop),heights:items.map(item=>item.getBoundingClientRect().height),scrollTop:scroller()?.scrollTop||0};
  row.setPointerCapture(event.pointerId);
 }
 const scroller=()=>list.closest('.glass-settings-body');
 function layout(){
  const {items,from,to,heights}=drag,size=heights[from];
  items.forEach((item,i)=>{if(item===drag.row)return;const shift=from<to&&i>from&&i<=to?-size:from>to&&i>=to&&i<from?size:0;item.style.transform=shift?`translateY(${shift}px)`:'';});
 }
 function track(clientY){
  const {items,from,tops,heights}=drag,last=items.length-1;
  // Keep the held card inside the list so its rounded frame stays intact.
  const delta=Math.max(-tops[from],Math.min(tops[last]+heights[last]-heights[from]-tops[from],clientY-drag.startY+((scroller()?.scrollTop||0)-drag.scrollTop)));
  drag.offset=delta;drag.row.style.transform=`translateY(${delta}px)`;
  const center=tops[from]+heights[from]/2+delta;let to=0;
  items.forEach((item,i)=>{if(i!==from&&tops[i]+heights[i]/2<center)to++;});
  if(to!==drag.to){drag.to=to;layout();}
 }
 function autoScroll(){
  if(!drag?.moved)return;const box=scroller();if(box){const r=box.getBoundingClientRect(),y=drag.lastY;const step=y<r.top+36?-8:y>r.bottom-36?8:0;if(step){box.scrollTop+=step;track(y);}}
  drag.frame=requestAnimationFrame(autoScroll);
 }
 function finish(cancel=false){
  const current=drag;drag=null;if(!current)return;
  cancelAnimationFrame(current.frame);
  const {row,items,from,tops,heights}=current,to=cancel?from:current.to;
  if(!current.moved){row.classList.remove('dragging');return;}
  // Glide the held card into its slot, then save the new order.
  const target=to>from?tops[to]+heights[to]-heights[from]-tops[from]:tops[to]-tops[from];
  if(cancel)items.forEach(item=>{item.style.transform='';});
  row.classList.add('settling');row.style.transform=target?`translateY(${target}px)`:'';
  const done=()=>{if(settle!==done)return;settle=null;row.classList.remove('dragging','settling');list.classList.remove('sorting');
   if(to===from){items.forEach(item=>{item.style.transform='';});return;}
   const next=ids();const [id]=next.splice(from,1);next.splice(to,0,id);commit(next,id);};
  settle=done;
  if(reduced.matches||Math.abs(target-current.offset)<1)done();else{row.addEventListener('transitionend',done,{once:true});setTimeout(done,260);}
 }
 list.addEventListener('pointerdown',event=>{
  const row=event.target.closest('[data-artist-order]');
  if(!row||drag||settle||event.button!==0)return;
  event.preventDefault();row.focus({preventScroll:true});begin(row,event);
 });
 list.addEventListener('pointermove',event=>{
  if(!drag||event.pointerId!==drag.id)return;drag.lastY=event.clientY;
  if(!drag.moved){if(Math.abs(event.clientY-drag.startY)<4)return;drag.moved=true;drag.row.classList.add('dragging');list.classList.add('sorting');drag.frame=requestAnimationFrame(autoScroll);}
  track(event.clientY);
 });
 for(const name of ['pointerup','lostpointercapture'])list.addEventListener(name,event=>{if(drag&&event.pointerId===drag.id)finish();});
 list.addEventListener('pointercancel',event=>{if(drag&&event.pointerId===drag.id)finish(true);});
 // Keyboard: Alt+↑/↓ moves the focused artist.
 list.addEventListener('keydown',event=>{
  const row=event.target.closest('[data-artist-order]');
  if(!row||drag||settle||!event.altKey||!['ArrowUp','ArrowDown'].includes(event.key))return;
  event.preventDefault();const next=ids(),from=next.indexOf(row.dataset.artistOrder),to=from+(event.key==='ArrowUp'?-1:1);
  if(to<0||to>=next.length)return;next.splice(to,0,next.splice(from,1)[0]);commit(next,row.dataset.artistOrder);
 });
 function paintRows(){
  const rooms=order.sortRooms(state.rooms||[]);list.replaceChildren();
  if(!rooms.length){const empty=document.createElement('li');empty.className='artist-order-empty';empty.textContent='구독한 아티스트가 표시되면 순서를 정할 수 있습니다.';list.append(empty);return;}
  for(const room of rooms){
   const id=order.roomId(room);if(!id)continue;
   const name=order.roomName(room)||'아티스트',row=document.createElement('li'),label=document.createElement('span');
   row.className='artist-order-row';row.dataset.artistOrder=id;row.tabIndex=0;row.setAttribute('aria-label',name+', Alt+위·아래 화살표로 순서 변경');
   label.className='artist-order-name';label.textContent=name;row.append(label);list.append(row);
  }
 }
 function refresh({snap=false}={}){
  // PC only, like the per-artist save folders.
  section.hidden=!glassPC.matches;
  if(drag)finish(true);
  const custom=order.custom(),changed=shown!==null&&shown!==custom;
  const animate=!snap&&changed&&!reduced.matches&&dialog?.open&&glassPC.matches;
  switchControl.setChecked(custom,{animate});
  note.textContent=custom?'아티스트를 끌어서 원하는 위치에 놓으세요. 왼쪽 아티스트 목록, 저장 폴더, 채널 멤버 메뉴에 같은 순서가 적용됩니다.':'꺼져 있으면 가나다순으로 표시합니다. 켜면 순서를 직접 정할 수 있습니다.';
  if(custom)paintRows();
  if(shown===custom&&!snap){shown=custom;return;}
  shown=custom;
  // Open and close the list like the per-artist folder list.
  const height=list.hidden?0:list.getBoundingClientRect().height;listAnimation?.cancel();listAnimation=null;
  if(animate){list.hidden=false;const target=custom?list.scrollHeight:0;const current=list.animate([{height:height+'px',opacity:custom?0:1},{height:target+'px',opacity:custom?1:0}],{duration:200,easing:'ease-out'});listAnimation=current;
   current.finished.then(()=>{if(listAnimation===current){list.hidden=!custom;listAnimation=null;if(!custom)list.replaceChildren();}}).catch(()=>{});}
  else{list.hidden=!custom;if(!custom)list.replaceChildren();}
 }
 // The settings Escape handler cancels a drag before it would close the panel.
 cancelOrderDrag=()=>{if(!drag)return false;finish(true);return true;};
 window.addEventListener('fromm-artist-order-change',()=>{if(section.isConnected&&!settle)refresh();});glassPC.addEventListener('change',()=>refresh({snap:true}));
 return ()=>refresh({snap:true});
}
// PC save locations (user choice 다, 2026-12-07): one base folder holds a folder
// per tab, each changeable here, plus member folders. The first save in a tab
// asks once (below). Older per-artist folders are kept but no longer used.
const folderIcons={
 folder:'<path d="M3 7V5a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/><path d="M3 9h18"/>',
 chat:'<path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H10l-4 3v-3H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z"/>',
 artist:'<circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/>',
 live:'<rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3"/>',
 media:'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>'};
const folderSvg=name=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${folderIcons[name]}</svg>`;
const saveTabs={chat:{label:'채팅',ask:'채팅 사진·영상을 처음 저장해요',member:true},artist:{label:'아티스트',ask:'Artist 게시물을 처음 저장해요',member:true},live:{label:'라이브',ask:'Replay를 처음 저장해요',member:false},media:{label:'미디어',ask:'채널 사진·영상을 처음 저장해요',member:false}};
function mountSaveFolderSettings(panel){
 const folder=window.FrommSaveFolder;
 if(!folder)return;
 const section=document.createElement('section');section.className='save-folder-settings';
 section.innerHTML=`<h3>저장 위치</h3><div class="save-folder-card">
 <div class="save-folder-row save-folder-base"><span class="save-folder-icon">${folderSvg('folder')}</span><div class="save-folder-copy"><h4>기본 폴더</h4><p role="status" data-base-path></p></div><button type="button" class="btn save-folder-change" data-base-choose>폴더 선택</button></div>
 <p class="save-folder-note">탭마다 저장되는 곳 · 기본 폴더 안에 자동으로 만들어요. 필요한 줄만 바꾸세요.</p>
 ${Object.entries(saveTabs).map(([id,tab])=>`<div class="save-folder-row" data-save-tab="${id}"><span class="save-folder-icon">${folderSvg(id)}</span><div class="save-folder-copy"><h4>${tab.label}</h4><p data-tab-path></p></div><button type="button" class="save-folder-reset" data-tab-reset aria-label="${tab.label} 기본 위치로" hidden>↺ 기본으로</button><button type="button" class="btn save-folder-change" data-tab-choose aria-label="${tab.label} 저장 폴더 변경">변경</button></div>`).join('')}
 <div class="save-folder-row save-folder-split"><div class="save-folder-copy"><h4 id="memberFoldersLabel">멤버별 폴더로 나누기</h4><p>채팅·아티스트 저장을 멤버 폴더로 나눠요. 이미 있는 1.하영 같은 폴더를 찾아서 그대로 써요.</p></div><button type="button" class="artist-folder-switch" id="memberFoldersEnabled" role="switch" aria-labelledby="memberFoldersLabel" aria-checked="true"><canvas class="glass-switch-art" aria-hidden="true"></canvas></button></div>
 </div><p class="save-folder-legacy" hidden></p>`;
 panel.append(section);
 const status=section.querySelector('[data-base-path]'),button=section.querySelector('[data-base-choose]'),legacy=section.querySelector('.save-folder-legacy');
 const toggle=section.querySelector('#memberFoldersEnabled');
 const switchControl=mountLiquidGlassSwitch(toggle,{onToggle:checked=>folder.setMemberSplit(currentAccountScope(),checked),effectsEnabled:()=>values.enabled,canRender:()=>glassPC.matches});
 glassPreferences.subscribe(()=>switchControl.refreshTheme());window.addEventListener('fromm-theme-change',()=>switchControl.refreshTheme());
 dialog.addEventListener('close',()=>switchControl.setChecked(folder.memberSplit(currentAccountScope()),{animate:false}));
 let switchAccount=null,ticket=0;
 function paint(path,text,member){path.textContent=text;if(member){const hint=document.createElement('span');hint.className='save-folder-member';hint.textContent=' › 멤버';path.append(hint);}}
 function refresh({snap=false}={}){
  section.hidden=!glassPC.matches;
  const account=currentAccountScope(),name=folder.name(account),split=folder.memberSplit(account),initial=switchAccount!==account,now=++ticket;
  status.textContent=name||'아직 선택한 폴더가 없습니다.';button.textContent=name?'폴더 변경':'폴더 선택';
  for(const row of section.querySelectorAll('[data-save-tab]')){
   const tab=row.dataset.saveTab,custom=folder.tabName(account,tab),path=row.querySelector('[data-tab-path]'),member=split&&saveTabs[tab].member;
   row.querySelector('[data-tab-reset]').hidden=!custom;row.dataset.custom=String(!!custom);
   paint(path,custom||[name||'기본 폴더',folder.tabs[tab]].join(' › '),member);
   void folder.describeTab(account,tab).then(text=>{if(now===ticket&&account===currentAccountScope()&&row.isConnected)paint(path,text,member);});
  }
  const count=folder.legacyArtistCount(account);legacy.hidden=!count;
  legacy.textContent=count?`예전에 아티스트별로 정한 폴더 ${count}개는 이제 새 저장에 쓰지 않아요. 그 폴더에 이미 있는 파일은 다시 받지 않도록 계속 확인해요.`:'';
  const animate=!snap&&!initial&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&dialog.open&&glassPC.matches;
  switchControl.setChecked(split,{animate});switchAccount=account;
 }
 button.onclick=async()=>{button.disabled=true;try{await folder.open(currentAccountScope(),{change:true});refresh();}catch(error){if(error.name!=='AbortError')status.textContent='폴더를 열지 못했습니다. 다시 선택해주세요.';}finally{button.disabled=false;}};
 for(const row of section.querySelectorAll('[data-save-tab]')){
  const tab=row.dataset.saveTab,choose=row.querySelector('[data-tab-choose]'),reset=row.querySelector('[data-tab-reset]');
  choose.onclick=async()=>{choose.disabled=true;try{await folder.chooseTab(currentAccountScope(),tab);}catch(error){if(error.name!=='AbortError')row.querySelector('[data-tab-path]').textContent='폴더를 열지 못했습니다. 다시 선택해주세요.';}finally{choose.disabled=false;}};
  // The reset button hides itself, so focus moves to the row's change button first.
  reset.onclick=async()=>{choose.focus();reset.disabled=true;try{await folder.useTabDefault(currentAccountScope(),tab);}finally{reset.disabled=false;}};
 }
 window.addEventListener('fromm-save-folder-change',()=>refresh());glassPC.addEventListener('change',()=>refresh());
 return ()=>refresh({snap:true});
}
// The one-time question on the first PC save in a tab, with the tab's folder
// inside the base folder preselected. Resolves with the answer, or rejects
// with AbortError when closed; the folder itself is opened by FrommSaveFolder.
let askDialog=null,askSwitch=null,askTurn=null;
function mountSaveFolderAsk(){
 askDialog=document.createElement('dialog');askDialog.id='saveFolderAskDialog';askDialog.setAttribute('aria-labelledby','saveAskTitle');askDialog.setAttribute('aria-describedby','saveAskLead');
 askDialog.innerHTML=`<div class="save-ask-head"><span class="save-ask-icon" aria-hidden="true"></span><div><h2 id="saveAskTitle"></h2><p id="saveAskLead">어디에 저장할까요? 한 번만 물어볼게요</p></div><button type="button" class="save-ask-close" aria-label="저장 취소"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
 <div class="save-ask-card"><div role="radiogroup" aria-label="저장 위치">
 <label class="save-ask-choice"><input type="radio" name="saveAskChoice" value="recommended" checked><span><b><span data-ask-path></span> <em>추천</em></b><small data-ask-hint></small></span></label>
 <label class="save-ask-choice"><input type="radio" name="saveAskChoice" value="other"><span><b>다른 폴더 고르기…</b><small>고른 폴더에 바로 저장해요</small></span></label></div>
 <div class="save-ask-split"><div><b id="saveAskSplitLabel">멤버별 폴더로 나누기</b><small data-ask-split-hint></small></div><button type="button" class="artist-folder-switch" id="saveAskSplit" role="switch" aria-labelledby="saveAskSplitLabel" aria-checked="true"><canvas class="glass-switch-art" aria-hidden="true"></canvas></button></div></div>
 <div class="save-ask-foot"><p>나중에 설정 › 일반 › 저장 위치에서 바꿀 수 있어요</p><button type="button" class="btn save-ask-confirm">저장</button></div>`;
 document.body.append(askDialog);
 askSwitch=mountLiquidGlassSwitch(askDialog.querySelector('#saveAskSplit'),{onToggle:checked=>askSwitch.setChecked(checked),effectsEnabled:()=>values.enabled,canRender:()=>glassPC.matches});
 window.addEventListener('fromm-theme-change',()=>askSwitch.refreshTheme());glassPreferences.subscribe(()=>askSwitch.refreshTheme());
 askDialog.querySelector('.save-ask-close').onclick=()=>askTurn?.(null);
 askDialog.querySelector('.save-ask-confirm').onclick=()=>askTurn?.({choice:askDialog.querySelector('[name="saveAskChoice"]:checked').value,split:askDialog.querySelector('#saveAskSplit').getAttribute('aria-checked')==='true'});
 askDialog.addEventListener('cancel',event=>{event.preventDefault();askTurn?.(null);});
}
window.FrommSaveFolderAsk=({tab,folder:name,base,member,split,missing})=>new Promise((resolve,reject)=>{
 if(!askDialog)mountSaveFolderAsk();
 const copy=saveTabs[tab]||saveTabs.media;
 askDialog.querySelector('#saveAskTitle').textContent=copy.ask;
 // A remembered folder that was moved or deleted: say so instead of the usual lead.
 askDialog.querySelector('#saveAskLead').textContent=missing?`전에 고른 ${missing} 폴더를 찾을 수 없어요. 다시 골라주세요`:'어디에 저장할까요? 한 번만 물어볼게요';
 askDialog.querySelector('.save-ask-icon').innerHTML=folderSvg(tab in folderIcons?tab:'folder');
 askDialog.querySelector('[data-ask-path]').textContent=[base||'기본 폴더',name].join(' › ');
 askDialog.querySelector('[data-ask-hint]').textContent=base?`기본 폴더 안에 ${name} 폴더 (이미 있으면 그대로 써요)`:`저장을 누르면 기본 폴더를 고르고, 그 안에 ${name} 폴더를 만들어요`;
 askDialog.querySelector('[data-ask-split-hint]').textContent=`예) ${name} › ${member||'멤버 이름'} — 이미 있는 폴더를 찾아 써요`;
 askDialog.querySelector('.save-ask-split').hidden=!copy.member;
 askDialog.querySelector('[value="recommended"]').checked=true;
 askSwitch.setChecked(split,{animate:false});
 askTurn=answer=>{askTurn=null;askDialog.close();answer?resolve(answer):reject(new DOMException('저장을 취소했어요.','AbortError'));};
 askDialog.showModal();askDialog.querySelector('.save-ask-confirm').focus();
});
export function mountGlassSettings(){
 if(trigger||!window.FrommGlowME)return;
 const sidebar=document.querySelector('#sidebar');footer=document.createElement('div');footer.className='glass-settings-footer';
 trigger=document.createElement('button');trigger.type='button';trigger.id='glassSettingsBtn';trigger.className='glass-settings-trigger';
 trigger.title='설정';trigger.setAttribute('aria-label','설정');trigger.setAttribute('aria-haspopup','dialog');trigger.setAttribute('aria-controls','glassSettingsDialog');
 trigger.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="m9 3-.5 2-1.5.9L5 5.4 3.4 8l1.5 1.5v1.8L3.4 13 5 15.6l2-.5 1.5.9.5 2h3l.5-2 1.5-.9 2 .5 1.6-2.6-1.5-1.7V9.5L17.6 8 16 5.4l-2 .5-1.5-.9L12 3H9Z" transform="translate(1.5 1.5)"/><circle cx="12" cy="12" r="3"/></svg>';
 footer.append(trigger);sidebar.querySelector('.rail-head')?.append(footer);
 dialog=document.createElement('dialog');dialog.id='glassSettingsDialog';dialog.setAttribute('aria-labelledby','glassSettingsTitle');dialog.setAttribute('aria-describedby','glassSettingsDescription');
 const categories={general:'일반',theme:'테마',glass:'유리 효과',advanced:'고급'};
 // PC left-menu icons; touch layouts keep text-only tabs (hidden by CSS).
 const icon=body=>`<svg class="settings-tab-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
 const tabIcons={general:icon('<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2.2"/><circle cx="10" cy="17" r="2.2"/>'),theme:icon('<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/>'),glass:icon('<path d="M12 3.5c3.5 4.2 6 7.4 6 10.3a6 6 0 0 1-12 0c0-2.9 2.5-6.1 6-10.3z"/><path d="M9.2 14.5a2.8 2.8 0 0 0 2.3 2.6"/>'),advanced:icon('<circle cx="6" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="18" cy="12" r="1.3" fill="currentColor"/>')};
 dialog.innerHTML=`<div class="glass-settings-head"><div><h2 id="glassSettingsTitle">설정</h2><p id="glassSettingsDescription">실제 화면을 보면서 조절하세요</p></div><button type="button" class="glass-settings-close" aria-label="설정 닫기">×</button></div>
 <div class="settings-layout"><nav class="settings-categories" role="tablist" aria-label="설정 카테고리">${Object.entries(categories).map(([id,label])=>`<button type="button" role="tab" id="settings-tab-${id}" aria-controls="settings-panel-${id}" data-settings-tab="${id}">${tabIcons[id]}${label}</button>`).join('')}</nav>
 <div class="glass-settings-body">
 <section role="tabpanel" id="settings-panel-general" aria-labelledby="settings-tab-general" data-settings-panel="general"><section class="settings-install" aria-label="앱 설치"><h3>앱으로 사용하기</h3><p>설치 가능한 환경이면 설치 버튼이 표시됩니다.</p></section><h3>대화 저장 · 알림</h3><p>전체 대화 입력창의 설정에서 관리할 수 있습니다.</p></section>
 <section role="tabpanel" id="settings-panel-theme" aria-labelledby="settings-tab-theme" data-settings-panel="theme" hidden><h3>테마</h3><p>선택하면 화면 전체에 바로 적용됩니다.</p><div class="theme-choices">${Object.entries(window.FrommThemes?.names||{glow:'Glow ME'}).map(([id,label])=>`<button type="button" data-theme-choice="${id}" aria-pressed="false"><span class="theme-swatch theme-swatch-${id}" aria-hidden="true"></span><span>${label}</span></button>`).join('')}</div><p class="theme-storage-note"></p></section>
 <section role="tabpanel" id="settings-panel-glass" aria-labelledby="settings-tab-glass" data-settings-panel="glass" hidden><label class="glass-settings-switch"><span>투명 유리 사용</span><span class="glass-switch-track"><span class="glass-switch-thumb" aria-hidden="true"></span><canvas class="glass-switch-art" aria-hidden="true"></canvas><input id="glassEnabled" type="checkbox" role="switch"></span></label>
 <div class="glass-settings-where"><span>이 막대로 바뀌는 곳</span><span class="glass-where-chip">펼침 메뉴</span><span class="glass-where-chip">저장 결과 카드</span><span class="glass-where-chip">맨 위로 · ↓ · 검색 버튼 (굴절 절반)</span></div>
 <div class="glass-settings-preview" role="img" aria-label="실제 유리 엔진 미리보기"><span class="glass-preview-pattern" aria-hidden="true">Aa · Fromm · 123</span><span class="glass-preview-scene" aria-hidden="true"><span class="glass-preview-photo"></span><span class="glass-preview-menu"><span>전체</span><span>영상</span><span class="glass-preview-on">사진</span><span>Artist</span><span>Replay</span></span><span class="glass-preview-card save-result-depth"><span class="glass-preview-ok">✓</span><span><b>10장 저장했어요</b><small>fromm › Media</small></span></span></span><span class="glass-preview-lens" aria-hidden="true"><svg class="glass-preview-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M6 11l6-6 6 6"/></svg></span><span class="glass-preview-caption">실제 엔진 미리보기</span></div>
 <fieldset aria-label="유리 효과 조절">${controls.map(([key,label,min,max,step,value,unit])=>`<div class="glass-setting"><label for="glass-${key}">${label}</label><output for="glass-${key}" data-value="${key}">${value}${unit}</output><span class="glass-range"><input id="glass-${key}" name="${key}" type="range" min="${min}" max="${max}" step="${step}" value="${value}"><canvas class="glass-range-art" aria-hidden="true"></canvas></span></div>`).join('')}</fieldset><p class="glass-settings-note" role="status"></p></section>
 <section role="tabpanel" id="settings-panel-advanced" aria-labelledby="settings-tab-advanced" data-settings-panel="advanced" hidden><h3>효과 동작</h3><p>동시 효과 수와 저사양·영상 재생 중 자동 제한을 해제했습니다. 직접 끄기와 기기의 접근성 설정은 유지합니다.</p><button class="btn settings-position-reset" type="button">설정창 위치 초기화</button><p>기본값 복원은 화면 설정만 변경합니다. 저장된 대화는 유지됩니다.</p></section>
 </div></div><div class="glass-settings-actions"><button type="button" class="btn glass-settings-reset">기본값 복원</button><button type="button" class="btn glass-settings-done">완료</button></div>`;
 const refreshArtistOrder=mountArtistOrderSettings(dialog.querySelector('#settings-panel-general'));
 const refreshSaveFolder=mountSaveFolderSettings(dialog.querySelector('#settings-panel-general'));
 document.body.append(dialog);placeInstall();
 const glassInput=dialog.querySelector('#glassEnabled');
 glassSwitch=mountLiquidGlassSwitch(glassInput.parentElement,{input:glassInput,canRender:()=>glassPC.matches});
 window.addEventListener('fromm-theme-change',glassSwitch.refreshTheme);
 dialog.addEventListener('close',()=>glassSwitch.setChecked(values.enabled,{animate:false}));
 trigger.onclick=()=>{if(!document.querySelector('#loginGate')?.classList.contains('hidden'))return;renderControls();renderThemes();refreshArtistOrder?.();refreshSaveFolder?.();if(!dialog.open){dialog.dataset.modal='true';dialog.showModal();selectCategory(category);placePanel();dialog.querySelector(`[data-settings-tab="${category}"]`).focus({preventScroll:true});}};
 const close=()=>dialog.close();dialog.querySelector('.glass-settings-close').onclick=close;dialog.querySelector('.glass-settings-done').onclick=close;
 // PC: the page behind is dimmed and blurred while settings are open (user
 // request 2026-12-07), so the window is modal and a click on the blurred
 // area closes it. Every change already applies live, so nothing is lost.
 let outside=false;
 const beyond=event=>{if(event.target!==dialog)return false;const r=dialog.getBoundingClientRect();return event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom;};
 dialog.addEventListener('pointerdown',event=>{outside=glassPC.matches&&event.button===0&&beyond(event);});
 dialog.addEventListener('click',event=>{if(outside&&beyond(event))close();outside=false;});
 dialog.querySelector('.glass-settings-reset').onclick=()=>{glassPreferences.reset();window.FrommThemes?.reset();position=null;try{localStorage.removeItem(POSITION_KEY);}catch{}placePanel();};
 dialog.querySelector('.settings-position-reset').onclick=()=>{position=null;try{localStorage.removeItem(POSITION_KEY);}catch{}placePanel();};
 dialog.querySelector('#glassEnabled').onchange=event=>set({enabled:event.target.checked},{immediate:true});
 for(const [key] of controls){
  const input=dialog.querySelector(`[name="${key}"]`);
  const face=mountLiquidGlassRange(input);
  if(face)rangeFaces.set(input,face);
  input.oninput=()=>{set({[key]:Number(input.value)});face?.pulse();};
  input.onchange=()=>emit();
 }
 dialog.addEventListener('close',()=>{for(const face of rangeFaces.values())face.stop();});
 window.addEventListener('fromm-theme-change',()=>{for(const face of rangeFaces.values())face.refreshTheme();});
 for(const button of dialog.querySelectorAll('[data-theme-choice]'))button.onclick=()=>{window.FrommThemes?.set(button.dataset.themeChoice);renderThemes();};
 for(const button of dialog.querySelectorAll('[data-settings-tab]'))button.onclick=()=>selectCategory(button.dataset.settingsTab);
 const tabs=dialog.querySelector('.settings-categories');
 tabs.addEventListener('keydown',event=>{const ids=Object.keys(categories),i=ids.indexOf(event.target.closest('[data-settings-tab]')?.dataset.settingsTab||category);let next;if(['ArrowRight','ArrowDown'].includes(event.key))next=(i+1)%ids.length;else if(['ArrowLeft','ArrowUp'].includes(event.key))next=(i+ids.length-1)%ids.length;else if(event.key==='Home')next=0;else if(event.key==='End')next=ids.length-1;else return;event.preventDefault();selectCategory(ids[next],{focus:true});});
 const head=dialog.querySelector('.glass-settings-head');let drag=null;
 head.addEventListener('pointerdown',event=>{if(event.pointerType==='touch'||event.button!==0||event.target.closest('button,input,a,select,textarea'))return;const r=dialog.getBoundingClientRect();drag={id:event.pointerId,x:event.clientX,y:event.clientY,left:r.left,top:r.top};head.setPointerCapture(event.pointerId);event.preventDefault();});
 head.addEventListener('pointermove',event=>{if(!drag||event.pointerId!==drag.id)return;position={x:drag.left+event.clientX-drag.x,y:drag.top+event.clientY-drag.y};placePanel();});
 const endDrag=()=>{if(!drag)return;drag=null;const r=dialog.getBoundingClientRect();position={x:r.left,y:r.top};persistPosition();};
 for(const name of ['pointerup','pointercancel','lostpointercapture'])head.addEventListener(name,endDrag);
 dialog.addEventListener('close',()=>{endDrag();emit();window.FrommGlass?.sync();const restore=()=>{if(document.querySelector('.app')?.inert||dialog.open)return;if(!trigger.checkVisibility())window.FrommGlowME?.setRailOpen(true,{focus:false});if(trigger.checkVisibility())trigger.focus({preventScroll:true});};restore();requestAnimationFrame(restore);});
 dialog.addEventListener('keydown',event=>{if(event.key!=='Tab'||dialog.dataset.modal!=='true')return;const items=[...dialog.querySelectorAll('button,input')].filter(e=>!e.matches(':disabled')&&e.tabIndex>=0&&e.checkVisibility()),first=items[0],last=items.at(-1);if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}});
 document.addEventListener('keydown',event=>{if(dialog.open&&event.key==='Escape'){event.stopImmediatePropagation();event.preventDefault();const menu=dialog.querySelector('.artist-folder-menu:not([hidden])');if(cancelOrderDrag()){}else if(menu){menu.hidePopover?.();menu.hidden=true;const button=menu.previousElementSibling;button.setAttribute('aria-expanded','false');button.focus();}else close();}},true);
 new MutationObserver(()=>{if(!document.querySelector('#loginGate')?.classList.contains('hidden')&&dialog.open)close();}).observe(document.querySelector('#loginGate'),{attributes:true,attributeFilter:['class']});
 window.addEventListener('fromm-theme-change',renderThemes);
 selectCategory(category);renderControls();renderThemes();describe();
}
// PC blurs the page behind the window, so its line no longer says to watch the page.
function describe(){const text=dialog?.querySelector('#glassSettingsDescription');if(text)text.textContent=glassPC.matches?'바꾼 값은 바로 적용되고 저장돼요':'실제 화면을 보면서 조절하세요';}
function viewport(){mountGlassSettings();placeInstall();describe();placePanel();emit();}
glassPC.addEventListener('change',viewport);window.addEventListener('resize',placePanel);window.visualViewport?.addEventListener('resize',placePanel);
window.addEventListener('storage',event=>{if(event.key!==GLASS_KEY&&event.key!==null)return;try{values=normalize(JSON.parse(event.newValue||'null')||defaults);renderControls();emit();}catch{}});
