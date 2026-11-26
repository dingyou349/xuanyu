import React from 'react';
import {cleanup,fireEvent,render,screen,within} from '@testing-library/react';
import {afterEach,describe,expect,it,vi} from 'vitest';
import {RelocationTargetInput} from '../src/ai/RelocationTargetInput';

vi.mock('../src/direction/ReturnLocationMap',()=>({ReturnLocationMap:()=> <div>地图占位</div>}));
afterEach(cleanup);

describe('重置盘目标地点',()=>{
  it('初始未提供，空值或越界不得提交；零经纬可明确应用',()=>{
    const change=vi.fn();render(<RelocationTargetInput value={null} onChange={change}/>);
    expect(screen.getByText(/未提供重置地点/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'应用地点'}));
    expect(screen.getByRole('alert')).toHaveTextContent('经纬度');
    fireEvent.change(screen.getByLabelText('重置纬度'),{target:{value:'91'}});
    fireEvent.change(screen.getByLabelText('重置经度'),{target:{value:'0'}});
    fireEvent.click(screen.getByRole('button',{name:'应用地点'}));
    expect(change).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('重置纬度'),{target:{value:'0'}});
    fireEvent.click(screen.getByRole('button',{name:'应用地点'}));
    expect(change).toHaveBeenCalledWith(expect.objectContaining({relocLat:'0',relocLon:'0'}));
  });
  it('取消草稿不提交，清除地点须由用户明确操作',()=>{
    const change=vi.fn(),dirty=vi.fn();
    render(<RelocationTargetInput value={{relocLat:'51n30',relocLon:'0w07'}} onChange={change} onDirtyChange={dirty}/>);
    fireEvent.change(screen.getByLabelText('重置纬度'),{target:{value:'33s52'}});
    expect(dirty).toHaveBeenLastCalledWith(true);
    fireEvent.click(screen.getByRole('button',{name:'取消修改'}));
    expect(screen.getByLabelText('重置纬度')).toHaveValue('51n30');
    expect(change).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button',{name:'清除地点'}));
    expect(change).toHaveBeenCalledWith(null);
  });
  it('来源切换后显示新的受控值，不继承前一人的草稿',()=>{
    const change=vi.fn();const {rerender}=render(<RelocationTargetInput scopeLabel="本人" value={{relocLat:30,relocLon:120}} onChange={change}/>);
    fireEvent.change(screen.getByLabelText('本人重置纬度'),{target:{value:'33'}});
    rerender(<RelocationTargetInput scopeLabel="本人" value={null} onChange={change}/>);
    expect(screen.getByLabelText('本人重置纬度')).toHaveValue('');
    expect(change).not.toHaveBeenCalled();
  });
  it('地点弹窗取消后重开仍未选择，零点必须明确确认',()=>{
    const change=vi.fn();render(<RelocationTargetInput value={null} onChange={change}/>);
    fireEvent.click(screen.getByRole('button',{name:'选择地点'}));
    let dialog=screen.getByRole('dialog',{name:'经纬度查找'});
    expect(within(dialog).getByText('尚未选择地点')).toBeInTheDocument();
    expect(within(dialog).getByRole('button',{name:'确定'})).toBeDisabled();
    fireEvent.click(within(dialog).getByRole('option',{name:/伦敦/}));
    fireEvent.click(within(dialog).getByRole('button',{name:'取消'}));
    expect(change).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button',{name:'选择地点'}));
    dialog=screen.getByRole('dialog',{name:'经纬度查找'});
    expect(within(dialog).getByText('尚未选择地点')).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText('手输纬度'),{target:{value:'0'}});
    fireEvent.change(within(dialog).getByLabelText('手输经度'),{target:{value:'0'}});
    fireEvent.click(within(dialog).getByRole('button',{name:'应用'}));
    fireEvent.click(within(dialog).getByRole('button',{name:'确定'}));
    expect(change).toHaveBeenCalledWith(expect.objectContaining({relocLat:0,relocLon:0}));
  });
  it('地点选择须确认才提交，并且不提供不会生效的目标时区控件',()=>{
    const change=vi.fn();render(<RelocationTargetInput value={null} onChange={change}/>);
    fireEvent.click(screen.getByRole('button',{name:'选择地点'}));
    const dialog=screen.getByRole('dialog',{name:'经纬度查找'});
    fireEvent.click(within(dialog).getByRole('option',{name:/伦敦/}));
    expect(change).not.toHaveBeenCalled();
    expect(within(dialog).queryByLabelText('地点时区')).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button',{name:'确定'}));
    expect(change).toHaveBeenCalledWith(expect.objectContaining({relocName:expect.stringContaining('伦敦')}));
  });
  it('同坐标的不同来源也不会沿用前一份草稿',()=>{
    const value={relocLat:0,relocLon:0};const change=vi.fn();
    const {rerender}=render(<RelocationTargetInput sourceKey="one" value={value} onChange={change}/>);
    fireEvent.change(screen.getByLabelText('重置纬度'),{target:{value:'33'}});
    rerender(<RelocationTargetInput sourceKey="two" value={value} onChange={change}/>);
    expect(screen.getByLabelText('重置纬度')).toHaveValue('0');
    expect(change).not.toHaveBeenCalled();
  });
});
