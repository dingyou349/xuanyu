import {chooseSelectValue} from './helpers/select';
import React from 'react';
import {fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {beforeAll,beforeEach,expect,it,vi} from 'vitest';
import { TestDirectionBoard as AstroDirectBoard } from './support/directionRadixFixture';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));
vi.mock('../src/renderers/AstroWheel',()=>({AstroWheel:()=> <div>single wheel</div>}));
vi.mock('../src/direction/AstroReturnComparisonWheel',()=>({AstroReturnComparisonWheel:()=> <div>comparison wheel</div>,returnComparisonSource:()=>({objects:[]})}));
vi.mock('../src/direction/ReturnMobilePositions',()=>({ReturnMobilePositions:()=>null}));
const natal={kind:'astrology',params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},result:{chart:{objects:[{id:'Sun',lon:280}],houses:[]}}};
const result={date:'2026-01-01 12:00:00',pos:{lat:30,lon:120},chart:{objects:[{id:'Sun',lon:281}],aspects:[]},dirParams:{date:'2026-01-01',time:'12:00:00',zone:'+08:00'},dirChart:{chart:{objects:[{id:'Sun',lon:281}],houses:[]},lots:[]}};
beforeAll(async()=>{await import('../src/direction/AstroGivenYearOriginalPanel');},30000);
beforeEach(()=>{localStorage.clear();rpc.mockReset().mockResolvedValue(result);});
it('keeps the transit time zone with the time controls and the location actions together',async()=>{
 render(<AstroDirectBoard chart={natal}/>);
 fireEvent.click(screen.getByTitle('指定年份实时行运盘与本命'));
 await screen.findByLabelText('流年显示');
 fireEvent.click(screen.getByRole('button',{name:'流年时间选择'}));
 const time=screen.getByRole('dialog',{name:'流年时间编辑器'});
 expect(within(time).getByRole('combobox',{name:'时区'})).toBeInTheDocument();
 fireEvent.keyDown(time,{key:'Escape'});
 const picker=screen.getByLabelText('流年地点选择'),submit=screen.getByLabelText('提交流年设置');
 expect(picker.parentElement).toBe(submit.parentElement);
 chooseSelectValue('流年显示','singlechart');
 expect(screen.getByLabelText('天象盘').classList.contains('direction-return-wheel')).toBe(true);
});
it('retains view, step, location and orb across technique switches',async()=>{
 render(<AstroDirectBoard chart={natal}/>);
 const open=()=>fireEvent.click(screen.getByTitle('指定年份实时行运盘与本命'));
 open();await screen.findByRole('combobox',{name:'流年显示'});
 chooseSelectValue('流年相位容许度','3');
 fireEvent.change(screen.getByLabelText('流年纬度度数'),{target:{value:'35'}});
 fireEvent.change(screen.getByLabelText('流年经度度数'),{target:{value:'139'}});
 chooseSelectValue('流年步长','1d');
 fireEvent.click(screen.getByRole('button',{name:'提交流年设置'}));
 await waitFor(()=>expect(rpc).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({method:'transits',params:expect.objectContaining({dirLat:'35n00',dirLon:'139e00',asporb:3})})));
 chooseSelectValue('流年显示','singlechart');
 fireEvent.click(screen.getByTitle('各大行星象征度数弧推进'));
 open();await screen.findByRole('combobox',{name:'流年显示'});
 expect(screen.getByRole('combobox',{name:'流年显示'})).toHaveAttribute('data-value','singlechart');
 expect(screen.getByRole('combobox',{name:'流年步长'})).toHaveAttribute('data-value','1d');
 expect(screen.getByRole('combobox',{name:'流年相位容许度'})).toHaveAttribute('data-value','3');
 expect(screen.getByLabelText('流年纬度度数')).toHaveValue(35);
 expect(screen.getByLabelText('流年经度度数')).toHaveValue(139);
});
it('reopens the location picker from the reference form GPS state',async()=>{
 render(<AstroDirectBoard chart={natal}/>);
 fireEvent.click(screen.getByTitle('指定年份实时行运盘与本命'));
 await screen.findByLabelText('流年显示');
 const open=()=>fireEvent.click(screen.getByLabelText('流年地点选择'));
 const selectSouthWest=()=>{
  fireEvent.change(screen.getByLabelText('手输纬度'),{target:{value:'-12.34'}});
  fireEvent.change(screen.getByLabelText('手输经度'),{target:{value:'-74.02'}});
  fireEvent.click(screen.getByRole('button',{name:'应用'}));
  fireEvent.click(screen.getByRole('button',{name:'确定'}));
 };
 open();selectSouthWest();
 open();expect(screen.getByLabelText('手输纬度')).toHaveValue('30');expect(screen.getByLabelText('手输经度')).toHaveValue('120');
 fireEvent.click(screen.getByRole('button',{name:'取消'}));
 fireEvent.click(screen.getByLabelText('提交流年设置'));
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({method:'transits',params:expect.objectContaining({dirLat:'12s20',dirLon:'74w01'})})));
 open();expect(screen.getByLabelText('手输纬度')).toHaveValue('30');expect(screen.getByLabelText('手输经度')).toHaveValue('120');
 selectSouthWest();
 chooseSelectValue('流年相位容许度','2');
 open();expect(screen.getByLabelText('手输纬度')).toHaveValue('-12.34');expect(screen.getByLabelText('手输经度')).toHaveValue('-74.02');
 fireEvent.click(screen.getByRole('button',{name:'取消'}));
 fireEvent.change(screen.getByLabelText('流年纬度度数'),{target:{value:'25'}});
 open();expect(screen.getByLabelText('手输纬度')).toHaveValue('-12.34');expect(screen.getByLabelText('手输经度')).toHaveValue('-74.02');
});
it('地图选点后修改流年分数会保留选点并等待提交',async()=>{
 render(<AstroDirectBoard chart={natal}/>);
 fireEvent.click(screen.getByTitle('指定年份实时行运盘与本命'));
 await screen.findByLabelText('流年显示');
 fireEvent.click(screen.getByLabelText('流年地点选择'));
 fireEvent.change(screen.getByLabelText('手输纬度'),{target:{value:'-12.34'}});
 fireEvent.change(screen.getByLabelText('手输经度'),{target:{value:'-74.02'}});
 fireEvent.click(screen.getByRole('button',{name:'应用'}));fireEvent.click(screen.getByRole('button',{name:'确定'}));
 rpc.mockClear();
 chooseSelectValue('流年纬度分数','30');
 expect(rpc).not.toHaveBeenCalled();
 fireEvent.click(screen.getByLabelText('流年地点选择'));
 expect(screen.getByLabelText('手输纬度')).toHaveValue('-12.34');expect(screen.getByLabelText('手输经度')).toHaveValue('-74.02');
 fireEvent.click(screen.getByRole('button',{name:'取消'}));fireEvent.click(screen.getByLabelText('提交流年设置'));
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({method:'transits',params:expect.objectContaining({dirLat:'12s30',dirLon:'74w01'})})));
});
it.each([
 ['太阳重返本命黄经返照盘','返照地点选择','返照相位容许度'],
 ['月亮重返本命月运返照盘','返照地点选择','返照相位容许度'],
 ['指定年份实时行运盘与本命','流年地点选择','流年相位容许度'],
])('%s restores natal GPS when returning to the technique',async(title,picker,orb)=>{
 render(<AstroDirectBoard chart={natal}/>);
 const openTechnique=()=>fireEvent.click(screen.getByTitle(title));
 openTechnique();await screen.findByRole('button',{name:picker});
 fireEvent.click(screen.getByLabelText(picker));
 fireEvent.change(screen.getByLabelText('手输纬度'),{target:{value:'0'}});
 fireEvent.change(screen.getByLabelText('手输经度'),{target:{value:'0'}});
 fireEvent.click(screen.getByRole('button',{name:'应用'}));fireEvent.click(screen.getByRole('button',{name:'确定'}));
 chooseSelectValue(orb,'2');
 fireEvent.click(screen.getByTitle('各大行星象征度数弧推进'));openTechnique();await screen.findByRole('button',{name:picker});
 const prefix=picker.startsWith('流年')?'流年':'返照';
 expect(screen.getByLabelText(`${prefix}纬度度数`)).toHaveValue(0);expect(screen.getByLabelText(`${prefix}经度度数`)).toHaveValue(0);
 fireEvent.click(screen.getByLabelText(picker));
 expect(screen.getByLabelText('手输纬度')).toHaveValue('30');expect(screen.getByLabelText('手输经度')).toHaveValue('120');
 fireEvent.change(screen.getByLabelText('手输纬度'),{target:{value:'-12.34'}});
 fireEvent.change(screen.getByLabelText('手输经度'),{target:{value:'-74.02'}});
 fireEvent.click(screen.getByRole('button',{name:'应用'}));fireEvent.click(screen.getByRole('button',{name:'确定'}));
 fireEvent.click(screen.getByTitle('各大行星象征度数弧推进'));openTechnique();await screen.findByRole('button',{name:picker});
 expect(screen.getByLabelText(`${prefix}纬度度数`)).toHaveValue(0);expect(screen.getByLabelText(`${prefix}经度度数`)).toHaveValue(0);
});

it.each([
 ['太阳重返本命黄经返照盘','返照','solar_lunar_return','returnLat','returnLon'],
 ['月亮重返本命月运返照盘','返照','solar_lunar_return','returnLat','returnLon'],
 ['指定年份实时行运盘与本命','流年','transits','dirLat','dirLon'],
])('%s 保留表单中选择的南纬和西经零度',async(title,prefix,method,latKey,lonKey)=>{
 render(<AstroDirectBoard chart={natal}/>);
 fireEvent.click(screen.getByTitle(title));await screen.findByLabelText(`${prefix}纬度方向`);
 fireEvent.change(screen.getByLabelText(`${prefix}纬度度数`),{target:{value:'0'}});
 chooseSelectValue(`${prefix}纬度分数`,'00');
 chooseSelectValue(`${prefix}纬度方向`,'s');
 fireEvent.change(screen.getByLabelText(`${prefix}经度度数`),{target:{value:'0'}});
 chooseSelectValue(`${prefix}经度分数`,'00');
 chooseSelectValue(`${prefix}经度方向`,'w');
 expect(screen.getByRole('combobox',{name:`${prefix}纬度方向`})).toHaveAttribute('data-value','s');
 expect(screen.getByRole('combobox',{name:`${prefix}经度方向`})).toHaveAttribute('data-value','w');
 fireEvent.click(screen.getByLabelText(prefix==='流年'?'提交流年设置':'提交返照设置'));
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({method,params:expect.objectContaining({[latKey]:'0s00',[lonKey]:'0w00'})})));
});
