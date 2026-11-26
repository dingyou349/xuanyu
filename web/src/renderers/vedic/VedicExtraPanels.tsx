import { INFO_CARD } from "@/components/shared/surfaces";
import { ResultFeedback } from "@/components/shared/ResultFeedback";
import { Table as SharedTable } from "@/components/ui/table";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import React, { useEffect, useState } from "react";
import { Card as SharedCard } from '../../components/ui/card';
import { SectionHeader } from '../../components/shared/SectionHeader';
import { IsoDateTimeField } from "../../components/time/IsoDateTimeField";
import { SIGN_EN_NAMES, SIGN_NAMES } from "./vedicConstants";
import { invokeUniversalBackendRpc } from "../../platform/tauriBridge";
import { gocharaAvText, gocharaGood, gocharaVedhaBlocker } from '../../platform/india/indiaGochara';
import { INDIA_GRAHA_CN_NAMES } from '../../platform/india/indiaPlanetNames';

/**
 * 印占右栏 16 页中的扩展页。
 *
 * 所有面板只读 `jyotish` 中 Rust 已返回的原生段；缺段、`available:false`
 * 或字段不齐时一律显式「未取数」，不绘制示例盘、不补默认值。
 */

const EN_TO_CN: Record<string, string> = Object.fromEntries(
  Object.entries(SIGN_EN_NAMES).map(([index, en]) => [en, SIGN_NAMES[Number(index)]]),
);

const TAJAKA_YEAR_LORD_VIA: Record<string, string> = {
  benefic_aspect: '吉相照年上升', malefic_aspect: '凶相照年上升',
  strong_no_aspect: '无相照·取力极强者', first_candidate_fallback: '无相照无强者·取首候选',
};
function planetLabel(value: unknown): string {
  if (typeof value === 'string') return INDIA_GRAHA_CN_NAMES[value] ?? value;
  return valueLabel(value);
}

function signLabel(sign: unknown): string {
  if (typeof sign !== "string" || !sign) return "—";
  return EN_TO_CN[sign] ?? sign;
}

function lonLabel(value: unknown): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  const norm = ((value % 360) + 360) % 360;
  const sign = Math.floor(norm / 30) + 1;
  const within = norm % 30;
  const degree = Math.floor(within);
  const minute = Math.floor((within - degree) * 60);
  return `${SIGN_NAMES[sign]} ${degree}°${String(minute).padStart(2, "0")}′`;
}

function signDegreeLabel(sign: unknown, value: unknown): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return signLabel(sign);
  const degree = Math.floor(value);
  const minute = Math.floor((value - degree) * 60);
  return `${signLabel(sign)} ${degree}°${String(minute).padStart(2, '0')}′`;
}

function withinSignDegreeLabel(value: unknown): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  const within = ((value % 30) + 30) % 30;
  const totalMinutes = Math.round(within * 60);
  const degree = Math.floor(totalMinutes / 60);
  const minute = totalMinutes % 60;
  return `${degree}°${String(minute).padStart(2, '0')}′`;
}

function fixedLabel(value: unknown, digits: number): string {
  return typeof value === 'number' && Number.isFinite(value) ? value.toFixed(digits) : '—';
}

function valueLabel(value: unknown): string {
  if (typeof value === "string") return value || "—";
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value === "boolean") return value ? "是" : "否";
  if (isObject(value)) {
    for (const key of ["label", "planet", "key", "name", "signLabel"] as const) {
      const candidate = value[key];
      if (typeof candidate === "string" && candidate) return candidate;
    }
  }
  return "未取数";
}

function InfoCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <SharedCard as="section" size="sm" variant="default" className={`${INFO_CARD} horosa-info-card`}>
      <SectionHeader title={title} titleAs="h3" className="horosa-info-card-title" />
      {children}
    </SharedCard>
  );
}

function Unavailable({ children }: { children: React.ReactNode }) {
  return <ResultFeedback compact empty={children} />;
}

function isObject(value: unknown): value is Record<string, any> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/* ── Yoga ─────────────────────────────────────────────────────────────── */

export function VedicYogaPanel({ jyotish,ruleTable }: { jyotish: any;ruleTable?:React.ReactNode }) {
  const data = jyotish?.yogas;
  if (!isObject(data) || data.available !== true) {
    return (
      <><Unavailable>
        {data?.error ? `Yoga 原生段计算失败：${valueLabel(data.error)}` : "本次排盘未返回 Yoga 原生段。"}
      </Unavailable>{ruleTable}</>
    );
  }
  const items: any[] = Array.isArray(data.items) ? data.items : [];
  const summary = isObject(data.summary) ? data.summary : {};
  const categories: Record<string, string> = { Raja: '王瑜伽', Dhana: '财富瑜伽', Solar: '太阳瑜伽', Lunar: '月亮瑜伽', Parivartana: '交换瑜伽', Nabhasa: '形态瑜伽', Aakriti: '形态瑜伽', Association: '星体关联', Challenge: '挑战 / 煞' };
  const groups = items.reduce((result: Map<string, any[]>, item) => {
    const category = String(item.category || '其他组合');
    const group = result.get(category) || [];
    group.push(item);
    result.set(category, group);
    return result;
  }, new Map<string, any[]>());
  return (
    <div className="horosa-india-stack">
      <InfoCard title="Yoga 瑜伽格局 · 规则引擎实算">
        <div className="horosa-india-row-pills">
          <span className="horosa-india-stat-pill">共 {valueLabel(summary.total)}</span>
          <span className="horosa-india-stat-pill">强 {valueLabel(summary.strong)}</span>
          <span className="horosa-india-stat-pill">中 {valueLabel(summary.medium)}</span>
          <span className="horosa-india-stat-pill">弱 {valueLabel(summary.weak)}</span>
        </div>
        {items.length === 0 && <Unavailable>原生规则未命中的 Yoga，未构造示例格局。</Unavailable>}
      </InfoCard>
      {Array.from(groups.entries()).map(([category, group]) => <InfoCard key={category} title={categories[category] || category}>
          <ul className="horosa-india-yoga-list">
            {group.map((item, index) => (
              <li key={`${item.id ?? item.name ?? 'yoga'}-${index}`} className="horosa-india-yoga-row">
                <div className="horosa-india-yoga-head">
                  <strong>{valueLabel(item.zhName ?? item.name)}</strong>
                  <span className={`horosa-india-yoga-level is-${valueLabel(item.level)}`}>
                    {valueLabel(item.levelLabel)} · {valueLabel(item.score)}
                  </span>
                </div>
                <div className="horosa-india-yoga-meta">
                  {item.name ? <span>{valueLabel(item.name)}</span> : null}
                  {Array.isArray(item.planetLabels) && item.planetLabels.length ? (
                    <span>{item.planetLabels.join("、")}</span>
                  ) : null}
                  {Array.isArray(item.houses) && item.houses.length ? (
                    <span>第 {item.houses.join("、")} 宫</span>
                  ) : null}
                </div>
                {item.result || item.description ? (
                  <p className="horosa-india-card-note">
                    {valueLabel(item.result ?? item.description)}
                  </p>
                ) : null}
                {Array.isArray(item.evidence) && item.evidence.length ? (
                  <details>
                    <summary>判据（{item.evidence.length}）</summary>
                    <ul>
                      {item.evidence.map((line: unknown, i: number) => (
                        <li key={i}>{valueLabel(line)}</li>
                      ))}
                    </ul>
                  </details>
                ) : null}
              </li>
            ))}
          </ul>
      </InfoCard>)}
      {jyotish?.kartari?.available === true && Array.isArray(jyotish.kartari.yogas) && jyotish.kartari.yogas.length > 0 && <InfoCard title="Kartari 夹击格局">
        <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="horosa-india-shad-table"><thead><tr><th>对象</th><th>格局</th><th>两侧星曜</th></tr></thead><tbody>
          {jyotish.kartari.yogas.map((row: any, index: number) => <tr key={index}><td>{valueLabel(row.targetLabel)}</td><td>{valueLabel(row.typeLabel)}</td><td>{Array.isArray(row.prevLabels) ? row.prevLabels.join('、') : '—'} 夹 {Array.isArray(row.nextLabels) ? row.nextLabels.join('、') : '—'}</td></tr>)}
        </tbody></SharedTable>
      </InfoCard>}
      {ruleTable}
      {jyotish?.sudarshana?.available === true && Array.isArray(jyotish.sudarshana.rows) && jyotish.sudarshana.rows.length > 0 && <InfoCard title={`Sudarshana 三盘合参 · 命 ${signLabel(jyotish.sudarshana.lagnaSign)} / 日 ${signLabel(jyotish.sudarshana.sunSign)} / 月 ${signLabel(jyotish.sudarshana.moonSign)}`}>
        <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="horosa-india-shad-table"><thead><tr><th>星曜</th><th>命宫起</th><th>太阳起</th><th>月亮起</th></tr></thead><tbody>
          {jyotish.sudarshana.rows.map((row: any) => <tr key={row.planet}><td>{valueLabel(row.planetLabel ?? row.planet)}</td><td>第 {valueLabel(row.houseFromLagna)} 宫</td><td>第 {valueLabel(row.houseFromSun)} 宫</td><td>第 {valueLabel(row.houseFromMoon)} 宫</td></tr>)}
        </tbody></SharedTable>
        {jyotish.sudarshana.note && <p className="horosa-india-card-note">{valueLabel(jyotish.sudarshana.note)}</p>}
      </InfoCard>}
      {Array.isArray(data.notes) && data.notes.length > 0 && <InfoCard title="Yoga 规则说明"><ul>{data.notes.map((note: unknown, index: number) => <li key={index}>{valueLabel(note)}</li>)}</ul></InfoCard>}
    </div>
  );
}

/* ── Upagraha / 特殊上升 ──────────────────────────────────────────────── */

function UpagrahaRows({ rows }: { rows: any[] }) {
  return (
    <div className="horosa-india-data-list">
      {rows.map((row, index) => <div className="horosa-india-reference-row" key={`${row.key ?? row.planet ?? index}-${index}`}>
        <span><strong>{valueLabel(row.key ?? row.planet ?? row.label)}</strong>{row.label && row.label !== row.key && <small className="horosa-india-cell-detail">{valueLabel(row.label)}</small>}</span>
        <span className="horosa-india-reference-value"><strong>{lonLabel(row.lon)}</strong>{row.note && <small>{valueLabel(row.note)}</small>}</span>
      </div>)}
    </div>
  );
}

export function VedicUpagrahaPanel({ jyotish }: { jyotish: any }) {
  const data = jyotish?.upagraha;
  if (!isObject(data) || data.available !== true) {
    return <Unavailable>本次排盘未返回 Upagraha 副星原生段。</Unavailable>;
  }
  const sunBased: any[] = Array.isArray(data.sunBased) ? data.sunBased : [];
  const timeBased: any[] = Array.isArray(data.timeBased) ? data.timeBased : [];
  const special = isObject(data.specialLagnas)
    ? Object.entries(data.specialLagnas)
        .map(([key, value]) => (isObject(value) ? { key, ...value } : null))
        .filter(Boolean)
    : [];
  const supplementary = jyotish?.supplementaryLagnas;
  const supplementaryRows: any[] = isObject(supplementary)
    ? Object.entries(supplementary)
        .filter(([, value]) => isObject(value) && (value as any).available !== false && typeof (value as any).sign === 'string')
        .map(([key, value]) => ({ key, ...(value as Record<string, unknown>) }))
    : [];
  const grahaLagnas: any[] = Array.isArray(supplementary?.grahaLagnas) ? supplementary.grahaLagnas : [];
  const pranapada = isObject(data.specialLagnas?.pranapada) ? data.specialLagnas.pranapada : {};
  const sensitive = isObject(jyotish?.sensitivePoints) ? jyotish.sensitivePoints : {};
  const fertility = isObject(sensitive.beejaKshetra) ? sensitive.beejaKshetra : {};
  const boundaries: any[] = Array.isArray(sensitive.gandanta?.hits) ? sensitive.gandanta.hits : [];
  const bhrigu = jyotish?.nadi?.available && isObject(jyotish.nadi.bhriguBindu) ? jyotish.nadi.bhriguBindu : null;

  return (
    <div className="horosa-india-stack">
      {jyotish?.outerPlanets?.available && Array.isArray(jyotish.outerPlanets.planets) && (
        <InfoCard title="外行星 Ur / Ne / Pl">
          <div className="horosa-india-data-list">{jyotish.outerPlanets.planets.map((row: any) => <div className="horosa-india-reference-row" key={row.id}>
            <strong>{valueLabel(row.label ?? row.id)}</strong>
            <span className="horosa-india-reference-value"><strong>{signDegreeLabel(row.signLabel ?? row.sign, row.signlon)} · 宫 {valueLabel(row.house)}</strong><small>{valueLabel(row.nakshatra)} · {valueLabel(row.pada)}</small></span>
          </div>)}</div>
        </InfoCard>
      )}
      <InfoCard title="特殊上升 · Special Lagnas">
        {special.length ? (
          <UpagrahaRows rows={special} />
        ) : (
          <Unavailable>{valueLabel(data.note || "未返回特殊上升。")}</Unavailable>
        )}
        {typeof pranapada.variantSunrise === 'number' && <div className="horosa-info-row"><span>PP · 日出太阳</span><strong>{lonLabel(pranapada.variantSunrise)}</strong></div>}
        {typeof pranapada.variantBirth === 'number' && <div className="horosa-info-row"><span>PP · 出生太阳</span><strong>{lonLabel(pranapada.variantBirth)}</strong></div>}
      </InfoCard>
      <InfoCard title="日基副星 · Sun-based Upagraha">
        {sunBased.length ? <UpagrahaRows rows={sunBased} /> : <Unavailable>未返回日基副星。</Unavailable>}
      </InfoCard>
      <InfoCard title="时基副星 · Time-based Upagraha">
        {timeBased.length ? <UpagrahaRows rows={timeBased} /> : <Unavailable>未返回时基副星（可能因日出/日落不可定）。</Unavailable>}
      </InfoCard>
      <InfoCard title="补充上升 · Supplementary Lagnas">
        {supplementaryRows.length || grahaLagnas.length ? (
          <div className="horosa-india-data-list">
            {supplementaryRows.map((row, index) => <div className="horosa-india-reference-row" key={`${row.key}-${index}`}><strong>{valueLabel(row.label ?? row.key)}</strong><span className="horosa-india-reference-value"><strong>{signLabel(row.signLabel ?? row.sign)}</strong>{row.note && <small>{valueLabel(row.note)}</small>}</span></div>)}
            {grahaLagnas.map((row, index) => <div className="horosa-india-reference-row" key={`graha-${row.planet}-${index}`}><strong>{valueLabel(row.label ?? row.planet)}</strong><span className="horosa-india-reference-value"><strong>{signLabel(row.signLabel ?? row.sign)}</strong><small>Graha Lagna</small></span></div>)}
          </div>
        ) : (
          <Unavailable>未返回补充上升段。</Unavailable>
        )}
      </InfoCard>
      {bhrigu && <InfoCard title="Bhrigu Bindu 福点 · Rahu / Moon 中点">
        <div className="horosa-info-row"><span>位置</span><strong>{lonLabel(bhrigu.lon)}</strong></div>
        <div className="horosa-info-row"><span>月宿</span><strong>{valueLabel(bhrigu.nakshatra?.name)}{bhrigu.nakshatra?.pada ? ` P${bhrigu.nakshatra.pada}` : ''}</strong></div>
      </InfoCard>}
      {sensitive.available === true && <InfoCard title="敏感点 Sphuta · 生育点与界位">
        <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="horosa-india-shad-table"><thead><tr><th>敏感点</th><th>位置</th><th>D9</th><th>判定</th></tr></thead><tbody>
          {(['beeja', 'kshetra'] as const).map(key => { const point = fertility[key]; if (!isObject(point)) return null; return <tr key={key}>
            <td>{key === 'beeja' ? 'Beeja（日+金+木）' : 'Kshetra（月+火+木）'}</td>
            {point.available === false ? <td colSpan={3}>缺源经度，未取数</td> : <><td>{lonLabel(point.lon)}</td><td>{signLabel(point.navamsa?.signLabel ?? point.navamsa?.sign)}</td><td>{valueLabel(point.verdictLabel)}</td></>}
          </tr>; })}
        </tbody></SharedTable>
        {fertility.note && <p className="horosa-india-card-note">{valueLabel(fertility.note)}</p>}
        {boundaries.length > 0 && <div><strong>Gandanta / Sandhi 界位</strong><ul>{boundaries.map((hit, index) => <li key={`${hit.body}-${index}`}>
          {valueLabel(hit.bodyLabel ?? hit.body)}{hit.gandanta && ` · Gandanta ${valueLabel(hit.gandanta.junctionLabel)}（${valueLabel(hit.gandanta.nakshatraPair)}）距界 ${valueLabel(hit.gandanta.arcminToBoundary)}′`}{hit.rasiSandhi && ` · Sandhi ${hit.rasiSandhi.position === 'sign_end' ? '座末' : '座初'} ${valueLabel(hit.rasiSandhi.arcminToBoundary)}′`}
        </li>)}</ul></div>}
      </InfoCard>}
    </div>
  );
}

/* ── Arudha / Jaimini 映象 ────────────────────────────────────────────── */

function ArgalaCell({ value }: { value: unknown }) {
  if (!isObject(value)) return <span>—</span>;
  const describe = (entries: unknown) => Array.isArray(entries)
    ? entries.map(row => `${valueLabel(row.dist)}宫 ${signLabel(row.sign)}${Array.isArray(row.planets) && row.planets.length ? `（${row.planets.map(planetLabel).join('、')}）` : ''}`).join('；')
    : '—';
  const argala = describe(value.argala);
  const virodha = describe(value.virodha);
  return (
    <span>
      <em>Argala</em> {argala}
      <br />
      <em>Virodha</em> {virodha}
      {typeof value.argalaCount === 'number' && typeof value.virodhaCount === 'number' && <><br />干涉 {value.argalaCount} / 反制 {value.virodhaCount}</>}
    </span>
  );
}

export function VedicArudhaPanel({ jyotish }: { jyotish: any }) {
  const data = jyotish?.arudha;
  const jaimini = jyotish?.jaimini;
  if (!isObject(data) || data.available !== true) {
    return <Unavailable>本次排盘未返回 Arudha 映象原生段。</Unavailable>;
  }
  const houses: any[] = Array.isArray(data.houseArudhas) ? data.houseArudhas : [];
  const grahaPadas = isObject(data.grahaPadas) ? Object.values(data.grahaPadas) : [];
  return (
    <div className="horosa-india-stack">
      <InfoCard title="Arudha Lagna / Upapada">
        <div className="horosa-india-row-pills">
          <span className="horosa-india-stat-pill">Lagna {signLabel(data.lagnaSign)}</span>
          <span className="horosa-india-stat-pill">AL {signLabel(data.arudhaLagna)}</span>
          <span className="horosa-india-stat-pill">UL {signLabel(data.upapadaLagna)}</span>
        </div>
        {houses.length ? (
          <>
          <div className="horosa-info-card-title">12 宫 Arudha Pada</div>
          <div className="horosa-india-pada-grid">{houses.map((row: any) => {
            const target = houses.find((candidate: any) => candidate.refSign === row.sign);
            return <div className="horosa-india-pada-cell" key={row.house}><span>{valueLabel(row.label)}</span><strong>{signLabel(row.sign)}</strong><small>{target ? `第 ${target.house} 宫` : '宫位未取数'}</small></div>;
          })}</div>
          {isObject(data.argala) && <>
            <div className="horosa-info-card-title">12 宫 Argala · 干涉 / 反制</div>
            <div className="horosa-india-data-list">{houses.map((row: any) => {
              const entry = data.argala[String(row.house)];
              if (!isObject(entry)) return null;
              const verdict = ({ argala: '干涉占优', virodha: '反制占优', equal: '势均' } as Record<string, string>)[entry.netStronger] || '未取数';
              return <div className="horosa-india-reference-row" key={row.house}><strong>第 {valueLabel(row.house)} 宫</strong><span className="horosa-india-reference-value"><strong>{verdict}</strong><small>干涉 {valueLabel(entry.argalaCount)} / 反制 {valueLabel(entry.virodhaCount)}</small></span></div>;
            })}</div>
          </>}
          <details><summary>查看宫位与干涉来源明细</summary>
          <SharedTable density="compact" containerProps={{"className":"horosa-india-table-scroll"}} className="horosa-india-shad-table">
            <thead>
              <tr>
                <th>宫</th>
                <th>参考宫</th>
                <th>Arudha</th>
                <th>Argala / Virodha</th>
              </tr>
            </thead>
            <tbody>
              {houses.map((row: any) => (
                <tr key={row.house}>
                  <td>
                    <strong>{valueLabel(row.label)}</strong>
                  </td>
                  <td>{signLabel(row.refSign)}</td>
                  <td>{signLabel(row.sign)}</td>
                  <td>
                    <ArgalaCell value={data.argala?.[String(row.house)]} />
                  </td>
                </tr>
              ))}
            </tbody>
          </SharedTable></details>
          </>
        ) : (
          <Unavailable>未返回十二宫 Arudha。</Unavailable>
        )}
      </InfoCard>
      <InfoCard title="Graha Pada · 行星映象">
        {grahaPadas.length ? (
          <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="horosa-india-shad-table">
            <thead>
              <tr>
                <th>行星</th>
                <th>所在星座</th>
                <th>Graha Pada</th>
              </tr>
            </thead>
            <tbody>
              {grahaPadas.map((row: any) => (
                <tr key={row.planet}>
                  <td>
                    <strong>{valueLabel(row.planet)}</strong>
                  </td>
                  <td>{signLabel(row.refSign)}</td>
                  <td>{signLabel(row.sign)}</td>
                </tr>
              ))}
            </tbody>
          </SharedTable>
        ) : (
          <Unavailable>未返回行星映象。</Unavailable>
        )}
      </InfoCard>
      <InfoCard title="Jaimini Chara Karaka">
        {isObject(jaimini) && Array.isArray(jaimini.charaKarakas) ? (
          <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="horosa-india-shad-table">
            <thead>
              <tr>
                <th>Karaka</th>
                <th>行星</th>
                <th>星座</th>
                <th>Karaka 度数</th>
              </tr>
            </thead>
            <tbody>
              {jaimini.charaKarakas.map((row: any) => (
                <tr key={`${row.karaka}-${row.planet}`}>
                  <td>
                    <strong>{valueLabel(row.karakaLabel ?? row.karaka)}</strong>
                  </td>
                  <td>{valueLabel(row.label ?? row.planet)}</td>
                  <td>{signLabel(row.sign)}</td>
                  <td>
                    {typeof row.karakaDegree === "number"
                      ? `${row.karakaDegree.toFixed(4)}°`
                      : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </SharedTable>
        ) : (
          <Unavailable>未返回 Jaimini Chara Karaka 段。</Unavailable>
        )}
      </InfoCard>
    </div>
  );
}

/* ── Gochara / 行运 ───────────────────────────────────────────────────── */

function gocharaVerdictLabel(row: any, missing = '吉凶未取数'): string {
  const good = gocharaGood(row);
  const verdict = good === true ? '吉位' : good === false ? '凶位' : missing;
  const blocker = gocharaVedhaBlocker(row);
  return blocker ? `${verdict} · 被遮 Vedha（${blocker}）` : verdict;
}

function TransitTable({ rows, caption }: { rows: any[]; caption: string }) {
  if (!rows.length) return <Unavailable>{caption} 未取数。</Unavailable>;
  return (
    <ul className="horosa-india-data-list horosa-india-reference-list">{rows.map((row) => {
      const bindus = gocharaAvText(row.av, 'display');
      return (
        <li className="horosa-india-reference-row" key={`${caption}-${row.planet}`}>
          <strong>{valueLabel(row.planetLabel ?? row.planet)}</strong>
          <span className="horosa-india-reference-value">
            <strong>{typeof row.house === 'number' ? `第 ${row.house} 宫` : '宫位未取数'} · {signLabel(row.signLabel ?? row.sign)}</strong>
            <small>{gocharaVerdictLabel(row)}{bindus ? ` · ${bindus}` : ''}</small>
          </span>
        </li>
      );
    })}</ul>
  );
}

export function VedicTransitPanel({ jyotish, chartParams, onRecalculate }: { jyotish: any; chartParams?: Record<string, any>; onRecalculate?: (patch: Record<string, any>) => void }) {
  const data = jyotish?.gochara;
  if (!isObject(data) || data.available !== true) {
    return (
      <Unavailable>
        本次排盘未返回 Gochara 行运段（行运盘需按当前时刻重算；不构造示例天象）。
      </Unavailable>
    );
  }
  const saturn = isObject(data.saturnAfflictions) ? data.saturnAfflictions : null;
  const date = String(chartParams?.transitDate || data.transitDate || '').replace(/\//g, '-');
  const link = data.dashaLink;
  const linkTransit = (row: any) => row ? `（从月第 ${valueLabel(row.house)} 宫 · ${gocharaVerdictLabel(row, '未取数')}）` : '';
  return (
    <div className="horosa-india-stack">
      <InfoCard title={`Gochara 行运 · ${valueLabel(data.transitDate)}`}>
        <div className="horosa-india-transit-row">
          <span>过运日期</span>
          <IsoDateTimeField label="过运日期" date={date} zone={chartParams?.zone} showTime={false} showStep={false}
            onChange={next => onRecalculate?.({ transitDate: next.date })} />
          {chartParams?.transitDate ? <ShadcnButton type="button" variant="outline" size="sm"
            onClick={() => onRecalculate?.({ transitDate: null })}>回今日</ShadcnButton> : <small>默认今日</small>}
        </div>
        <p className="horosa-india-card-note">选择日期后重算行运与大运联动。</p>
        <div className="horosa-india-row-pills">
          <span className="horosa-india-stat-pill">
            月宿 {valueLabel(data.reference?.moonNak)}
          </span>
          <span className="horosa-india-stat-pill">
            月座 {signLabel(data.reference?.moonSign)}
          </span>
          <span className="horosa-india-stat-pill">
            命宫 {signLabel(data.reference?.lagnaSign)}
          </span>
        </div>
      </InfoCard>
      {saturn ? (
        <InfoCard title="土星特殊行运 · Sade Sati / Kantaka / Ashtama">
          {saturn.available === false ? (
            <Unavailable>土星行运缺本命月亮或行运星座，未取数。</Unavailable>
          ) : (
            <>
              <div className="horosa-india-row-pills">
                <span className="horosa-india-stat-pill">
                  Sade Sati {saturn.sadeSati?.active ? `活跃 · ${valueLabel(saturn.sadeSati?.phaseLabel)}` : "未触发"}
                </span>
                <span className="horosa-india-stat-pill">
                  Kantaka {saturn.kantaka?.active ? "活跃" : "未触发"}
                </span>
                <span className="horosa-india-stat-pill">
                  Ashtama {saturn.ashtamaSani?.active ? "活跃" : "未触发"}
                </span>
              </div>
              <div className="horosa-info-row"><span>土星过运</span><strong>{signLabel(saturn.saturnSignLabel ?? saturn.saturnSign)} · 从月第 {valueLabel(saturn.saturnHouseFromMoon)} 宫</strong></div>
              <p className="horosa-india-card-note">{valueLabel(saturn.disclaimer ?? saturn.sourceLabel)}</p>
            </>
          )}
        </InfoCard>
      ) : null}
      <InfoCard title="从月亮起 · 行运吉凶">
        <TransitTable rows={Array.isArray(data.fromMoon) ? data.fromMoon : []} caption="从月亮" />
      </InfoCard>
      <InfoCard title="从命宫起 · 行运吉凶">
        <TransitTable rows={Array.isArray(data.fromLagna) ? data.fromLagna : []} caption="从命宫" />
      </InfoCard>
      <InfoCard title="从太阳起 · 行运吉凶">
        <TransitTable rows={Array.isArray(data.fromSun) ? data.fromSun : []} caption="从太阳" />
      </InfoCard>
      {isObject(link) && link.mahaLord && <InfoCard title={`过运 × 大运联动 · ${valueLabel(link.systemLabel ?? 'Vimshottari')}`}>
        <div className="horosa-info-row"><span>过运日 {valueLabel(link.atDate)} · 大运主</span><strong>{valueLabel(link.mahaLord)}{linkTransit(link.transitFromMoon)}</strong></div>
        {link.antarLord && <div className="horosa-info-row"><span>中运主</span><strong>{valueLabel(link.antarLord)}{linkTransit(link.antarTransitFromMoon)}</strong></div>}
        {link.note && <p className="horosa-india-card-note">{link.note}</p>}
      </InfoCard>}
      <VedicSarvatobhadraPanel data={jyotish?.sarvatobhadra} />
    </div>
  );
}

function VedicSarvatobhadraPanel({ data }: { data: any }) {
  const rows: any[] = Array.isArray(data?.layout?.rows) ? data.layout.rows : [];
  const transits: any[] = Array.isArray(data?.transits) ? data.transits : [];
  if (data?.available !== true || !rows.length) return <Unavailable>本次排盘未返回全吉盘。</Unavailable>;
  const names: Record<string, string> = { Sun: '日', Moon: '月', Mars: '火', Mercury: '水', Jupiter: '木', Venus: '金', Saturn: '土', 'North Node': '罗', 'South Node': '计' };
  const label = (nak: number) => rows.find(row => row.nak28 === nak)?.labelCn ?? nak;
  const placeholder = data.layout.source !== 'classical';
  return <InfoCard title={`Sarvatobhadra 全吉盘 · ${valueLabel(data.transitDate)}`}>
    <p className="horosa-india-card-note" data-testid="sbc-layout-note">
      {placeholder ? '环序占位 · 非经典格位；Vedha 冲照暂不判断。' : '经典格位 · Vedha 按原生结果显示。'}
    </p>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(9,minmax(0,1fr))', gridTemplateRows: 'repeat(9,minmax(32px,1fr))', aspectRatio: '1' }} aria-label="全吉盘二十八宿">
      {rows.map(row => <div key={row.ringIndex} data-testid={`sbc-nak28-${row.nak28}`}
        title={`${row.sanskrit} · 第${row.nak28}宿`}
        style={{ gridColumn: row.col + 1, gridRow: row.row + 1, border: '1px solid var(--xy-border)', textAlign: 'center', fontSize: 12,
          background: row.nak28 === data.natalRefs?.moon || row.nak28 === data.natalRefs?.lagna ? 'var(--xy-surface-raised)' : undefined }}>
        <strong>{row.labelCn}</strong><small style={{ display: 'block' }}>{row.nak28}</small>
        {transits.filter(transit => transit.nak28 === row.nak28).map(transit =>
          <span key={transit.planet} data-testid={`sbc-transit-${transit.planet}`} title={transit.planet}>{names[transit.planet] ?? transit.planet}</span>)}
      </div>)}
      <div style={{ gridColumn: '2 / 9', gridRow: '2 / 9', display: 'grid', placeContent: 'center', textAlign: 'center', padding: 8 }}>
        <strong>全吉盘</strong>
        <span>本命月宿 {label(data.natalRefs?.moon)} · 升宿 {label(data.natalRefs?.lagna)}</span>
        <small>{placeholder ? '二十八宿过运叠加' : `原生冲照命中 ${Array.isArray(data.hits) ? data.hits.length : 0}`}</small>
      </div>
    </div>
  </InfoCard>;
}

/* ── 年度 Tajaka ──────────────────────────────────────────────────────── */

export function VedicAnnualPanel({ jyotish, chartParams, onRecalculate }: { jyotish: any; chartParams?: Record<string, any>; onRecalculate?: (patch: Record<string, any>) => void }) {
  const data = jyotish?.tajaka;
  const error = jyotish?.tajakaError;
  const selectedYear = chartParams?.tajakaYear ?? data?.tajakaYear ?? new Date().getFullYear();
  const selectedType = chartParams?.annualChartType ?? data?.annualType ?? 'varsha';
  const [year, setYear] = useState(String(selectedYear));
  useEffect(() => { setYear(String(selectedYear)); }, [selectedYear]);
  const parsedYear = Number(year);
  const validYear = Number.isInteger(parsedYear) && parsedYear >= 1 && parsedYear <= 4999;
  const controls = <InfoCard title="年度盘设置">
    <RadioGroup<string> aria-label="年盘口径" className="horosa-india-annual-options" value={selectedType === 'tithi' ? 'tithi' : 'varsha'} onValueChange={value => onRecalculate?.({ annualChartType: value, ...(validYear ? { tajakaYear: parsedYear } : {}) })}>
      <RadioGroupItem variant="segment" nativeButton render={<button type="button" />} value="varsha" className={`horosa-india-split-button${selectedType !== 'tithi' ? ' is-active' : ''}`}>太阳返照 Varṣa</RadioGroupItem>
      <RadioGroupItem variant="segment" nativeButton render={<button type="button" />} value="tithi" className={`horosa-india-split-button${selectedType === 'tithi' ? ' is-active' : ''}`}>阴历返照 Tithi Praveśa</RadioGroupItem>
    </RadioGroup>
    <div className="horosa-india-annual-year">
      <label>年度盘年份 <ShadcnInput aria-label="年度盘年份" type="number" min={1} max={4999} value={year} onChange={event => setYear(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && validYear) onRecalculate?.({ tajakaYear: parsedYear }); }} /></label>
      <ShadcnButton unstyled type="button" className="horosa-india-split-button" disabled={!validYear} onClick={() => onRecalculate?.({ tajakaYear: parsedYear })}>计算年度盘</ShadcnButton>
      <ShadcnButton unstyled type="button" className="horosa-india-split-button" onClick={() => { const current = new Date().getFullYear(); setYear(String(current)); onRecalculate?.({ tajakaYear: current }); }}>当年</ShadcnButton>
    </div>
  </InfoCard>;
  if (!isObject(data) || data.available === false) {
    return (
      <div className="horosa-india-stack">{controls}<Unavailable>
        {valueLabel(error || "本次排盘未返回年度 Tajaka 原生段。")}
      </Unavailable></div>
    );
  }
  const dasas = isObject(data.dasas) ? data.dasas : {};
  const position = isObject(data.yogas?.position) ? data.yogas.position : {};
  const higher = isObject(data.yogas?.higher) ? data.yogas.higher : {};
  const sahams = isObject(data.sahams) ? Object.entries(data.sahams) : [];
  const harsha = isObject(data.harshaBala) ? Object.entries(data.harshaBala) : [];
  const pancha = isObject(data.panchaVargeeyaBala) ? Object.entries(data.panchaVargeeyaBala) : [];
  const tripataki = isObject(data.tripatakiNak) ? data.tripatakiNak : {};
  return (
    <div className="horosa-india-stack">
      {controls}
      <InfoCard title="年度 Tajaka · Varshaphala">
        <div className="horosa-india-row-pills">
          <span className="horosa-india-stat-pill">年序 {valueLabel(data.tajakaYear)}</span>
          <span className="horosa-india-stat-pill">年型 {valueLabel(data.annualType)}</span>
          <span className="horosa-india-stat-pill">年主 {planetLabel(data.yearLord?.planet ?? data.yearLord)}</span>
          <span className="horosa-india-stat-pill">年盘上升 {signLabel(data.annualLagnaSign)}</span>
        </div>
        <div className="horosa-info-row">
          <span>年龄 / 年盘昼生</span>
          <strong>
            {valueLabel(data.ageCompleted)} / {data.dayBirth === true ? '昼生' : data.dayBirth === false ? '夜生' : '未取数'}
          </strong>
        </div>
        {data.muntha ? (
          <div className="horosa-info-row">
            <span>Muntha</span>
            <strong>
              {signLabel(data.muntha.sign)} · 主 {planetLabel(data.muntha.lord)} · 距本命上升第{" "}
              {valueLabel(data.muntha.houseFromNatalLagna)} 宫 · 年盘第 {valueLabel(data.muntha.houseInAnnual)} 宫
            </strong>
          </div>
        ) : null}
        {data.praveshMoment ? (
          <div className="horosa-info-row">
            <span>入年时刻</span>
            <strong>{valueLabel(data.praveshMoment)}</strong>
          </div>
        ) : null}
        {data.annualTypeNote && <p className="horosa-india-card-note">{data.annualTypeNote}</p>}
        {isObject(data.yearLord) && <div className="horosa-info-row"><span>年主依据</span><strong>{planetLabel(data.yearLord.planet)} · {TAJAKA_YEAR_LORD_VIA[data.yearLord.via] ?? valueLabel(data.yearLord.via)} · 五分力 {fixedLabel(data.yearLord.panchaBala, 2)}</strong></div>}
        <div className="horosa-info-row">
          <span>Sahams / Yogas / Dasas</span>
          <strong>
            {isObject(data.sahams) ? Object.keys(data.sahams).length : "未取数"} /{" "}
            {isObject(data.yogas) ? Object.keys(data.yogas).length : "未取数"} /{" "}
            {isObject(data.dasas) ? Object.keys(data.dasas).length : "未取数"}
          </strong>
        </div>
        {isObject(data.yogas) && Array.isArray(data.yogas.catalog) ? (
          <details>
            <summary>Tajaka 瑜伽目录（{data.yogas.catalog.length}）</summary>
            <ul>
              {data.yogas.catalog.map((row: any) => (
                <li key={row.key}>
                  <strong>{valueLabel(row.label)}</strong>：{valueLabel(row.note)}
                </li>
              ))}
            </ul>
          </details>
        ) : null}

      </InfoCard>
      {Array.isArray(data.yogas?.pairwise) && <InfoCard title="年度两曜相位 · Tajaka Yogas">
        <div className="horosa-india-data-list">{data.yogas.pairwise.map((pair: any) =>
          <div className="horosa-india-reference-row" key={`${pair.a}-${pair.b}`} data-testid={`tajaka-pair-${pair.a}-${pair.b}`}>
            <strong>{planetLabel(pair.a)} – {planetLabel(pair.b)}</strong>
            <span className="horosa-india-reference-value"><strong>{valueLabel(pair.aspect)}</strong>
              <small>{pair.applying === true ? '趋近' : pair.applying === false ? '背离' : '方向未取数'} · {pair.withinOrb === true ? '容许度内' : pair.withinOrb === false ? '未入容许度' : '容许度未取数'} · {valueLabel(pair.type)}</small></span>
          </div>)}</div>
        <p className="horosa-india-card-note">趋近与背离按年盘实际逆行状态判定。</p>
      </InfoCard>}
      {(typeof position.ishkavala === 'boolean' || typeof position.induvara === 'boolean' || ['nakta', 'yamaya', 'kamboola'].some(key => Array.isArray(higher[key]) && higher[key].length)) && <InfoCard title="年度格局 · Tajaka Yogas">
        <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="horosa-india-shad-table"><thead><tr><th>格局</th><th>结果</th></tr></thead><tbody>
          {typeof position.ishkavala === 'boolean' && <tr><td>Ishkavala</td><td>财福格 · {position.ishkavala ? '成立' : '未成立'}</td></tr>}
          {typeof position.induvara === 'boolean' && <tr><td>Induvara</td><td>失意格 · {position.induvara ? '成立' : '未成立'}</td></tr>}
          {(['nakta', 'yamaya'] as const).flatMap(key => (Array.isArray(higher[key]) ? higher[key] : []).map((row: any, index: number) => <tr key={`${key}-${index}`}>
            <td>{key === 'nakta' ? 'Nakta 传光' : 'Yamaya 集光'}</td><td>{planetLabel(row.a)}–{planetLabel(row.b)} · 经 {planetLabel(row.via)} 居间助成</td>
          </tr>))}
          {(Array.isArray(higher.kamboola) ? higher.kamboola : []).map((row: any, index: number) => <tr key={`kamboola-${index}`}>
            <td>Kamboola 月助</td><td>{Array.isArray(row.pair) ? row.pair.map(planetLabel).join('–') : '未取数'} · 月与 {planetLabel(row.moonWith)} 成 Ithasala</td>
          </tr>)}
        </tbody></SharedTable>
      </InfoCard>}
      {sahams.length > 0 && <InfoCard title={`Sahams 敏感点（${sahams.length}）`}>
        <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="horosa-india-shad-table"><thead><tr><th>敏感点</th><th>位置</th></tr></thead><tbody>
          {sahams.map(([key, entry]) => { const row = isObject(entry) ? entry : {}; return <tr key={key}><td>{valueLabel(row.label ?? key)}</td><td>{signDegreeLabel(row.sign, row.signLon)}</td></tr>; })}
        </tbody></SharedTable>
      </InfoCard>}
      {harsha.length > 0 && <InfoCard title="Harsha Bala · 年盘喜悦力（满 20）">
        <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="horosa-india-shad-table"><thead><tr><th>星曜</th><th>总分</th><th>来源</th></tr></thead><tbody>
          {harsha.map(([planet, entry]) => { const row = isObject(entry) ? entry : {}; return <tr key={planet}><td>{planetLabel(planet)}</td><td>{fixedLabel(row.total, 1)}</td><td>{Array.isArray(row.sources) ? row.sources.map((source: unknown) => fixedLabel(source, 0)).join(' / ') : '—'}</td></tr>; })}
        </tbody></SharedTable>
      </InfoCard>}
      {pancha.length > 0 && <InfoCard title="Pancha-Vargeeya Bala · 五分量力">
        <SharedTable density="compact" containerProps={{"style":{ overflowX: 'auto' }}} className="horosa-india-shad-table"><thead><tr><th>星曜</th><th>总分</th><th>界</th><th>旺</th><th>宫</th><th>旬</th><th>九</th></tr></thead><tbody>
          {pancha.map(([planet, entry]) => { const row = isObject(entry) ? entry : {}; return <tr key={planet}><td>{planetLabel(planet)}</td><td>{fixedLabel(row.total, 2)}</td>{['hadda', 'uchcha', 'kshetra', 'drekkana', 'navamsa'].map(key => <td key={key}>{fixedLabel(row[key], 1)}</td>)}</tr>; })}
        </tbody></SharedTable>
      </InfoCard>}
      {tripataki.available === true && Array.isArray(tripataki.rows) && <InfoCard title={`Tripataki 宿距三旗 · 年盘月宿 ${valueLabel(tripataki.baseNakIndex)}. ${valueLabel(tripataki.baseNak)}`}>
        <SharedTable density="compact" containerProps={{"style":{ overflowX: 'auto' }}} className="horosa-india-shad-table"><thead><tr><th>星曜</th><th>所在宿</th><th>宿距</th><th>旗</th><th>Tārā</th><th>断</th></tr></thead><tbody>
          {tripataki.rows.map((row: any, index: number) => <tr key={`${row.planet}-${index}`}><td>{planetLabel(row.planet)}</td><td>{valueLabel(row.transitNakIndex)}. <span>{valueLabel(row.transitNak)}</span></td><td>{valueLabel(row.distance)}</td><td>{({ 1: '内旗', 2: '中旗', 3: '外旗' } as Record<number, string>)[row.flag] ?? valueLabel(row.flag)}</td><td>{valueLabel(row.taraLabel)}</td><td>{valueLabel(row.verdict)}</td></tr>)}
        </tbody></SharedTable>
        {tripataki.note && <p className="horosa-india-card-note">{valueLabel(tripataki.note)}</p>}
      </InfoCard>}
      {Array.isArray(dasas.mudda?.sequence) && <InfoCard title="Mudda 年运">
        <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="horosa-india-shad-table"><thead><tr><th>运主</th><th>天数</th><th>出生余额</th></tr></thead><tbody>
          {dasas.mudda.sequence.map((row: any, i: number) => <tr key={`${row.key}-${i}`}><td>{planetLabel(row.key)}</td><td>{valueLabel(row.days)}</td><td>{row.balance == null ? '—' : valueLabel(row.balance)}</td></tr>)}
        </tbody></SharedTable>
      </InfoCard>}
      {Array.isArray(dasas.annualYogini?.sequence) && <InfoCard title="Yoginī 年运">
        <p className="horosa-india-card-note">起 {valueLabel(dasas.annualYogini.startYogini)} · 年基 {valueLabel(dasas.annualYogini.yearBasisDays)} 日</p>
        <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="horosa-india-shad-table"><thead><tr><th>Yoginī</th><th>运主</th><th>天数</th><th>余额</th></tr></thead><tbody>
          {dasas.annualYogini.sequence.map((row: any, i: number) => <tr key={`${row.yogini}-${i}`}><td>{valueLabel(row.yogini)}</td><td>{valueLabel(row.lordCN ?? row.lordKey)}</td><td>{valueLabel(row.days)}</td><td>{row.balance == null ? '—' : valueLabel(row.balance)}</td></tr>)}
        </tbody></SharedTable>
      </InfoCard>}
      {Array.isArray(dasas.patyayini?.order) && <InfoCard title="Patyāyinī 年运">
        <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="horosa-india-shad-table"><thead><tr><th>运主</th><th>天数</th><th>Patyāṁśa</th></tr></thead><tbody>
          {dasas.patyayini.order.map((row: any, i: number) => <tr key={`${row.ref}-${i}`}><td>{row.ref === 'lagna' ? '年命' : planetLabel(row.ref)}</td><td>{valueLabel(row.days)}</td><td>{valueLabel(row.patyamsa)}</td></tr>)}
        </tbody></SharedTable>
      </InfoCard>}
    </div>
  );
}

/* ── 化解 ─────────────────────────────────────────────────────────────── */

export function VedicRemediesPanel({ jyotish }: { jyotish: any }) {
  const data = jyotish?.remedies;
  if (!isObject(data)) {
    return <Unavailable>本次排盘未返回 Remedies 化解原生段。</Unavailable>;
  }
  const recommendations: any[] = Array.isArray(data.recommendations) ? data.recommendations : [];
  const table: any[] = Array.isArray(data.table) ? data.table : [];
  return (
    <div className="horosa-india-stack">
      <InfoCard title="Remedies · 弱曜化解">
        {recommendations.length === 0 ? (
          <Unavailable>本命无落陷或燃烧星曜，未生成宝石/真言建议。</Unavailable>
        ) : (
          <div className="horosa-india-data-list">{recommendations.map((row, index) => <div className="horosa-india-reference-row" key={`${row.planet}-${index}`}>
            <strong>{valueLabel(row.planetCn ?? row.planet)}</strong>
            <span className="horosa-india-reference-value"><strong>{[row.gem, row.metal, row.finger].filter(Boolean).join(' · ') || '未取数'}</strong>
              <small>{row.recommend ? '可佩戴' : row.caution ? '避免佩戴' : '—'} · {valueLabel(row.mantraCount)} 遍 · {valueLabel(row.day)}</small>
              {row.note && <small>{valueLabel(row.note)}</small>}</span>
          </div>)}</div>
        )}
      </InfoCard>
      {table.length > 0 && <InfoCard title="九曜化解全表 · 仅信息">
        <div className="horosa-india-data-list">{table.map((row, i) => <div className="horosa-india-reference-row" key={`${row.planet}-${i}`}>
          <strong>{valueLabel(row.planetCn ?? row.planet)}</strong>
          <span className="horosa-india-reference-value"><strong><span>{valueLabel(row.gem)}</span>{row.gemEn ? `（${row.gemEn}）` : ''}{row.finger ? ` · ${row.finger}` : ''}</strong>
            <small>{[row.metal, row.day, row.mantraCount != null ? `诵 ${row.mantraCount}` : null, Array.isArray(row.deity) && row.deity.length ? `守护 ${row.deity.join(' / ')}` : null, row.grain ? `谷 ${row.grain}` : null, row.goodDeed ? `善行：${row.goodDeed}` : null].filter(Boolean).join(' · ') || '未取数'}</small></span>
        </div>)}</div>
      </InfoCard>}
    </div>
  );
}

/* ── 敌友 ─────────────────────────────────────────────────────────────── */

export function VedicFriendshipPanel({ jyotish }: { jyotish: any }) {
  const data = jyotish?.grahaMaitri;
  if (!isObject(data) || data.available !== true) {
    return <Unavailable>本次排盘未返回 Graha Maitri 敌友原生段。</Unavailable>;
  }
  const matrix: any[] = Array.isArray(data.matrix) ? data.matrix : [];
  return (
    <div className="horosa-india-stack">
      <InfoCard title="Graha Maitri · 自然 / 临时 / 复合关系">
        {matrix.length ? (
          <table className="horosa-india-shad-table">
            <thead>
              <tr>
                <th>行星</th>
                {matrix.map((row) => (
                  <th key={row.planet}>{valueLabel(row.planetLabel)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {matrix.map((row) => (
                <tr key={row.planet}>
                  <td>
                    <strong>{valueLabel(row.planetLabel)}</strong>
                  </td>
                  {row.cells.map((cell: any) => (
                    <td key={`${row.planet}-${cell.planet}`} title={cell.self ? undefined : `自然 ${valueLabel(cell.naturalCn)} · 临时 ${valueLabel(cell.temporalCn)} · 复合 ${valueLabel(cell.compoundCn)}`}>
                      {cell.self ? "—" : valueLabel(cell.compoundCn)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Unavailable>未返回敌友矩阵。</Unavailable>
        )}
      </InfoCard>
      {Array.isArray(data.rasiDrishti) && data.rasiDrishti.length > 0 && <InfoCard title="Jaimini 座相 · Rāśi Dṛṣṭi">
        <div className="horosa-india-data-list">{data.rasiDrishti.map((row: any) => <div className="horosa-india-reference-row" key={row.sign}><strong>{signLabel(row.signLabel ?? row.sign)}</strong><span className="horosa-india-reference-value">{Array.isArray(row.aspectLabels) && row.aspectLabels.length ? row.aspectLabels.join('、') : Array.isArray(row.aspects) ? row.aspects.map(signLabel).join('、') : '—'}</span></div>)}</div>
        {data.rasiDrishti.length === 12 && <details open><summary>星座相位矩阵</summary><div style={{ overflowX: 'auto' }}><table className="horosa-india-shad-table"><thead><tr><th>看方 / 被看</th>{data.rasiDrishti.map((row: any) => <th key={row.sign}>{signLabel(row.signLabel ?? row.sign)}</th>)}</tr></thead><tbody>
          {data.rasiDrishti.map((row: any) => <tr key={row.sign}><th>{signLabel(row.signLabel ?? row.sign)}</th>{data.rasiDrishti.map((target: any) => <td key={target.sign}>{Array.isArray(row.aspects) && row.aspects.includes(target.sign) ? '●' : '—'}</td>)}</tr>)}
        </tbody></table></div></details>}
      </InfoCard>}
      <InfoCard title="双人合婚 · Compatibility">
        <Unavailable>请在「合盘 → 八重合」选择两张星盘查看合婚评分。</Unavailable>
      </InfoCard>
    </div>
  );
}

/* ── 纳迪 ─────────────────────────────────────────────────────────────── */

export function VedicNadiPanel({ jyotish }: { jyotish: any }) {
  const data = jyotish?.nadi;
  if (!isObject(data) || data.available !== true) {
    return (
      <Unavailable>
        {valueLabel(data?.reason || "本次排盘未返回 Nadi 纳迪原生段。")}
      </Unavailable>
    );
  }
  const rows: any[] = Array.isArray(data.d150) ? data.d150 : [];
  return (
    <div className="horosa-india-stack">
      <InfoCard title="Bhrigu Bindu · 业力焦点">
        <div className="horosa-india-row-pills">
          <span className="horosa-india-stat-pill">{lonLabel(data.bhriguBindu?.lon)}</span>
          <span className="horosa-india-stat-pill">
            {signLabel(data.bhriguBindu?.sign)}
          </span>
          <span className="horosa-india-stat-pill">
            宿 {valueLabel(data.bhriguBindu?.nakshatra?.name ?? data.bhriguBindu?.nakshatra)}
          </span>
        </div>
        {data.note && <p className="horosa-india-card-note">{valueLabel(data.note)}</p>}
      </InfoCard>
      <InfoCard title="D150 Nadi Amsa · 纳地盘">
        {rows.length ? (
          <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="horosa-india-shad-table">
            <thead>
              <tr>
                <th>行星</th>
                <th>Nadi 号</th>
                <th>星座</th>
                <th>宫内度</th>
                <th>区间</th>
                <th>专名</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.planet}>
                  <td>
                    <strong>{planetLabel(row.planet)}</strong>
                  </td>
                  <td>{valueLabel(row.nadiamsa)}</td>
                  <td>{signLabel(row.sign)}</td>
                  <td>
                    {typeof row.withinSignDeg === "number"
                      ? `${row.withinSignDeg.toFixed(3)}°`
                      : "—"}
                  </td>
                  <td>
                    {withinSignDegreeLabel(row.startLon)} ~ {withinSignDegreeLabel(row.endLon)}
                  </td>
                  <td>{row.name ? valueLabel(row.name) : '未取数'}</td>
                </tr>
              ))}
            </tbody>
          </SharedTable>
        ) : (
          <Unavailable>未返回 D150 纳地盘。</Unavailable>
        )}
        <p className="horosa-india-card-note">{valueLabel(data.d150Note)}</p>
      </InfoCard>
      <InfoCard title="同座组合 · 互换">
        {Array.isArray(data.combinations) && data.combinations.length ? (
          <ul>
            {data.combinations.map((row: any) => (
              <li key={row.sign}>
                {signLabel(row.sign)}：{Array.isArray(row.planets) ? row.planets.map(planetLabel).join('、') : '—'}
              </li>
            ))}
          </ul>
        ) : (
          <Unavailable>无同座组合。</Unavailable>
        )}
        {Array.isArray(data.exchanges) && data.exchanges.length ? (
          <ul>
            {data.exchanges.map((row: any, index: number) => (
              <li key={index}>
                {planetLabel(row.a)} ⇄ {planetLabel(row.b)}（{signLabel(row.aSign)} /{" "}
                {signLabel(row.bSign)}）
              </li>
            ))}
          </ul>
        ) : null}
        {data.combinationNote && <p className="horosa-india-card-note">{valueLabel(data.combinationNote)}</p>}
      </InfoCard>
      {Array.isArray(data.jupiterProgression?.segments) && <InfoCard title="木星推进时间轴 · Bhrigu 应期">
        <div className="horosa-india-data-list">{data.jupiterProgression.segments.map((segment: any, index: number) => <div className="horosa-india-reference-row" key={`${segment.index}-${index}`}>
          <strong>{signLabel(segment.signLabel ?? segment.sign)}</strong><span className="horosa-india-reference-value"><strong>{valueLabel(segment.startAge)}–{valueLabel(segment.endAge)} 岁</strong>
            <small><span>{segment.startDate && segment.endDate ? `${segment.startDate} ~ ${segment.endDate}` : '—'}</span> · {Array.isArray(segment.natalPlanets) && segment.natalPlanets.length ? segment.natalPlanets.map(planetLabel).join('、') : '—'}</small></span>
        </div>)}</div>
        {data.jupiterProgression.ruleLabel && <p className="horosa-india-card-note">{valueLabel(data.jupiterProgression.ruleLabel)}</p>}
      </InfoCard>}
      {Array.isArray(data.karakas) && <InfoCard title="Nadi Karaka 体系">
        <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="horosa-india-shad-table"><thead><tr><th>星曜</th><th>象征</th></tr></thead><tbody>
          {data.karakas.map((row: any, index: number) => <tr key={`${row.planet}-${index}`}><td>{valueLabel(row.label ?? row.planet)}{row.primary ? ' · 首要' : ''}</td><td>{Array.isArray(row.significations) ? row.significations.join(' · ') : '—'}</td></tr>)}
        </tbody></SharedTable>
      </InfoCard>}
    </div>
  );
}

/* ── 年度原生补算（桌面进程内 / 网页本地 service 同源通道）────────────── */

export function VedicAnnualNativePanel({ chartParams }: { chartParams?: Record<string, any> }) {
  const [state, setState] = useState<{ data: any; error: string; pending: boolean }>({
    data: null,
    error: "",
    pending: false,
  });

  useEffect(() => {
    setState({ data: null, error: "", pending: false });
  }, [chartParams?.date, chartParams?.time]);

  const run = async () => {
    setState({ data: null, error: "", pending: true });
    try {
      const envelope = await invokeUniversalBackendRpc<any>("india/tajaka", {
        ...(chartParams ?? {}),
      });
      const data = envelope?.Result;
      if (envelope?.ResultCode !== 0 || !isObject(data)) {
        setState({
          data: null,
          error: "取数失败：原生端点 india/tajaka 未返回可校验年盘结构。",
          pending: false,
        });
        return;
      }
      setState({ data, error: "", pending: false });
    } catch (error) {
      setState({
        data: null,
        error: `取数失败：原生端点 india/tajaka 调用失败——${
          error instanceof Error ? error.message : String(error)
        }`,
        pending: false,
      });
    }
  };

  return (
    <div className="horosa-india-stack">
      <InfoCard title="年度 Tajaka 原生重算">
        <ShadcnButton unstyled
          type="button"
          className="horosa-india-split-button"
          disabled={state.pending}
          onClick={() => void run()}
        >
          <strong>{state.pending ? "计算中…" : "重新计算年度年盘"}</strong>
          <span>经 Rust india/tajaka 通道（桌面进程内 / 网页本地 service）</span>
        </ShadcnButton>
        {state.error ? <Unavailable>{state.error}</Unavailable> : null}
        {state.data ? (
          <pre>{JSON.stringify(state.data, null, 2)}</pre>
        ) : null}
      </InfoCard>
    </div>
  );
}
