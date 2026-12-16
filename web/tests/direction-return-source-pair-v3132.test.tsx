import {chooseSelectValue} from './helpers/select';
import React from 'react';
import {act,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {beforeEach,expect,it,vi} from 'vitest';
import {AstroSolarLunarReturnOriginalPanel} from '../src/direction/AstroSolarLunarReturnOriginalPanel';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));
vi.mock('../src/ai/techniqueSnapshots',()=>({saveTechniqueSnapshot:vi.fn(),invalidateTechniqueSnapshot:vi.fn()}));
vi.mock('../src/renderers/astro/AstroWheel',()=>({AstroWheel:({chartData}:any)=><div data-testid="wheel-natal">{chartData?.result?.chart?.objects?.[0]?.lon}</div>}));
vi.mock('../src/direction/AstroReturnComparisonWheel',()=>({AstroReturnComparisonWheel:({natal}:any)=><div data-testid="comparison-natal">{natal?.result?.chart?.objects?.[0]?.lon}</div>,returnComparisonSource:()=>({objects:[]})}));
vi.mock('../src/direction/ReturnMobilePositions',()=>({ReturnMobilePositions:({natal}:any)=><div data-testid="mobile-natal">{natal?.result?.chart?.objects?.[0]?.lon}</div>}));
vi.mock('../src/direction/PredictiveAspectTable',()=>({PredictiveAspectTable:({natal}:any)=><div data-testid="aspects-natal">{natal?.chart?.objects?.[0]?.lon}</div>}));

const natal={kind:'astrology',params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00',hsys:0},
 result:{chart:{objects:[{id:'Sun',lon:280}],houses:[]}}};
const revised={...natal,params:{...natal.params,hsys:1},result:{chart:{objects:[{id:'Sun',lon:12}],houses:[]}}};
const result=(lon:number)=>({date:'2026-01-01 12:00:00',pos:{lat:30,lon:120},
 chart:{objects:[{id:'Sun',lon}],aspects:[]},dirParams:{date:'2026-01-01',time:'12:00:00',zone:'+08:00'},
 dirChart:{chart:{objects:[{id:'Sun',lon}],houses:[]},lots:[]}});
beforeEach(()=>{localStorage.clear();sessionStorage.clear();rpc.mockReset()});

it.each(['solar','lunar'] as const)('%s 同一命主重算时，旧返照及本命显示保持同一来源',async type=>{
 let finish!:(value:ReturnType<typeof result>)=>void;
 rpc.mockResolvedValueOnce(result(281)).mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve}));
 const rendered=render(<AstroSolarLunarReturnOriginalPanel type={type} chart={natal}/>);
 await screen.findByTestId('aspects-natal');
 chooseSelectValue('返照显示','doublechart');
 expect(screen.getByTestId('comparison-natal')).toHaveTextContent('280');
 rendered.rerender(<AstroSolarLunarReturnOriginalPanel type={type} chart={revised}/>);
 await waitFor(()=>expect(finish).toBeTypeOf('function'));
 expect(screen.getByRole('status')).toHaveTextContent('更新中');
 expect(screen.getByTestId('comparison-natal')).toHaveTextContent('280');
 expect(screen.getByTestId('mobile-natal')).toHaveTextContent('280');
 expect(screen.getByTestId('aspects-natal')).toHaveTextContent('280');
 chooseSelectValue('返照显示','nautalchart');
 expect(screen.getByTestId('wheel-natal')).toHaveTextContent('280');
 await act(async()=>finish(result(13)));
 await waitFor(()=>expect(screen.getByTestId('wheel-natal')).toHaveTextContent('12'));
 expect(screen.getByTestId('mobile-natal')).toHaveTextContent('12');
 expect(screen.getByTestId('aspects-natal')).toHaveTextContent('12');
});
