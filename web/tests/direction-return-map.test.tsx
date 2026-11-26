import React from 'react';
import {beforeEach,describe,expect,it,vi} from 'vitest';
import {act,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {CityPickerModal} from '../src/components/CityPickerModal';

const mock=vi.hoisted(()=>({load:vi.fn(),reset:vi.fn(),events:{} as Record<string,(event:any)=>void>,destroy:vi.fn(),marker:vi.fn(),center:vi.fn(),zoom:vi.fn()}));
vi.mock('@amap/amap-jsapi-loader',()=>({default:{load:mock.load,reset:mock.reset},load:mock.load}));
beforeEach(()=>{
 localStorage.clear();mock.load.mockReset();mock.reset.mockReset();mock.destroy.mockReset();mock.marker.mockReset();mock.center.mockReset();mock.zoom.mockReset();mock.events={};
 class Map{on(name:string,fn:(e:any)=>void){mock.events[name]=fn}add(){}setCenter(v:any){mock.center(v)}setZoom(v:any){mock.zoom(v)}destroy(){mock.destroy()}}
 class Marker{setPosition(v:any){mock.marker(v)}}
 class AutoComplete{on(name:string,fn:(e:any)=>void){mock.events[`auto:${name}`]=fn}}
 mock.load.mockResolvedValue({Map,Marker,AutoComplete,plugin:(_names:any,callback:()=>void)=>callback()});
});

describe('返照地图选点',()=>{
 it('同意前不加载第三方地图，点击地图仅暂存，确认时返回参考 GPS 转换',async()=>{
  const confirm=vi.fn();const {rerender}=render(<CityPickerModal staged isOpen initialLatitude={30} initialLongitude={120} onConfirm={confirm} onCancel={()=>{}}/>);
  expect(mock.load).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:'同意并加载地图'}));
  await waitFor(()=>expect(mock.events.click).toBeTypeOf('function'));
  expect(localStorage.getItem('horosa.map.consent.v1')).toBe('1');
  act(()=>mock.events.click({lnglat:{lat:31.23,lng:121.47}}));
  expect(confirm).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:'确定'}));
  expect(confirm).toHaveBeenCalledWith(expect.objectContaining({latitude:expect.closeTo(31.231919872760773,7),longitude:expect.closeTo(121.4654508757591,7)}));
  rerender(<CityPickerModal staged isOpen={false} initialLatitude={30} initialLongitude={120} onConfirm={confirm} onCancel={()=>{}}/>);
  expect(mock.destroy).toHaveBeenCalledTimes(1);
 });
 it('地图地址搜索选择后暂存，取消不会回填',async()=>{
  localStorage.setItem('horosa.map.consent.v1','1');const confirm=vi.fn(),cancel=vi.fn();
  render(<CityPickerModal staged isOpen initialLatitude={30} initialLongitude={120} onConfirm={confirm} onCancel={cancel}/>);
  await waitFor(()=>expect(mock.events['auto:select']).toBeTypeOf('function'));
  act(()=>mock.events['auto:select']({poi:{name:'陆家嘴',location:{lat:31.23,lng:121.47}}}));
  expect(screen.getByText(/121°27′56″E/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button',{name:'取消'}));
  expect(cancel).toHaveBeenCalledTimes(1);expect(confirm).not.toHaveBeenCalled();
 });
 it('关闭地图时清理 SDK 添加到 body 的搜索候选列表',async()=>{
  localStorage.setItem('horosa.map.consent.v1','1');
  const output=document.createElement('div');output.className='amap-sug-result';document.body.appendChild(output);
  class AutoComplete{output=output;on(){} closeResult(){this.output.style.visibility='hidden'} clearEvents(){}}
  mock.load.mockResolvedValueOnce({...await mock.load(),AutoComplete});
  const {unmount}=render(<CityPickerModal staged isOpen initialLatitude={30} initialLongitude={120} onConfirm={()=>{}} onCancel={()=>{}}/>);
  await waitFor(()=>expect(mock.events.click).toBeTypeOf('function'));
  unmount();
  expect(document.body.contains(output)).toBe(false);
 });
 it('地图加载期间选择城市后，地图初始中心采用最新坐标',async()=>{
  localStorage.setItem('horosa.map.consent.v1','1');
  let resolveLoad!:(value:any)=>void;let center:number[]|undefined;
  class Map{constructor(_el:any,options:any){center=options.center}on(){}add(){}setCenter(){}destroy(){}}
  class Marker{setPosition(){}}
  mock.load.mockReturnValueOnce(new Promise(resolve=>{resolveLoad=resolve}));
  render(<CityPickerModal staged isOpen initialLatitude={30} initialLongitude={120} onConfirm={()=>{}} onCancel={()=>{}}/>);
  await waitFor(()=>expect(resolveLoad).toBeTypeOf('function'));
  fireEvent.change(screen.getByLabelText('搜索城市地区'),{target:{value:'东京'}});
  await waitFor(()=>expect(within(screen.getByRole('listbox')).getAllByRole('option')[0].textContent).toContain('东京'));
  fireEvent.click(within(screen.getByRole('listbox')).getAllByRole('option')[0]);
  await act(async()=>resolveLoad({Map,Marker,plugin:()=>{}}));
  await waitFor(()=>expect(center).toBeDefined());
  expect(center![0]).toBeGreaterThan(139);expect(center![1]).toBeGreaterThan(35);
 });
 it('首次地图请求失败后重置加载器并可重试，城市选择仍可用',async()=>{
  localStorage.setItem('horosa.map.consent.v1','1');
  const api=await mock.load();let failed=true;
  mock.load.mockImplementation(()=>failed?Promise.reject(new Event('error')):Promise.resolve(api));
  mock.reset.mockImplementation(()=>{failed=false});
  render(<CityPickerModal staged isOpen initialLatitude={30} initialLongitude={120} onConfirm={()=>{}} onCancel={()=>{}}/>);
  expect(await screen.findByRole('alert')).toHaveTextContent('地图加载失败');
  expect(mock.reset).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('option',{name:/北京/})).toBeTruthy();
  fireEvent.click(screen.getByRole('button',{name:'重试'}));
  await waitFor(()=>expect(mock.events.click).toBeTypeOf('function'));
  expect(screen.queryByRole('alert')).toBeNull();expect(mock.load).toHaveBeenCalledTimes(3);
 });
});
