import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import {YOGA_NATURE_LABELS,YOGA_TABLE_SCOPES,YOGA_TABLE_VARIANTS,yogaRowCond,yogaRowHit} from '../../platform/india/indiaTableText';
import {indiaTableSettingsStore} from '../../platform/india/indiaTableSettings';
import {IndiaTableEmpty,IndiaTableFields,IndiaTableSelect,useIndiaTableSettings} from './VedicTableControls';
import {asRecord,asRecordArray} from './vedicTypes';

export function VedicYogaRuleTable({data}:{data:unknown}){
  const {yogaTableVariant:variant,yogaTableScope:scope}=useIndiaTableSettings();
  const table=asRecord(data);
  if(!table||table.available===false||!Array.isArray(table.rows))return <IndiaTableEmpty title="Yoga 判定表暂无数据"/>;
  const rows=asRecordArray(table.rows).filter((row)=>scope==='all'||yogaRowHit(row,variant));
  const count=variant==='classic'?table.classicHits:table.hits;
  return <SharedCard as="section" size="sm" className={`${INFO_CARD} xuanyu-info-card india-yoga-rules`}><SharedSectionHeader title={<>Yoga 判定表 · 成立 {String(count??0)} / 111</>} titleAs="h3" titleClassName="xuanyu-info-card-title" />
    <IndiaTableFields>
      <IndiaTableSelect label="Yoga 口径" value={variant} options={YOGA_TABLE_VARIANTS} onChange={value=>indiaTableSettingsStore.save({yogaTableVariant:value as 'improved'|'classic'})}/>
      <IndiaTableSelect label="Yoga 显示" value={scope} options={YOGA_TABLE_SCOPES} onChange={value=>indiaTableSettingsStore.save({yogaTableScope:value as 'hit'|'all'})}/>
    </IndiaTableFields>
    {rows.length?<ul aria-label="Yoga 判定条目" className="india-yoga-rule-list">{rows.map((row)=><li key={String(row.id??'')}>
      <strong>{String(row.zh??'')}</strong><span>{String(row.name??'')} · {String(row.group??'')} · {(YOGA_NATURE_LABELS as Record<string,string>)[String(row.nature??'')]||'中'}{scope==='all'&&yogaRowHit(row,variant)?' · 成立':''}</span>
      <p>{yogaRowCond(row,variant)}</p></li>)}</ul>:<IndiaTableEmpty title="这张盘没有成立的条目"/>}
  </SharedCard>;
}
