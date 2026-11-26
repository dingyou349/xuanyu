import React from 'react';
import {beforeEach,describe,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {AstroPrimaryDirectionTable} from '../src/direction/AstroPrimaryDirectionTable';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/platform/tauriBridge',()=>({invokeUniversalBackendRpc:rpc}));
// The fixture includes an antiscion; the reference hides it unless the applied setting enables it.
const chart={params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30N00',lon:'120E00',pdAntiscia:1},
 result:{chart:{objects:[{id:'Sun',lon:15}]}}};
const response={pd:[
 [8.5,'N_Saturn_0','N_Sun_0','Z','1998-07-01 12:00:00'],
 [-9,'D_Saturn_90','N_Moon_0','Z','1999-07-01 12:00:00'],
 [10,'S_Moon_60','N_Sun_0','Z','2000-07-01 12:00:00'],
 [11,'A_Venus_0','N_Moon_0','Z','2001-07-01 12:00:00'],
]};
beforeEach(()=>{cleanup();localStorage.clear();rpc.mockReset().mockResolvedValue(response);});
const table=()=>screen.getByRole('region',{name:'主限推运数据表格'});
const dates=()=>Array.from(table().querySelectorAll('tbody tr')).map(row=>row.textContent||'');
describe('主限表头按星阙筛选与显示',()=>{
 it('本体只显示星体，相位不重复添加前缀符号',async()=>{
  render(<AstroPrimaryDirectionTable chart={chart}/>);
  await waitFor(()=>expect(dates()).toHaveLength(4));
  const rows=table().querySelectorAll<HTMLTableRowElement>('tbody tr');
  expect(rows[0].cells[3].querySelector('.pd-source-readable')?.textContent).toBe('♄');
  expect(rows[0].cells[4].querySelector('.pd-source-readable')?.textContent).toBe('☉');
  expect(rows[1].cells[3].querySelector('.pd-source-readable')?.textContent).toBe('♄ 的 □90 度右相位处');
  expect(rows[0].cells[3].querySelector('[data-primary-source-glyph]')).toHaveAttribute('data-primary-source-glyph','Saturn');
  expect(rows[0].cells[4].querySelector('[data-primary-source-glyph]')).toHaveAttribute('data-primary-source-glyph','Sun');
  expect(rows[1].cells[3].querySelector('[data-primary-source-glyph]')).toHaveAttribute('data-primary-source-glyph','Saturn');
  expect(rows[1].cells[3].querySelector('.pd-source-aspect')?.textContent).toBe('□');
  expect(rows[1].cells[3].querySelector('.pd-source-degree')?.textContent).toBe('90');
 });
 it('迫星多选取并集，应星和日期各列再取交集，重置后恢复',async()=>{
  render(<AstroPrimaryDirectionTable chart={chart}/>);
  await waitFor(()=>expect(dates()).toHaveLength(4));
  fireEvent.click(within(table()).getByRole('button',{name:'迫星筛选'}));
  let popup=screen.getByRole('dialog',{name:'迫星筛选'});
  fireEvent.click(within(popup).getByLabelText('♄'));
  fireEvent.click(within(popup).getByLabelText('✶ 六合 60°'));
  fireEvent.click(within(popup).getByRole('button',{name:'确定'}));
  expect(dates()).toHaveLength(3);
  expect(dates().join(' ')).not.toContain('2001-07-01');
  fireEvent.click(within(table()).getByRole('button',{name:'应星筛选'}));
  popup=screen.getByRole('dialog',{name:'应星筛选'});
  fireEvent.click(within(popup).getByLabelText('☉'));
  fireEvent.click(within(popup).getByRole('button',{name:'确定'}));
  expect(dates()).toHaveLength(2);
  expect(dates().join(' ')).not.toContain('1999-07-01');
  fireEvent.click(within(table()).getByRole('button',{name:'日期筛选'}));
  popup=screen.getByRole('dialog',{name:'日期筛选'});
  fireEvent.change(within(popup).getByPlaceholderText('输入年份'),{target:{value:'2000'}});
  fireEvent.click(within(popup).getByRole('button',{name:'搜索'}));
  expect(dates()).toHaveLength(1);expect(dates()[0]).toContain('2000-07-01');
  fireEvent.click(within(table()).getByRole('button',{name:'日期筛选'}));
  popup=screen.getByRole('dialog',{name:'日期筛选'});
  fireEvent.click(within(popup).getByRole('button',{name:'重置'}));
  expect(within(popup).getByPlaceholderText('输入年份')).toHaveValue('');
  expect(dates()).toHaveLength(1);
  fireEvent.click(within(popup).getByRole('button',{name:'搜索'}));
  expect(dates()).toHaveLength(2);
  fireEvent.click(within(table()).getByRole('button',{name:'应星筛选'}));
  popup=screen.getByRole('dialog',{name:'应星筛选'});
  fireEvent.click(within(popup).getByRole('button',{name:'重置'}));
  expect(dates()).toHaveLength(2);
  fireEvent.click(within(popup).getByRole('button',{name:'确定'}));
  expect(dates()).toHaveLength(3);
  fireEvent.click(within(table()).getByRole('button',{name:'迫星筛选'}));
  popup=screen.getByRole('dialog',{name:'迫星筛选'});
  fireEvent.click(within(popup).getByRole('button',{name:'重置'}));
  expect(dates()).toHaveLength(3);
  fireEvent.click(within(popup).getByRole('button',{name:'确定'}));
  expect(dates()).toHaveLength(4);
 });
 it('关闭星体菜单时应用草稿，关闭日期菜单时保留已提交的筛选',async()=>{
  render(<AstroPrimaryDirectionTable chart={chart}/>);
  await waitFor(()=>expect(dates()).toHaveLength(4));
  fireEvent.click(within(table()).getByRole('button',{name:'迫星筛选'}));
  let popup=screen.getByRole('dialog',{name:'迫星筛选'});
  fireEvent.click(within(popup).getByLabelText('♄'));
  fireEvent.pointerDown(document.body);
  expect(dates()).toHaveLength(2);
  fireEvent.click(within(table()).getByRole('button',{name:'日期筛选'}));
  popup=screen.getByRole('dialog',{name:'日期筛选'});
  fireEvent.change(within(popup).getByPlaceholderText('输入年份'),{target:{value:'1998'}});
  fireEvent.pointerDown(document.body);
  expect(dates()).toHaveLength(2);
 });
});
