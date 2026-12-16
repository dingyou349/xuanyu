import {useEffect,useRef,useState} from 'react';
import {indiaChartRequestKey,indiaWorkspaceDefaults,type IndiaChartRequestCache} from '../../platform/india/indiaChartRequests';
import {validateNatalMount} from '../../ai/natalMountValidation';
import {asChartObject,asRecord,type VedicChartObject,type VedicFields} from './vedicTypes';

export type IndiaVargaCell={fractal:number;key:string;result?:VedicChartObject;error?:string};

/** One owned queue for the visible comparison. Native results are never re-labelled. */
export function useIndiaVargaCharts({enabled,visible,fractals,params,main,requests,name}:{
  enabled:boolean;visible:boolean;fractals:number[];params:VedicFields;
  main:{ready:boolean;result:VedicChartObject};requests:IndiaChartRequestCache;name:string;
}){
  const [documentVisible,setDocumentVisible]=useState(()=>typeof document==='undefined'||document.visibilityState!=='hidden');
  useEffect(()=>{const update=()=>setDocumentVisible(document.visibilityState!=='hidden');document.addEventListener('visibilitychange',update);return()=>document.removeEventListener('visibilitychange',update);},[]);
  const active=enabled&&visible&&documentVisible;
  const plan=fractals.map(fractal=>{const request=indiaWorkspaceDefaults({...params,chartnum:fractal});return{fractal,request,key:indiaChartRequestKey(request)};});
  const identity=JSON.stringify(plan.map(row=>row.key));
  const latest=useRef({identity,active});latest.current={identity,active};
  const [cells,setCells]=useState<Record<number,IndiaVargaCell>>({});
  const cellsRef=useRef(cells);cellsRef.current=cells;
  const forced=useRef(new Set<number>());
  const [retryRevision,setRetryRevision]=useState(0);
  const mainFractal=main.ready?Number(main.result?.params?.chartnum):0;
  useEffect(()=>{
    if(!active)return;
    const controller=new AbortController();
    const current=()=>!controller.signal.aborted&&latest.current.active&&latest.current.identity===identity;
    const publish=(cell:IndiaVargaCell)=>{if(current())setCells(previous=>({...previous,[cell.fractal]:cell}));};
    const run=async()=>{
      for(const item of plan){
        if(!current())return;
        const {fractal,key,request}=item;
        if(fractal===mainFractal){publish({fractal,key,result:main.result});continue;}
        const force=forced.current.delete(fractal),prior=cellsRef.current[fractal];
        if(!force&&prior?.key===key&&(prior.result||prior.error))continue;
        publish({fractal,key});
        try{
          const chart=await requests.load(request,name,{prewarm:true,signal:controller.signal,force});
          if(!current())return;
          const value=asRecord(chart.result);
          const result=asChartObject(value?.india||value?.vedic||value);
          validateNatalMount(result,{...request,lat:request.latitude??request.lat,lon:request.longitude??request.lon,indiaHsys:request.indiaHsys??request.hsys},'india');
          if(!result?.jyotish)throw Error('未返回此分盘的判读资料');
          publish({fractal,key,result});
        }catch(reason){
          if(current())publish({fractal,key,error:reason instanceof Error?reason.message:String(reason)});
        }
      }
    };
    void run();return()=>controller.abort();
    // Native identity includes every calculation field; display-only fields do not restart work.
  },[active,identity,requests,mainFractal,main.result,retryRevision]);
  return{
    cells:plan.map(({fractal,key})=>fractal===mainFractal?{fractal,key,result:main.result}:cells[fractal]?.key===key?cells[fractal]:{fractal,key}),
    retry:(fractal:number)=>{forced.current.add(fractal);setRetryRevision(v=>v+1);},
  };
}
