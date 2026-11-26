import React from 'react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {fireEvent,render,screen,within} from '@testing-library/react';
import {AstroPlanetaryAgesOriginalPanel} from '../src/direction/AstroPlanetaryAgesOriginalPanel';
import {__resetTechniqueSnapshots,loadTechniqueSnapshot} from '../src/ai/techniqueSnapshots';

const objects=[
 {id:'Moon',lon:100.9,sign:'Cancer',signlon:10.9},
 {id:'Mercury',lon:25.5,sign:'Aries',signlon:25.5},
 {id:'Venus',lon:220.5,sign:'Scorpio',signlon:10.5},
 {id:'Sun',lon:15.9,sign:'Aries',signlon:15.9},
 {id:'Mars',lon:65,sign:'Gemini',signlon:5},
 {id:'Jupiter',lon:180,sign:'Libra',signlon:0},
 {id:'Saturn',lon:280,sign:'Capricorn',signlon:10},
];
const houses=Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:(90+i*30)%360}));
const chart={params:{birth:'2000-01-01 12:00:00'},result:{chart:{isDiurnal:true,objects,houses}}};
const activePlanet=()=>within(screen.getByLabelText('人生七阶段')).getAllByRole('listitem').find(item=>item.classList.contains('is-active'))?.getAttribute('data-age-planet');

beforeEach(()=>{localStorage.clear();__resetTechniqueSnapshots();vi.useFakeTimers();});
afterEach(()=>vi.useRealTimers());

describe('行星年龄出生时刻边界',()=>{
 it.each([
  [4,'Moon','Mercury'],[14,'Mercury','Venus'],[22,'Venus','Sun'],
  [41,'Sun','Mars'],[56,'Mars','Jupiter'],[68,'Jupiter','Saturn'],
 ])('满 %i 岁后切换年数档更新界面，显式刷新才更新快照',(age,previous,next)=>{
  vi.setSystemTime(new Date(2000+age,0,1,11,59,59));
  render(<AstroPlanetaryAgesOriginalPanel chart={chart}/>);
  expect(screen.getByText(`当前年龄：约 ${age-1} 岁`)).toBeTruthy();
  expect(activePlanet()).toBe(previous);
  const originalSnapshot=loadTechniqueSnapshot('planetaryages')?.content;
  expect(originalSnapshot).toContain(`当前年龄：约 ${age-1} 岁`);

  vi.setSystemTime(new Date(2000+age,0,1,12));
  fireEvent.click(screen.getByRole('radio',{name:'中年'}));
  expect(screen.getByRole('radio',{name:'中年'}).getAttribute('aria-checked')).toBe('true');
  expect(screen.getByText(`当前年龄：约 ${age} 岁`)).toBeTruthy();
  expect(activePlanet()).toBe(next);
  expect(loadTechniqueSnapshot('planetaryages')?.content).toBe(originalSnapshot);

  const detail:{module:string;snapshotText?:string}={module:'planetaryages'};
  window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail}));
  expect(detail.snapshotText).toContain(`当前年龄：约 ${age} 岁`);
  expect(loadTechniqueSnapshot('planetaryages')?.content).toBe(detail.snapshotText?.trim());
 });
});
