import { Button as ShadcnButton } from "@/components/ui/button";
import { Icon } from "@/design/icons";
import { Check, Copy, Download } from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import { triggerHaptic } from "../platform/tauriBridge";
import { copyAiExportText } from "../platform/aiExportIO";
import { Dialog, DialogContent } from "../components/ui/dialog";
import { ToastNotice } from "../components/shared/ToastHost";
import { useBodyScrollLock } from "../hooks/useBodyScrollLock";
import { useSolarTerm } from "../design/useSolarTerm";
import {
  downloadMingShuPosterPng,
  POSTER_COLOPHON_SUBTITLE,
  type PosterEdition,
} from "./oracle/posterCanvasExport";
import "./oracle/oracle-poster.css";

export interface AiPosterModalProps {
  isOpen: boolean;
  onClose: () => void;
  chartName?: string;
  zodiacText?: string;
  messageContent: string;
  userPrompt?: string;
}

const EDITIONS: readonly { id: PosterEdition; label: string }[] = [
  { id: "obsidian", label: "松墨素金" },
  { id: "codex", label: "宋刻宣纸" },
  { id: "vermilion", label: "朱砂印谱" },
];

export const AiPosterModal: React.FC<AiPosterModalProps> = ({
  isOpen,
  onClose,
  chartName = "命主",
  zodiacText = "本命星盘坐标",
  messageContent,
  userPrompt,
}) => {
  const [edition, setEdition] = useState<PosterEdition>("obsidian");
  const [copied, setCopied] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [statusTone, setStatusTone] = useState<"info" | "danger">("info");
  const timersRef = useRef<number[]>([]);
  const solarTerm = useSolarTerm();
  useBodyScrollLock(isOpen);

  useEffect(() => () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  if (!isOpen) return null;

  const cleanLines = messageContent
    .split("\n")
    .map((line) => line.replace(/^[#*>\-\s`]+/, "").replace(/\*\*/g, "").trim())
    .filter((line) => line.length > 8 && !line.startsWith("http"));

  const coreQuote = cleanLines.length > 0 ? cleanLines[0].slice(0, 110) : messageContent.slice(0, 110);
  const excerptSource = cleanLines.slice(1).join("\n") || messageContent.replace(/[#*`>]/g, "");
  const excerpt = excerptSource.slice(0, 300) + (excerptSource.length > 300 ? "…" : "");

  const dateLabel = new Date().toLocaleDateString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const solarTermLabel = `${solarTerm.current.name} · ${solarTerm.pentad.label}`;

  const scheduleReset = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((item) => item !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
  };

  const handleCopyCardText = async () => {
    triggerHaptic("selection");
    const shareText = `【玄语 · 典藏命书】\n命主：${chartName}（${zodiacText}）\n节气：${solarTermLabel} · ${dateLabel}\n\n「${coreQuote}」\n\n${messageContent.slice(0, 800)}${messageContent.length > 800 ? "…" : ""}\n\n—— 玄语 · 以星为镜，知时而行`;
    const ok = await copyAiExportText(shareText);
    if (ok) {
      setCopied(true);
      setStatusTone("info");
      setStatusMessage("已复制典藏文稿");
      scheduleReset(() => setCopied(false), 2000);
    } else {
      setCopied(false);
      setStatusTone("danger");
      setStatusMessage("复制失败：剪贴板不可用，请检查权限或改为导出 PNG");
    }
  };

  const handleDownloadPng = () => {
    triggerHaptic("selection");
    try {
      downloadMingShuPosterPng({
        edition,
        chartName,
        zodiacText,
        solarTermLabel,
        dateLabel,
        userPrompt,
        coreQuote,
        excerpt,
      });
      setDownloaded(true);
      scheduleReset(() => setDownloaded(false), 2200);
    } catch {
      void handleCopyCardText();
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent
        showCloseButton={false}
        className="xy-poster-dialog gap-0 p-0 sm:max-w-[560px]"
        aria-label="典藏命书海报工作室"
      >
        <header className="xy-poster-head">
              <div className="xy-poster-head-copy">
                <span className="xy-oracle-anchor-dot" aria-hidden="true" />
                <h3 className="xy-poster-head-title">典藏命书海报</h3>
              </div>
              <ShadcnButton
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={onClose}
                aria-label="关闭命书海报"
              >
                <Icon name="close" size={16} />
              </ShadcnButton>
            </header>

            <div className="xy-poster-edition-bar">
              <span className="xy-poster-edition-label">版式</span>
              <div className="xy-poster-edition-pills" role="radiogroup" aria-label="选择海报装帧版式">
                {EDITIONS.map((item) => (
                  <ShadcnButton
                    key={item.id}
                    type="button"
                    variant="ghost"
                    size="xs"
                    role="radio"
                    aria-checked={edition === item.id}
                    className={`xy-poster-edition-btn${edition === item.id ? " is-active" : ""}`}
                    onClick={() => setEdition(item.id)}
                  >
                    <span className={`xy-poster-swatch is-${item.id}`} aria-hidden="true" />
                    <span>{item.label}</span>
                  </ShadcnButton>
                ))}
              </div>
            </div>

            <div className="xy-poster-stage">
              <div className="xy-codex-folio" data-edition={edition} id="xuanyu-ai-poster-card">
                <div className="xy-codex-folio-inner">
                  <div className="xy-codex-folio-meta">
                    <span className="xy-codex-folio-kicker">玄语 · 典藏命书</span>
                    <span className="xy-codex-folio-date xy-telemetry-num">
                      {solarTermLabel} · {dateLabel}
                    </span>
                  </div>

                  <div className="xy-codex-folio-identity">
                    <div>
                      <h4 className="xy-codex-folio-name">{chartName}</h4>
                      <p className="xy-codex-folio-coords xy-telemetry-num">{zodiacText}</p>
                    </div>
                    <svg
                      className="xy-codex-folio-dial"
                      width="48"
                      height="48"
                      viewBox="0 0 48 48"
                      aria-hidden="true"
                    >
                      <circle cx="24" cy="24" r="22" fill="none" stroke="currentColor" strokeWidth="1" />
                      <circle cx="24" cy="24" r="15" fill="none" stroke="currentColor" strokeWidth="0.75" />
                      <line x1="24" y1="2" x2="24" y2="46" stroke="currentColor" strokeWidth="0.75" />
                      <line x1="2" y1="24" x2="46" y2="24" stroke="currentColor" strokeWidth="0.75" />
                      <circle cx="24" cy="24" r="3" fill="currentColor" />
                    </svg>
                  </div>

                  {userPrompt && (
                    <p className="xy-codex-folio-prompt">探问：{userPrompt}</p>
                  )}

                  <blockquote className="xy-codex-folio-quote">{coreQuote}</blockquote>

                  <p className="xy-codex-folio-excerpt">{excerpt}</p>

                  <footer className="xy-codex-folio-colophon">
                    <div className="xy-codex-folio-sign">
                      <strong>玄语 · 以星为镜，知时而行</strong>
                      <span>{POSTER_COLOPHON_SUBTITLE}</span>
                    </div>
                    <div className="xy-codex-seal-stamp" aria-hidden="true">
                      玄语
                      <br />
                      灵枢
                    </div>
                  </footer>
                </div>
              </div>
            </div>

            <ToastNotice message={statusMessage} tone={statusTone} onConsumed={() => setStatusMessage("")} />
            <footer className="xy-poster-foot">
              <ShadcnButton type="button" variant="outline" size="sm" onClick={() => { void handleCopyCardText(); }}>
                {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                {copied ? "已复制文稿" : "复制典藏文稿"}
              </ShadcnButton>
              <ShadcnButton type="button" variant="default" size="sm" onClick={handleDownloadPng}>
                {downloaded ? <Check size={14} aria-hidden="true" /> : <Download size={14} aria-hidden="true" />}
                {downloaded ? "已导出高清 PNG" : "导出高清 PNG"}
              </ShadcnButton>
            </footer>
      </DialogContent>
    </Dialog>
  );
};
