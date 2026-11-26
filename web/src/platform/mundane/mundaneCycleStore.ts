import {createNativeTableCache} from '../nativeTableCache';
import {mundaneCycleRequestKey,validateMundaneCycleResult,type MundaneCycleRequest} from './mundaneCycleData';
const store=createNativeTableCache('astroextra/mundanecycles',mundaneCycleRequestKey,validateMundaneCycleResult);
export const loadMundaneCycle=(request:MundaneCycleRequest,force=false)=>store.load(request,force);
export const getMundaneCycle=store.get;
export const clearMundaneCycleCache=store.clear;
