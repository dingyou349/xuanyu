import React,{useState} from 'react';
import {fireEvent,render,screen} from '@testing-library/react';
import {expect,it,vi} from 'vitest';
import {PdYearsInput} from '../src/direction/components/PdYearsInput';
import {readOriginalPdSettings} from '../src/direction/pdOriginalSettings';

it('清空主限年数时立即回显 1，继续输入并提交显示值',()=>{
 const dirty=vi.fn();
 function Form(){
  const [years,setYears]=useState(100);
  return <><PdYearsInput label="主限年数" value={years} onChange={setYears} onDirty={dirty}/><output>{years}</output></>;
 }
 render(<Form/>);
 const input=screen.getByLabelText('主限年数') as HTMLInputElement;
 fireEvent.focus(input);
 fireEvent.change(input,{target:{value:''}});
 expect(input.value).toBe('1');
 expect(screen.getByText('1',{selector:'output'})).toBeTruthy();
 fireEvent.change(input,{target:{value:'13'}});
 expect(input.value).toBe('13');
 expect(screen.getByText('13',{selector:'output'})).toBeTruthy();
 expect(dirty).toHaveBeenCalledTimes(2);
});

it.each([[12.4,12],[12.5,13],[0,1],[3001,3000]])(
 '恢复保存的年数 %s 时按参考端取整并限制为 %s',
 (value,expected)=>{
  expect(readOriginalPdSettings({params:{pdYears:value}},{}).pdYears).toBe(expected);
 },
);
