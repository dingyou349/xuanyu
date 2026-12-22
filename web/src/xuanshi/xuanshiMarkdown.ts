import { Marked, Renderer, type TokenizerExtension } from "marked";

// CommonMark 6.2 不允许汉字紧接 `**` 且内侧为中文标点（如 `比如**“外面热闹”**`）触发加粗。
// 用自定义 inline tokenizer 返回标准 `strong` token，复用 marked 原生渲染与 escapeHtml 安全护栏。
const CJK_OR_QUOTE_PUNCT = /[“”‘’「」『』《》〈〉（）【】〔〕—…·！？，。：；、"'()[\]]/;

const cjkPunctuationStrongExtension: TokenizerExtension = {
  name: "cjkStrong",
  level: "inline",
  start(src: string) {
    return src.indexOf("**");
  },
  tokenizer(src: string) {
    const match = /^\*\*(?!\s|\*)((?:(?!\*\*)[^\n])+?)(?<!\s)\*\*/.exec(src);
    if (!match) return undefined;
    const text = match[1];
    if (!CJK_OR_QUOTE_PUNCT.test(text[0] ?? "") && !CJK_OR_QUOTE_PUNCT.test(text[text.length - 1] ?? "")) {
      return undefined;
    }
    return {
      type: "strong",
      raw: match[0],
      text,
      tokens: this.lexer.inlineTokens(text),
    };
  },
};

// 独立 Marked 实例：开启 GFM、换行与中文标点加粗扩展
const mdParser = new Marked({
  gfm: true,
  breaks: true,
});
mdParser.use({ extensions: [cjkPunctuationStrongExtension] });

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
    const shouldEscape = options?.escapeHtml !== false;
    const renderer = shouldEscape ? new Renderer() : undefined;
    if (renderer) {
      renderer.html = token => escapeHtml(token.text);
      renderer.link = function (token) {
        return /^(?:https?:\/\/|#wence-evidence-[0-9a-f-]+$)/i.test(token.href)
          ? Renderer.prototype.link.call(this, token) : this.parser.parseInline(token.tokens);
      };
      renderer.image = token => escapeHtml(token.text);
    }
    const html = mdParser.parse(cleaned, { async: false, ...(renderer ? { renderer } : {}) }) as string;
    return html;
  } catch (e) {
    console.warn("Markdown parse warning:", e);
    return `<p>${escapeHtml(raw)}</p>`;
  }
}
