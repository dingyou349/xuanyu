import { Table as SharedTable } from "@/components/ui/table";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { Button as ShadcnButton } from "@/components/ui/button";
import {useMemo,useState} from "react";
import {
  originalProfection,
  originalDerivedHouses,
  originalKlimata,
  originalEminence,
  originalThemaMundi,
  originalHellenisticLots,
  type ProfectionStart,
  type ProfectionGrain,
  OBLIQUITY,
} from "./astroClassicalDerivedOriginal";
import {CLASSICAL_CN,SIGNS} from "./astroClassicalTimeLordsOriginal";
import {AstroDoubleWheel} from "./components/AstroDoubleWheel";
import {invokeAstroPredictiveNative} from "./astroPredictiveNativeRpc";
import {buildVerifiedAstroRadix} from "../renderers/astro/astroOriginalRadixParams";
import type {DirectionChartLike} from "./directionTypes";

export {AstroPlanetaryAgesOriginalPanel} from "./AstroPlanetaryAgesOriginalPanel";

export {AstroKeypointsOriginalPanel} from "./AstroKeypointsOriginalPanel";

export {AstroProfectionOriginalPanel} from "./AstroProfectionOriginalPanel";

export function AstroDerivedHousesOriginalPanel({ chart }: { chart?: DirectionChartLike }) {
  const [base, setBase] = useState(1);
  const data = useMemo(() => originalDerivedHouses(chart, base), [chart, base]);

  const PRESETS = [
    { b: 1, label: "本命 (命1)" },
    { b: 4, label: "父母 (田4)" },
    { b: 5, label: "子女 (子5)" },
    { b: 7, label: "伴侣 (夫7)" },
    { b: 10, label: "事业 (官10)" },
  ];

  return (
    <section aria-label="派生宫转宫" className="technique-sub-panel">
      <div className="sub-panel-banner">
        <h3>派生宫 · 转宫 Derived Houses</h3>
        <p>以任意原宫为第 1 宫重派十二宫话题（如以田宅第 4 宫为命盘，推求父母相关课题）。严禁静态伪造。</p>
      </div>
      <div className="xuanyu-pd-toolbar" style={{ marginBottom: 12, flexWrap: "wrap", gap: 8 }}>
        <div className="pd-tool-group">
          <span className="pd-label">基准宫位</span>
          <ShadcnNativeSelect unstyled
            aria-label="转宫基准宫位"
            className="pd-select"
            value={base}
            onChange={(e) => setBase(Number(e.target.value))}
          >
            {Array.from({ length: 12 }, (_, i) => i + 1).map((h) => (
              <option key={h} value={h}>以第 {h} 宫为命宫</option>
            ))}
          </ShadcnNativeSelect>
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
          {PRESETS.map((pr) => (
            <ShadcnButton unstyled
              key={pr.b}
              type="button"
              className={`pd-preset-btn ${base === pr.b ? "active" : ""}`}
              aria-current={base === pr.b ? "true" : undefined}
              onClick={() => setBase(pr.b)}
              style={{
                fontSize: 12,
                padding: "3px 10px",
                borderRadius: 5,
                border: `1px solid ${base === pr.b ? "var(--xy-accent)" : "var(--xy-border, rgba(255,255,255,0.15))"}`,
                background: base === pr.b ? "var(--xy-accent-soft)" : "transparent",
                color: base === pr.b ? "var(--xy-accent)" : "inherit",
                cursor: "pointer",
              }}
            >
              {pr.label}
            </ShadcnButton>
          ))}
        </div>
      </div>
      {!data ? (
        <p role="status">缺少真实本命盘宫位或星体数据，派生宫转宫无从起算。</p>
      ) : (
        <>
          <p style={{ fontSize: 12, margin: "6px 0 12px", color: "var(--xy-text-secondary)" }}>
            以原第 <strong>{data.base}</strong> 宫为第 1 宫派生十二宫话题。
            {!data.isWhole && " ※ 当前非整宫制，转宫为整宫制技法，结果仅供话题参考。"}
          </p>
          
            <SharedTable density="compact" containerProps={{"className":"desktop-table-container"}} className="xuanyu-pd-pixel-table">
              <thead>
                <tr>
                  <th>派生宫</th>
                  <th>原宫</th>
                  <th>落入星座</th>
                  <th>宫内星体</th>
                  <th>宫主星</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((r, idx) => {
                  const sCap = r.sign ? (r.sign.charAt(0).toUpperCase() + r.sign.slice(1).toLowerCase()) : "";
                  const rCap = r.ruler ? (r.ruler.charAt(0).toUpperCase() + r.ruler.slice(1).toLowerCase()) : "";
                  return (
                    <tr key={r.k} className={idx % 2 === 1 ? "odd-row" : ""}>
                      <th>第 {r.k} 宫 · {r.topic}</th>
                      <td>第 {r.origin} 宫</td>
                      <td>{sCap ? (CLASSICAL_CN[sCap] || sCap) : "—"}</td>
                      <td>
                        {r.planets && r.planets.length
                          ? r.planets.map((p) => {
                              const pCap = p.charAt(0).toUpperCase() + p.slice(1).toLowerCase();
                              return CLASSICAL_CN[pCap] || p;
                            }).join("、")
                          : "—"}
                      </td>
                      <td>{rCap ? (CLASSICAL_CN[rCap] || rCap) : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </SharedTable>
          
        </>
      )}
    </section>
  );
}

export function AstroKlimataOriginalPanel({ chart }: { chart?: DirectionChartLike }) {
  const data = useMemo(() => originalKlimata(chart), [chart]);

  return (
    <section aria-label="七气候带与斜升时间" className="technique-sub-panel">
      <div className="sub-panel-banner">
        <h3>七气候带 · 斜升时间 Klimata</h3>
        <p>古代希腊化占星依可居住世界的七大标志纬线划分气候区；按黄赤交角 ε≈{OBLIQUITY}° 闭式解析当前地理纬度十二星座上升时度（总和恒为 360 时度）。</p>
      </div>
      {!data ? (
        <p role="status">缺少真实出生地理纬度，无法定带与求取斜升时度。</p>
      ) : (
        <>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 12 }}>
            <div style={{ padding: "10px 14px", background: "var(--xy-surface-raised, rgba(16,24,38,0.75))", borderRadius: 8, border: "1px solid var(--xy-border, rgba(255,255,255,0.1))", flex: "1 1 200px" }}>
              <div style={{ fontSize: 11, color: "var(--xy-text-muted)" }}>本命出生纬度</div>
              <div style={{ fontSize: 18, fontWeight: 700, color: "var(--xy-accent)" }}>
                {Math.abs(data.latDeg).toFixed(2)}° {data.latDeg < 0 ? "S" : "N"}
              </div>
            </div>
            <div style={{ padding: "10px 14px", background: "var(--xy-surface-raised, rgba(16,24,38,0.75))", borderRadius: 8, border: "1px solid var(--xy-border, rgba(255,255,255,0.1))", flex: "1 1 200px" }}>
              <div style={{ fontSize: 11, color: "var(--xy-text-muted)" }}>归入古代气候带</div>
              <div style={{ fontSize: 18, fontWeight: 700, color: "var(--xy-text)" }}>
                第 {data.currentBand?.n} 带 · {data.currentBand?.cityCn}
              </div>
              <div style={{ fontSize: 11, color: "var(--xy-text-secondary)" }}>
                最长白昼：{data.currentBand?.longestDay} 小时 · 半圆上升时度：{data.currentBand?.valens}
              </div>
            </div>
          </div>

          <h4 style={{ margin: "16px 0 8px", fontSize: 13, color: "var(--xy-accent)" }}>七气候带基准表</h4>
          
            <SharedTable density="compact" containerProps={{"className":"desktop-table-container"}} className="xuanyu-pd-pixel-table">
              <thead>
                <tr>
                  <th>气候带</th>
                  <th>标志城市</th>
                  <th>纬度</th>
                  <th>最长白昼</th>
                  <th>半圆上升时度</th>
                </tr>
              </thead>
              <tbody>
                {data.bands.map((b) => (
                  <tr key={b.n} style={b.isCurrent ? { background: "var(--xy-accent-soft)" } : undefined}>
                    <th>{b.isCurrent ? <span style={{ color: "var(--xy-accent)" }}>✦ 第 {b.n} 带</span> : `第 ${b.n} 带`}</th>
                    <td>{b.cityCn} <small style={{ color: "var(--xy-text-muted)" }}>({b.cityEn})</small></td>
                    <td>{b.latStr} ({b.lat}°)</td>
                    <td>{b.longestDay} 小时</td>
                    <td>{b.valens}</td>
                  </tr>
                ))}
              </tbody>
            </SharedTable>
          

          <h4 style={{ margin: "20px 0 8px", fontSize: 13, color: "var(--xy-accent)" }}>当前地理纬度 · 十二星座斜升时度</h4>
          
            <SharedTable density="compact" containerProps={{"className":"desktop-table-container"}} className="xuanyu-pd-pixel-table">
              <thead>
                <tr>
                  <th>星座</th>
                  <th>上升时度 (°)</th>
                  <th>折合恒星时 (h)</th>
                </tr>
              </thead>
              <tbody>
                {data.obliqueAscensions.map((r, idx) => (
                  <tr key={r.idx} className={idx % 2 === 1 ? "odd-row" : ""}>
                    <th>{r.signCn} ({r.signEn})</th>
                    <td><strong className="gold-text">{r.ascDeg.toFixed(2)}°</strong></td>
                    <td>{r.siderealHour.toFixed(2)} h</td>
                  </tr>
                ))}
              </tbody>
            </SharedTable>
          
        </>
      )}
    </section>
  );
}

export function AstroEminenceOriginalPanel({ chart }: { chart?: DirectionChartLike }) {
  const data = useMemo(() => originalEminence(chart), [chart]);

  return (
    <section aria-label="显赫格局计分" className="technique-sub-panel">
      <div className="sub-panel-banner">
        <h3>显赫格局 · Eminence</h3>
        <p>希腊化古典格局显赫程度评测；结合两光落位、福点及主星、持矛护卫、盘主及四显赫点五重指标综合计分。</p>
      </div>
      {!data ? (
        <p role="status">缺少真实本命盘太阳、月亮或主要星体，无法评估显赫程度。</p>
      ) : (
        <>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 12 }}>
            <div style={{ padding: "10px 14px", background: "var(--xy-surface-raised, rgba(16,24,38,0.75))", borderRadius: 8, border: "1px solid var(--xy-border, rgba(255,255,255,0.1))", flex: "1 1 200px" }}>
              <div style={{ fontSize: 11, color: "var(--xy-text-muted)" }}>盘面区分与区间光体</div>
              <div style={{ fontSize: 16, fontWeight: 700, color: "var(--xy-text)" }}>
                {data.isDay ? "昼生盘 (区间光体：太阳 ☉)" : "夜生盘 (区间光体：月亮 ☽)"}
              </div>
            </div>
            <div style={{ padding: "10px 14px", background: "var(--xy-surface-raised, rgba(16,24,38,0.75))", borderRadius: 8, border: "1px solid var(--xy-border, rgba(255,255,255,0.1))", flex: "1 1 200px" }}>
              <div style={{ fontSize: 11, color: "var(--xy-text-muted)" }}>综合显赫总分</div>
              <div style={{ fontSize: 20, fontWeight: 700, color: data.levelColor }}>
                {data.total} / 10 · {data.level}
              </div>
            </div>
          </div>

          
            <SharedTable density="compact" containerProps={{"className":"desktop-table-container"}} className="xuanyu-pd-pixel-table">
              <thead>
                <tr>
                  <th>评定指标</th>
                  <th>满足要素</th>
                  <th>计分</th>
                </tr>
              </thead>
              <tbody>
                {(data.rows as Array<{ key: string; name: string; almuten?: string; factors: string; score: number }>).map((r, idx) => (
                  <tr key={r.key} className={idx % 2 === 1 ? "odd-row" : ""}>
                    <th>{r.name} {r.almuten && `(${CLASSICAL_CN[r.almuten] || r.almuten})`}</th>
                    <td>{r.factors}</td>
                    <td><strong className="gold-text">{r.score}</strong> / 2</td>
                  </tr>
                ))}
              </tbody>
            </SharedTable>
          

          {data.note && (
            <p style={{ fontSize: 12, margin: "8px 0", color: "var(--xy-accent)" }}>
              {data.note}
            </p>
          )}

          {data.predominator && data.predominator.ok && (
            <div style={{ marginTop: 12, padding: "10px 14px", background: "var(--xy-surface-raised, rgba(16,24,38,0.5))", borderRadius: 8, border: "1px solid var(--xy-border, rgba(255,255,255,0.1))" }}>
              <h5 style={{ margin: "0 0 6px", fontSize: 12, color: "var(--xy-accent)" }}>主宰光体分析 (Predominator)</h5>
              <p style={{ margin: 0, fontSize: 12, color: "var(--xy-text-secondary)" }}>
                主宰光体：<strong>{CLASSICAL_CN[data.predominator.winner] || data.predominator.winner}</strong>（日 {data.predominator.sunScore} 分 / 月 {data.predominator.moonScore} 分）；
                主宰星：<strong>{CLASSICAL_CN[data.predominator.master] || data.predominator.master}</strong>（{data.predominator.method === "bound" ? "界主派" : "庙主派"}）。
              </p>
            </div>
          )}
        </>
      )}
    </section>
  );
}

export function AstroThemaMundiOriginalPanel() {
  const data = useMemo(() => originalThemaMundi(), []);

  return (
    <section aria-label="世界范式盘" className="technique-sub-panel">
      <div className="sub-panel-banner">
        <h3>世界范式盘 · Thema Mundi</h3>
        <p>希腊化占星宇宙范式盘：上升巨蟹 15°，七政各居本垣中点 15°；展示尊贵、相位与宫位吉凶的第一性原理。</p>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 10, margin: "12px 0" }}>
        {(data.positions as Array<{ planetEn: string; signIndex: number }>).map((p) => (
          <div key={p.planetEn} style={{ padding: "8px 12px", background: "var(--xy-surface-raised, rgba(16,24,38,0.75))", borderRadius: 8, border: "1px solid var(--xy-border, rgba(255,255,255,0.1))" }}>
            <div style={{ fontSize: 11, color: "var(--xy-text-muted)" }}>{p.planetEn}</div>
            <div style={{ fontSize: 15, fontWeight: 700, color: "var(--xy-accent)" }}>
              {CLASSICAL_CN[p.planetEn] || p.planetEn}
            </div>
            <div style={{ fontSize: 12, color: "var(--xy-text-secondary)" }}>
              本垣落座：{SIGNS[p.signIndex]} 15.00°
            </div>
          </div>
        ))}
      </div>
      <div style={{ marginTop: 12, padding: "12px 16px", background: "var(--xy-surface-raised, rgba(16,24,38,0.5))", borderRadius: 8, border: "1px solid var(--xy-border, rgba(255,255,255,0.1))" }}>
        <h5 style={{ margin: "0 0 8px", fontSize: 13, color: "var(--xy-accent)" }}>古典占星第一性原理</h5>
        <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12, lineHeight: 1.8, color: "var(--xy-text-secondary)" }}>
          {data.bullets.map((b: string, i: number) => (
            <li key={i}>{b}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function AstroHellenisticLotsOriginalPanel({ chart }: { chart?: DirectionChartLike }) {
  const data = useMemo(() => originalHellenisticLots(chart), [chart]);

  return (
    <section aria-label="希腊虚点与阿拉伯点" className="technique-sub-panel">
      <div className="sub-panel-banner">
        <h3>希腊虚点与阿拉伯点 · Hellenistic &amp; Arabic Lots</h3>
        <p>基于真实本命盘上升及日月七政经度，严格执行保卢斯与瓦伦斯昼夜反转法则推导，绝不填充固定假点。</p>
      </div>
      {!data ? (
        <p role="status">缺少真实本命盘上升点或日月经度，无法求取古典阿拉伯虚点。</p>
      ) : (
        <>
          <p style={{ fontSize: 12, margin: "6px 0 12px", color: "var(--xy-text-secondary)" }}>
            区分判定：<strong>{data.isDiurnal ? "昼生盘 (Diurnal)" : "夜生盘 (Nocturnal)"}</strong> · 上升黄经：<strong>{data.ascLon.toFixed(2)}°</strong>
          </p>
          
            <SharedTable density="compact" containerProps={{"className":"desktop-table-container"}} className="xuanyu-pd-pixel-table">
              <thead>
                <tr>
                  <th>虚点名称</th>
                  <th>符号</th>
                  <th>黄经度数</th>
                  <th>落入星座</th>
                  <th>整宫位</th>
                  <th>界主星</th>
                </tr>
              </thead>
              <tbody>
                {data.lots.map((lot, idx) => (
                  <tr key={lot.id} className={idx % 2 === 1 ? "odd-row" : ""}>
                    <th>{lot.nameCn} <small style={{ color: "var(--xy-text-muted)" }}>({lot.id})</small></th>
                    <td><span className="gold-text" style={{ fontSize: 15 }} >{lot.symbol}</span></td>
                    <td><strong>{lot.lon.toFixed(2)}°</strong></td>
                    <td>{CLASSICAL_CN[lot.sign] || lot.sign} {lot.signlon.toFixed(2)}°</td>
                    <td>第 {lot.house} 宫</td>
                    <td>{lot.termRuler}</td>
                  </tr>
                ))}
              </tbody>
            </SharedTable>
          
        </>
      )}
    </section>
  );
}


