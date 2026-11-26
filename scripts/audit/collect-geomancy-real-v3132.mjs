#!/usr/bin/env node
// Collect only the real-ephemeris fields from the local 3.13.2 service.
// Usage: node scripts/audit/collect-geomancy-real-v3132.mjs <reference-root> <new-output-file>
import { writeFile } from 'node:fs/promises';
import { createReferenceClient } from './lib/reference-client.mjs';
const [root, output] = process.argv.slice(2);
if (!root || !output) throw Error('Expected reference root and a new output path');
const client = await createReferenceClient(root);
const moments = {
  shanghai: {date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:31+14/60,longitude:121+28/60,lat:'31n14',lon:'121e28'},
  london: {date:'2024-07-01',time:'23:45:30',zone:'+01:00',latitude:51+30/60,longitude:-(8/60),lat:'51n30',lon:'0w08'},
  sydney: {date:'2026-03-20',time:'00:15:00',zone:'+11:00',latitude:-(33+52/60),longitude:151+12/60,lat:'33s52',lon:'151e12'},
  newyork: {date:'2001-09-09',time:'01:46:40',zone:'-04:00',latitude:40+43/60,longitude:-(74+0/60),lat:'40n43',lon:'74w00'},
  north: {date:'2000-01-01',time:'12:00:00',zone:'+00:00',latitude:89,longitude:0,lat:'89n00',lon:'0e00'},
  south: {date:'2000-06-01',time:'12:00:00',zone:'+00:00',latitude:-89,longitude:0,lat:'89s00',lon:'0e00'},
  reformJulian: {date:'1582-10-04',time:'23:30:00',zone:'-03:30',latitude:30,longitude:-60,lat:'30n00',lon:'60w00'},
  reformGregorian: {date:'1582-10-15',time:'02:30:00',zone:'+05:30',latitude:28+36/60,longitude:77+12/60,lat:'28n36',lon:'77e12'},
  bce: {date:'-0100-03-15',time:'18:10:00',zone:'+02:00',latitude:31+12/60,longitude:29+55/60,lat:'31n12',lon:'29e55'},
};
const cases = [];
for (const moment of Object.keys(moments)) for (const houseSystem of ['whole_sign','quadrant'])
  cases.push({id:`${moment}-${houseSystem}`,moment,options:{seed:42,castMethod:'manual',ascSource:'real_chart',houseProjection:'real_ephemeris',houseSystem,planetaryChart:true}});
for (const ascSource of ['h1_figure','fresh_points','judge_figure'])
  cases.push({id:`projection-only-${ascSource}`,moment:'shanghai',options:{seed:0,castMethod:'manual',ascSource,houseProjection:'real_ephemeris',houseSystem:'quadrant',planetaryChart:true}});
for (const houseProjection of ['sequential','astro_from_chart','astro_bytwelves'])
  cases.push({id:`asc-only-${houseProjection}`,moment:'london',options:{seed:7,castMethod:'manual',ascSource:'real_chart',houseProjection,houseSystem:'quadrant',planetaryChart:true}});
const collected = [];
for (const {id,moment,options} of cases) {
  const m=moments[moment];
  const refDate=m.date.startsWith('-') ? m.date.slice(1) : m.date;
  const payload={date:refDate,time:m.time,zone:m.zone,lat:m.lat,lon:m.lon,ad:m.date.startsWith('-')?-1:1,gender:true,hsys:0,zodiacal:0,question:'audit',...options};
  const {status,data}=await client('/geomancy/reading',payload,true);
  if(status!==200 || Number(data?.ResultCode)!==0 || !data?.Result?.reading) throw Error(`${id}: HTTP ${status}`);
  const r=data.Result.reading;
  const expected={settings:r.settings,astroErection:r.astroErection,ascendantSign:r.ascendantSign,
    houses:r.houses.map(({house,sign,signZh})=>({house,sign,signZh})),
    planetPlacement:r.planetPlacement,planetPlacementReal:r.planetPlacementReal??null,realChart:r.realChart??null,
    planetPlacementByTwelves:r.planetPlacementByTwelves??null,planetaryChart:r.planetaryChart??null,
    figures16:r.figures16.map(({nameEn,dots})=>({nameEn,dots}))};
  collected.push({id,params:{date:m.date,time:m.time,zone:m.zone,latitude:m.latitude,longitude:m.longitude},options,expected});
  console.log(id, r.settings.real_chart_available, Boolean(r.planetPlacementReal));
}
await writeFile(output,JSON.stringify({reference:'星阙 3.13.2 /geomancy/reading',cases:collected},null,2)+'\n',{flag:'wx'});
