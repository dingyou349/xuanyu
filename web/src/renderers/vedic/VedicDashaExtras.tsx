import { INFO_CARD } from "@/components/shared/surfaces";
import { ResultFeedback } from "@/components/shared/ResultFeedback";
import { Table as SharedTable } from "@/components/ui/table";
import React, { useState } from 'react';
import { Card as SharedCard } from '../../components/ui/card';
import { SectionHeader } from '../../components/shared/SectionHeader';
import { Checkbox } from '@/components/ui/checkbox';
import { Button as ShadcnButton } from '@/components/ui/button';
import { SIGN_EN_NAMES, SIGN_NAMES } from './vedicConstants';
import { dashaBirthClock } from './vedicDashaHelper';
import { civilPartsFromWallMs } from '../../platform/calendar/civilCalendar';

const SIGNS: Record<string, string> = Object.fromEntries(Object.entries(SIGN_EN_NAMES).map(([i, s]) => [s, SIGN_NAMES[Number(i)]]));
const sign = (value: unknown) => typeof value === 'string' ? (SIGNS[value] || value) : '—';
const val = (value: unknown) => value === null || value === undefined ? '—' : String(value);

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return <SharedCard as="section" size="sm" variant="default" className={`${INFO_CARD} horosa-info-card`}>
    <SectionHeader title={title} titleAs="h3" className="horosa-info-card-title" />
    {children}
  </SharedCard>;
}

const RASI = [
  ['narayana', 'Narayana 座位大运'], ['lagnaKendradi', 'Lagna Kendrādi 大运'], ['sudasa', 'Sudaśā（Sree Lagna）'],
  ['drigdasa', 'Dṛg 大运'], ['shoola', 'Śūla 大运'], ['niryanaShoola', 'Niryāṇa Śūla 大运'],
  ['kalachakra', 'Kālachakra 大运'], ['taraLagna', 'Tāra Lagna 大运'], ['sthira', 'Sthira 固定座运'],
  ['yogardha', 'Yogārdha 平均座运'], ['manduka', 'Maṇḍūka 蛙跳座运'], ['chakra', 'Chakra 座运'],
  ['trikona', 'Trikoṇa 三角座运'], ['navamsaDasha', 'Navāṁśa 座运'], ['varnada', 'Varṇada 座运'],
] as const;

export function VedicDashaExtras({ jyotish, birthDate, birthTime, birthZone, chartParams, yearLength, onRecalculate }: {
  jyotish: any; birthDate: string; birthTime: string; birthZone?: unknown; chartParams?: Record<string, any>; yearLength: number;
  onRecalculate?: (patch: Record<string, any>) => void;
}) {
  const natural = jyotish?.dasha?.naisargika;
  const mula = jyotish?.dasha?.mula;
  const sudarshana = jyotish?.dasha?.sudarshanaChakra;
  const ayu = jyotish?.ayurdaya;
  const final = jyotish?.ayurdayaFinal;
  const rasi = jyotish?.rasiDasha;
  const risk = jyotish?.sensitivePoints?.deathIndicators;
  const [showRisk, setShowRisk] = useState(false);
  const birth = dashaBirthClock(birthDate, birthTime, birthZone ?? chartParams?.zone);
  const days = Number.isFinite(yearLength) && yearLength > 0 ? yearLength : 365.25;
  const dateYear = (years: number) => birth ? civilPartsFromWallMs(birth.timestamp + years * days * 86400000 + birth.offset * 60000)?.year ?? null : null;
  const age = birth ? (Date.now() - birth.timestamp) / (days * 86400000) : null;
  const cards: Array<[string, string, any]> = RASI.map(([key, title]) => [key, title, rasi?.[key]]);
  cards.push(['charaParyaya', 'Chara Paryāya 二轮', rasi?.paryaya?.charaParyaya], ['sthiraParyaya', 'Sthira Paryāya 二轮', rasi?.paryaya?.sthiraParyaya]);
  return <div className="horosa-india-stack">
    {natural?.available && Array.isArray(natural.periods) && <Card title="Naisargika 自然大运">
      <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="horosa-india-shad-table"><thead><tr><th>曜</th><th>年</th><th>年龄段</th><th>起 → 止</th></tr></thead><tbody>
        {natural.periods.map((p: any, i: number) => <tr key={`${p.planet}-${i}`}><td>{val(p.planetCN ?? p.planet)}</td><td>{val(p.years)}</td><td>{val(p.startAge)}–{val(p.endAge)}</td><td>{val(p.start)} → {val(p.end)}</td></tr>)}
      </tbody></SharedTable>
    </Card>}
    {ayu?.available && ayu.pindayu && <Card title="Āyurdāya 寿命 · Piṇḍāyu 基础（未施减）">
      <div className="horosa-info-row"><span>基础年</span><strong>{val(ayu.pindayu.baseYears)} 年</strong></div>
      {Array.isArray(ayu.pindayu.contributions) && <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="horosa-india-shad-table"><thead><tr><th>曜</th><th>满寿</th><th>距落陷°</th><th>贡献年</th></tr></thead><tbody>
        {ayu.pindayu.contributions.map((row: any, i: number) => <tr key={`${row.planet}-${i}`}><td>{val(row.planetCN)}</td><td>{val(row.fullYears)}</td><td>{typeof row.arcFromDebil === 'number' ? Math.round(row.arcFromDebil) : '—'}</td><td>{val(row.years)}</td></tr>)}
      </tbody></SharedTable>}
      {ayu.nisargayu?.naturalYears && <p>Nisargāyu：{ayu.nisargayu.naturalYears.map((p: any) => `${p.planetCN}${p.years}`).join(' ')}</p>}
      {ayu.amsayu && <p>Aṁśāyu：{val(ayu.amsayu.baseYears)} 年 {Array.isArray(ayu.amsayu.bharanaVariants) && ayu.amsayu.bharanaVariants.map((p: any) => `${p.label} ${p.baseYears}`).join(' · ')}</p>}
      {ayu.methodSelection && <p className="horosa-india-card-note">{ayu.methodSelection}</p>}
      {ayu.haranaNote && <p className="horosa-india-card-note">{ayu.haranaNote}</p>}
    </Card>}
    {ayu?.harana?.available && <Card title="Āyurdāya · haraṇa 减算">
      {[['Piṇḍāyu', ayu.harana], ['Nisargāyu', ayu.haranaNisarga]].map(([label, block]: any) => Array.isArray(block?.profiles) && <div key={label}>
        <strong>{label}</strong>{block.profiles.map((p: any) => <div className="horosa-info-row" key={p.key}><span>{p.label}</span><strong>{val(p.savanaYears)} Savana · {val(p.solarYears)} 太阳年</strong></div>)}
      </div>)}
      {Array.isArray(ayu.harana.planets) && <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="horosa-india-shad-table"><thead><tr><th>曜</th><th>基础</th><th>敌 / 合</th><th>宫</th><th>Chakra</th><th>减后</th></tr></thead><tbody>
        {ayu.harana.planets.map((p: any) => <tr key={p.planet}><td>{val(p.planetCN)}</td><td>{val(p.baseYears)}</td><td>{`${p.enemySign ? '敌' : ''}${p.combust ? '合' : ''}` || '—'}</td><td>{val(p.house)}</td><td>{val(p.chakrapata)}</td><td>{val(p.reducedYears)}</td></tr>)}
      </tbody></SharedTable>}
      <p className="horosa-india-card-note">Lagna Āyu {val(ayu.harana.lagnaAyu)} 年 · {val(ayu.harana.note)}</p>
    </Card>}
    {final?.available && <Card title="Āyurdāya 判读（方法与因子）">
      <div className="horosa-info-row"><span>选定方法</span><strong>{val(final.methodSelection?.selected)}</strong></div>
      <div className="horosa-info-row"><span>并入减算总值</span><strong>{val(final.selectedFinal?.solarYears)} 太阳年 · {val(final.selectedFinal?.savanaYears)} Savana</strong></div>
      <div className="horosa-info-row"><span>寿命档 / 三对法</span><strong>{val(final.ayuClass?.label)} · {val(final.triPairYears)} 年</strong></div>
      {final.maraka && <div className="horosa-info-row"><span>Maraka 因子</span><strong>{(final.maraka.planets || []).join(' / ') || '—'}</strong></div>}
      {final.disclaimer && <p className="horosa-india-card-note">{final.disclaimer}</p>}
    </Card>}
    <Card title="风险因子（仅标注 · 不作寿命断言）">
      <label className="horosa-india-risk-toggle"><Checkbox aria-label="显示风险因子" checked={showRisk} onCheckedChange={setShowRisk} /> 显示风险因子</label>
      {showRisk && (risk?.available ? <>
        {risk.drekkana22 && <div className="horosa-info-row"><span>22nd Drekkana（自 Lagna）</span><strong>{val(risk.drekkana22.drekkanaSignLabel)} · 主 {val(risk.drekkana22.lordLabel)} · 落 {val(risk.drekkana22.containingSignLabel)}</strong></div>}
        {risk.navamsa64FromMoon && <div className="horosa-info-row"><span>64th Navamsa（自 Moon）</span><strong>{val(risk.navamsa64FromMoon.navamsaSignLabel)} · 主 {val(risk.navamsa64FromMoon.lordLabel)}</strong></div>}
        {risk.navamsa64FromLagna && <div className="horosa-info-row"><span>64th Navamsa（自 Lagna）</span><strong>{val(risk.navamsa64FromLagna.navamsaSignLabel)} · 主 {val(risk.navamsa64FromLagna.lordLabel)}</strong></div>}
        {risk.disclaimer && <p className="horosa-india-card-note">{risk.disclaimer}</p>}
      </> : <ResultFeedback className="horosa-india-card-note" status={<>本次排盘未返回风险因子。</>} />)}
    </Card>
    {Array.isArray(mula?.mahadashas) && <Card title="Mūla 大运"><SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="horosa-india-shad-table"><thead><tr><th>曜</th><th>宫</th><th>首轮年</th><th>次轮年</th></tr></thead><tbody>
      {mula.mahadashas.filter((p: any) => p.round === 1).map((p: any, i: number) => <tr key={`${p.planet}-${i}`}><td>{val(p.planetCN)}</td><td>{val(p.house)}</td><td>{val(p.years)}</td><td>{val(mula.mahadashas.filter((q: any) => q.round === 2)[i]?.years)}</td></tr>)}
    </tbody></SharedTable></Card>}
    {Array.isArray(sudarshana?.rows) && <Card title="Sudarśana Chakra 大运"><SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="horosa-india-shad-table"><thead><tr><th>年</th><th>日轮</th><th>月轮</th><th>升轮</th></tr></thead><tbody>
      {sudarshana.rows.map((p: any) => <tr key={p.year}><td>{val(p.year)}{p.current ? ' · 当前' : ''}</td><td>{val(p.slLabel)}</td><td>{val(p.clLabel)}</td><td>{val(p.jlLabel)}</td></tr>)}
    </tbody></SharedTable></Card>}
    {cards.map(([key, title, data]) => {
      if (!data || data.available === false || !Array.isArray(data.mahadashas) || !data.mahadashas.length) return null;
      let cursor = key === 'kalachakra' && typeof data.elapsedYears === 'number' ? -data.elapsedYears : 0;
      const rows = data.mahadashas.map((row: any, i: number) => {
        const years = typeof row.years === 'number' && Number.isFinite(row.years) ? row.years : null;
        const start = cursor; if (years !== null) cursor += years;
        const startYear = dateYear(start), endYear = years === null ? null : dateYear(cursor);
        return <div className={`horosa-india-data-row${age !== null && years !== null && age >= start && age < cursor ? ' is-dasha-active' : ''}`} key={`${key}-${i}`}>
          <strong>{sign(row.rasi)}{row.cycle === 2 ? ' · 二轮' : ''}{row.gatiCN ? ` · ${row.gatiCN}` : ''}</strong>
          <span>{val(years)} 年{startYear !== null && endYear !== null ? ` · ${startYear}–${endYear}` : ''}</span>
          <em>{age !== null && years !== null && age >= start && age < cursor ? '当前' : (row.deity || (key === 'chakra' ? row.lord : '') || '')}</em>
        </div>;
      });
      return <Card key={key} title={title}>
        {key === 'sthira' && <div className="horosa-india-dasha-start" role="group" aria-label="Sthira 起座">
          <span>起座：</span>
          <ShadcnButton variant="outline" size="sm" type="button" aria-pressed={(chartParams?.sthiraStart || 'lagna') === 'lagna'} onClick={() => onRecalculate?.({ sthiraStart: 'lagna' })}>命宫</ShadcnButton>
          <ShadcnButton variant="outline" size="sm" type="button" aria-pressed={chartParams?.sthiraStart === 'brahma'} onClick={() => onRecalculate?.({ sthiraStart: 'brahma' })}>Brahma</ShadcnButton>
        </div>}
        {key === 'kalachakra' && <p className="horosa-india-card-note">Deha {sign(data.deha)} · Jiva {sign(data.jeeva)} · paramāyus {val(data.paramayush)} 年 · 起 {sign(data.startRasi)}（余 {val(data.startBalanceYears)} 年）</p>}
        <div className="horosa-india-data-list horosa-india-rasi-scroll">{rows}</div>
      </Card>;
    })}
  </div>;
}
