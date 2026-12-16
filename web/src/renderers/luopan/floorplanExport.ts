import { calculatePalaceDirection, type MarkerItem } from "./luopanConstants";

const SVG_NS = "http://www.w3.org/2000/svg";
const MARKER_COLOR: Record<MarkerItem["status"], string> = {
  qi: "#b42318",
  shui: "#075985",
  neutral: "#765900",
};

/** Keep exported geometry self-contained: screen badges live outside the SVG. */
export function serializeFloorPlan(svg: SVGSVGElement, markers: MarkerItem[]): string {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  const style = getComputedStyle(svg);
  for (const [name, fallback] of [
    ["--bg-canvas", "#f6f2e9"],
    ["--border-gold", "#8a6524"],
    ["--gold-light", "#8a6524"],
  ] as const) {
    copy.style.setProperty(name, style.getPropertyValue(name).trim() || fallback);
  }

  const layer = svg.ownerDocument.createElementNS(SVG_NS, "g");
  layer.setAttribute("aria-label", "标记方位");
  for (const marker of markers) {
    const color = MARKER_COLOR[marker.status] ?? MARKER_COLOR.neutral;
    const width = Math.min(150, Math.max(50, Array.from(marker.type).length * 10 + 12));
    const left = Math.max(0, Math.min(340 - width, marker.x + 8));
    const top = Math.max(0, Math.min(322, marker.y - 9));
    const circle = svg.ownerDocument.createElementNS(SVG_NS, "circle");
    circle.setAttribute("cx", String(marker.x));
    circle.setAttribute("cy", String(marker.y));
    circle.setAttribute("r", "5");
    circle.setAttribute("fill", color);
    circle.setAttribute("stroke", "white");
    circle.setAttribute("stroke-width", "1.5");
    const labelBox = svg.ownerDocument.createElementNS(SVG_NS, "rect");
    labelBox.setAttribute("x", String(left));
    labelBox.setAttribute("y", String(top));
    labelBox.setAttribute("width", String(width));
    labelBox.setAttribute("height", "18");
    labelBox.setAttribute("rx", "4");
    labelBox.setAttribute("fill", color);
    const label = svg.ownerDocument.createElementNS(SVG_NS, "text");
    label.setAttribute("x", String(left + 6));
    label.setAttribute("y", String(top + 12));
    label.setAttribute("fill", "white");
    label.setAttribute("font-size", "10");
    label.textContent = marker.type;
    const description = svg.ownerDocument.createElementNS(SVG_NS, "title");
    description.textContent = `${marker.type} · ${marker.direction}（坐标 ${marker.x},${marker.y}）`;
    layer.append(description, circle, labelBox, label);
  }
  copy.appendChild(layer);
  return new XMLSerializer().serializeToString(copy);
}

export function resolveExportThemeBackground(): string {
  if (typeof window === "undefined" || typeof document === "undefined") return "#181512";
  const styles = window.getComputedStyle(document.documentElement);
  const surface = styles.getPropertyValue("--xy-surface").trim() || styles.getPropertyValue("--xy-bg").trim();
  if (surface) return surface;
  return document.documentElement.dataset.theme === "paper" ? "#FCF9F2" : "#181512";
}

export function buildFloorplanMarker(
  id: string,
  markerKind: string,
  x: number,
  y: number,
  center: number,
  isDoor = false,
): MarkerItem {
  const typeLabel = isDoor
    ? "入户门 (气)"
    : markerKind === "door_qi"
      ? "入户门 (气)"
      : markerKind === "bedroom"
        ? "主卧 (纳气)"
        : markerKind === "kitchen"
          ? "厨房 (火位)"
          : markerKind === "toilet"
            ? "卫生间 (水位)"
            : markerKind === "balcony"
              ? "阳台 (纳气口)"
              : "客厅 (聚气)";
  const calc = calculatePalaceDirection(x, y, center, center);
  const isShui = markerKind === "toilet" || (!isDoor && calc.status === "shui");
  const isQi = isDoor || markerKind === "door_qi" || markerKind === "bedroom" || calc.status === "qi";
  return {
    id,
    type: typeLabel,
    x,
    y,
    direction: `${calc.dir} ${calc.palace}`,
    status: isShui ? "shui" : isQi ? "qi" : "neutral",
  };
}

export function exportFloorPlanPng(
  svg: SVGSVGElement,
  markers: MarkerItem[],
  onResult: (msg: { text: string; tone: "success" | "danger" }) => void,
): void {
  try {
    const svgData = serializeFloorPlan(svg, markers);
    const svgBlob = new Blob([svgData], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 680;
      canvas.height = 680;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = resolveExportThemeBackground();
        ctx.fillRect(0, 0, 680, 680);
        ctx.drawImage(img, 0, 0, 680, 680);
        const pngUrl = canvas.toDataURL("image/png");
        const a = document.createElement("a");
        a.download = `fengshui-plan-${Date.now()}.png`;
        a.href = pngUrl;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        onResult({ text: "PNG 标注图已导出。", tone: "success" });
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      onResult({ text: "PNG 导出失败，请稍后重试。", tone: "danger" });
    };
    img.src = url;
  } catch {
    onResult({ text: "PNG 导出异常，请检查浏览器下载权限。", tone: "danger" });
  }
}

export function exportFloorPlanSvg(
  svg: SVGSVGElement,
  markers: MarkerItem[],
  onResult: (msg: { text: string; tone: "success" | "danger" }) => void,
): void {
  try {
    const svgData = serializeFloorPlan(svg, markers);
    const svgBlob = new Blob([svgData], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(svgBlob);
    const a = document.createElement("a");
    a.download = `fengshui-plan-${Date.now()}.svg`;
    a.href = url;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onResult({ text: "SVG 标注图已导出。", tone: "success" });
  } catch {
    onResult({ text: "SVG 导出异常，请检查浏览器下载权限。", tone: "danger" });
  }
}
