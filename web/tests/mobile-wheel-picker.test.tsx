import {useState} from 'react';
import {fireEvent,render,screen,waitFor} from '@testing-library/react';
import {expect,it,vi} from 'vitest';
import {WheelColumn,type WheelItem} from '../src/components/ScrollWheelPicker';
import {DateTimePickerModal} from '../src/components/DateTimePickerModal';
import {WheelMotionProvider,useWheelsMoving} from '../src/components/ui/wheel-picker-motion';

function Cities(){
 const [value,setValue]=useState('beijing');
 return <WheelColumn ariaLabel="城市" value={value} onChange={setValue} items={[
  {value:'beijing',label:'北京'},{value:'shenzhen',label:'深圳'},{value:'shanghai',label:'上海'},
 ]}/>;
}

it('finds a named city from keyboard text without removing spinbutton semantics',()=>{
 render(<Cities/>);const wheel=screen.getByRole('spinbutton',{name:'城市'});wheel.focus();
 fireEvent.keyDown(wheel,{key:'深'});
 expect(wheel).toHaveAttribute('aria-valuetext','深圳');
 expect(wheel).toHaveFocus();
});

it('preserves generic values and stays within a replaced finite option list',()=>{
 const a={id:'leap'},b={id:'normal'},change=vi.fn();
 const items:WheelItem<{id:string}>[]=[{value:a,label:'闰六月'},{value:b,label:'七月'}];
 const view=render(<WheelColumn ariaLabel="农历月" items={items} value={a} onChange={change}/>);
 const wheel=screen.getByRole('spinbutton',{name:'农历月'});
 fireEvent.keyDown(wheel,{key:'ArrowUp'});expect(change).toHaveBeenCalledWith(b);
 change.mockClear();view.rerender(<WheelColumn ariaLabel="农历月" items={[items[0]]} value={a} onChange={change}/>);
 fireEvent.keyDown(wheel,{key:'ArrowUp'});expect(change).not.toHaveBeenCalled();
 expect(wheel).toHaveAttribute('aria-valuetext','闰六月');
});

it('does not turn an external reset into a stale delayed selection',async()=>{
 const change=vi.fn(),items=[{value:10,label:'10'},{value:11,label:'11'},{value:12,label:'12'}];
 const view=render(<WheelColumn ariaLabel="分钟" items={items} value={11} onChange={change}/>);
 view.rerender(<WheelColumn ariaLabel="分钟" items={items} value={10} onChange={change}/>);
 await waitFor(()=>expect(screen.getByRole('spinbutton',{name:'分钟'})).toHaveAttribute('aria-valuenow','10'));
 expect(change).not.toHaveBeenCalled();
});

it('commits upstream wheel gestures through the same named control',async()=>{
 render(<Cities/>);const wheel=screen.getByRole('spinbutton',{name:'城市'});
 fireEvent.wheel(wheel.querySelector('[data-rwp]')!,{deltaY:100,cancelable:true});
 await waitFor(()=>expect(wheel).toHaveAttribute('aria-valuetext','深圳'));
 expect(wheel.querySelector('[data-rwp]')).toHaveAttribute('tabindex','-1');
});

it('waits for a moving date wheel before allowing confirmation',async()=>{
 const confirm=vi.fn();
 render(<DateTimePickerModal isOpen initialValue={{date:'2024-02-29',time:'12:34:56'}} onConfirm={confirm} onCancel={()=>{}}/>);
 const wheel=screen.getByRole('spinbutton',{name:'出生分钟选择'});
 fireEvent.wheel(wheel.querySelector('[data-rwp]')!,{deltaY:100,cancelable:true});
 const apply=screen.getByRole('button',{name:'确定'});
 expect(apply).toBeDisabled();
 fireEvent.click(apply);expect(confirm).not.toHaveBeenCalled();
 await waitFor(()=>expect(wheel).toHaveAttribute('aria-valuenow','35'));
 expect(apply).toBeEnabled();fireEvent.click(apply);
 expect(confirm).toHaveBeenCalledWith('2024-02-29','12:35:56');
});

it('cancels outstanding animation frames when a moving wheel is removed',()=>{
 let nextId=0;const frames=new Map<number,FrameRequestCallback>();
 vi.stubGlobal('requestAnimationFrame',(callback:FrameRequestCallback)=>{frames.set(++nextId,callback);return nextId;});
 vi.stubGlobal('cancelAnimationFrame',(id:number)=>{frames.delete(id);});
 try{
  const change=vi.fn(),view=render(<WheelColumn ariaLabel="分钟" value={1} items={[{value:1,label:'1'},{value:2,label:'2'}]} onChange={change}/>);
  fireEvent.wheel(screen.getByRole('spinbutton').querySelector('[data-rwp]')!,{deltaY:100,cancelable:true});
  expect(frames.size).toBeGreaterThan(0);
  view.unmount();expect(frames.size).toBe(0);expect(change).not.toHaveBeenCalled();
 }finally{vi.unstubAllGlobals();}
});

function MotionStatus(){return <output>{useWheelsMoving()?'moving':'settled'}</output>;}
it('cancels an interrupted touch without leaving confirmation blocked',()=>{
 render(<WheelMotionProvider><Cities/><MotionStatus/></WheelMotionProvider>);
 const wheel=screen.getByRole('spinbutton'),ring=wheel.querySelector('[data-rwp]')!;
 fireEvent.touchStart(ring,{touches:[{clientY:200}],cancelable:true});
 expect(screen.getByText('moving')).toBeInTheDocument();
 fireEvent.touchMove(ring,{touches:[{clientY:156}],cancelable:true});
 fireEvent.touchCancel(ring,{touches:[],cancelable:true});
 expect(screen.getByText('settled')).toBeInTheDocument();
 expect(wheel).toHaveAttribute('aria-valuetext','北京');
});

it('fully cancels a drag when linked options are replaced',()=>{
 const change=vi.fn(),items=[{value:1,label:'1'},{value:2,label:'2'},{value:3,label:'3'}];
 const content=(values:typeof items,value:number)=><WheelMotionProvider><WheelColumn ariaLabel="日期" items={values} value={value} onChange={change}/><MotionStatus/></WheelMotionProvider>;
 const view=render(content(items,1)),ring=screen.getByRole('spinbutton').querySelector('[data-rwp]')!;
 fireEvent.touchStart(ring,{touches:[{clientY:200}],cancelable:true});
 fireEvent.touchMove(ring,{touches:[{clientY:156}],cancelable:true});
 view.rerender(content([{value:10,label:'10'},{value:11,label:'11'}],10));
 expect(screen.getByText('settled')).toBeInTheDocument();
 fireEvent.touchMove(ring,{touches:[{clientY:112}],cancelable:true});
 fireEvent.touchEnd(ring,{touches:[],cancelable:true});
 expect(screen.getByText('settled')).toBeInTheDocument();
 expect(change).not.toHaveBeenCalled();
 expect(screen.getByRole('spinbutton')).toHaveAttribute('aria-valuenow','10');
});

it('cancels a queued first frame when a reverse wheel gesture hits the boundary',()=>{
 let nextId=0;const frames=new Map<number,FrameRequestCallback>();
 const now=vi.spyOn(Date,'now').mockReturnValue(1000);
 vi.stubGlobal('requestAnimationFrame',(callback:FrameRequestCallback)=>{frames.set(++nextId,callback);return nextId;});
 vi.stubGlobal('cancelAnimationFrame',(id:number)=>{frames.delete(id);});
 try{
  render(<WheelMotionProvider><Cities/><MotionStatus/></WheelMotionProvider>);
  const ring=screen.getByRole('spinbutton').querySelector('[data-rwp]')!;
  fireEvent.wheel(ring,{deltaY:100,cancelable:true});
  expect(frames.size).toBeGreaterThan(0);expect(screen.getByText('moving')).toBeInTheDocument();
  now.mockReturnValue(1200);fireEvent.wheel(ring,{deltaY:-100,cancelable:true});
  expect(screen.getByText('settled')).toBeInTheDocument();expect(frames.size).toBe(0);
  expect(screen.getByRole('spinbutton')).toHaveAttribute('aria-valuetext','北京');
 }finally{now.mockRestore();vi.unstubAllGlobals();}
});
