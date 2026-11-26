import type { MarkerItem } from "./luopanConstants";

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
