import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import {YOGA_NATURE_LABELS,YOGA_TABLE_SCOPES,YOGA_TABLE_VARIANTS,yogaRowCond,yogaRowHit} from '../../platform/india/indiaTableText';
import {indiaTableSettingsStore} from '../../platform/india/indiaTableSettings';
import {IndiaTableEmpty,IndiaTableFields,IndiaTableSelect,useIndiaTableSettings} from './IndiaTableControls';

export function VedicYogaRuleTable({data}:{data:any}){
  const {yogaTableVariant:variant,yogaTableScope:scope}=useIndiaTableSettings();
  if(!data||data.available===false||!Array.isArray(data.rows))return <IndiaTableEmpty title="Yoga 判定表未取数"/>;
  const rows=data.rows.filter((row:any)=>scope==='all'||yogaRowHit(row,variant));
  const count=variant==='classic'?data.classicHits:data.hits;
  return <SharedCard as="section" size="sm" className={`${INFO_CARD} horosa-info-card india-yoga-rules`}><SharedSectionHeader title={<>Yoga 判定表 · 成立 {count} / 111</>} titleAs="h3" titleClassName="horosa-info-card-title" />
    <IndiaTableFields>
      <IndiaTableSelect label="Yoga 口径" value={variant} options={YOGA_TABLE_VARIANTS} onChange={value=>indiaTableSettingsStore.save({yogaTableVariant:value as 'improved'|'classic'})}/>
      <IndiaTableSelect label="Yoga 显示" value={scope} options={YOGA_TABLE_SCOPES} onChange={value=>indiaTableSettingsStore.save({yogaTableScope:value as 'hit'|'all'})}/>
    </IndiaTableFields>
    {rows.length?<ul aria-label="Yoga 判定条目" className="india-yoga-rule-list">{rows.map((row:any)=><li key={row.id}>
      <strong>{row.zh}</strong><span>{row.name} · {row.group} · {(YOGA_NATURE_LABELS as Record<string,string>)[row.nature]||'中'}{scope==='all'&&yogaRowHit(row,variant)?' · 成立':''}</span>
      <p>{yogaRowCond(row,variant)}</p></li>)}</ul>:<IndiaTableEmpty title="这张盘没有成立的条目"/>}
  </SharedCard>;
}
