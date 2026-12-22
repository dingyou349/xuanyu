import { useState } from "react";
import { Download, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getChatSessions } from "../aiModelService";
import { AiMaterialsPanel } from "../ai/AiMaterialsPanel";
import { readObservationJournal } from "../companion/observationJournalStore";
import { applyAppTheme } from "../design/theme";
import { saveSolarTermPref } from "../design/solarTerms";
import { applyPaperTone, savePaperTone } from "../shell/appearance";
import { DianjiOfflineCacheSettings } from "../shell/DianjiOfflineCacheSettings";
import { saveReadingScale } from "../shell/readingScale";
import type { Session } from "../types";
import { APPEARANCE_CHANGED_EVENT } from "./settingsEvents";
import type { UnifiedSettingsHubContext } from "./ChatGptSettingsModal";
import { useStandaloneAiSettings } from "./useStandaloneAiSettings";

function triggerDownload(filename: string, content: string, mime: string) {
  if (typeof document === "undefined" || typeof URL === "undefined") return;
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface SettingsDataSectionProps {
  session?: Session | null;
  hubContext?: UnifiedSettingsHubContext;
}

export function SettingsDataSection({ session = null, hubContext }: SettingsDataSectionProps) {
  const [feedback, setFeedback] = useState("");
  const standalone = useStandaloneAiSettings(session);
  const prefs = hubContext ? hubContext.prefs : standalone.prefs;

  const sessions = hubContext ? hubContext.runtime.localSessions : getChatSessions();
  const materialsCount = prefs.materials.length;
  const journalCount = readObservationJournal().entries.length;
  const activeSessions = sessions.filter((s) => !s.archived && s.messages.length > 0);

  const handleExportJson = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    triggerDownload(
      `xuanyu-conversations-${stamp}.json`,
      JSON.stringify({ exportedAt: new Date().toISOString(), sessions: activeSessions }, null, 2),
      "application/json;charset=utf-8",
    );
    setFeedback(`已导出 ${activeSessions.length} 段本地对话（JSON）`);
  };

  const handleExportMarkdown = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    const md = activeSessions
      .map((s) => {
        const body = s.messages
          .map((m) => `### ${m.role === "user" ? "我" : "玄语"}\n\n${m.content}`)
          .join("\n\n");
        return `# ${s.title || "灵枢问策"}\n\n${body}`;
      })
      .join("\n\n---\n\n");
    triggerDownload(`xuanyu-conversations-${stamp}.md`, md || "# 暂无已保存对话\n", "text/markdown;charset=utf-8");
    setFeedback(`已导出 ${activeSessions.length} 段本地对话（Markdown）`);
  };

  const handleResetDisplay = () => {
    saveReadingScale("standard");
    savePaperTone("xuan");
    saveSolarTermPref({ mode: "auto", pinnedTermName: null });
    if (typeof window !== "undefined") {
      const appEv = new CustomEvent(APPEARANCE_CHANGED_EVENT, { detail: "xuan", cancelable: true });
      window.dispatchEvent(appEv);
      if (!appEv.defaultPrevented) {
        applyAppTheme("paper");
        applyPaperTone("paper", "xuan");
      }
    }
    setFeedback("已将外观纸色、节气氛围与阅读字号恢复为「宣纸 · 随节气 · 标准」");
  };

  return (
    <div>
      <header className="xy-cgpt-settings-section-head">
        <h3 className="xy-cgpt-settings-section-title">资料与数据</h3>
        <p className="xy-cgpt-settings-section-desc">
          管理你的私藏参考资料、导出本地对话备份，所有隐私数据均受你自主掌控。
        </p>
      </header>

      <div className="xy-cgpt-stat-strip" aria-label="本机数据统计">
        <div className="xy-cgpt-stat-cell">
          <span className="xy-cgpt-stat-num">{activeSessions.length}</span>
          <span className="xy-cgpt-stat-label">已存对话</span>
        </div>
        <div className="xy-cgpt-stat-cell">
          <span className="xy-cgpt-stat-num">{materialsCount}</span>
          <span className="xy-cgpt-stat-label">参考资料</span>
        </div>
        <div className="xy-cgpt-stat-cell">
          <span className="xy-cgpt-stat-num">{journalCount}</span>
          <span className="xy-cgpt-stat-label">观象手账</span>
        </div>
      </div>

      <div className="xy-cgpt-row-list">
        <div className="xy-cgpt-row">
          <div className="xy-cgpt-row-copy">
            <span className="xy-cgpt-row-label">导出对话备份</span>
            <p className="xy-cgpt-row-hint">将当前浏览器中的全部问策对话打包下载，便于跨设备留档</p>
          </div>
          <div className="xy-cgpt-row-control">
            <Button
              type="button"
              variant="outline"
              size="xs"
              disabled={activeSessions.length === 0}
              onClick={handleExportMarkdown}
            >
              <Download className="size-3.5" aria-hidden="true" />
              <span>Markdown</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="xs"
              disabled={activeSessions.length === 0}
              onClick={handleExportJson}
            >
              <span>JSON</span>
            </Button>
          </div>
        </div>

        <div className="xy-cgpt-row">
          <div className="xy-cgpt-row-copy">
            <span className="xy-cgpt-row-label">重置显示偏好</span>
            <p className="xy-cgpt-row-hint">恢复默认宣纸外观、自动节气与标准字号，不影响你的命盘档案与对话记录</p>
          </div>
          <div className="xy-cgpt-row-control">
            <Button type="button" variant="outline" size="xs" onClick={handleResetDisplay}>
              <RotateCcw className="size-3.5" aria-hidden="true" />
              <span>恢复默认显示</span>
            </Button>
          </div>
        </div>
      </div>

      {feedback ? (
        <p role="status" className="xy-cgpt-summary-note mb-3">
          {feedback}
        </p>
      ) : null}

      <div className="border-t border-xy-hairline pt-4 mb-4">
        <DianjiOfflineCacheSettings />
      </div>

      <div className="border-t border-xy-hairline pt-4">
        <h4 className="xy-cgpt-subhead m-0 mb-2">私藏参考资料与文件夹</h4>
        <AiMaterialsPanel
          materials={prefs.materials}
          folders={prefs.folders}
          importing={prefs.materialImportState.importing}
          importError={prefs.materialImportState.error}
          importNotice={prefs.materialImportState.notice}
          onImportFiles={prefs.importMaterialFiles}
          onClearImportNotice={prefs.clearMaterialImportNotice}
          onChangeMaterials={prefs.updateMaterials}
          onChangeFolders={prefs.updateFolders}
        />
      </div>
    </div>
  );
}
