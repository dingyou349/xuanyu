import {
  CalendarClock,
  ChevronRight,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { StudioCommandDivider, StudioTechniqueSwitcherButton } from "../components/workbench/StudioCommandBar";
import { useWorkbenchChrome } from "../components/workbench/WorkbenchChromeContext";
import { ASTRO_FULL_HOUSE_SYSTEMS } from "../renderers/astroSettings/astroOriginalSettingsOptions";
import { DIRECTION_TECHNIQUES } from "./directionConstants";
import { renderDirectionTechniqueIcon } from "./directionIcons";
import { asRecord, type DirectionParamsLike } from "./directionTypes";

export interface DirectionContextBarProps {
  currentTab: string;
  chartName?: string;
  source: DirectionParamsLike;
  hasChart: boolean;
  autoLoading: boolean;
  railCollapsed: boolean;
  onToggleRail: () => void;
  onOpenRadixEditor: () => void;
  onOpenDisplay: () => void;
  onOpenTools: () => void;
  onAskAi: () => void;
}

function formatShortHouseLabel(raw: unknown): string {
  const n = Number(raw);
  const hit =
    raw !== "" && Number.isInteger(n) && n >= 0 && n < ASTRO_FULL_HOUSE_SYSTEMS.length
      ? ASTRO_FULL_HOUSE_SYSTEMS[n]
      : ASTRO_FULL_HOUSE_SYSTEMS.find((item) =>
          item.label.toLowerCase().startsWith(String(raw || "").toLowerCase()),
        );
  const label = hit?.label || ASTRO_FULL_HOUSE_SYSTEMS[1]?.label || "";
  return label.replace(/[（(].*$/, "").trim();
}

function formatBirthSummary(rawSource: DirectionParamsLike): {
  moment: string;
  place: string;
  house: string;
} {
  const source = asRecord(rawSource);
  const options = asRecord(source.options);
  const rawBirth = String(source.birth || "").trim();
  const [birthDatePart, birthTimePart] = rawBirth.split(/[ T]/);
  const rawDate = String(source.date || birthDatePart || "")
    .trim()
    .replace(/\//g, "-");
  const signedDate =
    rawDate && !rawDate.startsWith("-") && Number(source.ad ?? options.ad) < 0
      ? `-${rawDate.replace(/^\+/, "")}`
      : rawDate;
  const rawTime = String(source.time || birthTimePart || "").trim();
  const shortTime = /^\d{2}:\d{2}:00$/.test(rawTime) ? rawTime.slice(0, 5) : rawTime;
  const moment = [signedDate, shortTime].filter(Boolean).join(" ");
  const place = String(source.cityName ?? source.place ?? "").trim();
  const house = formatShortHouseLabel(source.hsys ?? options.hsys ?? 1);
  return { moment, place, house };
}

export function DirectionContextBar({
  currentTab,
  chartName,
  source,
  hasChart,
  autoLoading,
  railCollapsed,
  onToggleRail,
  onOpenRadixEditor,
  onOpenDisplay,
  onOpenTools,
  onAskAi,
}: DirectionContextBarProps) {
  const chrome = useWorkbenchChrome();
  const meta =
    DIRECTION_TECHNIQUES.find((item) => item.key === currentTab) ?? DIRECTION_TECHNIQUES[0];
  const { moment, place, house } = formatBirthSummary(source);
  const radixParts = [chartName?.trim(), moment, place, house].filter(Boolean);

  return (
    <div className="direction-context-bar" role="region" aria-label="星运上下文栏">
      <div className="direction-context-left">
        {chrome?.isDesktop ? (
          <>
            <StudioTechniqueSwitcherButton labelOverride="星运" />
            <StudioCommandDivider />
          </>
        ) : null}
        <ShadcnButton
          variant="ghost"
          size="icon-sm"
          type="button"
          className="direction-context-rail-toggle"
          aria-label={railCollapsed ? "展开星运技法栏" : "收起星运技法栏"}
          aria-expanded={!railCollapsed}
          title={railCollapsed ? "展开左侧技法栏" : "收起左侧技法栏，释放全宽画布"}
          onClick={onToggleRail}
        >
          {railCollapsed ? (
            <PanelLeftOpen size={16} aria-hidden="true" />
          ) : (
            <PanelLeftClose size={16} aria-hidden="true" />
          )}
        </ShadcnButton>
        <div className="direction-context-identity">
          <span className="direction-context-icon" aria-hidden="true">
            {renderDirectionTechniqueIcon(meta.key, 15)}
          </span>
          <strong className="direction-context-title">{meta.name}</strong>
          <span className="direction-context-desc">{meta.desc}</span>
        </div>
      </div>

      <button
        type="button"
        className="direction-context-radix-pill"
        aria-label="查看或编辑本命基准"
        disabled={autoLoading}
        onClick={onOpenRadixEditor}
      >
        <CalendarClock size={13} className="direction-context-radix-icon" aria-hidden="true" />
        <span className="direction-context-radix-text">
          {autoLoading
            ? "正在计算本命基准…"
            : radixParts.length > 0
              ? radixParts.join(" · ")
              : "设定本命基准"}
        </span>
        <ChevronRight size={13} className="direction-context-radix-chevron" aria-hidden="true" />
      </button>

      <div className="direction-context-actions">
        {hasChart && (
          <ShadcnButton
            variant="outline"
            size="compact"
            type="button"
            className="direction-context-ask-btn"
            aria-label="在灵枢中追问当前运限"
            onClick={() => (chrome?.onAskAi ? chrome.onAskAi() : onAskAi())}
          >
            <Sparkles size={13} aria-hidden="true" />
            <span>追问此运限</span>
          </ShadcnButton>
        )}
        <ShadcnButton
          variant="ghost"
          size="compact"
          type="button"
          className="direction-context-subtle-btn"
          aria-label="打开盘面显示与样式"
          onClick={onOpenDisplay}
        >
          <SlidersHorizontal size={13} aria-hidden="true" />
          <span>样式</span>
        </ShadcnButton>
        <ShadcnButton
          variant="outline"
          size="compact"
          type="button"
          className="direction-tools-trigger"
          aria-label="星运工具（桌面）"
          onClick={onOpenTools}
        >
          <MoreHorizontal size={15} aria-hidden="true" />
          <span>工具</span>
        </ShadcnButton>
      </div>
    </div>
  );
}
