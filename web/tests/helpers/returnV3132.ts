import {fireEvent,screen,within} from '@testing-library/react';
import {chooseSelectValue,openSelect} from './select';

const values:Record<string,string>={返照盘:'singlechart',原命盘:'nautalchart',对比盘:'doublechart',第二返照盘:'secsinglechart',第二返照对比盘:'secdoublechart'};
export function returnViewValue(name:string){
 const value=values[name];if(!value)throw new Error(`未知返照视图：${name}`);return value;
}
export function returnViewOption(name:string){
 const option=queryReturnViewOption(name);
 if(!option)throw new Error(`没有返照视图：${name}`);
 return option;
}
export function queryReturnViewOption(name:string){
 const trigger=openSelect('返照显示');
 const option=within(screen.getByRole('listbox')).queryByRole('option',{name});
 fireEvent.keyDown(trigger,{key:'Escape'});
 return option;
}
export function returnViewOptionsCount(){
 const trigger=openSelect('返照显示');
 const count=within(screen.getByRole('listbox')).getAllByRole('option').length;
 fireEvent.keyDown(trigger,{key:'Escape'});
 return count;
}
export async function waitForReturnView(name:string){
 await screen.findByText('精确返照：',{}, {timeout:8000});
 // A visited tab can remain mounted but hidden while its new panel loads.
 await screen.findByRole('combobox',{name:'返照显示'},{timeout:8000});
 return returnViewOption(name);
}
export function changeReturnView(name:string){
 chooseSelectValue('返照显示',returnViewValue(name));
}
export async function changeReturnViewAfterReady(name:string){
 await waitForReturnView(name);changeReturnView(name);
}
