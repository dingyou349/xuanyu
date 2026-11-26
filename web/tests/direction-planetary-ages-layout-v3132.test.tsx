import React from 'react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {fireEvent,render,screen,within} from '@testing-library/react';
import {AstroPlanetaryAgesOriginalPanel} from '../src/direction/AstroPlanetaryAgesOriginalPanel';

const objects=[['Moon',100],['Mercury',25],['Venus',220],['Sun',15],['Mars',65],['Jupiter',180],['Saturn',280]]
 .map(([id,lon])=>({id,lon}));
const chart={params:{birth:'2000-01-01 12:00:00'},result:{chart:{objects}}};
beforeEach(()=>{localStorage.clear();vi.useFakeTimers();vi.setSystemTime(new Date(2026,5,1,12));});
afterEach(()=>vi.useRealTimers());

describe('3.13.2 行星年龄右栏',()=>{
 it('年数选择在七阶段和四档表之前，显示各阶段说明并同步高亮',()=>{
  render(<AstroPlanetaryAgesOriginalPanel chart={chart}/>);
  const workspace=screen.getByLabelText('托勒密七行星人生阶段');
  const side=screen.getByRole('region',{name:'行星年龄设置与阶段'});
  expect(workspace).toHaveAttribute('data-workbench-columns','chart-side');
  expect(workspace.children).toHaveLength(2);
  expect(workspace.lastElementChild).toBe(side);
  const options=within(side).getByRole('radiogroup',{name:'行星年数档'});
  const bands=within(side).getByLabelText('人生七阶段');
  const table=within(side).getByRole('table',{name:'行星年四档'});
  expect(options.compareDocumentPosition(bands)&Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(bands.compareDocumentPosition(table)&Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  const rows=within(bands).getAllByRole('listitem');
  const themes=['婴幼','童年求学','少年','青壮','中年','老成','暮年'];
  expect(rows).toHaveLength(7);
  themes.forEach((theme,index)=>expect(rows[index].textContent).toContain(theme));
  expect(rows[3].textContent).toContain('日 · 当前');
  fireEvent.click(within(options).getByRole('radio',{name:'大年'}));
  expect(within(table).getAllByRole('cell').filter(cell=>cell.getAttribute('data-active')==='true')).toHaveLength(7);
 });
 it('未提供出生信息时保留说明和选择，但不推定当前年龄',()=>{
  render(<AstroPlanetaryAgesOriginalPanel/>);
  const side=screen.getByRole('region',{name:'行星年龄设置与阶段'});
  expect(within(side).queryByText(/当前年龄/)).toBeNull();
  expect(within(side).getByText(/婴幼/)).toBeTruthy();
  expect(within(side).getByRole('radio',{name:'小年'}).getAttribute('aria-checked')).toBe('true');
 });
});
