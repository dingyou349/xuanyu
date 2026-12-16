import { normalizeDianjiBaseLines } from "../platform/boundarySchema";
import { fetchDianjiChapter } from "./dianjiClient";
import {
  blockSourceText,
  dianjiReadingStatusText,
  parseInterlinearNotes,
  readableUrl,
  replaceGaiji,
} from "./dianjiText";
import type {
  DianjiBookDetail,
  DianjiChapterResponse,
  DianjiLayer,
} from "./dianjiTypes";

export type DianjiExportFormat = "html" | "md" | "txt";
export type DianjiExportScope = "chapter" | "book";

export interface DianjiExportChapterBundle {
  idx: number;
  title: string;
  charCount: number;
  paragraphs: string[];
  rawBlocks?: DianjiChapterResponse["blocks"];
}

export interface DianjiExportPayload {
  book: DianjiBookDetail;
  chapters: DianjiExportChapterBundle[];
  layer: Exclude<DianjiLayer, "both">;
  scope: DianjiExportScope;
  transformText?: (text: string) => string;
}

function escapeHtml(raw: string): string {
  return String(raw || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function sanitizeExportFilename(name: string): string {
  return `${name || "典籍"}`
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

function formatColophonLines(book: DianjiBookDetail, layer: Exclude<DianjiLayer, "both">): string[] {
  const who = [book.dynasty || book.era, book.author || "佚名"].filter(Boolean).join(" · ");
  const lines: string[] = [
    `书名：《${book.title}》`,
    `著者与时代：${who}${book.category ? `（${book.category}）` : ""}`,
    `导出文本层：${layer === "base" ? "底本层（原始行款白文）" : "阅读层（整理分段）"}`,
  ];
  if (book.edition) lines.push(`底本版本：${book.edition}`);
  if (book.editionNote) lines.push(`版本说明：${book.editionNote}`);
  lines.push(`句读说明：${dianjiReadingStatusText(book.readingStatus, false)}`);
  if (book.source?.name) {
    const retrieved = book.source.retrieved ? `（${book.source.retrieved} 采集）` : "";
    lines.push(`数字文本来源：${book.source.name}${retrieved}`);
  }
  if (book.source?.license) {
    lines.push(`开放许可协议：${book.source.license}${book.source.licenseUrl ? ` (${book.source.licenseUrl})` : ""}`);
  }
  if (book.source?.url) {
    lines.push(`原站文献链接：${readableUrl(book.source.url)}`);
  }
  lines.push("版权署名声明：古籍原作属公有领域；数字整理文本依原来源开放许可（CC BY-SA 4.0 / 公有领域）保留完整出处与署名。");
  lines.push(`离线导出自：玄语 · 典籍书房（${new Date().toISOString().slice(0, 10)}）`);
  return lines;
}

function extractChapterBundle(
  chapter: DianjiChapterResponse,
  layer: Exclude<DianjiLayer, "both">,
): DianjiExportChapterBundle {
  if (layer === "base") {
    const paragraphs = normalizeDianjiBaseLines(chapter.base).map((s) => replaceGaiji(s));
    return {
      idx: chapter.idx,
      title: chapter.title || `第 ${chapter.idx + 1} 卷`,
      charCount: chapter.charCount || 0,
      paragraphs,
    };
  }
  const blocks = chapter.blocks;
  const reading = chapter.reading || [];
  const paragraphs = blocks && blocks.length
    ? blocks.map((b, i) => blockSourceText(b, reading[i] || ""))
    : reading.map((s) => replaceGaiji(s));
  return {
    idx: chapter.idx,
    title: chapter.title || `第 ${chapter.idx + 1} 卷`,
    charCount: chapter.charCount || 0,
    paragraphs,
    rawBlocks: blocks,
  };
}

export function buildDianjiTxtExport(payload: DianjiExportPayload): string {
  const tr = payload.transformText || ((s: string) => s);
  const colophon = formatColophonLines(payload.book, payload.layer);
  const out: string[] = [
    `《${tr(payload.book.title)}》`,
    "================================================================",
    ...colophon,
    "================================================================",
    "",
  ];

  for (const ch of payload.chapters) {
    out.push(`【${tr(ch.title)}】`, "");
    for (const p of ch.paragraphs) {
      const clean = tr(p).trim();
      if (clean) out.push(clean, "");
    }
    out.push("");
  }

  out.push(
    "----------------------------------------------------------------",
    "【版本来源与开放许可牌记】",
    ...colophon,
  );
  return out.join("\n").replace(/\n{4,}/g, "\n\n\n");
}

export function buildDianjiMarkdownExport(payload: DianjiExportPayload): string {
  const tr = payload.transformText || ((s: string) => s);
  const colophon = formatColophonLines(payload.book, payload.layer);
  const out: string[] = [
    `# 《${tr(payload.book.title)}》`,
    "",
    ...colophon.slice(1, 5).map((line) => `- ${line}`),
    "",
    "---",
    "",
  ];

  for (const ch of payload.chapters) {
    out.push(`## ${tr(ch.title)}`, "");
    for (const p of ch.paragraphs) {
      const clean = tr(p).trim();
      if (!clean) continue;
      if (/^#{3,6}\s+/.test(clean)) {
        out.push(clean, "");
      } else {
        out.push(clean, "");
      }
    }
  }

  out.push("---", "", "## 版本来源与开放许可牌记", "", ...colophon.map((line) => `- ${line}`), "");
  return out.join("\n").replace(/\n{3,}/g, "\n\n");
}

function renderHtmlParagraph(raw: string, tr: (s: string) => string): string {
  const text = tr(raw);
  const headingMatch = /^(#{3,6})\s+(.*)$/.exec(text);
  if (headingMatch && !text.includes("\n")) {
    return `<h3 class="sec-head">${escapeHtml(headingMatch[2].trim())}</h3>`;
  }
  const segments = parseInterlinearNotes(text);
  const html = segments
    .map((seg) =>
      seg.isNote
        ? `<span class="note">（${escapeHtml(seg.text)}）</span>`
        : escapeHtml(seg.text).replaceAll("\n", "<br />"),
    )
    .join("");
  return `<p>${html}</p>`;
}

export function buildDianjiHtmlExport(payload: DianjiExportPayload): string {
  const tr = payload.transformText || ((s: string) => s);
  const book = payload.book;
  const title = tr(book.title);
  const who = [book.dynasty || book.era, book.author || "佚名"].filter(Boolean).join(" · ");
  const hasToc = payload.chapters.length > 1;
  const colophon = formatColophonLines(book, payload.layer);

  const tocHtml = hasToc
    ? `<aside class="toc" id="toc" aria-label="卷目目录">
        <div class="toc-title">卷目（${payload.chapters.length} 卷）</div>
        <nav>${payload.chapters
          .map((ch, i) => `<a href="#ch-${i}">${escapeHtml(tr(ch.title))}</a>`)
          .join("")}</nav>
      </aside>`
    : "";

  const chaptersHtml = payload.chapters
    .map((ch, i) => {
      const body =
        payload.layer === "reading" && ch.rawBlocks && ch.rawBlocks.length
          ? ch.rawBlocks
              .map((blk) => {
                if (blk.k === "h") return `<h3 class="sec-head">${escapeHtml(tr(replaceGaiji(blk.t || "")))}</h3>`;
                if (blk.k === "n") return `<div class="note-block">${escapeHtml(tr(replaceGaiji(blk.t || "")))}</div>`;
                if (blk.k === "v") return `<div class="verse">${renderHtmlParagraph((blk.lines || []).join("\n"), tr)}</div>`;
                if (blk.k === "fig") return `<div class="fig">〔原书插图说明：${escapeHtml(tr(blk.t || "原书图"))}〕</div>`;
                if (blk.k === "tbl") {
                  const rows = (blk.rows || []).map((r) => `| ${r.join(" | ")} |`).join("\n");
                  return `<pre class="tbl">${escapeHtml(tr(rows))}</pre>`;
                }
                return renderHtmlParagraph(blk.t || "", tr);
              })
              .join("\n")
          : ch.paragraphs.map((p) => renderHtmlParagraph(p, tr)).join("\n");

      return `<section class="chapter" id="ch-${i}">
        <header class="chapter-head">
          <h2>${escapeHtml(tr(ch.title))}</h2>
          <div class="chapter-meta">${ch.charCount > 0 ? `${ch.charCount.toLocaleString()} 字 · ` : ""}${ch.paragraphs.length} 段</div>
        </header>
        <div class="chapter-body">${body}</div>
      </section>`;
    })
    .join("\n");

  const sourceLinkHtml = book.source?.url
    ? `<p class="colophon-link">原站文献：<a href="${escapeHtml(book.source.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(readableUrl(book.source.url))}</a></p>`
    : "";

  return `<!doctype html>
<html lang="zh-Hans" data-theme="paper" data-xuanyu-tone="xuan">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>《${escapeHtml(title)}》 · 玄语离线典籍</title>
<style>
  :root,
  html[data-theme="paper"][data-xuanyu-tone="xuan"] {
    --bg: #F2EDE2; --paper: #FAF7F0; --sunken: #EDE6D9; --border: #DDD5C5;
    --text: #161E1C; --muted: #505D58; --accent: #104D45; --seal: #9F3124;
    --fs: 18px;
  }
  html[data-theme="paper"][data-xuanyu-tone="snow"] {
    --bg: #ECEEF2; --paper: #F8F9FB; --sunken: #E7EAF0; --border: #D5DBE4;
    --text: #12151A; --muted: #565F6D; --accent: #0F564E; --seal: #B33124;
  }
  html[data-theme="ink"] {
    --bg: #0B0A08; --paper: #15120F; --sunken: #0F0D0B; --border: rgba(234,224,206,0.16);
    --text: #F0E9DD; --muted: #9E9586; --accent: #D8BC8B; --seal: #E06C58;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0; background: var(--bg); color: var(--text);
    font-family: "Noto Serif SC", "Songti SC", "STSong", Georgia, serif;
    line-height: 1.9; -webkit-font-smoothing: antialiased;
  }
  .bar {
    position: sticky; top: 0; z-index: 20; display: flex; flex-wrap: wrap;
    align-items: center; justify-content: space-between; gap: 10px;
    padding: 10px 20px; background: var(--paper); border-bottom: 1px solid var(--border);
    font-family: system-ui, -apple-system, sans-serif; font-size: 13px;
  }
  .bar-title { font-family: "Noto Serif SC", "Songti SC", serif; font-weight: 600; font-size: 15px; }
  .bar-tools { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  .btn {
    border: 1px solid var(--border); background: var(--sunken); color: var(--text);
    border-radius: 6px; padding: 4px 10px; font-size: 12px; cursor: pointer;
  }
  .btn:hover { border-color: var(--accent); color: var(--accent); }
  .layout { display: flex; max-width: 1180px; margin: 0 auto; gap: 24px; padding: 24px 18px 64px; }
  .toc {
    position: sticky; top: 64px; align-self: flex-start; width: 230px; max-height: calc(100vh - 84px);
    overflow-y: auto; padding: 14px; border: 1px solid var(--border); border-radius: 10px;
    background: var(--paper); font-family: system-ui, -apple-system, sans-serif; font-size: 13px; flex-shrink: 0;
  }
  .toc-title { font-weight: 600; color: var(--muted); margin-bottom: 8px; }
  .toc a { display: block; padding: 5px 8px; border-radius: 6px; color: var(--text); text-decoration: none; }
  .toc a:hover { background: var(--sunken); color: var(--accent); }
  .paper {
    flex: 1; min-width: 0; max-width: 780px; margin: 0 auto; padding: 40px 44px;
    background: var(--paper); border: 1px solid var(--border); border-radius: 12px;
    font-size: var(--fs);
  }
  .book-folio { text-align: center; padding-bottom: 24px; margin-bottom: 32px; border-bottom: 1px solid var(--border); }
  .book-folio h1 { margin: 0 0 8px; font-size: 1.75em; letter-spacing: 0.1em; }
  .book-meta { font-family: system-ui, sans-serif; font-size: 13px; color: var(--muted); }
  .chapter { margin-bottom: 44px; }
  .chapter-head { padding-bottom: 10px; margin-bottom: 20px; border-bottom: 1px dashed var(--border); }
  .chapter-head h2 { margin: 0; font-size: 1.3em; letter-spacing: 0.06em; }
  .chapter-meta { margin-top: 4px; font-family: system-ui, sans-serif; font-size: 12px; color: var(--muted); }
  .sec-head { margin: 1.5em 0 0.7em; font-size: 1.08em; color: var(--accent); }
  p { margin: 0 0 1em; text-indent: 2em; }
  .note { font-size: 0.84em; color: var(--muted); }
  .note-block { margin: 0.8em 0; padding: 10px 14px; border-left: 2px solid var(--accent); background: var(--sunken); font-size: 0.9em; color: var(--muted); }
  .verse { margin: 1em 0; padding-left: 1.5em; border-left: 2px solid var(--border); }
  .verse p { text-indent: 0; }
  .fig { margin: 1em 0; padding: 10px 14px; border: 1px dashed var(--border); border-radius: 6px; font-size: 0.88em; color: var(--muted); text-align: center; }
  .tbl { overflow-x: auto; padding: 12px; background: var(--sunken); border-radius: 6px; font-size: 0.82em; }
  .colophon {
    margin-top: 48px; padding: 20px 22px; border: 1px solid var(--border); border-radius: 10px;
    background: var(--sunken); font-family: system-ui, sans-serif; font-size: 12.5px; line-height: 1.75; color: var(--muted);
  }
  .colophon-seal { display: inline-block; padding: 1px 8px; border: 1px solid var(--seal); color: var(--seal); border-radius: 4px; font-family: "Noto Serif SC", serif; font-size: 12px; margin-bottom: 10px; }
  .colophon ul { margin: 0; padding-left: 18px; }
  .colophon a { color: var(--accent); word-break: break-all; }
  @media (max-width: 860px) {
    .layout { flex-direction: column; padding: 14px 10px 48px; }
    .toc { position: static; width: 100%; max-height: 220px; }
    .paper { padding: 22px 18px; }
  }
  @media print { .bar, .toc { display: none; } body { background: #fff; } .paper { border: none; padding: 0; } }
</style>
</head>
<body>
  <header class="bar">
    <div class="bar-title">《${escapeHtml(title)}》 · 离线典籍</div>
    <div class="bar-tools">
      <button class="btn" type="button" onclick="setTheme('ink')">松墨</button>
      <button class="btn" type="button" onclick="setTheme('xuan')">宣纸</button>
      <button class="btn" type="button" onclick="setTheme('snow')">素白</button>
      <button class="btn" type="button" onclick="stepSize(-2)">A-</button>
      <button class="btn" type="button" onclick="stepSize(2)">A+</button>
    </div>
  </header>
  <div class="layout">
    ${tocHtml}
    <main class="paper">
      <div class="book-folio">
        <h1>《${escapeHtml(title)}》</h1>
        <div class="book-meta">${escapeHtml(who)}${book.edition ? ` · ${escapeHtml(book.edition)}` : ""} · ${escapeHtml(book.source?.name || "玄语典籍库")}</div>
      </div>
      ${chaptersHtml}
      <footer class="colophon">
        <div class="colophon-seal">版本与开放来源牌记</div>
        <ul>${colophon.map((line) => `<li>${escapeHtml(line)}</li>`).join("")}</ul>
        ${sourceLinkHtml}
      </footer>
    </main>
  </div>
  <script>
    var curSize = 18;
    function setTheme(t){
      var root = document.documentElement;
      if (t === 'ink') { root.setAttribute('data-theme', 'ink'); root.removeAttribute('data-xuanyu-tone'); }
      else if (t === 'snow') { root.setAttribute('data-theme', 'paper'); root.setAttribute('data-xuanyu-tone', 'snow'); }
      else { root.setAttribute('data-theme', 'paper'); root.setAttribute('data-xuanyu-tone', 'xuan'); t = 'xuan'; }
      try{ localStorage.setItem('xy_offline_theme', t); }catch(e){}
    }
    function stepSize(d){ curSize = Math.min(28, Math.max(14, curSize + d)); document.documentElement.style.setProperty('--fs', curSize + 'px'); }
    try { var saved = localStorage.getItem('xy_offline_theme'); if (saved) setTheme(saved); } catch(e){}
  </script>
</body>
</html>`;
}

function triggerOfflineFileDownload(content: string, filename: string, format: DianjiExportFormat): void {
  const mime =
    format === "html"
      ? "text/html;charset=utf-8"
      : format === "md"
        ? "text/markdown;charset=utf-8"
        : "text/plain;charset=utf-8";
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => {
    try { URL.revokeObjectURL(url); } catch { /* ignore */ }
  }, 1500);
}

/**
 * Exports a single chapter or an entire book (all chapters) with complete edition/source/license colophon.
 */
export async function exportDianjiOfflineFile(opts: {
  book: DianjiBookDetail;
  scope: DianjiExportScope;
  format: DianjiExportFormat;
  layer: DianjiLayer;
  currentChapter?: DianjiChapterResponse | null;
  transformText?: (text: string) => string;
  onProgress?: (done: number, total: number) => void;
}): Promise<{ filename: string; chapterCount: number }> {
  const effectiveLayer: Exclude<DianjiLayer, "both"> = opts.layer === "base" ? "base" : "reading";
  const chapters: DianjiExportChapterBundle[] = [];

  if (opts.scope === "chapter" && opts.currentChapter) {
    chapters.push(extractChapterBundle(opts.currentChapter, effectiveLayer));
    opts.onProgress?.(1, 1);
  } else {
    const list = opts.book.chapters || [];
    const total = Math.max(1, list.length);
    for (let i = 0; i < list.length; i += 1) {
      const meta = list[i];
      const ch = await fetchDianjiChapter(opts.book.id, meta.idx, effectiveLayer);
      chapters.push(extractChapterBundle(ch, effectiveLayer));
      opts.onProgress?.(i + 1, total);
    }
  }

  const payload: DianjiExportPayload = {
    book: opts.book,
    chapters,
    layer: effectiveLayer,
    scope: opts.scope,
    transformText: opts.transformText,
  };

  const ext = opts.format;
  const scopeLabel =
    opts.scope === "chapter" && chapters[0]
      ? chapters[0].title
      : "全本";
  const filename = `${sanitizeExportFilename(`${opts.book.title}_${scopeLabel}_离线阅读`)}.${ext}`;

  const content =
    opts.format === "html"
      ? buildDianjiHtmlExport(payload)
      : opts.format === "md"
        ? buildDianjiMarkdownExport(payload)
        : buildDianjiTxtExport(payload);

  triggerOfflineFileDownload(content, filename, opts.format);
  return { filename, chapterCount: chapters.length };
}
