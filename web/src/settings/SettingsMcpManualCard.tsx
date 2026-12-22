import { useState } from "react";
import { Check, ChevronDown, ChevronUp, Code2, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { copyToClipboard } from "../platform/tauriWindowBridge";

interface SettingsMcpManualCardProps {
  jsonSnippet: string;
  tomlSnippet: string;
  defaultOpen?: boolean;
}

export function SettingsMcpManualCard({
  jsonSnippet,
  tomlSnippet,
  defaultOpen = false,
}: SettingsMcpManualCardProps) {
  const [open, setOpen] = useState(defaultOpen);
  const [format, setFormat] = useState<"json" | "toml">("json");
  const [copied, setCopied] = useState(false);

  const activeSnippet = format === "json" ? jsonSnippet : tomlSnippet;

  const handleCopy = async () => {
    if (!activeSnippet) return;
    const ok = await copyToClipboard(activeSnippet);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="xy-mcp-banner">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <span className="text-xs font-semibold text-xy-text flex items-center gap-1.5">
            <Code2 className="size-3.5 text-xy-text-secondary" aria-hidden="true" />
            <span>其他 AI 工具手动配置片段</span>
          </span>
          <span className="text-[11.5px] text-xy-text-muted">
            用于 Cursor、Windsurf、Cline、Cherry Studio 等支持标准接入的桌面 AI 工具
          </span>
        </div>
        <Button
          type="button"
          variant="outline"
          size="xs"
          aria-expanded={open}
          onClick={() => setOpen((prev) => !prev)}
        >
          <span>{open ? "收起片段" : "展开片段"}</span>
          {open ? (
            <ChevronUp className="size-3.5" aria-hidden="true" />
          ) : (
            <ChevronDown className="size-3.5" aria-hidden="true" />
          )}
        </Button>
      </div>

      {open ? (
        <div className="flex flex-col gap-2 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5" role="group" aria-label="配置格式切换">
              <Button
                type="button"
                variant={format === "json" ? "secondary" : "outline"}
                size="xs"
                aria-pressed={format === "json"}
                onClick={() => setFormat("json")}
              >
                <span>JSON（通用）</span>
              </Button>
              <Button
                type="button"
                variant={format === "toml" ? "secondary" : "outline"}
                size="xs"
                aria-pressed={format === "toml"}
                onClick={() => setFormat("toml")}
              >
                <span>TOML（Codex）</span>
              </Button>
            </div>
            <Button type="button" variant="outline" size="xs" onClick={() => void handleCopy()}>
              {copied ? (
                <Check className="size-3.5 text-xy-success" aria-hidden="true" />
              ) : (
                <Copy className="size-3.5" aria-hidden="true" />
              )}
              <span>{copied ? "已复制" : "复制配置"}</span>
            </Button>
          </div>
          <pre className="xy-mcp-code">
            <code>{activeSnippet || "正在生成配置片段…"}</code>
          </pre>
        </div>
      ) : null}
    </div>
  );
}
