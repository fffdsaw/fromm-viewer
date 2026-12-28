'use strict';
const assert=require('node:assert/strict');
// The save button's rim: while it saves, the ring lies on the button's edge in place of the white rim, and only the arrow is inside.
const rim=button=>button.evaluate(async el=>{
  const look=()=>{const b=el.getBoundingClientRect(),c=el.querySelector('.download-feedback-ring'),s=getComputedStyle(c),scale=c.ownerSVGElement.getBoundingClientRect().width/36,out=(parseFloat(s.r)+parseFloat(s.strokeWidth)/2)*scale;
    const i=c.ownerSVGElement.getBoundingClientRect(),off=Math.hypot(i.left+i.width/2-b.left-b.width/2,i.top+i.height/2-b.top-b.height/2);
    return {ring:c.checkVisibility({visibilityProperty:true,opacityProperty:true}),gap:+(b.width/2-out).toFixed(2),wide:+(parseFloat(s.strokeWidth)*scale).toFixed(1),off:+off.toFixed(2),rim:getComputedStyle(el).borderTopColor!=='rgba(0, 0, 0, 0)',arrow:el.querySelector('.download-feedback-arrow').checkVisibility(),size:[b.width,b.height]};};
  const rested=()=>Promise.all(el.getAnimations({subtree:true}).filter(a=>a.effect.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{}))),out={};
  out.before=look();for(const [name,ratio] of [['saving',.5],['one',null]]){setDownloadButtonFeedback(el,'active',ratio);await new Promise(requestAnimationFrame);await rested();out[name]=look();}
  setDownloadButtonFeedback(el);await new Promise(requestAnimationFrame);await rested();out.after=look();return out;
});
function checkRim({before,saving,one,after},size){
  assert.deepEqual([before.ring,before.rim,before.arrow,...before.size],[false,true,true,size,size],'at rest: '+JSON.stringify(before));
  for(const now of [saving,one])assert.ok(now.ring&&!now.rim&&now.arrow&&Math.abs(now.gap)<=.2&&now.off<=.2&&now.wide===2.5&&now.size[0]===size,'the ring is the rim: '+JSON.stringify(now));
  assert.deepEqual(after,before,'as it was');
}
module.exports={rim,checkRim};
