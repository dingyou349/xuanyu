import React, {useEffect,useMemo,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {PcDirectHost} from '../../src/pc/PcDirectHost';
import {XQSelect} from '../../src/components/xq-ui/XQSelect';
import type {PcChart} from '../../src/pc/contract';
import sampleChart from '../../../pc-contract/fixtures/complete-natal.json';
import '../../src/styles/entry';

// This is a synthetic rendering fixture. Never forward its calculation
// requests or save its chart into the user's archive.
const originalFetch=window.fetch.bind(window);
window.fetch=((input:RequestInfo|URL,init?:RequestInit)=>{
 const url=typeof input==='string'?input:input instanceof URL?input.href:input.url;
 if(new URL(url,window.location.href).pathname.endsWith('/pc/operations')){
  return Promise.resolve(new Response(JSON.stringify({message:'合成预览未连接计算服务'}),{status:503,headers:{'content-type':'application/json'}}));
 }
 return originalFetch(input,init);
}) as typeof fetch;
type Appearance='light'|'dark';
function App(){
 const [error,setError]=useState('');
 const [appearance,setAppearance]=useState<Appearance>('light');
 useEffect(()=>{
  for(const node of [document.documentElement,document.body]){
   node.setAttribute('data-theme',appearance==='dark'?'ink':'paper');
   node.setAttribute('data-horosa-appearance',appearance);
  }
 },[appearance]);
 const initial=useMemo(()=>{
  const chart=structuredClone(sampleChart) as unknown as PcChart;
  return {mode:'restore' as const,chart};
 },[]);
 return <>
  <div className="fixture-note">合成数据预览 · 计算请求与档案保存已禁用 {' '}
   <div className="fixture-theme" style={{width:160,marginTop:6}}><XQSelect<Appearance> label="预览主题" value={appearance}
    onChange={value=>{setError('');setAppearance(value);}}
    options={[{value:'light',label:'浅色'},{value:'dark',label:'深色'}]}/></div>
   {error && <span className="fixture-error"> · {error}</span>}</div>
  <PcDirectHost init={initial} onSave={()=>{}} onView={()=>{}} onError={setError} onNavigate={()=>{}}/>
 </>;
}
createRoot(document.getElementById('root')!).render(<App/>);
