// Original AstrodataPage.js embedded-frame zoom rules, used on the actual page.
// No fixed viewport guesses; choose counter-zoom by measuring the loaded frame.
export function readFrameHostZoom():number{
  try{
    const attr=document.documentElement.style.zoom;
    const css=attr||getComputedStyle(document.documentElement).zoom;
    const z=Number(css);
    if(z>0&&Number.isFinite(z)&&Math.abs(z-1)>=0.001)return z;
  }catch{/* no DOM*/}
  return 1;
}
export function frameCounterZoom(z:number):string{
  if(!z||!Number.isFinite(z)||z<=0||Math.abs(z-1)<0.001)return "";
  return String(Math.round((1/z)*1e6)/1e6);
}
export function frameMinHeight():string{return "300px"}
export function needsCounterZoom(frame:HTMLIFrameElement,z:number):boolean{
  if(!z||Math.abs(z-1)<0.001)return false;
  try{
    const inside=frame.contentDocument?.documentElement?.clientWidth||0;
    const outside=frame.clientWidth;
    if(!(inside>0)||!(outside>0))return false;
    return Math.abs(inside-outside*z)<Math.abs(inside-outside);
  }catch{return false}
}
