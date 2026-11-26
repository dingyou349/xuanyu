import {createReferenceClient,exactDifferences} from './lib/reference-client.mjs';
import {loadElectionAuditLogic} from './lib/election-logic-loader.mjs';
const {runElection,ELECTION_TOPICS,WEST_SCHOOL_ORDER,ELECTION_PARAM_SPEC}=await loadElectionAuditLogic();
import {mkdir,writeFile} from 'node:fs/promises';
const root='C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c';
const build=await (await fetch('http://127.0.0.1:8004/build-info.json')).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference build');
const ref=await createReferenceClient(root);
const base={date:'2026/11/03',time:'21:23:45',zone:'+08:00',lat:'26n04',lon:'119e19',ad:1,hsys:0,zodiacal:0,tradition:1,predictive:0,pdaspects:[0,60,90,120,180]};
const charts=[['night',base],['day',{...base,hsys:1,time:'09:00:00'}],['sidereal',{...base,zodiacal:1,siderealAyanamsa:'lahiri'}]];
const selections=[...WEST_SCHOOL_ORDER.map(westSchool=>({westSchool})),...ELECTION_PARAM_SPEC.flatMap(s=>s.options.map(o=>({westSchool:'modern_main',electionParams:{[s.key]:o.value}})))];
const opts={tradeSide:'buyer',talismanStar:'Jupiter',surgeryPart:'head',surgeryPartOpposite:true,crisisBase:{date:'2026-10-25',moonLon:30}};
const select=x=>({overall:x.overall,sections:x.sections,hard_flags:x.hard_flags,topicPack:x.topicPack,considerations:x.considerations,lots:x.facts?.lots,crisis:x.crisis,timing:x.timing,recommendations:x.recommendations});
let count=0;const differences=[];
for(const [name,params] of charts){
 const a=(await ref('/chart',params)).data?.Result;
 const resp=await fetch(`${process.env.HOROSA_AUDIT_LOCAL || 'http://127.0.0.1:8095'}/api/v1/pc/operations`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({version:1,operation:'astro.chart',params}),signal:AbortSignal.timeout(120000)});
 const b=(await resp.json()).response?.Result;if(!a?.chart?.objects||!b?.chart?.objects)throw Error(name+': missing chart');
 for(const topic of ELECTION_TOPICS)for(const choice of selections){
  const settings={...opts,...choice};const expected=runElection(a,topic.value,null,null,settings),actual=runElection(b,topic.value,null,null,settings);
  const diff=exactDifferences(select(expected),select(actual),4);count++;
  if(diff.count)differences.push({chart:name,topic:topic.value,choice,...diff});
 }
 console.log(name,'completed',count,'combinations, differences',differences.length);
}
const output = new URL('../../.artifacts/aux-election-choices-v313/', import.meta.url);
await mkdir(output,{recursive:true});await writeFile(new URL('report.json',output),JSON.stringify({referenceCommit:build.commit,topicCount:ELECTION_TOPICS.length,selectionCount:selections.length,count,differences},null,2));
if(differences.length){console.log(JSON.stringify(differences.slice(0,8)));process.exitCode=1;}
