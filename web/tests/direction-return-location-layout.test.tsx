import React from 'react';
import {act,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {describe,expect,it,vi} from 'vitest';
import {CityPickerModal} from '../src/components/CityPickerModal';
import * as cityMatch from '../src/direction/cities/cityMatch.js';
import * as timezone from '../src/direction/cities/timezone.js';
import * as mediaQuery from '../src/hooks/useMediaQuery';
import {chooseSelectValue} from './helpers/select';

describe('返照地点选择器',()=>{
 it('关闭的选择器不订阅桌面拖拽断点，退出后移除监听',async()=>{
  const media=vi.spyOn(mediaQuery,'useMediaQuery');
  const add=vi.spyOn(window,'addEventListener'),remove=vi.spyOn(window,'removeEventListener');
  const picker=(isOpen:boolean)=><CityPickerModal staged resetOnReopen isOpen={isOpen} initialLatitude={30} initialLongitude={120} onCancel={()=>{}} onConfirm={()=>{}}/>;
  try{
   const {rerender}=render(picker(false));expect(media).not.toHaveBeenCalled();
   rerender(picker(true));expect(media).toHaveBeenCalled();
   const resizeListener=add.mock.calls.find(([type])=>type==='orientationchange')?.[1];
   expect(resizeListener).toBeDefined();rerender(picker(false));
   await waitFor(()=>expect(remove).toHaveBeenCalledWith('orientationchange',resizeListener));
  }finally{media.mockRestore();add.mockRestore();remove.mockRestore();}
 });
 it('桌面拖动后重开恢复原有位置',async()=>{
  vi.stubGlobal('matchMedia',()=>({matches:false,addEventListener:()=>{},removeEventListener:()=>{}}));
  const picker=(isOpen:boolean)=><CityPickerModal staged resetOnReopen isOpen={isOpen} initialLatitude={30} initialLongitude={120} onCancel={()=>{}} onConfirm={()=>{}}/>;
  try{
   const {rerender}=render(picker(true));
   const sheet=document.querySelector<HTMLElement>('.return-location-sheet')!;
   Object.defineProperty(sheet,'getBoundingClientRect',{value:()=>({left:100,top:100,right:600,bottom:500,width:500,height:400})});
   fireEvent.mouseDown(screen.getByText('经纬度查找'),{button:0,clientX:100,clientY:100});
   fireEvent.mouseMove(document,{clientX:150,clientY:130});fireEvent.mouseUp(document);
   expect(sheet.style.transform).toBe('translate(50px, 30px)');
   rerender(picker(false));await waitFor(()=>expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
   rerender(picker(true));
   expect(document.querySelector<HTMLElement>('.return-location-sheet')!.style.transform).toMatch(/^translate\(0px(?:,\s*0px)?\)$/);
  }finally{vi.unstubAllGlobals();}
 });
 it('关闭时不预处理城市或计算时区，退出后不随初值变更继续计算',async()=>{
  const enrich=vi.spyOn(cityMatch,'enrichCity'),zone=vi.spyOn(timezone,'dstAwareZoneAt');
  const picker=(isOpen:boolean,latitude:number)=><CityPickerModal staged resetOnReopen isOpen={isOpen} initialLatitude={latitude} initialLongitude={120} onCancel={()=>{}} onConfirm={()=>{}}/>;
  try{
   const {rerender}=render(picker(false,30));
   expect(enrich).not.toHaveBeenCalled();expect(zone).not.toHaveBeenCalled();
   rerender(picker(true,30));expect(enrich).toHaveBeenCalled();expect(zone).toHaveBeenCalled();
   rerender(picker(false,30));
   await waitFor(()=>expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
   enrich.mockClear();zone.mockClear();rerender(picker(false,31));
   expect(enrich).not.toHaveBeenCalled();expect(zone).not.toHaveBeenCalled();
  }finally{enrich.mockRestore();zone.mockRestore();}
 });
 it('地图未授权时仍可见地址搜索，并可通过关闭按钮取消选择',()=>{
  localStorage.clear();const cancel=vi.fn();
  render(<CityPickerModal staged isOpen initialLatitude={30} initialLongitude={120} onCancel={cancel} onConfirm={()=>{}}/>);
  expect(screen.getByLabelText('地图地址搜索')).toBeInTheDocument();
  expect(screen.getByRole('button',{name:'同意并加载地图'})).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'关闭地点选择'}));
  expect(cancel).toHaveBeenCalledTimes(1);
 });
 it('非整点时间偏移不在手选列表中时仍可显示自动推断结果',()=>{
  render(<CityPickerModal staged isOpen initialLatitude={27.7172} initialLongitude={85.324} onCancel={()=>{}} onConfirm={()=>{}}/>);
  expect(screen.getByText('Asia/Kathmandu')).toBeTruthy();
  const zone=screen.getByRole('combobox',{name:'地点时区'});
  expect(zone).toHaveAttribute('data-slot','select-trigger');
  expect(zone).toHaveAttribute('data-value','+05:45');expect(zone).toHaveTextContent('+05:45');
  chooseSelectValue('地点时区','+01:00');expect(zone).toHaveAttribute('data-value','+01:00');
  fireEvent.click(screen.getByRole('button',{name:'自动'}));expect(zone).toHaveAttribute('data-value','+05:45');
 });
 it('时区菜单内的 Escape 先关闭菜单，再关闭地点选择器',()=>{
  const cancel=vi.fn();
  render(<CityPickerModal staged isOpen initialLatitude={30} initialLongitude={120} onCancel={cancel} onConfirm={()=>{}}/>);
  fireEvent.click(screen.getByRole('combobox',{name:'地点时区'}));
  expect(screen.getByRole('option',{name:'UTC+01:00 东1区'})).toBeInTheDocument();
  fireEvent.keyDown(screen.getByRole('option',{name:'UTC+08:00 东8区'}),{key:'Escape'});
  expect(cancel).not.toHaveBeenCalled();
  expect(screen.queryByRole('option',{name:'UTC+01:00 东1区'})).not.toBeInTheDocument();
  fireEvent.keyDown(document.activeElement || document.body,{key:'Escape'});
  expect(cancel).toHaveBeenCalledTimes(1);
 });
 it('同时显示常用城市、GPS 手输和地图，应用后才暂存手输坐标',()=>{
  let selected:any;
  render(<CityPickerModal staged isOpen initialLatitude={30} initialLongitude={120} onCancel={()=>{}} onConfirm={v=>{selected=v}}/>);
  expect(screen.getByText('城市快搜')).toBeTruthy();
  expect(screen.getByText('手输经纬度（GPS 十进制）')).toBeTruthy();
  expect(screen.getByRole('button',{name:'同意并加载地图'})).toBeTruthy();
  const lon=screen.getByLabelText('手输经度'),lat=screen.getByLabelText('手输纬度');
  fireEvent.change(lon,{target:{value:'-74.02'}});fireEvent.change(lat,{target:{value:'-12.34'}});
  expect(screen.getByText(/120°0′0″E.*30°0′0″N/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button',{name:'应用'}));
  expect(screen.getByText(/74°1′12″W.*12°20′24″S/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button',{name:'确定'}));
  expect(selected).toEqual(expect.objectContaining({longitude:-74.02,latitude:-12.34}));
 });
 it('零纬度初值按参考端显示未选地点，取消后的暂存点会在再次打开时恢复',()=>{
  const confirm=vi.fn(),cancel=vi.fn();
  const {rerender}=render(<CityPickerModal staged isOpen initialLatitude={0} initialLongitude={78} onCancel={cancel} onConfirm={confirm}/>);
  expect(screen.getByText('尚未选择地点')).toBeTruthy();
  expect(screen.getByLabelText('手输纬度')).toHaveValue('');expect(screen.getByLabelText('手输经度')).toHaveValue('');
  fireEvent.click(screen.getByRole('button',{name:'确定'}));
  expect(confirm).toHaveBeenCalledWith(expect.objectContaining({latitude:0,longitude:0}));
  rerender(<CityPickerModal staged isOpen={false} initialLatitude={0} initialLongitude={78} onCancel={cancel} onConfirm={confirm}/>);
  rerender(<CityPickerModal staged isOpen initialLatitude={0} initialLongitude={78} onCancel={cancel} onConfirm={confirm}/>);
  fireEvent.change(screen.getByLabelText('手输纬度'),{target:{value:'25.5'}});
  fireEvent.change(screen.getByLabelText('手输经度'),{target:{value:'15.5'}});
  fireEvent.click(screen.getByRole('button',{name:'应用'}));
  fireEvent.click(screen.getByRole('button',{name:'取消'}));
  rerender(<CityPickerModal staged isOpen={false} initialLatitude={0} initialLongitude={78} onCancel={cancel} onConfirm={confirm}/>);
  rerender(<CityPickerModal staged isOpen initialLatitude={0} initialLongitude={78} onCancel={cancel} onConfirm={confirm}/>);
  expect(screen.getByText(/15°30′0″E.*25°30′0″N/)).toBeTruthy();
  expect(screen.getByLabelText('手输纬度')).toHaveValue('25.5');expect(screen.getByLabelText('手输经度')).toHaveValue('15.5');
 });
 it('选择城市更新手输坐标，未应用的编辑不改变确认结果',async()=>{
  let selected:any;
  render(<CityPickerModal staged isOpen initialLatitude={30} initialLongitude={120} onCancel={()=>{}} onConfirm={v=>{selected=v}}/>);
  fireEvent.change(screen.getByLabelText('搜索城市地区'),{target:{value:'东京'}});
  await waitFor(()=>expect(within(screen.getByRole('listbox')).getAllByRole('option')[0].textContent).toContain('东京'));
  fireEvent.click(within(screen.getByRole('listbox')).getAllByRole('option')[0]);
  expect((screen.getByLabelText('手输经度') as HTMLInputElement).value).not.toBe('120');
  fireEvent.change(screen.getByLabelText('手输经度'),{target:{value:'10'}});
  fireEvent.click(screen.getByRole('button',{name:'确定'}));
  expect(selected.fullName).toContain('东京');expect(selected.longitude).not.toBe(10);
 });
 it('显示地点的自动时区，支持手选并恢复自动；返照最终只采用坐标',async()=>{
  let selected:any;
  render(<CityPickerModal staged isOpen initialLatitude={30} initialLongitude={120} onCancel={()=>{}} onConfirm={v=>{selected=v}}/>);
  expect(screen.getByText('Asia/Shanghai')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('搜索城市地区'),{target:{value:'东京'}});
  await waitFor(()=>expect(within(screen.getByRole('listbox')).getAllByRole('option')[0].textContent).toContain('东京'));
  fireEvent.click(within(screen.getByRole('listbox')).getAllByRole('option')[0]);
  expect(screen.getByText('Asia/Tokyo')).toBeTruthy();
  const zone=screen.getByRole('combobox',{name:'地点时区'});
  expect(zone).toHaveAttribute('data-value','+09:00');
  chooseSelectValue('地点时区','-05:00');expect(zone).toHaveAttribute('data-value','-05:00');
  fireEvent.click(screen.getByRole('button',{name:'自动'}));expect(zone).toHaveAttribute('data-value','+09:00');
  fireEvent.click(screen.getByRole('button',{name:'确定'}));expect(selected.latitude).toBeGreaterThan(35);
 });
 it('城市输入即时显示，按参考 180ms 防抖检索',()=>{
  vi.useFakeTimers();
  try{
   render(<CityPickerModal staged isOpen initialLatitude={30} initialLongitude={120} onCancel={()=>{}} onConfirm={()=>{}}/>);
   fireEvent.change(screen.getByLabelText('搜索城市地区'),{target:{value:'东京'}});
   expect((screen.getByLabelText('搜索城市地区') as HTMLInputElement).value).toBe('东京');
   expect(screen.getByRole('option',{name:/北京/})).toBeTruthy();
   act(()=>vi.advanceTimersByTime(179));expect(screen.getByRole('option',{name:/北京/})).toBeTruthy();
   act(()=>vi.advanceTimersByTime(1));expect(screen.getByRole('option',{name:/东京/})).toBeTruthy();
  }finally{vi.useRealTimers();}
 });
 it('可清除城市搜索并恢复常用城市',async()=>{
  render(<CityPickerModal staged isOpen initialLatitude={30} initialLongitude={120} onCancel={()=>{}} onConfirm={()=>{}}/>);
  fireEvent.change(screen.getByLabelText('搜索城市地区'),{target:{value:'东京'}});
  await waitFor(()=>expect(within(screen.getByRole('listbox')).getAllByRole('option')[0].textContent).toContain('东京'));
  fireEvent.click(screen.getByRole('button',{name:'清除城市搜索'}));
  expect((screen.getByLabelText('搜索城市地区') as HTMLInputElement).value).toBe('');
  await waitFor(()=>expect(within(screen.getByRole('listbox')).getAllByRole('option')[0].textContent).toContain('北京'));
 });
});
