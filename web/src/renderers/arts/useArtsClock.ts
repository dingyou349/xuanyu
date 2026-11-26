import {useContext,useEffect,useState} from "react";
import {TechniqueVisibility} from "../../pages/technique/TechniqueVisibility";
import {nextArtsClockBoundary} from "../../platform/eastasia/artsClock";
export {nextArtsClockBoundary} from "../../platform/eastasia/artsClock";

const DAY=86400000;
export function useArtsClock(params:Record<string,any>,active=true){
  const visible=useContext(TechniqueVisibility)&&active;
  const [now,setNow]=useState(()=>Date.now());
  const key=JSON.stringify(params);
  useEffect(()=>{
    if(!visible)return;
    let timer:ReturnType<typeof setTimeout>;
    const sync=()=>{
      clearTimeout(timer);const next=Date.now();setNow(next);
      timer=setTimeout(sync,Math.max(5,Math.min(DAY,nextArtsClockBoundary(params,next)-next)));
    };
    sync();window.addEventListener("focus",sync);document.addEventListener("visibilitychange",sync);
    return()=>{clearTimeout(timer);window.removeEventListener("focus",sync);document.removeEventListener("visibilitychange",sync);};
  },[key,visible]);
  return now;
}
