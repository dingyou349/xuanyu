import { Table as SharedTable } from "@/components/ui/table";
import type { ReactNode } from "react";
import {
  BABYLON_COLORS,
  EAE,
  FOUR_LANDS,
  GOAL_YEAR,
  HEMEROLOGY,
  LUNAR_SIX,
  MONTHS,
  NOTES,
  SAROS,
  landOfMonth,
} from "../../platform/babylon";
import {
  PLANET_COLOR,
  cellStyle,
  noteStyle,
  paneStyle,
  type BabylonFourLandItem,
  type BabylonGoalYearItem,
  type BabylonHoroscopeData,
  type BabylonMonthItem,
} from "./babylonTypes";
import { BabylonDetails, Block, Caveat } from "./BabylonSharedParts";

interface EaeSegment {
  god: string;
  tablets: string;
  content: string;
  caveat?: string;
}

interface EaeExample {
  type: string;
  text: string;
}

interface BabylonColorItem {
  color: string;
  planet: string;
  meaning: string;
  caveat?: boolean;
}

interface EaePlanetOmen {
  cn: string;
  theme: string;
}

interface LunarSixItem {
  key: string;
  cune: string;
  phase: string;
  def: string;
}

export function EaeTab({
  bab, referenceLayout, schemePanel,
}: {
  bab: BabylonHoroscopeData | null;
  referenceLayout: boolean;
  schemePanel: ReactNode;
}) {
  const birthLand = bab ? (landOfMonth(Math.floor(bab.babylonianDate.month.n)) as BabylonFourLandItem | null) : null;
  const angles: Record<string, number> = { 北: -90, 东: 0, 南: 90, 西: 180 };
  const C = 240, R = 168;
  const fourLands = FOUR_LANDS as BabylonFourLandItem[];
  const segments = EAE.segments as EaeSegment[];
  const examples = EAE.examples as EaeExample[];
  const colors = BABYLON_COLORS as BabylonColorItem[];
  const planetOmens = EAE.planetOmens as EaePlanetOmen[];

  return (
    <section className={referenceLayout ? "babylon-product-layout" : undefined} style={referenceLayout ? undefined : paneStyle} aria-label="巴比伦天象预兆">
      <div className={referenceLayout ? "babylon-product-content" : undefined} style={referenceLayout ? paneStyle : undefined}>
        <svg role="img" aria-label="四国月食地理" viewBox="0 0 480 480" style={{ width: "100%", maxWidth: 480, margin: "auto", color: "inherit" }}>
          <circle cx={C} cy={C} r={R} fill="rgba(182,147,74,.05)" stroke="rgba(122,94,48,.35)" />
          <circle cx={C} cy={C} r={R * 0.42} fill="none" stroke="rgba(122,94,48,.3)" strokeDasharray="4,3" />
          <text x={C} y={C + 4} textAnchor="middle" fontSize="11" fill="currentColor">月面四象限</text>
          {fourLands.map((l) => {
            const a = angles[l.dir] * Math.PI / 180, x = C + Math.cos(a) * R * 0.7, y = C + Math.sin(a) * R * 0.7;
            const hl = Boolean(birthLand && birthLand.land === l.land);
            return (
              <g key={l.dir}>
                <line x1={C + Math.cos(a) * R * 0.42} y1={C + Math.sin(a) * R * 0.42} x2={C + Math.cos(a) * R} y2={C + Math.sin(a) * R} stroke={hl ? "var(--xy-gold)" : "rgba(122,94,48,.3)"} strokeWidth={hl ? 1.6 : 0.8} />
                <text x={x} y={y - 6} textAnchor="middle" fontSize="13" fill={hl ? "var(--xy-gold)" : "currentColor"} fontWeight={hl ? 700 : 600}>{l.land.split("(")[0]}</text>
                <text x={x} y={y + 11} textAnchor="middle" fontSize="11" fill="currentColor" opacity=".78">{l.dir}方 · {l.wind}</text>
                <text x={x} y={y + 25} textAnchor="middle" fontSize="11" fill="currentColor" opacity=".68">主 {l.months.join("/")} 月</text>
                <text x={C + Math.cos(a) * (R + 22)} y={C + Math.sin(a) * (R + 22) + 4} textAnchor="middle" fontSize="12" fill="currentColor" opacity=".65">{l.dir}</text>
              </g>
            );
          })}
          {birthLand && bab && <text x={C} y={26} textAnchor="middle" fontSize="11" fill="var(--xy-gold)">本盘生月（{Math.floor(bab.babylonianDate.month.n)} 月）所主：{birthLand.land}</text>}
          <text x={C} y={448} textAnchor="middle" fontSize="11" fill="currentColor">食时变暗之象限 → 该国之灾；全食 → 普世之灾</text>
          <text x={C} y={464} textAnchor="middle" fontSize="11" fill="currentColor">二元律：右=吉·左=凶；明=吉·暗=凶</text>
        </svg>
        {!birthLand && <div style={noteStyle}>出生月所主之国：暂无数据（缺少出生历日）。</div>}
        <Block title="解读机制"><div>{EAE.mechanism}</div><Caveat>{EAE.ritual}</Caveat></Block>
      </div>
      <BabylonDetails className={referenceLayout ? "babylon-product-settings" : undefined} style={referenceLayout ? undefined : { display: "grid", gap: 10 }}>
        {referenceLayout && schemePanel}
        <Block title="大预兆系列 · 四神分段">
          <SharedTable density="compact" containerProps={{ role: "region", tabIndex: 0, "aria-label": "数据表，可横向滚动" }}>
            <thead><tr style={{ opacity: 0.65 }}><th style={cellStyle}>段</th><th style={cellStyle}>泥板</th><th style={cellStyle}>内容</th></tr></thead>
            <tbody>{segments.map((s, i) => (
              <tr key={i}><td style={cellStyle}>{s.god}</td><td style={cellStyle}>{s.tablets}</td><td style={cellStyle}>{s.content}{s.caveat ? `（${s.caveat}）` : ""}</td></tr>
            ))}</tbody>
          </SharedTable>
          <Caveat>{EAE.scale}</Caveat>
        </Block>
        <Block title="代表条文（逐字/权威转写）">
          {examples.map((e, i) => (
            <div key={i} style={{ marginBottom: 4 }}>
              <span style={{ padding: "1px 6px", borderRadius: 6, background: "rgba(148,163,184,.2)", fontSize: 11.5 }}>{e.type}</span>
              <div style={{ fontStyle: "italic", fontSize: 12.5, marginTop: 2 }}>{e.text}</div>
            </div>
          ))}
          <Caveat>{EAE.exampleCaveat}</Caveat>
        </Block>
        <Block title="颜色象征">
          {colors.map((c, i) => <div key={i}>· {c.color} — {c.planet}：{c.meaning}{c.caveat ? "（各条不一）" : ""}</div>)}
        </Block>
        <Block title="行星预兆主题">
          {planetOmens.map((p, i) => <div key={i}>· <b>{p.cn}</b>：{p.theme}</div>)}
          <Caveat>{EAE.verbs} 二元属性（右/左、明/暗、日期、象限）+ 四国地理叠加得出所指之国与时机。{NOTES.fourLands}</Caveat>
        </Block>
      </BabylonDetails>
    </section>
  );
}

export function AlmanacTab({
  bab, referenceLayout, schemePanel, skyCards,
}: {
  bab: BabylonHoroscopeData | null;
  referenceLayout: boolean;
  schemePanel: ReactNode;
  skyCards: ReactNode;
}) {
  const W = 640, H = 380, axisY = H - 56;
  const x = (back: number) => 36 + (1 - back / 90) * (W - 90);
  const year = bab?.babylonianDate.seYear;
  const goalYear = GOAL_YEAR as BabylonGoalYearItem[];
  const lunarSix = LUNAR_SIX as LunarSixItem[];

  return (
    <section className={referenceLayout ? "babylon-product-layout" : undefined} style={referenceLayout ? undefined : paneStyle} aria-label="巴比伦年历预测">
      <div className={referenceLayout ? "babylon-product-content" : undefined} style={referenceLayout ? { ...paneStyle, alignItems: "center" } : undefined}>
        <svg role="img" aria-label="目标年取数图" viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", maxWidth: 640, margin: "auto" }}>
          <line x1={30} y1={axisY} x2={W - 24} y2={axisY} stroke="rgba(122,94,48,.4)" />
          {[0, 18, 46, 59, 71, 79, 83].map(back => (
            <g key={back}>
              <line x1={x(back)} y1={axisY - 3} x2={x(back)} y2={axisY + 3} stroke="currentColor" />
              <text x={x(back)} y={axisY + 15} textAnchor="middle" fontSize="11" fill="currentColor">{back === 0 ? `目标年 ${year ?? "暂无数据"}` : `−${back}`}</text>
            </g>
          ))}
          {goalYear.map((g, gi) => g.periods.map((p, pi) => {
            const y = 34 + gi * 40, color = PLANET_COLOR[g.planet] || "var(--xy-text-secondary)";
            return (
              <g key={`${g.planet}-${pi}`}>
                <path d={`M${x(p)},${y + 12} C ${x(p)},${axisY - 60} ${x(0)},${y + 40} ${x(0)},${axisY - 6}`} fill="none" stroke={color} strokeWidth="1.3" opacity=".65" strokeDasharray={pi ? "4,3" : undefined} />
                <circle cx={x(p)} cy={y + 12} r="3" fill={color} />
                <text x={x(p)} y={y + 6} textAnchor="middle" fontSize="11" fontWeight="600" fill={color}>{g.cn} −{p}</text>
              </g>
            );
          }))}
          <circle cx={x(0)} cy={axisY - 6} r="4.5" fill="var(--xy-gold)" />
          <text x={x(0)} y={40} textAnchor="middle" fontSize="11.5" fontWeight="700" fill="var(--xy-gold)">Y（预测年）</text>
          <text x={W / 2} y={H - 26} textAnchor="middle" fontSize="11" fill="currentColor">自 Y−周期 年的观测档案取各天体现象与位置 → 施小修正 → 汇为来年逐月预测摘要</text>
          <text x={W / 2} y={H - 10} textAnchor="middle" fontSize="11" fill="currentColor" opacity=".7">观测记录（逐夜）→ 目标年文本（按周期取数）→ 年历（按宫）/距星年历（相对距星）</text>
        </svg>
      </div>
      <BabylonDetails className={referenceLayout ? "babylon-product-settings" : undefined} style={referenceLayout ? undefined : { display: "grid", gap: 10 }}>
        {referenceLayout && schemePanel}
        {skyCards}
        <Block title="目标年周期表">
          <SharedTable density="compact" containerProps={{ role: "region", tabIndex: 0, "aria-label": "数据表，可横向滚动" }}>
            <thead><tr style={{ opacity: 0.65 }}><th style={cellStyle}>天体</th><th style={cellStyle}>周期(年)</th><th style={cellStyle}>±1 日精度</th><th style={cellStyle}>备注</th></tr></thead>
            <tbody>{goalYear.map((g) => (
              <tr key={g.planet}><td style={cellStyle}>{g.cn}</td><td style={cellStyle}>{(g.periods || []).join(" / ")}</td><td style={cellStyle}>{g.accuracy || "—"}</td><td style={cellStyle}>{g.note}</td></tr>
            ))}</tbody>
          </SharedTable>
        </Block>
        {bab ? (
          <Block title={`本盘目标年取数（S.E.${bab.babylonianDate.seYear}）`}>
            {goalYear.map((g) => (
              <div key={g.planet}>· {g.cn} ← S.E.{(g.periods || []).map((p) => bab.babylonianDate.seYear - p).join(" 与 S.E.")} 年之档案</div>
            ))}
          </Block>
        ) : <div style={noteStyle}>本盘目标年推算：暂无数据（缺少出生历日）。</div>}
        <Block title="Lunar Six（朔望六时距，单位 UŠ）">
          {lunarSix.map((l) => <div key={l.key}>· <b>{l.cune}</b>（{l.phase}）：{l.def}</div>)}
          <Caveat>{NOTES.lunarSix}</Caveat>
        </Block>
        <Block title="月与食（Saros）">
          <div>月之目标年周期 = 18 年 = 223 朔望月 = 1 Saros；{SAROS.days}。</div>
          <Caveat>{SAROS.exeligmos}。年历尚记录：各行星所在宫与入宫日期、现象日期、月食、二分二至（图式）、天狼星——「含编制个人星盘所需全部信息」。</Caveat>
        </Block>
      </BabylonDetails>
    </section>
  );
}

export function HemerologyTab({
  bab, referenceLayout, schemePanel,
}: {
  bab: BabylonHoroscopeData | null;
  referenceLayout: boolean;
  schemePanel: ReactNode;
}) {
  const day = bab ? bab.babylonianDate.day : null;
  const monthLen = bab ? bab.monthLen : 30;
  const monthsList = MONTHS as BabylonMonthItem[];
  const examples = EAE.examples as EaeExample[];

  return (
    <section className={referenceLayout ? "babylon-product-layout" : undefined} style={referenceLayout ? undefined : paneStyle} aria-label="巴比伦吉日历">
      <div className={referenceLayout ? "babylon-product-content" : undefined} style={referenceLayout ? paneStyle : undefined}>
        <div style={{ fontSize: 12.5, fontWeight: 600, textAlign: "center" }}>
          {bab ? `出生月：${bab.babylonianDate.month.akk}（${bab.babylonianDate.month.cn}）· ${monthLen} 日` : "月历（30 日图式）"}
        </div>
        <div style={{ ...noteStyle, textAlign: "center" }}>月始于日落后新月牙首见；日始于日落；昼夜各三更。</div>
        <div aria-label="出生月历" className="babylon-month-grid" style={{ display: "grid", gridTemplateColumns: "repeat(6,minmax(0,1fr))", gap: 6 }}>
          {Array.from({ length: 30 }, (_, i) => {
            const d = i + 1;
            const isBirth = day === d;
            const beyond = d === 30 && monthLen === 29;
            return (
              <div key={d} style={{
                padding: "6px 4px", borderRadius: 8, textAlign: "center", fontSize: 12,
                opacity: beyond ? 0.35 : 1,
                border: isBirth ? "1.5px solid var(--xy-gold)" : "1px solid rgba(128,128,128,.25)",
                background: isBirth ? "var(--xy-accent-soft)" : "transparent",
              }}>
                <div style={{ fontWeight: isBirth ? 700 : 400 }}>{d}</div>
                {d === 14 ? <div className="text-[11px] text-xy-gold">理想满月</div> : null}
                {d === 13 || d === 15 || d === 16 ? <div className="text-[11px] text-xy-danger">满月落此凶</div> : null}
                {isBirth ? <div className="text-[11px] text-xy-gold">出生日</div> : null}
                {beyond ? <div className="text-[11px] opacity-70">该月缺</div> : null}
              </div>
            );
          })}
        </div>
        <Block title="十二月序">
          <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
            {monthsList.map((m) => (
              <span key={m.n} style={{ padding: "1px 7px", borderRadius: 6, background: "rgba(148,163,184,.16)", fontSize: 11.5, fontWeight: bab && Math.floor(bab.babylonianDate.month.n) === m.n ? 700 : 400 }}>
                {m.n}·{m.akk}
              </span>
            ))}
          </div>
          <Caveat>19 年 7 闰：周期第 3,6,8,11,14,17,19 年；第 17 年闰六月，其余闰十二月。</Caveat>
        </Block>
      </div>
      <BabylonDetails className={referenceLayout ? "babylon-product-settings" : undefined} style={referenceLayout ? undefined : { display: "grid", gap: 10 }}>
        {referenceLayout && schemePanel}
        <Block title="月宜忌汇编（「他拆毁、他建造」）"><div>{HEMEROLOGY.iqqurIpus}</div></Block>
        <Block title="逐日吉凶历">
          <div>{HEMEROLOGY.babylonianAlmanac}</div>
          <Caveat>{HEMEROLOGY.caveat}</Caveat>
        </Block>
        <Block title="诞生月吉凶（诞生预兆链）">
          {examples.filter((e) => String(e.type || "").indexOf("满月") >= 0).map((e, i) => <div key={i}>· {e.text}</div>)}
          <div>· 「生于某月」之吉凶底料出自月宜忌传统；个人星盘之后件（其寿将长/将有子嗣）与之同源。</div>
        </Block>
        <Block title="医疗吉日链"><div>{HEMEROLOGY.links}</div></Block>
      </BabylonDetails>
    </section>
  );
}
