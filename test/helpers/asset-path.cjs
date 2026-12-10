'use strict';
// Maps a served URL path to the repository file. Page scripts live in js/ and styles in css/;
// a baseline page from before that move still asks for them at the top level, so map those too.
module.exports=pathname=>{
 const file=decodeURIComponent(pathname).replace(/^\/(?:fromm-viewer\/)?/,'');
 if(/^(web-[\w-]+\.js|mobile-sync-test\.js)$/.test(file))return 'js/'+file;
 if(/^[\w-]+\.css$/.test(file))return 'css/'+file;
 return file;
};
