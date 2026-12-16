import React from 'react';
import {beforeEach,describe,expect,it,vi} from 'vitest';
import {act,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {ResultPanel} from '../src/ResultPanel';
import {PrimaryDirChartPanel} from '../src/direction/AstroPrimarySkyOriginalPanels';
import {resetStudioPreferencesForTest} from '../src/hooks/useStudioPreferences';
import {writeAstroWheelVisualStyle} from '../src/renderers/astro/astroWheelVisualStore';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));
vi.mock('../src/ai/original/astro/primaryDirChartPersist',()=>({savePrimaryDirChartSnapshotFor:vi.fn()}));
const houses=Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:i*30}));
const objects=[{id:'Sun',lon:90,signlon:0},{id:'Moon',lon:120,signlon:0},{id:'Asc',lon:0,signlon:0},{id:'MC',lon:270,signlon:0}];
const chart:any={kind:'astrology',name:'同步盘',params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},result:{chart:{objects,houses},aspects:{normalAsp:{Sun:{Exact:[{id:'Moon',asp:60}],Separative:[],Applicative:[]}}},predictives:{primaryDirection:[]}}};
beforeEach(()=>{localStorage.clear();sessionStorage.clear();resetStudioPreferencesForTest({astro:{mode:'pro',pinned:true}});writeAstroWheelVisualStyle('classical');rpc.mockReset().mockResolvedValue({arc:1,date:'1990-01-02 12:00:00',chart:{objects,houses}})});
/* The main chart and primary-direction settings share one display state, so these checks exercise both surfaces after changes from either side. */

describe('本命盘和主限盘共享盘面显示',()=>{
 it('两端相位及度数的选择双向同步并能在重新挂载后恢复',async()=>{
  const view=render(<><div data-testid="natal"><ResultPanel chart={chart} onSave={()=>{}}/></div><PrimaryDirChartPanel chart={chart}/></>);
  await waitFor(()=>expect(document.querySelectorAll('[data-chart="主限"][data-body]').length).toBeGreaterThan(0));
  const panel=screen.getByLabelText('主限法盘');
  const natal=within(screen.getByTestId('natal'));
  fireEvent.click(within(panel).getByText('盘面显示'));
  fireEvent.click(within(panel).getByRole('checkbox',{name:'行星度数'}));
  expect(natal.getByRole('checkbox',{name:'度数'}).getAttribute('aria-checked')).toBe('false');
  expect(document.querySelectorAll('[data-natal-planet-degree]')).toHaveLength(0);
  fireEvent.click(natal.getByRole('checkbox',{name:'度数'}));
  expect(within(panel).getByRole('checkbox',{name:'行星度数'})).toBeChecked();
  expect(document.querySelectorAll('[data-natal-planet-degree]').length).toBeGreaterThan(0);
  fireEvent.click(natal.getByRole('checkbox',{name:'相位线'}));
  expect(within(panel).getByRole('checkbox',{name:'相位线'})).not.toBeChecked();
  expect(document.querySelectorAll('[data-natal-aspect]')).toHaveLength(0);
  fireEvent.click(natal.getByRole('button',{name:'相位类型'}));
  const dialog=within(screen.getByRole('dialog',{name:'相位设置'}));
  fireEvent.click(dialog.getByRole('switch',{name:'相位线'}));
  fireEvent.click(dialog.getByRole('button',{name:'关闭抽屉'}));
  expect(within(panel).getByRole('checkbox',{name:'相位线'})).toBeChecked();
  fireEvent.click(within(panel).getByRole('checkbox',{name:'相位线'}));
  view.unmount();render(<ResultPanel chart={chart} onSave={()=>{}}/>);
  expect(screen.getByRole('checkbox',{name:'相位线'}).getAttribute('aria-checked')).toBe('false');
 });
 it('符号盘生效时本命度数显示为关闭，重新开启度数会解除符号盘',async()=>{
  localStorage.setItem('xuanyu.astro.chartDisplay',JSON.stringify([1,2,8192,33554432]));
  render(<><div data-testid="natal"><ResultPanel chart={chart} onSave={()=>{}}/></div><PrimaryDirChartPanel chart={chart}/></>);
  await waitFor(()=>expect(document.querySelectorAll('[data-chart="主限"][data-body]').length).toBeGreaterThan(0));
  const natal=within(screen.getByTestId('natal')),panel=screen.getByLabelText('主限法盘');
  expect(natal.getByRole('checkbox',{name:'度数'}).getAttribute('aria-checked')).toBe('false');
  expect(document.querySelectorAll('[data-natal-planet-degree]')).toHaveLength(0);
  fireEvent.click(natal.getByRole('checkbox',{name:'度数'}));
  fireEvent.click(within(panel).getByText('盘面显示'));
  expect(within(panel).getByRole('checkbox',{name:'符号盘(隐度数)'})).not.toBeChecked();
  expect(within(panel).getByRole('checkbox',{name:'行星度数'})).toBeChecked();
  expect(document.querySelectorAll('[data-point-position]').length).toBeGreaterThan(0);
 });
 it('本命的行星、四角和界限快捷项与共享设置双向同步',()=>{
  const view=render(<ResultPanel chart={chart} onSave={()=>{}}/>);
  expect(screen.getByTitle('切换星体显示').getAttribute('aria-pressed')).toBe('true');
  expect(screen.getByRole('checkbox',{name:'界限'}).getAttribute('aria-checked')).toBe('false');
  act(()=>{localStorage.setItem('xuanyu.astro.chartDisplay',JSON.stringify([2,8192,1024]));window.dispatchEvent(new Event('xuanyu:astro-chart-display-changed'));});
  expect(screen.getByTitle('切换星体显示').getAttribute('aria-pressed')).toBe('false');
  expect(screen.getByRole('checkbox',{name:'四角'}).getAttribute('aria-checked')).toBe('false');
  expect(screen.getByRole('checkbox',{name:'界限'}).getAttribute('aria-checked')).toBe('true');
  expect(document.querySelectorAll('[data-natal-point]')).toHaveLength(0);
  expect(document.querySelectorAll('[data-single-term-sign]')).toHaveLength(60);
  fireEvent.click(screen.getByTitle('切换星体显示'));
  fireEvent.click(screen.getByRole('checkbox',{name:'四角'}));
  fireEvent.click(screen.getByRole('checkbox',{name:'界限'}));
  expect(JSON.parse(localStorage.getItem('xuanyu.astro.chartDisplay')!)).toEqual(expect.arrayContaining([1,128]));
  expect(JSON.parse(localStorage.getItem('xuanyu.astro.chartDisplay')!)).not.toContain(1024);
  expect(document.querySelectorAll('[data-natal-point]').length).toBeGreaterThan(0);
  expect(document.querySelectorAll('[data-single-term-sign]')).toHaveLength(0);
  view.unmount();render(<ResultPanel chart={chart} onSave={()=>{}}/>);
  expect(screen.getByTitle('切换星体显示').getAttribute('aria-pressed')).toBe('true');
  expect(screen.getByRole('checkbox',{name:'四角'}).getAttribute('aria-checked')).toBe('true');
  expect(screen.getByRole('checkbox',{name:'界限'}).getAttribute('aria-checked')).toBe('false');
 });
});
