import {buildMundaneCycleRequest,mundaneCycleRequestKey} from '../platform/mundane/mundaneCycleData';
import {loadMundaneCycle} from '../platform/mundane/mundaneCycleStore';
import {buildMundaneCycleText,MUNDANE_CYCLE_DEFAULTS} from '../platform/mundane/mundaneCycleText';
import {readMundaneCycleYears,resolveMundaneCycleSettings,normalizeMundaneCycleSettings,type MundaneCyclePreferences,type MundaneCycleYears} from '../platform/mundane/mundaneCycleSettings';
import {tableSource,tableSourceKey} from '../platform/mundane/tableValidation';
import {buildMundaneStarPoints,describeMundaneChart,describeMundaneVictor,describeIngressSkeleton,mundaneFixedStarHits,mundaneFactsOf,MUNDANE_TYPES,rulesetConfig} from '../platform/mundane/index';
import {computeCurrentAge,currentYear,formatMundaneHouseTable,GREAT_YEAR_CONST} from '../platform/mundane/index';
import { buildAstroSnapshotContent } from './original/astro/astroAiSnapshot';
import { astroChartObjectOf, astroSnapshotFieldsOf } from './original/astro/astroSnapshotPersist';
type Data=Record<string,any>;
export const mundaneCycleSourceKey=tableSourceKey;
export function mundaneCycleFingerprint(params:Data,settings?:Partial<MundaneCyclePreferences>,years?:MundaneCycleYears):string{
  return mundaneCycleRequestKey(buildMundaneCycleRequest(params,settings,years??readMundaneCycleYears(mundaneCycleSourceKey(params))));
}
export function mundaneSourceChoices(source:Data):{settings:MundaneCyclePreferences;years:MundaneCycleYears}{
  const extra=source.settings?.module==='mundane'?source.settings.extra||{}:{};
  return {settings:extra.cycleSettings?normalizeMundaneCycleSettings(extra.cycleSettings):resolveMundaneCycleSettings(),
    years:extra.cycleYears||readMundaneCycleYears(mundaneCycleSourceKey(source.params))};
}
export function mundaneSettingsFingerprint(source:Data|null,keys:string[]):string|null{
  if(!source||!keys.includes('mundane'))return null;
  try{const {settings,years}=mundaneSourceChoices(source);return mundaneCycleFingerprint(source.params,settings,years);}catch{return 'invalid-mundane-source';}
}
/** Same established chart descriptions for the event page and saved-event AI. */
export function buildMundaneBaseText(value:Data|null,extra:Data={},patterns?:Data|null):string{
  const type=extra.type||'ingress',rulesetKey=extra.rulesetKey||'modern',cfg=rulesetConfig(rulesetKey);
  const params=value?.params||{},birth=String(params.date||params.birth||''),sourceYear=Number(/^(-?\d+)/.exec(birth)?.[1]),year=type==='cycles'?sourceYear:extra.eventYear??sourceYear;
  const label=(MUNDANE_TYPES.find((t:Data)=>t.key===type)||{}).label||type;
  const lines=[`[世俗占星 · ${label}]`,`规则集：${cfg.label}`];if(Number.isInteger(year)&&year!==0)lines.push(`年份：${year}`);
  if(!value?.chart)return lines.join('\n');
  const facts=mundaneFactsOf(value);if(!facts)throw Error('世俗盘面不完整');
  const rows=describeMundaneChart(facts);if(rows?.length)lines.push('[世俗宫义]',...rows.map((r:Data)=>`${r.planetCn} 第${r.house}宫（${r.houseMeaning}）：${r.text}`));
  const v=describeMundaneVictor(facts,rulesetKey);if(v)lines.push('[定局·年主]',`年主星：${v.victorCn}（累分 ${v.maxScore}）；取点 ${v.points.join(' / ')}`);
  if(type==='ingress'){const sk=describeIngressSkeleton(facts);if(sk)lines.push('[入境骨架]',`上升 ${sk.ascSignCn} · 主星 ${sk.ascRulerCn} 落第 ${sk.ascRulerHouse} 宫`);}
  if(Number.isInteger(year)){const hits=mundaneFixedStarHits(buildMundaneStarPoints(facts),year,1.5);if(hits.length)lines.push('[世运恒星]',...hits.map((h:Data)=>`${h.pointCn} 合 ${h.starCn}${h.royal?`(王星·${h.royal})`:''} ${h.nature} · ${h.orb}°`));}
  if(Array.isArray(patterns?.patterns)){
    const names=patterns.patterns.map((p:Data)=>p.cn||p.type).filter(Boolean);lines.push('[相位格局]',names.length?names.join('、'):'本盘无显著相位格局');
  }
  return lines.join('\n');
}

/** Shared snapshot for the selected chart and its source-bound cycle table. */
export function buildMundaneCaseBody(value: Data | null, extra: Data, cycle: string, patterns?: Data | null): string {
  if (extra.type !== 'cycles' || !value?.chart) {
    return [buildMundaneBaseText(value, extra, patterns), cycle].filter(Boolean).join('\n');
  }
  const chart = { params: value.params, result: value };
  const astro = astroChartObjectOf(chart);
  const facts = mundaneFactsOf(astro);
  if (!facts) throw Error('世俗盘面不完整');
  const rows = describeMundaneChart(facts);
  const victor = describeMundaneVictor(facts, extra.rulesetKey);
  const sections = [`[行星周期]\n规则集：${rulesetConfig(extra.rulesetKey).label}`];
  if (rows?.length) sections.push(`[世俗宫义]\n${formatMundaneHouseTable(rows)}`);
  if (victor) {
    const scores = victor.scores.filter((item: Data) => item.score > 0).map((item: Data) => {
      const details = (item.accidentalItems || []).map((fact: Data) => `${fact.cn} ${fact.v > 0 ? '+' : ''}${fact.v}`).join('，');
      return `- ${item.cn} ${item.score}${details ? `（${details}）` : ''}`;
    });
    const role = victor.victorMundane ? ` · ${victor.victorMundane.powerRole}` : '';
    sections.push(['[定局·年主/盘主]', `年主星：${victor.victorCn}（累分 ${victor.maxScore}）${role}；取点 ${victor.points.join(' / ')}`, ...scores].join('\n'));
  }
  const year = Number.isInteger(extra.snapshotYear) ? extra.snapshotYear : currentYear();
  const model = extra.gyModel === 'lahiri' ? 'lahiri' : 'fagan';
  const age = computeCurrentAge(year, model);
  const ageText = ['[大年时代]',
    `${year} 年春分点 · 恒星${age.signCn} ${age.degInSign.toFixed(2)}° → 当前为${age.currentAgeCn}（岁差口径 ${model === 'lahiri' ? 'Lahiri' : 'Fagan/Bradley'}）`,
    `岁差周期(大年)≈ ${GREAT_YEAR_CONST.precessionYears} 年；柏拉图月(一个时代)≈ ${GREAT_YEAR_CONST.platonicMonthYears.join('–')} 年；春分点以约 ${GREAT_YEAR_CONST.rateArcsecPerYear}″/年西退。`];
  sections.push(ageText.join('\n'));
  const body = buildAstroSnapshotContent(astro, astroSnapshotFieldsOf(chart));
  if (!body?.includes('[起盘信息]')) throw Error('世俗星盘正文未取得');
  return [...sections, cycle.trim(), body.trim()].filter(Boolean).join('\n\n');
}
export async function buildMundaneCaseContext(source:Data,signal?:AbortSignal):Promise<{status:'ready'|'missing';content:string}>{
  try{
    if(signal?.aborted)throw Error('计算已取消');
    if(source.recordType!=='case')throw Error('世俗盘需要事盘时间');
    const p=tableSource(source.params),own=source.settings?.module==='mundane',extra=own?source.settings.extra||{}:{type:'cycles',rulesetKey:'modern'};
    const original=source.result?.result||source.result;
    if(original?.params){
      const actual=tableSource(original.params);if(JSON.stringify(actual)!==JSON.stringify(p)){
        // Coordinate spelling may differ between a stored event and its native response.
        const {babylonSkyRequestKey}=await import('../platform/babylon/babylonSkyData');
        if(babylonSkyRequestKey(actual as any)!==babylonSkyRequestKey(p as any))throw Error('保存盘面与事盘时间地点不一致');
      }
    }
    const choices=mundaneSourceChoices(source),fingerprint=mundaneSettingsFingerprint(source,['mundane']);
    let cycle='';
    if((extra.type||'ingress')==='cycles'){
      const request=buildMundaneCycleRequest(source.params,choices.settings,choices.years),entry=await loadMundaneCycle(request);
      if(signal?.aborted)throw Error('计算已取消');
      if(fingerprint!==mundaneSettingsFingerprint(source,['mundane']))throw Error('周期表设置已改变，请重新计算');
      cycle=buildMundaneCycleText(entry.result,entry.request);if(!cycle)throw Error('周期表在当前范围无可挂载的结果');
    }else if(!original?.chart)throw Error('存档缺少真实世俗盘面');
    const chart = original ? { ...original, params: { ...source.params, ...original.params } } : null;
    return {status:'ready',content:buildMundaneCaseBody(chart, extra, cycle)};
  }catch(e){return {status:'missing',content:`未提供：${e instanceof Error?e.message:String(e)}`};}
}
