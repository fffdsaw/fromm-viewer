/* Whether the PC glass may use the liquid-glass library's WebGL renderer.
 * `fromm.webglGlass.v1` = 'off': never (the previous CSS/SVG look). 'on': always (tests on machines
 * without a GPU). 'controls': always for the switches, sliders and header card, but not for the other
 * surfaces of web-webgl-glass.js (tests of the controls on software WebGL, where the large settings
 * sheet takes most of a second a frame). Otherwise only when the browser draws WebGL on the graphics card: with software
 * WebGL (no GPU, or a blocked one) one glass frame takes 100ms+, so the CSS glass stays. */
let hardware=null;
function gpu(){
 if(hardware!==null)return hardware;
 try{
  const canvas=document.createElement('canvas');
  const gl=canvas.getContext('webgl2',{failIfMajorPerformanceCaveat:true});
  if(!gl)return hardware=false;
  const info=gl.getExtension('WEBGL_debug_renderer_info');
  const renderer=String(gl.getParameter(info?info.UNMASKED_RENDERER_WEBGL:gl.RENDERER)||'');
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  hardware=!/swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer);
 }catch{hardware=false;}
 return hardware;
}
export function webglGlassAllowed(){
 let mode=null;try{mode=localStorage.getItem('fromm.webglGlass.v1');}catch{}
 if(mode==='off'||typeof IntersectionObserver!=='function'||typeof ResizeObserver!=='function')return false;
 return mode==='on'||mode==='controls'||gpu();
}
