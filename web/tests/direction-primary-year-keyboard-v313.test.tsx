import React,{useState} from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {act,cleanup,fireEvent,render,screen} from '@testing-library/react';
import {PdYearsInput} from '../src/direction/components/PdYearsInput';

afterEach(cleanup);

function renderYears(initial=100){
 function Form(){
  const [years,setYears]=useState(initial);
  return <><PdYearsInput label="年数" value={years} onChange={setYears} onDirty={()=>{}}/>
   <output aria-label="实际年数">{years}</output></>;
 }
 render(<Form/>);
 return {
  input:screen.getByLabelText('年数') as HTMLInputElement,
  actual:screen.getByLabelText('实际年数'),
 };
}

it('输入小数时保留参考端的编辑草稿，失焦后显示实际整数',()=>{
 const {input,actual}=renderYears();
 fireEvent.focus(input);
 fireEvent.change(input,{target:{value:'12'}});
 fireEvent.change(input,{target:{value:'12.4'}});
 expect(input.value).toBe('12.4');
 expect(actual.textContent).toBe('12');
 fireEvent.blur(input);
 expect(input.value).toBe('12');
});

it('保留有意义的前导零，失焦时按年数归一',()=>{
 const {input,actual}=renderYears();
 fireEvent.focus(input);
 for(const value of ['0','00','001','0012']) {
  fireEvent.change(input,{target:{value}});
  expect(input.value).toBe(value);
 }
 expect(actual.textContent).toBe('12');
 fireEvent.blur(input);
 expect(input.value).toBe('12');
});

it('删除至空时按参考端是否改变了计算值保留或归一草稿',()=>{
 const {input,actual}=renderYears();
 fireEvent.focus(input);
 fireEvent.change(input,{target:{value:''}});
 expect(input.value).toBe('1');
 fireEvent.change(input,{target:{value:'13'}});
 fireEvent.change(input,{target:{value:'1'}});
 fireEvent.change(input,{target:{value:''}});
 expect(input.value).toBe('');
 expect(actual.textContent).toBe('1');
 fireEvent.change(input,{target:{value:'3'}});
 expect(input.value).toBe('3');
 expect(actual.textContent).toBe('3');
 fireEvent.blur(input);
 expect(input.value).toBe('3');
});

it('越界草稿编辑时不更改计算值，失焦后限制到范围',()=>{
 const {input,actual}=renderYears();
 fireEvent.focus(input);
 fireEvent.change(input,{target:{value:'0'}});
 expect(input.value).toBe('0');
 expect(actual.textContent).toBe('100');
 fireEvent.blur(input);
 expect(input.value).toBe('1');
 expect(actual.textContent).toBe('1');
 fireEvent.focus(input);
 fireEvent.change(input,{target:{value:'3001'}});
 expect(input.value).toBe('3001');
 expect(actual.textContent).toBe('1');
 fireEvent.blur(input);
 expect(input.value).toBe('3000');
 expect(actual.textContent).toBe('3000');
});

it('按回车时结束小数草稿并保持计算值',()=>{
 const {input,actual}=renderYears();
 fireEvent.focus(input);
 fireEvent.change(input,{target:{value:'12'}});
 fireEvent.change(input,{target:{value:'12.4'}});
 fireEvent.keyDown(input,{key:'Enter',code:'Enter'});
 expect(input.value).toBe('12');
 expect(actual.textContent).toBe('12');
});

it('越界草稿中按方向键以最后有效年数递增或递减',()=>{
 const {input,actual}=renderYears();
 fireEvent.focus(input);
 fireEvent.change(input,{target:{value:'0'}});
 fireEvent.keyDown(input,{key:'ArrowUp',code:'ArrowUp'});
 expect(input.value).toBe('101');
 expect(actual.textContent).toBe('101');
 fireEvent.change(input,{target:{value:'3001'}});
 fireEvent.keyDown(input,{key:'ArrowDown',code:'ArrowDown'});
 expect(input.value).toBe('100');
 expect(actual.textContent).toBe('100');
});

it('鼠标箭头从最后有效年数步进，越界草稿不会改变步进基准',()=>{
 const {input,actual}=renderYears();
 fireEvent.focus(input);
 fireEvent.change(input,{target:{value:'0'}});
 fireEvent.pointerDown(screen.getByRole('button',{name:'增加年数'}),{button:0,pointerId:1});
 fireEvent.pointerUp(screen.getByRole('button',{name:'增加年数'}),{button:0,pointerId:1});
 expect(input.value).toBe('101');
 expect(actual.textContent).toBe('101');
 fireEvent.change(input,{target:{value:'3001'}});
 fireEvent.pointerDown(screen.getByRole('button',{name:'减少年数'}),{button:0,pointerId:1});
 fireEvent.pointerUp(screen.getByRole('button',{name:'减少年数'}),{button:0,pointerId:1});
 expect(input.value).toBe('100');
 expect(actual.textContent).toBe('100');
});

it('按 Shift 加方向键以十年步进，且输入法组合期间不处理方向键或回车',()=>{
 const {input,actual}=renderYears();
 fireEvent.focus(input);
 fireEvent.keyDown(input,{key:'ArrowUp',code:'ArrowUp',shiftKey:true});
 expect(input.value).toBe('110');expect(actual.textContent).toBe('110');
 fireEvent.keyDown(input,{key:'ArrowDown',code:'ArrowDown',shiftKey:true});
 expect(input.value).toBe('100');expect(actual.textContent).toBe('100');
 fireEvent.change(input,{target:{value:'12'}});
 fireEvent.change(input,{target:{value:'12.4'}});
 fireEvent.keyDown(input,{key:'Enter',code:'Enter',isComposing:true});
 expect(input.value).toBe('12.4');
 fireEvent.keyDown(input,{key:'ArrowUp',code:'ArrowUp',isComposing:true});
 expect(input.value).toBe('12.4');expect(actual.textContent).toBe('12');
});


it('长按步进键按参考端节奏重复，松开后停止',()=>{
 vi.useFakeTimers();
 try{
  const {input,actual}=renderYears();
  const up=screen.getByRole('button',{name:'增加年数'});
  fireEvent.pointerDown(up,{button:0,pointerId:1});
  expect(input.value).toBe('101');
  act(()=>vi.advanceTimersByTime(599));expect(input.value).toBe('101');
  act(()=>vi.advanceTimersByTime(1));expect(input.value).toBe('102');
  act(()=>vi.advanceTimersByTime(200));expect(input.value).toBe('103');
  fireEvent.pointerUp(up,{button:0,pointerId:1});
  act(()=>vi.advanceTimersByTime(1000));
  expect(input.value).toBe('103');expect(actual.textContent).toBe('103');
 }finally{vi.useRealTimers();}
});

it('耗时的重复步进结束后，再等待 200 毫秒才进入下一步',async()=>{
 const fireTimes:number[]=[];
 const realTimeout=window.setTimeout.bind(window),realInterval=window.setInterval.bind(window);
 let slowSteps=0,thirdStep:()=>void=()=>{};
 const done=new Promise<void>(resolve=>{thirdStep=resolve;});
 let watchdog:number|undefined;
 const wrap=(callback:TimerHandler,delay:number|undefined)=>{
  if(delay!==200||typeof callback!=='function')return callback;
  return ()=>{
   fireTimes.push(performance.now());
   callback();
   if(++slowSteps===2)thirdStep();
  };
 };
 const timeouts=vi.spyOn(window,'setTimeout').mockImplementation(((fn:TimerHandler,delay?:number,...args:unknown[])=>realTimeout(wrap(fn,delay),delay,...args)) as typeof window.setTimeout);
 const intervals=vi.spyOn(window,'setInterval').mockImplementation(((fn:TimerHandler,delay?:number,...args:unknown[])=>realInterval(wrap(fn,delay),delay,...args)) as typeof window.setInterval);
 function Form(){
  const [years,setYears]=useState(100);
  return <PdYearsInput label="年数" value={years} onChange={next=>{
   if(next===103){const until=performance.now()+150;while(performance.now()<until){};}
   setYears(next);
  }} onDirty={()=>{}}/>;
 }
 render(<Form/>);const input=screen.getByLabelText('年数') as HTMLInputElement;
 const up=screen.getByRole('button',{name:'增加年数'});
 fireEvent.pointerDown(up,{button:0,pointerId:1});
 try{
  await act(async()=>{await Promise.race([done,new Promise((_,reject)=>{watchdog=realTimeout(()=>reject(Error('step timed out')),2500);})]);});
 }finally{window.clearTimeout(watchdog);fireEvent.pointerUp(up,{button:0,pointerId:1});timeouts.mockRestore();intervals.mockRestore();}
 expect(input.value).toBe('104');
 expect(fireTimes[1]-fireTimes[0]).toBeGreaterThanOrEqual(315);
});
