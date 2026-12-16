import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { KeyValueRow } from "@/components/shared/KeyValueRow";
import { InspectorSection } from "@/components/workbench/InspectorSection";
import {
  BAGUA_DETAIL,
  BAGUA_SANJIE_ORDER,
  FIVE_FRIEND_EXPLANATIONS,
  LEFT_YAO_META,
  OBSERVE_32,
  POSITION_KEYS,
  POSITION_META,
  RIGHT_YAO_META,
  SANJIE_TEXT,
  YAO_ORIGIN,
  fiveFriendDynamicText,
  fmtRise,
  getBagua,
  groupFiveFriendItems,
  lineAdmit,
  linePolarity,
  lineVerb,
  patternExplanation,
  relationByElem,
  shortGuaName,
  textOrMissing,
} from "../../platform/tongshefa/compute";
import type {
  TongSheFaBagua,
  TongSheFaBigPattern,
  TongSheFaModel,
  TongSheFaRiseAttack,
} from "./tongSheFaTypes";

interface PositionMetaEntry {
  label: string;
  observeKey: string;
}

interface ObserveEntry {
  intro?: string;
  items?: Record<string, string>;
}

interface SanJieItem {
  title: string;
  desc: string;
}

interface BaguaDetailEntry {
  title: string;
  subtitle?: string;
  rows: string[];
}

interface YaoOriginItem {
  line: number;
  name: string;
}

interface YaoMetaEntry {
  role: string;
  target: string;
}

interface FiveFriendExplanation {
  key: string;
  title: string;
  definition: string;
}

interface FiveFriendGroupItem {
  relation: string;
  label: string;
  role: string;
  branch: string;
  elem: string;
}

type NaJiaRow = {
  line: number;
  leftPattern: string;
  rightPattern: string;
  leftFive: string;
  rightFive: string;
  leftSY?: string;
  rightSY?: string;
};

const POS_KEYS = POSITION_KEYS as readonly string[];
const POS_META = POSITION_META as Record<string, PositionMetaEntry>;
const OBSERVE_MAP = OBSERVE_32 as Record<string, ObserveEntry | undefined>;
const SANJIE_ITEMS = SANJIE_TEXT as readonly SanJieItem[];
const BAGUA_ORDER = BAGUA_SANJIE_ORDER as readonly string[];
const BAGUA_DETAILS = BAGUA_DETAIL as Record<string, BaguaDetailEntry | undefined>;
const YAO_ORIGINS = YAO_ORIGIN as readonly YaoOriginItem[];
const LEFT_METAS = LEFT_YAO_META as readonly YaoMetaEntry[];
const RIGHT_METAS = RIGHT_YAO_META as readonly YaoMetaEntry[];
const FIVE_FRIENDS = FIVE_FRIEND_EXPLANATIONS as readonly FiveFriendExplanation[];

export function ObserveTab({ model }: { model: TongSheFaModel }) {
  return (
    <div className="tongshefa-reading-sections">
      {POS_KEYS.map((posKey) => {
        const meta = POS_META[posKey];
        const bagua = getBagua(model.selected[posKey]) as TongSheFaBagua | undefined;
        const observe = OBSERVE_MAP[meta.observeKey];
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

export function SanJieTab({ model }: { model: TongSheFaModel }) {
  const selectedTagMap: Record<string, string[]> = {};
  POS_KEYS.forEach((posKey) => {
    const baguaKey = model.selected[posKey];
    if (!baguaKey) return;
    if (!selectedTagMap[baguaKey]) selectedTagMap[baguaKey] = [];
    selectedTagMap[baguaKey].push(POS_META[posKey].label);
  });
  return (
    <div className="tongshefa-reading-sections">
      <InspectorSection title="三界">
        {SANJIE_ITEMS.map((item) => (
          <KeyValueRow key={item.title} label={item.title} value={item.desc} layout="stacked" />
        ))}
      </InspectorSection>
      <h4 className="tongshefa-reading-subtitle">八卦全文（固定显示全部八卦）：</h4>
      {BAGUA_ORDER.map((baguaKey) => {
        const bagua = getBagua(baguaKey) as TongSheFaBagua;
        const detail = BAGUA_DETAILS[bagua.key];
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
            {detail && detail.rows.map((row, idx) => (
              <p key={idx}>{row}</p>
            ))}
          </InspectorSection>
        );
      })}
    </div>
  );
}

export function YaoWeiTab({ model }: { model: TongSheFaModel }) {
  const leftTitle = shortGuaName(model.baseLeft.gua ? model.baseLeft.gua.name : "左卦");
  const rightTitle = shortGuaName(model.baseRight.gua ? model.baseRight.gua.name : "右卦");
  const leftLines = model.baseLeft.lines
    .map((value, idx) => {
      const meta = LEFT_METAS[idx];
      return `${idx + 1}爻（${meta.role}）为${linePolarity(value)}（${lineAdmit(value)}）。我${lineVerb(value)}【${meta.target}】。`;
    })
    .reverse();
  const rightLines = model.baseRight.lines
    .map((value, idx) => {
      const meta = RIGHT_METAS[idx];
      return `${idx + 1}爻（${meta.role}）为${linePolarity(value)}（${lineAdmit(value)}）。我${lineVerb(value)}【${meta.target}】。`;
    })
    .reverse();
  const buildItems = (value: number): string[] => {
    const left = model.baseLeft.lines
      .map((line, idx) => (line === value && LEFT_METAS[idx] ? `思想·${LEFT_METAS[idx].role}：${LEFT_METAS[idx].target}` : null))
      .filter((item): item is string => Boolean(item));
    const right = model.baseRight.lines
      .map((line, idx) => (line === value && RIGHT_METAS[idx] ? `实践·${RIGHT_METAS[idx].role}：${RIGHT_METAS[idx].target}` : null))
      .filter((item): item is string => Boolean(item));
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
          {YAO_ORIGINS.map((item) => <li key={item.line}>{item.line}爻：{item.name}</li>)}
        </ul>
      </InspectorSection>
      <InspectorSection title={`左侧${leftTitle}卦，思想上`}>
        <ul className="tongshefa-reading-list">{leftLines.map((txt, idx) => <li key={idx}>{txt}</li>)}</ul>
      </InspectorSection>
      <InspectorSection title={`右侧${rightTitle}卦，实践上`}>
        <ul className="tongshefa-reading-list">{rightLines.map((txt, idx) => <li key={idx}>{txt}</li>)}</ul>
      </InspectorSection>
      <InspectorSection title="取舍总览">
        <div className="tongshefa-reading-pair">
          {columns.map((col) => (
            <div key={col.title} className="tongshefa-reading-block">
              <h6>{col.title}</h6>
              <ul className="tongshefa-reading-list">{col.items.map((item) => <li key={item}>{item}</li>)}</ul>
            </div>
          ))}
        </div>
      </InspectorSection>
    </div>
  );
}

function NaJiaTable({ rows, includeShiYing = false, ariaLabel }: { rows: NaJiaRow[]; includeShiYing?: boolean; ariaLabel: string }) {
  return (
    <Table density="compact" wrap aria-label={ariaLabel} className="tongshefa-najia-table">
      <TableHeader>
        <TableRow>
          <TableHead scope="col">左卦</TableHead>
          <TableHead scope="col">爻位</TableHead>
          <TableHead scope="col">右卦</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.line}>
            <TableCell>
              <div className="tongshefa-najia-entry">
                <strong>{row.leftPattern}</strong>
                <span>{row.leftFive}</span>
                {includeShiYing && row.leftSY && <span className="tongshefa-tag">{row.leftSY}</span>}
              </div>
            </TableCell>
            <TableHead scope="row">{row.line}爻</TableHead>
            <TableCell>
              <div className="tongshefa-najia-entry">
                <strong>{row.rightPattern}</strong>
                <span>{row.rightFive}</span>
                {includeShiYing && row.rightSY && <span className="tongshefa-tag">{row.rightSY}</span>}
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function FiveFriendsCard({ title, subtitle, mainElem, model }: { title: string; subtitle: string; mainElem: string; model: TongSheFaModel }) {
  const groups = groupFiveFriendItems(mainElem, model.leftLines, model.rightLines) as Record<string, FiveFriendGroupItem[]>;
  return (
    <InspectorSection title={title} description={subtitle} action={<span className="tongshefa-tag" data-accent>{textOrMissing(mainElem)}为主</span>}>
      {FIVE_FRIENDS.map((item) => {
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

function PatternSide({ title, context, pattern }: { title: string; context: string; pattern?: TongSheFaBigPattern | null }) {
  const explanation = patternExplanation(context, pattern ? pattern.type : "");
  return (
    <div className="tongshefa-reading-block">
      <h6>{title}：{pattern ? pattern.type : "—"}</h6>
      {pattern && pattern.details && pattern.details.length > 0 ? (
        <div className="tongshefa-tags">
          {pattern.details.map((item) => (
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

export function NaJiaTab({ model }: { model: TongSheFaModel }) {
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
  const riseSides: Array<{ title: string; attacks?: TongSheFaRiseAttack[]; metas: readonly YaoMetaEntry[] }> = [
    { title: "左卦 · 思想", attacks: model.leftRise, metas: LEFT_METAS },
    { title: "右卦 · 实践", attacks: model.rightRise, metas: RIGHT_METAS },
  ];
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
            { title: "左卦 · 思想", lines: model.leftLines, metas: LEFT_METAS },
            { title: "右卦 · 实践", lines: model.rightLines, metas: RIGHT_METAS },
          ].map((side) => {
            const items = side.lines
              .map((info, idx) => {
                if (!info.shiYing) return null;
                const meta = side.metas[idx];
                return `${info.shiYing} · ${idx + 1}爻（${meta?.role || `${idx + 1}爻`}） · ${info.branch || ""}${info.elem || ""}${info.ownRel || ""}`;
              })
              .filter((txt): txt is string => Boolean(txt));
            return (
              <div key={side.title} className="tongshefa-reading-block">
                <h6>{side.title}</h6>
                {items.length === 0 ? (
                  <p className="tongshefa-muted">暂无数据</p>
                ) : (
                  <ul className="tongshefa-reading-list">{items.map((txt) => <li key={txt}>{txt}</li>)}</ul>
                )}
              </div>
            );
          })}
        </div>
      </InspectorSection>

      <InspectorSection title="升降">
        {riseSides.map((side) => (
          <div key={side.title} className="tongshefa-reading-block">
            <h6>{side.title}</h6>
            {!side.attacks || side.attacks.length === 0 ? (
              <p className="tongshefa-muted">无明显升击。</p>
            ) : (
              side.attacks.map((attack) => {
                const fromRole = side.metas[attack.from - 1] ? side.metas[attack.from - 1].role : `${attack.from}爻`;
                const targetRoles = attack.targets
                  .map((line) => (side.metas[line - 1] ? side.metas[line - 1].role : `${line}爻`))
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
          {model.yaoChanges.map((item) => (
            <span className="tongshefa-tag" data-accent={item.changed || undefined} key={item.line}>{`${item.line}爻${item.changed ? "有变" : "不变"}`}</span>
          ))}
        </div>
      </InspectorSection>
    </div>
  );
}
