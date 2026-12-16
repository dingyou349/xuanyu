import { Table as SharedTable } from "@/components/ui/table";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  BABYLON_SIGNS,
  BABYLON_ZIQPU,
  BABYLON_ZIQPU_MULAPIN,
  HEMEROLOGY,
  MICROZODIAC_EXTRA,
  MONTHS,
  MULAPIN,
  NOTES,
  babylonSign,
  buildMicroGrid,
  dodeca12,
  kalendertextD,
  kalendertextK,
  lonToSchematicDate,
  lonToSignDeg,
  microSegment,
  sexFormat,
} from "../../platform/babylon";
import { FieldSelect } from "../../components/shared/FieldSelect";
import {
  CONTROL_STYLE,
  PLANET_CN,
  cellStyle,
  fmtLonOut,
  noteStyle,
  paneStyle,
  type BabylonMonthItem,
  type BabylonResolvedOptions,
  type BabylonSignItem,
  type BabylonZiqpuItem,
} from "./babylonTypes";
import { BabylonDetails, Block, Caveat } from "./BabylonSharedParts";

interface HeliacalRow {
  month: number;
  day: number;
  stars: string;
  water?: string;
}

interface VisibilityRow {
  planet: string;
  cn: string;
  visible: string;
  invisible: string;
}

interface MicroGridCell {
  S: number;
  k: number;
  microSign: number;
}

const MICRO_GRID = buildMicroGrid() as MicroGridCell[];

function BabylonPaths() {
  const W = 640, H = 420;
  const bands = [
    { key: "enlil", y: 30, h: 130, fill: "rgba(79,111,156,.12)", data: MULAPIN.paths.enlil },
    { key: "anu", y: 165, h: 120, fill: "rgba(154,106,37,.12)", data: MULAPIN.paths.anu },
    { key: "ea", y: 290, h: 105, fill: "rgba(61,143,116,.12)", data: MULAPIN.paths.ea },
  ];
  const hash = (name: string) => { let h = 0; for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 9973; return h / 9973; };
  return (
    <svg role="img" aria-label="三道星空" viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", maxWidth: 800 }}>
      {bands.map(b => (
        <g key={b.key}>
          <rect x={10} y={b.y} width={W - 20} height={b.h} rx={10} fill={b.fill} stroke="rgba(122,94,48,.28)" />
          <text x={20} y={b.y + 17} fontSize="12.5" fontWeight="600" fill="var(--babylon-ink)">{b.data.cn} · {b.data.count} 星（赤纬 {b.data.decl}）</text>
          {(b.data.stars as string[]).map((name, i) => {
            const x = 24 + (i + 0.5) / b.data.stars.length * (W - 60), y = b.y + 30 + hash(name) * (b.h - 44);
            return (
              <g key={i}>
                <circle cx={x} cy={y} r={2.1} fill="var(--babylon-ink)" opacity=".85" />
                <text x={x} y={y + 12} fontSize="11" fill="var(--babylon-ink)" opacity=".78" textAnchor="middle">{name.split("(")[0].slice(0, 8)}</text>
                <title>{name}</title>
              </g>
            );
          })}
          {b.data.caveat && <text x={W - 18} y={b.y + 15} fontSize="11" fill="var(--babylon-ink)" opacity=".65" textAnchor="end">{b.data.caveat}</text>}
        </g>
      ))}
      <text x={W / 2} y={H - 6} fontSize="11" fill="var(--babylon-ink)" opacity=".75" textAnchor="middle">三道以约 ±17° 赤纬为界；五行星行于中道（月路）。{MULAPIN.pathCountCaveat}</text>
    </svg>
  );
}

export function MulApinTab({
  referenceLayout, schemePanel, skyCards,
}: {
  referenceLayout: boolean;
  schemePanel: ReactNode;
  skyCards: ReactNode;
}) {
  const [view, setView] = useState<string>("paths");
  const ziqpuRaw = BABYLON_ZIQPU as BabylonZiqpuItem[];
  const monthsList = MONTHS as BabylonMonthItem[];
  let acc = 0;
  const ziqpu = ziqpuRaw.map((z) => { acc += z.us; return { ...z, at: acc }; });
  const total = acc || 1;
  const C = referenceLayout ? 280 : 210, R = referenceLayout ? 232 : 170;
  const ang = (us: number, r: number) => {
    const t = (90 - us / total * 360) * Math.PI / 180;
    return [C + r * Math.cos(t), C - r * Math.sin(t)];
  };
  return (
    <section className={referenceLayout ? "babylon-product-layout" : undefined} style={referenceLayout ? undefined : paneStyle} aria-label="巴比伦图式天文">
      <div className={referenceLayout ? "babylon-product-content babylon-mulapin-stage" : undefined} style={referenceLayout ? paneStyle : undefined}>
        <div className={referenceLayout ? "babylon-view-segment" : undefined} style={referenceLayout ? undefined : { display: "flex", gap: 6 }}>
          {[["paths", "三道星空"], ["ziqpu", "ziqpu 中天环"]].map(([k, label]) => (
            <ShadcnButton unstyled key={k} type="button" onClick={() => setView(k)} aria-pressed={view === k}
              style={referenceLayout ? undefined : { ...CONTROL_STYLE, background: view === k ? "var(--xy-accent-soft)" : "transparent" }}>{label}</ShadcnButton>
          ))}
        </div>
        <div className={referenceLayout ? "babylon-mulapin-visual" : undefined}>
          {view === "paths" ? <BabylonPaths /> : (
            <div style={{ overflowX: "auto" }}>
              <svg viewBox={referenceLayout ? "0 0 560 560" : "0 0 420 420"} style={{ width: "100%", maxWidth: referenceLayout ? 560 : 420 }} role="img" aria-label="ziqpu 中天环">
                <circle cx={C} cy={C} r={R} fill="none" stroke="rgba(122,94,48,.35)" strokeWidth="1" />
                {referenceLayout && <circle cx={C} cy={C} r={R - 40} fill="none" stroke="rgba(122,94,48,.18)" strokeWidth=".7" strokeDasharray="2,4" />}
                {ziqpu.map((z) => {
                  const [x, y] = ang(z.at, R);
                  const [tx, ty] = ang(z.at, R - 22);
                  const [lx, ly] = ang(z.at, R + 16);
                  return (
                    <g key={z.r}>
                      {referenceLayout && <line x1={tx} y1={ty} x2={x} y2={y} stroke="var(--babylon-gold)" strokeWidth=".7" opacity=".6" />}
                      <circle cx={x} cy={y} r={2.3} fill="var(--babylon-gold)" />
                      <text x={lx} y={ly + 3} fontSize="11" fill="var(--babylon-ink)" textAnchor="middle">{z.cn}</text>
                      <title>{`${z.r} ${z.cn}（${z.en}）· ${z.modern} · 距前星 ${z.us} UŠ`}</title>
                    </g>
                  );
                })}
                <text x={C} y={C - 6} fontSize="12" textAnchor="middle" fill="var(--babylon-ink)" fontWeight="600">ziqpu 中天环</text>
                <text x={C} y={C + 10} fontSize="11" textAnchor="middle" fill="var(--babylon-soft-ink, var(--xy-text-secondary))">12 bēru = 360°；1 UŠ = 1° = 4 分钟</text>
                {referenceLayout && <text x={C} y={C + 30} fontSize="11" textAnchor="middle" fill="var(--babylon-ink)" opacity=".72">立于北道、对观测者胸口的中天之星，借以夜间报时</text>}
              </svg>
              {!referenceLayout && (
                <SharedTable density="compact" containerProps={{ role: "region", tabIndex: 0, "aria-label": "数据表，可横向滚动" }}>
                  <thead><tr style={{ opacity: 0.65 }}><th style={cellStyle}>星</th><th style={cellStyle}>距前星 UŠ</th><th style={cellStyle}>现代对应</th></tr></thead>
                  <tbody>
                    {ziqpuRaw.map((z) => (
                      <tr key={z.r}><td style={cellStyle}>{z.r} {z.cn}（{z.en}）</td><td style={cellStyle}>{z.us}</td><td style={cellStyle}>{z.modern}</td></tr>
                    ))}
                  </tbody>
                </SharedTable>
              )}
              {!referenceLayout && <Caveat>立于北道、对观测者胸口的中天之星，借以夜间报时。出处：{NOTES.ziqpu}</Caveat>}
            </div>
          )}
        </div>
      </div>
      <BabylonDetails className={referenceLayout ? "babylon-product-settings" : undefined} style={referenceLayout ? undefined : { display: "grid", gap: 10 }}>
        {referenceLayout && schemePanel}
        {skyCards}
        <Block title="偕日升日期（理想历）">
          <SharedTable density="compact" containerProps={{ role: "region", tabIndex: 0, "aria-label": "数据表，可横向滚动" }}>
            <thead><tr style={{ opacity: 0.65 }}><th style={cellStyle}>日期</th><th style={cellStyle}>偕日升之星</th></tr></thead>
            <tbody>
              {(MULAPIN.heliacal as HeliacalRow[]).map((h, i) => (
                <tr key={i}>
                  <td style={cellStyle}>{(monthsList[h.month - 1] || { akk: "" }).akk}（{(monthsList[h.month - 1] || { cn: "" }).cn}）{h.day} 日</td>
                  <td style={cellStyle}>{h.stars}{h.water ? `（水钟 ${h.water}）` : ""}</td>
                </tr>
              ))}
            </tbody>
          </SharedTable>
          <Caveat>理想年 12×30=360 日；「某星于 M 月 d 日升」= 赤经 (d+(M−1)×30)°；日号皆 5 的倍数。{(MULAPIN.intervals as string[]).join(";")}。</Caveat>
        </Block>
        <Block title="月路星（黄道前身，17 星）">
          <div>{(MULAPIN.moonPath as string[]).join(" → ")}</div>
          <Caveat>{MULAPIN.moonPathCaveat} 后于约前 400 年规整为 12×30° 均匀黄道（星团/天牛并入金牛，燕/Anunitu 并入双鱼，雇工成白羊）。</Caveat>
        </Block>
        <Block title="汇编内 ziqpu 星（14）"><div>{(BABYLON_ZIQPU_MULAPIN as string[]).join("、")}</div></Block>
        <Block title="五星图式可见期">
          <SharedTable density="compact" containerProps={{ role: "region", tabIndex: 0, "aria-label": "数据表，可横向滚动" }}>
            <thead><tr style={{ opacity: 0.65 }}><th style={cellStyle}>行星</th><th style={cellStyle}>可见</th><th style={cellStyle}>隐没</th></tr></thead>
            <tbody>{(MULAPIN.visibility as VisibilityRow[]).map((v) => (
              <tr key={v.planet}><td style={cellStyle}>{v.cn}</td><td style={cellStyle}>{v.visible}</td><td style={cellStyle}>{v.invisible}</td></tr>
            ))}</tbody>
          </SharedTable>
          <Caveat>{MULAPIN.visibilityNote}</Caveat>
        </Block>
        <Block title="置闰与昼夜（图式）">
          {(MULAPIN.intercalation.rules as string[]).map((r, i) => <div key={i}>· {r}</div>)}
          <Caveat>{MULAPIN.intercalation.arithmetic} {MULAPIN.intercalation.dayNight}</Caveat>
        </Block>
        {referenceLayout && <Block title="ziqpu 距表出处"><Caveat>{NOTES.ziqpu}</Caveat></Block>}
      </BabylonDetails>
    </section>
  );
}

export function MicrozodiacTab({
  lons, opts, sidereal, referenceLayout, schemePanel,
}: {
  lons: Record<string, number | undefined>;
  opts: BabylonResolvedOptions;
  sidereal: boolean;
  referenceLayout: boolean;
  schemePanel: ReactNode;
}) {
  const variant = opts.dodecaVariant === "A" ? "A" : "B";
  const [position, setPosition] = useState(() => ({
    lon: lons.moon !== undefined ? lons.moon : 287,
    source: lons.moon !== undefined ? "moon" : "classic",
  }));
  const touched = useRef(false);
  const lon = position.lon;
  useEffect(() => {
    if (!sidereal || lons.moon === undefined) return;
    setPosition(old => old.source === "moon" || (old.source === "classic" && !touched.current) ? { lon: lons.moon!, source: "moon" } : old);
  }, [lons.moon, sidereal]);
  const chooseSource = (source: string) => {
    touched.current = true;
    setPosition(old => ({ source, lon: source === "moon" && lons.moon !== undefined ? lons.moon : source === "sun" && lons.sun !== undefined ? lons.sun : source === "classic" ? 287 : old.lon }));
  };
  const setLon = (nextLon: number) => { touched.current = true; setPosition({ lon: nextLon, source: "custom" }); };
  const { sign, deg } = lonToSignDeg(lon);
  const dd = dodeca12(lon, variant) as { lon: number; microIndex: number; microSign: number };
  const d13 = kalendertextD(lon) as number;
  const k277 = kalendertextK(lon) as number;
  const dateOf277 = lonToSchematicDate(k277) as { M: number; d: number };
  const seg13 = lonToSignDeg(d13);
  const selSign = babylonSign(sign) as BabylonSignItem | null;
  const signsList = BABYLON_SIGNS as BabylonSignItem[];

  return (
    <section className={referenceLayout ? "babylon-product-layout" : undefined} style={referenceLayout ? undefined : paneStyle} aria-label="巴比伦微黄道">
      <div className={referenceLayout ? "babylon-product-content" : undefined} style={referenceLayout ? paneStyle : undefined}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, fontSize: 12.5 }}>
          {referenceLayout && (
            <div style={{ width: "min(100%, 150px)", flex: "0 1 150px", minWidth: 0 }}>
              <FieldSelect ariaLabel="微黄道来源" value={position.source} onChange={chooseSource} options={[
                ...(lons.moon !== undefined ? [{ value: "moon", label: "本盘月亮" }] : []),
                ...(lons.sun !== undefined ? [{ value: "sun", label: "本盘太阳" }] : []),
                { value: "classic", label: "经典算例（摩羯 17°）" }, { value: "custom", label: "自选微段（点网格）" },
              ]} />
            </div>
          )}
          <span>当前位置：<b>{selSign ? selSign.cn : sign} {sexFormat(deg, { frac: 1 })}°</b>（L={lon.toFixed(2)}°）</span>
          {referenceLayout && <span style={noteStyle}>点网格单元可任选微段中点</span>}
          {!referenceLayout && <Slider thumbLabel="微黄道黄经" min={0} max={359.5} step={0.5} value={lon} onValueChange={setLon} style={{ width: "100%" }} />}
        </div>
        <div className={referenceLayout ? "babylon-micro-scroll" : undefined} role={referenceLayout ? "region" : undefined} aria-label={referenceLayout ? "微黄道网格" : undefined} tabIndex={referenceLayout ? 0 : undefined}>
          <div className={referenceLayout ? "babylon-micro-grid" : undefined} style={{ display: "grid", gridTemplateColumns: "repeat(13,minmax(0,1fr))", gap: 2, fontSize: referenceLayout ? 12 : 11 }}>
            <div className={referenceLayout ? "babylon-micro-head" : undefined} style={{ opacity: referenceLayout ? 1 : 0.6 }}>宫\段</div>
            {Array.from({ length: 12 }, (_, k) => <div key={`h${k}`} className={referenceLayout ? "babylon-micro-head" : undefined} style={{ opacity: referenceLayout ? 1 : 0.6, textAlign: "center" }}>{k + 1}</div>)}
            {signsList.map((s) => (
              [<div key={`sh${s.n}`} className={referenceLayout ? "babylon-micro-head" : undefined} title={s.cune} style={{ fontWeight: 600 }}>{s.cn}</div>].concat(
                Array.from({ length: 12 }, (_, kk) => {
                  const k = kk + 1;
                  const ms = microSegment(s.n, k) as number;
                  const from = (s.n - 1) * 30 + (k - 1) * 2.5;
                  const isSel = sign === s.n && Math.floor(deg / 2.5) === kk;
                  const is13 = seg13.sign === s.n && Math.floor(seg13.deg / 2.5) === kk;
                  const msInfo = babylonSign(ms) as BabylonSignItem | null;
                  return (
                    <ShadcnButton unstyled key={`${s.n}-${k}`} type="button" onClick={() => setLon(from + 1.25)}
                      title={`${s.cn}第 ${k} 段（${from}°–${from + 2.5}°）→ 微宫 ${msInfo ? msInfo.cn : ms}`}
                      style={{
                        padding: "1px 0", fontSize: referenceLayout ? 12 : 11, borderRadius: 3, cursor: "pointer",
                        border: isSel ? "1px solid var(--xy-danger)" : is13 ? "1px dashed var(--xy-success)" : "1px solid var(--xy-border)",
                        background: "transparent", color: "inherit",
                      }}>{msInfo ? msInfo.cn : ms}</ShadcnButton>
                  );
                }),
              )
            ))}
          </div>
        </div>
        <div style={noteStyle}>红框 = 当前位置所在微段；绿虚框 = ×13 图式月位所落微段。单元字 = 该微段所属「微宫」（自本宫起顺数）。</div>
      </div>
      <BabylonDetails className={referenceLayout ? "babylon-product-settings" : undefined} style={referenceLayout ? undefined : { display: "grid", gap: 10 }}>
        {referenceLayout && schemePanel}
        <Block title={`三算法读出（变体 ${variant}）`}>
          <div>·「十二分」dodecatemorion：宫内度 {sexFormat(deg, { frac: 1 })}° × 12 → <b>{fmtLonOut(dd.lon)}</b></div>
          <div>· 命名微段：{selSign ? selSign.cn : ""}第 {dd.microIndex} 段 → 微宫 <b>{(babylonSign(dd.microSign) as BabylonSignItem | null)?.cn || ""}</b></div>
          <div>· ×13（图式月）：13×L mod 360 = <b>{d13.toFixed(1)}°</b>（{fmtLonOut(d13)}）</div>
          <div>· ×277（历日逆映射）：277×L mod 360 = <b>{k277.toFixed(1)}°</b> → 图式 {dateOf277.M} 月 {Math.round(dateOf277.d)} 日</div>
          <Caveat>恒等式 13×277 = 3601 ≡ 1 (mod 360)：乘 277 撤销乘 13（楔文 277 写作 4,37）。×12=仅距角（2.5°微↔30°实）；×13=×12+随日 1°；变体 A（加于宫起点）与 B（加于点本身）结果可差约 29°，楔文方案表行如 B。</Caveat>
        </Block>
        <Block title={`所在宫对应（${selSign ? selSign.cn : ""}）`}>
          <div>身体部位：{selSign ? selSign.body : "—"}（{selSign ? selSign.bodyAkk : ""}）</div>
          <div>仪式配料：{selSign ? selSign.ingredient : "—"}</div>
          <div>巫术/咒类：{selSign && selSign.magic ? selSign.magic : "（该宫未见楔文记载）"}</div>
          <div>旺星（秘密之屋）：{selSign && selSign.exaltOf ? (PLANET_CN[selSign.exaltOf] || selSign.exaltOf) : "（无）"}</div>
          <Caveat>配料或为理论性/暗名（「狮血」类代号）。逐宫「石–草–木」与「城市/神庙」两栏：{MICROZODIAC_EXTRA.stones.caveat}</Caveat>
        </Block>
        <Block title="微段网格结构（144 段）">
          <div>每宫 12 微段 × 2;30° = 144 段；网格样例（宫 1 前 6 段）：{MICRO_GRID.filter((g) => g.S === 1 && g.k <= 6).map((g) => `${g.k}→${g.microSign}`).join(" ")}</div>
          <Caveat>首段=本宫、续段顺黄道：微宫 = ((宫−1+段−1) mod 12)+1。{MICROZODIAC_EXTRA.microzodiac13} 受孕预兆圆图：{MICROZODIAC_EXTRA.conception}</Caveat>
        </Block>
      </BabylonDetails>
    </section>
  );
}

export function MelothesiaTab({
  lons, sidereal, referenceLayout, schemePanel,
}: {
  lons: Record<string, number | undefined>;
  sidereal: boolean;
  referenceLayout: boolean;
  schemePanel: ReactNode;
}) {
  const moonSign = sidereal && lons.moon !== undefined ? lonToSignDeg(lons.moon).sign : 1;
  const [sel, setSel] = useState<number>(moonSign);
  const touched = useRef(false);
  useEffect(() => {
    if (sidereal && lons.moon !== undefined && !touched.current) setSel(moonSign);
  }, [sidereal, lons.moon, moonSign]);
  const s = babylonSign(sel) as BabylonSignItem | null;
  const signsList = BABYLON_SIGNS as BabylonSignItem[];

  return (
    <section className={referenceLayout ? "babylon-product-layout" : undefined} style={referenceLayout ? undefined : paneStyle} aria-label="巴比伦医疗占星">
      <div className={referenceLayout ? "babylon-product-content babylon-medical-stage" : undefined} style={referenceLayout ? paneStyle : undefined}>
        <div style={{ fontSize: referenceLayout ? 16 : 12.5, fontWeight: 600, textAlign: "center" }}>自头至足（ištu muḫḫi adi šēpē）—— 抽象分区轴</div>
        <div className="babylon-medical-axis">
          {signsList.map((sg) => (
            <ShadcnButton unstyled key={sg.n} type="button" className="babylon-medical-row" aria-pressed={sel === sg.n} onClick={() => { touched.current = true; setSel(sg.n); }}>
              <span>{sg.cn}</span><span className="babylon-medical-cune">{sg.cune}</span>
              <span className="babylon-medical-body">{sg.body}{moonSign === sg.n && sidereal ? "　☾月" : ""}</span>
            </ShadcnButton>
          ))}
        </div>
        <Caveat>结构图仅示「宫 → 部位」映射轴；楔文原件即为表格而非人像。</Caveat>
      </div>
      <BabylonDetails className={referenceLayout ? "babylon-product-settings" : undefined} style={referenceLayout ? undefined : { display: "grid", gap: 10 }}>
        {referenceLayout && schemePanel}
        <div aria-label="星医对应">
          <Block title={`${s ? s.cn : ""} · 星医对应`}>
            <div>身体部位：<b>{s ? s.body : ""}</b>（{s ? s.bodyAkk : ""}）</div>
            <div>仪式配料：{s ? s.ingredient : ""}</div>
            <div>巫术/咒类：{s && s.magic ? s.magic : "（该宫未见楔文记载）"}</div>
            <Caveat>应用逻辑：「〔宫/历单元〕→〔身体部位〕→ 用〔该宫石/草/木〕（于吉日）」。逐宫石草木与城庙名未公开原校——待补，不虚构。</Caveat>
          </Block>
        </div>
        <Block title="吉日链（与吉日历相接）"><div>{HEMEROLOGY.links}</div></Block>
        <Block title="起源之辨（学界未决）"><Caveat>{NOTES.melothesia}</Caveat></Block>
        <Block title="全表（宫 → 部位）">
          <SharedTable density="compact" containerProps={{ style: { overflowX: "auto" } }} aria-label="宫位与身体对应">
            <thead><tr><th style={cellStyle}>宫</th><th style={cellStyle}>部位</th><th style={cellStyle}>楔文</th></tr></thead>
            <tbody>{signsList.map((sg) => (
              <tr key={sg.n} style={{ fontWeight: sel === sg.n ? 700 : 400 }}>
                <td style={cellStyle}>{sg.cn}</td><td style={cellStyle}>{sg.body}</td><td style={cellStyle}>{sg.bodyAkk}</td>
              </tr>
            ))}</tbody>
          </SharedTable>
        </Block>
      </BabylonDetails>
    </section>
  );
}
