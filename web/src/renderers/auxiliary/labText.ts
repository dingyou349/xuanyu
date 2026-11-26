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
