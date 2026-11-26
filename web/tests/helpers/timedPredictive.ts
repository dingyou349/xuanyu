import {fireEvent,screen} from '@testing-library/react';
import {chooseSelectOption} from './select';

export function openTimedEditor(name:string){
 if(!screen.queryByRole('dialog',{name:`${name}时间编辑器`}))
  fireEvent.click(screen.getByRole('button',{name:`${name}时间选择`}));
}
export function closeTimedEditor(name:string){
 fireEvent.keyDown(screen.getByRole('dialog',{name:`${name}时间编辑器`}),{key:'Escape'});
}
export function setTimedQuick(name:string,digits:string){
 fireEvent.doubleClick(screen.getByRole('button',{name:`${name}时间选择`}));
 fireEvent.change(screen.getByLabelText(`${name}快捷时间`),{target:{value:digits}});
}
export function setTimedYear(name:string,year:number){
 openTimedEditor(name);
 const input=screen.getByLabelText('年份');
 fireEvent.change(input,{target:{value:String(year)}});fireEvent.blur(input);
 closeTimedEditor(name);
}
export function setTimedPart(name:string,part:'纪元'|'月份'|'日期'|'小时'|'分钟'|'秒'|'时区',value:string|number){
 openTimedEditor(name);
 const suffix=part==='月份'?'月':part==='小时'?'点':part==='分钟'?'分':part==='秒'?'秒':'';
 const option=part==='纪元'?(String(value)==='-1'?'BC':'AD'):`${value}${suffix}`;
 chooseSelectOption(part,option);
 closeTimedEditor(name);
}
export function setTimedMoment(name:string,year:string,month:string,day:string,hour:string,minute:string,era?:string){
 openTimedEditor(name);
 if(era) chooseSelectOption('纪元',era==='-1'?'BC':'AD');
 const input=screen.getByLabelText('年份');
 fireEvent.change(input,{target:{value:year}});fireEvent.blur(input);
 for(const [label,value] of [['月份',`${Number(month)}月`],['日期',String(Number(day))],['小时',`${Number(hour)}点`],['分钟',`${Number(minute)}分`]])
  chooseSelectOption(label,value);
 closeTimedEditor(name);
}
export function selectProfectionGrain(grain:string){
 const label=({y:'年',m:'月',d:'日'} as Record<string,string>)[grain];
 fireEvent.click(screen.getByRole('tab',{name:label}));
}
