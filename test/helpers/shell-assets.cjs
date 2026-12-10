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
  const file=url.pathname.replace(/^\/fromm-viewer\//,'').replace(/^\//,'');
  if(!['web-startup.js','web-artist-folder-switch.js','web-artists.js','web-morph-menu.js','glowme-controls.css','web-channel-photos.js','channel-photos.css','web-lightbox-browse.js','lightbox-browse.css','web-video-playlist.js','video-playlist.css','web-themes.js','themes.css','settings-panel.css','web-compact-player.js','compact-player.css','web-card-preview.js','card-preview.css','web-small-player.js','web-chat-audio.js','conversation.css','web-conversation-core.js','web-conversation.js','web-unread.js','web-video-download.js','glowme.css','web-ui-a11y.js','web-view-state.js','web-glass.js','web-glass-controls.js','web-glass-light.js','web-glass-material.js','web-save-folder.js','web-folder-open.js','folder-open.css','web-rail-lens.js','web-clear-controls.js','web-glass-settings.js','web-capsule-materialize.js','web-glowme.js','web-pwa.js','manifest.webmanifest'].includes(file)&&!/^vendor\/firebase\/conversation-10\.12\.2\.js$/.test(file)&&!/^vendor\/meapri\/(liquid-glass\.js|assets\/[a-zA-Z0-9_-]+\.js)$/.test(file)&&!/^assets\/glowme\/[a-z0-9-]+\.(png|webp|mp3)$/.test(file))return route.fallback();
  const type=file.endsWith('.css')?'text/css':file.endsWith('.js')?'text/javascript':file.endsWith('.png')?'image/png':file.endsWith('.webp')?'image/webp':file.endsWith('.mp3')?'audio/mpeg':'application/manifest+json';
  return route.fulfill({contentType:type,body:fs.readFileSync(path.join(root,file))});
 });
};
