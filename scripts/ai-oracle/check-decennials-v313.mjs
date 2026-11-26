import {build} from '../../web/node_modules/esbuild/lib/main.js';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const source='C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src/utils/decennials.js';
await build({entryPoints:[source],bundle:true,platform:'node',format:'cjs',loader:{'.js':'jsx'},outfile:'.data/decennials-reference-v313.cjs',logLevel:'silent'});
await build({entryPoints:['web/src/direction/decennialsOriginalSource.ts'],bundle:true,platform:'node',format:'cjs',outfile:'.data/decennials-mobile-v313.cjs',logLevel:'silent'});
const require=createRequire(import.meta.url),ref=require(resolve('.data/decennials-reference-v313.cjs')),local=require(resolve('.data/decennials-mobile-v313.cjs'));
const RealDate=Date;let frozen=RealDate.parse('2026-10-18T12:00:00Z');
class FrozenDate extends RealDate{constructor(...args){super(...(args.length?args:[frozen]));}static now(){return frozen;}}
globalThis.Date=FrozenDate;
const freezeYear=year=>{const d=new RealDate(0);d.setUTCFullYear(year,8,15);d.setUTCHours(12,0,0,0);frozen=d.getTime();};
const objects=[['Sun',15],['Moon',100],['Mercury',25],['Venus',220],['Mars',65],['Jupiter',180],['Saturn',290]].map(([id,lon])=>({id,lon}));
const failures=[];let comparisons=0;
const compare=(input,settings,label)=>{
 const a=ref.buildDecennialTimeline(input,settings),b=local.buildDecennialTimeline(input,settings);comparisons++;
 const clean=x=>({list:x.list,baseOrder:x.baseOrder,resolvedStartPlanet:x.resolvedStartPlanet,orderType:x.orderType,dayMethod:x.dayMethod,calendarType:x.calendarType});
 if(JSON.stringify(clean(a))!==JSON.stringify(clean(b))&&failures.length<12){
  const ap=a.list?.[0],bp=b.list?.[0];
  failures.push({label,settings,reference:{count:a.list.length,first:ap&&{start:ap.startText,end:ap.endText,l2:ap.sublevel[0]?.startText,l4:ap.sublevel[0]?.sublevel[0]?.sublevel[0]?.startText}},local:{count:b.list.length,first:bp&&{start:bp.startText,end:bp.endText,l2:bp.sublevel[0]?.startText,l4:bp.sublevel[0]?.sublevel[0]?.sublevel[0]?.startText}}});
 }
};
freezeYear(2026);
for(const sect of [true,false])for(const startMode of ['sect_light','Saturn','Jupiter','Mars','Sun','Venus','Mercury','Moon'])for(const orderType of ['zodiacal','chaldean'])for(const dayMethod of ['valens','hephaistio'])for(const calendarType of ['calendar_360','calendar_365_25'])
 compare({params:{birth:'1990-01-01 12:00:00',zone:'+08:00'},chart:{isDiurnal:sect,objects}},{startMode,orderType,dayMethod,calendarType},'modern options '+sect);
const historical=[
 {birth:'1500-02-29 23:45:00',zone:'-05:30',now:1510},
 {birth:'1582-10-04 12:00:00',zone:'+08:00',now:1590},
 {birth:'-0001-12-30 03:00:00',zone:'+09:30',now:8},
 {birth:'0044-03-15 12:00:00',zone:5.5,now:54},
 {birth:'2000/2-29 24:00:00',zone:'-4',now:2010},
 {birth:'1582-10-10 12:00:00',zone:'+08:00',now:1590},
 {birth:'2000-03-12 02:30:00',zone:'invalid',now:2010},
 {birth:'2010-11-07 01:30:00',zone:'invalid',now:2020},
 {birth:'2001-07',zone:0,now:2010},
 {birth:'2001-02-29 12:00:00',zone:'+08:00',now:2010},
 {birth:'2010-01-01T12:00:00Z',zone:'+00:01',now:2020},
 {birth:'2010-01-01 12:00:00',zone:-0.25,now:2020},
];
for(const host of ['UTC','Asia/Shanghai','America/New_York'])for(const c of historical){
 process.env.TZ=host;freezeYear(c.now);
 for(const calendarType of ['calendar_360','calendar_365_25'])compare({params:{birth:c.birth,zone:c.zone},chart:{isDiurnal:true,objects}},{calendarType},host+' '+c.birth);
}
console.log(JSON.stringify({comparisons,failures},null,2));if(failures.length)process.exitCode=1;
