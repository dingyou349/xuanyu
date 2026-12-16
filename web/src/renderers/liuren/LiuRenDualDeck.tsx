import { useEffect } from "react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { LiurenPanels } from "../../platform/liureng/panels";
import { DA_GE_META } from "../../platform/zeri/liurengMainCore.js";
import {
  buildSanChuanRelationData,
  type LiurenDaGeMetaEntry,
  type LiurenZhanDuanEntry,
} from "./liurenTypes";
import { LiuRenDualPlainTabs } from "./LiuRenDualPlainTabs";
import { LiuRenDualProTabs } from "./LiuRenDualProTabs";

export type PlainDeckTab = "plain-trend" | "plain-xiang" | "plain-dage" | "plain-guide";
export type ProDeckTab = "pro-geju" | "pro-zhanduan" | "pro-shensha" | "pro-xiang" | "pro-info";

const PLAIN_TABS: ReadonlyArray<{ key: PlainDeckTab; label: string }> = [
  { key: "plain-trend", label: "课象直断" },
  { key: "plain-xiang", label: "神将取象" },
  { key: "plain-dage", label: "课格精华" },
  { key: "plain-guide", label: "六壬速识" },
];

const PRO_TABS: ReadonlyArray<{ key: ProDeckTab; label: string }> = [
  { key: "pro-geju", label: "课格·毕法" },
  { key: "pro-zhanduan", label: "占断·应期" },
  { key: "pro-shensha", label: "神煞·空遁" },
  { key: "pro-xiang", label: "取象·传系" },
  { key: "pro-info", label: "详参·七政" },
];

export interface LiuRenDualDeckProps {
  panels: LiurenPanels;
  viewMode: "plain" | "pro";
  activePlainTab: PlainDeckTab;
  onPlainTabChange: (tab: PlainDeckTab) => void;
  activeProTab: ProDeckTab;
  onProTabChange: (tab: ProDeckTab) => void;
  category: string;
  onCategoryChange: (category: string) => void;
  selectedBranch: string;
  onSelectBranch: (branch: string) => void;
  /** 天将 → 天盘地支 映射，供「六壬速识」点击天将反亮盘面 */
  jiangToBranch: Record<string, string>;
}

export function LiuRenDualDeck({
  panels,
  viewMode,
  activePlainTab,
  onPlainTabChange,
  activeProTab,
  onProTabChange,
  category,
  onCategoryChange,
  selectedBranch,
  onSelectBranch,
  jiangToBranch,
}: LiuRenDualDeckProps) {
  useEffect(() => {
    if (!selectedBranch) return;
    // 尽量平滑滚到选中的取象卡（若当前位于取象页）
    const el = document.querySelector(`[data-liuren-xiang-branch="${selectedBranch}"]`);
    if (el && typeof (el as HTMLElement).scrollIntoView === "function") {
      try {
        (el as HTMLElement).scrollIntoView({ block: "nearest", behavior: "smooth" });
      } catch {
        /* jsdom fallback */
      }
    }
  }, [selectedBranch, activePlainTab, activeProTab]);

  if (!panels.ok) {
    return (
      <section className="liuren-dual-deck" aria-label="大六壬解读舱">
        <p role="alert" className="liuren-error-banner">{panels.error || "解读面板数据构建失败"}</p>
      </section>
    );
  }

  const zd = (panels.zhanduan.byCategory[category] as LiurenZhanDuanEntry | null) || null;
  const xiangData = buildSanChuanRelationData(panels);
  const panStyleName: string = panels.context?.panStyle?.name || "";
  const dageLead = panels.dage[0];
  const dageLeadMeta = dageLead?.key
    ? (DA_GE_META as Record<string, LiurenDaGeMetaEntry>)[dageLead.key]
    : undefined;

  if (viewMode === "plain") {
    return (
      <Tabs
        value={activePlainTab}
        onValueChange={(v) => {
          if (typeof v === "string") onPlainTabChange(v as PlainDeckTab);
        }}
        render={<section />}
        className="liuren-dual-deck"
        aria-label="大六壬简明解读舱"
      >
        <TabsList
          variant="segmented"
          shape="rounded"
          fill
          activateOnFocus
          aria-label="六壬简明解读页"
          className="liuren-deck-tabs"
        >
          {PLAIN_TABS.map((t) => (
            <TabsTrigger key={t.key} value={t.key} className="liuren-deck-tab">
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <LiuRenDualPlainTabs
          panels={panels}
          category={category}
          onCategoryChange={onCategoryChange}
          selectedBranch={selectedBranch}
          onSelectBranch={onSelectBranch}
          jiangToBranch={jiangToBranch}
          zd={zd}
          xiangData={xiangData}
          panStyleName={panStyleName}
          dageLeadMeta={dageLeadMeta}
        />
      </Tabs>
    );
  }

  // 专业研课模式（5 组高频单行主栏，100% 覆盖原版 8 面板全部内容）
  return (
    <Tabs
      value={activeProTab}
      onValueChange={(v) => {
        if (typeof v === "string") onProTabChange(v as ProDeckTab);
      }}
      render={<section />}
      className="liuren-dual-deck"
      aria-label="六壬右栏面板"
    >
      <TabsList
        variant="segmented"
        shape="rounded"
        fill
        activateOnFocus
        aria-label="六壬右栏面板"
        className="liuren-deck-tabs"
      >
        {PRO_TABS.map((t) => (
          <TabsTrigger key={t.key} value={t.key} className="liuren-deck-tab">
            {t.label}
          </TabsTrigger>
        ))}
      </TabsList>

      <LiuRenDualProTabs
        panels={panels}
        category={category}
        onCategoryChange={onCategoryChange}
        selectedBranch={selectedBranch}
        onSelectBranch={onSelectBranch}
        jiangToBranch={jiangToBranch}
        zd={zd}
        xiangData={xiangData}
      />
    </Tabs>
  );
}
