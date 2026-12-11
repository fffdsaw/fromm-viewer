/* The sidebar's moving lens (PC). Liquid look (user request, 2026-12-11, after
 * comparing a WebGL glass library): a thick rounded lens whose rim bends the
 * menu behind it inward, a gently magnified centre, a rim that brightens at
 * grazing angles, and a soft warm light gathered inside its lower half.
 * The shared SDK still owns RGB displacement, live strength and the filter
 * lifecycle; this file only draws the two maps it samples. */
const ns='http://www.w3.org/2000/svg';
// Magnification of the lens centre and the rim's inward pull (CSS px).
export const RAIL_LENS={magnify:1.08,rimShift:6,curve:1.8};
let cached=null;
const specularCache=new Map();
function rounded(width,height,radius,x,y){
 // Signed depth inside a rounded rectangle centred at 0 and its outward normal.
 const qx=Math.abs(x)-(width/2-radius),qy=Math.abs(y)-(height/2-radius);
 const ox=Math.max(qx,0),oy=Math.max(qy,0),length=Math.hypot(ox,oy),depth=radius-length-Math.min(Math.max(qx,qy),0);
 let nx=0,ny=0;
 if(length){nx=ox/length;ny=oy/length;}else if(qx>qy)nx=1;else ny=1;
 return {depth,nx:nx*Math.sign(x),ny:ny*Math.sign(y)};
}
function bevelOf(width,height){return Math.max(6,Math.min(Math.min(width,height)*.42,16));}
export function applyRailLens(glass){
 const filter=glass.filter,svg=filter?.filter,image=filter?.feImageDisp;
 if(glass.destroyed||glass.suspended||!svg||!image)return;
 const width=glass.currentWidth,height=glass.currentHeight,radius=glass.computedRadius(),padding=-Number(image.getAttribute('x'));
 // The centre RGB scale: every offset below is in CSS px and divided by it.
 const scale=Number(svg.querySelectorAll('feDisplacementMap')[1]?.getAttribute('scale'))||160;
 const bevel=bevelOf(width,height),corner=Math.min(radius,Math.min(width,height)/2);
 const key=[width,height,corner,padding,scale].join(':');
 if(cached?.key!==key){
  const canvas=document.createElement('canvas');canvas.width=Math.ceil(width+2*padding);canvas.height=Math.ceil(height+2*padding);
  const context=canvas.getContext('2d'),pixels=context.createImageData(canvas.width,canvas.height),data=pixels.data;
  const pull=1-1/RAIL_LENS.magnify;
  for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){
   const dx=x+.5-padding-width/2,dy=y+.5-padding-height/2,{depth,nx,ny}=rounded(width,height,corner,dx,dy),i=(y*canvas.width+x)*4;
   let ox=0,oy=0;
   if(depth>0){
    // Rim: a thick rounded edge bends what lies under it inward, strongest at the
    // contour and easing to nothing a bevel's width inside (the library's pow curve).
    const edge=depth<bevel?(1-depth/bevel)**RAIL_LENS.curve:0;
    // Centre: sample nearer the middle, so the menu under the lens reads larger.
    const lift=Math.min(1,depth/2);
    ox=-nx*edge*RAIL_LENS.rimShift-dx*pull*lift;oy=-ny*edge*RAIL_LENS.rimShift-dy*pull*lift;
   }
   data[i]=Math.max(0,Math.min(255,Math.round(128+ox/scale*255)));data[i+1]=Math.max(0,Math.min(255,Math.round(128+oy/scale*255)));data[i+2]=128;data[i+3]=255;
  }
  context.putImageData(pixels,0,0);cached={key,url:canvas.toDataURL()};
 }
 image.setAttribute('href',cached.url);
 let neutral=svg.querySelector('[data-rail-neutral]');
 if(!neutral){
  neutral=document.createElementNS(ns,'feComponentTransfer');neutral.dataset.railNeutral='';neutral.setAttribute('in','dispMap');neutral.setAttribute('result','railDispMap');
  // Eight-bit 128 is slightly above 0.5. Correct it so neutral pixels really
  // leave the menu outside the lens unchanged, even at maximum refraction.
  for(const channel of ['R','G']){const fn=document.createElementNS(ns,'feFunc'+channel);fn.setAttribute('type','linear');fn.setAttribute('slope','1');fn.setAttribute('intercept',String(.5-128/255));neutral.append(fn);}
  image.after(neutral);
 }
 for(const map of svg.querySelectorAll('feDisplacementMap'))map.setAttribute('in2','railDispMap');
}
// Kept for callers that still report the pointer's crossing: the lens now
// bends and magnifies at every position, so there is nothing to fade.
export function updateRailCrossing(){}
// The light the SDK screens over the bent menu: a rim that brightens towards
// grazing angles (Fresnel), lit from the upper left, a thin bright top edge,
// and a soft warm glow gathered inside the lower half.
export function railSpecularMap({width,height,radius,intensity=1,pixelRatio=1}){
 const w=Math.max(1,Math.round(width)),h=Math.max(1,Math.round(height)),ratio=Math.min(2,Math.max(1,pixelRatio));
 const key=[w,h,Math.round(radius),intensity.toFixed(3),ratio].join(':');
 if(specularCache.has(key))return Promise.resolve(specularCache.get(key));
 const canvas=document.createElement('canvas');canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
 const context=canvas.getContext('2d'),pixels=context.createImageData(canvas.width,canvas.height),data=pixels.data;
 const corner=Math.min(radius,Math.min(w,h)/2),rimBand=Math.max(3,Math.min(7,Math.min(w,h)*.18));
 for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){
  const dx=(x+.5)/ratio-w/2,dy=(y+.5)/ratio-h/2,{depth,nx,ny}=rounded(w,h,corner,dx,dy),i=(y*canvas.width+x)*4;
  if(depth<=0)continue;
  const aa=Math.min(1,depth*ratio);
  const t=Math.min(1,depth/rimBand),fresnel=(1-t)**3;
  const facing=Math.max(0,-.45*nx-.89*ny),under=Math.max(0,.3*nx+.95*ny);
  const rim=fresnel*(.3+.7*facing*facing)+fresnel*.35*under*under;
  // Warm light gathered under the centre, as light focused through a drop.
  const gx=dx/(w*.38),gy=(dy-h*.22)/(h*.34),warm=Math.exp(-(gx*gx+gy*gy))*.2;
  const white=Math.min(1,rim*intensity*1.15),glow=Math.min(1,warm*intensity),alpha=Math.min(.72,white+glow)*aa;
  if(alpha<=0)continue;
  const mixWarm=glow/(white+glow||1);
  data[i]=255;data[i+1]=Math.round(255-27*mixWarm);data[i+2]=Math.round(255-62*mixWarm);data[i+3]=Math.round(alpha*255);
 }
 context.putImageData(pixels,0,0);
 const url=canvas.toDataURL();specularCache.set(key,url);
 if(specularCache.size>8)specularCache.delete(specularCache.keys().next().value);
 return Promise.resolve(url);
}
