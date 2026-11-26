import {beforeEach,afterEach,expect,it,vi} from 'vitest';
const {fetchApi}=vi.hoisted(()=>({fetchApi:vi.fn()}));
vi.mock('../src/platform/apiTransport',()=>({apiFetch:fetchApi}));
import {invokeUniversalBackendRpc} from '../src/platform/tauriBridge';
beforeEach(()=>{fetchApi.mockReset();});
afterEach(()=>vi.restoreAllMocks());
it('routes browser transit scans through the native predict gateway with the exact scan payload',async()=>{
  const request={date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:30,lon:120,hsys:0,zodiacal:1,siderealAyanamsa:'lahiri',transitStart:'2026/11/14',transitPlanet:'all',transitKind:'sign',transitDays:90};
  const result={ResultCode:0,Result:{rows:[],total:0,days:90,truncated:false}};
  fetchApi.mockResolvedValue({ok:true,json:async()=>result});
  await expect(invokeUniversalBackendRpc('astroextra/transitevents',request)).resolves.toEqual(result);
  expect(fetchApi).toHaveBeenCalledTimes(1);
  const [path,options]=fetchApi.mock.calls[0]!;
  expect(path).toBe('/predict/native');expect(JSON.parse(options.body)).toEqual({endpoint:'astroextra/transitevents',params:request});
});
