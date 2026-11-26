import React, {useState} from 'react';
import {act, cleanup, fireEvent, render, screen} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {DivinationTimeField, type DivinationMoment} from '../src/renderers/horary/DivinationTimeField';

afterEach(() => { cleanup(); vi.useRealTimers(); });

function Fixture({initial, changed}:{initial:DivinationMoment; changed:(value:DivinationMoment)=>void}) {
  const [value, setValue] = useState(initial);
  return <DivinationTimeField label="卜卦" value={value} onCommit={next=>{changed(next);setValue(next);}}/>;
}

function pointer(target:Element|Window, type:string, x:number, y:number, id=1, pointerType='mouse') {
  const event = new MouseEvent(type, {bubbles:true, cancelable:true, button:0, clientX:x, clientY:y});
  Object.defineProperties(event, {pointerId:{value:id}, pointerType:{value:pointerType}});
  fireEvent(target, event);
}

function open(initial:DivinationMoment, changed=vi.fn()) {
  render(<Fixture initial={initial} changed={changed}/>);
  fireEvent.click(screen.getByRole('button',{name:'卜卦时间'}));
  return changed;
}

describe('3.13.2 时间分项拖动',()=>{
  it('按原始日期跨月夹取月底，松手提交且不打开下拉',()=>{
    const changed=open({date:'2025-01-31',time:'12:00:00',zone:'+08:00'});
    const month=screen.getByRole('combobox',{name:'月份'});
    pointer(month,'pointerdown',100,100);
    pointer(window,'pointermove',118,100);
    expect(month).toHaveTextContent('2月');
    expect(screen.getByRole('combobox',{name:'日期'})).toHaveTextContent('28');
    pointer(window,'pointermove',136,100);
    expect(month).toHaveTextContent('3月');
    expect(screen.getByRole('combobox',{name:'日期'})).toHaveTextContent('31');
    pointer(window,'pointerup',136,100);
    expect(changed).toHaveBeenLastCalledWith({date:'2025-03-31',time:'12:00:00',zone:'+08:00'});
    fireEvent.click(month);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('秒数拖动跨越午夜并保留时区',()=>{
    const changed=open({date:'2026-12-31',time:'23:59:59',zone:'-05:30'});
    const seconds=screen.getByRole('combobox',{name:'秒'});
    pointer(seconds,'pointerdown',100,100);
    pointer(window,'pointermove',106,100);
    pointer(window,'pointerup',106,100);
    expect(changed).toHaveBeenLastCalledWith({date:'2027-01-01',time:'00:00:00',zone:'-05:30'});
  });

  it('日期拖动跨越 1582 年历法切换',()=>{
    const changed=open({date:'1582-10-04',time:'12:00:00',zone:'+08:00'});
    const day=screen.getByRole('combobox',{name:'日期'});
    pointer(day,'pointerdown',100,100);
    pointer(window,'pointermove',112,100);
    pointer(window,'pointerup',112,100);
    expect(changed).toHaveBeenLastCalledWith({date:'1582-10-15',time:'12:00:00',zone:'+08:00'});
  });

  it('拖动时节流计算，松手补发最终值',()=>{
    vi.useFakeTimers();
    const changed=open({date:'2026-01-01',time:'10:00:00',zone:'+08:00'});
    const minute=screen.getByRole('combobox',{name:'分钟'});
    pointer(minute,'pointerdown',100,100);
    pointer(window,'pointermove',106,100);
    pointer(window,'pointermove',112,100);
    expect(changed).not.toHaveBeenCalled();
    act(()=>vi.advanceTimersByTime(150));
    expect(changed).toHaveBeenLastCalledWith({date:'2026-01-01',time:'10:02:00',zone:'+08:00'});
    pointer(window,'pointermove',118,100);
    pointer(window,'pointerup',118,100);
    expect(changed).toHaveBeenCalledTimes(2);
    expect(changed).toHaveBeenLastCalledWith({date:'2026-01-01',time:'10:03:00',zone:'+08:00'});
  });

  it('焦点在年份输入框时可正常选择文字和编辑',()=>{
    const changed=open({date:'2026-01-01',time:'10:00:00',zone:'+08:00'});
    const year=screen.getByLabelText('年份');
    year.focus();
    pointer(year,'pointerdown',100,100);
    pointer(window,'pointermove',112,100);
    pointer(window,'pointerup',112,100);
    expect(changed).not.toHaveBeenCalled();
    fireEvent.change(year,{target:{value:'2024'}});
    fireEvent.blur(year);
    expect(changed).toHaveBeenLastCalledWith({date:'2024-01-01',time:'10:00:00',zone:'+08:00'});
  });

  it('触屏指针拖动后可提交，其他手指不会改变操作',()=>{
    const changed=open({date:'2026-01-31',time:'10:00:00',zone:'+08:00'});
    const month=screen.getByRole('combobox',{name:'月份'});
    pointer(month,'pointerdown',100,100,7,'touch');
    pointer(window,'pointermove',118,100,8,'touch');
    expect(month).toHaveTextContent('1月');
    pointer(window,'pointermove',118,100,7,'touch');
    pointer(window,'pointerup',118,100,7,'touch');
    expect(changed).toHaveBeenLastCalledWith({date:'2026-02-28',time:'10:00:00',zone:'+08:00'});
  });

  it('触屏指针轻点仍打开下拉选项',async()=>{
    const changed=open({date:'2026-01-31',time:'10:00:00',zone:'+08:00'});
    const month=screen.getByRole('combobox',{name:'月份'});
    pointer(month,'pointerdown',100,100,7,'touch');
    pointer(window,'pointerup',100,100,7,'touch');
    fireEvent.click(month);
    expect(await screen.findByRole('listbox')).toBeInTheDocument();
    expect(changed).not.toHaveBeenCalled();
  });

  it('先提交尚在编辑的年份，再按新年份拖动月份',()=>{
    const changed=open({date:'2026-01-31',time:'10:00:00',zone:'+08:00'});
    const year=screen.getByLabelText('年份');
    year.focus();
    fireEvent.change(year,{target:{value:'2024'}});
    const month=screen.getByRole('combobox',{name:'月份'});
    pointer(month,'pointerdown',100,100);
    pointer(window,'pointermove',118,100);
    pointer(window,'pointerup',118,100);
    expect(changed).toHaveBeenLastCalledWith({date:'2024-02-29',time:'10:00:00',zone:'+08:00'});
  });

  it('年份无效时反复尝试拖动不会丢失输入或提交旧值',()=>{
    const changed=open({date:'2026-01-31',time:'10:00:00',zone:'+08:00'});
    const year=screen.getByLabelText('年份');
    year.focus();
    fireEvent.change(year,{target:{value:'0'}});
    const month=screen.getByRole('combobox',{name:'月份'});
    for (let i=0;i<2;i++) {
      pointer(month,'pointerdown',100,100);
      pointer(window,'pointermove',118,100);
      pointer(window,'pointerup',118,100);
    }
    expect(changed).not.toHaveBeenCalled();
    expect(year).toHaveValue(0);
    expect(screen.getByRole('alert')).toHaveTextContent('年份须为');
  });

  it('关闭编辑器会取消尚未提交的拖动并移除监听',()=>{
    vi.useFakeTimers();
    const changed=open({date:'2026-01-01',time:'10:00:00',zone:'+08:00'});
    const minute=screen.getByRole('combobox',{name:'分钟'});
    pointer(minute,'pointerdown',100,100);
    pointer(window,'pointermove',106,100);
    fireEvent.keyDown(screen.getByRole('dialog',{name:'卜卦时间编辑器'}),{key:'Escape'});
    pointer(window,'pointermove',112,100);
    act(()=>vi.advanceTimersByTime(150));
    pointer(window,'pointerup',112,100);
    expect(changed).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button',{name:'卜卦时间'}));
    expect(screen.getByRole('combobox',{name:'分钟'})).toHaveTextContent('0分');
  });
});
