import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { FieldSelect } from "../../components/shared";
import { shiftAstroCivilTime, type AstroCivilStep } from "../shared/civilTime";
import {
  MUNDANE_CAPITALS,
  MUNDANE_HORARY_KINDS,
  MUNDANE_HOUSE_MEANINGS,
  MUNDANE_MAIN_PLANET_CN,
  SIGN_KEYS,
  computeAngularity,
  describePriceQuestion,
  describeSolunar,
  describeWarQuestion,
  describeWeatherQuestion,
  isDormantChart,
  rulerDeathSignature,
  yearLabel,
} from "../../platform/mundane/index";
import {
  pcn,
  signCnOf,
  type MundaneBackendTask,
  type MundaneCapital,
  type MundaneFacts,
  type MundaneHoraryKindItem,
  type MundaneRectificationRow,
} from "./mundaneTypes";
import {
  Block,
  DANGER,
  MUTED,
  Missing,
  MundaneSkeletonBlock,
  MundaneSpecialAxesBlock,
  MundaneWeatherBlock,
  noteStyle,
  rowStyle,
  titleStyle,
} from "./MundaneSharedBlocks";

const mainPlanetCn = MUNDANE_MAIN_PLANET_CN as Record<string, string | undefined>;
const houseMeanings = MUNDANE_HOUSE_MEANINGS as Record<number, string | undefined>;

export function MundaneRegionOverviewBlocks({
  facts,
  type,
  referenceLayout,
  eventDate,
  eventTime,
  rectYearPick,
  rectYears,
  rectification,
  relocCity,
  relocated,
  onChangeEventMoment,
  onEventError,
  onRectYearPickChange,
  onRectYearsChange,
  onRunRectification,
  onRunRelocation,
}: {
  facts: MundaneFacts | null;
  type: string;
  referenceLayout: boolean;
  eventDate: string;
  eventTime: string;
  rectYearPick: number;
  rectYears: number[];
  rectification: MundaneBackendTask<MundaneRectificationRow[]>;
  relocCity: string;
  relocated: MundaneBackendTask<MundaneFacts>;
  onChangeEventMoment: (next: { date: string; time: string }) => void;
  onEventError: (message: string) => void;
  onRectYearPickChange: (year: number) => void;
  onRectYearsChange: (years: number[]) => void;
  onRunRectification: () => void;
  onRunRelocation: (city: MundaneCapital) => void;
}) {
  const capitals = MUNDANE_CAPITALS as MundaneCapital[];
  return (
    <>
      <Block title="地区盘 · 12 世俗宫">
        {facts && facts.houses ? (
          <div style={rowStyle}>
            {Array.from({ length: 12 }, (_, i) => i + 1).map(h => {
              const hi = facts.houses?.[h];
              const occ = ((hi && hi.planets) || []).filter(k => Boolean(mainPlanetCn[k])).map(k => pcn(k));
              return <div key={h}>{`${h}. ${houseMeanings[h]} · ${hi && hi.sign ? signCnOf(hi.sign) : "—"} · 宫内星：${occ.length ? occ.join("、") : "—"}`}</div>;
            })}
          </div>
        ) : <Missing what="当前星盘没有宫位数据" />}
      </Block>

      <Block title="时刻校正 · 重定位四轴">
        {facts && facts.meta ? (
          <>
            <div style={rowStyle}>
              {`当前上升 ${facts.meta.ascSign ? signCnOf(facts.meta.ascSign) : "—"} ${facts.meta.ascDegree != null ? `${Number(facts.meta.ascDegree).toFixed(2)}°` : ""}；当前天顶 ${facts.meta.mcLon != null ? signCnOf(SIGN_KEYS[Math.floor((((facts.meta.mcLon % 360) + 360) % 360) / 30)]) : "—"} ${facts.meta.mcLon != null ? `${((((facts.meta.mcLon % 360) + 360) % 360) % 30).toFixed(2)}°` : ""}`}
            </div>
            <div style={noteStyle}>四轴对时刻极敏感（上升约 4 分钟移 1°）。</div>
          </>
        ) : <Missing what="请先起盘查看四轴" />}
        {referenceLayout && <>
          <div style={{ display: "flex", gap: 5, flexWrap: "wrap", marginTop: 6 }}>
            {([[-30, "−30分"], [-5, "−5分"], [-1, "−1分"], [1, "+1分"], [5, "+5分"], [30, "+30分"]] as Array<[number, string]>).map(([minutes, label]) => (
              <ShadcnButton variant="outline" size="compact" key={minutes} type="button" onClick={() => {
                try { onChangeEventMoment(shiftAstroCivilTime(eventDate, eventTime, `${Math.abs(minutes)}m` as AstroCivilStep, minutes < 0 ? -1 : 1)); }
                catch (e) { onEventError(String(e)); }
              }}>{label}</ShadcnButton>
            ))}
          </div>
          <div style={{ ...noteStyle, marginTop: 6 }}>平移建置时刻并重排；取历史事件年比较返照上升与本盘四轴。</div>
          <div style={{ ...titleStyle, marginTop: 10 }}>事件年反推 · 返照收敛检验</div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <ShadcnInput type="number" aria-label="事件检验年份" min={-3000} max={3000} value={rectYearPick} onChange={e => onRectYearPickChange(Number(e.target.value))} className="h-7 w-[95px] px-1.5 text-xs" />
            <ShadcnButton variant="outline" size="compact" type="button" onClick={() => {
              if (Number.isInteger(rectYearPick) && rectYearPick >= -3000 && rectYearPick <= 3000 && rectYears.length < 8 && !rectYears.includes(rectYearPick)) {
                onRectYearsChange([...rectYears, rectYearPick]);
              }
            }}>＋加入</ShadcnButton>
            <ShadcnButton variant="outline" size="compact" type="button" disabled={rectification.busy} onClick={onRunRectification}>{rectification.busy ? "检验中…" : "检验"}</ShadcnButton>
          </div>
          <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 5 }}>
            {rectYears.map(year => (
              <ShadcnButton variant="outline" size="compact" key={year} type="button" aria-label={`移除事件年 ${year}`} onClick={() => onRectYearsChange(rectYears.filter(item => item !== year))}>{yearLabel(year)} ×</ShadcnButton>
            ))}
          </div>
          {!rectYears.length && <div style={noteStyle}>选择历史事件年，最多 8 个。</div>}
          {rectification.err && <div role="alert" style={{ ...noteStyle, color: DANGER }}>{rectification.err}</div>}
          {rectification.data && <div style={rowStyle}>
            {rectification.data.map(row => <div key={row.year}>{`${yearLabel(row.year)} 返照上升 ${((row.asc % 30 + 30) % 30).toFixed(1)}° ${row.hits.length ? `命中${row.hits.join("/")}` : "未中轴"}`}</div>)}
            <div>{`收敛度 ${rectification.data.filter(row => row.hits.length).length}/${rectification.data.length}（返照上升合本盘四轴 ±3°）`}</div>
          </div>}
        </>}
        <div style={{ ...titleStyle, marginTop: 10 }}>重定位四轴（换地点 · 同时刻）</div>
        {referenceLayout ? (
          <div>选择首都重定位 <FieldSelect ariaLabel="选择首都重定位" value={relocCity} disabled={relocated.busy} onChange={value => {
            const city = capitals.find(item => item.cn === value);
            if (city) onRunRelocation(city);
          }} options={[{ value: "", label: "选择首都" }, ...capitals.map(city => ({ value: city.cn, label: city.cn }))]} /></div>
        ) : (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>
            {capitals.slice(0, 6).map(c => (
              <ShadcnButton variant="outline" size="compact" key={c.cn} type="button" disabled={relocated.busy} onClick={() => onRunRelocation(c)}>{`重定位到${c.cn}`}</ShadcnButton>
            ))}
          </div>
        )}
        {relocated.err ? <div style={{ ...noteStyle, color: DANGER }}>{relocated.err}</div> : null}
        {relocated.data?.meta ? <div style={rowStyle}>
          <div>{`${relocCity} 上升 ${relocated.data.meta.ascSign ? signCnOf(relocated.data.meta.ascSign) : "—"} ${((((relocated.data.meta.ascLon ?? 0) % 30) + 30) % 30).toFixed(2)}°`}</div>
          <div>{`${relocCity} 天顶 ${signCnOf(SIGN_KEYS[Math.floor(((((relocated.data.meta.mcLon ?? 0) % 360) + 360) % 360) / 30)])} ${((((relocated.data.meta.mcLon ?? 0) % 30) + 30) % 30).toFixed(2)}°`}</div>
          <div style={noteStyle}>保黄经星位不变，仅四轴和宫位随地点重算。</div>
        </div> : !referenceLayout && <Missing what="重定位四轴（请选择目标城市后计算）" />}
      </Block>

      {facts ? <MundaneSkeletonBlock facts={facts} /> : null}
      {facts ? <MundaneWeatherBlock facts={facts} type={type} /> : null}
      {facts ? <MundaneSpecialAxesBlock facts={facts} /> : null}
    </>
  );
}

export function MundaneSolunarOverviewBlock({
  solunarTypeKey,
  solunarWeights,
  solunarOrb,
  facts,
  referenceLayout,
  ingressRoot,
  onRunIngressRoot,
}: {
  solunarTypeKey: string;
  solunarWeights: string;
  solunarOrb: number;
  facts: MundaneFacts | null;
  referenceLayout: boolean;
  ingressRoot: MundaneBackendTask<{ moment: string }>;
  onRunIngressRoot: (eventKey: string, kind: "solunar" | "vedic") => void;
}) {
  const st = describeSolunar(solunarTypeKey, solunarWeights);
  if (!st) return <Block title="恒星派入境 · 概览"><Missing what="盘种（未知 key）" /></Block>;
  const dormant = facts ? isDormantChart(facts, solunarOrb) : null;
  return (
    <Block
      title="恒星派入境 · 概览"
      extra={!referenceLayout && <ShadcnButton variant="outline" size="compact" type="button" onClick={() => onRunIngressRoot("", "solunar")} disabled={ingressRoot.busy}>{ingressRoot.busy ? "求根中…" : "排恒星入境盘"}</ShadcnButton>}
    >
      <div style={rowStyle}>{`盘种：${st.cn}`}</div>
      <div style={rowStyle}>{`有效期：${st.span} · 相对强度 ${st.weight}（口径 ${st.weightsCn}）`}</div>
      <div style={noteStyle}>体系：恒星黄道 Fagan/Bradley 差值 · Campanus 卯酉圈量角化 · 角化压倒宫义。</div>
      {ingressRoot.err ? <div style={{ ...noteStyle, color: DANGER }}>{ingressRoot.err}</div> : null}
      {ingressRoot.data ? <div style={rowStyle}>{`入境时刻 ${ingressRoot.data.moment}（恒星黄道 Fagan/Bradley · Campanus）`}</div> : <Missing what="入境时刻（请点击「排恒星入境盘」计算）" />}
      {dormant == null
        ? <Missing what="休眠判定（需传入按恒星黄道 + Campanus 排出的本盘）" />
        : <div style={rowStyle}>{dormant
          ? `休眠盘：无行星入角（容许 ${solunarOrb}°）——本盘无信息，实务可略过，看下一级时间盘。`
          : "活跃盘：有行星入角，见「角化」页。"}</div>}
      <div style={noteStyle}>时间降阶：年=Capsolar → 季=最近非休眠季太阳入境 → 月=Caplunar → 周=最近非休眠月入境。</div>
    </Block>
  );
}

interface AngularityRow {
  planet: string;
  axisCn: string;
  dist: number;
  strong?: boolean;
  foreground?: boolean;
  omen?: { text: string };
}

export function MundaneSolunarAngularityBlock({ facts, solunarOrb }: { facts: MundaneFacts | null; solunarOrb: number }) {
  if (!facts) return <Block title="角化 Mundoscope"><Missing what="请先起盘" /></Block>;
  const ang = computeAngularity(facts, solunarOrb);
  if (!ang) return <Block title="角化 Mundoscope"><Missing what="本盘（缺行星/宫）" /></Block>;
  const death = rulerDeathSignature(facts, solunarOrb);
  const colorOf = (r: AngularityRow) => (r.strong ? DANGER : (r.foreground ? "var(--xy-warning)" : MUTED));
  const rows = ang.rows as AngularityRow[];
  return (
    <Block title={`角化 Mundoscope（容许 ${ang.orb}°）`}>
      <div style={noteStyle}>卯酉圈等分量各星到四轴角距——恒星派实务几乎只看「谁紧合四轴」；≤1° 尤强。</div>
      {rows.map(r => (
        <div key={r.planet} style={{ ...rowStyle, color: colorOf(r) }}>
          {`${pcn(r.planet)} 距${r.axisCn} ${r.dist.toFixed(1)}°${r.strong ? "（尤强）" : ""}${r.foreground && r.omen ? ` → ${r.omen.text}` : ""}`}
        </div>
      ))}
      {death ? <div style={{ ...rowStyle, color: DANGER, fontWeight: 700 }}>复合判据命中：土星与太阳皆在角且彼此无相位。</div> : null}
    </Block>
  );
}

interface ScoreItem { cn: string; v: number }
interface WealthItem { house: number; strength: { cn: string; score: number; items: ScoreItem[] } }
interface WeatherAngularItem { planet: string; cn: string; house: number; text: string }

export function MundaneHoraryBlock({ facts, mhKind }: { facts: MundaneFacts | null; mhKind: string }) {
  if (!facts) return <Block title="世运问判"><Missing what="请先起盘" /></Block>;
  const kinds = MUNDANE_HORARY_KINDS as MundaneHoraryKindItem[];
  const kindCn = kinds.find(k => k.key === mhKind)?.cn || mhKind;
  return (
    <Block title={`世运问判 · ${kindCn}`}>
      {mhKind === "war" ? (() => {
        const w = describeWarQuestion(facts);
        if (!w) return <Missing what="一宫主/七宫主（本盘缺宫主）" />;
        const usItems = w.us.items as ScoreItem[];
        const themItems = w.them.items as ScoreItem[];
        return (
          <>
            <div style={rowStyle}>{`己方（一宫主）${w.us.cn} 得分 ${w.us.total}${usItems.length ? `（${usItems.map(it => `${it.cn} ${it.v > 0 ? `+${it.v}` : it.v}`).join("，")}）` : ""}`}</div>
            <div style={rowStyle}>{`敌方（七宫主）${w.them.cn} 得分 ${w.them.total}${themItems.length ? `（${themItems.map(it => `${it.cn} ${it.v > 0 ? `+${it.v}` : it.v}`).join("，")}）` : ""}`}</div>
            <div style={rowStyle}>{`月亮（公众/事态）得分 ${w.moon ? w.moon.score : "暂无数据"}`}</div>
            <div style={rowStyle}>{w.verdict.text}</div>
            <div style={noteStyle}>{w.note}</div>
          </>
        );
      })() : mhKind === "weather" ? (() => {
        const wq = describeWeatherQuestion(facts);
        if (!wq) return <Missing what="本盘（缺行星）" />;
        const angular = wq.angular as WeatherAngularItem[];
        return (
          <>
            <div style={rowStyle}>{`月所在宿：${wq.moonMansion || "暂无数据"}`}</div>
            {angular.length
              ? angular.map(a => <div key={a.planet} style={rowStyle}>{`临角 ${a.cn}（第${a.house}宫）：${a.text}`}</div>)
              : <div style={rowStyle}>无行星临角。</div>}
            <div style={rowStyle}>{wq.tone}</div>
            <div style={noteStyle}>{wq.note}</div>
          </>
        );
      })() : (() => {
        const pq = describePriceQuestion(facts);
        if (!pq) return <Missing what="二/八/十一宫主（本盘缺宫主）" />;
        const wealth = pq.wealth as WealthItem[];
        return (
          <>
            {wealth.map(x => (
              <div key={x.house} style={rowStyle}>
                {`第 ${x.house} 宫主（财货）${x.strength.cn} 得分 ${x.strength.score}${x.strength.items.length ? `（${x.strength.items.map(it => `${it.cn} ${it.v > 0 ? `+${it.v}` : it.v}`).join("，")}）` : ""}`}
              </div>
            ))}
            <div style={rowStyle}>{pq.trend.text}</div>
            <div style={{ ...rowStyle, color: pq.cropRisk ? DANGER : undefined }}>{pq.cropNote}</div>
            <div style={noteStyle}>{pq.note}</div>
          </>
        );
      })()}
    </Block>
  );
}
