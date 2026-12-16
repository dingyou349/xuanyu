import { useRef, type KeyboardEvent } from "react";
import { preferredScrollBehavior } from "@/design/motion";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import type { TimePlaceValue } from "../../components/time/TimePlaceControls";
import type { LIUYAO_GENDER_LABELS, LiuyaoCastFields } from "../../platform/liuyao/castFields";
import type { LiuyaoComputeResult } from "../../platform/liuyao/compute";
import { LiuYaoGuaCiPanel, type GuaCiEntry } from "./LiuYaoGuaCiPanel";
import { LiuYaoProDuanJuePanel } from "./LiuYaoProDuanJuePanel";
import { LiuYaoProOverviewPanel } from "./LiuYaoProOverviewPanel";
import { LiuYaoProZhuangPanel } from "./LiuYaoProZhuangPanel";
import { LiuYaoReferencePanel } from "./LiuYaoReferencePanel";
import { LiuYaoZhanLeiPanel } from "./LiuYaoZhanLeiPanel";
import { PANEL_TABS, type PanelTabKey } from "./liuyaoBoardHelpers";
import { isRecord, type LiuYaoAnalysis, type LiuYaoSettings } from "./liuyaoTypes";

export interface LiuYaoProDeckProps {
  panelId: string;
  panelTab: PanelTabKey;
  onPanelTabChange: (tab: PanelTabKey) => void;
  desktop: boolean;
  phone: boolean;
  shown: LiuyaoComputeResult;
  draft: TimePlaceValue;
  gender: keyof typeof LIUYAO_GENDER_LABELS;
  castInputs: LiuyaoCastFields;
  settings: LiuYaoSettings;
  randomRunning: boolean;
  selectedYaoPos: number | null;
  onSelectYaoPos: (pos: number) => void;
  guaCi: GuaCiEntry[];
}

export function LiuYaoProDeck({
  panelId,
  panelTab,
  onPanelTabChange,
  desktop,
  phone,
  shown,
  draft,
  gender,
  castInputs,
  settings,
  randomRunning,
  selectedYaoPos,
  onSelectYaoPos,
  guaCi,
}: LiuYaoProDeckProps) {
  const panelStack = useRef<HTMLDivElement>(null);
  const analysis = isRecord(shown.analysis) ? (shown.analysis as LiuYaoAnalysis) : null;

  const selectTab = (key: PanelTabKey) => {
    onPanelTabChange(key);
    if (desktop || phone) {
      if (key === panelTab) return;
      const scroller = phone ? panelStack.current?.closest(".xy-overlay-body") : panelStack.current;
      if (scroller) scroller.scrollTop = 0;
      return;
    }
    if (typeof document === "undefined") return;
    const panel = document.getElementById(`${panelId}-liuyao-panel-${key}`);
    if (panel && typeof panel.scrollIntoView === "function") {
      panel.scrollIntoView({ behavior: preferredScrollBehavior(), block: "start" });
    }
  };

  const navigateTabs = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    const currentIndex = tabs.indexOf(event.target as HTMLButtonElement);
    if (!tabs.length || currentIndex < 0) return;
    const nextIndex = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1
      : (currentIndex + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    event.preventDefault();
    event.stopPropagation();
    tabs[nextIndex].focus();
    selectTab(PANEL_TABS[nextIndex].key);
  };

  const renderPanel = (key: PanelTabKey) => {
    switch (key) {
      case "overview":
        return (
          <LiuYaoProOverviewPanel
            shown={shown}
            draft={draft}
            gender={gender}
            castInputs={castInputs}
            settings={settings}
            randomRunning={randomRunning}
          />
        );
      case "zhuang":
        return (
          <LiuYaoProZhuangPanel
            shown={shown}
            settings={settings}
            selectedYaoPos={selectedYaoPos}
            onSelectYaoPos={onSelectYaoPos}
          />
        );
      case "duanjue":
        return <LiuYaoProDuanJuePanel shown={shown} settings={settings} />;
      case "zhanlei": {
        const value = analysis?.gua?.value;
        const lines = shown.cast?.lines;
        const castLines = Array.isArray(value) && value.length === 6
          ? value.map((v) => (v ? 1 : 0))
          : Array.isArray(lines) && lines.length === 6
            ? lines.map((v) => (v ? 1 : 0))
            : undefined;
        return (
          <LiuYaoZhanLeiPanel
            analysis={analysis}
            currentGuaName={analysis?.guaName || analysis?.cast?.guaName || shown.cast?.guaName}
            castLines={castLines}
          />
        );
      }
      case "ref":
        return <LiuYaoReferencePanel analysis={analysis} />;
      case "gua":
        return <LiuYaoGuaCiPanel entries={guaCi} />;
      default:
        return null;
    }
  };

  return (
    <Tabs
      unstyled
      value={panelTab}
      onValueChange={(value) => {
        if (typeof value === "string") selectTab(value as PanelTabKey);
      }}
      className="xy-liuyao-deck xy-liuyao-deck--tabs"
      data-testid="liuyao-deck"
      aria-label="六爻信息甲板"
    >
      <div className="xy-liuyao-deck-nav">
        <TabsList variant="line" fill activateOnFocus onKeyDownCapture={navigateTabs} className="xy-liuyao-tabs w-full" aria-label="六爻页签">
          {PANEL_TABS.map((t) => (
            <TabsTrigger key={t.key} value={t.key} className="xy-liuyao-tab">
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
      <div className="xy-liuyao-panel-stack" ref={panelStack}>
        {PANEL_TABS.map((t) => (
          <TabsContent
            keepMounted
            key={t.key}
            value={t.key}
            unstyled
            data-testid={panelTab === t.key ? `liuyao-panel-${t.key}` : undefined}
            className="xy-liuyao-panel"
          >
            {panelTab === t.key && <div className="xy-liuyao-panel-body">{renderPanel(t.key)}</div>}
          </TabsContent>
        ))}
      </div>
    </Tabs>
  );
}
