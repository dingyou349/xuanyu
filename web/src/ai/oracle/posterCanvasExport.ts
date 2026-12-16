import { EDITION_PALETTES, type EditionPalette, type PosterEdition } from "./posterEditions";
import "../../styles/serifFont";

export type { PosterEdition };

export interface PosterRenderSpec {
  edition: PosterEdition;
  chartName: string;
  zodiacText: string;
  solarTermLabel: string;
  dateLabel: string;
  userPrompt?: string;
  coreQuote: string;
  excerpt: string;
  customSealText?: string;
  hideWatermark?: boolean;
}

export interface LiveChartPosterSpec {
  edition: PosterEdition;
  title: string;
  techniqueLabel: string;
  subtitle?: string;
  metaLines?: string[];
  solarTermLabel?: string;
  dateLabel?: string;
  /** Optional captured SVG or Canvas visual from the active chart stage. */
  chartImage?: CanvasImageSource | null;
  summaryLines?: string[];
  customSealText?: string;
  hideWatermark?: boolean;
}

export const POSTER_COLOPHON_SUBTITLE = "玄语 · 历典观象";

export function formatLocalDateStamp(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

const FONT_SERIF = '"Noto Serif SC Variable", "Noto Serif SC", "Source Han Serif SC", "Songti SC", "STSong", Georgia, serif';
const FONT_SANS = '"LXGW WenKai Screen", "Noto Sans SC Variable", "Noto Sans SC", -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif';
const FONT_MONO = '"SF Mono", "JetBrains Mono Variable", "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

function wrapCjkLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const clean = text.replace(/\r/g, "").trim();
  if (!clean) return [];
  const paragraphs = clean.split(/\n+/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    let current = "";
    for (const ch of para) {
      const next = current + ch;
      if (ctx.measureText(next).width > maxWidth && current) {
        lines.push(current);
        current = ch;
        if (lines.length >= maxLines) {
          lines[maxLines - 1] = `${lines[maxLines - 1].slice(0, -1)}…`;
          return lines;
        }
      } else {
        current = next;
      }
    }
    if (current) {
      lines.push(current);
      if (lines.length >= maxLines) {
        if (paragraphs.indexOf(para) < paragraphs.length - 1) {
          lines[maxLines - 1] = `${lines[maxLines - 1].slice(0, -1)}…`;
        }
        return lines;
      }
    }
  }
  return lines;
}

function drawArmillaryWatermark(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  for (const radius of [r, r * 0.86, r * 0.64, r * 0.42]) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let deg = 0; deg < 360; deg += 15) {
    const rad = (deg * Math.PI) / 180;
    const inner = deg % 90 === 0 ? r * 0.64 : r * 0.86;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * inner, cy + Math.sin(rad) * inner);
    ctx.lineTo(cx + Math.cos(rad) * r, cy + Math.sin(rad) * r);
    ctx.stroke();
  }
  ctx.restore();
}

function beginPosterCanvas(edition: PosterEdition, headerLeft: string, headerRight: string) {
  const width = 1080;
  const height = 1520;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable");

  const pal = EDITION_PALETTES[edition];
  const pad = 54;
  const left = 112;
  const contentW = width - left * 2;

  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = pal.surface;
  ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2);

  ctx.strokeStyle = pal.borderOuter;
  ctx.lineWidth = 2;
  ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2);
  ctx.strokeStyle = pal.borderInner;
  ctx.lineWidth = 1;
  ctx.strokeRect(pad + 12, pad + 12, width - (pad + 12) * 2, height - (pad + 12) * 2);

  if (edition === "vermilion") {
    ctx.fillStyle = pal.seal;
    ctx.fillRect(pad, pad, width - pad * 2, 10);
  }
  drawArmillaryWatermark(ctx, width - 210, 290, 210, pal.watermark);

  let y = 148;
  ctx.fillStyle = pal.accent;
  ctx.font = `600 22px ${FONT_MONO}`;
  ctx.fillText(headerLeft, left, y);

  ctx.fillStyle = pal.inkMuted;
  ctx.font = `500 21px ${FONT_MONO}`;
  const rightW = ctx.measureText(headerRight).width;
  ctx.fillText(headerRight, width - left - rightW, y);

  y += 34;
  ctx.strokeStyle = pal.borderInner;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(left, y);
  ctx.lineTo(width - left, y);
  ctx.stroke();

  return { canvas, ctx, pal, width, height, left, contentW, y };
}

function drawPosterColophon(
  ctx: CanvasRenderingContext2D,
  pal: EditionPalette,
  width: number,
  height: number,
  left: number,
  options?: { customSealText?: string; hideWatermark?: boolean },
) {
  const footY = height - 154;
  ctx.strokeStyle = pal.borderInner;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(left, footY - 40);
  ctx.lineTo(width - left, footY - 40);
  ctx.stroke();

  const customSeal = (options?.customSealText || "").trim().slice(0, 6);
  const hideWatermark = Boolean(options?.hideWatermark);

  ctx.fillStyle = pal.ink;
  ctx.font = `600 28px ${FONT_SERIF}`;
  ctx.fillText(hideWatermark && customSeal ? `${customSeal} · 典藏手卷` : "玄语 · 以星为镜，知时而行", left, footY + 14);

  if (!hideWatermark) {
    ctx.fillStyle = pal.inkMuted;
    ctx.font = `400 20px ${FONT_MONO}`;
    ctx.fillText(POSTER_COLOPHON_SUBTITLE, left, footY + 48);
  }

  const sealSize = 76;
  const sealX = width - left - sealSize;
  const sealY = footY - 20;
  ctx.fillStyle = pal.seal;
  ctx.fillRect(sealX, sealY, sealSize, sealSize);
  ctx.strokeStyle = pal.sealText;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(sealX + 5, sealY + 5, sealSize - 10, sealSize - 10);

  const sealChars = Array.from(customSeal || "玄语灵枢");
  const topLine = sealChars.slice(0, Math.ceil(sealChars.length / 2)).join("");
  const bottomLine = sealChars.slice(Math.ceil(sealChars.length / 2)).join("");
  const fontSize = sealChars.length >= 5 ? 18 : 24;

  ctx.fillStyle = pal.sealText;
  ctx.font = `600 ${fontSize}px ${FONT_SERIF}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (bottomLine) {
    ctx.fillText(topLine, sealX + sealSize / 2, sealY + sealSize * 0.34);
    ctx.fillText(bottomLine, sealX + sealSize / 2, sealY + sealSize * 0.68);
  } else {
    ctx.fillText(topLine, sealX + sealSize / 2, sealY + sealSize * 0.5);
  }
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
}

function triggerPngDownload(dataUrl: string, fileName: string) {
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Pure client-side 2x high-DPI PNG generator for the MingShu Codex Collector Poster.
 */
export function renderMingShuPosterDataUrl(spec: PosterRenderSpec): string {
  const { canvas, ctx, pal, width, height, left, contentW, y: startY } = beginPosterCanvas(
    spec.edition,
    "玄语 · 典藏命书",
    `${spec.solarTermLabel} · ${spec.dateLabel}`,
  );
  let y = startY + 66;

  ctx.fillStyle = pal.ink;
  ctx.font = `600 44px ${FONT_SERIF}`;
  ctx.fillText(spec.chartName || "命主", left, y);

  y += 40;
  ctx.fillStyle = pal.inkMuted;
  ctx.font = `400 23px ${FONT_MONO}`;
  ctx.fillText(spec.zodiacText || "本命星盘坐标", left, y);

  if (spec.userPrompt) {
    y += 52;
    ctx.fillStyle = pal.inkMuted;
    ctx.font = `500 22px ${FONT_SANS}`;
    for (const line of wrapCjkLines(ctx, `探问：${spec.userPrompt}`, contentW, 2)) {
      ctx.fillText(line, left, y);
      y += 34;
    }
  } else {
    y += 30;
  }

  y += 34;
  ctx.font = `500 38px ${FONT_SERIF}`;
  const quoteLines = wrapCjkLines(ctx, spec.coreQuote, contentW - 44, 4);
  const quoteHeight = quoteLines.length * 58 + 26;
  ctx.fillStyle = pal.seal;
  ctx.fillRect(left, y - 34, 5, quoteHeight);
  ctx.fillStyle = pal.ink;
  let qy = y + 8;
  for (const line of quoteLines) {
    ctx.fillText(line, left + 30, qy);
    qy += 58;
  }

  y += quoteHeight + 52;
  ctx.strokeStyle = pal.borderInner;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(left, y);
  ctx.lineTo(width - left, y);
  ctx.stroke();
  for (let tx = left; tx <= width - left; tx += 36) {
    ctx.beginPath();
    ctx.moveTo(tx, y - 4);
    ctx.lineTo(tx, y + 4);
    ctx.stroke();
  }

  y += 58;
  ctx.fillStyle = pal.inkSecondary;
  ctx.font = `400 26px ${FONT_SANS}`;
  for (const line of wrapCjkLines(ctx, spec.excerpt, contentW, 11)) {
    ctx.fillText(line, left, y);
    y += 44;
  }

  drawPosterColophon(ctx, pal, width, height, left, {
    customSealText: spec.customSealText,
    hideWatermark: spec.hideWatermark,
  });
  return canvas.toDataURL("image/png");
}

export function downloadMingShuPosterPng(spec: PosterRenderSpec, now: Date = new Date()): void {
  const safeName = (spec.chartName || "xuanyu").replace(/[^\w\u4e00-\u9fa5-]+/g, "_");
  triggerPngDownload(renderMingShuPosterDataUrl(spec), `xuanyu-mingshu-${safeName}-${formatLocalDateStamp(now)}.png`);
}

/**
 * Capture the largest visible SVG or Canvas inside the active chart stage
 * so live charts (Astro wheel, BaZi, ZiWei, Qimen, Tarot, etc.) can be framed into a PNG card.
 */
export async function captureActiveChartElement(root?: ParentNode | null): Promise<HTMLImageElement | HTMLCanvasElement | null> {
  if (typeof document === "undefined") return null;
  const scope: ParentNode =
    root ??
    document.querySelector(".result-structured-stage, .qizheng-fullscreen-card, .vedic-fullscreen-card, .tarot-fullscreen-card, main") ??
    document;

  const canvases = Array.from(scope.querySelectorAll("canvas")).filter((el) => el.width >= 120 && el.height >= 120);
  if (canvases.length > 0) {
    canvases.sort((a, b) => b.width * b.height - a.width * a.height);
    return canvases[0];
  }

  const svgs = Array.from(scope.querySelectorAll("svg")).filter((el) => {
    const rect = el.getBoundingClientRect();
    return (rect.width >= 160 && rect.height >= 160) || Boolean(el.getAttribute("viewBox") && el.children.length > 3);
  });
  if (svgs.length === 0) return null;

  svgs.sort((a, b) => {
    const ra = a.getBoundingClientRect();
    const rb = b.getBoundingClientRect();
    return rb.width * rb.height - ra.width * ra.height;
  });

  const target = svgs[0];
  try {
    const clone = target.cloneNode(true) as SVGSVGElement;
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    const rect = target.getBoundingClientRect();
    if (!clone.getAttribute("width") && rect.width > 0) clone.setAttribute("width", String(Math.round(rect.width)));
    if (!clone.getAttribute("height") && rect.height > 0) clone.setAttribute("height", String(Math.round(rect.height)));
    const svgBlob = new Blob([new XMLSerializer().serializeToString(clone)], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(svgBlob);
    try {
      return await new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error("SVG render failed"));
        image.src = url;
      });
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    return null;
  }
}

export function renderLiveChartPosterDataUrl(spec: LiveChartPosterSpec): string {
  const metaRight = [spec.solarTermLabel, spec.dateLabel || formatLocalDateStamp()].filter(Boolean).join(" · ");
  const { canvas, ctx, pal, width, height, left, contentW, y: startY } = beginPosterCanvas(
    spec.edition,
    `玄语 · ${spec.techniqueLabel}`,
    metaRight,
  );
  let y = startY + 62;

  ctx.fillStyle = pal.ink;
  ctx.font = `600 42px ${FONT_SERIF}`;
  ctx.fillText(spec.title || "命盘图谱", left, y);

  if (spec.subtitle) {
    y += 38;
    ctx.fillStyle = pal.inkMuted;
    ctx.font = `400 22px ${FONT_SANS}`;
    ctx.fillText(spec.subtitle.slice(0, 48), left, y);
  }

  y += 36;
  const boxH = spec.chartImage ? 620 : 280;
  ctx.fillStyle = pal.bg;
  ctx.fillRect(left, y, contentW, boxH);
  ctx.strokeStyle = pal.borderInner;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(left, y, contentW, boxH);

  if (spec.chartImage) {
    const imgW = "naturalWidth" in spec.chartImage ? spec.chartImage.naturalWidth || 600 : ("width" in spec.chartImage ? Number(spec.chartImage.width) || 600 : 600);
    const imgH = "naturalHeight" in spec.chartImage ? spec.chartImage.naturalHeight || 600 : ("height" in spec.chartImage ? Number(spec.chartImage.height) || 600 : 600);
    const scale = Math.min((contentW - 48) / imgW, (boxH - 48) / imgH);
    const drawW = imgW * scale;
    const drawH = imgH * scale;
    ctx.drawImage(spec.chartImage, left + (contentW - drawW) / 2, y + (boxH - drawH) / 2, drawW, drawH);
  } else {
    ctx.fillStyle = pal.inkSecondary;
    ctx.font = `500 25px ${FONT_SERIF}`;
    const fallbackLines = (spec.summaryLines?.length ? spec.summaryLines : spec.metaLines ?? ["当前盘面参数已就绪"]).slice(0, 5);
    let ly = y + 58;
    for (const line of fallbackLines) {
      for (const wl of wrapCjkLines(ctx, line, contentW - 56, 2)) {
        ctx.fillText(wl, left + 28, ly);
        ly += 42;
      }
    }
  }

  y += boxH + 46;
  const detailLines = [...(spec.metaLines ?? []), ...(spec.chartImage ? (spec.summaryLines ?? []) : [])].filter(Boolean);
  ctx.fillStyle = pal.inkSecondary;
  ctx.font = `400 23px ${FONT_SANS}`;
  const footY = height - 154;
  for (const line of detailLines) {
    if (y > footY - 80) break;
    for (const wl of wrapCjkLines(ctx, line, contentW, 2)) {
      if (y > footY - 80) break;
      ctx.fillText(wl, left, y);
      y += 38;
    }
  }

  drawPosterColophon(ctx, pal, width, height, left, {
    customSealText: spec.customSealText,
    hideWatermark: spec.hideWatermark,
  });
  return canvas.toDataURL("image/png");
}

export function downloadLiveChartPosterPng(spec: LiveChartPosterSpec, now: Date = new Date()): void {
  const safeName = (spec.title || spec.techniqueLabel || "xuanyu").replace(/[^\w\u4e00-\u9fa5-]+/g, "_");
  triggerPngDownload(renderLiveChartPosterDataUrl(spec), `xuanyu-chart-${safeName}-${formatLocalDateStamp(now)}.png`);
}
