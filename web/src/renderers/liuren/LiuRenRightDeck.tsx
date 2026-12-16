import { useEffect, useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { LiurenPanels } from "../../platform/liureng/panels";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { RESPONSIVE_QUERIES } from "../../design/breakpoints";
import {
  buildSanChuanRelationData,
  type LiurenOverviewItem,
  type LiurenReferenceItem,
} from "./liurenTypes";
import {
  RIGHT_DECK_COLORS,
  ReferenceCards,
  RightDeckCard,
  rightDeckBodyStyle,
  rightDeckSmallStyle,
  rightDeckTitleStyle,
} from "./LiuRenRightDeckPrimitives";
import { BiFaPanel, ShenShaSection } from "./LiuRenRightDeckPanels";
import { QiZhengRightTab, XiangRightTab, ZhanDuanRightTab } from "./LiuRenRightDeckDetailTabs";

/**
 * 大六壬右栏八面板（格局 / 信息 / 毕法 / 参考 / 概览 / 占断 / 取象 / 七政）。
 *
 * 内容全部取自原版：文档正文来自 vendored 文档模块（逐字节复制）与 liurenReference.js（逐字提取段），
 * 命中全部基于当前盘的真实数据（金标见 tests/liuren-panels-golden.test.ts）。无命中/无数据一律如实显示。
 */
const TABS = [
  { key: "dage", label: "格局" },
  { key: "meta", label: "信息" },
  { key: "bifa", label: "毕法" },
  { key: "reference", label: "参考" },
  { key: "overview", label: "概览" },
  { key: "zhanduan", label: "占断" },
  { key: "xiang", label: "取象" },
  { key: "qizheng", label: "七政" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

/** 右栏面板页签键（供工作台受控切换）。 */
export type LiurenDeckTab = TabKey;

export interface LiuRenRightDeckProps {
  panels: LiurenPanels;
  /** 受控页签；不传时由组件内部维护 */
  activeTab?: LiurenDeckTab;
  onTabChange?: (tab: LiurenDeckTab) => void;
  /** 受控占事类型；不传时由组件内部维护 */
  category?: string;
  onCategoryChange?: (category: string) => void;
  /** 取象开关（关时取象页签只作提示） */
  xiangEnabled?: boolean;
  /** 当前选中的取象地支（用于高亮） */
  selectedBranch?: string | null;
}

export function LiuRenRightDeck({
  panels,
  activeTab,
  onTabChange,
  category,
  onCategoryChange,
  xiangEnabled = true,
  selectedBranch = null,
}: LiuRenRightDeckProps) {
  const [innerTab, setInnerTab] = useState<TabKey>("dage");
  const [innerCategory, setInnerCategory] = useState<string>(panels.zhanduan?.key || "general");
  const tab = activeTab ?? innerTab;
  const zhanCategory = category ?? innerCategory;
  const setTab = (next: TabKey) => {
    setInnerTab(next);
    onTabChange?.(next);
  };
  const setZhanCategory = (next: string) => {
    setInnerCategory(next);
    onCategoryChange?.(next);
  };
  const wide = useMediaQuery(RESPONSIVE_QUERIES.liurenWide, true);
  const [shenshaOpen, setShenshaOpen] = useState(wide);
  useEffect(() => setShenshaOpen(wide), [wide]);

  if (!panels.ok) {
    return (
      <section className="technique-sub-panel xy-liuren-deck" aria-label="大六壬右栏">
        <p role="alert" className="xy-liuren-alert">{panels.error || "右栏起课失败"}</p>
      </section>
    );
  }

  const xiangData = buildSanChuanRelationData(panels);
  const dageItems = panels.dage as LiurenReferenceItem[];
  const xiaojuMainItems = panels.xiaojuMain as LiurenReferenceItem[];
  const xiaojuRefItems = panels.xiaojuReferences as LiurenReferenceItem[];
  const overviewItems = panels.overview as LiurenOverviewItem[];

  return (
    <Tabs
      unstyled
      value={tab}
      onValueChange={(value) => {
        if (typeof value === "string") setTab(value as TabKey);
      }}
      render={<section />}
      className="technique-sub-panel xy-liuren-deck"
      aria-label="大六壬右栏"
    >
      <TabsList
        unstyled
        fill
        variant="line"
        activateOnFocus
        aria-label="六壬右栏面板"
        className="xy-liuren-tabs"
      >
        {TABS.map((item) => (
          <TabsTrigger unstyled key={item.key} value={item.key} className="xy-liuren-tab">
            {item.label}
          </TabsTrigger>
        ))}
      </TabsList>

      {TABS.map((item) => (
        <TabsContent
          unstyled
          keepMounted
          key={item.key}
          value={item.key}
          className={tab === item.key ? "xy-liuren-tabpanel" : undefined}
        >
          {tab === item.key && (
            <>
              {tab === "dage" ? (
                <>
                  <div style={{ ...rightDeckSmallStyle, margin: "2px 0 0" }}>
                    大格按课式/全课克贼机械命中；小局按三传与课体条件命中。
                  </div>
                  <div style={{ ...rightDeckTitleStyle, margin: "2px 0 0" }}>大格</div>
                  <ReferenceCards
                    items={dageItems}
                    textOf={panels.dageText}
                    emptyText="当前盘暂未命中可判定的大格。"
                    badge="课式命中"
                  />
                  <div style={{ ...rightDeckTitleStyle, margin: "4px 0 0" }}>小局</div>
                  <ReferenceCards
                    items={xiaojuMainItems}
                    textOf={panels.xiaojuText}
                    emptyText="当前盘暂未命中已收录的小局条件。"
                    badge="小局"
                  />
                </>
              ) : null}

              {tab === "meta" ? (
                <>
                  {panels.info.groups.map((group) => (
                    <RightDeckCard key={group.title} heading={group.title}>
                      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                        {group.rows.map((row, i) => (
                          <div
                            key={`${row.key}_${i}`}
                            style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 12 }}
                          >
                            <span style={rightDeckSmallStyle}>{row.key}</span>
                            <strong style={{ color: RIGHT_DECK_COLORS.TEXT, textAlign: "right" }}>
                              {row.value}
                            </strong>
                          </div>
                        ))}
                      </div>
                    </RightDeckCard>
                  ))}
                </>
              ) : null}

              {tab === "bifa" ? <BiFaPanel panels={panels} /> : null}

              {tab === "reference" ? (
                <ReferenceCards
                  items={xiaojuRefItems}
                  textOf={panels.xiaojuText}
                  emptyText="当前盘暂无可展示的参考条目。"
                  badge="参考"
                />
              ) : null}

              {tab === "overview" ? (
                <>
                  <details
                    className="xy-liuren-fold"
                    data-testid="liuren-shensha-fold"
                    open={shenshaOpen}
                    onToggle={(event) => setShenshaOpen((event.currentTarget as HTMLDetailsElement).open)}
                  >
                    <summary>神煞与课体结构（辅助）</summary>
                    <ShenShaSection panels={panels} />
                  </details>
                  {overviewItems.length ? (
                    overviewItems.map((entry, i) => (
                      <RightDeckCard
                        key={`${entry.key}_${i}`}
                        heading={entry.name}
                        badge={entry.group === "laiyi" ? "天将发用来意诀" : "天将杂主吉凶"}
                      >
                        <div style={rightDeckBodyStyle}>{panels.overviewText(entry)}</div>
                        {entry.evidence && entry.evidence.length ? (
                          <div style={{ ...rightDeckSmallStyle, marginTop: 6 }}>
                            依据：{entry.evidence.join("；")}
                          </div>
                        ) : null}
                      </RightDeckCard>
                    ))
                  ) : (
                    <RightDeckCard>
                      <div style={rightDeckSmallStyle}>
                        当前盘未命中“天将发用来意诀/天将杂主吉凶”条目。
                      </div>
                    </RightDeckCard>
                  )}
                </>
              ) : null}

              {tab === "zhanduan" ? (
                <ZhanDuanRightTab
                  panels={panels}
                  zhanCategory={zhanCategory}
                  onZhanCategoryChange={setZhanCategory}
                />
              ) : null}

              {tab === "xiang" ? (
                <XiangRightTab
                  panels={panels}
                  xiangEnabled={xiangEnabled}
                  xiangData={xiangData}
                  selectedBranch={selectedBranch}
                />
              ) : null}

              {tab === "qizheng" ? <QiZhengRightTab panels={panels} /> : null}
            </>
          )}
        </TabsContent>
      ))}
    </Tabs>
  );
}
