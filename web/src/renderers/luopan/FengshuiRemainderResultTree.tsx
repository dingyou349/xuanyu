import { KeyValueRow as SharedKeyValueRow } from "@/components/shared/KeyValueRow";

/** 诸派判读中共用的字段名称。 */
const RESULT_LABELS: Record<string, string> = {
  zuoGua: "坐卦",
  houtianFang: "后天方",
  xianTian: "先天位",
  houTian: "后天位",
  anJie: "案劫位",
  xianTianPos: "先天宫位",
  houTianPos: "后天宫位",
  anJiePos: "案劫宫位",
  positions: "水位",
  palaces: "宫位",
  heJu: "合局",
  heJuStatus: "合局状态",
  name: "名称",
  role: "作用",
  dir: "方位",
  pos: "宫位",
  posName: "方位",
  water: "水况",
  want: "宜",
  jx: "吉凶",
  result: "结果",
  note: "说明",
  text: "说明",
  gua: "卦",
  gong: "宫",
  desc: "判读",
  verdict: "判读",
  zhaiGroup: "宅组",
  mingGroup: "命组",
  ming: "命卦",
  zhai: "宅卦",
  match: "宅命相配",
  jiFang: "吉方",
  xiongFang: "凶方",
  fangwei: "方位",
  ganzhi: "干支",
  wuxing: "五行",
  group: "所属组",
  star: "星",
  yun: "元运",
  grade: "总评",
  total: "总计",
  items: "条目",
  steps: "步骤",
  rows: "条目",
  shan: "山",
  center: "中心度数",
  deCount: "得位数",
  score: "评分",
  remedies: "调整建议",
  year: "年份",
  yearPan: "流年盘",
  granularity: "登记方式",
  shans: "二十四山",
  mixedGuas: "参差方位",
  duanjue: "断诀",
  yingqiList: "应期",
  judged: "是否已判",
};

const WATER_LABELS: Record<string, string> = { come: "来水", go: "去水", none: "无水" };
const RESULT_VALUES: Record<string, Record<string, string>> = {
  granularity: { gong8: "八方", shan24: "二十四山" },
  jx: { good: "吉", bad: "凶", neutral: "平", unknown: "未判" },
  water: WATER_LABELS,
  want: WATER_LABELS,
};

function scalarText(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "是" : "否";
  return String(value);
}

function itemSummary(value: unknown, index: number): string {
  if (!value || typeof value !== "object" || Array.isArray(value)) return scalarText(value);
  const rec = value as Record<string, unknown>;
  const verdict = rec.verdict;
  const verdictText = verdict && typeof verdict === "object" && !Array.isArray(verdict)
    ? (verdict as Record<string, unknown>).text
    : verdict;
  const parts = [
    rec.name,
    rec.posName ?? rec.gua ?? rec.gong,
    rec.result ?? verdictText ?? rec.desc ?? rec.text,
  ]
    .filter((part): part is string | number => typeof part === "string" || typeof part === "number")
    .map(String);
  return parts.length ? parts.join(" · ") : `第 ${index + 1} 项`;
}

export function FengshuiRemainderResultTree({ value, depth = 0 }: { value: unknown; depth?: number }) {
  if (Array.isArray(value)) {
    if (!value.length) return <p className="fengshui-result-empty">无</p>;
    return (
      <ol className="fengshui-result-list">
        {value.map((item, index) => (
          <li key={index}>
            {item && typeof item === "object" ? (
              <details>
                <summary>{itemSummary(item, index)}</summary>
                <FengshuiRemainderResultTree value={item} depth={depth + 1} />
              </details>
            ) : (
              scalarText(item)
            )}
          </li>
        ))}
      </ol>
    );
  }
  if (!value || typeof value !== "object") return <span>{scalarText(value)}</span>;
  return (
    <dl className="fengshui-result-fields">
      {Object.entries(value as Record<string, unknown>)
        .filter(([key]) => !["__inputStatus", "available", "key", "tuFig"].includes(key))
        .map(([key, entry]) => {
          const label = RESULT_LABELS[key] || key;
          if (entry && typeof entry === "object") {
            const count = Array.isArray(entry) ? `（${entry.length}）` : "";
            if (depth === 0 && (key === "positions" || key === "palaces")) {
              return (
                <SharedKeyValueRow
                  as="div"
                  className="fengshui-result-group"
                  key={key}
                  label={<>{label}{count}</>}
                  value={<FengshuiRemainderResultTree value={entry} depth={depth + 1} />}
                />
              );
            }
            return (
              <div className="fengshui-result-group" key={key}>
                <dd>
                  <details>
                    <summary>{label}{count}</summary>
                    <FengshuiRemainderResultTree value={entry} depth={depth + 1} />
                  </details>
                </dd>
              </div>
            );
          }
          const displayed = RESULT_VALUES[key]?.[String(entry)] ?? scalarText(entry);
          return (
            <SharedKeyValueRow
              as="div"
              className="fengshui-result-field"
              key={key}
              label={<>{label}</>}
              value={<>{displayed}</>}
            />
          );
        })}
    </dl>
  );
}
