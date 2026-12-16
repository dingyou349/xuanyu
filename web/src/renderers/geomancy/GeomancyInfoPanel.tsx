import { KeyValueRow as SharedKeyValueRow } from "@/components/shared/KeyValueRow";
import { Button as ShadcnButton } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { InspectorSection } from "@/components/workbench/InspectorSection";
import { useState } from "react";
import { readPlanetaryChart } from "../../platform/geomancy/planetary";
import { GeoMancyFigureMarks } from "./GeomancyFigureMarks";
import { OduTable, PerfectionDirection, ShieldTenancy } from "./GeomancyReferenceDetails";
import { FieldSelect, TabPanelGroup } from "../../components/shared/index";
import { object } from "../../utils/resultValue";
import { GEOMANCY_GRANULAR, GEOMANCY_QUESTION_TYPES, GEOMANCY_ZODIACS } from "../../platform/geomancy/options";
import { GEOMANCY_HISTORY_VISIBLE_MAX, geomancyHistoryReplay, type GeomancyHistoryState } from "../../platform/geomancy/history";
import type { TriangleSchool } from "../../platform/geomancy/displayPreferences";

const PERF: Record<string, string> = { occupation: "入主成局", conjunction: "会合成局", mutation: "互变成局", translation: "传递成局", none: "未成局" };
const ASP: Record<string, string> = { conjunction: "合", sextile: "六分(吉)", square: "刑(凶)", trine: "拱(吉)", opposition: "冲", none: "无相位" };
const TONE: Record<string, string> = { good: "吉", bad: "凶", mid: "中" };
const COURT: Record<string, string> = { all_good: "吉,自天佑之,吉无不利", end_good_delay: "终吉,但会延迟或出问题", end_good_hard: "终吉,但漫长曲折或事倍功半", gain_not_self: "求而可得,非利于己,行道偏欹", no_success_has_end: "无成有终", well_unused: "井渫不食,为我心恻,可用汲,受福", all_bad: "凶", unlisted: "传本表未载此组合,当具体分析" };
const VALIDITY: Record<string, string> = { not_asked_or_decided: "首图龙尾:此事不问,或事主已自决", deceit: "首图红色:自欺、隐瞒、有意欺骗", deceive_quesited: "首图红色且两指示卦有精准相位:事主有意欺骗对象", insufficient_info: "首图失去:信息不足", question_not_real: "首图群众:所问非事主真实之问,宜重新提问", false_question: "一宫群众并十一宫红色:问题虚假,宜重新提问" };
const DOMAINS = ["爱情", "财富", "事业", "健康", "诉讼", "旅行", "失物", "是否", "时机", "总性"];
const TURN_HOUSE_LABELS = ["一命", "二财", "三兄弟", "四田宅", "五子女", "六疾厄", "七夫妻", "八疾死", "九迁移", "十官禄", "十一福德", "十二玄秘"];
const COMP: Record<string, string> = { simple: "全同", demi_simple: "半同(同行星)", compound: "互反", capitular: "同首(火行)" };
const SUCCESS: Record<string, string> = { occur_both_good: "事件发生,双方都好", occur_querent_better: "事件发生,事主更好", occur_quesited_better: "事件发生,对象更好", occur_both_bad: "事件发生,双方都不好", fail_both_good: "事件不发生,双方都好", fail_querent_better: "事件不发生,事主更好", fail_quesited_better: "事件不发生,对象更好", fail_both_bad: "事件不发生,双方都不好", not_covered: "传本表只列吉凶两态,此局有「中」图,当具体分析" };
const ELEMENT: Record<string, string> = { Fire: "火", Air: "风", Water: "水", Earth: "土" };
const GRADE: Record<string, string> = { full: "最强", assist: "辅助", stall: "停滞", weak: "无力" };
const TRIANGLE_MEANINGS: Record<TriangleSchool, string[]> = {
  recent: ["事主当下的自我状况和条件状况", "事件目前情况,或对象状态", "事主所处环境状况,或问题中环境地点", "事主生命中他人的互动、相互作用,或问题中其他人的状态"],
  renaissance: ["事主当下的自我状况和条件状况", "事主未来的自我状况和条件状况", "事主当下环境状况,或对象当下状态", "环境或对象未来的发展状况"],
};
const SCOPE: Record<string, string> = { shield16: "全盘十六图", mothers: "四母", houses12: "十二宫" };
const value = (v: unknown) => typeof v === "string" || typeof v === "number" ? String(v) : "";
const list = (v: unknown): unknown[] => Array.isArray(v) ? v : [];
const objectList = (v: unknown): Record<string, unknown>[] => list(v).map(object);
const parity = (v: unknown, even: string, odd: string) => v === "even" ? even : v === "odd" ? odd : "—";

function figureNames(r: Record<string, unknown>) {
  const names = new Map<string, string>();
  list(r.figures16).forEach((raw) => {
    const fig = object(raw);
    if (value(fig.nameEn)) names.set(value(fig.nameEn), value(fig.displayName) || value(fig.nameEn));
  });
  return (v: unknown) => names.get(value(v)) || value(v);
}

function Figure({ figure, title }: { figure: unknown; title: string }) {
  const f = object(figure);
  const name = value(f.nameZh) || value(f.nameEn) || "—";
  const alternate = value(f.displayName) || value(f.nameEn);
  return <div className="xy-geomancy-info-figure" data-judge={title === "判官" || undefined}>
      {Array.isArray(f.dots) && f.dots.length === 4 && f.dots.every((dot: unknown) => dot === 0 || dot === 1) &&
        <GeoMancyFigureMarks name={name} dots={f.dots} style="dots" decorative />}
      <div className="xy-geomancy-info-figure-body">
        <span className="xy-geomancy-info-figure-role">{title}</span>
        <p><strong>{name}</strong>{alternate && alternate !== name && <small> {alternate}</small>}</p>
        <small>{[f.planetZh, f.elementZh, f.signZh, f.keywordsZh].map(value).filter(Boolean).join(" · ")}</small>
      </div>
  </div>;
}

function Flow({ r }: { r: Record<string, unknown> }) {
  const t = object(r.technique);
  if (!Object.keys(t).length) return <p>暂无判读技法。</p>;
  const rules = object(t.validity).rules;
  const hits = objectList(rules).filter((entry) => Boolean(entry.hit));
  const c = object(t.court_verdict), left = object(c.left), judge = object(c.judge), right = object(c.right);
  const parity = object(t.points_parity), path = object(t.via_puncti), detail = object(t.perfection_detail), rp = object(t.reconciler_parity);
  const perfect = Boolean(t.perfection && t.perfection !== "none");
  const companions = objectList(t.company).filter((entry) => Boolean(entry.type) && entry.type !== "none");
  const court = Object.keys(c).length ? `${TONE[value(left.tone_class)] || "—"}${TONE[value(judge.tone_class)] || "—"}${TONE[value(right.tone_class)] || "—"} → ${COURT[value(c.verdict_code)] || value(c.verdict_code)}` : "—";
  const steps = [
    ["验卦盘有效", hits.length ? hits.map((x) => VALIDITY[value(x.code)] || value(x.code) || "有命中规则").join("；") : Array.isArray(rules) && rules.length === 5 && objectList(rules).every((x) => x.hit === false) ? "五则皆过,卦盘可判" : "—"],
    ["定主题之宫", r.primaryHouse ? `问类主宫 第 ${r.primaryHouse} 宫` : "—"],
    ["取两指示星", r.querentHouse && r.primaryHouse ? `问者 第 ${r.querentHouse} 宫 · 所问 第 ${r.primaryHouse} 宫` : "—"],
    ["看法庭三角", court],
    ["查完美", perfect ? PERF[value(t.perfection)] || value(t.perfection) : t.perfection_by_aspect && t.perfection_by_aspect !== "none" ? `借相位(${ASP[value(t.perfection_by_aspect)] || value(t.perfection_by_aspect)})成局` : t.perfection === "none" ? "未成局" : "—"],
    ["查阻碍", t.prohibition ? `第 ${t.prohibition} 宫强凶图阻断` : t.prohibition === null ? "无阻碍" : "—"],
    ["相位与同伴", t.aspect ? `${ASP[value(t.aspect)] || value(t.aspect)}${!Array.isArray(t.company) ? "；同伴 —" : companions.length ? `；同伴 ${companions.length} 对` : "；无同伴"}` : "—"],
    ["吉凶动静(位置)", object(t.locus_quesited).label ? `所问落${object(t.locus_quesited).label}` : "—"],
    ["自然共主", t.natural_cosignificator ? "月亮(判官属月亮系)" : t.natural_cosignificator === null || t.natural_cosignificator === false ? "不涉" : "—"],
    ["点之路·点数", `${Object.keys(path).length ? (path.through === true ? "点之路贯通" : path.through === false && path.broken_at ? `断于${path.broken_at}` : "—") : "—"}；${parity.parity === "even" ? "总点偶→是/稳" : parity.parity === "odd" ? "总点奇→否/动" : "—"}`],
    ["看宣判(补卦)", rp.figure ? `${rp.figure}·${rp.parity === "even" ? "偶→偏实" : rp.parity === "odd" ? "奇→偏虚" : "—"}` : object(r.settings).reconciler === false ? "不取调和者" : "—"],
    ["综合断", detail.via_figure ? `经中介成局(${Array.isArray(detail.via_figure) ? detail.via_figure.join("、") : detail.via_figure})` : perfect ? "直接成局" : t.perfection === "none" ? "未见成局之路" : "—"],
  ];
  return <section className="xy-geomancy-info-card"><h4>判读流程 · 12步</h4><ol className="xy-geomancy-flow">{steps.map(([label, text]) => <li key={label}><strong>{label}</strong><span>{text}</span></li>)}</ol></section>;
}

function Technique({ r, onSelectTriad, turnTo, turnDisabled, onTurnChange, triangleSchool, onTriangleSchoolChange }: {
  r: Record<string, unknown>; onSelectTriad?: (index: number) => void; turnTo?: number; turnDisabled?: boolean;
  onTurnChange?: (turn: number | undefined) => void;
  triangleSchool: TriangleSchool; onTriangleSchoolChange?: (school: TriangleSchool) => void;
}) {
  const t = object(r.technique), settings = object(r.settings), fn = figureNames(r);
  if (!Object.keys(t).length) return <p>暂无判读技法。</p>;
  const pp = object(t.points_parity), timing = object(t.timing), quantity = object(timing.quantity);
  const cv = object(t.court_verdict), left = object(cv.left), judge = object(cv.judge), right = object(cv.right);
  const vc = object(t.validity), rules = vc.rules, hits = objectList(rules).filter((item) => Boolean(item.hit));
  const pd = object(t.perfection_detail), locQ = object(t.locus_quesited), locMe = object(t.locus_querent);
  const motus = object(t.motus), companions = objectList(t.company).filter((item) => Boolean(item.type) && item.type !== "none");
  const success = object(t.success), greek = object(t.greek_points), rp = object(t.reconciler_parity);
  const via = object(t.via_puncti), viaElements = object(t.via_elements), elements = object(object(t.element_supply).elements);
  const tenancy = objectList(t.tenancy).filter((item) => typeof item.position === "number" && item.position >= 13 && Boolean(item.figure));
  const present = (key: string) => Object.prototype.hasOwnProperty.call(t, key);
  const perfection = t.perfection && t.perfection !== "none" ? PERF[value(t.perfection)] || value(t.perfection)
    : t.perfection_by_aspect && t.perfection_by_aspect !== "none" ? `借相位(${ASP[value(t.perfection_by_aspect)] || value(t.perfection_by_aspect)})成局`
      : t.perfection === "none" ? "未成局" : "—";
  const courtFigure = (label: string, x: Record<string, unknown>) => `${label}${fn(x.figure) || "—"}(${TONE[value(x.tone_class)] || "—"})`;
  const specialCourt = cv.judge_special === "via" ? "法官为道路:事情变化剧烈、彻底转变；" : cv.judge_special === "populus" ? "法官为群众:还是原样、影响因素过多；" : "";
  const court = Object.keys(cv).length ? `${specialCourt}${courtFigure("左证", left)} · ${courtFigure("法官", judge)} · ${courtFigure("右证", right)} → ${COURT[value(cv.verdict_code)] || value(cv.verdict_code) || "—"}` : "—";
  const locate = (x: Record<string, unknown>) => x.figure ? `${fn(x.figure)}(${({good: "吉", bad: "凶", neutral: "中性"} as Record<string, string>)[value(x.figure_tone)] || "—"})落第 ${value(x.house) || "—"} 宫 · ${value(x.label) || "—"}` : "—";
  const mediator = pd.via_figure ? `${(Array.isArray(pd.via_figure) ? pd.via_figure.map(fn) : [fn(pd.via_figure)]).join("、")}${pd.via_house != null ? `（第 ${Array.isArray(pd.via_house) ? pd.via_house.join("/") : pd.via_house} 宫）` : ""}${pd.mover ? `；${pd.mover === "querent" ? "问者" : pd.mover === "quesited" ? "所问" : value(pd.mover)}移就` : ""}`
    : pd.mover ? `${pd.mover === "querent" ? "问者" : pd.mover === "quesited" ? "所问" : value(pd.mover)}移就` : present("perfection_detail") ? "不适用" : "—";
  const lineNames: Record<string, string> = { fire: "火", air: "风", water: "水", earth: "土" };
  const viaText = Object.keys(viaElements).length ? Object.entries(lineNames).map(([key, label]) => {
    const part = object(viaElements[key]), end = object(part.terminus);
    if (part.traceable === false) return `${label}:法官此行阴爻,不可由此寻`;
    if (part.traceable === true && part.through === false) return `${label}:断于${value(part.broken_at) || "—"}`;
    if (part.traceable === true && part.through === true) return `${label}:至盾位${value(end.position) || "—"}${end.side === "self" ? "(我方)" : end.side === "other" ? "(对方)" : ""}`;
    return `${label}:—`;
  }).join("；") : "—";
  const supplyText = Object.keys(elements).length ? Object.entries(lineNames).map(([key, label]) => {
    const part = object(elements[key]);
    const level = part.level === "abundant" ? "充沛" : part.level === "scarce" ? "匮乏" : "—";
    const supply = part.supply === "self_supplied" ? "·自给" : part.supply === "borrowed" ? "·借贷" : "";
    return `${label}${value(part.active_count) || "—"}爻·${level}${supply}`;
  }).join("；") : "—";
  const rows: [string, string][] = [
    ["有效性", hits.length ? hits.map((x) => `${VALIDITY[value(x.code)] || value(x.code) || "有命中规则"}${x.book_note ? `（${value(x.book_note)}）` : ""}`).join("；") : Array.isArray(rules) && rules.length === 5 && objectList(rules).every((x) => x.hit === false) ? "五则皆过,卦盘可判" : "—"],
    ["法庭三角", court], ["完美", perfection],
    ["阻碍", t.prohibition ? `第 ${t.prohibition} 宫强凶图阻断` : present("prohibition") && t.prohibition === null ? "无阻碍" : "—"],
    ["点数是否", pp.total != null ? `总 ${pp.total} 点 · ${parity(pp.parity, "偶→是/稳", "奇→否/动")}（取样:${SCOPE[value(pp.scope)] || value(pp.scope) || "—"}）${pp.degenerate ? " · 该取样结构恒偶，不具判别力" : ""}` : "—"],
    ["应期", timing.unit ? `${timing.speed === "fast" ? "速" : timing.speed === "slow" ? "迟" : "—"} · 以「${timing.unit}」计${({fast: " · 角宫快", mid: " · 续宫中", slow: " · 果宫慢"} as Record<string, string>)[value(timing.angularity)] || ""}` : "—"],
    ["数量", quantity.label ? `${quantity.label}（总 ${value(quantity.total) || "—"} 点 · 域 ${value(quantity.min) || "—"}–${value(quantity.max) || "—"}）` : "—"],
    ["点之路", via.through === true ? `贯通(${list(via.path).map(fn).join("→")})` : via.through === false ? `断于${value(via.broken_at) || "—"}` : "—"],
    ["自然共主", t.natural_cosignificator ? "月亮(判官属月亮系)" : t.natural_cosignificator === null || t.natural_cosignificator === false ? "不涉" : "—"],
    ["位置", Object.keys(locQ).length ? `所问 ${locate(locQ)}；问者 ${locate(locMe)}` : "—"],
    ["移动", Array.isArray(motus.recurring) ? (motus.recurring.length ? objectList(motus.recurring).slice(0, 3).map((x) => `${fn(x.figure)}现于${list(x.houses).join("/")}宫(${value(x.count)}次)`).join("；") : "无重现") : "—"],
    ["中介", mediator],
    ["同伴", Array.isArray(t.company) ? (companions.length ? companions.map((x) => `宫${list(x.pair).join("/")}:${COMP[value(x.type)] || value(x.type)}`).join("；") : "无同伴") : "—"],
    ["成败判定", success.code ? `${success.has_perfection === true ? "有精准相位" : success.has_perfection === false ? "无精准相位" : "—"} · 事主${TONE[value(success.querent_tone)] || "—"} · 对象${TONE[value(success.quesited_tone)] || "—"} → ${SUCCESS[value(success.code)] || value(success.code)}` : "—"],
    ["得地", tenancy.length ? tenancy.map((x) => `${value(x.label)}${fn(x.figure)}入${ELEMENT[value(x.position_element)] || value(x.position_element)}位 · ${GRADE[value(x.grade)] || value(x.grade) || "—"}`).join("；") : "—"],
    ["寻源四线", viaText], ["元素法", supplyText],
    ["福点灵点", greek.fortune_house != null && greek.spirit_house != null ? `福点第 ${greek.fortune_house} 宫(总 ${value(greek.fortune_total) || "—"} 点)；灵点第 ${greek.spirit_house} 宫(阳爻 ${value(greek.spirit_total) || "—"})` : "—"],
    ["宣判", rp.figure ? `补卦 ${fn(rp.figure)}(${value(rp.points) || "—"} 点) · ${parity(rp.parity, "偶→偏实", "奇→偏虚")}` : settings.reconciler === false ? "不取调和者" : "—"],
  ];
  const trip = list(t.triplicities);
  return <section className="xy-geomancy-info-card"><h4>解读技法</h4>
    {settings.indicators_coincide === true && <p className="xy-geomancy-info-note">问者宫与所问宫同为第 {value(settings.quesited_house) || "—"} 宫：二指示星取自同一图，完美恒「入主」、相位恒「合」，此二项此时不具判别力。</p>}
    <dl>{rows.map(([label, text]) => <SharedKeyValueRow as="div" className="xy-geomancy-tech-row" key={label} label={<>{label}</>} value={<>{text}</>} />)}</dl>
    <section className="xy-geomancy-topic">
      <FieldSelect label="转宫（以某宫为新命宫）" value={turnTo == null ? "__none__" : String(turnTo)} disabled={turnDisabled || !onTurnChange}
        options={[{value:"__none__",label:"不转（本命起）"}, ...Array.from({length:12}, (_, index) => ({value:String(index + 1),label:`第 ${index + 1} 宫 · ${TURN_HOUSE_LABELS[index]}`}))]}
        onChange={(value) => onTurnChange?.(value === "__none__" ? undefined : Number(value))} />
      {Object.keys(object(r.derived)).length > 0 && (() => {
        const d = object(r.derived), f = object(d.figure);
        return <dl>
          {d.derived_querent_house != null && d.derived_quesited_house != null && <SharedKeyValueRow as="div" className="xy-geomancy-tech-row" label={<>派生指示</>} value={<>新命宫 {value(d.derived_querent_house)} → 所问宫 {value(d.derived_quesited_house)}</>} />}
          {!!d.perfection && <SharedKeyValueRow as="div" className="xy-geomancy-tech-row" label={<>派生完美</>} value={<>{PERF[value(d.perfection)] || value(d.perfection)}{d.perfection === "none" && d.perfection_by_aspect ? `（借${ASP[value(d.perfection_by_aspect)] || value(d.perfection_by_aspect)}成局）` : ""}</>} />}
          {!!d.aspect && <SharedKeyValueRow as="div" className="xy-geomancy-tech-row" label={<>派生相位</>} value={<>{ASP[value(d.aspect)] || value(d.aspect)}</>} />}
          {!!d.prohibition && <SharedKeyValueRow as="div" className="xy-geomancy-tech-row" label={<>派生阻碍</>} value={<>第 {value(d.prohibition)} 宫</>} />}
          {!!(f.name_zh || f.nameZh || f.nameEn || f.latin) && <SharedKeyValueRow as="div" className="xy-geomancy-tech-row" label={<>派生宫图</>} value={<>{value(f.name_zh || f.nameZh || f.nameEn || f.latin)}</>} />}
        </dl>;
      })()}
    </section>
    <section className="xy-geomancy-topic"><h5>随问类而定</h5><p>只由问者宫与所问宫的宫距决定，同一问类下恒同。</p><dl>
      <SharedKeyValueRow as="div" className="xy-geomancy-tech-row" label={<>相位</>} value={<>{ASP[value(t.aspect)] || value(t.aspect) || "—"}</>} />
      <SharedKeyValueRow as="div" className="xy-geomancy-tech-row" label={<>黄道宫三方</>} value={<>{trip.length > 1 ? `宫 ${trip.join("/")}` : "—"}</>} />
    </dl></section>
    {list(t.shield_triangles).length > 0 && <section className="xy-geomancy-info-extra"><h5>地占三角（四组）</h5>
      <RadioGroup<TriangleSchool> className="xy-geomancy-triangle-schools flex" aria-label="地占三角含义流派"
        value={triangleSchool} onValueChange={school => onTriangleSchoolChange?.(school)}>
        {([ ["recent", "近代传本"], ["renaissance", "弗卢德古本"] ] as [TriangleSchool, string][]).map(([school, label]) =>
          <RadioGroupItem variant="segment" nativeButton render={<button type="button" />} key={school} value={school}>{label}</RadioGroupItem>)}
      </RadioGroup>
      {list(t.shield_triangles).map((raw, i) => {
      const x = object(raw), apex = object(x.apex);
      const meaning = typeof x.index === "number" && Number.isInteger(x.index) && x.index >= 1 && x.index <= 4
        ? TRIANGLE_MEANINGS[triangleSchool][x.index - 1] : "";
      return <div key={i}><p>第{value(x.index) || "—"}三角：{list(x.base).map((entry) => fn(object(entry).figure)).join(" · ")} → {fn(apex.figure)}</p>
        {meaning && <p className="xy-geomancy-info-note">{meaning}</p>}</div>;
    })}<p className="xy-geomancy-info-note">静态以顶卦概括其果、底二卦为补充；动态按时间流看过去、现在、未来。</p></section>}
    <ShieldTenancy entries={t.tenancy} figureName={fn} />
    <PerfectionDirection direction={t.perfection_direction} figureName={fn} />
    {list(t.shield_triads).length > 0 && <details className="xy-geomancy-info-extra"><summary>亲缘三元（父·父→子）</summary>{list(t.shield_triads).map((raw, i) => {
      const x = object(raw);
      const content = <>{value(x.label)}：{list(x.parents).map(fn).join(" ⊕ ")} = {fn(x.child)}</>;
      return onSelectTriad && i < 7 && value(x.label)
        ? <ShadcnButton unstyled className="xy-geomancy-triad-link" type="button" key={i} aria-label={`显示${value(x.label)}的生成关系`} onClick={() => onSelectTriad(i)}>{content}</ShadcnButton>
        : <p key={i}>{content}</p>;
    })}</details>}
  </section>;
}

export function GeoMancyInfoPanel({ result, onSelectTriad, history, historyBusy = false, historyReplayReason, onReplay, turnTo, turnDisabled, onTurnChange, showUnicodeGlyph = false, triangleSchool = "recent", onTriangleSchoolChange, structuralCatalog = false }: {
  result: Record<string, unknown>; onSelectTriad?: (index: number) => void;
  turnTo?: number; turnDisabled?: boolean; onTurnChange?: (turn: number | undefined) => void;
  history?: GeomancyHistoryState; historyBusy?: boolean; historyReplayReason?: string; onReplay?: (entry: unknown) => void;
  showUnicodeGlyph?: boolean; triangleSchool?: TriangleSchool; onTriangleSchoolChange?: (school: TriangleSchool) => void;
  structuralCatalog?: boolean;
}) {
  const [tab, setTab] = useState("reading");
  const r = object(result.reading), er = object(r.astroErection), settings = object(r.settings);
  const scope = value(r.readingScope) || "L3", depth = ({ L0: 0, L1: 1, L2: 2, L3: 3, L4: 4 } as Record<string, number>)[scope] ?? 3;
  const ascLabel = GEOMANCY_GRANULAR.find((field) => field.key === "ascSource")?.options.find((option) => option.value === er.asc_source)?.label || value(er.asc_source);
  const zodiacLabel = GEOMANCY_ZODIACS.find((option) => option.value === r.zodiacSystem)?.label || value(r.zodiacSystem);
  const ascSummary = er.asc_source === "real_chart"
    ? `真实上升 ${value(er.sign_zh) || "—"}${typeof er.asc_deg_in_sign === "number" && Number.isFinite(er.asc_deg_in_sign) ? ` ${er.asc_deg_in_sign.toFixed(2)}°` : ""}`
    : `${er.asc_source && er.asc_source !== "h1_figure" ? value(er.figure) || "—" : value(object(r.ascendantFigure).nameZh) || "—"} · ${value(er.sign_zh) || value(r.ascendantSignZh) || "—"}`;
  const ifa = object(r.ifa);
  const structuralOnly = r.structuralOnly === true || r.profileId === "ifa" || settings.chart_mode === "ifa" || r.ifa != null;
  const structural = <section className="xy-geomancy-info-card"><h4>边界声明</h4>
    <p>{value(r.culturalNotice) || "独立圣传体系与地占仅在图形结构上同构；此处只作结构对照，不套用地占含义，也不构成该体系的占断。"}</p>
    {r.structuralOnly === true && !!ifa.label && <p>结构对照：{value(ifa.label)}{ifa.is_meji ? "（主形）" : ""}</p>}
    <p>本模式不出地占判定、解读技法与十二宫断语。</p>
  </section>;
  const summary = <>
    <section className="xy-geomancy-info-card"><h4>本占概要</h4>
      <dl className="xy-geomancy-overview">
        <SharedKeyValueRow as="div" layout={value(r.question) ? "stacked" : "inline"} label="问题" value={value(r.question) || "—"} />
        <SharedKeyValueRow as="div" label="问类" value={value(r.questionTypeZh) || GEOMANCY_QUESTION_TYPES.find(option => option.value === r.questionType)?.label || value(r.questionType) || "—"} />
        <SharedKeyValueRow as="div" label="上升" value={ascSummary} />
        <SharedKeyValueRow as="div" label="主宫" value={r.primaryHouse ? `第 ${r.primaryHouse} 宫` : "—"} />
      </dl>
    </section>
    <InspectorSection title="判定图形" className="xy-geomancy-info-card">
      <Figure title="判官" figure={r.judge} /><Figure title="调和者" figure={r.reconciler} /><Figure title="命主" figure={r.ascendantFigure} />
      {settings.reconciler_modes_coincide === true && <p className="xy-geomancy-info-note">调和者两种取法在此盘同值：顺铺下第一宫所盛即首母；转宫后问者指示星可能变化。</p>}
    </InspectorSection>
    {depth >= 1 && <Flow r={r} />}
    {depth >= 4 && <section className="xy-geomancy-info-card"><h4>占星定局(L4)</h4>{Object.keys(er).length ? <>
      <p>上升 {value(er.sign_zh) || value(r.ascendantSignZh) || "—"}（取法：{ascLabel || "—"}{er.figure ? ` · ${value(er.figure)}` : ""}{zodiacLabel ? `，黄道体系：${zodiacLabel}` : ""}）。</p>
      {er.asc_source === "real_chart" && typeof er.asc_deg_in_sign === "number" && <p className="xy-geomancy-info-note">已按所选时地起真实上升 {er.asc_deg_in_sign.toFixed(2)}°；{er.quadrant_system === "regiomontanus" ? "象限分宫采用列宫制" : "整宫制各宫头为星座零度"}。此式为软件另备，并非传本的图形取法。</p>}
      {er.degenerate_to_whole_sign === true && <p className="xy-geomancy-info-note">{value(er.note) || "仅有上升星座而无度数，象限分宫退化为整宫制。"}</p>}
      </> : <p>暂无占星定局数据。</p>}</section>}
    {depth < 3 && <p>读取范围 {scope} 的更深层内容已隐藏，切至 L3/L4 展开。</p>}
  </>;
  const planetary = readPlanetaryChart(r);
  const judgement = <>
    {depth < 1 ? <p>读取范围 {scope} 只出判官一图，切至 L1 以上展开判断。</p> : <Technique r={r} onSelectTriad={onSelectTriad} turnTo={turnTo} turnDisabled={turnDisabled} onTurnChange={onTurnChange} triangleSchool={triangleSchool} onTriangleSchoolChange={onTriangleSchoolChange} />}
    {planetary && <section className="xy-geomancy-info-card"><h4>行星地占盘 · 上升 {planetary.asc_sign_zh}</h4>
      <p className="xy-geomancy-info-note">首图 {planetary.first_figure} 定上升，行星各自抽数落宫；南交取北交对宫。</p>
      <dl>{planetary.placements.map((p) => <SharedKeyValueRow as="div" className="xy-geomancy-tech-row" key={p.planet} label={<>{p.planet_zh} · 第 {p.house} 宫</>} value={<>{p.draws ? `${p.draws.join("+")}=${p.total}` : "取北交对宫"}</>} />)}</dl>
    </section>}
  </>;
  const houses = depth < 3 ? <p>读取范围 {scope} 不铺十二宫，切至 L3/L4 展开。</p> : <section className="xy-geomancy-info-card"><h4>十二宫（图形入宫 · 断语）</h4>
    {settings.house_placement === "angular" && <p className="xy-geomancy-info-note">四正入宫式：四母与四女分置各宫；第三、六、九、十二宫为对位两图的合成卦。</p>}
    {settings.house_placement === "golden_dawn" && <p className="xy-geomancy-info-note">近世学派置换入宫：十二图按固定置换入宫，并非顺铺。</p>}
    {list(r.houses).length ? list(r.houses).map((raw, index) => {
    const h = object(raw), f = object(h.figure), roles = list(h.roles);
    return <div className="xy-geomancy-info-house" key={value(h.house) || index}><strong title={h.naturalSignZh && h.naturalSignZh !== h.signZh ? `定局星座 ${h.signZh} · 自然星座 ${h.naturalSignZh}` : undefined}>第 {value(h.house)} 宫 · {value(h.signZh)} · {value(h.nameZh) || value(h.topicsZh)}</strong>
      <span>{value(f.nameZh) || value(f.nameEn)} {value(f.displayName)}</span>
      {roles.includes("querent") && <small>问者</small>}{roles.includes("quesited") && <small>所问</small>}
      {r.profileId === "india_ramal" && Object.keys(object(f.vedic)).length > 0 && <small>{[h.bhava ? `${value(h.bhava)}（${value(h.bhavaZh)}）` : "", object(f.vedic).graha_zh, object(f.vedic).rashi].map(value).filter(Boolean).join(" · ")}</small>}
      {!!h.reading && <p>{value(h.reading)}</p>}{!!h.topicsDetailZh && <details><summary>本宫主宰事项</summary>{value(h.topicsDetailZh)}</details>}
    </div>;
  }) : <p>暂无十二宫数据。</p>}</section>;
  const catalog = <section className="xy-geomancy-info-card"><h4>十六图形</h4><OduTable figures={result.figures} />{list(result.figures).length ? list(result.figures).map((raw, index) => {
    const f = object(raw), m = object(f.meanings), vedic = object(f.vedic), active = object(f.activeElements), number = object(f.number), odu = object(f.odu);
    const tone = ({good: "吉", bad: "凶", neutral: "中"} as Record<string, string>)[value(f.tone)] || "";
    const toneBook = ({good: "吉", bad: "凶", neutral: "中", weak_good: "弱吉"} as Record<string, string>)[value(f.toneBook)] || "";
    const quality = ({stable: "稳·慢·长", mobile: "变·快·短"} as Record<string, string>)[value(f.qualityBook)] || "";
    const parity = typeof f.points === "number" && Number.isInteger(f.points) ? (f.points % 2 === 0 ? "偶数卦:客观事实、外在" : "奇数卦:主观意志、内在") : "";
    const kabbalah = list(f.kabbalah).map(value).filter(Boolean);
    const relations = [["对", f.oppositeOf], ["倒", f.reverseOf], ["逆", f.inverseOf], ["倒逆", f.converseOf], ["减", f.rotateOf]].map(([label, v]) => value(v) ? `${label}:${value(v)}` : "").filter(Boolean);
    const alternateNames = [f.nameArabic ? `阿:${value(f.nameArabic)}` : "", f.nameArabicScript ? `(${value(f.nameArabicScript)})` : "", f.nameGreek ? `希:${value(f.nameGreek)}` : "", f.nameHebrew ? `伯:${value(f.nameHebrew)}` : "", f.nameYoruba ? `约:${value(f.nameYoruba)}` : "", odu.name ? `主形:${value(odu.name)}` : ""].filter(Boolean);
    return <div className="xy-geomancy-info-house" key={value(f.nameEn) || index}><strong>{value(f.nameZh) || value(f.nameEn)} {tone} {toneBook && toneBook !== tone && <span>传{toneBook}</span>}</strong><span>{value(f.displayName) || value(f.nameEn)}{f.points != null ? ` · ${value(f.points)}点` : ""}</span>
      <small>{[f.planetZh, f.elementZh, f.signZh].map(value).filter(Boolean).join(" · ")}</small>{!!f.keywordsZh && <p>{value(f.keywordsZh)}</p>}
      {!!(f.elementOuterZh || f.bodyPart || f.color) && <small>{[f.elementOuterZh && `外元素${f.elementOuterZh}`, f.bodyPart && `身体${f.bodyPart}`, value(f.color)].filter(Boolean).join(" · ")}</small>}
      {!!(quality || parity || kabbalah.length) && <small>{[quality && `稳定性${quality}`, parity, kabbalah.length && `源质${kabbalah.join("·")}`].filter(Boolean).join(" · ")}</small>}
      {!!f.bodyDetailZh && <small>身体详：{value(f.bodyDetailZh)}</small>}
      {!!f.imageryZh && <details><summary>传本意象</summary><p>{value(f.imageryZh)}</p></details>}
      {Object.keys(object(f.zodiacTriple)).length > 0 && <small>{["classical", "planetary", "planetaryAlt"].map((key, i) => object(object(f.zodiacTriple)[key]).zh ? `${["古典", "行星", "行星乙"][i]}${value(object(object(f.zodiacTriple)[key]).zh)}` : "").filter(Boolean).join(" · ")}</small>}
      {!!(m.爱情 || m.财富 || m.事业) && <small>{[["爱情", m.爱情], ["财", m.财富], ["业", m.事业]].map(([label, v]) => value(v) ? `${label}${value(v)}` : "").filter(Boolean).join(" · ")}</small>}
      {Object.keys(m).length > 0 && <details><summary>十域全表</summary>{DOMAINS.filter((key) => m[key]).map((key) => <p key={key}>{key}：{value(m[key])}</p>)}{!!m.tone_detail && <p>吉凶：{value(m.tone_detail)}</p>}</details>}
      {showUnicodeGlyph && value(f.unicode) && <small title="Unicode 码位">{value(f.unicode)}</small>}
      {!!vedic.graha_zh && <small>{value(vedic.graha_zh)}{vedic.graha_sanskrit ? `(${value(vedic.graha_sanskrit)})` : ""}{vedic.rashi ? ` · ${value(vedic.rashi)}` : ""}</small>}
      {(f.isPalindrome === true || (typeof active.count === "number" && Array.isArray(active.zh))) && <small>{[f.isPalindrome === true ? "自逆转" : "", Array.isArray(active.zh) ? `在场:${active.zh.map(value).filter(Boolean).join("") || "无"}` : ""].filter(Boolean).join(" · ")}</small>}
      {(value(number.value) || value(f.directionCompass)) && <small>{[value(number.value) ? `图数${value(number.value)}(${({points:"点数", planetary:"行星序", abjad:"字母值"} as Record<string,string>)[value(number.system)] || value(number.system)})` : "", f.directionCompass ? `方位${value(f.directionCompass)}` : ""].filter(Boolean).join(" · ")}</small>}
      {relations.length > 0 && <small title="图形之间的结构关系">{relations.join(" · ")}</small>}
      {alternateNames.length > 0 && <small>{alternateNames.join(" · ")}</small>}
    </div>;
  }) : <p>暂无图形目录。</p>}</section>;
  const historyContent = <section className="xy-geomancy-info-card"><h4>历史记录</h4>
    {history?.status === "invalid" && <p role="alert">历史数据损坏，原数据已保留，暂不能读取或保存。</p>}
    {history?.status === "unavailable" && <p role="alert">本机历史存储不可用。</p>}
    {history?.status === "write-failed" && <p role="alert">历史未保存，请检查本机存储空间或权限。</p>}
    <p className="xy-geomancy-info-note">回放沿用当前盘的时间与地点；显示最近三十条。</p>
    {!history?.entries.length ? <p>暂无历史记录。</p> : <div className="xy-geomancy-history-list">
      {history.entries.slice(0, GEOMANCY_HISTORY_VISIBLE_MAX).map((entry, index) => {
        const row = object(entry), validation = geomancyHistoryReplay(entry);
        const reason = validation.reason || historyReplayReason || (!onReplay ? "当前页面不能重算" : "");
        return <ShadcnButton unstyled type="button" className="xy-geomancy-history-row" key={index}
          disabled={historyBusy || !!reason} onClick={() => onReplay?.(entry)}>
          <strong>{value(row.question) || "（无问题）"}</strong>
          <span>{value(row.questionTypeZh) || GEOMANCY_QUESTION_TYPES.find((option) => option.value === row.questionType)?.label || value(row.questionType) || "自订问题"} · {row.tradition === "ifa" ? `结构 ${value(row.structuralLabel) || "—"}` : `判官${value(row.judge) || "—"}`}</span>
          {reason && <small>{reason}</small>}
        </ShadcnButton>;
      })}
    </div>}
  </section>;
  return <aside className="xy-geomancy-info" aria-label="地占信息"><h3 data-inspector-title>地占信息</h3><TabPanelGroup label="地占判读" size="small" activeKey={tab} onChange={setTab} items={[
    { key: "reading", label: "解读", children: structuralOnly ? structural : summary }, { key: "judgement", label: "判断", children: structuralOnly ? structural : judgement },
    { key: "houses", label: "十二宫", children: structuralOnly ? structural : houses }, { key: "figures", label: "十六图形", children: structuralOnly ? (structuralCatalog ? <>{structural}<p className="xy-geomancy-info-note">以下为独立地占图形目录，不作为结构对照占断。</p>{catalog}</> : structural) : catalog },
    { key: "history", label: "历史", children: historyContent },
  ]} /></aside>;
}
