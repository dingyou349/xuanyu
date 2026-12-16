import { Table as SharedTable } from "@/components/ui/table";
import type { ReactNode } from "react";
import { astroWheelPalette, astroWheelSign, ASTRO_WHEEL_TEXT_FONT } from "../astro/astroWheelPresentation";
import { ZODIAC_SIGNS as WHEEL_SIGNS } from "../astro/astroConstants";
import {
  BABYLON_NORMAL_STARS,
  BABYLON_PLANETS,
  BABYLON_SIGNS,
  NOTES,
  exaltationOf,
  kiVerdict,
} from "../../platform/babylon";
import { BabylonReferenceWheel } from "./BabylonReferenceWheel";
import { PlanetIcon, PlanetSvgIcon } from "../../components/shared/PlanetIcon";
import {
  PLANET_COLOR,
  PLANET_GLYPH,
  SIGN_CN,
  cellStyle,
  degMin,
  noteStyle,
  paneStyle,
  type BabylonEphemDigest,
  type BabylonHoroscopeData,
  type BabylonNormalStar,
  type BabylonPlanetItem,
  type BabylonResolvedOptions,
  type BabylonSignItem,
} from "./babylonTypes";
import { BabylonDetails, Block, Caveat } from "./BabylonSharedParts";

export interface HoroscopeTabProps {
  bab: BabylonHoroscopeData | null;
  sidereal: boolean;
  opts: BabylonResolvedOptions;
  notes: string;
  ephemDigest: BabylonEphemDigest | null;
  ephemNote: string;
  referenceLayout: boolean;
  schemePanel: ReactNode;
}

export function HoroscopeTab({
  bab, sidereal, opts, notes, ephemDigest, ephemNote, referenceLayout, schemePanel,
}: HoroscopeTabProps) {
  const palette = astroWheelPalette();
  if (!bab) {
    return referenceLayout
      ? (
        <section className="babylon-horoscope-layout" aria-label="巴比伦个人星盘">
          <div className="babylon-reference-wheel" style={noteStyle}>暂无数据：缺少出生历日，无法装配个人星盘。</div>
          <aside>{schemePanel}</aside>
        </section>
      )
      : <section style={paneStyle}><div style={noteStyle}>暂无数据：缺少出生历日，无法装配个人星盘。</div></section>;
  }
  const rows = bab.rows.filter((r) => !r.missing);
  const eraText = opts.era === "arsacid" ? `安息纪元 ${bab.babylonianDate.seYear - 64} 年` : `S.E.${bab.babylonianDate.seYear} 年`;
  const planetsList = BABYLON_PLANETS as BabylonPlanetItem[];
  const signsList = BABYLON_SIGNS as BabylonSignItem[];
  const normalStars = BABYLON_NORMAL_STARS as BabylonNormalStar[];

  return (
    <section className={referenceLayout ? "babylon-horoscope-layout" : undefined} style={referenceLayout ? undefined : paneStyle} aria-label="巴比伦个人星盘">
      <div className={referenceLayout ? "babylon-reference-wheel" : undefined}>
        {!sidereal ? <div style={{ ...noteStyle, color: "var(--xy-warning)" }}>○ {notes}（下列位置读数不作为巴比伦星盘呈现）</div> : null}
        <div style={{ overflowX: "auto" }}>
          {referenceLayout ? <BabylonReferenceWheel rows={rows} solstice={opts.solstice} /> : (
            <svg viewBox="0 0 420 420" style={{ width: "100%", maxWidth: 420, height: "auto", background: palette.wheelBg, borderRadius: "50%" }} role="img" aria-label="恒星黄道星盘（12 宫楔文名环 + 七曜 + 距星）">
              {(() => {
                const C = 210, R_SIGN_OUT = 190, R_SIGN_IN = 152, R_PLANET = 112, R_NS = 200;
                const ang = (lon: number, r: number) => {
                  const t = (180 - lon) * Math.PI / 180;
                  return [C + r * Math.cos(t), C - r * Math.sin(t)];
                };
                const placed = rows.toSorted((a, b) => a.lon - b.lon).map((r) => ({ ...r, dispLon: r.lon }));
                for (let pass = 0; pass < 3; pass += 1) {
                  for (let i = 1; i < placed.length; i += 1) {
                    const gap = placed[i].dispLon - placed[i - 1].dispLon;
                    if (gap < 8) placed[i].dispLon = placed[i - 1].dispLon + 8;
                  }
                  if (placed.length > 1) {
                    const wrapGap = placed[0].dispLon + 360 - placed[placed.length - 1].dispLon;
                    if (wrapGap < 8) placed[0].dispLon += (8 - wrapGap);
                  }
                }
                const exalt: Record<number, BabylonPlanetItem> = {};
                planetsList.forEach((p) => {
                  const e = exaltationOf(p.key) as { sign: number } | null;
                  if (e) exalt[e.sign] = p;
                });
                const solsticeDeg = opts.solstice === "B8" ? 8 : 10;
                return (
                  <g>
                    <circle cx={C} cy={C} r={R_SIGN_OUT} fill="none" stroke={palette.ringStroke} strokeWidth="1" />
                    <circle cx={C} cy={C} r={72} fill="none" stroke={palette.ringStrokeSubtle} strokeWidth="0.8" />
                    {signsList.map((s, i) => {
                      const from = i * 30, to = from + 30, mid = from + 15;
                      const [x1, y1] = ang(from, R_SIGN_OUT), [x2, y2] = ang(from, R_SIGN_IN);
                      const [x3, y3] = ang(to, R_SIGN_OUT), [x4, y4] = ang(to, R_SIGN_IN);
                      const [tx, ty] = ang(mid, (R_SIGN_OUT + R_SIGN_IN) / 2);
                      const isExalt = Boolean(exalt[s.n]);
                      return (
                        <g key={s.n}>
                          <path d={`M${x1},${y1} A${R_SIGN_OUT},${R_SIGN_OUT} 0 0 1 ${x3},${y3} L${x4},${y4} A${R_SIGN_IN},${R_SIGN_IN} 0 0 0 ${x2},${y2} Z`}
                            fill={WHEEL_SIGNS[i].color} fillOpacity={isExalt ? 0.2 : (i % 2 ? 0.055 : 0.022)} stroke={palette.ringStrokeSubtle} strokeWidth="0.5" />
                          <text x={tx} y={ty - 2} fontSize="13" fontFamily={ASTRO_WHEEL_TEXT_FONT} textAnchor="middle" fill={WHEEL_SIGNS[i].color}>{s.cn}</text>
                          <text x={tx} y={ty + 9} fontSize="5.5" fontFamily={ASTRO_WHEEL_TEXT_FONT} textAnchor="middle" fill={WHEEL_SIGNS[i].color}>{String(s.cune).split(" / ")[0]}</text>
                        </g>
                      );
                    })}
                    {normalStars.map((ns) => {
                      const [x, y] = ang((ns.manualLon ?? 0) + 0, R_NS - 4);
                      return <circle key={ns.i} cx={x} cy={y} r={ns.anchor ? 2.4 : 1.5} fill={ns.anchor ? "var(--xy-warning)" : "var(--xy-chart-stroke-subtle)"} />;
                    })}
                    {[{ L: solsticeDeg, t: "春分" }, { L: 90 + solsticeDeg, t: "夏至" }, { L: 180 + solsticeDeg, t: "秋分" }, { L: 270 + solsticeDeg, t: "冬至" }].map((m) => {
                      const [x, y] = ang(m.L, R_SIGN_IN - 12);
                      const [lx, ly] = ang(m.L, R_SIGN_IN - 26);
                      return (
                        <g key={m.t}>
                          <line x1={ang(m.L, R_SIGN_IN)[0]} y1={ang(m.L, R_SIGN_IN)[1]} x2={x} y2={y} stroke="var(--xy-warning)" strokeWidth="0.9" strokeDasharray="3,2" />
                          <text x={lx} y={ly + 3} fontSize="11" textAnchor="middle" fill="var(--xy-warning)">{m.t}</text>
                        </g>
                      );
                    })}
                    {placed.map((r) => {
                      const [x, y] = ang(r.dispLon ?? r.lon, R_PLANET);
                      const [t1x, t1y] = ang(r.lon, R_SIGN_IN);
                      const [t2x, t2y] = ang(r.lon, R_SIGN_IN - 6);
                      const color = astroWheelSign(r.lon).color;
                      return (
                        <g key={r.key} data-planet={r.key} opacity={r.combust ? 0.55 : 1}>
                          <line x1={t1x} y1={t1y} x2={t2x} y2={t2y} stroke={color} strokeWidth="1.6" />
                          <PlanetSvgIcon planet={r.key} data-wheel-point={r.key} x={x} y={y} size={17} color={color} pointerEvents="none" />
                          <text x={x} y={y + 18} fontSize="11" fontFamily={ASTRO_WHEEL_TEXT_FONT} fill={palette.degText} textAnchor="middle">{Math.floor(r.deg)}°{r.combust ? " ŠÚ" : ""}</text>
                        </g>
                      );
                    })}
                    <text x={C} y={C - 4} fontSize="11" fontFamily={ASTRO_WHEEL_TEXT_FONT} textAnchor="middle" fill={palette.degText} fontWeight="600">恒星黄道</text>
                    <text x={C} y={C + 12} fontSize="11" textAnchor="middle" fill={palette.minText}>毕宿锚 · 塞琉古框架</text>
                    <text x={C} y={C + 26} fontSize="11" textAnchor="middle" fill={palette.minText}>无宫位 · 无相位 · 无上升</text>
                  </g>
                );
              })()}
            </svg>
          )}
          {!referenceLayout && <div style={noteStyle}>防重叠：同/邻宫多曜按黄经排序后保证 ≥8° 显示间隔（同法，单向推挤保持相对序）。</div>}
        </div>
      </div>

      <BabylonDetails asDiv className={referenceLayout ? "babylon-reference-readout" : undefined} style={referenceLayout ? undefined : { display: "grid", gap: 10 }}>
        {referenceLayout && schemePanel}

        <Block title="出生历日（算术历）">
          <div>{bab.babylonianDateText}</div>
          <div style={{ opacity: 0.75 }}>{eraText} · 19 年周期第 {bab.babylonianDate.cycleYear} 年 · 该月{bab.monthLen === 30 ? "满(30 日)" : "缺(29 日)"}</div>
          <Caveat>算术历以纪元锚+平均朔望月递推，与逐月观测实历可差 ±1–2 日。</Caveat>
        </Block>

        <Block title="七曜按宫（固定序 月-日-木-金-水-土-火）">
          {referenceLayout ? (
            <div className="babylon-planet-list">
              {bab.rows.map((r) => r.missing ? (
                <div key={r.key}>{r.key} · 待星历数据（暂无数据）</div>
              ) : (
                <div key={r.key} className="babylon-planet-row">
                  <span className="babylon-planet-symbol" style={{ color: PLANET_COLOR[r.key] }}><PlanetIcon planet={r.key} size={15} fallback={PLANET_GLYPH[r.key]} /></span>
                  <span className="babylon-planet-name">{r.cn}</span>
                  <span className="babylon-planet-position">{r.signInfo ? r.signInfo.cn : ""} {degMin(r.deg)} <span className="babylon-planet-cune">{r.signInfo ? r.signInfo.cune : ""}</span></span>
                  {r.combust && <span className="babylon-badge muted">已没 ŠÚ</span>}
                  {r.inExalt && <span className="babylon-badge ji">秘密之屋</span>}
                  {r.nature && <span className={`babylon-badge ${r.nature.includes("吉") ? "ji" : r.nature.includes("凶") ? "xiong" : "muted"}`}>{r.nature}</span>}
                </div>
              ))}
            </div>
          ) : (
            <SharedTable density="compact" containerProps={{ role: "region", tabIndex: 0, "aria-label": "数据表，可横向滚动" }}>
              <tbody>
                {bab.rows.map((r) => r.missing ? (
                  <tr key={r.key}><td style={cellStyle} colSpan={4}>{r.key} · 待星历数据（暂无数据）</td></tr>
                ) : (
                  <tr key={r.key}>
                    <td style={{ ...cellStyle, color: PLANET_COLOR[r.key], width: 22 }}><PlanetIcon planet={r.key} size={15} fallback={PLANET_GLYPH[r.key]} /></td>
                    <td style={{ ...cellStyle, width: 40 }}>{r.cn}</td>
                    <td style={cellStyle}>{r.signInfo ? r.signInfo.cn : ""} {degMin(r.deg)} <span style={{ opacity: 0.55 }}>{r.signInfo ? r.signInfo.cune : ""}</span></td>
                    <td style={cellStyle}>
                      {r.combust ? <span style={{ marginRight: 4 }}>已没 ŠÚ</span> : null}
                      {r.inExalt ? <span style={{ marginRight: 4 }}>秘密之屋</span> : null}
                      {r.inOwnTrip ? <span style={{ marginRight: 4 }}>本三分</span> : null}
                      <span style={{ opacity: 0.75 }}>{r.nature}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </SharedTable>
          )}
          <Caveat>「已没」按与日距 ≤15° 图式判据；行星序为吉→中→凶的编排序，非空间序。</Caveat>
        </Block>

        {ephemDigest && (ephemDigest.fullBefore || ephemDigest.newNear || ephemDigest.eclipses?.length) ? (
          <Block title="Lunar Three 与邻近食（实算）">
            <div>前月长：{bab.monthLen === 30 ? "满（30 日）" : "缺（29 日）"}（Lunar Three 之一）</div>
            {ephemDigest.fullBefore && <div>出生前最近满月：{ephemDigest.fullBefore.date}（月在{SIGN_CN[ephemDigest.fullBefore.sign] || ephemDigest.fullBefore.sign}）{ephemDigest.na != null && <> · NA（日出→月落）≈ <b>{ephemDigest.na} UŠ</b></>}</div>}
            {ephemDigest.newNear && <div>最近新月（朔）：{ephemDigest.newNear.date}{ephemDigest.kur != null && <> · 残月晨 KUR（月出→日出）≈ <b>{ephemDigest.kur} UŠ</b></>}</div>}
            {!!ephemDigest.eclipses?.length && <div>出生邻近之食：{ephemDigest.eclipses.map((e, i) => <div key={i} style={{ paddingLeft: 10 }}>· {e.date} {e.kind}{e.sub ? `·${e.sub}` : ""}{e.digit != null ? `（食分 ${e.digit} 指）` : ""} <span className="babylon-badge muted">{e.before ? "生前" : "生后"}</span></div>)}</div>}
            <Caveat>朔望、食、NA 和 KUR 均按本盘地点实算；食分以指（月/日径的 1/12）计，时距以 UŠ（4 分钟）计。NA、KUR 仅在事件次序成立时显示。</Caveat>
          </Block>
        ) : !referenceLayout ? (
          <Block title="实算历象（Lunar Three 与邻近食）">
            <div style={noteStyle}>暂无数据：历象数据暂不可用{ephemNote ? `（${ephemNote}）` : ""}；图式行照常显示。</div>
          </Block>
        ) : null}

        <Block title="该年分至与天狼星（19 年图式方案）">
          <div>春分 {bab.uruk.text.ve} · 夏至 {bab.uruk.text.ss}</div>
          <div>秋分 {bab.uruk.text.ae} · 冬至 {bab.uruk.text.ws}</div>
          <div>天狼星：偕日升 {bab.uruk.text.siriusRise} · 偕日没 {bab.uruk.text.siriusSet}</div>
          <Caveat>星盘所记分至/天狼星取图式方案（非实测）：夏至逐年步进 12 月 + 11;3,10 tithi，三季各 +3 月 3 tithi，天狼没 = 春分 + 1 月 18 tithi。</Caveat>
        </Block>

        <Block title="「位」(bīt niṣirti / KI) 三法">
          <div>① 近生分至月三分主：{bab.bitNisirti.bySolsticeMonth ? bab.bitNisirti.bySolsticeMonth.lordCn : "—"}（组 {bab.bitNisirti.bySolsticeMonth ? bab.bitNisirti.bySolsticeMonth.cn : ""}）</div>
          <div>② 行星实宫三分：{bab.rows.filter((r) => !r.missing && r.inOwnTrip).map((r) => `${r.cn}(${kiVerdict(r)})`).join("；") || "本盘无行星落其本三分"}</div>
          <div>③ 生日日段主：第 {bab.babylonianDate.day} 日 → {bab.bitNisirti.byDaySegment ? bab.bitNisirti.byDaySegment.cn : "—"}星段</div>
          <Caveat>「位」于星盘中为三分+日段方案，非希腊宫位、亦非「旺=力量增强」；楔文旺位只给宫，度数属希腊叠加。</Caveat>
        </Block>

        <Block title="行星-神-圣数-吉凶">
          {bab.rows.filter((r) => !r.missing).map((r) => (
            <div key={r.key}><b>{r.cn}</b> · {r.god}{r.number ? ` · 圣数 ${r.number}` : ""} · {r.nature}
              <span style={{ opacity: 0.7, marginLeft: 6, fontSize: 11.5 }}>{(planetsList.find((p) => p.key === r.key) || { note: "" }).note}</span>
            </div>
          ))}
        </Block>

        <Block title="神祇祈请">
          <div style={{ fontStyle: "italic" }}>ina amat Bēl u Bēltīja lišlim —— 愿凭 Bēl 与 Bēltīja 之命而安。</div>
          <Caveat>星盘多以此式收尾；另一城邦作 Anu 与 Antu。多数星盘仅记数据不作预言；少数附「其寿将长/他将有子嗣/他将见获利」类后件。</Caveat>
        </Block>

        <Block title="距星说明"><Caveat>{NOTES.normalStars}</Caveat></Block>
      </BabylonDetails>
    </section>
  );
}
