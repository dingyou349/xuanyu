import { AstroMsgCN } from "../astroClassical/astroText.js";
export const pointName = (id:string|null|undefined) => id ? AstroMsgCN[id] || id : "—";
export const numericText = (value:number,digits=2) => Number.isFinite(value) ? value.toFixed(digits) : "—";
export const normalizeLongitude = (value:number) => ((value % 360)+360)%360;
export const SIGN_IDS = ["Aries","Taurus","Gemini","Cancer","Leo","Virgo","Libra","Scorpio","Sagittarius","Capricorn","Aquarius","Pisces"] as const;
const SIGN_NAMES = ["白羊","金牛","双子","巨蟹","狮子","处女","天秤","天蝎","射手","摩羯","水瓶","双鱼"];
export function degreeMinute(value:number) {
  if (!Number.isFinite(value)) return "—";
  const minutes = Math.round(Math.abs(value)*60);
  return `${value < 0 ? "−" : ""}${Math.floor(minutes/60)}°${String(minutes%60).padStart(2,"0")}′`;
}
export function longitudeText(value:number) {
  if (!Number.isFinite(value)) return "—";
  const minutes = Math.round(normalizeLongitude(value)*60) % 21600;
  return `${SIGN_NAMES[Math.floor(minutes/1800)]} ${Math.floor(minutes%1800/60)}°${String(minutes%60).padStart(2,"0")}′`;
}
export function auxTableHighlightProps<T = unknown>(
  highlight: {
    selectedId?: string | null;
    hoveredId?: string | null;
    toggleSelect?: (id: string) => void;
    hover?: (id: string | null) => void;
    onSelect?: (id: string) => void;
    onHover?: (id: string | null) => void;
  },
  getKey: (row: T) => string = (row) => {
    if (row && typeof row === "object" && "id" in row) {
      const id = (row as { id?: unknown }).id;
      return typeof id === "string" ? id : String(id ?? "");
    }
    return "";
  },
) {
  const onSelect = highlight.toggleSelect ?? highlight.onSelect;
  const onHover = highlight.hover ?? highlight.onHover;
  return {
    getRowKey: getKey,
    getHighlightKey: getKey,
    selectedKey: highlight.selectedId,
    hoveredKey: highlight.hoveredId,
    onSelectRow: onSelect ? (_r: unknown, key: string | null) => { if (key) onSelect(key); } : undefined,
    onHoverRow: onHover ? (_r: unknown, key: string | null) => onHover(key) : undefined,
  };
}
