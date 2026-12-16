import React from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
vi.mock('../src/renderers/astroClassical/AstroDispositorPanel',()=>({AstroDispositorPanel:()=>null}));
vi.mock('../src/renderers/astroClassical/AstroClassicalPanels',()=>({AstroClassicalPanels:()=>null}));
vi.mock('../src/renderers/astroClassical/AstroLifespanPanel',()=>({AstroLifespanPanel:()=>null}));
vi.mock('../src/renderers/astroClassical/AstroDodecaPanel',()=>({AstroDodecaPanel:()=>null}));
import {ChartDisplayOptions} from '../src/renderers/astroSettings/ChartDisplayOptions';
import {AstroInfoDeck} from '../src/renderers/astro/AstroInfoDeck';
import {chooseSelectValue} from './helpers/select';

const planets=[
 {id:'Sun',lon:15.5,sign:'Aries',signlon:15.5,house:'House1',lonspeed:1},
 {id:'Moon',lon:48.25,sign:'Taurus',signlon:18.25,house:'House2',lonspeed:-0.1},
 {id:'Venus',lon:70,sign:'Gemini',signlon:10,house:'House3',lonspeed:1},
 {id:'Mars',lon:110,sign:'Cancer',signlon:20,house:'House4',lonspeed:1},
 {id:'Jupiter',lon:130,sign:'Leo',signlon:10,house:'House5',lonspeed:1},
 {id:'Saturn',lon:180,sign:'Libra',signlon:0,house:'House7',lonspeed:1},
];
const chart={result:{chart:{objects:planets,houses:[],isDiurnal:true},
 mutuals:{normal:[
  {planetA:{id:'Sun',rulerShip:['ruler']},planetB:{id:'Moon',rulerShip:['exalt']}},
  {planetA:{id:'Venus',rulerShip:['term']},planetB:{id:'Mars',rulerShip:['ruler']}},
 ],abnormal:[]},
 receptions:{normal:[
  {beneficiary:'Sun',supplier:'Moon',supplierRulerShip:['term']},
  {beneficiary:'Venus',supplier:'Mars',supplierRulerShip:['exalt']},
 ],abnormal:[{beneficiary:'Jupiter',supplier:'Saturn',supplierRulerShip:['term'],beneficiaryDignity:['ruler']}]}}};
beforeEach(()=>localStorage.clear());

it('行星列表密度切换即时生效、保留逆行和持久设置',()=>{
 render(<><ChartDisplayOptions includeGlobalOptions={false}/><AstroInfoDeck chartData={chart} persistNatalSnapshot={false} referenceTabsOnly/></>);
 fireEvent.click(screen.getByRole('tab',{name:'行星'}));
 expect(screen.getByLabelText('A日信息')).toBeInTheDocument();
 const density=screen.getByRole('combobox',{name:'行星列表密度'});
 expect(density).toHaveAttribute('data-slot','select-trigger');
 chooseSelectValue('行星列表密度','degreeOnly');
 expect(screen.queryByLabelText('A日信息')).not.toBeInTheDocument();
 expect(screen.getByText(/白羊 15˚30′/)).toBeInTheDocument();
 const moonDegRow=screen.getByText(/金牛 18˚15′/).closest('.deck-planet-degree-row') as HTMLElement;
 expect(moonDegRow).toBeInTheDocument();
 expect(moonDegRow.querySelector('[data-motion-id="retrograde"]')).toBeInTheDocument();
 expect(JSON.parse(localStorage.getItem('globalSetup')||'{}').planetListStyle).toBe('degreeOnly');
 chooseSelectValue('行星列表密度','glyphOnly');
 expect(screen.getByTitle('日').querySelector('[data-planet-id="Sun"]')).toBeInTheDocument();
 expect(screen.queryByText(/白羊 15˚30′/)).not.toBeInTheDocument();
 chooseSelectValue('行星列表密度','full');
 expect(screen.getByLabelText('A日信息')).toBeInTheDocument();
});

it('庙旺筛选即时作用于原生互容与正邪接纳，并可恢复',()=>{
 render(<><ChartDisplayOptions includeGlobalOptions={false}/><AstroInfoDeck chartData={chart} persistNatalSnapshot={false} referenceTabsOnly/></>);
 fireEvent.click(screen.getByRole('tab',{name:'古典'}));
 const mutual=screen.getByText('Mutual Reception').closest('.classical-card') as HTMLElement;
 const reception=screen.getByText('Reception').closest('.classical-card') as HTMLElement;
 const hasPair=(card:HTMLElement,a:string,b:string)=>Array.from(card.querySelectorAll('.classical-line')).some(row=>
  !!within(row as HTMLElement).queryByTitle(a)&&!!within(row as HTMLElement).queryByTitle(b));
 expect(hasPair(mutual,'太阳','月亮')).toBe(true);
 expect(hasPair(mutual,'金星','火星')).toBe(true);
 expect(hasPair(reception,'太阳','月亮')).toBe(true);
 const only=screen.getByRole('checkbox',{name:'仅按本垣擢升计算互容接纳'});
 expect(only).toHaveAttribute('data-slot','checkbox');
 fireEvent.click(only);
 expect(hasPair(mutual,'太阳','月亮')).toBe(true);
 expect(hasPair(mutual,'金星','火星')).toBe(false);
 expect(hasPair(reception,'太阳','月亮')).toBe(false);
 expect(hasPair(reception,'金星','火星')).toBe(true);
 expect(hasPair(reception,'木星','土星')).toBe(true);
 expect(JSON.parse(localStorage.getItem('globalSetup')||'{}').showOnlyRulExaltReception).toBe(1);
 fireEvent.click(only);
 expect(hasPair(mutual,'金星','火星')).toBe(true);
 expect(hasPair(reception,'太阳','月亮')).toBe(true);
});

it('全局单选使用统一控件并保持切换',()=>{
 render(<ChartDisplayOptions/>);
 const group=screen.getByRole('radiogroup',{name:'食时刻口径（星历食相表）'});
 const syzygy=within(group).getByRole('radio',{name:'精确朔望'});
 expect(syzygy).toHaveAttribute('data-slot','radio-group-item');
 fireEvent.click(syzygy);
 expect(syzygy).toBeChecked();
 expect(JSON.parse(localStorage.getItem('horosa.chart.classicalGlobals.v1')||'{}').eclipseTimeMode).toBe('syzygy');
});
