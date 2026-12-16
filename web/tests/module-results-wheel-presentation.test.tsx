import { renderWorkspace } from "./helpers/render-workspace";
import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {ModuleResults} from '../src/ModuleResults';
import { writeAstroWheelVisualStyle } from '../src/renderers/astro/astroWheelVisualStore';

beforeEach(() => {
  localStorage.clear();
  writeAstroWheelVisualStyle("classical");
});

vi.mock('../src/renderers/relative/RelativeWorkbench',()=>({RelativeWorkbench:()=>null}));
vi.mock('../src/renderers/auxiliary/AuxiliaryChartBoard',()=>({AuxiliaryChartBoard:()=>null}));

describe('ModuleResults Western chart presentation',()=>{
  it('shows supplied partial points with the natal wheel and keeps fixed orientation without inventing houses',async ()=>{
    const chart={kind:'synastry',params:{},result:{
      inner:{positions:[{id:'Sun',lon:0},{id:'Asc',lon:90}]},
      outer:{positions:[{id:'Moon',lon:120}]},
    }} as any;
    await renderWorkspace(<ModuleResults chart={chart}/>);
    const svg=screen.getByRole('img',{name:'第一人星盘实际黄经'});
    expect(svg).toHaveClass('pc-astro-svg');
    expect(svg.querySelector('[data-natal-glyph="Sun"]')).toBeTruthy();
    expect(svg.querySelector('[data-natal-glyph="Asc"]')).toBeTruthy();
    expect(svg.querySelectorAll('.house-radial-sector')).toHaveLength(0);
    const sunGlyph = svg.querySelector('[data-natal-glyph="Sun"]')!;
    expect(Number(sunGlyph.getAttribute('data-glyph-x') ?? sunGlyph.getAttribute('x'))).toBeGreaterThan(400);
    expect(within(svg.closest('section')!).getByText('Sun')).toBeTruthy();
    expect(screen.getByRole('img',{name:'第二人星盘实际黄经'}).querySelector('[data-natal-glyph="Moon"]')).toBeTruthy();
  });

  it('does not invent a house or direction when partial points are hovered, and retains supplied values',async ()=>{
    const chart={kind:'synastry',params:{},result:{
      inner:{positions:[
        {id:'Sun',lon:5},
        {id:'Moon',lon:40,house:'House4',movedir:'Direct'},
        {id:'Mercury',lon:70,house:2,lonspeed:-1},
        {id:'LifeMasterDeg74',lon:160},
      ]},
      outer:{positions:[{id:'Venus',lon:120}]},
    }} as any;
    await renderWorkspace(<ModuleResults chart={chart}/>);
    const svg=screen.getByRole('img',{name:'第一人星盘实际黄经'});
    const point=(id:string)=>svg.querySelector(`[data-natal-point="${id}"]`)!;
    const unknownGlyph=point('LifeMasterDeg74').querySelector('[data-natal-glyph]')!;
    expect(unknownGlyph.textContent).toBe('LifeMasterDeg74');
    expect(unknownGlyph.getAttribute('font-family')).not.toContain('ywastrochart');
    expect(point('Sun').querySelector('title')!.textContent).toContain('宫位未提供');
    expect(point('Sun').querySelector('title')!.textContent).not.toContain('第1宫');
    fireEvent.mouseEnter(point('Sun'));
    expect(screen.getByRole('tooltip').textContent).toContain('宫位未提供');
    expect(screen.getByRole('tooltip').textContent).not.toContain('顺行');
    fireEvent.mouseLeave(point('Sun'));
    expect(point('Moon').querySelector('title')!.textContent).toContain('第4宫');
    fireEvent.mouseEnter(point('Moon'));
    expect(screen.getByRole('tooltip').textContent).toContain('顺行');
    fireEvent.mouseLeave(point('Moon'));
    expect(point('Mercury').querySelector('title')!.textContent).toContain('第2宫');
    fireEvent.mouseEnter(point('Mercury'));
    expect(screen.getByRole('tooltip').textContent).toContain('逆行');
  });

  it('derives the displayed house from twelve supplied cusps',async ()=>{
    const houses=Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:i*30}));
    const chart={kind:'synastry',params:{},result:{
      inner:{positions:[{id:'Sun',lon:65}],houses},outer:{positions:[{id:'Moon',lon:120}]},
    }} as any;
    await renderWorkspace(<ModuleResults chart={chart}/>);
    const svg=screen.getByRole('img',{name:'第一人星盘实际黄经'});
    expect(svg.querySelector('[data-natal-point="Sun"] title')!.textContent).toContain('第3宫');
  });
});
