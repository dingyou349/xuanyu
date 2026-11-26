import {fireEvent,render,screen,waitFor} from '@testing-library/react';
import {expect,it,vi} from 'vitest';
import {CityPickerModal} from '../src/components/CityPickerModal';

function open(){
 const confirm=vi.fn();render(<CityPickerModal isOpen onConfirm={confirm} onCancel={()=>{}}/>);
 fireEvent.click(screen.getByRole('button',{name:'⊕ 自定义地址'}));
 return confirm;
}

it('provides named coordinate steppers and preserves six decimal places',()=>{
 const confirm=open();
 fireEvent.click(screen.getByRole('button',{name:'增加经度'}));
 expect(screen.getByRole('textbox',{name:'经度 (东正西负)'})).toHaveValue('116.5');
 fireEvent.change(screen.getByRole('textbox',{name:'经度 (东正西负)'}),{target:{value:'-73.987654'}});
 fireEvent.change(screen.getByRole('textbox',{name:'纬度 (北正南负)'}),{target:{value:'40.123456'}});
 fireEvent.click(screen.getByRole('button',{name:'确定'}));
 expect(confirm).toHaveBeenCalledWith(expect.objectContaining({longitude:-73.987654,latitude:40.123456}));
});

it('keeps cleared coordinates empty and prevents accidental confirmation at zero',()=>{
 const confirm=open();
 fireEvent.change(screen.getByRole('textbox',{name:'经度 (东正西负)'}),{target:{value:''}});
 expect(screen.getByRole('button',{name:'确定'})).toBeDisabled();
 fireEvent.click(screen.getByRole('button',{name:'确定'}));expect(confirm).not.toHaveBeenCalled();
 expect(screen.getByRole('textbox',{name:'经度 (东正西负)'})).toHaveValue('');
});

it('does not publish an out-of-range longitude or latitude',()=>{
 const confirm=open();
 fireEvent.change(screen.getByRole('textbox',{name:'经度 (东正西负)'}),{target:{value:'300'}});
 fireEvent.change(screen.getByRole('textbox',{name:'纬度 (北正南负)'}),{target:{value:'100'}});
 fireEvent.blur(screen.getByRole('textbox',{name:'经度 (东正西负)'}));
 fireEvent.blur(screen.getByRole('textbox',{name:'纬度 (北正南负)'}));
 expect(screen.getByRole('button',{name:'确定'})).toBeDisabled();
 fireEvent.click(screen.getByRole('button',{name:'确定'}));expect(confirm).not.toHaveBeenCalled();
});

it.each(['-','.','180.0000004'])('blocks an incomplete or out-of-range raw longitude %s',value=>{
 const confirm=open();
 fireEvent.change(screen.getByRole('textbox',{name:'经度 (东正西负)'}),{target:{value}});
 expect(screen.getByRole('button',{name:'确定'})).toBeDisabled();
 fireEvent.click(screen.getByRole('button',{name:'确定'}));expect(confirm).not.toHaveBeenCalled();
});

it('validates the displayed coordinate after blur normalizes a decimal draft',async()=>{
 const confirm=open(),longitude=screen.getByRole('textbox',{name:'经度 (东正西负)'});
 fireEvent.change(longitude,{target:{value:'12.'}});
 expect(screen.getByRole('button',{name:'确定'})).toBeDisabled();
 fireEvent.blur(longitude);
 expect(longitude).toHaveValue('12');
 await waitFor(()=>expect(screen.getByRole('button',{name:'确定'})).toBeEnabled());
 fireEvent.click(screen.getByRole('button',{name:'确定'}));
 expect(confirm).toHaveBeenCalledWith(expect.objectContaining({longitude:12}));
});

it('keeps a rejected incomplete paste consistent with the visible valid value',async()=>{
 open();const longitude=screen.getByRole('textbox',{name:'经度 (东正西负)'});
 (longitude as HTMLInputElement).setSelectionRange(0,(longitude as HTMLInputElement).value.length);
 fireEvent.paste(longitude,{clipboardData:{getData:()=>'-'}});
 expect(longitude).toHaveValue('116.4');
 await waitFor(()=>expect(screen.getByRole('button',{name:'确定'})).toBeEnabled());
});

it('resynchronizes validation when the custom fields remount',()=>{
 open();const longitude=screen.getByRole('textbox',{name:'经度 (东正西负)'});
 fireEvent.change(longitude,{target:{value:'12.'}});
 expect(screen.getByRole('button',{name:'确定'})).toBeDisabled();
 fireEvent.click(screen.getByRole('button',{name:'◂ 返回省市滚轮'}));
 fireEvent.click(screen.getByRole('button',{name:'⊕ 自定义地址'}));
 expect(screen.getByRole('textbox',{name:'经度 (东正西负)'})).toHaveValue('12');
 expect(screen.getByRole('button',{name:'确定'})).toBeEnabled();
});

it('does not restore an earlier coordinate when an incomplete sign loses focus',()=>{
 open();const longitude=screen.getByRole('textbox',{name:'经度 (东正西负)'});
 fireEvent.change(longitude,{target:{value:'-'}});
 fireEvent.blur(longitude);
 expect(longitude).not.toHaveValue('116.4');
 expect(screen.getByRole('button',{name:'确定'})).toBeDisabled();
});
