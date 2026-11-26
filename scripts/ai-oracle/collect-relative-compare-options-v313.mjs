import { writeFile } from 'node:fs/promises';
const root = 'http://127.0.0.1:8899';
const pair = { inner: { date: '1990/01/01', time: '12:00:00', zone: '+08:00', lat: '26n04', lon: '119e19' }, outer: { date: '1987/03/15', time: '12:00:00', zone: '+08:00', lat: '26n04', lon: '119e19' } };
const cases = [
  ['tropical', { hsys: 0, zodiacal: 0 }],
  ['fagan_true_node', { hsys: 3, zodiacal: 1, siderealAyanamsa: 'fagan_bradley', westNodeType: 'true' }],
  ['lahiri_true_node', { hsys: 3, zodiacal: 1, siderealAyanamsa: 'lahiri', westNodeType: 'true' }],
  ['custom_ayanamsa', { hsys: 1, zodiacal: 1, siderealAyanamsa: 'user', userAyanT0: 2451545, userAyanDeg: 23.5 }],
  ['ptolemy_lots', { hsys: 9, zodiacal: 0, termsVariant: 1, triplicity: 'Ptolemaic', lotReversal: 0, sectBuffer: 'ptolemy5', lotsDocReverse: 1 }],
  ['topocentric_moon', { hsys: 3, zodiacal: 0, topocentricMoon: 1, westNodeType: 'true' }],
];
const ids = ['Sun', 'Moon', 'North Node', 'Pars Fortuna'];
const results=[];
for (const [name, options] of cases) {
  const params={...pair,...options};
  const response=await fetch(`${root}/modern/relative`, {method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(params),signal:AbortSignal.timeout(120000)});
  const raw=await response.json();
  if(!response.ok||raw.err||!raw.inner?.chart?.objects||!raw.outer?.chart?.objects) throw new Error(`${name}: ${response.status} ${JSON.stringify(raw).slice(0,200)}`);
  const snapshot=Object.fromEntries(['inner','outer'].map(side=>[side,Object.fromEntries(ids.map(id=>{const obj=raw[side].chart.objects.find(o=>o.id===id);if(!obj)throw new Error(`${name} ${side} ${id}`);return [id,{lon:obj.lon,house:obj.house,term:obj.dignities?.term??null}];}))]));
  snapshot.inToOutSun=raw.inToOutAsp.find(row=>row.id==='Sun');
  snapshot.outToInMoon=raw.outToInAsp.find(row=>row.id==='Moon');
  results.push({name,params,expected:snapshot});
}
await writeFile('rust/horosa-western/test-data/relative-compare-options-v313.json',JSON.stringify({source:'Windows 3.13 /modern/relative',results},null,2)+'\n');
console.log(`Captured ${results.length} reference cases`);
