import {screen} from '@testing-library/react';
import {openTimedEditor,closeTimedEditor,setTimedPart,setTimedYear} from './timedPredictive';

export function returnTimeName(){
 const label=screen.getByRole('button',{name:/^(太阳|月亮)返照时间选择$/}).getAttribute('aria-label')!;
 return label.replace(/时间选择$/,'');
}
export function openReturnEditor(){openTimedEditor(returnTimeName());}
export function closeReturnEditor(){closeTimedEditor(returnTimeName());}
export function readReturnYear(){
 openReturnEditor();const year=(screen.getByLabelText('年份') as HTMLInputElement).value;closeReturnEditor();return year;
}
export function setReturnYear(year:number){setTimedYear(returnTimeName(),year);}
export function setReturnPart(part:'纪元'|'月份'|'时区',value:string|number){setTimedPart(returnTimeName(),part,value);}
