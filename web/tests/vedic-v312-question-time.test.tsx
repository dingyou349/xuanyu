import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { VedicKpHoraryPanel } from '../src/renderers/vedic/VedicKpHoraryPanel';
import { VedicTajikaHoraryPanel } from '../src/renderers/vedic/VedicTajikaHoraryPanel';
import { VedicParashariHoraryPanel } from '../src/renderers/vedic/VedicParashariHoraryPanel';
import { VedicUnifiedPrashnaPanel } from '../src/renderers/vedic/VedicUnifiedPrashnaPanel';
import { invokeUniversalBackendRpc } from '../src/platform/tauriBridge';

vi.mock('../src/platform/tauriBridge',()=>({ invokeUniversalBackendRpc:vi.fn().mockResolvedValue(null) }));
const fields={date:'1990-01-01',time:'12:00:00',latitude:30,longitude:120};
const panels=[
  ['KP',VedicKpHoraryPanel,'KP 冻结问事时刻','计算 KP 十二宫始','india/prashna/kp-cusps'],
  ['Tajika',VedicTajikaHoraryPanel,'Tajika 问事时刻','计算 Tajika 问事','india/prashna/tajika-page'],
  ['Parashari',VedicParashariHoraryPanel,'Parashari 问事时刻','计算 Parashari 问事','india/prashna/parashari-page'],
  ['Prashna',VedicUnifiedPrashnaPanel,'Prashna 冻结问事时刻','计算统一 Prashna','india/prashna/full'],
] as const;

describe('v3.12 问事民用历输入',()=>{
  it.each(panels)('%s 保留已存问时的秒数',async(_name,Panel,label,button,method)=>{
    vi.mocked(invokeUniversalBackendRpc).mockClear();
    render(<Panel fields={fields} chartParams={{zone:'+08:00',prashnaTime:'2026-10-29 12:34:56'}}/>);
    fireEvent.click(screen.getByRole('button',{name:button}));
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith(method,expect.objectContaining({prashnaTime:'2026-10-29 12:34:56'}));
  });
  it.each(panels)('%s 接受公元前与儒略闰日并拒绝1582缺失日期',async(_name,Panel,label,button,method)=>{
    vi.mocked(invokeUniversalBackendRpc).mockClear();
    render(<Panel fields={fields} chartParams={{zone:'+08:00'}}/>);
    const input=screen.getByLabelText(label);
    for(const stamp of ['1500-02-29T05:06:07','-0043-03-15T12:00:00']){
      fireEvent.change(input,{target:{value:stamp}});
      expect(screen.getByRole('button',{name:button})).toBeEnabled();
      fireEvent.click(screen.getByRole('button',{name:button}));
      expect(invokeUniversalBackendRpc).toHaveBeenCalledWith(method,expect.objectContaining({prashnaTime:stamp.replace('T',' ')}));
      await Promise.resolve();
    }
    fireEvent.change(input,{target:{value:'1582-10-10T12:00:00'}});
    expect(screen.getByRole('button',{name:button})).toBeDisabled();
  });
});
