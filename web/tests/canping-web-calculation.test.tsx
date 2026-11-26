import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { publicApi } from '../src/api';
import { calculateChartNative } from '../src/platform/tauriBridge';
import { ShuSuanBoard } from '../src/renderers/ShuSuanBoard';
import { chooseSelectValue } from './helpers/select';
import source from '../../rust/horosa-shusuan/test-data/shusuan-canping-source-oracle.json';

const nativeResult=source.cases[0].expected;
const params={date:'1990-03-15',time:'14:23:00',zone:'+08:00',latitude:31.2,longitude:121.47,
  gender:'female',cityName:'上海',options:{canpingMethod:'gu',dayunRule:'baziStyle'}};
const fetchMock=vi.fn();
beforeEach(()=>{
  delete window.__TAURI__;
  delete window.__TAURI_INTERNALS__;
  vi.stubGlobal('fetch',fetchMock);
  fetchMock.mockImplementation(async()=>Response.json({ResultCode:0,Result:nativeResult}));
});
afterEach(()=>{vi.unstubAllGlobals();vi.clearAllMocks();});

describe('参评网页本命入口',()=>{
  it.each(['public','native'] as const)('%s 从真实 RPC 信封包装 Chart，并保留出生与取法参数',async transport=>{
    const request={kind:'canping',name:'参评女命',params};
    const chart:any=transport==='public'
      ? await publicApi('/charts/calculate','POST',request)
      : await calculateChartNative(request);
    const [url,init]=fetchMock.mock.calls[0];
    expect(url).toBe('/api/v1/chart-rpc');
    expect(JSON.parse(init.body)).toMatchObject({action:'shusuan/canping',payload:{params:{
      ...params,canpingMethod:'gu',dayunRule:'baziStyle',
    }}});
    expect(chart).toMatchObject({kind:'canping',name:'参评女命',params,result:nativeResult});
    expect(chart.coreVersion).toBeTruthy();
    expect(Number.isNaN(Date.parse(chart.calculatedAt))).toBe(false);
  });

  it('从参评主盘改取法并再次起盘，原生请求保留经纬度、时区及性别',async()=>{
    const request={kind:'canping',name:'参评女命',params};
    const chart:any=await publicApi('/charts/calculate','POST',request);
    const recalculate=vi.fn((patch:any)=>publicApi('/charts/calculate','POST',{
      ...request,params:{...chart.params,...patch},
    }));
    render(<ShuSuanBoard chart={chart} onRecalculate={recalculate}/>);
    chooseSelectValue('取法','gu');
    chooseSelectValue('大运排法','baziStyle');
    fireEvent.click(within(screen.getByRole("complementary", { name: "数算设置" })).getByRole("button", { name: "起盘" }));
    expect(recalculate).toHaveBeenCalled();
    const body=JSON.parse(fetchMock.mock.calls.at(-1)![1].body);
    expect(body).toMatchObject({action:'shusuan/canping',payload:{params:{
      date:params.date,time:params.time,zone:params.zone,latitude:params.latitude,
      longitude:params.longitude,gender:params.gender,canpingMethod:'gu',dayunRule:'baziStyle',
    }}});
  });

  it('失败或缺项的 RPC 不显示为成功参评盘',async()=>{
    fetchMock.mockResolvedValueOnce(Response.json({ResultCode:1,Result:null}));
    await expect(publicApi('/charts/calculate','POST',{kind:'canping',name:'x',params})).rejects.toThrow(/参评|响应|计算/);
    fetchMock.mockResolvedValueOnce(Response.json({ResultCode:0,Result:{}}));
    await expect(calculateChartNative({kind:'canping',name:'x',params})).rejects.toThrow(/参评|响应|计算/);
  });
});
