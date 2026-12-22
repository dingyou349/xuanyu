import { KeyValueRow as SharedKeyValueRow } from "@/components/shared/KeyValueRow";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import { buildShusuanGapsTabItem, ShuSuanInspectorPane } from "./ShuSuanInspectorPane";
import { ShuSuanKeCalibrationBar, useShuSuanStageControls } from "./ShuSuanKeCalibrationBar";
import { ShuSuanEditorialMasthead } from "./ShuSuanEditorialMasthead";
import type { ShuSuanLivePlainSummary } from "./shusuanPlainInsights";
import { useEffect, useMemo } from "react";
import { buildZhengChuanSnapshotText } from "../../ai/original/shusuan/adapters-b";
import { useZhengchuanSnapshot } from "./shusuanDisplayHelpers";
import { sourceSignature } from "../../ai/sourceIdentity";
import { bakeTable, calcXinyi, xiangTable, xingqingTable, XINYI_GONG } from "../../platform/shusuan/zhengchuanXinyi.js";
import type { XinyiSettings } from "./XinyiOptions";
import type { XinyiBakeRow, XinyiCellItem, XinyiModel, XinyiXiangRow, XinyiXingqingRow } from "./zhengchuanTypes";
import "./nanji-workbench.css";

type Props = {
  gender: "male" | "female";
  settings: XinyiSettings;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  chart: unknown;
  onLiveSummary?: (summary: ShuSuanLivePlainSummary | null) => void;
};
const cell = (item: XinyiCellItem) => (typeof item === "number" ? String(item) : `${item.mark ? `${item.mark} ` : ""}${item.num}`);
const rows = (values: XinyiCellItem[]) => values.map(cell).join("、") || "—";

type RowEntry = { label: string; text: string; selected?: boolean } | readonly [string, string] | false;

function RowList({ title, values, lookup = true }: { title: string; values: RowEntry[]; lookup?: boolean }) {
  return (
    <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card${lookup ? " zhengchuan-lookup" : ""}`}>
      <SharedSectionHeader title={title} titleAs="h3" />
      <dl>
        {values.map((row, index) => {
          if (!row) return null;
          const [label, text, selected] = "label" in row ? [row.label, row.text, row.selected] : [row[0], row[1], false];
          return <SharedKeyValueRow as="div" key={index} aria-current={selected || undefined} label={label} value={text} />;
        })}
      </dl>
    </SharedCard>
  );
}

const XINYI_KE_LIST = ["一刻", "二刻", "三刻", "四刻", "五刻", "六刻", "七刻", "八刻"] as const;

export function XinyiZhengchuanWorkbench({ gender, settings, activeTab, setActiveTab, chart, onLiveSummary }: Props) {
  const stageControls = useShuSuanStageControls();
  const model = useMemo<XinyiModel>(() => calcXinyi({ ...settings, gender: gender === "male" ? 1 : 0 }) as XinyiModel, [settings, gender]);
  useZhengchuanSnapshot("xinyi", buildZhengChuanSnapshotText(model) as string, sourceSignature(chart));

  useEffect(() => {
    if (!onLiveSummary) return;
    const pickedNums = (model.xiang?.picked || []).map((item) => item.num).join("、") || "—";
    const xqNums = model.xingqing?.nums?.join("、") || "—";
    onLiveSummary({
      school: "zhengchuan",
      subschool: "xinyi",
      headline: `八刻本命卦：${model.bake?.gua || "—"}（${settings.ke} × ${settings.gong}）`,
      metrics: [
        { label: "八刻本命卦", value: model.bake?.gua || "—", tone: "accent" },
        { label: "所查项 · 声", value: `${settings.item}项 · ${settings.sound}声` },
        { label: "项声条文号", value: pickedNums },
        { label: "性情条文号", value: xqNums },
      ],
      highlights: [
        {
          id: "zc-xinyi-note",
          label: "本支属典籍查表层（仅出秘数编号）",
          badge: "忠实原典",
          tone: "neutral",
          detail: "铁算心易古籍仅存部分口诀与秘数查表（未载条文正文与起数总例），点顶部「参数」可切换刻数、宫位、项别与声数查表。",
        },
      ],
      aiFocus: `铁算心易八刻分命 ${settings.ke}×${settings.gong} 得本命卦 ${model.bake?.gua || "—"}，${settings.item}项${settings.sound}声号 ${pickedNums}`,
    });
  }, [model, settings, onLiveSummary]);

  const xiang = xiangTable(settings.item) as { rowsA: XinyiXiangRow[]; rowsB: XinyiXiangRow[] } | null | undefined,
    xq = (xingqingTable() as XinyiXingqingRow[]).find((row) => row.zhi === settings.xqZhi);
  const tabs = [
    { key: "bake", label: "八刻分命", children: <RowList lookup={false} title="八刻分命 · 所得" values={[["刻数 × 宫", `${settings.ke} × ${settings.gong}`], ["本命卦", model.bake?.gua || "—"]]} /> },
    {
      key: "xiang",
      label: `${settings.item}项`,
      children: (
        <RowList
          lookup={false}
          title={`${settings.item}项 · ${settings.sound}声 · 所得`}
          values={[
            ["条文号", (model.xiang?.picked || []).map((item) => item.num).join("、") || "—"],
            model.xiang?.pickNote ? ["取值之别", model.xiang.pickNote] : false,
            ["本格全数", rows(model.xiang?.all || [])],
            model.xiang?.bracketNote ? ["括号之注", model.xiang.bracketNote] : false,
          ]}
        />
      ),
    },
    {
      key: "xingqing",
      label: "性情项",
      children: (
        <RowList
          lookup={false}
          title={`性情项 · ${settings.xqZhi} 支 · 余 ${settings.xqYushu} · 所得`}
          values={[
            ["条文号", model.xingqing?.nums?.join("、") || "—"],
            model.xingqing?.ambiguous ? ["存疑", model.xingqing.ambiguous] : false,
          ]}
        />
      ),
    },
    buildShusuanGapsTabItem(model.meta?.gaps),
  ];
  const selected = tabs.some((tab) => tab.key === activeTab) ? activeTab : "bake";

  return (
    <>
      <main className="xuanyu-kinastro-board nanji-board zhengchuan-board" aria-label="神数正传盘面">
        <ShuSuanEditorialMasthead
          title="神数正传 · 铁算心易（查询）"
          badge={gender === "male" ? "乾造" : "坤造"}
          metrics={[
            { label: "八刻本命卦", value: model.bake?.gua || "—", accent: true },
            { label: "当前刻宫", value: `${settings.ke} × ${settings.gong}宫` },
            { label: "查询项 · 声", value: `${settings.item}项 · ${settings.sound}声` },
          ]}
        />
        {stageControls ? (
          <>
            <ShuSuanKeCalibrationBar
              title="八刻分命快捷选刻"
              options={XINYI_KE_LIST}
              value={settings.ke}
              onChange={(nextKe) => stageControls.onChangeXinyiQuick({ ke: nextKe })}
              hint={`当前：${settings.ke} × ${settings.gong}宫 → 本命卦「${model.bake?.gua || "—"}」。`}
            />
            <div className="shusuan-filter-chips" role="group" aria-label="铁算心易八宫快捷切换">
              <span className="text-xs font-semibold text-xy-text-secondary">八宫</span>
              {XINYI_GONG.map((gong: string) => (
                <button
                  key={gong}
                  type="button"
                  className="shusuan-filter-chip"
                  aria-pressed={settings.gong === gong}
                  onClick={() => stageControls.onChangeXinyiQuick({ gong })}
                >
                  {gong}
                </button>
              ))}
            </div>
          </>
        ) : null}
        <RowList
          lookup={false}
          title="本支体例"
          values={[
            ["性质", "查询层 —— 古籍只出部分口诀与部分图表，未出起数入口。"],
            ["何以不推", "由生辰求各项声音、卦气、余数的方法古籍未载；命例只列结果而不示推导。"],
            ["条文正文", "本支条文库古籍未载，仅存秘数表，只出条文号。"],
          ]}
        />
        <RowList
          title="八刻分命表（刻数 × 八宫 → 本命卦）"
          values={(bakeTable() as XinyiBakeRow[]).map((row) => ({
            label: row.ke,
            selected: row.ke === settings.ke,
            text: row.guas
              .map((gua: string, index: number) => (row.ke === settings.ke && XINYI_GONG[index] === settings.gong ? `【${gua}】` : gua))
              .join(" "),
          }))}
        />
        {xiang && (
          <RowList
            title={`${settings.item}项条文秘数表`}
            values={[...xiang.rowsA, ...xiang.rowsB].map((row: XinyiXiangRow) => ({
              label: row.sound,
              selected: row.sound === settings.sound,
              text: rows(row.cell),
            }))}
          />
        )}
        {xq && (
          <RowList
            title={`性情项条文秘数表 · ${settings.xqZhi} 支`}
            values={xq.cells.map((value: number[], index: number) => ({
              label: `余 ${index + 1}`,
              selected: String(index + 1) === settings.xqYushu,
              text: value.join("、") || "—",
            }))}
          />
        )}
      </main>
      <ShuSuanInspectorPane
        subtitle="神数正传 · 铁算心易"
        tabsAriaLabel="正传信息页签"
        activeKey={selected}
        onChange={setActiveTab}
        items={tabs}
      />
    </>
  );
}
