export type ReadingPosterTheme = "paper" | "ink";

export interface ReadingPosterInput {
  theme: ReadingPosterTheme;
  query: string;
  markdown: string;
  techniqueLabels: readonly string[];
  subjectLabel?: string;
  hidePrivacy: boolean;
  dateLabel?: string;
}

interface Palette {
  bg: string;
  cardBg: string;
  border: string;
  title: string;
  body: string;
  muted: string;
  accent: string;
  accentBg: string;
  sealBg: string;
  sealText: string;
}

const PALETTES: Record<ReadingPosterTheme, Palette> = {
  paper: {
    bg: "#F3EDE2",
    cardBg: "#FAF6EE",
    border: "#DDD2BF",
    title: "#1E2320",
    body: "#2B312D",
    muted: "#706A5E",
    accent: "#2A6B62",
    accentBg: "rgba(42, 107, 98, 0.10)",
    sealBg: "#B33A2E",
    sealText: "#FAF6EE",
  },
  ink: {
    bg: "#121519",
    cardBg: "#1A1E24",
    border: "#2D333D",
    title: "#F1ECE2",
    body: "#DCD6C9",
    muted: "#959CA8",
    accent: "#D1AE6E",
    accentBg: "rgba(209, 174, 110, 0.14)",
    sealBg: "#C44D3F",
    sealText: "#FAF6EE",
  },
};

function stripMarkdownForPoster(raw: string): string[] {
  const cleaned = raw
    .replace(/```[\s\S]*?```/g, "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "【")
    .replace(/[*_~`]+/g, "")
    .replace(/\r\n/g, "\n");

  const rawLines = cleaned
    .split(/\n+/)
    .map((line) => {
      const t = line.trim();
      if (!t) return "";
      if (t.startsWith("【") && !t.includes("】")) return `${t}】`;
      return t.replace(/^[-•]\s+/, "· ");
    })
    .filter(Boolean);

  return rawLines.slice(0, 18);
}

function wrapTextLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  let current = "";
  for (const ch of Array.from(text)) {
    const candidate = current + ch;
    if (ctx.measureText(candidate).width > maxWidth && current) {
      lines.push(current);
      current = ch;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Pure frontend Retina Canvas generator for Xuanyu oriental aesthetic reading cards.
 * Supports 宣纸 (paper) and 松墨 (ink) themes with privacy-safe subject masking.
 */
export function renderReadingPosterCanvas(input: ReadingPosterInput): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  const palette = PALETTES[input.theme];
  const logicalWidth = 420;
  const scale = 2;
  const outerPad = 20;
  const cardX = outerPad;
  const cardW = logicalWidth - outerPad * 2;
  const innerPad = 24;
  const textMaxW = cardW - innerPad * 2;

  const measureCanvas = document.createElement("canvas");
  const mctx = measureCanvas.getContext("2d");
  if (!mctx) return null;

  const fontSerif = '"LXGW WenKai", "Songti SC", "Noto Serif SC", Georgia, serif';
  const fontSans = '-apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif';

  mctx.font = `600 17px ${fontSerif}`;
  const queryLines = wrapTextLines(mctx, input.query.trim() || "灵枢多维合参解读", textMaxW - 18).slice(0, 4);

  mctx.font = `400 14.5px ${fontSerif}`;
  const paragraphs = stripMarkdownForPoster(input.markdown);
  const wrappedBlocks: string[][] = [];
  let totalBodyLines = 0;
  const MAX_BODY_LINES = 34;

  for (const p of paragraphs) {
    if (totalBodyLines >= MAX_BODY_LINES) break;
    const wrapped = wrapTextLines(mctx, p, textMaxW);
    const remaining = MAX_BODY_LINES - totalBodyLines;
    const clipped = wrapped.slice(0, remaining);
    if (wrapped.length > remaining && clipped.length > 0) {
      clipped[clipped.length - 1] = `${clipped[clipped.length - 1].slice(0, -1)}…`;
    }
    wrappedBlocks.push(clipped);
    totalBodyLines += clipped.length;
  }

  const techs = input.techniqueLabels.slice(0, 5);
  const headerH = 56;
  const queryH = queryLines.length * 25 + 24;
  const techRowH = techs.length > 0 ? 34 : 0;
  const bodyH = totalBodyLines * 24.5 + Math.max(0, wrappedBlocks.length - 1) * 10;
  const footerH = 58;
  const cardH = innerPad + headerH + queryH + techRowH + bodyH + footerH + innerPad;
  const logicalHeight = Math.max(380, Math.round(cardH + outerPad * 2));

  const canvas = document.createElement("canvas");
  canvas.width = logicalWidth * scale;
  canvas.height = logicalHeight * scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.scale(scale, scale);

  // Outer canvas backdrop
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, logicalWidth, logicalHeight);

  // Inner card surface
  drawRoundedRect(ctx, cardX, outerPad, cardW, logicalHeight - outerPad * 2, 18);
  ctx.fillStyle = palette.cardBg;
  ctx.fill();
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1;
  ctx.stroke();

  let y = outerPad + innerPad;
  const x = cardX + innerPad;

  // Header brand + seal
  ctx.fillStyle = palette.title;
  ctx.font = `600 16px ${fontSerif}`;
  ctx.fillText("玄语 · 观星识己", x, y + 16);

  const metaText = input.hidePrivacy
    ? "命主隐名 · 五维实算"
    : `${input.subjectLabel || "我的命盘"} · 实算解读`;
  ctx.fillStyle = palette.muted;
  ctx.font = `400 11.5px ${fontSans}`;
  ctx.fillText(metaText, x, y + 36);

  // Vermilion oriental seal
  const sealSize = 30;
  const sealX = cardX + cardW - innerPad - sealSize;
  drawRoundedRect(ctx, sealX, y + 2, sealSize, sealSize, 6);
  ctx.fillStyle = palette.sealBg;
  ctx.fill();
  ctx.fillStyle = palette.sealText;
  ctx.font = `600 11px ${fontSerif}`;
  ctx.textAlign = "center";
  ctx.fillText("灵枢", sealX + sealSize / 2, y + 21);
  ctx.textAlign = "start";

  y += headerH;

  // Hairline divider
  ctx.strokeStyle = palette.border;
  ctx.beginPath();
  ctx.moveTo(x, y - 6);
  ctx.lineTo(x + textMaxW, y - 6);
  ctx.stroke();

  // Question callout bar
  const qBoxH = queryLines.length * 25 + 16;
  drawRoundedRect(ctx, x, y + 2, textMaxW, qBoxH, 10);
  ctx.fillStyle = palette.accentBg;
  ctx.fill();

  ctx.fillStyle = palette.accent;
  drawRoundedRect(ctx, x, y + 2, 3.5, qBoxH, 2);
  ctx.fill();

  ctx.fillStyle = palette.title;
  ctx.font = `600 16px ${fontSerif}`;
  queryLines.forEach((line, i) => {
    ctx.fillText(line, x + 13, y + 24 + i * 25);
  });
  y += queryH + 6;

  // Technique pills
  if (techs.length > 0) {
    ctx.font = `500 11px ${fontSans}`;
    let px = x;
    for (const label of techs) {
      const tw = ctx.measureText(label).width;
      const pw = tw + 14;
      if (px + pw > x + textMaxW) break;
      drawRoundedRect(ctx, px, y, pw, 22, 11);
      ctx.fillStyle = palette.accentBg;
      ctx.fill();
      ctx.fillStyle = palette.accent;
      ctx.fillText(label, px + 7, y + 15);
      px += pw + 6;
    }
    y += techRowH;
  }

  // Main editorial prose
  ctx.font = `400 14.5px ${fontSerif}`;
  for (const block of wrappedBlocks) {
    const isHeading = block[0]?.startsWith("【");
    ctx.fillStyle = isHeading ? palette.title : palette.body;
    ctx.font = isHeading ? `600 14.5px ${fontSerif}` : `400 14.5px ${fontSerif}`;
    for (const line of block) {
      ctx.fillText(line, x, y + 16);
      y += 24.5;
    }
    y += 10;
  }

  // Colophon footer
  const footY = logicalHeight - outerPad - innerPad - 6;
  ctx.strokeStyle = palette.border;
  ctx.beginPath();
  ctx.moveTo(x, footY - 22);
  ctx.lineTo(x + textMaxW, footY - 22);
  ctx.stroke();

  ctx.fillStyle = palette.muted;
  ctx.font = `400 11px ${fontSans}`;
  ctx.fillText("玄语多维术数推演 · 仅供自我觉察与参考", x, footY);
  const stamp = input.dateLabel || new Date().toISOString().slice(0, 10);
  ctx.textAlign = "right";
  ctx.fillText(stamp, x + textMaxW, footY);
  ctx.textAlign = "start";

  return canvas;
}
