import {fireEvent,render,screen,waitFor} from '@testing-library/react';
import {expect,it,vi} from 'vitest';
import {CityPickerModal} from '../src/components/CityPickerModal';

function open(){
 const confirm=vi.fn();
 render(<CityPickerModal isOpen onConfirm={confirm} onCancel={()=>{}}/>);
 return confirm;
}

it('preserves six decimal places when applying custom coordinates in unified ReturnLocationPicker',()=>{
 const confirm=open();
 fireEvent.change(screen.getByLabelText('手输经度'),{target:{value:'-73.987654'}});
 fireEvent.change(screen.getByLabelText('手输纬度'),{target:{value:'40.123456'}});
 fireEvent.click(screen.getByRole('button',{name:'应用'}));
 fireEvent.click(screen.getByRole('button',{name:'确定'}));
 expect(confirm).toHaveBeenCalledWith(expect.objectContaining({longitude:-73.987654,latitude:40.123456}));
});

it('blocks cleared coordinates and prevents accidental confirmation at zero',()=>{
 const confirm=open();
 fireEvent.change(screen.getByLabelText('手输经度'),{target:{value:''}});
 fireEvent.click(screen.getByRole('button',{name:'应用'}));
 expect(screen.getByRole('alert')).toHaveTextContent(/请输入有效经纬度/);
 expect(screen.getByRole('button',{name:'确定'})).toBeDisabled();
 fireEvent.click(screen.getByRole('button',{name:'确定'}));
 expect(confirm).not.toHaveBeenCalled();
 expect(screen.getByLabelText('手输经度')).toHaveValue('');
});

it('does not publish an out-of-range longitude or latitude',()=>{
 const confirm=open();
 fireEvent.change(screen.getByLabelText('手输经度'),{target:{value:'300'}});
 fireEvent.change(screen.getByLabelText('手输纬度'),{target:{value:'100'}});
 fireEvent.click(screen.getByRole('button',{name:'应用'}));
 expect(screen.getByRole('alert')).toHaveTextContent(/请输入有效经纬度/);
 expect(screen.getByRole('button',{name:'确定'})).toBeDisabled();
 fireEvent.click(screen.getByRole('button',{name:'确定'}));
 expect(confirm).not.toHaveBeenCalled();
});

it.each(['-','.','180.0000004'])('blocks an incomplete or out-of-range raw longitude %s',value=>{
 const confirm=open();
 fireEvent.change(screen.getByLabelText('手输经度'),{target:{value}});
 fireEvent.click(screen.getByRole('button',{name:'应用'}));
 expect(screen.getByRole('alert')).toHaveTextContent(/请输入有效经纬度/);
 expect(screen.getByRole('button',{name:'确定'})).toBeDisabled();
 fireEvent.click(screen.getByRole('button',{name:'确定'}));
 expect(confirm).not.toHaveBeenCalled();
});

it('accepts valid trailing-dot decimal input and re-enables confirmation once applied',async()=>{
 const confirm=open(),longitude=screen.getByLabelText('手输经度');
 fireEvent.change(longitude,{target:{value:'12.'}});
 fireEvent.click(screen.getByRole('button',{name:'应用'}));
 await waitFor(()=>expect(screen.getByRole('button',{name:'确定'})).toBeEnabled());
 fireEvent.click(screen.getByRole('button',{name:'确定'}));
 expect(confirm).toHaveBeenCalledWith(expect.objectContaining({longitude:12}));
});

it('clears validation errors cleanly once valid coordinates are re-applied',async()=>{
 const confirm=open(),longitude=screen.getByLabelText('手输经度');
 fireEvent.change(longitude,{target:{value:'-'}});
 fireEvent.click(screen.getByRole('button',{name:'应用'}));
 expect(screen.getByRole('button',{name:'确定'})).toBeDisabled();
 fireEvent.change(longitude,{target:{value:'116.4'}});
 fireEvent.click(screen.getByRole('button',{name:'应用'}));
 await waitFor(()=>expect(screen.getByRole('button',{name:'确定'})).toBeEnabled());
 fireEvent.click(screen.getByRole('button',{name:'确定'}));
 expect(confirm).toHaveBeenCalledWith(expect.objectContaining({longitude:116.4}));
});

it('resynchronizes validation cleanly after switching mobile coordinate pane and returning',()=>{
 open();
 const longitude=screen.getByLabelText('手输经度');
 fireEvent.change(longitude,{target:{value:'-'}});
 fireEvent.click(screen.getByRole('button',{name:'应用'}));
 expect(screen.getByRole('button',{name:'确定'})).toBeDisabled();
 fireEvent.click(screen.getByRole('button',{name:'城市'}));
 fireEvent.click(screen.getByRole('button',{name:'北京'}));
 expect(screen.getByRole('button',{name:'确定'})).toBeEnabled();
});

it('keeps incomplete sign rejected when blurred without silently restoring previous coordinate',()=>{
 open();
 const longitude=screen.getByLabelText('手输经度');
 fireEvent.change(longitude,{target:{value:'-'}});
 fireEvent.blur(longitude);
 fireEvent.click(screen.getByRole('button',{name:'应用'}));
 expect(longitude).toHaveValue('-');
 expect(screen.getByRole('button',{name:'确定'})).toBeDisabled();
});
