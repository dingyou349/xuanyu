import {createContext,useCallback,useContext,useId,useLayoutEffect,useMemo,useState,type ReactNode} from 'react';

const WheelMotionContext=createContext({moving:false,report:(_id:string,_moving:boolean)=>{}});

/** Keep confirmation unavailable until every wheel has committed its final value. */
export function WheelMotionProvider({children}:{children:ReactNode}){
 const [active,setActive]=useState<ReadonlySet<string>>(()=>new Set());
 const report=useCallback((id:string,moving:boolean)=>setActive(previous=>{
  if(previous.has(id)===moving)return previous;
  const next=new Set(previous);if(moving)next.add(id);else next.delete(id);return next;
 }),[]);
 const value=useMemo(()=>({moving:active.size>0,report}),[active,report]);
 return <WheelMotionContext.Provider value={value}>{children}</WheelMotionContext.Provider>;
}

export function useReportWheelMotion(){
 const {report}=useContext(WheelMotionContext),id=useId();
 const update=useCallback((moving:boolean)=>report(id,moving),[id,report]);
 useLayoutEffect(()=>()=>update(false),[update]);
 return update;
}

export function useWheelsMoving(){return useContext(WheelMotionContext).moving;}
