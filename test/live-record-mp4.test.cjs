'use strict';
// The ordinary MP4 index a finished LIVE recording gets (js/web-live-record.js), on synthetic fragments: exact times and
// places for a recording of hours (past 4 GB), any chunk size, and Chrome's own file kept whenever something is unknown.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const context=vm.createContext({window:{},document:{getElementById:()=>null}});
vm.runInContext(fs.readFileSync(path.join(__dirname,'../js/web-live-record.js'),'utf8'),context);
// Browser bytes, not Node Buffers: Buffer.slice() shares memory where Uint8Array.slice() copies.
const create=()=>{const index=context.window.FrommRecordMp4();return {push:bytes=>index.push(new Uint8Array(bytes.buffer,bytes.byteOffset,bytes.length)),finish:steady=>index.finish(steady)};};
const u32=(...values)=>{const made=Buffer.alloc(values.length*4);values.forEach((value,i)=>made.writeUInt32BE(value>>>0,i*4));return made;};
const box=(type,...parts)=>{const body=Buffer.concat(parts);return Buffer.concat([u32(body.length+8),Buffer.from(type,'latin1'),body]);};
const wide=1<<24,long=value=>[Math.floor(value/2**32),value%2**32];
function trak(id,scale,entry){return box('trak',box('tkhd',u32(wide|3,0,0,0,0,id,0,0,0),Buffer.alloc(60)),box('mdia',box('mdhd',u32(wide,0,0,0,0,scale,0,0,0)),box('hdlr',Buffer.alloc(24)),
 box('minf',box('dinf',Buffer.alloc(8)),box('stbl',box('stsc',u32(0,0)),box('stts',u32(0,0)),box('stsz',u32(0,0,0)),box('stco',u32(0,0)),box('stsd',u32(0,1),box(entry,Buffer.alloc(78)))))));}
const head=Buffer.concat([box('ftyp',Buffer.from('isomavc3')),box('moov',box('mvhd',u32(wide,0,0,0,0,1000,0,0),Buffer.alloc(80)),trak(1,30000,'avc3'),trak(2,48000,'mp4a'),
 box('mvex',box('trex',u32(0,1,1,0,0,0)),box('trex',u32(0,2,1,0,0,0))))]);
// One fragment as Chrome writes them: a key picture, more pictures and the sound of the same span.
function fragment(number,videoStart,audioStart,{pictures=90,length=1000,size=6000,sounds=141,flags=0x305}={}){
 const video=Array.from({length:pictures},(_,i)=>u32(length,size+i)),audio=Array.from({length:sounds},()=>u32(1024,300));
 const run=(where,has,first,rows)=>box('trun',u32(wide|has,rows.length,where,...first),...rows);
 const build=where=>box('moof',box('mfhd',u32(0,number)),box('traf',box('tfhd',u32(0x20020,1,0x1010000)),box('tfdt',u32(wide,...long(videoStart))),run(where,flags,[0x2000000],video)),
  box('traf',box('tfhd',u32(0x20020,2,0x2000000)),box('tfdt',u32(wide,...long(audioStart))),run(where+video.reduce((sum,row)=>sum+row.readUInt32BE(4),0),0x301,[],audio)));
 const moof=build(build(0).length+8),bytes=video.reduce((sum,row)=>sum+row.readUInt32BE(4),0)+sounds*300;
 return {moof,mdat:bytes+8,video:moof.length+8};
}
function boxes(bytes,from=8){const found={};for(let p=from;p<bytes.length;){const size=bytes.readUInt32BE(p),type=bytes.toString('latin1',p+4,p+8);(found[type]??=[]).push(bytes.subarray(p,p+size));p+=size;}return found;}
const inside=(bytes,...types)=>types.reduce((at,type)=>boxes(at)[type][0],bytes),table=(bytes,from,width)=>{const rows=[];for(let p=from+4;p<bytes.length;p+=width*4)rows.push(Array.from({length:width},(_,i)=>bytes.readUInt32BE(p+i*4)));assert.equal(rows.length,bytes.readUInt32BE(from));return rows;};

test('three hours past 4 GB: one media block and exact 64-bit places, times and key pictures',()=>{
 const index=create(),zeros=Buffer.alloc(1<<20),places=[];index.push(head);let at=head.length,count=0;
 for(let start=0;start<3*3600*30000;start+=90*1000){const part=fragment(++count,start,count===1?0:(count-1)*144000,{size:13000});
  places.push(at+part.video);index.push(part.moof);const mdat=Buffer.concat([u32(part.mdat),Buffer.from('mdat')]);index.push(mdat);
  for(let left=part.mdat-8;left>0;){const step=Math.min(left,zeros.length);index.push(zeros.subarray(0,step));left-=step;}at+=part.moof.length+part.mdat;}
 assert.ok(at>2**32,'past 4 GB: '+at);const end=index.finish(true);assert.ok(end);
 assert.equal(end.position,box('ftyp',Buffer.from('isomavc3')).length);const start=Buffer.from(end.start);assert.equal(start.readUInt32BE(0),1);assert.equal(start.toString('latin1',4,8),'mdat');assert.equal(Number(start.readBigUInt64BE(8)),at-end.position,'the media block ends where the index begins');
 const tail=Buffer.from(end.tail);assert.equal(tail.toString('latin1',4,8),'moov');assert.equal(tail.readUInt32BE(0),tail.length);assert.equal(boxes(tail).mvex,undefined,'no fragments announced');
 assert.equal(Number(inside(tail,'mvhd').readBigUInt64BE(32)),3*3600*1000+8,'the last sound packet ends 8 ms after the picture');
 const [video,audio]=boxes(tail).trak,stbl=inside(video,'mdia','minf','stbl');assert.equal(Number(inside(video,'mdia','mdhd').readBigUInt64BE(32)),3*3600*30000);assert.equal(Number(inside(video,'tkhd').readBigUInt64BE(36)),3*3600*1000);
 assert.equal(inside(stbl,'stsd').toString('latin1',20,24),'avc1');const offsets=table(inside(stbl,'co64'),12,2).map(([high,low])=>high*2**32+low);assert.deepEqual(offsets,places);
 assert.deepEqual(table(inside(stbl,'stts'),12,2),[[count*90,1000]]);assert.deepEqual(table(inside(stbl,'stsc'),12,3),[[1,90,1]]);assert.equal(table(inside(stbl,'stsz'),16,1).length,count*90);
 assert.deepEqual(table(inside(stbl,'stss'),12,1).slice(0,3),[[1],[91],[181]]);
 const sound=inside(audio,'mdia','minf','stbl');assert.equal(boxes(sound).stss,undefined);assert.equal(Number(inside(audio,'mdia','mdhd').readBigUInt64BE(32)),(count-1)*144000+141*1024);
 // 141 packets fill 144384 ticks but the next fragment starts at 144000: the last packet of each gives way, so sound never drifts.
 assert.deepEqual(table(inside(sound,'stts'),12,2).slice(0,3),[[140,1024],[1,640],[140,1024]]);
});
test('chunk borders do not matter and a changed picture size keeps avc3',()=>{
 const one=fragment(1,0,0),two=fragment(2,90000,144384),whole=Buffer.concat([head,one.moof,Buffer.concat([u32(one.mdat),Buffer.from('mdat'),Buffer.alloc(one.mdat-8)]),two.moof,Buffer.concat([u32(two.mdat),Buffer.from('mdat'),Buffer.alloc(two.mdat-8)])]);
 const read=step=>{const index=create();for(let p=0;p<whole.length;p+=step)index.push(whole.subarray(p,p+step));return index.finish(false);},all=read(whole.length);
 for(const step of [1009,4099,65536])assert.deepEqual(Buffer.from(read(step).tail),Buffer.from(all.tail),'chunks of '+step);
 assert.equal(inside(boxes(Buffer.from(all.tail)).trak[0],'mdia','minf','stbl','stsd').toString('latin1',20,24),'avc3');
});
test('fragments without a picture or without sound do not end the index',()=>{
 const media=part=>Buffer.concat([u32(part.mdat),Buffer.from('mdat'),Buffer.alloc(part.mdat-8)]),index=create();index.push(head);
 // Chrome writes such a fragment with an empty run at time 0; the next one goes on where the last sample ended.
 for(const part of [fragment(1,0,0),fragment(2,90000,0,{sounds:0}),fragment(3,0,144384,{pictures:0}),fragment(4,180000,288768)]){index.push(part.moof);index.push(media(part));}
 const [video,audio]=boxes(Buffer.from(index.finish(true).tail)).trak,length=trak=>Number(inside(trak,'mdia','mdhd').readBigUInt64BE(32));
 assert.equal(length(video),270000);assert.equal(length(audio),288768+144384);
 assert.equal(table(inside(video,'mdia','minf','stbl','co64'),12,2).length,3);assert.equal(table(inside(audio,'mdia','minf','stbl','stsz'),16,1).length,3*141);
});
test('an unknown or unfinished layout keeps the recorder\'s own file',()=>{
 const part=fragment(1,0,0),media=Buffer.concat([u32(part.mdat),Buffer.from('mdat'),Buffer.alloc(part.mdat-8)]),end=(...parts)=>{const index=create();for(const bytes of parts)index.push(bytes);return index.finish(true);};
 assert.ok(end(head,part.moof,media));
 assert.equal(end(head),null,'nothing recorded');assert.equal(end(head,part.moof,media.subarray(0,500)),null,'cut inside the media');
 assert.equal(end(Buffer.from([0x1a,0x45,0xdf,0xa3,...Buffer.alloc(40)])),null,'WebM');
 const reordered=fragment(1,0,0,{flags:0xb05});assert.equal(end(head,reordered.moof,media),null,'reordered pictures');
 const late=fragment(1,500,0);assert.equal(end(head,late.moof,media),null,'a track that starts late');
});
