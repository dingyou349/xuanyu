import { Button as ShadcnButton } from "@/components/ui/button";
import React from "react";
import { openExternalUrl } from "../platform/tauriBridge";

export interface AppFooterProps {
  appVersion: string;
  onOpenAbout: () => void;
  onOpenLegal: () => void;
}

export function AppFooter({ appVersion, onOpenAbout, onOpenLegal }: AppFooterProps) {
  return (
    <footer className="page-foot">
      <span>玄语 · 以真实数据，连接你的宇宙</span>
      <ShadcnButton unstyled
        type="button"
        className="footer-about-btn"
        style={{
          background: "transparent",
          border: "none",
          color: "var(--mut)",
          cursor: "pointer",
          textDecoration: "underline",
          textUnderlineOffset: "3px",
          fontSize: "12px",
          padding: "0 6px",
        }}
        onClick={onOpenAbout}
      >
        开源项目致谢 (星阙)
      </ShadcnButton>
      <ShadcnButton unstyled
        type="button"
        className="footer-legal-btn"
        style={{
          background: "transparent",
          border: "none",
          color: "var(--mut)",
          cursor: "pointer",
          textDecoration: "underline",
          textUnderlineOffset: "3px",
          fontSize: "12px",
          padding: "0 6px",
        }}
        onClick={onOpenLegal}
      >
        法律与隐私政策
      </ShadcnButton>
      <a
        href="https://github.com/Horace-Maxwell/Horosa-Web-App-comprehensively-improved-Windows"
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => {
          e.preventDefault();
          openExternalUrl("https://github.com/Horace-Maxwell/Horosa-Web-App-comprehensively-improved-Windows");
        }}
        style={{
          color: "var(--mut)",
          textDecoration: "underline",
          textUnderlineOffset: "3px",
          fontSize: "12px",
          padding: "0 6px",
          cursor: "pointer",
        }}
        title="直达开源项目 GitHub 仓库"
      >
        GitHub 仓库 ↗
      </a>
      <span>版本 {appVersion}</span>
    </footer>
  );
}
