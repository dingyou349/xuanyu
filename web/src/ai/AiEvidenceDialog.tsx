import { useEffect, useRef, useState, type MouseEvent } from "react";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { ResponsiveDialog } from "../components/ui/responsive-dialog";
import { OverlayShell } from "../components/ui/overlay-chrome";
import { Icon } from "../design/icons";
import {
  resolveTechniqueRoute,
  type ChartAnchorRef,
} from "./provenanceContracts";
import { readProvenanceEntries } from "./provenanceStore";
import type { TurnEvidenceEntry } from "./turnEvidence";

export function evidenceFromLink(event: MouseEvent<HTMLElement>, entries: readonly TurnEvidenceEntry[]) {
  const trigger = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href^="#wence-evidence-"]') : null;
  if (!trigger) return null;
  event.preventDefault();
  const entry = entries.find(item => trigger.getAttribute('href') === `#wence-evidence-${item.id}`);
  return entry ? { entry, trigger } : null;
}

export interface AiEvidenceDialogProps {
  citation: { entry: TurnEvidenceEntry; trigger: HTMLElement } | null;
  onClose: () => void;
  /** 本机依据隔离 owner，用于从 provenanceStore 按需读取完整原文。 */
  owner?: string;
  /** 所属轮次或变体的证据束 id（缺省时不查库，直接展示 entry 已有正文）。 */
  bundleId?: string;
  /** 点击「在盘面定位高亮 ↗」时的回调（仅在绑定 ChartAnchorRef 且传入回调时展示按钮）。 */
  onLocateAnchor?: (anchor: ChartAnchorRef, entry: TurnEvidenceEntry) => void;
}

export function AiEvidenceDialog({
  citation,
  onClose,
  owner,
  bundleId,
  onLocateAnchor,
}: AiEvidenceDialogProps) {
  const entry = citation?.entry;
  const returnFocus = useRef<HTMLElement | null>(null);
  if (citation) returnFocus.current = citation.trigger;

  const [hydratedEntry, setHydratedEntry] = useState<{
    id: string;
    fullText?: string;
    anchor?: ChartAnchorRef;
  } | null>(null);

  useEffect(() => {
    setHydratedEntry(null);
    if (!entry || !owner || !bundleId) return undefined;
    let active = true;
    void readProvenanceEntries(owner, bundleId)
      .then((entries) => {
        if (!active) return;
        const matched = entries.find((item) => item.id === entry.id || (entry.shortCode && item.shortCode === entry.shortCode));
        if (matched) {
          setHydratedEntry({
            id: entry.id,
            fullText: matched.fullText ?? matched.text,
            anchor: matched.anchor,
          });
        }
      })
      .catch(() => {
        // Fallback silently to inline excerpt.
      });
    return () => {
      active = false;
    };
  }, [entry?.id, entry?.shortCode, owner, bundleId]);

  const activeHydrated = hydratedEntry?.id === entry?.id ? hydratedEntry : null;
  const displayFullText = entry
    ? activeHydrated?.fullText || entry.fullText || entry.text
    : "";
  const resolvedAnchor = entry ? entry.anchor ?? activeHydrated?.anchor : undefined;
  const route = entry
    ? resolveTechniqueRoute(resolvedAnchor?.techniqueKey || entry.techniqueKey || entry.label)
    : null;
  const techLabel = route?.label || (entry?.kind === "chart" ? "本机排盘" : entry?.kind === "material" ? "本机资料" : "工具产物");
  const coordLabel = resolvedAnchor?.highlightText || resolvedAnchor?.label || "";
  const structuredCoordTag =
    resolvedAnchor && coordLabel && coordLabel !== techLabel
      ? `${techLabel} · ${coordLabel}`
      : resolvedAnchor
        ? techLabel
        : "";

  const kindPrefix = entry
    ? entry.kind === "chart"
      ? "本机排盘结果"
      : entry.kind === "material"
        ? "资料原文"
        : "只读工具结果"
    : "";

  return (
    <ResponsiveDialog
      open={Boolean(entry)}
      label="回答依据"
      onClose={onClose}
      finalFocus={returnFocus}
      className="w-full max-w-xl"
    >
      {entry && (
        <OverlayShell
          headClassName="ai-resume-heading"
          bodyClassName="ai-dialog-body"
          title={<h2>回答依据</h2>}
          close={
            <Button
              variant="ghost"
              size="icon"
              type="button"
              className="ai-resume-close"
              aria-label="关闭"
              onClick={onClose}
            >
              <Icon name="close" size={17} />
            </Button>
          }
          footer={
            <div className="flex w-full flex-wrap items-center justify-end gap-2">
              {resolvedAnchor && onLocateAnchor && (
                <Button
                  type="button"
                  variant="default"
                  size="sm"
                  onClick={() => {
                    onLocateAnchor(resolvedAnchor, entry);
                    onClose();
                  }}
                >
                  在盘面定位高亮 ↗
                </Button>
              )}
              <Button type="button" variant="outline" size="sm" onClick={onClose}>
                关闭
              </Button>
            </div>
          }
        >
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="default" size="sm">
                {techLabel}
              </Badge>
              {entry.shortCode && (
                <Badge variant="secondary" size="sm" className="xy-telemetry-num">
                  {entry.shortCode}
                </Badge>
              )}
              {structuredCoordTag && (
                <Badge variant="seal" size="sm">
                  {structuredCoordTag}
                </Badge>
              )}
            </div>

            <p className="m-0 text-[13px] font-medium text-xy-text">
              {kindPrefix} · {entry.label}
            </p>
            <p className="ai-side-hint m-0">
              这是本轮提交的
              {displayFullText.length > entry.text.length
                ? "完整原文"
                : entry.selectedExcerpt
                  ? "内容片段"
                  : "内容"}
              （<span className="xy-telemetry-num">{(entry.rawChars ?? displayFullText.length).toLocaleString()} 字</span>）。结论由模型解读。
            </p>
            <div className="ai-plan-data max-h-[52vh] overflow-y-auto rounded-lg border border-xy-border bg-xy-surface-sunken p-3.5">
              <pre className="m-0 whitespace-pre-wrap break-words font-mono text-[12.5px] leading-[1.7] text-xy-text">
                {displayFullText}
              </pre>
            </div>
          </div>
        </OverlayShell>
      )}
    </ResponsiveDialog>
  );
}
