'use strict';
// On PC the first save in each tab asks once where to save (#saveFolderAskDialog).
// Tests about what gets saved answer it with real clicks, so a folder picker that
// follows the answer still has the click's user activation. The default answer,
// "another folder" without member folders, saves straight into the picked folder.
function autoAnswerSaveFolder(page,{choice='other',split=false}={}){
 let stopped=false;const answered=[];
 (async()=>{
  const open=page.locator('#saveFolderAskDialog[open]');
  while(!stopped){
   try{
    await open.waitFor({timeout:0});if(stopped)break;
    answered.push(await open.locator('#saveAskTitle').textContent());
    await open.locator(`[name="saveAskChoice"][value="${choice}"]`).check();
    const toggle=open.locator('#saveAskSplit');
    if(await toggle.isVisible()&&(await toggle.getAttribute('aria-checked')==='true')!==split)await toggle.click();
    await open.locator('.save-ask-confirm').click();
    await open.waitFor({state:'hidden',timeout:0});
   }catch{if(page.isClosed())break;}
  }
 })();
 return Object.assign(()=>{stopped=true;},{answered});
}
module.exports={autoAnswerSaveFolder};
