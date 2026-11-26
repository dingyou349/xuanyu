import {useState} from 'react';
import {act,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,expect,it,vi} from 'vitest';
import {WheelPickerDialog} from '../src/components/WheelPickerDialog';
import {DateTimePickerModal} from '../src/components/DateTimePickerModal';
import {CityPickerModal} from '../src/components/CityPickerModal';

function viewport(compact:boolean){
 const listeners=new Set<()=>void>();
 const media={matches:compact,media:'(max-width: 680px)',addEventListener:(_type:string,fn:()=>void)=>listeners.add(fn),removeEventListener:(_type:string,fn:()=>void)=>listeners.delete(fn)};
 vi.stubGlobal('matchMedia',()=>media);
 return (next:boolean)=>act(()=>{media.matches=next;listeners.forEach(fn=>fn());});
}
afterEach(()=>vi.unstubAllGlobals());

function Example(){
 const [open,setOpen]=useState(false),[value,setValue]=useState('未保存的地点');
 return <><button onClick={()=>setOpen(true)}>选择地点</button>
  <WheelPickerDialog open={open} label="地点选择" onCancel={()=>setOpen(false)}>
   <label>地点草稿<input value={value} onChange={e=>setValue(e.target.value)}/></label>
   <button onClick={()=>setOpen(false)}>取消</button>
  </WheelPickerDialog>
 </>;
}

it('uses a mobile drawer with a named title and restores its real opener on Escape',async()=>{
 viewport(true);render(<Example/>);
 const opener=screen.getByRole('button',{name:'选择地点'});opener.focus();fireEvent.click(opener);
 const dialog=screen.getByRole('dialog',{name:'地点选择'});
 expect(dialog).toHaveAttribute('data-presentation','drawer');
 expect(screen.getByRole('heading',{name:'地点选择'})).toBeInTheDocument();
 fireEvent.keyDown(dialog,{key:'Escape'});
 await waitFor(()=>expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
 await waitFor(()=>expect(opener).toHaveFocus());
});

it('keeps the current presentation, draft and focused input through rotation, then adapts the next opening',async()=>{
 const resize=viewport(false);render(<Example/>);
 fireEvent.click(screen.getByRole('button',{name:'选择地点'}));
 expect(screen.getByRole('dialog')).toHaveAttribute('data-presentation','dialog');
 const input=screen.getByRole('textbox',{name:'地点草稿'});
 fireEvent.change(input,{target:{value:'东京 · 草稿'}});input.focus();resize(true);
 expect(screen.getByRole('dialog')).toHaveAttribute('data-presentation','dialog');
 expect(screen.getByRole('textbox',{name:'地点草稿'})).toBe(input);
 expect(input).toHaveValue('东京 · 草稿');expect(input).toHaveFocus();
 fireEvent.click(screen.getByRole('button',{name:'取消'}));
 await waitFor(()=>expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
 fireEvent.click(screen.getByRole('button',{name:'选择地点'}));
 expect(screen.getByRole('dialog')).toHaveAttribute('data-presentation','drawer');
 expect(screen.getByRole('textbox',{name:'地点草稿'})).toHaveValue('东京 · 草稿');
});

it('cancels when the empty mobile viewport is clicked',async()=>{
 viewport(true);render(<Example/>);fireEvent.click(screen.getByRole('button',{name:'选择地点'}));
 fireEvent.click(document.querySelector('.xy-responsive-dialog-viewport')!);
 await waitFor(()=>expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
});

type PickerKind='date'|'city'|'staged';

function ProductionPicker({kind}:{kind:PickerKind}){
 const [open,setOpen]=useState(false);
 const cancel=()=>setOpen(false);
 return <><button onClick={()=>setOpen(true)}>打开选择器</button>
  {kind==='date'
   ? <DateTimePickerModal isOpen={open} initialValue={{date:'2000-01-01',time:'12:00:37'}} onCancel={cancel} onConfirm={cancel}/>
   : <CityPickerModal isOpen={open} staged={kind==='staged'} applySelectedZone={kind==='staged'} initialLatitude={30} initialLongitude={120} onCancel={cancel} onConfirm={cancel}/>}
 </>;
}

// jsdom has no CSS transitions. Give Base UI a pending finite exit animation so
// the real production picker must remain mounted until the visual exit ends.
function pendingExit(popup:HTMLElement){
 let finish!:()=>void;
 const finished=new Promise<void>(resolve=>{finish=resolve;});
 const getAnimations=vi.fn(()=>popup.hasAttribute('data-ending-style')
  ? [{effect:{getTiming:()=>({duration:240,iterations:1})},finished}]
  : []);
 Object.defineProperty(popup,'getAnimations',{configurable:true,value:getAnimations});
 return {finish,getAnimations};
}

it.each<PickerKind>(['date','city','staged'])('retains the %s picker and its draft through exit before returning focus',async kind=>{
 viewport(true);render(<ProductionPicker kind={kind}/>);
 const opener=screen.getByRole('button',{name:'打开选择器'});opener.focus();fireEvent.click(opener);
 const popup=screen.getByRole('dialog');
 const draft=screen.getByLabelText(kind==='date'?'民用日期':kind==='city'?'搜索城市地区':'手输经度') as HTMLInputElement;
 const draftValue=kind==='date'?'2001-02-03':kind==='city'?'东京':'121.5';
 fireEvent.change(draft,{target:{value:draftValue}});
 const exit=pendingExit(popup);
 fireEvent.click(screen.getByRole('button',{name:'取消'}));
 expect(popup).toBeInTheDocument();expect(popup).toHaveAttribute('data-ending-style');
 expect(draft).toHaveValue(draftValue);
 await waitFor(()=>expect(exit.getAnimations).toHaveBeenCalled());
 await act(async()=>{exit.finish();await Promise.resolve();});
 await waitFor(()=>expect(popup).not.toBeInTheDocument());
 await waitFor(()=>expect(opener).toHaveFocus());
});

it.each<PickerKind>(['date','city','staged'])('keeps the reopened %s picker alive when its previous exit finishes',async kind=>{
 viewport(true);render(<ProductionPicker kind={kind}/>);
 const opener=screen.getByRole('button',{name:'打开选择器'});opener.focus();fireEvent.click(opener);
 const popup=screen.getByRole('dialog');
 const draft=screen.getByLabelText(kind==='date'?'民用日期':kind==='city'?'搜索城市地区':'手输经度') as HTMLInputElement;
 fireEvent.change(draft,{target:{value:kind==='date'?'2001-02-03':kind==='city'?'东京':'121.5'}});
 const exit=pendingExit(popup);
 fireEvent.click(screen.getByRole('button',{name:'取消'}));
 await waitFor(()=>expect(exit.getAnimations).toHaveBeenCalled());
 fireEvent.click(opener);
 expect(screen.getByRole('dialog')).toBe(popup);
 expect(draft).toHaveValue(kind==='date'?'2000-01-01':kind==='city'?'':'120');
 await act(async()=>{exit.finish();await Promise.resolve();});
 expect(screen.getByRole('dialog')).toBe(popup);
 await waitFor(()=>expect(popup).not.toHaveAttribute('data-ending-style'));
});

it('retains the confirmed staged location during exit',async()=>{
 viewport(true);render(<ProductionPicker kind="staged"/>);
 fireEvent.click(screen.getByRole('button',{name:'打开选择器'}));
 const popup=screen.getByRole('dialog');
 fireEvent.change(screen.getByLabelText('手输经度'),{target:{value:'121.5'}});
 fireEvent.click(screen.getByRole('button',{name:'应用'}));
 const summary=screen.getByText(/121°30′0″E.*30°0′0″N/);
 const exit=pendingExit(popup);
 const confirm=screen.getByRole('button',{name:'确定'});
 fireEvent.click(confirm);
 expect(summary).toBeInTheDocument();expect(summary).toHaveTextContent('121°30′0″E');
 expect(confirm).not.toBeDisabled();
 await waitFor(()=>expect(exit.getAnimations).toHaveBeenCalled());
 await act(async()=>{exit.finish();await Promise.resolve();});
 await waitFor(()=>expect(popup).not.toBeInTheDocument());
});

it('clears the staged candidate after confirmation if its parent keeps the picker open',()=>{
 viewport(true);
 const confirm=vi.fn();
 render(<CityPickerModal staged isOpen applySelectedZone initialLatitude={30} initialLongitude={120} onCancel={()=>{}} onConfirm={confirm}/>);
 fireEvent.click(screen.getByRole('button',{name:'确定'}));
 expect(confirm).toHaveBeenCalledTimes(1);
 expect(screen.getByText('尚未选择地点')).toBeInTheDocument();
 expect(screen.getByRole('button',{name:'确定'})).toBeDisabled();
});

it.each<PickerKind>(['date','city','staged'])('closes the %s picker without waiting for motion when no animation runs',async kind=>{
 viewport(true);render(<ProductionPicker kind={kind}/>);
 const opener=screen.getByRole('button',{name:'打开选择器'});opener.focus();fireEvent.click(opener);
 fireEvent.click(screen.getByRole('button',{name:'取消'}));
 await waitFor(()=>expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
 await waitFor(()=>expect(opener).toHaveFocus());
});
