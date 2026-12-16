import { ZodiacGlyph } from "../astro/ZodiacGlyph";
import { PlanetIcon } from "@/components/shared/PlanetIcon";
import { Table as SharedTable } from "@/components/ui/table";
import { Button as ShadcnButton } from "@/components/ui/button";
import { astroSymbol } from "../astroClassical/AstroExtraCommon";
import {
  DECAN_IMAGE_NOTE,
  EXTRA_ZODIAC_FIGURES,
  EXTRA_ZODIAC_NOTE,
  TAROT_SUIT_CN,
  TAROT_SUIT_ELEMENT,
  decanBodyPart,
  decanImageAt,
  egyptDegreeAny,
  egyptDegreeRows,
  talismanByDecan,
  type EgyptDecan,
  type EgyptPoint,
  type EgyptSchoolConfig,
  type EgyptView,
} from "./EgyptViewSource";

export const EGYPT_POINT_CN: Record<string, string> = {
  Asc: "上升", Sun: "太阳", Moon: "月亮", Mercury: "水星", Venus: "金星",
  Mars: "火星", Jupiter: "木星", Saturn: "土星", MC: "中天",
};
export const EGYPT_POINT_SHORT: Record<string, string> = {
  Asc: "上升", Sun: "日", Moon: "月", Mercury: "水", Venus: "金",
  Mars: "火", Jupiter: "木", Saturn: "土", MC: "中天",
};
const PLANET_GLYPH: Record<string, string> = {
  Sun: "☉", Moon: "☽", Mercury: "☿", Venus: "♀", Mars: "♂", Jupiter: "♃", Saturn: "♄",
};
const DEGREE_QUALITY_CN: Record<string, string> = { B: "明度", D: "暗度", E: "空度", S: "烟度" };
const SIGN_CN: Record<string, string> = {
  aries: "白羊", taurus: "金牛", gemini: "双子", cancer: "巨蟹", leo: "狮子", virgo: "处女",
  libra: "天秤", scorpio: "天蝎", sagittarius: "人马", capricorn: "摩羯", aquarius: "宝瓶", pisces: "双鱼",
};

export function egyptSignName(id: string, referenceLayout: boolean): string {
  return referenceLayout
    ? ({ sagittarius: "射手", aquarius: "水瓶" } as Record<string, string>)[id] || SIGN_CN[id] || id
    : SIGN_CN[id] || id;
}

export function EgyptPlanetGlyph({ id, reference }: { id: string; reference?: boolean }) {
  return (
    <PlanetIcon
      planet={id}
      size="1.05em"
      fallback={reference ? astroSymbol(id) : (PLANET_GLYPH[id] || id)}
    />
  );
}

export function EgyptAscCard({ ascDecan, referenceLayout }: { ascDecan: EgyptDecan | null; referenceLayout: boolean }) {
  const signName = (id: string) => egyptSignName(id, referenceLayout);
  return (
    <section aria-label="当前上升旬" className="astro-egypt-asc-card">
      <h4 style={{ margin: "0 0 4px" }}>当前上升旬</h4>
      {ascDecan ? (
        <div style={{ fontSize: 13, lineHeight: 1.9 }}>
          第 <b>{ascDecan.number}</b> 旬 · {signName(ascDecan.signId)}{ascDecan.decanInSign}({ascDecan.range})
          · 旬主 {referenceLayout ? <EgyptPlanetGlyph id={ascDecan.ruler} reference /> : <><EgyptPlanetGlyph id={ascDecan.ruler} /> {ascDecan.ruler}</>}
          · 旬名 <b>{ascDecan.primaryName}</b>
          · 塔罗 {TAROT_SUIT_CN[ascDecan.tarotSuit]}{ascDecan.tarotPip}「{ascDecan.tarotTitle}」
          · 身体部位 {decanBodyPart(ascDecan.signId, ascDecan.decanInSign)}
        </div>
      ) : <div style={{ fontSize: 12, opacity: 0.6 }}>无上升数据。</div>}
    </section>
  );
}

export function EgyptRosterTab({
  decans, points, ascDecan, school0, pointDecans, referenceLayout, selectedGreek, onSelectGreek,
}: {
  decans: EgyptDecan[];
  points: EgyptPoint[];
  ascDecan: EgyptDecan | null;
  school0: EgyptSchoolConfig;
  pointDecans: Record<number, string[]>;
  referenceLayout: boolean;
  selectedGreek: number | null;
  onSelectGreek: (greek: number) => void;
}) {
  const signName = (id: string) => egyptSignName(id, referenceLayout);
  const ascIdx = ascDecan ? ascDecan.greek : null;
  const selectedDecan = selectedGreek === null ? null : decans.find((x) => x.greek === selectedGreek) || null;
  const selectedImage = selectedGreek === null ? null : decanImageAt(selectedGreek);
  const selectedTalisman = selectedDecan ? talismanByDecan(selectedDecan.greek) : null;

  return (
    <>
      <section aria-label="三十六旬环" className={referenceLayout ? "egypt-reference-card" : undefined}>
        <h4>三十六旬环</h4>
        <div className="astro-egypt-decan-grid">
          {decans.map((d) => {
            const isAsc = d.greek === ascIdx;
            const has = pointDecans[d.greek];
            return (
              <div key={d.greek} className="astro-egypt-decan-cell" data-asc={isAsc || undefined}
                title={`${signName(d.signId)}${d.decanInSign} ${d.range} · ${d.primaryName} · 主星${referenceLayout ? (EGYPT_POINT_SHORT[d.ruler] || d.ruler) : d.ruler}`}>
                <div style={{ opacity: 0.6, lineHeight: 1.3 }}>{d.number}</div>
                <div style={{ fontSize: 13, lineHeight: 1.2, overflow: "hidden" }}><ZodiacGlyph sign={d.signId} /></div>
                <div style={{ lineHeight: 1.2, overflow: "hidden" }}><EgyptPlanetGlyph id={d.ruler} reference={referenceLayout} /></div>
                <div className="astro-egypt-decan-points">
                  {has ? has.map((id) => (referenceLayout ? EGYPT_POINT_SHORT[id] : EGYPT_POINT_CN[id]) || id).join("") : ""}
                </div>
              </div>
            );
          })}
        </div>
        <p style={{ fontSize: 11, opacity: 0.6, marginTop: 6 }}>
          每格=一旬(10°)：上=旬序、星座符号、旬主(按设置页「旬主星制」所选派法)、本盘落此旬之点。高亮=当前上升所在旬。
        </p>
      </section>

      {referenceLayout ? (
        <section className="egypt-reference-card">
          <h4>旬名录</h4>
          <SharedTable density="compact" containerProps={{ style: { overflowX: "auto" } }} aria-label="埃及36旬全名录">
            <thead><tr><th>#</th><th>旬位</th><th>原位</th><th>埃及名</th><th>科普特-希腊名</th><th>赫尔墨斯名</th><th>旬主</th></tr></thead>
            <tbody>{decans.map((d) => (
              <tr key={d.greek} style={ascDecan && ascDecan.greek === d.greek ? { background: "var(--xy-accent-soft)" } : undefined}>
                <td>{d.number}</td><td>{signName(d.signId)}{d.decanInSign} {d.range}</td><td>{d.ancient}</td>
                <td>{school0.decanNaming === "egypt" ? <b>{d.egyptName}</b> : d.egyptName}</td>
                <td>{school0.decanNaming === "coptic" ? <b>{d.copticGreek}</b> : d.copticGreek}</td>
                <td>{school0.decanNaming === "hermes" ? <b>{d.hermesName}</b> : d.hermesName}</td>
                <td><EgyptPlanetGlyph id={d.ruler} reference /></td>
              </tr>
            ))}</tbody>
          </SharedTable>
          <p style={{ fontSize: 11, opacity: 0.62 }}>「#」按当前旬序锚定编号(黄道序自白羊起 / 恒星序自天狼所主之旬起);「原位」恒为古代恒星旬序(天狼 Sothis=1,对齐 0°巨蟹)。加粗列=当前名录传统的主显名。高亮=当前上升旬。</p>
        </section>
      ) : (
        <>
          <h4>旬名录</h4>
          <SharedTable density="compact" containerProps={{ style: { maxHeight: 350, overflowY: "auto", overflowX: "auto" } }} aria-label="埃及36旬全名录">
            <thead><tr>
              <th>第几旬</th><th>原位</th><th>黄道范围</th><th>主显名</th><th>另两种名录</th>
              <th>旬主星</th><th>塔罗牌</th><th>旬像／护符</th>
            </tr></thead>
            <tbody>{decans.map((d) => (
              <tr key={d.greek} style={ascDecan && ascDecan.greek === d.greek ? { background: "var(--xy-accent-soft)" } : undefined}>
                <td>{d.number}</td><td>{d.ancient}</td><td>{d.range}</td><td>{d.primaryName}</td>
                <td>{d.altNames.join(" · ")}</td><td>{d.ruler}</td><td>{d.tarotTitle}</td>
                <td><ShadcnButton variant="outline" size="compact" type="button" aria-label={`查看第${d.greek}旬古籍旬像`} onClick={() => onSelectGreek(d.greek)}>查看</ShadcnButton></td>
              </tr>
            ))}</tbody>
          </SharedTable>
          <p style={{ fontSize: 11, opacity: 0.62 }}>
            「第几旬」按当前旬序锚定编号（希腊化回归自白羊起 / 古代恒星自天狼所主之旬起）；「原位」恒为古代恒星旬序。高亮=当前上升所在旬。
          </p>
        </>
      )}

      {!referenceLayout && (
        <>
          <h4>本命星体落旬</h4>
          {points.length ? (
            <SharedTable density="compact" containerProps={{ style: { overflowX: "auto" } }} aria-label="埃及本命星体落旬表">
              <thead><tr><th>星体</th><th>黄经</th><th>旬序</th><th>原位</th><th>旬名</th><th>旬主星</th></tr></thead>
              <tbody>{points.map((p) => (
                <tr key={p.id}>
                  <td>{EGYPT_POINT_CN[p.id] || p.id}</td><td>{p.lon.toFixed(2)}°</td>
                  <td>{p.decan?.number}</td><td>{p.decan?.ancient}</td><td>{p.decan?.primaryName}</td><td>{p.decan?.ruler}</td>
                </tr>
              ))}</tbody>
            </SharedTable>
          ) : <p role="status">当前本命盘缺少行星黄经，不能计算本命落旬。请先排出真实占星本命盘。</p>}
          {selectedDecan && selectedTalisman && (
            <section aria-label="埃及古籍旬像详情">
              <h5>第 {selectedDecan.number} 旬 · {selectedDecan.primaryName}</h5>
              <p>所升之象：{selectedImage?.image || "古籍未给出"}</p>
              <p>所主之事：{selectedImage?.effect || "原籍未给出所主，不自行补写"}</p>
              <p>护符秘名：{selectedTalisman.secretName}；身体部位：{selectedTalisman.bodyPart}</p>
              <p>宝石：{selectedTalisman.stone}；草木：{selectedTalisman.plant}；疾病：{selectedTalisman.disease}</p>
              {!selectedTalisman.confirmed && <small>逐旬宝石和草木有抄本争议，未核者同样留空待核。</small>}
            </section>
          )}
        </>
      )}
    </>
  );
}

export function EgyptTarotTab({
  decans, school0, pointDecans, referenceLayout,
}: {
  decans: EgyptDecan[];
  school0: EgyptSchoolConfig;
  pointDecans: Record<number, string[]>;
  referenceLayout: boolean;
}) {
  const signName = (id: string) => egyptSignName(id, referenceLayout);
  return (
    <section className={referenceLayout ? "egypt-reference-card" : undefined}>
      <h4>{referenceLayout ? "旬星塔罗" : "旬星塔罗（36 旬 × 小阿卡那）"}</h4>
      <SharedTable density="compact" containerProps={{ style: { overflowX: "auto", maxHeight: referenceLayout ? undefined : 420 } }} aria-label="埃及旬星塔罗表">
        <thead><tr>
          <th>#</th><th>旬</th><th>旬主</th><th>塔罗</th><th>牌题</th><th>含义</th><th>本盘</th>
        </tr></thead>
        <tbody>{decans.map((d) => (
          <tr key={d.greek} style={pointDecans[d.greek] ? { background: "var(--xy-accent-soft)" } : undefined}>
            <td>{d.number}</td>
            <td>{signName(d.signId)}{d.decanInSign}</td>
            <td>{referenceLayout ? <EgyptPlanetGlyph id={d.ruler} reference /> : <><EgyptPlanetGlyph id={d.ruler} /> {d.ruler}</>}</td>
            <td>{TAROT_SUIT_CN[d.tarotSuit]}{d.tarotPip}({TAROT_SUIT_ELEMENT[d.tarotSuit]})</td>
            <td>{d.tarotTitle}</td>
            <td>{d.tarotMeaning}</td>
            <td>{(pointDecans[d.greek] || []).map((id) => (referenceLayout ? EGYPT_POINT_SHORT[id] : EGYPT_POINT_CN[id]) || id).join("")}</td>
          </tr>
        ))}</tbody>
      </SharedTable>
      <p style={{ fontSize: 11, opacity: 0.62 }}>
        小阿卡那每花色 2–10（9 张）× 4 花色 = 36，与 36 旬双射；牌之「行星入座」按迦勒底制即该旬面主
        {school0.decanRuler === "chaldean" ? "（当前正是此制）" : "（当前旬主星制为三分性制，故「旬主」列与塔罗牌面的行星标注不再一致）"}。
      </p>
    </section>
  );
}

export function EgyptTalismanTab({
  decans, points, ascDecan, referenceLayout,
}: {
  decans: EgyptDecan[];
  points: EgyptPoint[];
  ascDecan: EgyptDecan | null;
  referenceLayout: boolean;
}) {
  const signName = (id: string) => egyptSignName(id, referenceLayout);
  const moon = points.find((p) => p.id === "Moon");
  const moonDecan = moon ? moon.decan || null : null;
  const ascTal = ascDecan ? talismanByDecan(ascDecan.greek) : null;
  const moonTal = moonDecan ? talismanByDecan(moonDecan.greek) : null;
  const ascImage = ascDecan ? decanImageAt(ascDecan.greek) : null;
  return (
    <section className={referenceLayout ? "egypt-reference-card" : undefined}>
      <h4>赫尔墨斯护符</h4>
      <section aria-label="埃及护符择时" className={referenceLayout ? "egypt-talisman-timing" : undefined} style={{ fontSize: 12, lineHeight: 1.9 }}>
        <div style={{ fontWeight: 600 }}>本盘择时</div>
        {ascDecan ? (
          <div>
            上升正当第 {ascDecan.number} 旬（{signName(ascDecan.signId)}{ascDecan.decanInSign}）
            {ascTal ? <span> → 此刻宜作「{ascTal.secretName}」护符，主 {ascTal.bodyPart}、御 {ascTal.disease}。</span> : null}
          </div>
        ) : <div style={{ opacity: 0.65 }}>无上升数据，无法判「旬当上升」之候。</div>}
        {moonDecan ? (
          <div>
            月行第 {moonDecan.number} 旬（{signName(moonDecan.signId)}{moonDecan.decanInSign}）
            {moonTal ? <span> → 兼合「{moonTal.secretName}」之候，主 {moonTal.bodyPart}。</span> : null}
          </div>
        ) : null}
        {ascDecan && ascImage ? (
          <div>所升之象：{ascImage.image}{ascImage.effect ? <span> —— {ascImage.effect}</span> : <span style={{ opacity: 0.55 }}> —— （原文未给所主）</span>}</div>
        ) : null}
        {ascDecan && moonDecan && ascDecan.greek === moonDecan.greek ? (
          <div style={{ color: "var(--xy-accent)" }}>上升与月同落一旬 —— 两候并至，古法以为最得时。</div>
        ) : null}
        {referenceLayout && <div style={{ fontSize: 11, opacity: 0.62, marginTop: 3, lineHeight: 1.7 }}>成时之候取「该旬正当上升」与「月行至该旬」两条本盘可判者；其余候（旬主星尊贵、避月受损等）另见格局与行星页，此处不重复陈列，也不代为裁断。</div>}
      </section>
      <h5>三十六旬 · 象与用</h5>
      <div aria-label="埃及三十六旬象与用" style={{ display: "grid", gap: 6 }}>
        {decans.map((d) => {
          const tal = talismanByDecan(d.greek);
          const img = decanImageAt(d.greek);
          return (
            <div key={`img-${d.greek}`} style={{
              padding: "6px 8px", borderRadius: 6, fontSize: 12,
              border: "1px solid var(--xy-border)",
              background: ascDecan && ascDecan.greek === d.greek ? "var(--xy-accent-soft)" : "transparent",
            }}>
              <div style={{ fontWeight: 600 }}>第 {d.number} 旬 · {signName(d.signId)}{d.decanInSign}
                <span style={{ opacity: 0.7, fontWeight: 400 }}> · 秘名 {tal ? tal.secretName : "待核"}</span>
              </div>
              <div>象：{img?.image || "—"}</div>
              <div style={{ opacity: img?.effect ? 1 : 0.55 }}>所主：{img?.effect || "（原文未给）"}</div>
              <div style={{ opacity: 0.82 }}>护：{tal ? tal.bodyPart : "待核"} · 御 {tal ? tal.disease : "待核"}</div>
            </div>
          );
        })}
      </div>
      <p style={{ fontSize: 11, opacity: 0.62 }}>{referenceLayout && <>秘名刻于护符,佩戴以护对应身体部位、御对应疾病;逐旬载体抄本差异大,多标「待核」。<br /></>}{DECAN_IMAGE_NOTE}</p>
      <h5>黄道外星座之效验</h5>
      <SharedTable density="compact" containerProps={{ style: referenceLayout ? { overflowX: "auto", maxWidth: "100%" } : undefined }} aria-label="埃及黄道外星座之效验" className={referenceLayout ? "egypt-wrapping-table" : undefined}>
        <thead><tr><th>星座</th><th>效验</th></tr></thead>
        <tbody>{EXTRA_ZODIAC_FIGURES.map((f) => (
          <tr key={f.en}><td>{f.cn} <span style={{ opacity: 0.6 }}>{f.en}</span></td><td>{f.effect}</td></tr>
        ))}</tbody>
      </SharedTable>
      <p style={{ fontSize: 11, opacity: 0.62 }}>{EXTRA_ZODIAC_NOTE}</p>
    </section>
  );
}

export function EgyptDegreeTab({ chartData, view, referenceLayout }: {
  chartData: unknown;
  view: EgyptView;
  referenceLayout: boolean;
}) {
  const signName = (id: string) => egyptSignName(id, referenceLayout);
  const rows = egyptDegreeRows(chartData, view);
  return (
    <section className={referenceLayout ? "egypt-reference-card" : undefined}>
      <h4>度数细分</h4>
      {rows.length && egyptDegreeAny(rows) ? (
        <SharedTable density="compact" containerProps={{ style: { overflowX: "auto" } }} aria-label="埃及度数细分表">
          <thead><tr>
            <th>点</th><th>所落旬</th><th>旬主</th><th>十度分(Darijan)</th>
            <th>单度主星</th><th>度质</th><th>特殊度</th>
          </tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id}>
              <td><span className="inline-flex items-center gap-1"><EgyptPlanetGlyph id={r.id} reference={referenceLayout} />{(referenceLayout ? EGYPT_POINT_SHORT[r.id] : EGYPT_POINT_CN[r.id]) || r.id}</span></td>
              <td>{r.decanNumber === null ? "—" : `第${r.decanNumber}旬 ${signName(r.signId)}${r.decanInSign}`}</td>
              <td>{r.decanNumber !== null ? <EgyptPlanetGlyph id={r.decanRuler} reference={referenceLayout} /> : r.decanRuler}</td>
              <td>{r.darijan ? referenceLayout ? <><EgyptPlanetGlyph id={r.darijan} reference /> {EGYPT_POINT_SHORT[r.darijan] || r.darijan}</> : <><EgyptPlanetGlyph id={r.darijan} /> {EGYPT_POINT_CN[r.darijan] || r.darijan}</> : "—"}</td>
              <td>{r.monomoiria ? referenceLayout ? <><EgyptPlanetGlyph id={r.monomoiria} reference /> {EGYPT_POINT_SHORT[r.monomoiria] || r.monomoiria}</> : <><EgyptPlanetGlyph id={r.monomoiria} /> {EGYPT_POINT_CN[r.monomoiria] || r.monomoiria}</> : "—"}</td>
              <td>{DEGREE_QUALITY_CN[r.degreeQuality] || (r.degreeQuality ? `${r.degreeQuality}度` : "—")}</td>
              <td>{r.special || "—"}</td>
            </tr>
          ))}</tbody>
        </SharedTable>
      ) : (
        <p role="status">本盘暂无数级细分数据（需先起本命盘）。</p>
      )}
      <p style={{ fontSize: 11, opacity: 0.62 }}>
        本页为只读回显：各量均由排盘时一并算出（度质表、单度主星表、十度分表皆源出埃及度级传统），此处不另设控件、不重复计算。
        <br />「所落旬 / 旬主」随「设置」页签的流派口径变动；其余各列由排盘参数决定，与埃及流派轴无关。
      </p>
    </section>
  );
}
