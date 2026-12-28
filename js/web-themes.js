/* Presentation preferences only: no account, message or media storage changes. */
(() => {
 'use strict';
 const key='fromm.theme.v1',lightKey='fromm.theme.light.v1',followKey='fromm.theme.follow.v1';
 const names={glow:'Glow ME',aqua:'Aqua',sky:'Sky',lavender:'Lavender',neutral:'Neutral',classic:'Classic · 그레이/핑크'};
 const isDark=name=>name==='classic',known=value=>Object.hasOwn(names,value)?value:'glow',system=matchMedia('(prefers-color-scheme: dark)');
 // chosen: what was picked. light: the last light one picked. follow: dark while the computer is dark (off unless turned on).
 let current='glow',chosen='glow',light='glow',follow=false,persistent=true;
 function apply(){
  current=!follow?chosen:system.matches?'classic':isDark(chosen)?light:chosen;
  document.documentElement.dataset.frommTheme=current;
  document.documentElement.style.colorScheme=isDark(current)?'dark':'light';
  const header=getComputedStyle(document.documentElement).getPropertyValue('--theme-header').trim();
  if(header)document.querySelector('meta[name="theme-color"]')?.setAttribute('content',header);
  window.dispatchEvent(new Event('fromm-theme-change'));
 }
 function save(){try{localStorage.setItem(key,chosen);localStorage.setItem(lightKey,light);localStorage.setItem(followKey,follow?'on':'off');persistent=true;}catch{persistent=false;}}
 function read(){
  try{chosen=known(localStorage.getItem(key));const last=known(localStorage.getItem(lightKey));light=isDark(chosen)?isDark(last)?'glow':last:chosen;follow=localStorage.getItem(followKey)==='on';}
  catch{persistent=false;chosen=light='glow';follow=false;}
 }
 function choose(value){
  chosen=known(value);if(!isDark(chosen))light=chosen;
  // A pick that the computer's mode would hide shows at once instead, and ends the following.
  if(follow&&isDark(chosen)!==system.matches)follow=false;
  save();apply();
 }
 read();apply();
 window.FrommThemes=Object.freeze({names:Object.freeze(names),get value(){return current;},get persistent(){return persistent;},get follow(){return follow;},
  set:choose,setFollow(on){follow=!!on;save();apply();},reset(){follow=false;choose('glow');}});
 window.addEventListener('storage',event=>{if([key,lightKey,followKey,null].includes(event.key)){read();apply();}});
 system.addEventListener('change',()=>{if(follow)apply();});

 // PC settings window (js/web-glass-settings.js draws the choices): light and dark ones apart, and the switch.
 function arrange(dialog){
  const panel=dialog.querySelector('#settings-panel-theme'),choices=panel?.querySelector('.theme-choices');
  if(!choices)return;
  const icons={light:'<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>',dark:'<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>'};
  for(const [kind,label] of [['light','밝은 테마'],['dark','어두운 테마']]){
   const title=document.createElement('h3');title.className='theme-kind';title.dataset.kind=kind;
   title.innerHTML=`<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${icons[kind]}</svg>${label}`;
   choices.querySelector(kind==='light'?'[data-theme-choice="glow"]':'[data-theme-choice="classic"]').before(title);
  }
  const classic=choices.querySelector('[data-theme-choice="classic"]>span:last-child');classic.className='theme-phone-name';
  classic.insertAdjacentHTML('afterend','<span class="theme-pc-name">Classic<small>검정 · 핑크</small></span>');
  const row=document.createElement('label');row.className='theme-follow';
  row.innerHTML='<span><b>컴퓨터의 다크 모드 따라가기</b><small id="themeFollowHelp">컴퓨터가 어두워지면 어두운 테마로, 밝아지면 원래 테마로 바뀌어요.</small></span><input id="themeFollow" type="checkbox" role="switch" aria-label="컴퓨터의 다크 모드 따라가기" aria-describedby="themeFollowHelp">';
  choices.after(row);
  const input=row.querySelector('input'),paint=animate=>{input.checked=follow;window.FrommPreferenceSwitch?.sync(input,{animate});panel.classList.toggle('theme-not-saved',!persistent);};
  input.addEventListener('change',()=>window.FrommThemes.setFollow(input.checked));
  window.addEventListener('fromm-theme-change',()=>paint(dialog.open));
  new MutationObserver(()=>{if(dialog.open)paint(false);}).observe(dialog,{attributes:true,attributeFilter:['open']});
  paint(false);
 }
 const ready=()=>{const dialog=document.querySelector('#glassSettingsDialog');if(!dialog)return false;arrange(dialog);return true;};
 const wait=()=>{if(ready())return;const watch=new MutationObserver(()=>{if(ready())watch.disconnect();});watch.observe(document.body,{childList:true});};
 if(document.body)wait();else document.addEventListener('DOMContentLoaded',wait,{once:true});
})();
