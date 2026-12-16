import { marked, Renderer } from "marked";

// 配置 marked：开启 GFM 与换行
marked.setOptions({
  gfm: true,
  breaks: true,
});

/**
 * 规整与清洗 Markdown 源文本：
 * 1. 过滤无正文内容的空悬标题（如 `## 主要事迹\n\n## 著作` 产生的空标）
 * 2. 规整生卒纪年负年份（如 `-154—-93` 规范为 `前154—前93`）
 * 3. 清理多余空行
 */
export function normalizeMarkdown(md?: string | null): string {
  if (!md) return "";
  const lines = md.split("\n");
  const result: string[] = [];
  let pendingHeading: string | null = null;
  let hasContentUnderHeading = false;

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];
    const isHeading = /^#{1,6}\s+/.test(line);

    if (isHeading) {
      if (pendingHeading && hasContentUnderHeading) {
        result.push(pendingHeading);
      }
      pendingHeading = line;
      hasContentUnderHeading = false;
    } else {
      // 规整生卒负年份（如 **生卒**：-154—-93 -> **生卒**：前154—前93）
      if (line.includes("**生卒**") || line.includes("**生卒纪年**")) {
        line = line.replace(/(-?\d+)\s*([—–~]|--?)\s*(-?\d+)/, (_, b, _sep, d) => {
          const bNum = Number(b);
          const dNum = Number(d);
          const bStr = Number.isFinite(bNum) && bNum < 0 ? `前${Math.abs(bNum)}` : b;
          const dStr = Number.isFinite(dNum) && dNum < 0 ? `前${Math.abs(dNum)}` : d;
          return `${bStr}—${dStr}`;
        });
      }

      if (line.trim().length > 0) {
        if (pendingHeading) {
          result.push(pendingHeading);
          pendingHeading = null;
        }
        hasContentUnderHeading = true;
        result.push(line);
      } else {
        if (!pendingHeading) {
          result.push(line);
        }
      }
    }
  }

  if (pendingHeading && hasContentUnderHeading) {
    result.push(pendingHeading);
  }

  return result.join("\n").trim();
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/**
 * 将 Markdown 字符串解析为安全优雅的 HTML 格式
 */
export function renderMarkdown(raw?: string | null, options?: { escapeHtml?: boolean }): string {
  if (!raw || !raw.trim()) return "";
  const cleaned = normalizeMarkdown(raw);
  try {
    const renderer = options?.escapeHtml ? new Renderer() : undefined;
    if (renderer) {
      renderer.html = token => escapeHtml(token.text);
      renderer.link = function (token) {
        return /^(?:https?:\/\/|#wence-evidence-[0-9a-f-]+$)/i.test(token.href)
          ? Renderer.prototype.link.call(this, token) : this.parser.parseInline(token.tokens);
      };
      renderer.image = token => escapeHtml(token.text);
    }
    const html = marked.parse(cleaned, { async: false, ...(renderer ? { renderer } : {}) }) as string;
    return html;
  } catch (e) {
    console.warn("Markdown parse warning:", e);
    return `<p>${escapeHtml(raw)}</p>`;
  }
}
