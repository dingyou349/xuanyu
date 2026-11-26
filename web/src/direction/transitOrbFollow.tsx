import {createContext,useCallback,useContext,useEffect,useRef,useState,useSyncExternalStore,type ReactNode} from 'react';
import {CLASSICAL_GLOBALS_EVENT,classicalGlobalValue} from '../renderers/astroClassical/classicalChartGlobals.js';

export function transitOrbDefault(){
 const value=Number(classicalGlobalValue('transitOrb'));
 return Number.isFinite(value)&&value>0?value:1;
}
type ChangeKind='user'|'global';
type Listener=(kind:ChangeKind,value:number)=>void;

// A board owns one store for the lifetime of its visited tabs. Values survive
// unmounting a tab, while every global transition advances the comparison base.
class TransitOrbStore {
 private previous=transitOrbDefault();
 private values=new Map<string,number>();
 private listeners=new Map<string,Set<Listener>>();
 private listening=false;
 private onGlobal=()=>{
  const next=transitOrbDefault();
  if(next===this.previous)return;
  const previous=this.previous;
  this.previous=next;
  for(const [key,value] of this.values){
   if(Number(value)!==previous)continue;
   this.values.set(key,next);
   this.listeners.get(key)?.forEach(listener=>listener('global',next));
  }
 };
 read(key:string,initial:number){return this.values.has(key)?this.values.get(key)!:initial;}
 subscribe(key:string,initial:number,listener:Listener){
  if(!this.values.has(key))this.values.set(key,initial);
  let listeners=this.listeners.get(key);
  if(!listeners){listeners=new Set();this.listeners.set(key,listeners);}
  listeners.add(listener);
  return()=>{listeners!.delete(listener);if(!listeners!.size)this.listeners.delete(key);};
 }
 setUser(key:string,value:number){
  this.values.set(key,value);
  this.listeners.get(key)?.forEach(listener=>listener('user',value));
 }
 start(){
  if(this.listening||typeof window==='undefined')return;
  this.listening=true;
  window.addEventListener(CLASSICAL_GLOBALS_EVENT,this.onGlobal);
  this.onGlobal();
 }
 stop(){
  if(!this.listening||typeof window==='undefined')return;
  window.removeEventListener(CLASSICAL_GLOBALS_EVENT,this.onGlobal);
  this.listening=false;
 }
}
const Context=createContext<TransitOrbStore|null>(null);
export function TransitOrbProvider({children}:{children:ReactNode}){
 const [store]=useState(()=>new TransitOrbStore());
 useEffect(()=>{store.start();return()=>store.stop();},[store]);
 return <Context.Provider value={store}>{children}</Context.Provider>;
}

// `onFollow` receives global changes only. A form's own onChange applies its
// draft itself; a global change must not submit unrelated drafts.
export function useTransitOrb(key:string,initial:()=>number){
 const shared=useContext(Context);
 const [local]=useState(()=>new TransitOrbStore());
 const store=shared||local;
 const [seed]=useState(initial);
 const onFollow=useRef<((value:number)=>void)|null>(null);
 const subscribe=useCallback((notify:()=>void)=>store.subscribe(key,seed,(kind,value)=>{
  if(kind==='global')onFollow.current?.(value);
  notify();
 }),[store,key,seed]);
 const snapshot=useCallback(()=>store.read(key,seed),[store,key,seed]);
 const value=useSyncExternalStore(subscribe,snapshot,snapshot);
 useEffect(()=>{
  if(shared)return;
  local.start();
  return()=>local.stop();
 },[shared,local]);
 const set=useCallback((next:number)=>store.setUser(key,next),[store,key]);
 return [value,set,onFollow] as const;
}
