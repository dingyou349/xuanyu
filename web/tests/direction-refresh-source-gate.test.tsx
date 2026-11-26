import React from 'react';
import {act,render,waitFor} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {AstroBalbillusOriginalPanel} from '../src/direction/AstroBalbillusOriginalPanel';
import {AstroDecennialsOriginalPanel} from '../src/direction/AstroDecennialsOriginalPanel';
import {AstroKeypointsOriginalPanel} from '../src/direction/AstroKeypointsOriginalPanel';
import {AstroLunationPhasePanel} from '../src/direction/AstroLunationPhasePanel';
import {AstroPlanetaryAgesOriginalPanel} from '../src/direction/AstroPlanetaryAgesOriginalPanel';
import {AstroTriplicityOriginalPanel} from '../src/direction/AstroTriplicityOriginalPanel';
import {AstroYearSystem129OriginalPanel} from '../src/direction/AstroYearSystem129OriginalPanel';
import {__resetTechniqueSnapshots,loadTechniqueSnapshot,setDirectionSnapshotSource} from '../src/ai/techniqueSnapshots';

const objects=[['Sun',15],['Moon',100],['Mercury',25],['Venus',220],
 ['Mars',65],['Jupiter',180],['Saturn',290],['Asc',90]]
 .map(([id,lon])=>({id,lon}));
const chart={kind:'astrology',calculationId:'current',
 params:{birth:'2000-01-01 12:00:00',date:'2000/01/01',time:'12:00:00',zone:'+08:00',lat:'39n54',lon:'116e24'},
 result:{chart:{isDiurnal:true,objects}}};

beforeEach(()=>{localStorage.clear();__resetTechniqueSnapshots();vi.useFakeTimers({toFake:['Date']});vi.setSystemTime(new Date('2026-10-29T08:15:00Z'));});
afterEach(()=>{vi.useRealTimers();__resetTechniqueSnapshots();});

it.each([
 ['balbillus',AstroBalbillusOriginalPanel],
 ['decennials',AstroDecennialsOriginalPanel],
 ['keypoints',AstroKeypointsOriginalPanel],
 ['lunationphase',AstroLunationPhasePanel],
 ['planetaryages',AstroPlanetaryAgesOriginalPanel],
 ['triplicityrulers',AstroTriplicityOriginalPanel],
 ['yearsystem129',AstroYearSystem129OriginalPanel],
] as const)('%s refresh returns text only for the accepted source',async(module,Panel)=>{
 setDirectionSnapshotSource(chart);
 render(<Panel chart={chart}/>);
 await waitFor(()=>expect(loadTechniqueSnapshot(module)?.content).toBeTruthy());
 const refresh=()=>{
  const detail:{module:string;snapshotText?:string}={module};
  act(()=>window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail})));
  return detail.snapshotText||'';
 };
 const accepted=refresh();
 expect(accepted.trim()).toBe(loadTechniqueSnapshot(module)?.content);
 expect(accepted).not.toBe('');
 act(()=>setDirectionSnapshotSource({...chart,calculationId:'new'}));
 expect(refresh()).toBe('');
 expect(loadTechniqueSnapshot(module)?.invalidated).toBe(true);
 act(()=>setDirectionSnapshotSource(null));
 expect(refresh()).toBe('');
});
