'use strict';
// Existing API/media fixtures must also load the real new presentation assets.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../..'),bound=new WeakSet();
module.exports=async page=>{
 if(bound.has(page))return;bound.add(page);
 if(process.env.GLOWME_INSTALLED_MODE==='1')await page.addInitScript(()=>{
  const original=window.matchMedia.bind(window),mode=new EventTarget();
  Object.defineProperties(mode,{matches:{get:()=>true},media:{value:'(display-mode: standalone)'}});
  window.matchMedia=query=>query==='(display-mode: standalone)'?mode:original(query);
 });
 await page.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(!['viewer.test','localhost','127.0.0.1'].includes(url.hostname))return route.fallback();
  const file=require('./asset-path.cjs')(url.pathname);
  if(!['js/web-artist-picker.js','js/web-login.js','js/web-live-empty.js','js/web-live-alert.js','js/web-photo-dates.js','js/web-birthday-card.js','css/pc-screens.css','js/web-startup.js','js/web-live-record.js','js/web-canvas-observe.js','js/web-canvas-stage.js','js/web-mirror-glass.js','js/web-fan-nickname.js','js/web-artist-folder-switch.js','js/web-artists.js','js/web-morph-menu.js','css/glowme-controls.css','js/web-channel-photos.js','css/channel-photos.css','js/web-lightbox-browse.js','css/lightbox-browse.css','js/web-video-playlist.js','css/video-playlist.css','js/web-themes.js','css/themes.css','css/settings-panel.css','js/web-compact-player.js','css/compact-player.css','js/web-card-preview.js','css/card-preview.css','js/web-small-player.js','js/web-chat-audio.js','css/conversation.css','js/web-conversation-core.js','js/web-conversation.js','js/web-unread.js','js/web-video-download.js','css/glowme.css','js/web-ui-a11y.js','js/web-view-state.js','js/web-glass.js','js/web-card-glass.js','js/web-webgl-glass-gate.js','js/web-webgl-glass.js','js/web-glass-controls.js','js/web-glass-light.js','js/web-glass-material.js','js/web-save-folder.js','js/web-folder-open.js','css/folder-open.css','js/web-rail-lens.js','js/web-clear-controls.js','js/web-glass-settings.js','js/web-capsule-materialize.js','js/web-glowme.js','js/web-pwa.js','manifest.webmanifest'].includes(file)&&!/^vendor\/firebase\/conversation-10\.12\.2\.js$/.test(file)&&!/^vendor\/meapri\/(liquid-glass\.js|assets\/[a-zA-Z0-9_-]+\.js)$/.test(file)&&!/^vendor\/liquid-glass-webgl\/[a-z-]+\.js$/.test(file)&&!/^assets\/glowme\/[a-z0-9-]+\.(png|webp|mp3)$/.test(file))return route.fallback();
  const type=file.endsWith('.css')?'text/css':file.endsWith('.js')?'text/javascript':file.endsWith('.png')?'image/png':file.endsWith('.webp')?'image/webp':file.endsWith('.mp3')?'audio/mpeg':'application/manifest+json';
  return route.fulfill({contentType:type,body:fs.readFileSync(path.join(root,file))});
 });
};
