// Column order and cell formatting follow v3.14 MundaneCycleTables.js.
import type { ResultColumn } from "../../components/ui/table";
import {
  mundaneLon,
  mundanePointName,
  mundaneSignName,
  RELATION_NAMES,
  THOUSANDS_COLUMN_NOTES,
  WORLD_YEAR_COLUMN_NOTES,
  WEATHER_ANGLE_NAMES,
  WEATHER_CONDITION_NAMES,
  weatherStarText,
} from "../../platform/mundane/mundaneCycleText";

type WeatherLord = { planet?: unknown; sign?: unknown; phaseName?: string; conditions?: string[] };
type WeatherSeason = { point?: number };

const str = (v: unknown) => (v == null ? "" : String(v));
const dateOnly = (v: unknown) => String(v || "-").trim().split(" ")[0];
const date: ResultColumn = { key: "date", title: "日期", render: dateOnly };
const lon: ResultColumn = { key: "lon", title: "位置", render: mundaneLon };
const sign: ResultColumn = { key: "sign", title: "座", render: mundaneSignName };
const planet = (key: string, title: string): ResultColumn => ({ key, title, render: mundanePointName });
const fixed = (key: string, title: string, places: number): ResultColumn => ({
  key,
  title,
  numeric: true,
  render: (v) => Number(v).toFixed(places),
});
const noted = (columns: ResultColumn[], notes: Record<string, string>) =>
  columns.map((c) => ({ ...c, note: notes[c.key] }));
const stamp = (v: unknown) => {
  const m = /^\s*(-?\d{1,6}-\d{1,2}-\d{1,2})[ T](\d{1,2}:\d{2})/.exec(String(v || ""));
  return m ? [m[1], m[2]] : [String(v || "-"), ""];
};

const weather: ResultColumn[] = [
  {
    key: "date",
    title: "朔望",
    render: (v, r) => {
      const season = r.season as WeatherSeason | null | undefined;
      return (
        <div>
          <span className="native-weather-date">{stamp(v)[0]}</span>
          <div className="native-sky-star">
            {stamp(v)[1]} {r.kind === "new" ? "朔" : `望 · 取${mundanePointName(r.luminary)}`}
          </div>
          {season && (
            <div className="native-table-accent native-sky-star">
              季节朔望
              <br />
              (入{mundaneSignName(Math.round(Number(season.point ?? 0) / 30))}前)
            </div>
          )}
        </div>
      );
    },
  },
  {
    key: "lon",
    title: "关键度数 · 主星",
    render: (v, r) => {
      const lord = (r.lord ?? {}) as WeatherLord;
      return (
        <div>
          {mundaneLon(v)}
          <div>
            <span className="native-table-accent">{mundanePointName(lord.planet)}</span> {mundaneSignName(lord.sign)}
          </div>
        </div>
      );
    },
  },
  {
    key: "conds",
    title: "十六相 · 条件",
    render: (_, r) => {
      const lord = (r.lord ?? {}) as WeatherLord;
      const conds = Array.isArray(lord.conditions) ? lord.conditions : [];
      return (
        <div>
          {lord.phaseName}
          <div className="native-sky-star">
            {conds
              .filter((c) => c !== "SIGN")
              .map((c) => (WEATHER_CONDITION_NAMES as Record<string, string>)[c] || c)
              .join("、") || "—"}
          </div>
        </div>
      );
    },
  },
  {
    key: "angle",
    title: "后随角 · 亮星",
    render: (v, r) => {
      const stars = Array.isArray(r.stars) ? r.stars : [];
      const angleKey = str(v);
      return (
        <div>
          {(WEATHER_ANGLE_NAMES as Record<string, string>)[angleKey] || angleKey} · 座主 {mundanePointName(r.angleRuler)}
          <div className="native-sky-star">{stars.length ? weatherStarText(stars) : "1.6° 内无亮星"}</div>
        </div>
      );
    },
  },
];

export const MUNDANE_CYCLE_COLUMNS: Record<string, ResultColumn[]> = {
  conjunctions: [
    date,
    lon,
    { key: "shift", title: "换组", render: (v) => (v ? <span className="native-table-accent">换</span> : "") },
    { key: "repeat", title: "三重", render: (v) => (v ? "是" : "") },
  ],
  meanConjunctions: [{ key: "id", title: "序", numeric: true }, date, lon],
  turns: [date, sign, planet("lord", "主")],
  firdaria: [
    date,
    { key: "lord", title: "主", render: (v, r) => (v ? mundanePointName(v) : mundaneSignName(r.sign)) },
    { key: "years", title: "年", numeric: true },
  ],
  profections: [date, sign],
  thousands: noted(
    [
      { key: "year", title: "年" },
      planet("thousandLord", "千年主"),
      planet("turnLord", "转主"),
      planet("quarterLord", "季摄"),
      { key: "quarterYear", title: "季内年", numeric: true },
      fixed("division", "分度", 1),
      fixed("turn", "转位", 0),
    ],
    THOUSANDS_COLUMN_NOTES,
  ),
  worldYears: noted(
    [
      { key: "year", title: "年" },
      { key: "worldYear", title: "世界年" },
      planet("governor", "世主"),
      planet("governorNine", "九主"),
      planet("firdariaLord", "法达"),
      planet("firdariaMiddle", "中"),
      planet("firdariaLesser", "小"),
      planet("quarterLord", "季摄"),
      { key: "greatYear", title: "大年", numeric: true },
      fixed("dirYear", "年向", 0),
      fixed("profYear", "年限", 0),
      fixed("trepidation", "颤动", 2),
      fixed("dirMillennium", "千向", 2),
      fixed("dirCentury", "百向", 2),
      fixed("dirDecade", "十向", 2),
      fixed("profMillennium", "千限", 2),
      fixed("profCentury", "百限", 2),
      fixed("profDecade", "十限", 0),
      fixed("firdariaLon", "法达度", 2),
      fixed("firdariaBig", "大度", 2),
    ],
    WORLD_YEAR_COLUMN_NOTES,
  ),
  dawr: [{ key: "year", title: "年" }, sign, planet("lord", "年主"), planet("quarterLord", "四分主"), lon],
  era: [
    { key: "year", title: "年" },
    { key: "asc", title: "上升", render: mundaneLon },
    { key: "turn", title: "换组", render: mundaneLon },
    { key: "conj", title: "大合", render: mundaneLon },
    { key: "flood", title: "洪水", render: mundaneLon },
  ],
  parts: [{ key: "formula", title: "式" }, lon],
  weather,
  lunations: [
    { key: "relative", title: "轮", numeric: true, render: (v) => (Number(v) > 0 ? `+${str(v)}` : str(v)) },
    { key: "new", title: "朔" },
    { key: "firstQuarter", title: "上弦" },
    { key: "full", title: "望" },
    { key: "lastQuarter", title: "下弦" },
    { key: "sunLon", title: "朔时太阳", render: mundaneLon },
    { key: "gap", title: "距上轮", numeric: true, render: (v) => (v ? `${Number(v).toFixed(2)} 日` : "") },
  ],
  directions: [
    date,
    planet("promissor", "迫星"),
    {
      key: "aspect",
      title: "相位",
      numeric: true,
      render: (v, r) => `${str(v)}°${({ S: " 左", D: " 右" } as Record<string, string>)[str(r.side)] || ""}`,
    },
    planet("significator", "应星"),
    fixed("arc", "弧", 2),
    fixed("days", "日", 1),
    { key: "converse", title: "向", render: (v) => (v ? "逆" : "顺") },
  ],
  revolution: [
    planet("planet", "星"),
    lon,
    { key: "north", title: "黄纬", render: (v) => (v ? "北" : "南") },
    { key: "retrograde", title: "逆", render: (v) => (v ? "是" : "") },
    { key: "relation", title: "对日", render: (v) => (RELATION_NAMES as Record<string, string>)[str(v)] || "" },
  ],
};
