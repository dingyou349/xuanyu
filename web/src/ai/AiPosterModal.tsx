import { Button as ShadcnButton } from "@/components/ui/button";
import React, { useState } from "react";
import { triggerHaptic } from "../platform/tauriBridge";
import { Dialog, DialogOverlay, DialogPopup, DialogPortal } from "../components/ui/dialog";
import { useBodyScrollLock } from "../components/xq-ui/useBodyScrollLock";

export interface AiPosterModalProps {
  isOpen: boolean;
  onClose: () => void;
  chartName?: string;
  zodiacText?: string;
  messageContent: string;
  userPrompt?: string;
}

export const AiPosterModal: React.FC<AiPosterModalProps> = ({
  isOpen,
  onClose,
  chartName = "命主",
  zodiacText = "天象星图",
  messageContent,
  userPrompt,
}) => {
  const [copied, setCopied] = useState(false);
  useBodyScrollLock(isOpen);

  if (!isOpen) return null;

  // 提取核心金句（第一段有效文案或前140字）
  const cleanLines = messageContent
    .split("\n")
    .map((l) => l.replace(/^[#*>\-\s]+/, "").trim())
    .filter((l) => l.length > 8 && !l.startsWith("http"));
  const coreQuote = cleanLines.length > 0 ? cleanLines[0] : messageContent.slice(0, 120);

  const handleCopyCardText = () => {
    triggerHaptic("selection");
    const shareText = `【玄语 · 专属命理灵感解读】\n命主：${chartName} (${zodiacText})\n核心启示：${coreQuote}\n\n详批：\n${messageContent.slice(0, 600)}...\n\n—— 玄语 · 以星为镜，知时而行`;
    navigator.clipboard.writeText(shareText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogPortal>
        <div className="ai-poster-overlay">
          <DialogOverlay unstyled className="ai-poster-backdrop-layer" />
          <DialogPopup className="ai-poster-container" data-glassy-float aria-label="生成精美命盘灵感卡片">
            <div className="ai-poster-scroll">
        {/* 卡片头部关闭与操作按钮 */}
        <div className="ai-poster-top-bar">
          <span className="poster-modal-title">专属命盘灵感海报</span>
          <ShadcnButton unstyled
            type="button"
            className="poster-close-btn"
            onClick={onClose}
            aria-label="关闭海报"
          >
            ✕
          </ShadcnButton>
        </div>

        {/* 核心海报视觉卡片 */}
        <div className="ai-poster-card" id="horosa-ai-poster-card">
          <div className="poster-card-decor-star top-left">✦</div>
          <div className="poster-card-decor-star bottom-right">✧</div>

          <div className="poster-card-header">
            <div className="poster-brand-row">
              <span className="poster-brand-glyph">玄</span>
              <div className="poster-brand-text">
                <strong className="poster-brand-name">玄语</strong>
                <span className="poster-brand-sub">以星为镜，知时而行</span>
              </div>
            </div>
            <span className="poster-date-badge">
              {new Date().toLocaleDateString("zh-CN", {
                year: "numeric",
                month: "short",
                day: "numeric",
              })}
            </span>
          </div>

          <div className="poster-profile-strip">
            <div className="poster-profile-avatar">{chartName.slice(0, 1)}</div>
            <div className="poster-profile-meta">
              <strong className="poster-profile-name">{chartName}</strong>
              <span className="poster-profile-zodiac">{zodiacText}</span>
            </div>
          </div>

          {userPrompt && (
            <div className="poster-question-box">
              <span className="poster-question-label">探问：</span>
              <p className="poster-question-text">{userPrompt}</p>
            </div>
          )}

          <div className="poster-golden-quote-box">
            <span className="quote-mark">“</span>
            <p className="poster-quote-text">{coreQuote}</p>
            <span className="quote-mark right">”</span>
          </div>

          <div className="poster-summary-body">
            <p>
              {messageContent.slice(0, 320)}
              {messageContent.length > 320 ? "..." : ""}
            </p>
          </div>

          <div className="poster-card-footer">
            <div className="poster-wisdom-stamp">
              <span>知命造运 · 向阳而行</span>
            </div>
            <div className="poster-cosmos-chip">
              <span>✦ AI 多相合参详批 ✦</span>
            </div>
          </div>
        </div>

        {/* 底部按钮栏 */}
        <div className="poster-actions-row">
          <ShadcnButton unstyled
            type="button"
            className="poster-act-btn secondary"
            onClick={handleCopyCardText}
          >
            {copied ? "已复制文字" : "复制卡片文字"}
          </ShadcnButton>
          <ShadcnButton unstyled
            type="button"
            className="poster-act-btn primary"
            onClick={() => {
              triggerHaptic("selection");
              alert("提示：您可直接手机截屏当前卡片，保存或分享给好友。");
            }}
          >
            截图保存海报
          </ShadcnButton>
        </div>
            </div>
          </DialogPopup>
        </div>
      </DialogPortal>
    </Dialog>
  );
};
