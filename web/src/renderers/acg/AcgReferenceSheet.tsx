import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { SlideDrawer } from "../../components/shared";
import "./acg-sheets-ios27.css";
import * as AstroConst from "../../renderers/astroClassical/astroConst.js";
import {
  PLANET_ANGLE,
  ANGLE_NAME,
  LS_DIRECTION,
  PARAN_STAGE,
  STAR_MEANING,
  ANGLE_EXTRA,
  SENSITIVE_MEANING,
  SPECIAL_MEANING,
  ZONE_MEANING,
} from "../../platform/acg/interpretations.zh.js";

export interface AcgReferencePlanetItem {
  zenith?: { lat: number; lon: number } | null;
  oob?: boolean;
}

export interface AcgReferenceSheetProps {
  open: boolean;
  activeLines?: string[];
  planets?: Record<string, AcgReferencePlanetItem> | null;
  onClose: () => void;
}

type RefTabId = "active" | "angles" | "zenith" | "advanced";

const PLANET_CN: Record<string, string> = {
  [AstroConst.SUN]: "太阳",
  [AstroConst.MOON]: "月亮",
  [AstroConst.MERCURY]: "水星",
  [AstroConst.VENUS]: "金星",
  [AstroConst.MARS]: "火星",
  [AstroConst.JUPITER]: "木星",
  [AstroConst.SATURN]: "土星",
  [AstroConst.URANUS]: "天王星",
  [AstroConst.NEPTUNE]: "海王星",
  [AstroConst.PLUTO]: "冥王星",
  [AstroConst.NORTH_NODE]: "北交点",
  [AstroConst.SOUTH_NODE]: "南交点",
  [AstroConst.CHIRON]: "凯龙星",
  [AstroConst.DARKMOON]: "莉莉丝",
  [AstroConst.PURPLE_CLOUDS]: "紫炁",
  [AstroConst.CERES]: "谷神星",
  [AstroConst.PALLAS]: "智神星",
  [AstroConst.JUNO]: "婚神星",
  [AstroConst.VESTA]: "灶神星",
  [AstroConst.ERIS]: "阋神星",
};

const ANGLE_ORDER = ["MC", "IC", "Asc", "Desc"] as const;
const EXTRA_CN: Record<string, string> = {
  vertex: "宿命点线",
  antivertex: "反宿命点线",
  eastpoint: "东点线",
  cusp: "宫尖线",
  oob: "超界（越回归线）",
  antiscia: "映点线",
};
const SENS_CN: Record<string, string> = {
  vertex: "宿命点",
  eastpoint: "东点",
  coasc_koch: "副上升（Koch）",
  coasc_munkasey: "副上升（Munkasey）",
  polarasc: "极地上升",
};
const SPECIAL_CN: Record<string, string> = {
  davison: "戴维森合盘地点",
  eclipse: "食点角化",
};
const ZONE_CN: Record<string, string> = {
  core: "核心带 0–1°",
  strong: "强影响 1–3°",
  wide: "余韵 3–5°",
  paran: "交映纬带约 1°",
};

function fmtLat1(v: number): string {
  return `${Math.abs(v).toFixed(1)}°${v >= 0 ? "N" : "S"}`;
}
function fmtLon1(v: number): string {
  return `${Math.abs(v).toFixed(1)}°${v >= 0 ? "E" : "W"}`;
}

export function AcgReferenceSheet({ open, activeLines = [], planets, onClose }: AcgReferenceSheetProps) {
  const [tab, setTab] = useState<RefTabId>(activeLines.length ? "active" : "angles");
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();

  const activeItems = useMemo(() => {
    const mapAngle: Record<string, string> = { asc: "Asc", desc: "Desc", mc: "MC", ic: "IC" };
    const table = PLANET_ANGLE as Record<string, Record<string, string>>;
    const names = ANGLE_NAME as Record<string, string>;
    return activeLines
      .map((line) => {
        const [p, a] = line.split(":");
        const angKey = mapAngle[a] || a;
        const txt = table[p]?.[angKey];
        if (!txt) return null;
        return {
          key: line,
          title: `${PLANET_CN[p] || p} ${names[angKey] || angKey}`,
          text: txt,
        };
      })
      .filter((item): item is { key: string; title: string; text: string } => Boolean(item));
  }, [activeLines]);

  const zenithRows = useMemo(() => {
    if (!planets) return [];
    return Object.keys(planets)
      .map((pk) => {
        const z = planets[pk]?.zenith;
        if (!z) return null;
        const nadirLon = z.lon > 0 ? z.lon - 180 : z.lon + 180;
        return {
          key: pk,
          name: PLANET_CN[pk] || pk,
          oob: Boolean(planets[pk]?.oob),
          zenith: `${fmtLat1(z.lat)} ${fmtLon1(z.lon)}`,
          nadir: `${fmtLat1(-z.lat)} ${fmtLon1(nadirLon)}`,
        };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item));
  }, [planets]);

  if (!open) return null;

  const match = (...parts: string[]) => !needle || parts.some((p) => p.toLowerCase().includes(needle));
  const planetAngleTable = PLANET_ANGLE as Record<string, Record<string, string>>;
  const angleNameTable = ANGLE_NAME as Record<string, string>;
  const lsTable = LS_DIRECTION as Record<string, string>;
  const paranTable = PARAN_STAGE as Record<string, string>;
  const starTable = STAR_MEANING as Record<string, string>;
  const extraTable = ANGLE_EXTRA as Record<string, string>;
  const sensTable = SENSITIVE_MEANING as Record<string, string>;
  const specialTable = SPECIAL_MEANING as Record<string, string>;
  const zoneTable = ZONE_MEANING as Record<string, string>;

  const tabs: ReadonlyArray<{ value: RefTabId; label: string }> = [
    { value: "active", label: `已激活 (${activeItems.length})` },
    { value: "angles", label: "行星四角" },
    { value: "zenith", label: "天顶天底" },
    { value: "advanced", label: "空间与进阶" },
  ];

  const filteredActive = activeItems.filter((item) => match(item.title, item.text));
  const filteredPlanets = Object.keys(planetAngleTable).filter((pk) =>
    match(PLANET_CN[pk] || pk, ...ANGLE_ORDER.map((a) => planetAngleTable[pk]?.[a] || "")),
  );
  const filteredZenith = zenithRows.filter((row) => match(row.name, row.zenith, row.nadir));

  const subHeader = (
    <div className="acg-ios-ref-controls">
      <div className="acg-ios-ref-search">
        <Search size={14} className="acg-ios-ref-search-icon" aria-hidden="true" />
        <Input
          type="search"
          aria-label="搜索含义速查"
          placeholder="筛选行星、轴线、恒星或关键词…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="acg-ios-ref-search-input pl-8"
        />
      </div>
      <SegmentedControl<RefTabId>
        ariaLabel="含义速查分类"
        value={tab}
        onValueChange={setTab}
        options={tabs}
        size="sm"
        fullWidth
      />
    </div>
  );

  return (
    <SlideDrawer
      open={open}
      onClose={onClose}
      placement="right"
      width={440}
      aria-label="含义速查"
      title="含义速查"
      subtitle="行星四角 · 天顶坐标 · 本地空间与影响带词典"
      subHeader={subHeader}
      closeLabel="关闭"
      className="acg-ios-sheet acg-ios-sheet--reference"
    >
      <div className="acg-ios-sheet-body">
            {tab === "active" && (
              <section className="xy-ios-section" aria-label="当前盘已激活线">
                <div className="xy-ios-group-header">
                  <span>当前盘已激活线</span>
                  <span className="acg-ios-count-pill">{filteredActive.length} 条</span>
                </div>
                {filteredActive.length === 0 ? (
                  <div className="xy-ios-group acg-ios-empty-card">
                    {activeItems.length === 0 ? "当前地图尚未勾选行星线，可在「行星线选择」中开启。" : "没有匹配当前关键词的已激活走线。"}
                  </div>
                ) : (
                  <div className="xy-ios-group">
                    {filteredActive.slice(0, 48).map((item) => (
                      <div key={item.key} className="acg-ios-ref-row">
                        <strong>{item.title}</strong>
                        <p>{item.text}</p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {tab === "angles" && (
              <div className="acg-ios-ref-stack">
                {filteredPlanets.map((pk) => (
                  <section key={pk} className="xy-ios-section">
                    <div className="xy-ios-group-header">
                      <span>{PLANET_CN[pk] || pk}</span>
                      <span className="xy-ios-micro-badge">四角落地含义</span>
                    </div>
                    <div className="xy-ios-group">
                      {ANGLE_ORDER.map((a) => (
                        <div key={a} className="acg-ios-ref-row">
                          <span className="acg-ios-ref-badge">{angleNameTable[a] || a}</span>
                          <p>{planetAngleTable[pk]?.[a]}</p>
                        </div>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            )}

            {tab === "zenith" && (
              <section className="xy-ios-section" aria-label="天顶点与天底点">
                <div className="xy-ios-group-header">
                  <span>天顶点 · 天底点</span>
                  <span className="xy-ios-micro-badge">直落头顶处</span>
                </div>
                <p className="acg-ios-ref-hint">天顶指行星正当头顶的地理位置，天底为其地球对跖点；标注「越界」代表赤纬超出黄赤交角。</p>
                {filteredZenith.length === 0 ? (
                  <div className="xy-ios-group acg-ios-empty-card">地图计算完成后将自动列出各星天顶与天底坐标。</div>
                ) : (
                  <div className="xy-ios-group">
                    {filteredZenith.map((row) => (
                      <div key={row.key} className="xy-ios-group-row acg-ios-zenith-row">
                        <span className="acg-ios-sens-name">
                          <strong>{row.name}</strong>
                          {row.oob ? <span className="acg-ios-oob-badge">越界</span> : null}
                        </span>
                        <span className="acg-ios-zenith-coords">
                          <span>天顶 {row.zenith}</span>
                          <small>天底 {row.nadir}</small>
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {tab === "advanced" && (
              <div className="acg-ios-ref-stack">
                <section className="xy-ios-section">
                  <div className="xy-ios-group-header"><span>影响带强度速查</span></div>
                  <div className="xy-ios-group">
                    {Object.keys(zoneTable)
                      .filter((k) => match(ZONE_CN[k] || k, zoneTable[k]))
                      .map((k) => (
                        <div key={k} className="acg-ios-ref-row">
                          <strong>{ZONE_CN[k] || k}</strong>
                          <p>{zoneTable[k]}</p>
                        </div>
                      ))}
                  </div>
                </section>

                <section className="xy-ios-section">
                  <div className="xy-ios-group-header"><span>本地空间方位</span></div>
                  <div className="xy-ios-group">
                    {Object.keys(lsTable)
                      .filter((k) => match(PLANET_CN[k] || k, lsTable[k]))
                      .map((k) => (
                        <div key={k} className="acg-ios-ref-row">
                          <strong>{PLANET_CN[k] || k}</strong>
                          <p>{lsTable[k]}</p>
                        </div>
                      ))}
                  </div>
                </section>

                <section className="xy-ios-section">
                  <div className="xy-ios-group-header"><span>交映 · 人生阶段</span></div>
                  <div className="xy-ios-group">
                    {([["rise", "升起"], ["culminate", "中天"], ["set", "落下"], ["lowerculminate", "下中天"]] as const)
                      .filter(([k, cn]) => paranTable[k] && match(cn, paranTable[k]))
                      .map(([k, cn]) => (
                        <div key={k} className="acg-ios-ref-row">
                          <strong>{cn}</strong>
                          <p>{paranTable[k]}</p>
                        </div>
                      ))}
                  </div>
                </section>

                <section className="xy-ios-section">
                  <div className="xy-ios-group-header"><span>附加角 · 敏感点 · 特殊点</span></div>
                  <div className="xy-ios-group">
                    {Object.keys(extraTable)
                      .filter((k) => match(EXTRA_CN[k] || k, extraTable[k]))
                      .map((k) => (
                        <div key={`ex-${k}`} className="acg-ios-ref-row">
                          <strong>{EXTRA_CN[k] || k}</strong>
                          <p>{extraTable[k]}</p>
                        </div>
                      ))}
                    {Object.keys(sensTable)
                      .filter((k) => match(SENS_CN[k] || k, sensTable[k]))
                      .map((k) => (
                        <div key={`sn-${k}`} className="acg-ios-ref-row">
                          <strong>{SENS_CN[k] || k}</strong>
                          <p>{sensTable[k]}</p>
                        </div>
                      ))}
                    {Object.keys(specialTable)
                      .filter((k) => match(SPECIAL_CN[k] || k, specialTable[k]))
                      .map((k) => (
                        <div key={`sp-${k}`} className="acg-ios-ref-row">
                          <strong>{SPECIAL_CN[k] || k}</strong>
                          <p>{specialTable[k]}</p>
                        </div>
                      ))}
                  </div>
                </section>

                <section className="xy-ios-section">
                  <div className="xy-ios-group-header"><span>固定星角化</span></div>
                  <div className="xy-ios-group">
                    {Object.keys(starTable)
                      .filter((s) => match(s, starTable[s]))
                      .map((s) => (
                        <div key={s} className="acg-ios-ref-row">
                          <strong>{s}</strong>
                          <p>{starTable[s]}</p>
                        </div>
                      ))}
                  </div>
                </section>
              </div>
            )}
      </div>
    </SlideDrawer>
  );
}
