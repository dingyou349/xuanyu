import {createNativeTableCache} from '../nativeTableCache';
import {babylonSkyRequestKey,validateBabylonSkyResult,type BabylonSkyRequest} from './babylonSkyData';
const store=createNativeTableCache('astroextra/babylontables',babylonSkyRequestKey,validateBabylonSkyResult);
export const loadBabylonSky=(request:BabylonSkyRequest,force=false)=>store.load(request,force);
export const getBabylonSky=store.get;
export const clearBabylonSkyCache=store.clear;
