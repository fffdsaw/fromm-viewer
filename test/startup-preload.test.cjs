'use strict';
// Chrome stops its look-ahead file loading at a Content-Security-Policy meta tag, so
// the head lists every file the page loads, before the first parser-blocking script.
// Without the list each file waits for the one before it, which is slow right after a
// deploy, when nothing is cached. These checks keep the list equal to the real URLs.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const attr=(tag,name)=>tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1]??null;
const tags=[...html.matchAll(/<(script|link)\b[^>]*>/g)].map(m=>({tag:m[0],kind:m[1],at:m.index}));
const external=tags.filter(t=>t.kind==='script'&&attr(t.tag,'src'));
const classic=external.filter(t=>attr(t.tag,'type')!=='module').map(t=>attr(t.tag,'src'));
const modules=external.filter(t=>attr(t.tag,'type')==='module').map(t=>attr(t.tag,'src'));
const styles=tags.filter(t=>t.kind==='link'&&attr(t.tag,'rel')==='stylesheet').map(t=>attr(t.tag,'href'));
const hints=tags.filter(t=>t.kind==='link'&&['preload','modulepreload'].includes(attr(t.tag,'rel')))
 .map(t=>({rel:attr(t.tag,'rel'),as:attr(t.tag,'as'),href:attr(t.tag,'href'),priority:attr(t.tag,'fetchpriority'),at:t.at}));
const file=url=>path.join(root,url.split('?')[0]);
// Static imports only; dynamic import() loads on demand and is not hinted here.
function staticImports(url,seen){
 const dir=path.posix.dirname(url.split('?')[0]);
 for(const [,name] of fs.readFileSync(file(url),'utf8').matchAll(/^import\s+(?:[^'"]*?\sfrom\s+)?['"]\.\/([^'"]+)['"]/gm)){
  const next=path.posix.join(dir,name);
  if(!seen.includes(next)){seen.push(next);staticImports(next,seen);}
 }
 return seen;
}
const moduleGraph=modules.flatMap(url=>[url,...staticImports(url,[])]);

test('every script, style and module file is hinted after the CSP tag and before the first script',()=>{
 const csp=html.indexOf('http-equiv="Content-Security-Policy"'),firstScript=external[0].at;
 assert.ok(csp>0&&csp<firstScript,'the CSP meta tag comes before the first script');
 assert.ok(classic.length>=20&&styles.length>=9&&moduleGraph.length>=9,'the page still loads its usual files');
 const want=[...classic.map(href=>['preload','script',href]),...styles.map(href=>['preload','style',href]),...moduleGraph.map(href=>['modulepreload',null,href])];
 for(const [rel,as,href] of want){
  const hint=hints.find(h=>h.href===href);
  assert.ok(hint,`${href} has a hint with the same URL and version`);
  assert.equal(hint.rel,rel,`${href} uses rel=${rel}`);
  assert.equal(hint.as,as,`${href} is hinted as ${as||'a module'}`);
  assert.ok(hint.at>csp&&hint.at<firstScript,`${href} is hinted before the first script`);
 }
 assert.ok(hints.filter(h=>h.rel==='modulepreload').every(h=>h.priority==='low'),'module hints stay low priority');
});

test('no hint names a file or version the page does not load',()=>{
 const used=new Set([...classic,...styles,...moduleGraph]);
 const hrefs=hints.map(h=>h.href);
 assert.equal(new Set(hrefs).size,hrefs.length,'each file is hinted once');
 for(const href of hrefs){
  assert.ok(used.has(href),`${href} matches a tag or import exactly`);
  assert.ok(fs.existsSync(file(href)),`${href} exists`);
 }
});
