import React,{useState} from 'react';
import {chooseSelectValue} from './helpers/select';
import {afterEach,describe,expect,it} from 'vitest';
import {cleanup,fireEvent,render,screen,within} from '@testing-library/react';
import {PdPaginationBar} from '../src/direction/components/PdPaginationBar';

afterEach(cleanup);
function Harness({total=680}:{total?:number}){
 const [page,setPage]=useState(1),[size,setSize]=useState(50);
 const pages=Math.max(1,Math.ceil(total/size));
 return <><output data-testid="page">{page}</output>
  <PdPaginationBar total={total} currentPage={Math.min(page,pages)} totalPages={pages}
   setPage={setPage} pageSize={size} setPageSize={setSize}/></>;
}
const pages=()=>within(document.querySelector('.desktop-page-numbers') as HTMLElement)
 .getAllByRole('button').map(button=>button.textContent);

describe('主限表分页与星阙一致',()=>{
 it('首末页始终可达，省略号可前后跳五页，末尾不出现重复页码',()=>{
  render(<Harness/>);
  expect(pages()).toEqual(['1','2','3','4','5','•••','14']);
  fireEvent.click(screen.getByRole('button',{name:'第14页'}));
  expect(screen.getByTestId('page').textContent).toBe('14');
  expect(pages()).toEqual(['1','•••','10','11','12','13','14']);
  fireEvent.click(screen.getByRole('button',{name:'向前5页'}));
  expect(screen.getByTestId('page').textContent).toBe('9');
  expect(pages()).toEqual(['1','•••','7','8','9','10','11','•••','14']);
  fireEvent.click(screen.getByRole('button',{name:'向后5页'}));
  expect(screen.getByTestId('page').textContent).toBe('14');
  fireEvent.click(screen.getByRole('button',{name:'第1页'}));
  expect(screen.getByTestId('page').textContent).toBe('1');
 });
 it('改变每页条数保留当前页，仅当新页数不足时收敛到末页',()=>{
  render(<Harness/>);
  fireEvent.click(screen.getByRole('button',{name:'第2页'}));
  expect(screen.getByRole('combobox',{name:'每页显示条数'})).toHaveAttribute('data-slot','select-trigger');
  chooseSelectValue('每页显示条数','20');
  expect(screen.getByTestId('page').textContent).toBe('2');
  fireEvent.click(screen.getByRole('button',{name:'第34页'}));
  chooseSelectValue('每页显示条数','100');
  expect(screen.getByTestId('page').textContent).toBe('7');
  expect(pages()).toEqual(['1','2','3','4','5','6','7']);
 });
});
