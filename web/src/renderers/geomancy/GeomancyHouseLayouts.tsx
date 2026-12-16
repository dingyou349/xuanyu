import { Button } from "@/components/ui/button";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { object } from "../../utils/resultValue";
import { GeoMancyFigureMarks } from "./GeomancyFigureMarks";
import { getZodiacSign } from "../astro/astroConstants";
import { ZodiacGlyph } from "../astro/ZodiacGlyph";
import { GeoMancyHouseDataTable, PLANETS, planetLabel, readGeoMancyHouseData, textValue, type GeoMancyHouse, type GeoMancyHouseData } from "./GeomancyHouseData";

export type GeoMancyHouseLayout = "square" | "north" | "medieval";
const SLOTS = [
  [1, 0, 1], [2, 0, 2], [3, 0, 3], [3, 1, 4], [3, 2, 5], [3, 3, 6],
  [2, 3, 7], [1, 3, 8], [0, 3, 9], [0, 2, 10], [0, 1, 11], [0, 0, 12],
];
const NORTH: Record<number, string> = {
  1: "50,0 75,25 50,50 25,25", 2: "0,0 50,0 25,25", 3: "0,0 25,25 0,50",
  4: "0,50 25,25 50,50 25,75", 5: "0,50 25,75 0,100", 6: "0,100 25,75 50,100",
  7: "50,100 25,75 50,50 75,75", 8: "50,100 75,75 100,100", 9: "100,100 75,75 100,50",
  10: "100,50 75,75 50,50 75,25", 11: "100,50 75,25 100,0", 12: "100,0 75,25 50,0",
};
const MEDIEVAL: Record<number, string> = {
  1: "0,50 25,25 25,75", 2: "0,100 0,50 25,75", 3: "0,100 25,75 50,100",
  4: "50,100 25,75 75,75", 5: "100,100 50,100 75,75", 6: "100,100 75,75 100,50",
  7: "100,50 75,25 75,75", 8: "100,0 100,50 75,25", 9: "100,0 75,25 50,0",
  10: "50,0 25,25 75,25", 11: "0,0 50,0 25,25", 12: "0,0 25,25 0,50",
};
const TITLES: Record<GeoMancyHouseLayout, string> = { square: "方形宫盘", north: "北印度式方盘", medieval: "中世纪方盘" };
const displayName = (value: unknown) => {
  const f = object(value);
  return textValue(f.displayName) || textValue(f.nameZh) || textValue(f.nameEn) || "—";
};
function Marks({ figure, style }: { figure: unknown; style: string }) {
  const f = object(figure), dots = f.dots;
  if (!Array.isArray(dots) || dots.length !== 4 || !dots.every((v) => v === 0 || v === 1)) return null;
  return <GeoMancyFigureMarks name={displayName(figure)} dots={dots} style={style} decorative />;
}
function Planets({ data, house }: { data: GeoMancyHouseData; house: number }) {
  const names = data.planets.get(house) || [];
  if (!names.length) return null;
  return <span className="xy-geomancy-house-planets" aria-label={`落星：${names.map(planetLabel).join("、")}`} title={names.map(planetLabel).join("、")}>
    {names.map((name) => <span key={name}>{PLANETS[name]?.glyph || name}{"\uFE0E"}</span>)}
  </span>;
}
function Points({ data, house }: { data: GeoMancyHouseData; house: number }) {
  const points = data.points(house);
  return points.length ? <span className="xy-geomancy-house-points" aria-label={points.join("、")} title={points.join("、")}>{points.map((point) => point[0]).join("")}</span> : null;
}
function Center({ reading, rtl, style }: { reading: Record<string, unknown>; rtl: boolean; style: string }) {
  const left = rtl ? ["rightWitness", "右证"] : ["leftWitness", "左证"];
  const right = rtl ? ["leftWitness", "左证"] : ["rightWitness", "右证"];
  const mini = ([key, label]: string[], slot: string) => {
    const value = reading[key];
    return <div className="xy-geomancy-center-mini" data-role={key} data-center-slot={slot}>
      <small>{label}</small><strong>{displayName(value)}</strong><Marks figure={value} style={style} />
    </div>;
  };
  return <div className="xy-geomancy-house-center">
    {mini(left, "top-left")}
    <span className="xy-geomancy-center-asc">{textValue(reading.ascendantSignZh) ? `上升 ${textValue(reading.ascendantSignZh)}` : ""}</span>
    {mini(right, "top-right")}
    {mini(["judge", "判官"], "middle")}
    {Boolean(reading.reconciler) && mini(["reconciler", "调和者"], "bottom")}
  </div>;
}
function HouseContent({ house, data, style, india = false }: { house: GeoMancyHouse; data: GeoMancyHouseData; style: string; india?: boolean }) {
  const fig = object(house.figure), roles = Array.isArray(house.roles) ? house.roles : [];
  const topic = india && textValue(house.bhava) ? textValue(house.bhava) : textValue(house.nameZh) || textValue(house.topicsZh);
  return <>
    <span className="xy-geomancy-house-head"><b>{house.house}</b>{" "}
      {getZodiacSign(textValue(house.sign)) ? <ZodiacGlyph sign={textValue(house.sign)} className="xy-geomancy-house-sign" /> : "—"}
      <small className="xy-geomancy-house-topic">{topic}</small><Points data={data} house={house.house} /></span>
    <Marks figure={fig} style={style} />
    <strong className="xy-geomancy-house-name">{displayName(fig)}</strong>
    {roles.length > 0 && <small className="xy-geomancy-house-roles">{[roles.includes("querent") ? "问者" : "", roles.includes("quesited") ? "所问" : ""].filter(Boolean).join("、")}</small>}
    <Planets data={data} house={house.house} />
  </>;
}
const toneClass = (house: GeoMancyHouse) => {
  const tone = textValue(object(house.figure).tone).toLowerCase();
  const roles = Array.isArray(house.roles) ? house.roles : [];
  return `${roles.length ? " is-significator" : ""}${tone === "good" ? " is-good" : tone === "bad" ? " is-bad" : ""}`;
};
function Square({ reading, data, style, mobileCards = false }: { reading: Record<string, unknown>; data: GeoMancyHouseData; style: string; mobileCards?: boolean }) {
  const byNumber = new Map(data.houses.map((house) => [house.house, house]));
  return <div className={`xy-geomancy-square-grid${mobileCards ? " is-mobile-cards" : ""}`}>
    {SLOTS.map(([row, col, number]) => {
      const house = byNumber.get(number)!;
      return <article key={number} data-house={number} className={`xy-geomancy-square-cell${toneClass(house)}`}
        style={mobileCards ? undefined : { gridRow: row + 1, gridColumn: data.rtl ? 4 - col : col + 1 }}>
        <HouseContent house={house} data={data} style={style} india={reading.profileId === "india_ramal"} />
      </article>;
    })}
    <Center reading={reading} rtl={data.rtl} style={style} />
  </div>;
}
function Poly({ reading, data, style, layout }: { reading: Record<string, unknown>; data: GeoMancyHouseData; style: string; layout: "north" | "medieval" }) {
  const polygons = layout === "north" ? NORTH : MEDIEVAL;
  const mirrored = (points: string) => data.rtl ? points.split(" ").map((point) => {
    const [x, y] = point.split(",").map(Number); return `${100 - x},${y}`;
  }).join(" ") : points;
  const center = (points: string) => {
    const coordinates = points.split(" ").map((point) => point.split(",").map(Number));
    return [coordinates.reduce((sum, pair) => sum + pair[0], 0) / coordinates.length, coordinates.reduce((sum, pair) => sum + pair[1], 0) / coordinates.length];
  };
  return <div className={`xy-geomancy-poly-board is-${layout}`}>
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      {data.houses.map((house) => <polygon key={house.house} data-house={house.house} points={mirrored(polygons[house.house])}
        className={`xy-geomancy-poly-fill${toneClass(house)}`} />)}
      <rect x="0" y="0" width="100" height="100" />
      {layout === "medieval" && <rect x="25" y="25" width="50" height="50" />}
      <polygon points="50,0 100,50 50,100 0,50" />
      {layout === "north" ? <>
        <line x1="0" y1="0" x2="50" y2="50" /><line x1="100" y1="0" x2="50" y2="50" />
        <line x1="0" y1="100" x2="50" y2="50" /><line x1="100" y1="100" x2="50" y2="50" />
      </> : <>
        <line x1="0" y1="0" x2="25" y2="25" /><line x1="100" y1="0" x2="75" y2="25" />
        <line x1="100" y1="100" x2="75" y2="75" /><line x1="0" y1="100" x2="25" y2="75" />
      </>}
    </svg>
    {data.houses.map((house) => {
      const [x, y] = center(mirrored(polygons[house.house]));
      return <div key={house.house} data-house-cell={house.house} className={`xy-geomancy-poly-cell${toneClass(house)}`} style={{ left: `${x}%`, top: `${y}%` }}>
        <HouseContent house={house} data={data} style={style} />
      </div>;
    })}
    {layout === "medieval" && <Center reading={reading} rtl={data.rtl} style={style} />}
  </div>;
}

/** Fit to the column, and to its available height in a bounded workbench. */
function HouseCanvas({ width, fitHeight, title, children }: { width: number; fitHeight: boolean; title: string; children: ReactNode }) {
  const region = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ availableWidth: 0, availableHeight: 0, boardHeight: 0 });
  const [fullSize, setFullSize] = useState(false);
  useLayoutEffect(() => {
    const host = region.current, board = content.current;
    if (!host || !board) return;
    const measure = () => {
      const availableWidth = host.clientWidth;
      const availableHeight = fitHeight ? host.clientHeight : 0;
      const boardHeight = board.offsetHeight;
      if (availableWidth > 0 && boardHeight > 0) {
        setSize((old) => old.availableWidth === availableWidth && old.availableHeight === availableHeight && old.boardHeight === boardHeight
          ? old : { availableWidth, availableHeight, boardHeight });
      }
    };
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(host); observer?.observe(board);
    if (!observer) window.addEventListener("resize", measure);
    return () => { observer?.disconnect(); if (!observer) window.removeEventListener("resize", measure); };
  }, [fitHeight, width]);
  const widthScale = size.availableWidth > 0 ? size.availableWidth / width : 1;
  const fitScale = fitHeight && size.availableHeight > 0 && size.boardHeight > 0
    ? Math.min(widthScale, size.availableHeight / size.boardHeight) : Math.min(widthScale, 1);
  const scale = fullSize ? 1 : fitScale;
  return <>
    {(fitHeight || widthScale < 1 || fullSize) && <div className="xy-geomancy-house-size-control">
      <span>{fullSize ? "原尺寸可滚动查看。" : fitHeight ? "已适应容器宽高。" : "已适应栏宽，可放大查看。"}</span>
      <Button size="sm" variant="outline" type="button" onClick={() => setFullSize((value) => !value)}>
        {fullSize ? (fitHeight ? "适应容器" : "适应栏宽") : "原尺寸查看"}
      </Button>
    </div>}
    <div ref={region} className="xy-geomancy-house-scroll" role="region" aria-label={`${title}画布（${fitHeight ? "可滚动" : "可左右滚动"}）`} tabIndex={0}>
      <div className="xy-geomancy-house-stage" style={{ width: width * scale, height: size.boardHeight * scale }}>
        <div ref={content} className="xy-geomancy-house-scale" style={{ width, transform: `scale(${scale})` }}>{children}</div>
      </div>
    </div>
  </>;
}

export function GeoMancyHouseLayouts({ reading, layout, fitHeight = false }: { reading: Record<string, unknown>; layout: GeoMancyHouseLayout; fitHeight?: boolean }) {
  const phone = useMediaQuery(RESPONSIVE_QUERIES.workbenchPhone, false);
  const data = readGeoMancyHouseData(reading);
  if (!data) return <p role="status">十二宫数据缺失或不完整，无法显示宫盘。</p>;
  const title = TITLES[layout], style = textValue(object(reading.settings).mark_style) || "dots";
  return <section className="xy-geomancy-house-layout" data-fit-height={fitHeight || undefined} role="group" aria-label={`地占${title}`}>
    <h3>{title} · 十二宫{data.rtl ? " · 自右向左" : ""}</h3>
    {phone && layout === "square" ? (
      <Square reading={reading} data={data} style={style} mobileCards />
    ) : (
      <HouseCanvas width={layout === "square" ? 640 : 416} title={title} fitHeight={fitHeight}>
        {layout === "square" ? <Square reading={reading} data={data} style={style} /> : <Poly reading={reading} data={data} style={style} layout={layout} />}
      </HouseCanvas>
    )}
    <GeoMancyHouseDataTable data={data} label={`地占${title}数据`} displayNames />
  </section>;
}
