import {beforeEach,expect,it,vi} from 'vitest';
const {fetchApi}=vi.hoisted(()=>({fetchApi:vi.fn()}));
vi.mock('../src/platform/apiTransport',()=>({apiFetch:fetchApi}));
import {invokeUniversalBackendRpc} from '../src/platform/tauriBridge';
beforeEach(()=>fetchApi.mockReset());
it.each(['astroextra/mundanecycles','astroextra/babylontables'])('routes %s through the same real native browser gateway',async endpoint=>{
  const params={date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:30,lon:120,...(endpoint.endsWith('mundanecycles')?{table:'weather',targetDate:'1990/01/01',targetTime:'12:00:00',weatherMonths:3}:{})};
  const result={ResultCode:0,Result:{rows:[]}};fetchApi.mockResolvedValue({ok:true,json:async()=>result});
  await expect(invokeUniversalBackendRpc(endpoint,params)).resolves.toEqual(result);
  expect(fetchApi).toHaveBeenCalledTimes(1);const [path,options]=fetchApi.mock.calls[0]!;
  expect(path).toBe('/predict/native');expect(JSON.parse(options.body)).toEqual({endpoint,params});
});
