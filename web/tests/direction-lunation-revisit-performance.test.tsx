import React from 'react';
import {act,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,expect,it,vi} from 'vitest';
import {TestDirectionBoard} from './support/directionRadixFixture';
import * as lunation from '../src/ai/original/astro/lunationPhase';

afterEach(()=>vi.restoreAllMocks());

it('月相推运回访保留时间轴，AI 快照使用同一计算，换本命盘后重新计算',async()=>{
 const compute=vi.spyOn(lunation,'buildLunationPhases');
 const snapshot=vi.spyOn(lunation,'buildLunationPhaseSnapshotText');
 const chart:any={calculationId:'moon-first',kind:'astrology',params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},
  result:{chart:{objects:[{id:'Sun',lon:280},{id:'Moon',lon:320}]}}};
 const view=render(<TestDirectionBoard chart={chart} initialTechnique="lunationphase"/>);
 await screen.findByRole('table',{name:'推运相位时间轴'});
 await waitFor(()=>expect(snapshot).toHaveBeenCalled());
 expect(compute).toHaveBeenCalledTimes(1);
 expect(snapshot.mock.results[0].value).toContain('| 0.40 岁');
 fireEvent.click(screen.getByRole('tab',{name:'十年大运'}));
 await screen.findByRole('heading',{name:'十年大运'});
 const hiddenRefresh={module:'lunationphase',snapshotText:''};
 act(()=>window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail:hiddenRefresh})));
 expect(hiddenRefresh.snapshotText).toBe('');
 fireEvent.click(screen.getByRole('tab',{name:'月相推运'}));
 await screen.findByRole('table',{name:'推运相位时间轴'});
 expect(compute).toHaveBeenCalledTimes(1);
 const visibleRefresh={module:'lunationphase',snapshotText:''};
 act(()=>window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail:visibleRefresh})));
 expect(visibleRefresh.snapshotText).toContain('| 0.40 岁');
 const next={...chart,calculationId:'moon-second',result:{chart:{objects:[{id:'Sun',lon:280},{id:'Moon',lon:10}]}}};
 view.rerender(<TestDirectionBoard chart={next} initialTechnique="lunationphase"/>);
 await waitFor(()=>expect(compute).toHaveBeenCalledTimes(2));
});
