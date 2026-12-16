import type { RefObject } from "react";
import type { SanshiComputeResult } from "../../platform/sanshi/compute";
import { RadioSegmentedControl } from "../../components/shared";
import { KeyValueRow } from "@/components/shared/KeyValueRow";
import { ResultFeedback } from "@/components/ui/feedback";
import { InspectorSection } from "@/components/workbench/InspectorSection";
import { InspectorTabStrip } from "@/components/workbench/InspectorTabStrip";
import { QiMenOverlayCards } from "../qimen/QiMenOverlay";
import { QiMenJianChuCard } from "../qimen/QiMenJianChu";
import { buildDaxianItems } from "../ziwei/ziweiLuck";
import { SanshiReadingSection } from "./SanshiReadingSection";
import { SanshiSihuaReading, type SanshiSihuaSelection } from "./SanshiSihuaReading";
import {
  SANSHI_DEEP_TABS,
  SANSHI_PALACES,
  SANSHI_TAB_GROUPS,
  palaceSection,
  type SanshiDeepTabKey,
  type SanshiDunjiaView,
  type SanshiPalace,
  type SanshiSection,
  type SanshiTabGroup,
} from "./sanshiTypes";

const NO_DATA = "暂无数据";
const dash = (value: unknown) => (value === null || value === undefined || value === "" ? "—" : String(value));

const OVERVIEW_GROUPS = [
  { title: "局与旬", labels: ["局数", "阴阳遁", "旬首", "旬仪", "本旬", "旬空", "时空", "驿马"] },
  { title: "值符 · 值使 · 月将", labels: ["值符", "值使", "月将"] },
] as const;
const OVERLAY_ROWS = new Set(["寄干", "天禽", "推演 · 翻宫", "推演 · 转宫", "推演说明", "十二建星"]);

function SanshiOverview({
  body,
  computed,
  timeAlg,
  after23,
}: {
  body: string;
  computed: SanshiComputeResult;
  timeAlg: number;
  after23: number;
}) {
  const dunjia = computed.dunjia as SanshiDunjiaView | undefined;
  const rows = body
    .split("\n")
    .filter((line) => line.trim())
    .map((line) => {
      const separator = line.search(/[：:]/);
      return separator > 0 ? { label: line.slice(0, separator), value: line.slice(separator + 1) } : { label: "", value: line };
    });
  const byLabel = new Map(rows.map(({ label, value }) => [label, value]));
  const horse = rows.find((row) => row.label === "时马" || row.label === "日马");
  const otherRows = rows.filter(
    (row) =>
      row !== horse &&
      !OVERLAY_ROWS.has(row.label) &&
      !OVERVIEW_GROUPS.some((group) => (group.labels as readonly string[]).includes(row.label)),
  );
  const spirits: Array<{ name: string; value?: unknown }> = dunjia?.shenSha?.allItems ?? [];
  return (
    <section className="sanshi-deck-panel" aria-label="三式分论·概览">
      {OVERVIEW_GROUPS.map(({ title, labels }) => (
        <InspectorSection key={title} title={title}>
          <div className="sanshi-info-grid">
            {labels.map((label) => (
              <KeyValueRow
                key={label}
                label={label === "驿马" ? horse?.label || label : label}
                layout="stacked"
                className={label === "局数" ? "sanshi-overview-lead" : undefined}
                value={dash(label === "驿马" ? horse?.value : byLabel.get(label))}
              />
            ))}
          </div>
        </InspectorSection>
      ))}
      <InspectorSection title="起盘口径">
        <KeyValueRow label="时间算法" value={timeAlg === 0 ? "真太阳时" : "直接时间"} />
        <KeyValueRow label="换日" value={after23 === 1 ? "23点算第二天" : "24点算第二天"} />
        {otherRows.map(({ label, value }, index) =>
          label ? (
            <KeyValueRow key={`${label}-${index}`} label={label} value={value} />
          ) : (
            <p key={index} className="m-0 whitespace-pre-wrap text-sm">
              {value}
            </p>
          ),
        )}
      </InspectorSection>
      <QiMenOverlayCards pan={dunjia} />
      <QiMenJianChuCard value={dunjia?.jianChu} />
      {spirits.length > 0 && (
        <InspectorSection title="神煞">
          <div className="sanshi-info-grid">
            {spirits.map((item, index) => (
              <KeyValueRow key={`${item.name}-${index}`} label={item.name} layout="stacked" value={dash(item.value)} />
            ))}
          </div>
        </InspectorSection>
      )}
    </section>
  );
}

export interface SanshiReadingDeckProps {
  deckRef: RefObject<HTMLElement | null>;
  phone: boolean;
  tabId: string;
  deepTab: SanshiDeepTabKey;
  palace: SanshiPalace;
  sections: SanshiSection[];
  computed: SanshiComputeResult;
  timeAlg: number;
  after23NewDay: number;
  pendingSources: boolean;
  sourceError: string;
  lastTabByGroup: RefObject<Partial<Record<SanshiTabGroup, SanshiDeepTabKey>>>;
  onSelectDeepTab: (next: SanshiDeepTabKey) => void;
  onSelectPalace: (next: SanshiPalace) => void;
  onSelectSihua: (value: SanshiSihuaSelection) => void;
}

export function SanshiReadingDeck({
  deckRef,
  phone,
  tabId,
  deepTab,
  palace,
  sections,
  computed,
  timeAlg,
  after23NewDay,
  pendingSources,
  sourceError,
  lastTabByGroup,
  onSelectDeepTab,
  onSelectPalace,
  onSelectSihua,
}: SanshiReadingDeckProps) {
  const selectedGroup = SANSHI_TAB_GROUPS.find((group) => group.tabs.some((tab) => tab === deepTab)) || SANSHI_TAB_GROUPS[0];
  const selectedTab = SANSHI_DEEP_TABS.find((item) => item.key === deepTab) || SANSHI_DEEP_TABS[0];
  const hasSubtabs = selectedGroup.tabs.length > 1;
  const chosenPalace = palaceSection(sections, palace);
  const activeSections: SanshiSection[] =
    selectedTab.key === "qimen-palaces"
      ? chosenPalace
        ? [chosenPalace]
        : []
      : (selectedTab.sections as readonly string[])
          .map((name) => sections.find((section) => section.name === name))
          .filter((item): item is SanshiSection => Boolean(item));

  const readingContent =
    pendingSources && !sourceError ? (
      <ResultFeedback compact loading loadingText="正在准备当前排盘的判读…" />
    ) : deepTab === "overview" && activeSections.length ? (
      <SanshiOverview body={activeSections[0].body} computed={computed} timeAlg={timeAlg} after23={after23NewDay} />
    ) : activeSections.length ? (
      activeSections.map((section) =>
        deepTab === "ziwei-sihua" && computed.ziweiSihua && buildDaxianItems(computed.ziweiSihua.chart).length ? (
          <SanshiSihuaReading
            key={section.name}
            body={section.body}
            chart={computed.ziweiSihua.chart}
            selection={computed.ziweiSihua}
            onChange={onSelectSihua}
          />
        ) : (
          <SanshiReadingSection
            key={section.name}
            name={section.name}
            body={section.body}
            palace={deepTab === "qimen-palaces"}
            notice={
              deepTab === "ziwei-sihua" &&
              computed.unavailable
                .filter((item) => item.includes("紫微"))
                .map((item) => <ResultFeedback compact empty={item} key={item} />)
            }
          />
        ),
      )
    ) : (
      <ResultFeedback
        compact
        empty={
          selectedGroup.value === "taiyi" && computed.taiyiUnavailable
            ? computed.taiyiUnavailable
            : `${NO_DATA}：本盘未产出${selectedTab.label}对应的内容。`
        }
      />
    );

  return (
    <aside
      ref={deckRef}
      className="sanshi-workspace-deck"
      data-workbench-inspector={phone ? "sheet" : ""}
      data-testid="sanshi-deck"
      aria-label="三式信息"
    >
      <header className="sanshi-deck-header">
        {!phone && <h3 data-inspector-title="">三式判读</h3>}
        <InspectorTabStrip
          aria-label="三式信息分类"
          variant="auto"
          shape="rounded"
          value={selectedGroup.value}
          items={SANSHI_TAB_GROUPS.map((group) => ({
            value: group.value,
            label: group.label,
            id: `${tabId}-group-tab-${group.value}`,
            controlsId: `${tabId}-group-panel-${group.value}`,
          }))}
          onValueChange={(groupKey) => {
            const group = SANSHI_TAB_GROUPS.find((item) => item.value === groupKey)!;
            onSelectDeepTab(lastTabByGroup.current[groupKey] || group.tabs[0]);
          }}
        />
        {hasSubtabs && (
          <InspectorTabStrip
            key={selectedGroup.value}
            aria-label={`${selectedGroup.label}分论`}
            variant="sub-segmented"
            value={deepTab}
            className="sanshi-detail-tabs"
            items={selectedGroup.tabs.map((key) => {
              const item = SANSHI_DEEP_TABS.find((tab) => tab.key === key)!;
              return {
                value: item.key,
                label: item.label.split("·").at(-1)!,
                id: `${tabId}-detail-tab-${item.key}`,
                controlsId: `${tabId}-detail-panel-${item.key}`,
              };
            })}
            onValueChange={onSelectDeepTab}
          />
        )}
        {deepTab === "qimen-palaces" && (
          <RadioSegmentedControl
            className="sanshi-palace-picker"
            ariaLabel="遁甲八宫"
            size="sm"
            options={SANSHI_PALACES.map((item) => ({ value: item, label: item }))}
            value={palace}
            onChange={onSelectPalace}
          />
        )}
      </header>
      {SANSHI_TAB_GROUPS.map((group) => (
        <div
          key={group.value}
          role="tabpanel"
          className="sanshi-deck-panel"
          id={`${tabId}-group-panel-${group.value}`}
          aria-labelledby={`${tabId}-group-tab-${group.value}`}
          hidden={group.value !== selectedGroup.value}
          tabIndex={group.tabs.length === 1 ? 0 : undefined}
        >
          {group.value === selectedGroup.value &&
            (hasSubtabs
              ? group.tabs.map((key) => (
                  <div
                    key={key}
                    role="tabpanel"
                    className="sanshi-deck-panel"
                    id={`${tabId}-detail-panel-${key}`}
                    aria-labelledby={`${tabId}-detail-tab-${key}`}
                    hidden={deepTab !== key}
                    tabIndex={0}
                  >
                    {deepTab === key && readingContent}
                  </div>
                ))
              : readingContent)}
        </div>
      ))}
    </aside>
  );
}
