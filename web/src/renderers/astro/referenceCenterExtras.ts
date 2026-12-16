import { AstroMsgCN } from "./astroClassicalBridge";
import { asArray, asRecord } from "./astroTypes";

export type CenterExtra = { key: "hours" | "ramc"; text: string };

/** Reference single-wheel center lines. Double wheels deliberately omit them. */
export function referenceCenterExtras(
  chart: unknown,
  params: unknown,
  showHours: boolean,
  showRamc: boolean,
): CenterExtra[] {
  const chartRec = asRecord(chart);
  const paramsRec = asRecord(params);
  const lines: CenterExtra[] = [];
  if (showHours && (chartRec.timerStar || chartRec.dayerStar)) {
    const name = (id: unknown) => {
      const key = typeof id === "string" ? id : "";
      return (key && AstroMsgCN[key]) || key || "—";
    };
    lines.push({
      key: "hours",
      text: `时主 ${name(chartRec.timerStar)} · 日主 ${name(chartRec.dayerStar)}`,
    });
  }
  if (showRamc) {
    const zodiac = String(paramsRec.zodiacal ?? "");
    if (zodiac !== "Sidereal" && zodiac !== "1") {
      const houseEntry = asArray(chartRec.houses).find((h) => asRecord(h).id === "House10");
      const house = asRecord(houseEntry);
      let ra = house.ra != null && Number.isFinite(Number(house.ra)) ? Number(house.ra) : NaN;
      if (!Number.isFinite(ra)) {
        const mcEntry = asArray(chartRec.objects).find((o) => asRecord(o).id === "MC");
        const mc = asRecord(mcEntry);
        const lon = mc.lon != null ? Number(mc.lon) : NaN;
        if (Number.isFinite(lon)) {
          const rad = Math.PI / 180;
          ra = Math.atan2(Math.sin(lon * rad) * Math.cos(23.4367 * rad), Math.cos(lon * rad)) / rad;
        }
      }
      if (Number.isFinite(ra)) {
        ra = ((ra % 360) + 360) % 360;
        let degrees = Math.floor(ra);
        let minutes = Math.round((ra - degrees) * 60);
        if (minutes === 60) {
          degrees = (degrees + 1) % 360;
          minutes = 0;
        }
        lines.push({ key: "ramc", text: `RAMC ${degrees}˚${String(minutes).padStart(2, "0")}′` });
      }
    }
  }
  return lines;
}
