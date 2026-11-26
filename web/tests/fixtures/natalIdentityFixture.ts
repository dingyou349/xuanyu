import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { resolve } from 'node:path';

/** A complete natal chart captured from the native engine for the matching reference case. */
export function natalIdentityFixture() {
  const natal = JSON.parse(gunzipSync(readFileSync(resolve(process.cwd(), 'tests/fixtures/ai-zr-decennials-real-v3132-oracle.json.gz'))).toString('utf8')).localNatal;
  const source = { id:'natal-identity', kind:'astrology', params:{
    date:'1990-04-12', time:'08:30:00', zone:'+08:00', latitude:39.9, longitude:116.4, hsys:1, zodiacal:0,
  } };
  const wrong = [
    { ...natal, params:{ ...natal.params, birth:'1990-04-13 08:30:00' } },
    { ...natal, params:{ ...natal.params, zone:'-05:00' } },
    { ...natal, chart:{ ...natal.chart, geo:{ ...natal.chart.geo, lat:40.9 } } },
    { ...natal, params:{ ...natal.params, hsys:0 } },
    { ...natal, params:{ ...natal.params, zodiacal:'Sidereal' } },
    { ...natal, chart:{ ...natal.chart, objects:natal.chart.objects.filter((item:any) => item.id !== 'Sun') } },
    { ...natal, chart:{ ...natal.chart, houses:natal.chart.houses.slice(0, 11) } },
  ];
  return { natal, source, wrong };
}
