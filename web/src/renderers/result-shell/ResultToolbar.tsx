import { Button as ShadcnButton } from "@/components/ui/button";
import { useState, type ReactNode } from "react";
import type { Chart } from "../../types";
import {
  buildAiExportDocument,
  copyAiExportText,
  downloadAiExportText,
} from "../../platform/aiExport";
import { notFetched, notProvided } from "../degradeCopy";
import { XQToastNotice } from "../../components/xq-ui/XQToast";

/**
 * 结果页统一工具条（E13 三标准之一）。
 *
 * 三个标准动作：复制结论 / 导出 TXT / 重算。实现复用 platform/aiExport.ts：
 *   buildAiExportDocument 组稿（标题 + 命盘参数 + 真实判读快照，快照缺失时明说）
 *   copyAiExportText      剪贴板（失败自动退化 textarea）
 *   downloadAiExportText  触发浏览器下载
 *
 * 「未实现」一律按 degradeCopy 三分法说明，不静默、不假装成功：
 *   · 调用方既没 chart 也没结论文本 → notFetched（缺什么写清楚）
 *   · 调用方没接重算入口 → notProvided（本版未提供该入口）
 * 注意：这里不自己拼中文标题，文件名/标题均来自 aiExport（其 kindLabel 复用 menuMeta）。
 */

export interface ResultToolbarProps {
  kind: string;
  chart?: Chart | null;
  profileName?: string;
  /** 调用方已有结论文本时优先用它（例如面板已把后端结论渲染成文本）。 */
  conclusionText?: string;
  onRecalculate?: () => void;
  /** 页面已有专属计算入口时，不再显示通用重算占位。 */
  hideRecalculate?: boolean;
  /** 面板自有工具按钮（导出图片等），按原样追加在最右。 */
  extra?: ReactNode;
  className?: string;
}

type ToolStatus = { tone: "ok" | "error"; text: string } | null;

export function ResultToolbar(props: ResultToolbarProps) {
  const { kind, chart, profileName, conclusionText, onRecalculate, extra } = props;
  const [status, setStatus] = useState<ToolStatus>(null);
  const canExport = Boolean(chart) || Boolean(conclusionText && conclusionText.trim());

  const makeDoc = () => {
    const doc = buildAiExportDocument({ kind, chart: chart ?? null, profileName });
    return conclusionText && conclusionText.trim() ? { ...doc, text: conclusionText } : doc;
  };

  const handleCopy = async () => {
    const ok = await copyAiExportText(makeDoc().text);
    setStatus(ok ? { tone: "ok", text: "已复制判读文本" } : { tone: "error", text: "复制失败：剪贴板不可用（已尝试退化方案）" });
  };

  const handleExport = () => {
    const doc = makeDoc();
    const ok = downloadAiExportText(doc);
    setStatus(
      ok
        ? { tone: "ok", text: `已导出 ${doc.fileName}` }
        : { tone: "error", text: "导出失败：浏览器未接受下载请求" },
    );
  };

  return (
    <div
      className={props.className ?? "result-tools"}
      data-testid="result-tools"
      data-kind={kind}
      role="toolbar"
      aria-label="结果工具条"
    >
      <ShadcnButton unstyled type="button" className="result-tool-btn" onClick={handleCopy} disabled={!canExport}>
        复制结论
      </ShadcnButton>
      <ShadcnButton unstyled type="button" className="result-tool-btn" onClick={handleExport} disabled={!canExport}>
        导出 TXT
      </ShadcnButton>
      {onRecalculate ? (
        <ShadcnButton unstyled type="button" className="result-tool-btn" data-testid="result-tool-recalc" onClick={onRecalculate}>
          重算
        </ShadcnButton>
      ) : !props.hideRecalculate ? (
        <span className="result-tools-note" data-testid="result-tool-recalc-note">
          {notProvided("本页重算操作")}
        </span>
      ) : null}
      {!canExport && (
        <span className="result-tools-note" data-testid="result-tool-export-note">
          {notFetched("排盘结果，取得结果后可复制或导出")}
        </span>
      )}
      {extra}
      <XQToastNotice message={status?.text ?? ""} tone={status?.tone === "error" ? "danger" : "success"} onConsumed={() => setStatus(null)} />
    </div>
  );
}
