import "@/ai/oracle/oracle-poster.css";
import { useEffect, useMemo, useState } from "react";
import { Check, Copy, Download, FileText, Image as ImageIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { ToastNotice } from "@/components/shared/ToastHost";
import { DEDICATED_PAGE_BASE, resolveTechniqueCapabilities, techniqueTimeLabels } from "@/design/techniqueCapabilities";
import { Icon } from "@/design/icons";
import { useSolarTerm } from "@/design/useSolarTerm";
import {
  copyAiExportText,
  type AiExportDocument,
  type AiExportFormat,
} from "@/platform/aiExportIO";
import { kindLabelForKind } from "@/renderers/result-shell/menuMeta";
import {
  captureActiveChartElement,
  downloadLiveChartPosterPng,
  downloadMingShuPosterPng,
  formatLocalDateStamp,
  POSTER_COLOPHON_SUBTITLE,
  type PosterEdition,
} from "@/ai/oracle/posterCanvasExport";
import { BrandQrContent, buildChartShareUrl } from "./BrandQrDialog";
import { ShareToCommunityButton } from "../pages/community/ShareToCommunityButton";
import { OPEN_SHARE_EXPORT_EVENT, requestOpenShareExportStudio, type ShareExportTab } from "./shareExportEvent";
import { SharePosterCosmeticBar, resolvePosterCosmeticGate } from "./SharePosterCosmeticBar";
import { startCosmeticTryOn, useCosmetics } from "@/cosmetics/cosmeticStore";
import type { Chart } from "@/types";

export { OPEN_SHARE_EXPORT_EVENT, requestOpenShareExportStudio, type ShareExportTab };

export interface ShareExportStudioModalProps {
  open: boolean;
  onClose: () => void;
  initialTab?: ShareExportTab;
  kind: string;
  chart?: Chart | null;
  profileName?: string;
  /** Optional AI reading text for AI poster mode. */
  aiReadingText?: string;
  aiPrompt?: string;
  /** Optional pre-built share URL; defaults to self-contained parameter URL. */
  shareUrl?: string;
  menu?: string;
  subtab?: string;
  onCopyDocument?: () => Promise<void> | void;
  onExportFormat?: (format: AiExportFormat) => Promise<void> | void;
}

const STUDIO_TABS: readonly { value: ShareExportTab; label: string }[] = [
  { value: "poster", label: "精美长图" },
  { value: "document", label: "文档导出" },
  { value: "share", label: "跨端分享" },
];

export function ShareExportStudioModal({
  open,
  onClose,
  initialTab = "poster",
  kind,
  chart,
  profileName,
  aiReadingText,
  aiPrompt,
  shareUrl,
  menu,
  subtab,
  onCopyDocument,
  onExportFormat,
}: ShareExportStudioModalProps) {
  const cosmetics = useCosmetics();
  const [tab, setTab] = useState<ShareExportTab>(initialTab);
  const [edition, setEdition] = useState<PosterEdition>("obsidian");
  const [sealText, setSealText] = useState(() => cosmetics.effectiveLoadout.customSealText || "");
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState("");
  const [statusTone, setStatusTone] = useState<"info" | "danger">("info");
  const [exportDoc, setExportDoc] = useState<AiExportDocument | null>(null);
  const solarTerm = useSolarTerm();

  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  const resolvedKind = chart?.kind || kind || "";
  const caps = resolvedKind || menu
    ? resolveTechniqueCapabilities({ menuId: menu, subtabId: subtab, kind: resolvedKind })
    : DEDICATED_PAGE_BASE;
  const timeLabels = techniqueTimeLabels(caps.timeKind);
  const canExportContent = caps.supportsExport || Boolean(aiReadingText?.trim());
  const availableTabs = canExportContent ? STUDIO_TABS : STUDIO_TABS.filter((item) => item.value === "share");
  const activeTab: ShareExportTab = availableTabs.some((item) => item.value === tab) ? tab : "share";

  const techniqueLabel = resolvedKind ? kindLabelForKind(resolvedKind) : "玄语";
  const displayTitle = chart?.name || (caps.supportsProfileSwitch ? profileName : "") || techniqueLabel;
  const solarTermLabel = `${solarTerm.current.name} · ${solarTerm.pentad.label}`;
  const dateLabel = formatLocalDateStamp();

  const resolvedShareUrl = useMemo(() => {
    if (shareUrl && shareUrl.trim()) return shareUrl.trim();
    return buildChartShareUrl({ chart, kind: resolvedKind, menu, subtab });
  }, [shareUrl, chart, resolvedKind, menu, subtab]);

  useEffect(() => {
    if (!open || !resolvedKind) {
      setExportDoc(null);
      return;
    }
    let cancelled = false;
    void import("@/platform/aiExport")
      .then(({ buildAiExportDocument }) => {
        if (cancelled) return;
        setExportDoc(
          buildAiExportDocument({
            kind: resolvedKind,
            menuId: menu,
            subtabId: subtab,
            chart: chart ?? null,
            profileName: caps.supportsProfileSwitch ? profileName : undefined,
          }),
        );
      })
      .catch(() => {
        if (!cancelled) setExportDoc(null);
      });
    return () => {
      cancelled = true;
    };
  }, [open, chart, resolvedKind, menu, subtab, profileName, caps.supportsProfileSwitch]);

  const chartMetaLines = useMemo(() => {
    if (!chart?.params) return [];
    const p = chart.params as unknown as Record<string, unknown>;
    const lines: string[] = [];
    if (caps.timeKind !== "none") {
      const moment = [p.date, p.time, p.zone].filter(Boolean).join(" ");
      if (moment) lines.push(`${timeLabels.exportTimePrefix}时间：${moment}`);
    }
    if (caps.requiresLocation) {
      const place = String(p.cityName || p.place || "").trim();
      if (place) lines.push(`地点：${place}`);
    }
    if (caps.requiresGender) {
      const g = String(p.gender ?? "").trim().toLowerCase();
      if (g === "male" || g === "男" || g === "1") lines.push("性别：男");
      else if (g === "female" || g === "女" || g === "0") lines.push("性别：女");
    }
    return lines;
  }, [chart, caps.timeKind, caps.requiresLocation, caps.requiresGender, timeLabels.exportTimePrefix]);

  const report = (message: string, tone: "info" | "danger" = "info") => {
    setStatusTone(tone);
    setStatusMessage(message);
  };

  const handleExportPoster = async () => {
    const gate = resolvePosterCosmeticGate(edition, sealText);
    const bySku = new Map(cosmetics.items.map((it) => [it.sku, it]));
    const lockedEdition = gate.editionSku ? !bySku.get(gate.editionSku)?.usable : false;
    const sealUnlocked = Boolean(bySku.get("seal-custom-vermilion")?.usable);
    if (lockedEdition && gate.editionSku) {
      startCosmeticTryOn(gate.editionSku);
      report("典藏长图版式可在美学工坊解锁；基础三套版式可随时免费导出", "info");
      return;
    }
    const effectiveSeal = sealUnlocked ? sealText.trim() : "";
    setBusyAction("poster");
    try {
      const trimmedReading = aiReadingText?.trim() ?? "";
      if (trimmedReading) {
        const cleanLines = trimmedReading
          .split("\n")
          .map((line) => line.replace(/^[#*>\-\s`]+/, "").replace(/\*\*/g, "").trim())
          .filter((line) => line.length > 6 && !line.startsWith("http"));
        const coreQuote = cleanLines[0]?.slice(0, 110) || trimmedReading.slice(0, 110);
        const excerptSource = cleanLines.slice(1).join("\n") || trimmedReading.replace(/[#*`>]/g, "");
        const excerpt = excerptSource.slice(0, 300) + (excerptSource.length > 300 ? "…" : "");
        downloadMingShuPosterPng({
          edition,
          chartName: displayTitle,
          zodiacText: chartMetaLines[0] || techniqueLabel,
          solarTermLabel,
          dateLabel,
          userPrompt: aiPrompt,
          coreQuote,
          excerpt,
          customSealText: effectiveSeal || undefined,
          hideWatermark: sealUnlocked && Boolean(effectiveSeal),
        });
      } else {
        const captured = await captureActiveChartElement();
        downloadLiveChartPosterPng({
          edition,
          title: displayTitle,
          techniqueLabel,
          subtitle: chartMetaLines[0] || `${techniqueLabel}盘面图谱`,
          metaLines: chartMetaLines,
          solarTermLabel,
          dateLabel,
          chartImage: captured,
          summaryLines: exportDoc?.hasSnapshot
            ? exportDoc.text.split("\n").filter((line) => line.trim() && !line.startsWith("──")).slice(0, 6)
            : chartMetaLines,
          customSealText: effectiveSeal || undefined,
          hideWatermark: sealUnlocked && Boolean(effectiveSeal),
        });
      }
      report(effectiveSeal ? `已导出带「${effectiveSeal}」朱文印的高清长图 PNG` : "已导出高清长图 PNG", "info");
    } catch {
      report("长图生成失败，请稍后重试或改用文档导出", "danger");
    } finally {
      setBusyAction(null);
    }
  };

  const resolveExportDoc = async (): Promise<AiExportDocument | null> => {
    if (exportDoc) return exportDoc;
    if (!resolvedKind) return null;
    const { buildAiExportDocument } = await import("@/platform/aiExport");
    const built = buildAiExportDocument({
      kind: resolvedKind,
      menuId: menu,
      subtabId: subtab,
      chart: chart ?? null,
      profileName: caps.supportsProfileSwitch ? profileName : undefined,
    });
    setExportDoc(built);
    return built;
  };

  const handleCopyDoc = async () => {
    setBusyAction("copy");
    try {
      if (onCopyDocument) {
        await onCopyDocument();
        report("已复制排盘解读文稿", "info");
        return;
      }
      const doc = await resolveExportDoc();
      if (!doc) {
        report("当前页面没有可导出的盘面文稿", "danger");
        return;
      }
      const ok = await copyAiExportText(doc.text);
      report(ok ? "已复制排盘解读文稿" : "复制失败，请检查剪贴板权限或改用导出 TXT", ok ? "info" : "danger");
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportDoc = async (format: AiExportFormat) => {
    setBusyAction(format);
    try {
      if (onExportFormat) {
        await onExportFormat(format);
        return;
      }
      const doc = await resolveExportDoc();
      if (!doc) {
        report("当前页面没有可导出的盘面文稿", "danger");
        return;
      }
      const { exportAiDocument } = await import("@/platform/aiExport");
      const delivery = await exportAiDocument(doc, format);
      const label = format === "word" ? "Word（.docx）" : format.toUpperCase();
      if (delivery === "download") report(`已生成 ${label} 文件`, "info");
      else if (delivery === "print") report("已打开打印视图，请选择「另存为 PDF」", "info");
      else report("导出失败，请检查浏览器下载和弹窗权限后重试", "danger");
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <ResponsiveDialog
      open={open}
      label="分享与导出"
      onClose={onClose}
      className="sm:max-w-[540px]"
    >
      <div className="grid gap-4 p-4 sm:p-5">
        <header className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 aria-hidden="true" className="m-0 text-base font-semibold text-xy-text">分享与导出</h2>
            <p className="m-0 mt-0.5 truncate text-xs text-xy-text-secondary">
              {techniqueLabel} · {displayTitle}
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="关闭分享与导出"
            onClick={onClose}
          >
            <Icon name="close" size={16} />
          </Button>
        </header>

        {availableTabs.length > 1 ? (
          <SegmentedControl
            value={activeTab}
            options={availableTabs}
            onValueChange={setTab}
            ariaLabel="分享与导出模式切换"
            fullWidth
            size="sm"
          />
        ) : null}

        {activeTab === "poster" ? (
          <section className="grid gap-3.5" aria-label="精美长图导出">
            <SharePosterCosmeticBar
              edition={edition}
              onEditionChange={setEdition}
              sealText={sealText}
              onSealTextChange={setSealText}
            />

            <div
              className="xy-codex-folio rounded-2xl p-3.5"
              data-edition={edition}
              data-testid="share-studio-poster-preview"
            >
              <div className="xy-codex-folio-inner gap-3 p-4">
                <div className="xy-codex-folio-meta">
                  <span className="xy-codex-folio-kicker">玄语 · {techniqueLabel}</span>
                  <span className="xy-codex-folio-date">{solarTermLabel} · {dateLabel}</span>
                </div>
                <h3 className="xy-codex-folio-name m-0 text-base">{displayTitle}</h3>
                {chartMetaLines.length > 0 ? (
                  <div className="grid gap-0.5 text-xs text-(--folio-secondary)">
                    {chartMetaLines.map((line) => (
                      <p key={line} className="m-0">{line}</p>
                    ))}
                  </div>
                ) : null}
                <p className="m-0 text-xs leading-relaxed text-(--folio-secondary)">
                  {aiReadingText?.trim()
                    ? aiReadingText.trim().slice(0, 140) + (aiReadingText.trim().length > 140 ? "…" : "")
                    : `导出时将自动采集当前盘面图形与${caps.timeKind === "natal" ? "命盘参数" : caps.timeKind === "date" ? "日期参数" : "排盘参数"}，生成高清典藏卡片。`}
                </p>
                <div className="flex items-center justify-between border-t border-(--folio-inner) pt-2.5 text-[11px] text-(--folio-muted)">
                  <span>{sealText.trim() ? `${sealText.trim()} · 典藏手卷` : "玄语 · 以星为镜，知时而行"}</span>
                  <span>{sealText.trim() ? `朱印：${sealText.trim()}` : POSTER_COLOPHON_SUBTITLE}</span>
                </div>
              </div>
            </div>

            <Button
              type="button"
              variant="default"
              size="sm"
              className="min-h-(--xy-touch) w-full sm:min-h-9"
              disabled={busyAction !== null}
              onClick={() => { void handleExportPoster(); }}
            >
              {busyAction === "poster" ? (
                <span className="xy-spinner" aria-hidden="true" />
              ) : (
                <ImageIcon size={15} aria-hidden="true" />
              )}
              <span>{busyAction === "poster" ? "正在生成长图…" : "导出高清长图 PNG"}</span>
            </Button>
          </section>
        ) : null}

        {activeTab === "document" && resolvedKind ? (
          <section className="grid gap-3.5" aria-label="文档导出">
            <div className="rounded-xl border border-xy-border bg-xy-surface-sunken/55 p-3.5 text-xs leading-relaxed text-xy-text-secondary">
              <div className="flex items-center gap-1.5 font-medium text-xy-text">
                <FileText size={14} aria-hidden="true" />
                <span>{exportDoc?.title ?? `玄语 · ${techniqueLabel}`}</span>
              </div>
              <p className="m-0 mt-1.5">
                {exportDoc?.hasSnapshot
                  ? "包含完整排盘参数与当前解读正文，可一键复制或导出为常用文档格式。"
                  : "当前包含完整排盘参数，便于留存或粘贴到笔记中整理。"}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-(--xy-touch) sm:min-h-10"
                disabled={busyAction !== null}
                onClick={() => { void handleCopyDoc(); }}
              >
                {busyAction === "copy" ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                <span>复制文稿</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-(--xy-touch) sm:min-h-10"
                disabled={busyAction !== null}
                onClick={() => { void handleExportDoc("txt"); }}
              >
                <Download size={14} aria-hidden="true" />
                <span>导出 TXT</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-(--xy-touch) sm:min-h-10"
                disabled={busyAction !== null}
                onClick={() => { void handleExportDoc("word"); }}
              >
                <Download size={14} aria-hidden="true" />
                <span>导出 Word</span>
              </Button>
              <Button
                type="button"
                variant="default"
                size="sm"
                className="min-h-(--xy-touch) sm:min-h-10"
                disabled={busyAction !== null}
                onClick={() => { void handleExportDoc("pdf"); }}
              >
                <Download size={14} aria-hidden="true" />
                <span>导出 PDF</span>
              </Button>
            </div>
          </section>
        ) : null}

        {activeTab === "share" ? (
          <section className="grid gap-3" aria-label="跨端分享">
            <BrandQrContent url={resolvedShareUrl} active={open && activeTab === "share"} hasChartParams={Boolean(chart)} onStatus={report} />
            <ShareToCommunityButton chart={chart} techniqueLabel={techniqueLabel} displayTitle={displayTitle} chartMetaLines={chartMetaLines} onAfterNavigate={onClose} />
          </section>
        ) : null}

        <ToastNotice message={statusMessage} tone={statusTone} onConsumed={() => setStatusMessage("")} />
      </div>
    </ResponsiveDialog>
  );
}
