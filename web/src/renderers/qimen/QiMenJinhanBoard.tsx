import React from "react";
import { Sparkles } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import { KeyValueRow } from "../../components/shared/KeyValueRow";
import { InspectorSection } from "../../components/workbench/InspectorSection";
import {
  StudioActionButton,
  StudioCommandBar,
  StudioSegmentedControl,
} from "../../components/workbench/StudioCommandBar";
import { formatJianChuLines, type JianChuRing } from "../../platform/calendar/jianChu";
import { PAIPAN_UI_OPTIONS } from "../../platform/qimen/route";
import { PALACES_LUOSHU } from "./qimenConstants";
import { evaluatePalaces, type PalaceEvaluation } from "./qimenEvaluator";
import { QiMenJianChuCard } from "./QiMenJianChu";
import { JianChuFrame } from "./QiMenPalaceMatrix";
import type { QimenJinhanCell, QimenJinhanInfo, QimenPanData, UnknownRecord } from "./qimenTypes";

export function jinhanPalaceKey(name: string): string {
  return String(name || "").replace(/宫$/, "").replace("离", "離").replace("兑", "兌");
}

export function buildJinhanPalaceEvaluations(cells: QimenJinhanCell[]): PalaceEvaluation[] {
  const maps = {
    tian: {} as Record<string, string>,
    di: {} as Record<string, string>,
    men: {} as Record<string, string>,
    xing: {} as Record<string, string>,
    shen: {} as Record<string, string>,
  };
  for (const cell of cells) {
    const key = jinhanPalaceKey(cell.palaceName);
    maps.tian[key] = cell.tianGan || "";
    maps.di[key] = cell.diGan || "";
    maps.men[key] = cell.door ? `${cell.door.replace(/门$/, "")}门` : "";
    maps.xing[key] = cell.tianXing || "";
    maps.shen[key] = cell.god || "";
  }
  return evaluatePalaces({
    tianMap: maps.tian,
    diMap: maps.di,
    menMap: maps.men,
    xingMap: maps.xing,
    shenMap: maps.shen,
    zhiFuPalace: "",
    zhiShiPalace: "",
    xunKong: {},
    maXing: {},
  });
}

export function buildJinhanAiSnapshotLines(args: {
  params: UnknownRecord;
  provenance: string;
  jinhan: QimenJinhanInfo;
  effectivePan?: QimenPanData;
  cells: QimenJinhanCell[];
}): string[] {
  const { params, provenance, jinhan, effectivePan, cells } = args;
  const txt = (v: unknown) => (v === null || v === undefined || v === "" ? "暂无数据" : `${v}`);
  const timeText = params.date ? `${String(params.date)} ${String(params.time || "")}`.trim() : "暂无数据";
  const menPaiLabel = effectivePan?.options?.jinhanMenPaiLabel || jinhan.menPai;
  return [
    `起局时间：${timeText}；算法来源：${provenance}`,
    `六十甲子：${txt(jinhan.dayGz)}日；${txt(jinhan.pantype)}盘；中宫：${txt(jinhan.center)}；门派：${txt(menPaiLabel)}`,
    `喜神方：${txt(jinhan.xiShen)}；大吉方：${txt(jinhan.daJiFang)}；吉时：${txt(jinhan.jiShi)}`,
    "九宫（门/星吉凶与方位）：",
    ...cells
      .slice()
      .sort((a, b) => a.palaceNum - b.palaceNum)
      .map(
        (c) =>
          `· ${c.palaceNum}宫·${txt(c.palaceName)}：${
            c.isCenter
              ? `中宫星 ${txt(c.tianXing)}（${txt(c.jinhanStarJi)}）`
              : `门 ${txt(c.door)}（${txt(c.jinhanDoorJi)}）；星 ${txt(c.tianXing)}（${txt(c.jinhanStarJi)}）`
          }${c.jinhanDir ? `；方位 ${c.jinhanDir}` : ""}${c.isXiShen ? "；喜神方" : ""}${c.isDaJi ? "；大吉方" : ""}`,
      ),
    `传本文字：${txt(jinhan.shiText)}`,
    ...formatJianChuLines(effectivePan?.jianChu),
  ];
}

function renderKeyValueRows(rows: Array<readonly [string, string] | false | "" | null | undefined>) {
  return (
    <dl className="m-0">
      {rows.map((row) => (row ? <KeyValueRow key={row[0]} as="div" label={row[0]} value={row[1]} /> : null))}
    </dl>
  );
}

export interface QiMenJinhanCommandBarProps {
  jinhan: QimenJinhanInfo;
  phone: boolean;
  compactLayout: boolean;
  canRecalculate: boolean;
  menPai: string;
  onChangeMenPai: (value: string) => void;
  onQuickPaiPanChange: (nextType: number) => void;
  quickFunctions: React.ReactNode;
  onAskAi: () => void;
  isPinnedLeft: boolean;
  onTogglePin: () => void;
  drawerOpen: boolean;
  onOpenDrawer: () => void;
}

export const QiMenJinhanCommandBar: React.FC<QiMenJinhanCommandBarProps> = ({
  jinhan,
  phone,
  compactLayout,
  canRecalculate,
  menPai,
  onChangeMenPai,
  onQuickPaiPanChange,
  quickFunctions,
  onAskAi,
  isPinnedLeft,
  onTogglePin,
  drawerOpen,
  onOpenDrawer,
}) => (
  <StudioCommandBar
    className="qimen-command-bar"
    ariaLabel="金函日家奇门指挥轨"
    left={
      <>
        <span className="xy-studio-meta-pill">
          <strong>金函日家</strong>
          <span>· {jinhan.dayGz || "—"}日 · {jinhan.pantype || "—"}盘</span>
        </span>
        {!phone && canRecalculate && (
          <Select
            value="6"
            onValueChange={(val) => {
              if (val != null) onQuickPaiPanChange(Number(val));
            }}
          >
            <SelectTrigger
              aria-label="奇门排盘家快切"
              className="qimen-paipan-quick-trigger h-7 min-h-7 max-md:min-h-7 pl-[9px] pr-2 py-0"
            >
              <span>日家·古籍金函系</span>
            </SelectTrigger>
            <SelectContent>
              {PAIPAN_UI_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={String(opt.value)} data-value={String(opt.value)}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <StudioSegmentedControl<string>
          ariaLabel="金函八门排法"
          value={menPai === "shun" ? "shun" : "book"}
          onValueChange={onChangeMenPai}
          options={[
            { value: "book", label: "书表直录" },
            { value: "shun", label: "全顺变体" },
          ]}
        />
      </>
    }
    quickFunctions={quickFunctions}
    actions={
      !phone ? (
        <StudioActionButton className="xy-studio-ai-handoff-btn" onClick={onAskAi}>
          <Sparkles size={12} aria-hidden="true" />
          <span>问AI</span>
        </StudioActionButton>
      ) : undefined
    }
    sidebarControl={{
      canPin: !compactLayout,
      pinned: isPinnedLeft,
      onTogglePin,
      drawerOpen,
      onOpenDrawer,
      settingsLabel: "参数",
      settingsAriaLabel: "参数",
      pinLabel: "固定参数栏",
      unpinLabel: "收起参数栏",
    }}
  />
);

export interface QiMenJinhanBoardProps {
  cells: QimenJinhanCell[];
  selected: string;
  onSelect: (palaceKey: string) => void;
  jianChu?: JianChuRing;
}

export const QiMenJinhanBoard: React.FC<QiMenJinhanBoardProps> = ({
  cells,
  selected,
  onSelect,
  jianChu,
}) => (
  <div className="qimen-board-frame" data-capture-chart-only>
    <JianChuFrame ring={jianChu}>
      <div aria-label="金函日家奇门九宫" className="qimen-jinhan-grid">
        {PALACES_LUOSHU.map((meta) => {
          const c = cells.find((cell) => jinhanPalaceKey(cell.palaceName) === meta.key);
          const isSelected = selected === meta.key;
          return (
            <ShadcnButton
              key={meta.key}
              type="button"
              unstyled
              aria-label={`金函${meta.name}`}
              aria-pressed={isSelected}
              onClick={() => onSelect(meta.key)}
              className={`qimen-jinhan-cell${isSelected ? " is-selected" : ""}${c?.isCenter ? " is-center" : ""}`}
            >
              <span className="qimen-jinhan-cell-head">
                <span className="qimen-jinhan-dir">
                  {c?.jinhanDir || (c?.isCenter ? "中宫" : meta.direction.split(" · ")[0])}
                </span>
                <span className="qimen-jinhan-badges">
                  {c?.isXiShen && <span className="qimen-jinhan-badge is-xishen">喜神</span>}
                  {c?.isDaJi && <span className="qimen-jinhan-badge is-daji">大吉</span>}
                </span>
              </span>

              <span className="qimen-jinhan-cell-body">
                {!c?.isCenter && (
                  <strong className={`qimen-jinhan-door${c?.jinhanDoorJi === "吉" ? " is-auspicious" : ""}`}>
                    {c?.door ? `${c.door.replace(/门$/, "")}门` : "—"}
                  </strong>
                )}
                <strong className={`qimen-jinhan-star${c?.jinhanStarJi === "吉" ? " is-auspicious" : ""}`}>
                  {c?.tianXing || "—"}
                </strong>
              </span>

              <span className="qimen-jinhan-cell-foot">
                {meta.name.replace(/宫$/, "")}
                {"一二三四五六七八九"[meta.number - 1]}
              </span>
            </ShadcnButton>
          );
        })}
      </div>
    </JianChuFrame>
  </div>
);

export interface QiMenJinhanOverviewProps {
  selected: string;
  detail?: QimenJinhanCell;
  jinhan: QimenJinhanInfo;
  effectivePan?: QimenPanData;
  casePanel: React.ReactNode;
}

export const QiMenJinhanOverview: React.FC<QiMenJinhanOverviewProps> = ({
  selected,
  detail,
  jinhan,
  effectivePan,
  casePanel,
}) => {
  const doorValue = `${detail?.isCenter ? "中宫无门" : detail?.door || "暂无数据"}${detail?.jinhanDoorJi ? ` · ${detail.jinhanDoorJi}` : ""}`;
  const starValue = `${detail?.tianXing || "暂无数据"}${detail?.jinhanStarJi ? ` · ${detail.jinhanStarJi}` : ""}`;

  return (
    <div aria-label="金函日家奇门判读" className="qimen-pro-stack">
      <InspectorSection
        title={`${PALACES_LUOSHU.find((item) => item.key === selected)?.name || "—"} · ${
          detail?.jinhanDir || (detail?.isCenter ? "中宫" : "方位暂无数据")
        }`}
      >
        {renderKeyValueRows([
          ["门", doorValue],
          ["星", starValue],
          ["起盘方式", "日家·古籍金函系"],
          ["日干支", `${jinhan.dayGz || "暂无数据"}（${jinhan.pantype || "暂无数据"}盘）`],
          ["八门排法", effectivePan?.options?.jinhanMenPaiLabel || jinhan.menPai || "暂无数据"],
          ["中宫星", jinhan.center || "暂无数据"],
          ["喜神方", jinhan.xiShen || "暂无数据"],
          ["大吉方", jinhan.daJiFang || "暂无数据"],
          ["吉时", jinhan.jiShi || "暂无数据"],
          effectivePan?.lunarText ? ["农历", effectivePan.lunarText] : false,
        ])}
      </InspectorSection>

      <InspectorSection title="十二时辰黄黑道">
        <p className="qimen-plain-copy">{jinhan.shiText || "暂无数据"}</p>
      </InspectorSection>
      <QiMenJianChuCard value={effectivePan?.jianChu} />
      {casePanel}
    </div>
  );
};

export interface QiMenJinhanPalaceDetailProps {
  detail?: QimenJinhanCell;
  activeEvaluation: PalaceEvaluation;
}

export const QiMenJinhanPalaceDetail: React.FC<QiMenJinhanPalaceDetailProps> = ({
  detail,
  activeEvaluation,
}) => {
  const doorValue = `${detail?.isCenter ? "中宫无门" : detail?.door || "暂无数据"}${detail?.jinhanDoorJi ? ` · ${detail.jinhanDoorJi}` : ""}`;
  const starValue = `${detail?.tianXing || "暂无数据"}${detail?.jinhanStarJi ? ` · ${detail.jinhanStarJi}` : ""}`;

  return (
    <div aria-label="金函八宫详情" className="qimen-pro-stack">
      {renderKeyValueRows([
        ["方位", detail?.jinhanDir || (detail?.isCenter ? "中宫" : activeEvaluation.pm.direction)],
        ["门", doorValue],
        ["星", starValue],
        detail?.isXiShen ? ["吉位", "喜神方"] : false,
        detail?.isDaJi ? ["吉方", "大吉方"] : false,
      ])}
    </div>
  );
};

export const QiMenJinhanResolution: React.FC = () => (
  <p className="qimen-muted-copy" role="status">
    金函盘未提供判断六害所需的完整天地奇仪和空亡数据，无法完整判断六害。
  </p>
);
