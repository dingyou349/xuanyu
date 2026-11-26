import { Button as ShadcnButton } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useState, useMemo, type ReactNode } from "react";
import { object, literal } from "../utils/resultValue";
import { ResultShell } from "./result-shell/ResultShell";
import { notFetched } from "./degradeCopy";

export interface YaoLine {
  pos: number; // 1 to 6 (初爻=1, 上爻=6)
  name: string; // 初爻, 二爻, etc.
  yin: boolean; // false = Yang ⚊, true = Yin ⚋
  moving?: boolean; // 动爻发用
  movingSymbol?: "○" | "✕"; // 老阳或老阴
  sixGod?: string; // 青龙, 朱雀, 勾陈, 螣蛇, 白虎, 玄武
  sixKin?: string; // 父母, 官鬼, 兄弟, 妻财, 子孙
  branch?: string; // 子, 丑, 寅...
  element?: string; // 金, 木, 水, 火, 土
  shiYing?: "世" | "应" | "";
}

export interface LiuYaoBoardProps {
  title?: string;
  guaName?: string;
  yaos?: YaoLine[];
  result?: Record<string, unknown>;
}

// 常见八卦卦象与五行
const TRIGRAMS: Record<string, { name: string; nature: string; element: string }> = {
  "111": { name: "乾", nature: "天", element: "金" },
  "011": { name: "兑", nature: "泽", element: "金" },
  "101": { name: "离", nature: "火", element: "火" },
  "001": { name: "震", nature: "雷", element: "木" },
  "110": { name: "巽", nature: "风", element: "木" },
  "010": { name: "坎", nature: "水", element: "水" },
  "100": { name: "艮", nature: "山", element: "土" },
  "000": { name: "坤", nature: "地", element: "土" },
};

// 六十四卦名速查表 (上卦 + 下卦)
const HEXAGRAM_NAMES: Record<string, string> = {
  "乾乾": "乾为天", "坤坤": "坤为地", "水雷": "水雷屯", "山水": "山水蒙",
  "水天": "水天需", "天水": "天水讼", "地水": "地水师", "水地": "水地比",
  "风天": "风天小畜", "天泽": "天泽履", "地天": "地天泰", "天地": "天地否",
  "天火": "天火同人", "火天": "火天大有", "地山": "地山谦", "雷地": "雷地豫",
  "泽雷": "泽雷随", "山风": "山风蛊", "地泽": "地泽临", "风地": "风地观",
  "火雷": "火雷噬嗑", "山火": "山火贲", "山地": "山地剥", "地雷": "地雷复",
  "天雷": "天雷无妄", "山天": "山天大畜", "山雷": "山雷颐", "泽风": "泽风大过",
  "坎坎": "坎为水", "离离": "离为火", "泽山": "泽山咸", "雷风": "雷风恒",
  "天山": "天山遁", "雷天": "雷天大壮", "火地": "火地晋", "地火": "地火明夷",
  "风火": "风火家人", "火泽": "火泽睽", "水山": "水山蹇", "雷水": "雷水解",
  "山泽": "山泽损", "风雷": "风雷益", "泽天": "泽天夬", "天风": "天风姤",
  "泽地": "泽地萃", "地风": "地风升", "泽水": "泽水困", "水风": "水风井",
  "泽火": "泽火革", "火风": "火风鼎", "震震": "震为雷", "艮艮": "艮为山",
  "风山": "风山渐", "雷泽": "雷泽归妹", "雷火": "雷火丰", "火山": "火山旅",
  "巽巽": "巽为风", "兑兑": "兑为泽", "风水": "风水涣", "水泽": "水泽节",
  "风泽": "风泽中孚", "雷山": "雷山小过", "水火": "水火既济", "火水": "火水未济",
};

/** 未取数时如实说明，绝不回落任何固定卦/六亲/六神。 */
const NO_DATA_NOTE = "未取数：本盘未提供六爻数据（需要 6 爻的 yaos 或 result.yaos），不显示固定卦象。";

function getTrigramFromBits(bits: number[]): { name: string; nature: string; element: string } {
  const key = bits.map((b) => (b ? "1" : "0")).join("");
  return TRIGRAMS[key] || { name: "乾", nature: "天", element: "金" };
}

function resolveGuaName(yaos: YaoLine[]): string {
  // Pos 1,2,3 is lower trigram; Pos 4,5,6 is upper trigram
  // Note: in yaos array, pos 1 is index from bottom. Let's sort by pos asc:
  const sorted = [...yaos].sort((a, b) => a.pos - b.pos);
  const lowerBits = sorted.slice(0, 3).map((y) => (y.yin ? 0 : 1));
  const upperBits = sorted.slice(3, 6).map((y) => (y.yin ? 0 : 1));

  const lower = getTrigramFromBits(lowerBits);
  const upper = getTrigramFromBits(upperBits);

  const directPair = `${upper.nature}${lower.nature}`;
  if (HEXAGRAM_NAMES[directPair]) return HEXAGRAM_NAMES[directPair];
  const namePair = `${upper.name}${lower.name}`;
  if (HEXAGRAM_NAMES[namePair]) return HEXAGRAM_NAMES[namePair];
  return `${upper.name}上${lower.name}下`;
}

export function LiuYaoBoard({ title, guaName, yaos, result }: LiuYaoBoardProps): ReactNode {
  const [activeTab, setActiveTab] = useState<"ben" | "bian" | "hu">("ben");
  const [selectedYao, setSelectedYao] = useState<number | null>(null);

  // 解析并构建本卦 Yaos：只接受真实提供的 6 爻，缺字段如实留空（不补造固定六神/六亲）。
  const benYaos = useMemo<YaoLine[] | null>(() => {
    if (yaos && yaos.length === 6 &&
        yaos.every(y => y && Number.isInteger(y.pos) && y.pos >= 1 && y.pos <= 6 && typeof y.yin === "boolean") &&
        new Set(yaos.map(y => y.pos)).size === 6) return yaos;
    if (result) {
      const r = object(result);
      if (Array.isArray(r.yaos) && r.yaos.length === 6 && r.yaos.every((y: any) =>
        y && typeof y === "object" && (typeof y.yin === "boolean" || y.value === 0 || y.value === 1))) {
        return r.yaos.map((y: any, idx: number) => {
          const yin = typeof y.yin === "boolean" ? y.yin : y.value === 0;
          return {
            pos: 6 - idx,
            name: ["初爻", "二爻", "三爻", "四爻", "五爻", "上爻"][5 - idx],
            yin,
            moving: Boolean(y.moving || y.change),
            movingSymbol: y.movingSymbol || (y.moving ? (yin ? "✕" : "○") : undefined),
            sixGod: y.sixGod || y.god || "",
            sixKin: y.sixKin || y.kin || "",
            branch: y.branch || y.zhi || "",
            element: y.element || "",
            shiYing: y.shiYing || "",
          };
        });
      }
    }
    return null;
  }, [yaos, result]);

  // 计算变卦 (之卦): 动爻阴阳翻转
  const bianYaos = useMemo<YaoLine[]>(() => {
    return (benYaos || []).map((y) => {
      if (y.moving) {
        return {
          ...y,
          yin: !y.yin,
          moving: false,
          movingSymbol: undefined,
        };
      }
      return { ...y };
    });
  }, [benYaos]);

  // 计算互卦 (Nuclear Hexagram):
  // 下卦由本卦 2、3、4 爻组成；上卦由本卦 3、4、5 爻组成
  const huYaos = useMemo<YaoLine[]>(() => {
    if (!benYaos) return [];
    const sorted = [...benYaos].sort((a, b) => a.pos - b.pos);
    // pos 2 is index 1, pos 3 is index 2, pos 4 is index 3, pos 5 is index 4
    const y2 = sorted[1];
    const y3 = sorted[2];
    const y4 = sorted[3];
    const y5 = sorted[4];

    return [
      { pos: 6, name: "上爻", yin: y5.yin, moving: false, sixGod: "", sixKin: "", branch: "" },
      { pos: 5, name: "五爻", yin: y4.yin, moving: false, sixGod: "", sixKin: "", branch: "" },
      { pos: 4, name: "四爻", yin: y3.yin, moving: false, sixGod: "", sixKin: "", branch: "" },
      { pos: 3, name: "三爻", yin: y4.yin, moving: false, sixGod: "", sixKin: "", branch: "" },
      { pos: 2, name: "二爻", yin: y3.yin, moving: false, sixGod: "", sixKin: "", branch: "" },
      { pos: 1, name: "初爻", yin: y2.yin, moving: false, sixGod: "", sixKin: "", branch: "" },
    ];
  }, [benYaos]);

  const hasMoving = useMemo(() => (benYaos || []).some((y) => y.moving), [benYaos]);
  const hasCast = Boolean(benYaos);
  const benGuaName = benYaos ? guaName || resolveGuaName(benYaos) : "";
  const bianGuaName = benYaos ? (hasMoving ? resolveGuaName(bianYaos) : "无变卦 (六爻安静)") : "";
  const huGuaName = benYaos ? resolveGuaName(huYaos) : "";

  // 农历与旬空提取
  const r = result ? object(result) : {};
  const nongli = object(r.nongli);
  const monthGanZi = literal(nongli.monthGanZi || r.monthGanZi);
  const dayGanZi = literal(nongli.dayGanZi || r.dayGanZi);
  const xunKong = literal(nongli.xunKong || r.xunKong);

  const currentDisplayYaos: YaoLine[] = activeTab === "ben" ? benYaos || [] : activeTab === "bian" ? bianYaos : huYaos;
  const currentGuaTitle = activeTab === "ben" ? benGuaName : activeTab === "bian" ? bianGuaName : huGuaName;
  const conclusionText = hasCast ? [
    `【${activeTab === "ben" ? "本卦" : activeTab === "bian" ? "之卦" : "互卦"} · ${currentGuaTitle}】`,
    ...[["月", monthGanZi], ["日", dayGanZi], ["旬空", xunKong]]
      .filter(([, value]) => value && value !== "未提供")
      .map(([label, value]) => `${label}：${value}`),
    ...currentDisplayYaos.map(y => [y.name, y.yin ? "阴爻" : "阳爻", y.moving ? `动${y.movingSymbol || ""}` : "",
      y.sixGod, y.sixKin, y.branch, y.element, y.shiYing].filter(Boolean).join(" · ")),
  ].join("\n") : "";

  return (
    <ResultShell
      kind="wuzhao"
      rootClassName="result-block liuyao-section"
      description="本卦 · 之卦 · 互卦三位一体 · 纳甲装卦与神煞透镜"
      tools={{ kind: "wuzhao", conclusionText }}
      state={{ empty: !hasCast, emptyText: notFetched("五兆占象卦位结果") }}
    >
      <div className="section-title">
        <div>
          <span className="eyebrow">I CHING · LIU YAO HEXAGRAM TRIAD</span>
          {title ? <p className="meta" style={{ marginTop: 2, marginBottom: 0 }}>{title}</p> : null}
        </div>
        <span className="tag gold-tag">易卜玄镜</span>
      </div>

      {/* 农历干支与旬空指标横幅 */}
      {(monthGanZi || dayGanZi || xunKong) && (
        <div className="liuyao-meta-strip">
          {monthGanZi && (
            <div className="liuyao-badge">
              <span className="meta">月建</span>
              <strong>{monthGanZi}</strong>
            </div>
          )}
          {dayGanZi && (
            <div className="liuyao-badge">
              <span className="meta">日建</span>
              <strong>{dayGanZi}</strong>
            </div>
          )}
          {xunKong && (
            <div className="liuyao-badge kong">
              <span className="meta">旬空</span>
              <strong style={{ color: "var(--nebula-violet)" }}>{xunKong}</strong>
            </div>
          )}
          <div className="liuyao-badge">
            <span className="meta">动爻</span>
            <strong>{!hasCast ? "—" : hasMoving ? `${(benYaos || []).filter((y) => y.moving).length} 爻发用` : "六爻安静"}</strong>
          </div>
        </div>
      )}

      {/* 未取数：绝不回落固定卦 */}
      {!hasCast && (
        <p role="alert" className="meta" style={{ marginTop: 10 }}>
          {NO_DATA_NOTE}
        </p>
      )}

      {/* 卦象三位一体切换栏 */}
      {hasCast && (
        <>
          <RadioGroup<"ben" | "bian" | "hu"> liquidTabs className="liuyao-triad-tabs flex" aria-label="六爻卦象"
            value={activeTab} onValueChange={setActiveTab}>
            <RadioGroupItem variant="segment" nativeButton render={<button type="button" />} value="ben"
              className={`triad-btn ${activeTab === "ben" ? "active" : ""}`}
            >
              <strong>本卦</strong>: {benGuaName}
            </RadioGroupItem>
            {hasMoving && (
              <RadioGroupItem variant="segment" nativeButton render={<button type="button" />} value="bian"
                className={`triad-btn ${activeTab === "bian" ? "active" : ""}`}
              >
                <strong>之卦</strong>: {bianGuaName}
              </RadioGroupItem>
            )}
            <RadioGroupItem variant="segment" nativeButton render={<button type="button" />} value="hu"
              className={`triad-btn ${activeTab === "hu" ? "active" : ""}`}
            >
              <strong>互卦</strong>: {huGuaName}
            </RadioGroupItem>
          </RadioGroup>
    
          <div className="liuyao-board-container">
            <div className="liuyao-board-header">
              <h5>
                {activeTab === "ben" ? "本卦 (事之根本)" : activeTab === "bian" ? "之卦 / 变卦 (事之后果)" : "互卦 (事之中变)"} · {currentGuaTitle}
              </h5>
              <small className="meta">点击单爻查看象意</small>
            </div>
    
            <div className="liuyao-lines">
              {currentDisplayYaos.map((y) => {
                const isSelected = selectedYao === y.pos;
                return (
                  <ShadcnButton unstyled render={<div />} nativeButton={false}
                    key={`yao-${y.pos}`}
                    className={`liuyao-row ${y.moving ? "moving-row" : ""} ${isSelected ? "selected-row" : ""}`}
                    onClick={() => setSelectedYao(isSelected ? null : y.pos)}
                    aria-pressed={isSelected}
                  >
                    {/* Six God Badge */}
                    <div className="god-column">
                      {y.sixGod ? (
                        <span className={`god-tag god-${y.sixGod}`}>{y.sixGod}</span>
                      ) : (
                        <span className="god-placeholder">—</span>
                      )}
                    </div>
    
                    {/* Six Kin and Branch */}
                    <div className="kin-column">
                      <span className="kin-text">{y.sixKin || "—"}</span>
                      <span className="branch-text">{y.branch || "—"}</span>
                    </div>
    
                    {/* Graphic Yao Bar (Solid or Broken) */}
                    <div className="yao-graphic-wrapper">
                      {y.yin ? (
                        <div className="yin-bar">
                          <span className="yin-segment left" />
                          <span className="yin-gap">
                            {y.moving ? <span className="change-symbol">{y.movingSymbol || "✕"}</span> : null}
                          </span>
                          <span className="yin-segment right" />
                        </div>
                      ) : (
                        <div className="yang-bar">
                          {y.moving ? <span className="change-symbol center">{y.movingSymbol || "○"}</span> : null}
                        </div>
                      )}
                    </div>
    
                    {/* Shi / Ying Indicator */}
                    <div className="shiying-column">
                      {y.shiYing ? (
                        <span className={`shiying-badge ${y.shiYing === "世" ? "shi" : "ying"}`}>
                          {y.shiYing}
                        </span>
                      ) : (
                        <span className="shiying-empty" />
                      )}
                    </div>
    
                    {/* Yao Position Label */}
                    <div className="pos-column">
                      <small>{y.name}</small>
                    </div>
                  </ShadcnButton>
                );
              })}
            </div>
    
            {/* Legend */}
            <div className="liuyao-legend">
              <span>⚊ 阳爻 / ⚋ 阴爻</span>
              <span className="legend-accent">○ 老阳发用</span>
              <span className="legend-danger">✕ 老阴发用</span>
              <span>世 / 应 宾主定位</span>
            </div>
          </div>
        </>
      )}
    </ResultShell>
  );
}
