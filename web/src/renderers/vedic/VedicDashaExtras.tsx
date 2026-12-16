import { ResultFeedback } from "@/components/ui/feedback";
import { Table as SharedTable } from "@/components/ui/table";
import React, { useState } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { Button as ShadcnButton } from '@/components/ui/button';
import { VedicInfoCard as Card } from './vedicChartShared';
import { SIGN_EN_NAMES, SIGN_NAMES } from './vedicConstants';
import { dashaBirthClock } from './vedicDashaHelper';
import { civilPartsFromWallMs } from '../../platform/calendar/civilCalendar';
import {
  asRecord,
  asRecordArray,
  asString,
  type VedicFields,
  type VedicRecalculateHandler,
  type VedicRecord,
} from './vedicTypes';

const SIGNS: Record<string, string> = Object.fromEntries(Object.entries(SIGN_EN_NAMES).map(([i, s]) => [s, SIGN_NAMES[Number(i)]]));
const sign = (value: unknown) => typeof value === 'string' ? (SIGNS[value] || value) : '—';
const val = (value: unknown) => value === null || value === undefined ? '—' : String(value);

const RASI = [
  ['narayana', 'Narayana 座位大运'], ['lagnaKendradi', 'Lagna Kendrādi 大运'], ['sudasa', 'Sudaśā（Sree Lagna）'],
  ['drigdasa', 'Dṛg 大运'], ['shoola', 'Śūla 大运'], ['niryanaShoola', 'Niryāṇa Śūla 大运'],
  ['kalachakra', 'Kālachakra 大运'], ['taraLagna', 'Tāra Lagna 大运'], ['sthira', 'Sthira 固定座运'],
  ['yogardha', 'Yogārdha 平均座运'], ['manduka', 'Maṇḍūka 蛙跳座运'], ['chakra', 'Chakra 座运'],
  ['trikona', 'Trikoṇa 三角座运'], ['navamsaDasha', 'Navāṁśa 座运'], ['varnada', 'Varṇada 座运'],
] as const;

export function VedicDashaExtras({ jyotish, birthDate, birthTime, birthZone, chartParams, yearLength, onRecalculate }: {
  jyotish: unknown; birthDate: string; birthTime: string; birthZone?: unknown; chartParams?: VedicFields; yearLength: number;
  onRecalculate?: VedicRecalculateHandler;
}) {
  const root = asRecord(jyotish);
  const dasha = asRecord(root?.dasha);
  const natural = asRecord(dasha?.naisargika);
  const mula = asRecord(dasha?.mula);
  const sudarshana = asRecord(dasha?.sudarshanaChakra);
  const ayu = asRecord(root?.ayurdaya);
  const ayuPindayu = asRecord(ayu?.pindayu);
  const ayuNisargayu = asRecord(ayu?.nisargayu);
  const ayuAmsayu = asRecord(ayu?.amsayu);
  const ayuHarana = asRecord(ayu?.harana);
  const ayuHaranaNisarga = asRecord(ayu?.haranaNisarga);
  const final = asRecord(root?.ayurdayaFinal);
  const finalMethodSelection = asRecord(final?.methodSelection);
  const finalSelected = asRecord(final?.selectedFinal);
  const finalAyuClass = asRecord(final?.ayuClass);
  const finalMaraka = asRecord(final?.maraka);
  const rasi = asRecord(root?.rasiDasha);
  const rasiParyaya = asRecord(rasi?.paryaya);
  const sensitivePoints = asRecord(root?.sensitivePoints);
  const risk = asRecord(sensitivePoints?.deathIndicators);
  const riskDrekkana = asRecord(risk?.drekkana22);
  const riskNavMoon = asRecord(risk?.navamsa64FromMoon);
  const riskNavLagna = asRecord(risk?.navamsa64FromLagna);
  const [showRisk, setShowRisk] = useState(false);
  const birth = dashaBirthClock(birthDate, birthTime, birthZone ?? chartParams?.zone);
  const days = Number.isFinite(yearLength) && yearLength > 0 ? yearLength : 365.25;
  const dateYear = (years: number) => birth ? civilPartsFromWallMs(birth.timestamp + years * days * 86400000 + birth.offset * 60000)?.year ?? null : null;
  const age = birth ? (Date.now() - birth.timestamp) / (days * 86400000) : null;
  const cards: Array<[string, string, VedicRecord | null]> = RASI.map(([key, title]) => [key, title, asRecord(rasi?.[key])]);
  cards.push(
    ['charaParyaya', 'Chara Paryāya 二轮', asRecord(rasiParyaya?.charaParyaya)],
    ['sthiraParyaya', 'Sthira Paryāya 二轮', asRecord(rasiParyaya?.sthiraParyaya)],
  );
  const mulaMahadashas = asRecordArray(mula?.mahadashas);
  const mulaRound2 = mulaMahadashas.filter((q) => q.round === 2);
  const haranaBlocks: Array<[string, VedicRecord | null]> = [
    ['Piṇḍāyu', ayuHarana],
    ['Nisargāyu', ayuHaranaNisarga],
  ];
  return <div className="xuanyu-india-stack">
    {Boolean(natural?.available) && Array.isArray(natural?.periods) && <Card title="Naisargika 自然大运">
      <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="xuanyu-india-shad-table"><thead><tr><th>曜</th><th>年</th><th>年龄段</th><th>起 → 止</th></tr></thead><tbody>
        {asRecordArray(natural.periods).map((p, i) => <tr key={`${String(p.planet ?? '')}-${i}`}><td>{val(p.planetCN ?? p.planet)}</td><td>{val(p.years)}</td><td>{val(p.startAge)}–{val(p.endAge)}</td><td>{val(p.start)} → {val(p.end)}</td></tr>)}
      </tbody></SharedTable>
    </Card>}
    {Boolean(ayu?.available) && ayuPindayu && <Card title="Āyurdāya 寿命 · Piṇḍāyu 基础（未施减）">
      <div className="xuanyu-info-row"><span>基础年</span><strong>{val(ayuPindayu.baseYears)} 年</strong></div>
      {Array.isArray(ayuPindayu.contributions) && <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="xuanyu-india-shad-table"><thead><tr><th>曜</th><th>满寿</th><th>距落陷°</th><th>贡献年</th></tr></thead><tbody>
        {asRecordArray(ayuPindayu.contributions).map((row, i) => <tr key={`${String(row.planet ?? '')}-${i}`}><td>{val(row.planetCN)}</td><td>{val(row.fullYears)}</td><td>{typeof row.arcFromDebil === 'number' ? Math.round(row.arcFromDebil) : '—'}</td><td>{val(row.years)}</td></tr>)}
      </tbody></SharedTable>}
      {Array.isArray(ayuNisargayu?.naturalYears) && <p>Nisargāyu：{asRecordArray(ayuNisargayu.naturalYears).map((p) => `${String(p.planetCN ?? '')}${String(p.years ?? '')}`).join(' ')}</p>}
      {ayuAmsayu && <p>Aṁśāyu：{val(ayuAmsayu.baseYears)} 年 {Array.isArray(ayuAmsayu.bharanaVariants) && asRecordArray(ayuAmsayu.bharanaVariants).map((p) => `${String(p.label ?? '')} ${String(p.baseYears ?? '')}`).join(' · ')}</p>}
      {Boolean(ayu?.methodSelection) && <p className="xuanyu-india-card-note">{val(ayu?.methodSelection)}</p>}
      {Boolean(ayu?.haranaNote) && <p className="xuanyu-india-card-note">{val(ayu?.haranaNote)}</p>}
    </Card>}
    {Boolean(ayuHarana?.available) && <Card title="Āyurdāya · haraṇa 减算">
      {haranaBlocks.map(([label, block]) => Array.isArray(block?.profiles) && <div key={label}>
        <strong>{label}</strong>{asRecordArray(block.profiles).map((p) => <div className="xuanyu-info-row" key={String(p.key ?? '')}><span>{val(p.label)}</span><strong>{val(p.savanaYears)} Savana · {val(p.solarYears)} 太阳年</strong></div>)}
      </div>)}
      {Array.isArray(ayuHarana?.planets) && <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="xuanyu-india-shad-table"><thead><tr><th>曜</th><th>基础</th><th>敌 / 合</th><th>宫</th><th>Chakra</th><th>减后</th></tr></thead><tbody>
        {asRecordArray(ayuHarana.planets).map((p) => <tr key={String(p.planet ?? '')}><td>{val(p.planetCN)}</td><td>{val(p.baseYears)}</td><td>{`${p.enemySign ? '敌' : ''}${p.combust ? '合' : ''}` || '—'}</td><td>{val(p.house)}</td><td>{val(p.chakrapata)}</td><td>{val(p.reducedYears)}</td></tr>)}
      </tbody></SharedTable>}
      <p className="xuanyu-india-card-note">Lagna Āyu {val(ayuHarana?.lagnaAyu)} 年 · {val(ayuHarana?.note)}</p>
    </Card>}
    {Boolean(final?.available) && <Card title="Āyurdāya 判读（方法与因子）">
      <div className="xuanyu-info-row"><span>选定方法</span><strong>{val(finalMethodSelection?.selected)}</strong></div>
      <div className="xuanyu-info-row"><span>并入减算总值</span><strong>{val(finalSelected?.solarYears)} 太阳年 · {val(finalSelected?.savanaYears)} Savana</strong></div>
      <div className="xuanyu-info-row"><span>寿命档 / 三对法</span><strong>{val(finalAyuClass?.label)} · {val(final?.triPairYears)} 年</strong></div>
      {finalMaraka && <div className="xuanyu-info-row"><span>Maraka 因子</span><strong>{(Array.isArray(finalMaraka.planets) ? finalMaraka.planets.map(String) : []).join(' / ') || '—'}</strong></div>}
      {Boolean(final?.disclaimer) && <p className="xuanyu-india-card-note">{val(final?.disclaimer)}</p>}
    </Card>}
    <Card title="风险因子（仅标注 · 不作寿命断言）">
      <label className="xuanyu-india-risk-toggle"><Checkbox aria-label="显示风险因子" checked={showRisk} onCheckedChange={setShowRisk} /> 显示风险因子</label>
      {showRisk && (risk?.available ? <>
        {riskDrekkana && <div className="xuanyu-info-row"><span>22nd Drekkana（自 Lagna）</span><strong>{val(riskDrekkana.drekkanaSignLabel)} · 主 {val(riskDrekkana.lordLabel)} · 落 {val(riskDrekkana.containingSignLabel)}</strong></div>}
        {riskNavMoon && <div className="xuanyu-info-row"><span>64th Navamsa（自 Moon）</span><strong>{val(riskNavMoon.navamsaSignLabel)} · 主 {val(riskNavMoon.lordLabel)}</strong></div>}
        {riskNavLagna && <div className="xuanyu-info-row"><span>64th Navamsa（自 Lagna）</span><strong>{val(riskNavLagna.navamsaSignLabel)} · 主 {val(riskNavLagna.lordLabel)}</strong></div>}
        {Boolean(risk.disclaimer) && <p className="xuanyu-india-card-note">{val(risk.disclaimer)}</p>}
      </> : <ResultFeedback className="xuanyu-india-card-note" status={<>本次排盘未返回风险因子。</>} />)}
    </Card>
    {Array.isArray(mula?.mahadashas) && <Card title="Mūla 大运"><SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="xuanyu-india-shad-table"><thead><tr><th>曜</th><th>宫</th><th>首轮年</th><th>次轮年</th></tr></thead><tbody>
      {mulaMahadashas.filter((p) => p.round === 1).map((p, i) => <tr key={`${String(p.planet ?? '')}-${i}`}><td>{val(p.planetCN)}</td><td>{val(p.house)}</td><td>{val(p.years)}</td><td>{val(mulaRound2[i]?.years)}</td></tr>)}
    </tbody></SharedTable></Card>}
    {Array.isArray(sudarshana?.rows) && <Card title="Sudarśana Chakra 大运"><SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="xuanyu-india-shad-table"><thead><tr><th>年</th><th>日轮</th><th>月轮</th><th>升轮</th></tr></thead><tbody>
      {asRecordArray(sudarshana.rows).map((p, i) => <tr key={`${String(p.year ?? i)}`}><td>{val(p.year)}{p.current ? ' · 当前' : ''}</td><td>{val(p.slLabel)}</td><td>{val(p.clLabel)}</td><td>{val(p.jlLabel)}</td></tr>)}
    </tbody></SharedTable></Card>}
    {cards.map(([key, title, data]) => {
      const mahaRows = asRecordArray(data?.mahadashas);
      if (!data || data.available === false || !mahaRows.length) return null;
      let cursor = key === 'kalachakra' && typeof data.elapsedYears === 'number' ? -data.elapsedYears : 0;
      const rows = mahaRows.map((row, i) => {
        const years = typeof row.years === 'number' && Number.isFinite(row.years) ? row.years : null;
        const start = cursor; if (years !== null) cursor += years;
        const startYear = dateYear(start), endYear = years === null ? null : dateYear(cursor);
        const gatiCn = asString(row.gatiCN);
        const deityText = asString(row.deity) || (key === 'chakra' ? asString(row.lord) : '') || '';
        return <div className={`xuanyu-india-data-row${age !== null && years !== null && age >= start && age < cursor ? ' is-dasha-active' : ''}`} key={`${key}-${i}`}>
          <strong>{sign(row.rasi)}{row.cycle === 2 ? ' · 二轮' : ''}{gatiCn ? ` · ${gatiCn}` : ''}</strong>
          <span>{val(years)} 年{startYear !== null && endYear !== null ? ` · ${startYear}–${endYear}` : ''}</span>
          <em>{age !== null && years !== null && age >= start && age < cursor ? '当前' : deityText}</em>
        </div>;
      });
      return <Card key={key} title={title}>
        {key === 'sthira' && <div className="xuanyu-india-dasha-start" role="group" aria-label="Sthira 起座">
          <span>起座：</span>
          <ShadcnButton variant="outline" size="sm" type="button" aria-pressed={(asString(chartParams?.sthiraStart) || 'lagna') === 'lagna'} onClick={() => onRecalculate?.({ sthiraStart: 'lagna' })}>命宫</ShadcnButton>
          <ShadcnButton variant="outline" size="sm" type="button" aria-pressed={chartParams?.sthiraStart === 'brahma'} onClick={() => onRecalculate?.({ sthiraStart: 'brahma' })}>Brahma</ShadcnButton>
        </div>}
        {key === 'kalachakra' && <p className="xuanyu-india-card-note">Deha {sign(data.deha)} · Jiva {sign(data.jeeva)} · paramāyus {val(data.paramayush)} 年 · 起 {sign(data.startRasi)}（余 {val(data.startBalanceYears)} 年）</p>}
        <div className="xuanyu-india-data-list xuanyu-india-rasi-scroll">{rows}</div>
      </Card>;
    })}
  </div>;
}
