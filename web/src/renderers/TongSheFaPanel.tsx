import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { KeyValueRow } from "@/components/shared/KeyValueRow";
import { InspectorSection } from "@/components/workbench/InspectorSection";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { TechniqueQuickFunctions } from "../components/result/TechniqueQuickFunctions";
import { Fragment, useEffect, useId, useMemo, useRef, useState } from "react";
import { registerAiSnapshot } from "../ai/snapshotRegistry";
import { saveManticSnapshot } from "../ai/original/mantic/index";
import { canonicalSourceValue } from "../ai/sourceIdentity";
import { getSession, getSessionGeneration } from "../api";
import { archiveRepository } from "../archive/repository";
import { XQInput, XQModal, XQSelect, XQSideSection, XQSwitch, XQTextArea } from "../components/xq-ui";
import { TabNavigation } from "@/components/ui/tab-navigation";
import { ResponsiveWorkbench } from "../components/workbench/ResponsiveWorkbench";
import { WorkbenchInfoTabs } from "../components/workbench/WorkbenchInfoTabs";
import { civilInputMomentWallMs } from "../platform/calendar/civilCalendar";
import { normalizeDateText, normalizeTimeText } from "../platform/election/electionNative";
import { TimePlaceControls, liuyaoCoordinate, type LiuYaoTimePlaceValue as DraftMoment } from "@/components/time/TimePlaceControls";
import {
  BAGUA_DETAIL,
  BAGUA_LIST,
  BAGUA_SANJIE_ORDER,
  FIVE_FRIEND_EXPLANATIONS,
  LEFT_YAO_META,
  MATRIX_PANEL_META,
  OBSERVE_32,
  POSITION_KEYS,
  POSITION_META,
  RIGHT_YAO_META,
  SANJIE_TEXT,
  TONGSHEFA_SELECTION_KEYS,
  YAO_ORIGIN,
  computeTongSheFa,
  fiveFriendDynamicText,
  fmtRise,
  getBagua,
  groupFiveFriendItems,
  lineAdmit,
  linePolarity,
  lineVerb,
  normalizeTongSheFaSelection,
  patternExplanation,
  relationByElem,
  shortGuaName,
  textOrMissing,
  type TongSheFaPositionKey,
  type TongSheFaSelection,
} from "../platform/tongshefa/compute";
import "./TongSheFaPanel.css";

/**
 * 统摄法真实工作台（原版源码引擎）。
 *
 * 起局输入 = 四位置（太阴·本体/太阳·方法/少阳·认识/少阴·宇宙）各选一个八卦；
 * 统摄盘（本卦/互潜/错亲）与三十二观/三界/爻位/纳甲筮法四页签全部来自
 * platform/tongshefa 的原版逐字引擎实算（金标：256 组全字段 + 4096 全组合摘要）。
 * 本技法起卦不取占时、不取随机；非法/缺失输入回落技法默认起局且下拉如实显示；
 * 缺字段一律「未取数」；引擎无结果只显示明确原因，不伪造盘面。
 */

const TABS = [
  { key: "observe32", label: "三十二观" },
  { key: "sanjie", label: "三界" },
  { key: "yaowei", label: "爻位" },
  { key: "najia", label: "纳甲筮法" },
] as const;

const POSITION_OPTIONS = BAGUA_LIST.map(({ key, symbol, cname, name }: {
  key: string;
  symbol: string;
  cname: string;
  name: string;
}) => ({
  value: key,
  label: `${symbol}${cname}（${name}）`,
  shortLabel: `${symbol} ${name}${cname}`,
}));

/** chart 参数 → 起局输入（表单 options 优先，其次顶层旧参数；兼容 params.selection 存档结构）。 */
function selectionFromChart(chart: any): TongSheFaSelection {
  const params = chart && typeof chart === "object" && chart.params && typeof chart.params === "object" ? chart.params : {};
  const options = params.options && typeof params.options === "object" ? params.options : {};
  const base = normalizeTongSheFaSelection(params.selection);
  const merged: Record<string, unknown> = { ...base };
  for (const key of TONGSHEFA_SELECTION_KEYS) {
    const value = options[key] !== undefined ? options[key] : params[key];
    if (value !== undefined) merged[key] = value;
  }
  return normalizeTongSheFaSelection(merged);
}

function selectionKeyOf(selection: TongSheFaSelection): string {
  return TONGSHEFA_SELECTION_KEYS.map((key) => selection[key]).join("|");
}

function YaoStack({ lines }: { lines: number[] }) {
  const polarity = [...lines].reverse().map(linePolarity);
  return <span className="tongshefa-yao" role="img" aria-label={polarity.length ? `自上而下 ${polarity.join("、")}` : "卦象未取数"}>
    {polarity.map((value, index) => <span className="tongshefa-yao-line" data-split={value === "阴" || undefined} key={index} />)}
  </span>;
}

function MatrixPanel({ kind, title, leftHex, rightHex, showBorder }: { kind: MobileMatrix; title: string; leftHex: any; rightHex: any; showBorder: boolean }) {
  const subtitle = MATRIX_PANEL_META[title] || "";
  const sides = [{ label: "左卦", gua: leftHex?.gua }, { label: "右卦", gua: rightHex?.gua }];
  const layers = [
    { left: leftHex?.upper, right: rightHex?.upper, phases: ["太阴", "太阳"], roles: ["本体", "方法"] },
    { left: leftHex?.lower, right: rightHex?.lower, phases: ["少阳", "少阴"], roles: ["认识", "宇宙"] },
  ];
  return (
    <section aria-label={`统摄盘·${title}`} className="tongshefa-matrix" data-matrix={kind}>
      <header className="tongshefa-matrix-head"><h3>{title}</h3>{subtitle && <p>{subtitle}</p>}</header>
      <dl className="tongshefa-hexagrams">
        {sides.map(({ label, gua }) => <div key={label}>
          <dt>{label}</dt><dd><strong>{textOrMissing(gua?.name)}</strong><small>{gua?.house ? `${gua.house.name}宫${gua.house.elem}` : "未取数"}</small></dd>
        </div>)}
      </dl>
      <table className="tongshefa-matrix-table" data-gridlines={showBorder ? "visible" : "hidden"} aria-label={`${title}卦象矩阵`}>
        <colgroup><col className="tongshefa-name-column" /><col /><col /><col className="tongshefa-name-column" /></colgroup>
        <tbody>
          {layers.map(({ left, right, phases, roles }) => <Fragment key={phases[0]}>
            <tr className="tongshefa-matrix-phases"><td /><td>{phases[0]}</td><td>{phases[1]}</td><td /></tr>
            <tr className="tongshefa-matrix-symbols">
              <td>{textOrMissing(left?.cname)}</td><td><YaoStack lines={left?.value ?? []} /></td>
              <td><YaoStack lines={right?.value ?? []} /></td><td>{textOrMissing(right?.cname)}</td>
            </tr>
            <tr className="tongshefa-matrix-roles"><td /><td>{roles[0]}</td><td>{roles[1]}</td><td /></tr>
          </Fragment>)}
        </tbody>
      </table>
    </section>
  );
}

function ObserveTab({ model }: { model: any }) {
  return (
    <div className="tongshefa-reading-sections">
      {POSITION_KEYS.map((posKey: string) => {
        const meta = POSITION_META[posKey];
        const bagua = getBagua(model.selected[posKey]);
        const observe = OBSERVE_32[meta.observeKey];
        const desc = observe && observe.items && bagua ? observe.items[bagua.key] : "";
        return (
          <InspectorSection key={posKey} title={`${meta.label}：${textOrMissing(bagua ? `${bagua.symbol}${bagua.cname}` : undefined)}`}>
            {observe?.intro && <p className="tongshefa-muted">{observe.intro}</p>}
            <p>{textOrMissing(desc)}</p>
          </InspectorSection>
        );
      })}
    </div>
  );
}

function SanJieTab({ model }: { model: any }) {
  const selectedTagMap: Record<string, string[]> = {};
  POSITION_KEYS.forEach((posKey: string) => {
    const baguaKey = model.selected[posKey];
    if (!baguaKey) return;
    if (!selectedTagMap[baguaKey]) selectedTagMap[baguaKey] = [];
    selectedTagMap[baguaKey].push(POSITION_META[posKey].label);
  });
  return (
    <div className="tongshefa-reading-sections">
      <InspectorSection title="三界">
        {SANJIE_TEXT.map((item: any) => (
          <KeyValueRow key={item.title} label={item.title} value={item.desc} layout="stacked" />
        ))}
      </InspectorSection>
      <h4 className="tongshefa-reading-subtitle">八卦全文（固定显示全部八卦）：</h4>
      {BAGUA_SANJIE_ORDER.map((baguaKey: string) => {
        const bagua = getBagua(baguaKey);
        const detail = BAGUA_DETAIL[bagua.key];
        const t = bagua.value[2] === 1 ? "阳" : "阴";
        const r = bagua.value[1] === 1 ? "阳" : "阴";
        const d = bagua.value[0] === 1 ? "阳" : "阴";
        const selectedTags = selectedTagMap[bagua.key] || [];
        return (
          <InspectorSection key={bagua.key} title={detail ? detail.title : `${bagua.symbol}${bagua.cname}`}>
            {selectedTags.length > 0 ? (
              <div className="tongshefa-tags">
                {selectedTags.map((txt) => (
                  <span key={txt} className="tongshefa-tag" data-accent>{txt}</span>
                ))}
              </div>
            ) : null}
            {detail?.subtitle && <p className="tongshefa-muted">{detail.subtitle}</p>}
            <p className="tongshefa-reading-emphasis">
              三界阴阳：天界{t} · 人界{r} · 地界{d}
            </p>
            {detail && detail.rows.map((row: string, idx: number) => (
              <p key={idx}>{row}</p>
            ))}
          </InspectorSection>
        );
      })}
    </div>
  );
}

function YaoWeiTab({ model }: { model: any }) {
  const leftTitle = shortGuaName(model.baseLeft.gua ? model.baseLeft.gua.name : "左卦");
  const rightTitle = shortGuaName(model.baseRight.gua ? model.baseRight.gua.name : "右卦");
  const leftLines = model.baseLeft.lines
    .map((value: number, idx: number) => {
      const meta = LEFT_YAO_META[idx];
      return `${idx + 1}爻（${meta.role}）为${linePolarity(value)}（${lineAdmit(value)}）。我${lineVerb(value)}【${meta.target}】。`;
    })
    .reverse();
  const rightLines = model.baseRight.lines
    .map((value: number, idx: number) => {
      const meta = RIGHT_YAO_META[idx];
      return `${idx + 1}爻（${meta.role}）为${linePolarity(value)}（${lineAdmit(value)}）。我${lineVerb(value)}【${meta.target}】。`;
    })
    .reverse();
  const buildItems = (value: number) => {
    const left = model.baseLeft.lines
      .map((line: number, idx: number) => (line === value && LEFT_YAO_META[idx] ? `思想·${LEFT_YAO_META[idx].role}：${LEFT_YAO_META[idx].target}` : null))
      .filter(Boolean);
    const right = model.baseRight.lines
      .map((line: number, idx: number) => (line === value && RIGHT_YAO_META[idx] ? `实践·${RIGHT_YAO_META[idx].role}：${RIGHT_YAO_META[idx].target}` : null))
      .filter(Boolean);
    return left.concat(right);
  };
  const columns = [
    { title: "我看重", items: buildItems(0) },
    { title: "我蔑视", items: buildItems(1) },
  ];
  return (
    <div className="tongshefa-reading-sections">
      <InspectorSection title="爻位原意">
        <ul className="tongshefa-origin-list">
          {YAO_ORIGIN.map((item: any) => <li key={item.line}>{item.line}爻：{item.name}</li>)}
        </ul>
      </InspectorSection>
      <InspectorSection title={`左侧${leftTitle}卦，思想上`}>
        <ul className="tongshefa-reading-list">{leftLines.map((txt: string, idx: number) => <li key={idx}>{txt}</li>)}</ul>
      </InspectorSection>
      <InspectorSection title={`右侧${rightTitle}卦，实践上`}>
        <ul className="tongshefa-reading-list">{rightLines.map((txt: string, idx: number) => <li key={idx}>{txt}</li>)}</ul>
      </InspectorSection>
      <InspectorSection title="取舍总览">
        <div className="tongshefa-reading-pair">
          {columns.map((col) => (
            <div key={col.title} className="tongshefa-reading-block">
              <h6>{col.title}</h6>
              <ul className="tongshefa-reading-list">{col.items.map((item: string) => <li key={item}>{item}</li>)}</ul>
            </div>
          ))}
        </div>
      </InspectorSection>
    </div>
  );
}

type NaJiaRow = {
  line: number; leftPattern: string; rightPattern: string; leftFive: string; rightFive: string;
  leftSY?: string; rightSY?: string;
};

function NaJiaTable({ rows, includeShiYing = false, ariaLabel }: { rows: NaJiaRow[]; includeShiYing?: boolean; ariaLabel: string }) {
  return (
    <Table density="compact" wrap aria-label={ariaLabel} className="tongshefa-najia-table">
      <TableHeader><TableRow>
        <TableHead scope="col">左卦</TableHead><TableHead scope="col">爻位</TableHead><TableHead scope="col">右卦</TableHead>
      </TableRow></TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.line}>
            <TableCell><div className="tongshefa-najia-entry"><strong>{row.leftPattern}</strong><span>{row.leftFive}</span>
              {includeShiYing && row.leftSY && <span className="tongshefa-tag">{row.leftSY}</span>}</div></TableCell>
            <TableHead scope="row">{row.line}爻</TableHead>
            <TableCell><div className="tongshefa-najia-entry"><strong>{row.rightPattern}</strong><span>{row.rightFive}</span>
              {includeShiYing && row.rightSY && <span className="tongshefa-tag">{row.rightSY}</span>}</div></TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function FiveFriendsCard({ title, subtitle, mainElem, model }: { title: string; subtitle: string; mainElem: string; model: any }) {
  const groups = groupFiveFriendItems(mainElem, model.leftLines, model.rightLines);
  return (
    <InspectorSection title={title} description={subtitle} action={<span className="tongshefa-tag" data-accent>{textOrMissing(mainElem)}为主</span>}>
      {FIVE_FRIEND_EXPLANATIONS.map((item: any) => {
        const rows = groups[item.key] || [];
        return (
          <div key={item.key} className="tongshefa-reading-block">
            <h6>{item.key} · {item.title}</h6>
            <p className="tongshefa-muted">{item.definition}</p>
            <p>{fiveFriendDynamicText(item.key, rows)}</p>
          </div>
        );
      })}
    </InspectorSection>
  );
}

function PatternSide({ title, context, pattern }: { title: string; context: string; pattern: any }) {
  const explanation = patternExplanation(context, pattern ? pattern.type : "");
  return (
    <div className="tongshefa-reading-block">
      <h6>{title}：{pattern ? pattern.type : "—"}</h6>
      {pattern && pattern.details && pattern.details.length > 0 ? (
        <div className="tongshefa-tags">
          {pattern.details.map((item: any) => (
            <span key={`${item.from}_${item.to}`} className="tongshefa-tag">
              {item.from}/{item.to}：{item.branchPair || "—"}
              {item.status === "无" ? "" : item.status}
            </span>
          ))}
        </div>
      ) : (
        <p className="tongshefa-muted">未见明显六合、六穿成局。</p>
      )}
      {explanation && <p>{explanation}</p>}
    </div>
  );
}

function NaJiaTab({ model }: { model: any }) {
  const baseRows: NaJiaRow[] = [];
  const leftAsMainRows: NaJiaRow[] = [];
  const rightAsMainRows: NaJiaRow[] = [];
  for (let line = 6; line >= 1; line--) {
    const idx = line - 1;
    const left = model.leftLines[idx];
    const right = model.rightLines[idx];
    const leftOwn = relationByElem(model.leftElem, left.elem);
    const rightOwn = relationByElem(model.rightElem, right.elem);
    const leftMainLeft = relationByElem(model.leftElem, left.elem);
    const leftMainRight = relationByElem(model.leftElem, right.elem);
    const rightMainLeft = relationByElem(model.rightElem, left.elem);
    const rightMainRight = relationByElem(model.rightElem, right.elem);
    baseRows.push({
      line,
      leftPattern: left.pattern,
      rightPattern: right.pattern,
      leftFive: `${textOrMissing(left.branch, "")}${textOrMissing(left.elem, "")}${leftOwn || ""}` || "—",
      rightFive: `${textOrMissing(right.branch, "")}${textOrMissing(right.elem, "")}${rightOwn || ""}` || "—",
      leftSY: left.shiYing,
      rightSY: right.shiYing,
    });
    leftAsMainRows.push({
      line,
      leftPattern: left.pattern,
      rightPattern: right.pattern,
      leftFive: `${textOrMissing(left.branch, "")}${textOrMissing(left.elem, "")}${leftMainLeft || ""}` || "—",
      rightFive: `${textOrMissing(right.branch, "")}${textOrMissing(right.elem, "")}${leftMainRight || ""}` || "—",
    });
    rightAsMainRows.push({
      line,
      leftPattern: left.pattern,
      rightPattern: right.pattern,
      leftFive: `${textOrMissing(left.branch, "")}${textOrMissing(left.elem, "")}${rightMainLeft || ""}` || "—",
      rightFive: `${textOrMissing(right.branch, "")}${textOrMissing(right.elem, "")}${rightMainRight || ""}` || "—",
    });
  }
  return (
    <div className="tongshefa-reading-sections">
      <InspectorSection title="左右卦之五行关系">
        <div className="tongshefa-tags"><span className="tongshefa-tag" data-accent>{model.mainRelation}</span><span>{model.mainRelationLabel}</span></div>
        <p>左卦：{textOrMissing(model.leftElem)}（思想） · {textOrMissing(model.leftHouseLabel)}</p>
        <p>右卦：{textOrMissing(model.rightElem)}（实践） · {textOrMissing(model.rightHouseLabel)}</p>
      </InspectorSection>

      <InspectorSection title="左右卦五行展开">
        <NaJiaTable rows={baseRows} includeShiYing ariaLabel="左右卦五行展开" />
        <p className="tongshefa-muted">鬼=压力与拘束；爱=心之所向；制=我所欲控；同=竞争关系；义=恩人贵人。</p>
        <p className="tongshefa-muted">世爻=着眼点；应爻=吸引点。</p>
      </InspectorSection>

      <InspectorSection title="左卦与十二爻（以左卦为主）">
        <p>左卦属性：{textOrMissing(model.leftElem)}（思想）</p>
        <NaJiaTable rows={leftAsMainRows} ariaLabel="以左卦为主的五行关系" />
      </InspectorSection>
      <FiveFriendsCard title="五友：左卦为主" subtitle="以思想为主，十二爻是客。" mainElem={model.leftElem} model={model} />

      <InspectorSection title="右卦与十二爻（以右卦为主）">
        <p>右卦属性：{textOrMissing(model.rightElem)}（实践）</p>
        <NaJiaTable rows={rightAsMainRows} ariaLabel="以右卦为主的五行关系" />
      </InspectorSection>
      <FiveFriendsCard title="五友：右卦为主" subtitle="以实践为主，十二爻是客。" mainElem={model.rightElem} model={model} />

      <InspectorSection title="大局">
        <div className="tongshefa-reading-pair">
          <PatternSide title="左卦" context="思想" pattern={model.leftBigPattern} />
          <PatternSide title="右卦" context="实践" pattern={model.rightBigPattern} />
        </div>
      </InspectorSection>

      <InspectorSection title="世应">
        <p className="tongshefa-muted">世爻=着眼点。应爻=吸引点。吸引与着眼，是成对出现的。</p>
        <div className="tongshefa-reading-pair">
          {[
            { title: "左卦 · 思想", lines: model.leftLines, metas: LEFT_YAO_META },
            { title: "右卦 · 实践", lines: model.rightLines, metas: RIGHT_YAO_META },
          ].map((side) => {
            const items = side.lines
              .map((info: any, idx: number) => {
                if (!info.shiYing) return null;
                const meta = side.metas[idx] || {};
                return `${info.shiYing} · ${idx + 1}爻（${meta.role || `${idx + 1}爻`}） · ${info.branch || ""}${info.elem || ""}${info.ownRel || ""}`;
              })
              .filter(Boolean);
            return (
              <div key={side.title} className="tongshefa-reading-block">
                <h6>{side.title}</h6>
                {items.length === 0 ? (
                  <p className="tongshefa-muted">未取数</p>
                ) : (
                  <ul className="tongshefa-reading-list">{items.map((txt: string) => <li key={txt}>{txt}</li>)}</ul>
                )}
              </div>
            );
          })}
        </div>
      </InspectorSection>

      <InspectorSection title="升降">
        {[
          { title: "左卦 · 思想", attacks: model.leftRise, metas: LEFT_YAO_META },
          { title: "右卦 · 实践", attacks: model.rightRise, metas: RIGHT_YAO_META },
        ].map((side) => (
          <div key={side.title} className="tongshefa-reading-block">
            <h6>{side.title}</h6>
            {!side.attacks || side.attacks.length === 0 ? (
              <p className="tongshefa-muted">无明显升击。</p>
            ) : (
              side.attacks.map((attack: any) => {
                const fromRole = side.metas[attack.from - 1] ? side.metas[attack.from - 1].role : `${attack.from}爻`;
                const targetRoles = attack.targets
                  .map((line: number) => (side.metas[line - 1] ? side.metas[line - 1].role : `${line}爻`))
                  .join("、");
                return (
                  <div key={`${attack.from}_${attack.targets.join("_")}`}>
                    <strong>{`${attack.from}击${attack.targets.join("、")}`}</strong>
                    <p>
                      有浓烈的渴望让{fromRole}上升，超越于{targetRoles}。这是阳气向上、主动突破与征服阴位的倾向。
                    </p>
                  </div>
                );
              })
            )}
          </div>
        ))}
        <p className="tongshefa-muted">{`（升降总览：左卦 ${fmtRise(model.leftRise)}；右卦 ${fmtRise(model.rightRise)}）`}</p>
      </InspectorSection>

      <InspectorSection title="爻变">
        <div className="tongshefa-tags">
          {model.yaoChanges.map((item: any) => (
            <span className="tongshefa-tag" data-accent={item.changed || undefined} key={item.line}>{`${item.line}爻${item.changed ? "有变" : "不变"}`}</span>
          ))}
        </div>
      </InspectorSection>
    </div>
  );
}

const MATRIX_TABS = [
  { value: "base", label: "本卦" },
  { value: "opposite", label: "错亲" },
  { value: "mutual", label: "互潜" },
] as const;

type MobileMatrix = (typeof MATRIX_TABS)[number]["value"];

function momentFromChart(chart: any): DraftMoment {
  const params = chart?.params || {};
  return {
    date: String(params.date || ""),
    time: String(params.time || ""),
    zone: String(params.zone || ""),
    latitude: liuyaoCoordinate(params.latitude ?? params.lat, "latitude"),
    longitude: liuyaoCoordinate(params.longitude ?? params.lon, "longitude"),
    cityName: String(params.cityName || params.place || ""),
  };
}

/**
 * 工作台草稿（切换子技法 / 收起面板后保留卦象与占问时地）。
 * 键由「账号 + 会话世代 + chart 参数」派生，换另一盘时自然不命中。
 */
interface TongSheFaDraft {
  selection: TongSheFaSelection;
  moment: DraftMoment;
  detailTab: (typeof TABS)[number]["key"];
  showMatrixBorder: boolean;
  mobileMatrix: MobileMatrix;
}

const workbenchDrafts = new Map<string, TongSheFaDraft>();

/** 测试用：清空模块级草稿。 */
export function __resetTongSheFaDrafts() {
  workbenchDrafts.clear();
}

function draftKeyForChart(chart: any): string | null {
  if (!chart?.params) return null;
  const params = chart.params;
  return canonicalSourceValue({
    account: getSession()?.user?.id || "",
    generation: getSessionGeneration(),
    date: params.date,
    time: params.time,
    zone: params.zone,
    latitude: params.latitude ?? params.lat,
    longitude: params.longitude ?? params.lon,
    gender: params.gender,
    name: chart.name,
    selection: selectionFromChart(chart),
    caseId: chart.result?.snapshot && chart.result?.selection ? chart.calculatedAt : null,
  });
}

function rememberDraft(key: string | null, draft: TongSheFaDraft) {
  if (!key) return;
  workbenchDrafts.delete(key);
  workbenchDrafts.set(key, draft);
  while (workbenchDrafts.size > 4) workbenchDrafts.delete(workbenchDrafts.keys().next().value as string);
}

export function TongSheFaPanel({ chart }: { chart?: any }) {
  const tabsId = useId();
  const phone = useMediaQuery(RESPONSIVE_QUERIES.workbenchPhone);
  const incoming = useMemo(() => selectionFromChart(chart), [chart]);
  const draftKey = draftKeyForChart(chart);
  const incomingKey = JSON.stringify({ selection: selectionKeyOf(incoming), params: chart?.params || {}, draftKey });
  const initialDraft = draftKey ? workbenchDrafts.get(draftKey) : undefined;

  const [selection, setSelection] = useState<TongSheFaSelection>(() => initialDraft?.selection || incoming);
  const [moment, setMoment] = useState<DraftMoment>(() => initialDraft?.moment || momentFromChart(chart));
  const appliedKey = useRef(incomingKey);
  const [detailTab, setDetailTab] = useState<(typeof TABS)[number]["key"]>(() => initialDraft?.detailTab || "observe32");
  const [showMatrixBorder, setShowMatrixBorder] = useState<boolean>(() => initialDraft?.showMatrixBorder ?? true);
  const [mobileMatrix, setMobileMatrix] = useState<MobileMatrix>(() => initialDraft?.mobileMatrix || "base");
  const liveDraft = useRef({ selection, moment, detailTab, showMatrixBorder, mobileMatrix });
  liveDraft.current = { selection, moment, detailTab, showMatrixBorder, mobileMatrix };

  const [caseOpen, setCaseOpen] = useState(false);
  const [caseName, setCaseName] = useState("");
  const [caseNotes, setCaseNotes] = useState("");
  const [caseError, setCaseError] = useState("");
  const [caseNotice, setCaseNotice] = useState("");
  const [caseBusy, setCaseBusy] = useState(false);
  const saving = useRef(false);

  useEffect(() => {
    if (appliedKey.current !== incomingKey) {
      appliedKey.current = incomingKey;
      const saved = draftKey ? workbenchDrafts.get(draftKey) : undefined;
      setSelection(saved?.selection || incoming);
      setMoment(saved?.moment || momentFromChart(chart));
      setDetailTab(saved?.detailTab || "observe32");
      setShowMatrixBorder(saved?.showMatrixBorder ?? true);
      setMobileMatrix(saved?.mobileMatrix || "base");
      setCaseOpen(false);
      setCaseError("");
      setCaseNotice("");
    }
  }, [chart, incoming, incomingKey, draftKey]);

  // 卸载时把当前工作区草稿留到模块级 Map（同一盘再进来即恢复）。
  useEffect(() => () => rememberDraft(draftKey, liveDraft.current), [draftKey]);

  const computed = useMemo(() => computeTongSheFa(selection), [selection]);

  useEffect(() => {
    if (!computed.ok) return undefined;
    // 原版键 tongshefa 的模块快照（task-17）：`computed.snapshot` 即原版 buildTongSheFaSnapshot 的
    // 逐字端口输出（platform/tongshefa/compute.ts，与 TongSheFaMain 同源），故直接落库，不再另排版。
    saveManticSnapshot("tongshefa", () => computed.snapshot, "统摄盘");
    return registerAiSnapshot("tongshefa.pan", () => ({
      id: "tongshefa.pan",
      title: "统摄法统摄盘（原版源码引擎实算）",
      text: computed.snapshot,
    }));
  }, [computed]);

  const changeSelection = (key: TongSheFaPositionKey, value: string) => {
    setSelection((prev) => normalizeTongSheFaSelection({ ...prev, [key]: value }));
    setCaseNotice("");
  };

  const openCase = () => {
    setCaseName(`统摄法 ${moment.date} ${moment.time}`.trim());
    setCaseNotes("");
    setCaseError("");
    setCaseNotice("");
    setCaseOpen(true);
  };

  const saveCase = async () => {
    if (saving.current || !computed.ok) return;
    const name = caseName.trim();
    const date = normalizeDateText(moment.date);
    const time = normalizeTimeText(moment.time);
    const latitude = liuyaoCoordinate(moment.latitude, "latitude");
    const longitude = liuyaoCoordinate(moment.longitude, "longitude");
    if (!name || [...name].length > 80) {
      setCaseError("事件名称须为 1 至 80 个字符。");
      return;
    }
    if (!date || !time || !moment.zone || !Number.isFinite(civilInputMomentWallMs(`${date} ${time}`)) || latitude === undefined || longitude === undefined) {
      setCaseError("请先填写有效的占问时间、时区和地点。");
      return;
    }
    saving.current = true;
    setCaseBusy(true);
    setCaseError("");
    try {
      const params = chart?.params || {};
      const eventChart = {
        kind: "tongshefa",
        name,
        coreVersion: typeof chart?.coreVersion === "string" && chart.coreVersion ? chart.coreVersion : "tongshefa-v1",
        calculatedAt: new Date().toISOString(),
        params: {
          ...params,
          date,
          time,
          zone: moment.zone,
          latitude,
          longitude,
          lat: latitude,
          lon: longitude,
          cityName: moment.cityName,
          gender: typeof params.gender === "string" ? params.gender : "unknown",
          options: { ...(params.options || {}), ...selection },
        },
        result: { selection, snapshot: computed.snapshot },
      };
      await archiveRepository.saveLocal(eventChart, {
        recordType: "case",
        name,
        notes: caseNotes,
        settings: { schema: "tongshefa-case-v1", module: "tongshefa" },
      });
      setCaseOpen(false);
      setCaseNotice("事盘已保存到本地档案。");
    } catch (error) {
      setCaseError(error instanceof Error ? error.message : String(error));
    } finally {
      saving.current = false;
      setCaseBusy(false);
    }
  };

  const matrices = computed.ok ? {
    base: { leftHex: computed.model.baseLeft, rightHex: computed.model.baseRight },
    opposite: { leftHex: computed.model.oppositeLeft, rightHex: computed.model.oppositeRight },
    mutual: { leftHex: computed.model.mutualLeft, rightHex: computed.model.mutualRight },
  } : null;
  const renderMatrix = ({ value, label }: (typeof MATRIX_TABS)[number]) => matrices && (
    <MatrixPanel key={value} kind={value} title={label} {...matrices[value]} showBorder={showMatrixBorder} />
  );

  const settings = (
    <aside data-workbench-settings="" className="tongshefa-settings" aria-label="统摄法设置">
      <XQSideSection title="占问时刻与地点" storageKey="tongshefa.moment">
        <TimePlaceControls label="统摄法" value={moment} onChange={(value) => { setMoment(value); setCaseNotice(""); }}
          showStep={false} heading={null} className="" />
      </XQSideSection>
      <XQSideSection title="起局四位" storageKey="tongshefa.positions">
        <div className="xy-workbench-settings-grid">
          {POSITION_KEYS.map((posKey: TongSheFaPositionKey) => <XQSelect key={posKey} label={POSITION_META[posKey].label}
            value={selection[posKey]} onChange={(value) => changeSelection(posKey, value)}
            options={POSITION_OPTIONS} />)}
        </div>
      </XQSideSection>
      <div className="tongshefa-case-action">
        <Button className="w-full" onClick={openCase} disabled={!computed.ok} variant="outline" size="sm" type="button">保存为事盘</Button>
        {caseNotice && <p role="status">{caseNotice}</p>}
      </div>
    </aside>
  );

  const details = (
    <aside className="tongshefa-readings" data-workbench-inspector="pane" aria-label="统摄法判读信息">
      <h3 data-inspector-title>统摄法判读</h3>
      {computed.ok ? (
        <WorkbenchInfoTabs label="统摄法推演页签" value={detailTab} onChange={setDetailTab}
          items={TABS.map(tab => ({ value: tab.key, label: tab.label }))} panelClassName="tongshefa-detail">
          {detailTab === "observe32" && <ObserveTab model={computed.model} />}
          {detailTab === "sanjie" && <SanJieTab model={computed.model} />}
          {detailTab === "yaowei" && <YaoWeiTab model={computed.model} />}
          {detailTab === "najia" && <NaJiaTab model={computed.model} />}
        </WorkbenchInfoTabs>
      ) : null}
    </aside>
  );

  return (
    <div className="xy-workbench-frame">
      <TechniqueQuickFunctions kind="tongshefa" label="统摄法" save hasResult={computed.ok && !caseBusy} onSave={openCase} />
      <ResponsiveWorkbench
        title="统摄法"
        className="tongshefa-workspace"
        desktopColumns="standard" desktopFill
        workspaceLabel="统摄法真实排盘"
        settings={settings}
        details={details}
        stage={
          <main className="tongshefa-stage" aria-label="统摄法盘面">
            <header className="tongshefa-stage-head">
              <h2>统摄盘</h2>
              {computed.ok && <XQSwitch size="sm" label="显示边框" checked={showMatrixBorder} onChange={setShowMatrixBorder} />}
            </header>
            {!computed.ok ? <p role="alert" className="tongshefa-error">统摄法起局失败：{computed.reason}</p>
              : phone ? <>
                <TabNavigation aria-label="统摄盘切换" value={mobileMatrix} onValueChange={setMobileMatrix}
                  items={MATRIX_TABS.map((tab) => ({ ...tab, id: `${tabsId}-matrix-${tab.value}-tab`, controlsId: `${tabsId}-matrix-${tab.value}-panel` }))} />
                {MATRIX_TABS.map((tab) => <div key={tab.value} role="tabpanel"
                  id={`${tabsId}-matrix-${tab.value}-panel`} aria-labelledby={`${tabsId}-matrix-${tab.value}-tab`}
                  hidden={mobileMatrix !== tab.value} tabIndex={mobileMatrix === tab.value ? 0 : -1}>
                  {mobileMatrix === tab.value && renderMatrix(tab)}
                </div>)}
              </> : <div className="tongshefa-matrices">{MATRIX_TABS.map(renderMatrix)}</div>}
          </main>
        }
      />
      <XQModal
        open={caseOpen}
        title="保存为事盘"
        closable={!caseBusy}
        onClose={() => {
          if (!caseBusy) setCaseOpen(false);
        }}
        footer={
          <>
            <Button disabled={caseBusy} onClick={() => setCaseOpen(false)} variant="outline" type="button">
              取消
            </Button>
            <Button variant="default" loading={caseBusy} disabled={caseBusy} onClick={() => {
                void saveCase();
              }} type="button">
              保存到本地
            </Button>
          </>
        }
      >
        <div className="tongshefa-case-fields">
          <label>
            事件名称
            <XQInput aria-label="事件名称" value={caseName} maxLength={80} onChange={(event) => setCaseName(event.target.value)} />
          </label>
          <label>
            备注
            <XQTextArea aria-label="备注" value={caseNotes} onChange={(event) => setCaseNotes(event.target.value)} />
          </label>
          {caseError ? <p role="alert">{caseError}</p> : null}
        </div>
      </XQModal>
    </div>
  );
}

export default TongSheFaPanel;
