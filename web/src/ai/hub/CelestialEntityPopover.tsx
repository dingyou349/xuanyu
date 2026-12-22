import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Compass, MessageSquarePlus, Sparkles } from "lucide-react";
import { readVisualViewportBounds, subscribeVisualViewport } from "@/components/shared/floatingPosition";
import { BottomSheet } from "@/components/ui/adaptive-dialog";
import { Button } from "@/components/ui/button";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { haptic } from "../../mobile/mobileHaptics";
import { openMobileArtifactSheet } from "../../mobile/mobileHomeBridge";
import {
  extractAstroSignal,
  extractBaziSignal,
  extractZiweiSignal,
} from "../agent/chartFactSignals";
import type { OrchestrationResult } from "../agent/types";
import type { ResolvedCelestialChipPayload } from "../celestialCitations";
import type { ChartAnchorRef } from "../provenanceContracts";
import { collectAiSnapshots } from "../snapshotRegistry";
import type { TurnEvidenceEntry } from "../turnEvidence";
import "./celestial-entity-popover.css";

export interface ActiveCelestialPreview {
  payload: ResolvedCelestialChipPayload;
  rect: { top: number; bottom: number; left: number; width: number };
}

export interface CelestialEntityPopoverProps {
  preview: ActiveCelestialPreview | null;
  orchestration?: OrchestrationResult | null;
  evidence?: readonly TurnEvidenceEntry[];
  onMouseEnter: () => void;
  onMouseLeave: () => void;
  onFocusAnchor: (anchor?: ChartAnchorRef, kind?: string) => void;
  onAskEntity: (prompt: string) => void;
  onClose: () => void;
}

interface ResolvedLocalPreview {
  techniqueLabel: string;
  computed: boolean;
  lines: string[];
}

const KIND_LABELS: Record<string, string> = {
  bazi: "四柱八字",
  ziwei: "紫微斗数",
  astrology: "西洋占星",
  synastry: "关系合盘",
  qimen: "奇门遁甲",
  guazhan: "周易六爻",
  "liureng-gods": "大六壬",
  taiyi: "太乙神数",
  india: "印度占星",
  qizhengkin: "七政四余",
  calendar: "老黄历与择吉",
};

export function resolveLocalChartPreview(
  payload: ResolvedCelestialChipPayload,
  orchestration?: OrchestrationResult | null,
  evidence?: readonly TurnEvidenceEntry[],
): ResolvedLocalPreview {
  const kind = payload.kind || "bazi";
  const techniqueLabel = KIND_LABELS[kind] || payload.category || "本地术数";
  const lines: string[] = [];
  let computed = false;

  const secondaryCharts = orchestration?.projection.secondaryCharts ?? {};
  const primaryChart = orchestration?.projection.primaryChart ?? null;
  const chartForKind =
    secondaryCharts[kind] ??
    (primaryChart && primaryChart.kind === kind ? primaryChart : undefined);

  if (kind === "bazi" && chartForKind) {
    const sig = extractBaziSignal(chartForKind);
    if (sig) {
      computed = true;
      if (sig.pillars?.length) {
        const pillarsStr = sig.pillars.map((p) => `${p.label}${p.stem}${p.branch}`).join(" · ");
        lines.push(pillarsStr);
      }
      if (sig.summaryLine) lines.push(sig.summaryLine);
      if (sig.dayunSummaryLine) lines.push(sig.dayunSummaryLine);
    }
  } else if (kind === "ziwei" && chartForKind) {
    const sig = extractZiweiSignal(chartForKind);
    if (sig) {
      computed = true;
      if (sig.summaryLine) lines.push(sig.summaryLine);
      if (sig.sihua?.length) {
        lines.push(`四化：${sig.sihua.map((s) => `化${s.hua}·${s.star}(${s.palace})`).join(" · ")}`);
      }
    }
  } else if (kind === "astrology" && chartForKind) {
    const sig = extractAstroSignal(chartForKind);
    if (sig) {
      computed = true;
      if (sig.summaryLine) lines.push(sig.summaryLine);
      if (sig.tightAspects?.length) {
        lines.push(`核心相位：${sig.tightAspects.slice(0, 3).join("、")}`);
      }
    }
  }

  const matchedFact = orchestration?.groundedFacts.find(
    (fact) =>
      fact.status === "computed" &&
      (fact.kind === kind ||
        fact.techniqueKey === payload.anchorRef?.techniqueKey ||
        fact.menuId === payload.menu),
  );
  if (matchedFact) {
    computed = true;
    if (lines.length === 0 && matchedFact.summary) {
      lines.push(matchedFact.summary);
    }
    if (matchedFact.detail && lines.length < 2) {
      lines.push(matchedFact.detail.slice(0, 120));
    }
  }

  if (lines.length === 0 && payload.evidenceId && evidence?.length) {
    const ev = evidence.find((item) => item.id === payload.evidenceId);
    if (ev?.text) {
      computed = true;
      lines.push(ev.text.slice(0, 140));
    }
  }

  if (lines.length === 0) {
    const techKey = payload.anchorRef?.techniqueKey || "";
    const liveSnap = collectAiSnapshots().find(
      (snap) =>
        snap.id === kind ||
        snap.id === techKey ||
        snap.title.includes(techniqueLabel),
    );
    if (liveSnap?.text) {
      computed = true;
      lines.push(liveSnap.text.replace(/\s+/g, " ").trim().slice(0, 140));
    }
  }

  if (lines.length === 0) {
    lines.push(`点击右侧定位即可实算并展开「${techniqueLabel}」对应星盘与宫位详情。`);
  }

  return {
    techniqueLabel,
    computed,
    lines: lines.slice(0, 3),
  };
}

export function CelestialEntityPopover({
  preview,
  orchestration,
  evidence,
  onMouseEnter,
  onMouseLeave,
  onFocusAnchor,
  onAskEntity,
  onClose,
}: CelestialEntityPopoverProps) {
  const isMobile = useMediaQuery("(max-width: 767px)");
  const popoverRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 12, left: 12 });
  const localData = useMemo(
    () => (preview ? resolveLocalChartPreview(preview.payload, orchestration, evidence) : null),
    [evidence, orchestration, preview],
  );

  useLayoutEffect(() => {
    if (!preview || isMobile) return;
    const update = () => {
      const vp = readVisualViewportBounds();
      const nodeRect = popoverRef.current?.getBoundingClientRect();
      const panelW = nodeRect?.width ? Math.min(vp.width - 24, nodeRect.width) : 328;
      const panelH = nodeRect?.height || 196;
      const r = preview.rect;
      const placeBelow = r.bottom + panelH + 16 < vp.bottom || r.top - vp.top < panelH + 24;
      const top = placeBelow
        ? Math.max(vp.top + 12, Math.min(vp.bottom - panelH - 12, r.bottom + 8))
        : Math.max(vp.top + 12, r.top - panelH - 8);
      const left = Math.max(vp.left + 12, Math.min(vp.right - panelW - 12, r.left + r.width / 2 - panelW / 2));
      setCoords((old) => (old.top === top && old.left === left ? old : { top, left }));
    };
    update();
    return subscribeVisualViewport(update, [popoverRef.current]);
  }, [isMobile, preview]);

  if (!preview || !localData) return null;

  const { payload } = preview;
  const anchorText = typeof payload.anchor === "string" ? payload.anchor : payload.anchor?.label;
  const label = payload.label || anchorText || localData.techniqueLabel;
  const followUpPrompt = `请结合本地实盘中的「${label}」（${localData.techniqueLabel}），用通俗易懂的话展开讲讲它对我的具体影响与可执行建议。`;

  if (isMobile) {
    return (
      <BottomSheet
        open={Boolean(preview)}
        onClose={onClose}
        title={label}
      >
        <div
          className="xy-entity-mobile-sheet"
          data-tone={payload.tone || "accent"}
          aria-label={`实盘印证：${label}`}
        >
          <div className="xy-entity-popover-source">
            <span>关联本地技法 · {localData.techniqueLabel}</span>
            <span className={`xy-entity-popover-status${localData.computed ? "" : " is-pending"}`}>
              <Sparkles className="size-3" aria-hidden="true" />
              <span>{localData.computed ? "本机已实算" : "点击展开实算"}</span>
            </span>
          </div>

          <div className="xy-entity-popover-lines">
            {localData.lines.map((line, idx) => (
              <p key={idx} className="xy-entity-popover-line">
                {line}
              </p>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <Button
              type="button"
              variant="default"
              size="sm"
              className="min-h-11 rounded-xl"
              onClick={() => {
                haptic("selection");
                onFocusAnchor(payload.anchorRef, payload.kind);
                openMobileArtifactSheet({ mode: "chart", snap: "half" });
                onClose();
              }}
            >
              <Compass className="size-4" aria-hidden="true" />
              <span>半屏对照原盘</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-11 rounded-xl"
              onClick={() => {
                haptic("selection");
                onAskEntity(followUpPrompt);
                onClose();
              }}
            >
              <MessageSquarePlus className="size-4" aria-hidden="true" />
              <span>追问此象</span>
            </Button>
          </div>
        </div>
      </BottomSheet>
    );
  }

  return (
    <div
      ref={popoverRef}
      className="xy-entity-popover"
      role="dialog"
      aria-label={`实盘印证：${label}`}
      data-tone={payload.tone || "accent"}
      style={{ top: coords.top, left: coords.left }}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      <div className="xy-entity-popover-head">
        <div className="xy-entity-popover-title">
          <span className="xy-entity-popover-dot" aria-hidden="true" />
          <span className="xy-entity-popover-name">{label}</span>
        </div>
        {payload.category ? <span className="xy-entity-popover-cat">{payload.category}</span> : null}
      </div>

      <div className="xy-entity-popover-source">
        <span>关联本地技法 · {localData.techniqueLabel}</span>
        <span className={`xy-entity-popover-status${localData.computed ? "" : " is-pending"}`}>
          <Sparkles className="size-3" aria-hidden="true" />
          <span>{localData.computed ? "本机已实算" : "点击实算"}</span>
        </span>
      </div>

      <div className="xy-entity-popover-lines">
        {localData.lines.map((line, idx) => (
          <p key={idx} className="xy-entity-popover-line">
            {line}
          </p>
        ))}
      </div>

      <div className="xy-entity-popover-actions">
        <Button
          type="button"
          variant="default"
          size="xs"
          onClick={() => {
            onFocusAnchor(payload.anchorRef, payload.kind);
            onClose();
          }}
        >
          <Compass className="size-3.5" aria-hidden="true" />
          <span>定位右侧实盘</span>
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          onClick={() => {
            onAskEntity(followUpPrompt);
            onClose();
          }}
        >
          <MessageSquarePlus className="size-3.5" aria-hidden="true" />
          <span>追问此象</span>
        </Button>
      </div>
    </div>
  );
}
