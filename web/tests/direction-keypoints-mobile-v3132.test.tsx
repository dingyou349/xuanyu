import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {fireEvent,render,screen,within} from '@testing-library/react';
import {chooseSelectValue} from './helpers/select';
import {AstroKeypointsOriginalPanel} from '../src/direction/AstroKeypointsOriginalPanel';

const objects=[['Sun',15],['Moon',100],['Mercury',160],['Venus',330],['Mars',285],['Jupiter',95],['Saturn',200]]
 .map(([id,lon])=>({id,lon}));
const chart={params:{birth:'2000-01-01 12:00:00'},result:{chart:{objects,angles:[{id:'Asc',lon:180}],isDiurnal:true}}};
beforeEach(()=>{
 localStorage.clear();
 vi.stubGlobal('matchMedia',(query:string)=>({media:query,matches:query==='(max-width: 767px)',
  addEventListener:vi.fn(),removeEventListener:vi.fn(),addListener:vi.fn(),removeListener:vi.fn(),dispatchEvent:vi.fn()}));
});
afterEach(()=>vi.unstubAllGlobals());

it('手机年龄段切换覆盖全部 120 年，释放点和星位挂钩使用同一结果',()=>{
 render(<AstroKeypointsOriginalPanel chart={chart}/>);
 let rows=screen.getAllByTestId('keypoints-row');
 expect(rows).toHaveLength(30);
 expect(rows[0]).toHaveAttribute('data-age','1');
 expect(rows[29]).toHaveAttribute('data-age','30');
 fireEvent.click(screen.getByRole('radio',{name:'91–120岁'}));
 rows=screen.getAllByTestId('keypoints-row');
 expect(rows[0]).toHaveAttribute('data-age','91');
 expect(rows[29]).toHaveAttribute('data-age','120');
 expect(screen.queryByRole('combobox',{name:'数字相位释放点'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'数字相位参数'}));
 let settings=screen.getByRole('dialog',{name:'数字相位参数'});
 chooseSelectValue('数字相位释放点','body');
 fireEvent.click(within(settings).getByRole('button',{name:'关闭'}));
 expect(screen.getAllByTestId('keypoints-row')[0]).toHaveAttribute('data-age','91');
 fireEvent.click(screen.getByRole('button',{name:'数字相位星位'}));
 const details=screen.getByRole('dialog',{name:'数字相位星位'});
 expect(within(details).getAllByTestId('keypoints-position')[0]).toHaveTextContent('第7座·小年18');
 fireEvent.click(within(details).getByRole('button',{name:'关闭'}));
 fireEvent.click(screen.getByRole('button',{name:'数字相位参数'}));
 settings=screen.getByRole('dialog',{name:'数字相位参数'});
 expect(within(settings).getByRole('combobox',{name:'数字相位释放点'})).toHaveAttribute('data-value','body');
});
