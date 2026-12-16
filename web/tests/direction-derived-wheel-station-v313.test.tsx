import React from 'react';
import {beforeEach,describe,expect,it} from 'vitest';
import {render} from '@testing-library/react';
import {AstroWheel} from '../src/renderers/astro/AstroWheel';
import {writeAstroWheelVisualStyle} from '../src/renderers/astro/astroWheelVisualStore';

describe('派生盘留驻标记',()=>{
 beforeEach(()=>{writeAstroWheelVisualStyle('classical');});
 it('普通单盘显示 S、D，优先于逆行标记',()=>{
  const objects=[{id:'Mercury',lon:20,lonspeed:-0.01,stationState:'S'},
   {id:'Venus',lon:100,lonspeed:0.01,stationState:'D'},
   {id:'Mars',lon:200,lonspeed:-0.1,stationState:null}];
  const houses=Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:i*30}));
  const {container}=render(<AstroWheel chartData={{result:{chart:{objects,houses}}}}/>);
  expect(container.querySelector('[data-natal-motion="Mercury"]')?.getAttribute('data-motion-id')).toBe('stationary');
  expect(container.querySelector('[data-natal-motion="Venus"]')?.getAttribute('data-motion-id')).toBe('direct');
  expect(container.querySelector('[data-natal-motion="Mars"]')?.getAttribute('data-motion-id')).toBe('retrograde');
 });
});
