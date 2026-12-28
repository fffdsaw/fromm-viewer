/* PC, 미디어 · 사진 · 영상 · 음성: a heading for each month in the grid, and a button that goes to a month or a day of what is
 * loaded so far. */
(() => {
 'use strict';
 const pc=matchMedia('(min-width:701px) and (hover:hover) and (pointer:fine)'),calm=matchMedia('(prefers-reduced-motion: reduce)');
 const icon=(path,size)=>`<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${path}"/></svg>`;
 const KINDS={media:['미디어','개'],image:['사진','장'],video:['영상','개'],sound:['음성','개']};
 const active=()=>pc.matches&&Object.hasOwn(KINDS,state.filter)&&!!state.room;
 const kind=()=>KINDS[state.filter]||KINDS.image,amount=n=>`${kind()[0]} ${(n||0).toLocaleString()}${kind()[1]}`;
 const two=n=>String(n).padStart(2,'0');
 const dayOf=m=>{const d=new Date(m.createdAt);return Number.isNaN(d.getTime())?'':`${d.getFullYear()}-${two(d.getMonth()+1)}-${two(d.getDate())}`;};
 const words=month=>`${month.slice(0,4)}년 ${Number(month.slice(5,7))}월`;
 // How many items a year, a month and a day have; the place of a month's and a day's first one in the list.
 let known={list:null,length:0,count:new Map(),first:new Map()};
 function items(){
  const list=state.infiniteList||[];
  if(known.list===list&&known.length===list.length)return known;
  const count=new Map(),first=new Map();
  list.forEach((m,i)=>{const day=dayOf(m);if(day)for(const key of [day.slice(0,4),day.slice(0,7),day]){count.set(key,(count.get(key)||0)+1);if(!first.has(key))first.set(key,i);}});
  return known={list,length:list.length,count,first};
 }

 // index.html asks for it before each card: only the first card of a month has one.
 function head(list,index){
  if(!active())return null;
  const month=dayOf(list[index]).slice(0,7);
  if(!month||index&&dayOf(list[index-1]).startsWith(month))return null;
  let el=document.querySelector(`#timeline>.photo-month[data-month="${month}"]`);
  if(!el){el=document.createElement('h2');el.className='photo-month';el.dataset.month=month;el.append(words(month)+' ',document.createElement('span'));}
  el.lastChild.textContent=amount(items().count.get(month));
  return el;
 }

 const row=document.querySelector('.pc-media-row'),button=document.createElement('button');
 button.type='button';button.id='photoDateBtn';button.hidden=true;button.setAttribute('aria-haspopup','dialog');button.setAttribute('aria-expanded','false');
 button.innerHTML=icon('M5 6h14v14H5zM5 10h14M9 3v4M15 3v4',17)+'<span></span>'+icon('m6 9 6 6 6-6',15);
 row?.querySelector('.pc-list-info')?.after(button);
 const pop=document.createElement('div');pop.id='photoDatePop';pop.hidden=true;pop.tabIndex=-1;pop.setAttribute('role','dialog');
 document.body.append(pop);
 // jumped: the month gone to, until the page is scrolled on (the last ones cannot come up to the top).
 let at='',tab='',jumped=null,mode='month',year=0,month=0,frame=0,going=0,found=null,isOpen=false,motion=null;

 function monthInView(){
  if(jumped&&Math.abs(scrollY-jumped.y)<2)return jumped.month;
  jumped=null;const line=chatHeaderInset()+60;let last='';
  for(const el of document.querySelectorAll('#timeline>.photo-month')){if(last&&el.getBoundingClientRect().top>line)break;last=el.dataset.month;}
  return last;
 }
 function place(){
  const box=button.getBoundingClientRect();
  pop.style.left=Math.max(12,Math.min(box.left,innerWidth-pop.offsetWidth-12))+'px';pop.style.top=Math.max(12,Math.min(chatHeaderInset()+10,innerHeight-pop.offsetHeight-12))+'px';
 }
 function sync(){
  const {list,count,first}=items(),show=active()&&count.size>0;
  button.hidden=!show;
  if(!show||tab!==state.filter)close(false,true);
  if(!show)return;
  for(const el of document.querySelectorAll('#timeline>.photo-month')){const text=amount(count.get(el.dataset.month));if(el.lastChild.textContent!==text)el.lastChild.textContent=text;}
  if(tab!==state.filter||!count.has(at)){tab=state.filter;at='';jumped=null;pop.setAttribute('aria-label',kind()[0]+' 날짜 고르기');name(dayOf(list[Math.min(...first.values())]).slice(0,7));}
  if(isOpen)draw();
  plan();
 }
 function name(now){if(now&&now!==at){at=now;button.querySelector('span').textContent=words(now);button.setAttribute('aria-label',kind()[0]+' 날짜 고르기, 지금 '+words(now));if(isOpen)draw();}}
 // The page is measured once for each frame, not after each step of the list's.
 const plan=()=>{if(!frame&&!button.hidden)frame=requestAnimationFrame(()=>{frame=0;if(active())name(monthInView());});};

 function draw(){
  const {count}=items(),years=[...count.keys()].filter(key=>key.length===4).map(Number).sort((a,b)=>a-b),lead=mode==='day';
  if(!years.length)return;
  year=Math.max(years[0],Math.min(year,years.at(-1)));
  const months=[...count.keys()].filter(key=>key.length===7).sort(),shown=`${year}-${two(month)}`;
  const cell=(go,label,n,on)=>`<button type="button" data-go="${go}"${n?'':' disabled'}${on?' aria-current="true"':''}>${label}<small>${n.toLocaleString()}${kind()[1]}</small></button>`;
  let body='';
  if(mode==='year')body=`<div class="photo-date-cells">${Array.from({length:years.at(-1)-years[0]+1},(_,i)=>years[0]+i).map(y=>cell(y,y+'년',count.get(String(y))||0,at.startsWith(String(y)))).join('')}</div>`;
  else if(mode==='month')body=`<div class="photo-date-cells">${Array.from({length:12},(_,i)=>{const key=`${year}-${two(i+1)}`;return cell(key,i+1+'월',count.get(key)||0,key===at);}).join('')}</div>`;
  else{
   const days=new Date(year,month,0).getDate();
   body=`<div class="photo-date-days">${[...'일월화수목금토'].map(d=>`<i aria-hidden="true">${d}</i>`).join('')}${'<i></i>'.repeat(new Date(year,month-1,1).getDay())}${Array.from({length:days},(_,i)=>{const key=`${shown}-${two(i+1)}`,n=count.get(key)||0;return `<button type="button" data-go="${key}"${n?'':' disabled'} aria-label="${month}월 ${i+1}일${n?' '+amount(n):''}">${i+1}</button>`;}).join('')}</div>`;
  }
  const back=mode==='month'?year>years[0]:lead&&months[0]<shown,on=mode==='month'?year<years.at(-1):lead&&months.at(-1)>shown,what=lead?'달':'해';
  const html=`<div class="photo-date-head"><button type="button" data-step="-1" aria-label="이전 ${what}"${back?'':' disabled'}>${icon('m15 18-6-6 6-6',18)}</button>
   <div><button type="button" data-mode="year" aria-expanded="${mode==='year'}">${year}년</button><button type="button" data-mode="month" aria-expanded="${mode==='month'}">${month}월</button></div>
   <button type="button" data-step="1" aria-label="다음 ${what}"${on?'':' disabled'}>${icon('m9 18 6-6-6-6',18)}</button></div>${body}`;
  if(pop.dataset.drawn===html)return;
  // More may have come while it is open: the keyboard stays where it was.
  const held=pop.contains(document.activeElement)&&document.activeElement!==pop?['go','step','mode'].map(k=>document.activeElement.dataset[k]&&`[data-${k}="${document.activeElement.dataset[k]}"]`).find(Boolean):'';
  pop.innerHTML=html;pop.dataset.drawn=html;pop.dataset.mode=mode;
  if(held)(pop.querySelector(held+':not(:disabled)')||pop).focus({preventScroll:true});
 }
 // As the Channel menu (web-morph-menu.js, the same curves; a little slower, as it is larger): it grows out of the button in a
 // circle, its rows come up one after the other, and it goes back into the button.
 function morph(opening){
  motion?.cancel();motion=null;
  if(calm.matches)return false;
  const box=pop.getBoundingClientRect(),from=button.getBoundingClientRect();
  const x=Math.max(0,Math.min(box.width,from.left+from.width/2-box.left)),y=Math.max(0,Math.min(box.height,from.top+from.height/2-box.top));
  const away={clipPath:`circle(0px at ${x}px ${y}px)`,opacity:0},here={clipPath:`circle(${Math.hypot(Math.max(x,box.width-x),Math.max(y,box.height-y))+70}px at ${x}px ${y}px)`,opacity:1};
  motion=pop.animate(opening?[away,here]:[here,away],opening?{duration:600,easing:'cubic-bezier(.34,1.56,.64,1)'}:{duration:240,easing:'cubic-bezier(.4,0,1,1)',fill:'forwards'});
  if(opening)[pop.firstElementChild,...pop.querySelectorAll('.photo-date-cells button')].forEach((part,i)=>part.animate([{opacity:0,transform:'translateY(6px)',offset:0}],{duration:260,delay:50+40*Math.ceil(i/4),easing:'cubic-bezier(.3,0,.2,1)',fill:'backwards'}));
  return true;
 }
 function open(){
  isOpen=true;mode='month';[year,month]=at.split('-').map(Number);pop.dataset.drawn='';pop.hidden=pop.inert=false;button.setAttribute('aria-expanded','true');draw();place();morph(true);
  (pop.querySelector('[aria-current]')||pop).focus({preventScroll:true});
 }
 function close(back=false,atOnce=false){
  const gone=()=>{motion?.cancel();motion=null;pop.hidden=true;};
  if(!isOpen){if(atOnce&&motion)gone();return;}
  isOpen=false;button.setAttribute('aria-expanded','false');if(back)button.focus({preventScroll:true});
  pop.inert=true;
  if(!atOnce&&morph(false))motion.onfinish=gone;else gone();
 }
 // It may be further down than the page goes so far.
 async function go(key,mark){
  const turn=++going,room=state.room,filter=state.filter,here=()=>turn===going&&active()&&state.room===room&&state.filter===filter;
  window.FrommViewState?.cancel();button.setAttribute('aria-busy','true');
  try{
   for(let tries=0;tries<200&&here();tries++){
    const index=items().first.get(key);if(index==null)return;
    if(state.infiniteRendered<=index){await appendInfiniteBatch(Math.ceil((index+1-state.infiniteRendered)/state.chunkSize),state.infiniteVersion,120);continue;}
    const card=document.querySelector(`#timeline>.media-card[data-message-id="${CSS.escape(String(state.infiniteList[index].messageId))}"]`),head=card?.previousElementSibling;
    if(!card)return;
    scrollElementBelowToolbar(!mark&&head?.matches('.photo-month')?head:card,'instant');
    jumped={month:key.slice(0,7),y:scrollY};name(jumped.month);
    if(mark){clearTimeout(found?.timer);found?.card.classList.remove('photo-found');card.classList.add('photo-found');found={card,timer:setTimeout(()=>card.classList.remove('photo-found'),1800)};}
    return;
   }
  }finally{if(turn===going)button.removeAttribute('aria-busy');}
 }
 button.addEventListener('click',()=>{if(isOpen)close();else open();});
 pop.addEventListener('click',event=>{
  const pressed=event.target.closest('button');if(!pressed)return;
  const {step,mode:part,go:key}=pressed.dataset;
  if(step){
   if(mode==='month')year+=Number(step);
   else{const months=[...items().count.keys()].filter(k=>k.length===7).sort(),now=`${year}-${two(month)}`,next=step>0?months.find(k=>k>now):months.findLast(k=>k<now);if(next)[year,month]=next.split('-').map(Number);}
   draw();
  }else if(part){mode=mode===part?'day':part;draw();}
  else if(key.length===4){year=Number(key);mode='month';draw();pop.focus({preventScroll:true});}
  else if(key.length===7){[year,month]=key.split('-').map(Number);mode='day';draw();pop.focus({preventScroll:true});void go(key,false);}
  else{close(true);void go(key,true);}
 });
 document.addEventListener('pointerdown',event=>{if(isOpen&&!pop.contains(event.target)&&!button.contains(event.target))close();},true);
 document.addEventListener('keydown',event=>{if(event.key==='Escape'&&isOpen){event.preventDefault();event.stopImmediatePropagation();close(true);}},true);
 pop.addEventListener('focusout',event=>{if(event.relatedTarget&&!pop.contains(event.relatedTarget)&&event.relatedTarget!==button)close();});
 addEventListener('scroll',plan,{passive:true});addEventListener('resize',()=>{plan();if(isOpen)place();});pc.addEventListener('change',sync);
 window.FrommPhotoDates=Object.freeze({head,sync});
})();
