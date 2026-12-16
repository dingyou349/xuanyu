import { Table as SharedTable } from "@/components/ui/table";
import React, { useEffect, useState } from "react";
import { AstroWheel } from "../astro/AstroWheel";
import { toggleRelativeAspectLines } from "../relative/useRelativeWheelSettings";
import type { AstroWheelSettings } from "../astro/astroTypes";
import { object } from "../../utils/resultValue";
import { tnpGlyph } from "../germany/uranian/UranianGlyphs.jsx";
import { SixHouseLongitude, SixHouseWheel, sixHousePointLabel, sixHousePointName } from "./SixHouseWheel";
import { FieldSelect, PlanetIcon, SwitchField, ZodiacIcon, resolveZodiacSign } from "../../components/shared/index";
import { menuById, workbenchTabs } from "../../design/workbench";
import {
  SIX_HOUSE_FRAMES,
  ZODIAC_SIGNS,
  planetHouse,
  type SixHouseFrameKey,
  type SixHousesResult,
} from "../../platform/auxiliary/sixHouses";

export function asAuxCoord(v: unknown): number | string | undefined {
  return typeof v === "number" || typeof v === "string" ? v : undefined;
}
export function asAuxCoordNum(v: unknown): number | undefined {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v !== "string" || !v.trim()) return undefined;
  const text = v.trim();
  const n = Number(text);
  if (Number.isFinite(n)) return n;
  const m = /^(\d{1,3})([nsew])(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/i.exec(text);
  if (!m) return undefined;
  return (Number(m[1]) + Number(m[3]) / 60 + Number(m[4] || 0) / 3600) * (/[sw]/i.test(m[2]) ? -1 : 1);
}
export function asAuxOptString(v: unknown): string | undefined {
  return typeof v === "string" ? v : undefined;
}

export type RightAuxSubChart =
  | "quant" | "thirteen" | "twelve" | "acg" | "relocation" | "harmonics" | "draconic"
  | "dice" | "horary" | "electional" | "mundane" | "babylonian" | "transformchart" | "zodiacsystems";

export const TNP_LIST = [
  { id: "Cupido", name: "丘比特", symbol: "⚵", desc: "婚姻家庭社群" },
  { id: "Hades", name: "哈迪斯", symbol: "⚶", desc: "古代衰退阴暗" },
  { id: "Zeus", name: "宙斯", symbol: "⚷", desc: "创造目标导火索" },
  { id: "Kronos", name: "克洛诺斯", symbol: "⚸", desc: "权威国家顶峰" },
  { id: "Apollon", name: "阿波罗", symbol: "⚹", desc: "繁荣扩张多能" },
  { id: "Admetos", name: "阿德墨托斯", symbol: "⚺", desc: "深度凝固基石" },
  { id: "Vulkanus", name: "伏尔甘", symbol: "⚻", desc: "强力不可阻挡" },
  { id: "Poseidon", name: "波塞冬", symbol: "⚼", desc: "精神启蒙灵光" },
];

export function AuxQuantTnpLegend() {
  return (
    <div className="aux-quant-legend">
      <span className="aux-quant-legend-title">汉堡量化占星 · 八虚星 (TNP) 能量</span>
      <div className="aux-quant-grid">
        {TNP_LIST.map((t) => (
          <div key={t.id} className="aux-quant-card">
            <div className="aux-quant-card-head">
              <span>{t.symbol} {t.name}</span>
              <span>{t.id}</span>
            </div>
            <div className="aux-quant-card-desc">{t.desc}</div>
          </div>
        ))}
      </div>
      <div className="aux-quant-note">
        八虚星的定义和星位来自量化盘计算结果；星位缺失时不会使用固定数值替代。
      </div>
    </div>
  );
}

export const EMPTY_NOTICE_STYLE: React.CSSProperties = {
  padding: "14px 16px",
  borderRadius: 6,
  background: "var(--xy-surface-sunken)",
  border: "1px dashed var(--xy-border-strong)",
  color: "var(--xy-text-secondary)",
  fontSize: 12,
  lineHeight: 1.7,
};

export const AUX_SUB_CHARTS = workbenchTabs(menuById("auxchart")).map(({ variant, label, subGroup, plainGuide }) => ({
  value: variant as RightAuxSubChart,
  label,
  group: subGroup,
  title: plainGuide,
}));

export const AUX_SUB_CHART_STATUS: Partial<Record<RightAuxSubChart, string>> = {
  quant: "汉堡量化盘请在「辅盘 → 量化盘」查看。",
  thirteen: "十三分盘请在「西占派生盘」工作台查看；本页不重复绘制近似盘。",
  twelve: "十二分盘请在「西占派生盘」工作台查看；本页不重复绘制近似盘。",
  relocation: "重定位盘按新经纬重算宫头与角点，星体黄经保持不变。",
  harmonics: "谐波盘按谐波数对真实黄经取模并重算合相。",
  draconic: "龙首盘以真实北交点归零重算盘面与合相。",
  dice: "骰子盘请在「骰子」面板查看；本页不重复绘制近似盘。",
  horary: "卜卦盘请在「卜卦」面板查看；缺失数据将提示「暂无数据」。",
};

function SixHouseOverview({ result }: { result: SixHousesResult }) {
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const [wheelSize, setWheelSize] = useState(200);
  useEffect(() => {
    if (!container) return;
    const update = (width: number, height: number) => {
      if (width <= 0 || height <= 0) return;
      setWheelSize(Math.max(200, Math.min(width / 2 - 16, (height - 84) / 3, 420)));
    };
    const initial = container.getBoundingClientRect();
    update(initial.width, initial.height);
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries.find((item) => item.target === container);
      if (entry) update(entry.contentRect.width, entry.contentRect.height);
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [container]);
  return (
    <div ref={setContainer} className="aux-six-house-overview">
      {SIX_HOUSE_FRAMES.map(({ key, label }) => {
        const frame = result.frames[key];
        return (
          <div key={key} className="aux-six-house-overview-item">
            <div>{label}</div>
            {frame ? (
              <SixHouseWheel frame={frame} points={result.points} size={wheelSize} showLabel={false} />
            ) : (
              <p role="status">{result.unavailable[key] || "暂无数据"}</p>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function AuxiliarySixHouseLegacyView({
  sixHouses,
  sixFrame,
  setSixFrame,
  sixOverview,
  setSixOverview,
  subChartHost,
  natalLoading,
  natalError,
  wheelSettings,
}: {
  sixHouses: SixHousesResult;
  sixFrame: SixHouseFrameKey;
  setSixFrame: (key: SixHouseFrameKey) => void;
  sixOverview: boolean;
  setSixOverview: (value: boolean) => void;
  subChartHost: { result?: unknown; [key: string]: unknown };
  natalLoading: boolean;
  natalError: string;
  wheelSettings: AstroWheelSettings;
}) {
  const sixHouseReady =
    sixHouses.available &&
    sixHouses.meta.mc !== null &&
    sixHouses.meta.eastPoint !== null &&
    sixHouses.meta.asc !== null;
  const activeSixFrame = sixHouses.frames[sixFrame] ?? null;
  const activeSixDef = SIX_HOUSE_FRAMES.find((item) => item.key === sixFrame);
  const sixMissingAnchors = [
    sixHouses.meta.mc === null ? "MC" : null,
    sixHouses.meta.eastPoint === null ? "东点" : null,
    sixHouses.meta.asc === null ? "Asc" : null,
  ].filter((item): item is string => !!item);

  const sixHouseRows = activeSixFrame
    ? sixHouses.points
        .map((point) => ({
          point,
          house: activeSixFrame.placements[point.id] ?? planetHouse(point.lon, activeSixFrame.cusps),
        }))
        .sort((a, b) => a.house - b.house || a.point.lon - b.point.lon)
    : [];

  const natalResult = object(subChartHost.result);
  const natalChart = object(natalResult.chart);
  const frameChart =
    activeSixFrame && Array.isArray(natalChart.objects)
      ? {
          ...subChartHost,
          result: {
            ...natalResult,
            chart: {
              ...natalChart,
              objects: natalChart.objects.map((rawPoint) => {
                const point = object(rawPoint);
                return typeof point.lon === "number" && Number.isFinite(point.lon)
                  ? { ...point, house: planetHouse(point.lon, activeSixFrame.cusps) }
                  : rawPoint;
              }),
              houses: activeSixFrame.cusps.map((cusp, index, cusps) => {
                const lon = ((cusp % 360) + 360) % 360;
                return {
                  id: `House${index + 1}`,
                  lon,
                  size: ((cusps[(index + 1) % 12] - lon) % 360 + 360) % 360 || 30,
                  sign: ZODIAC_SIGNS[Math.floor(lon / 30)].name,
                  signlon: lon % 30,
                };
              }),
            },
          },
        }
      : null;

  return (
    <section className="aux-six-house-layout" aria-label="六宫框">
      <aside className="aux-six-house-controls">
        <FieldSelect
          ariaLabel="六宫框选择"
          value={sixFrame}
          onChange={(next) => setSixFrame(next as SixHouseFrameKey)}
          options={SIX_HOUSE_FRAMES.map((item) => ({
            value: item.key,
            label: `${item.label}${sixHouses.frames[item.key] ? "" : "（暂无数据）"}`,
            disabled: !sixHouses.frames[item.key],
          }))}
        />
        <p>{activeSixDef?.desc}</p>
        <SwitchField
          className="aux-six-house-switch"
          size="sm"
          label="缩略全览（六框小轮）"
          checked={sixOverview}
          onChange={setSixOverview}
        />
        {sixHouseReady && activeSixFrame && (
          <details className="aux-six-house-cusps">
            <summary>十二宫头真实黄经</summary>
            {activeSixFrame.cusps.map((cusp, index) => (
              <div key={index}>{index + 1} 宫头：<SixHouseLongitude lon={cusp} /></div>
            ))}
          </details>
        )}
      </aside>
      {natalLoading ? (
        <div role="status" style={EMPTY_NOTICE_STYLE}>正在计算本命盘…</div>
      ) : natalError ? (
        <div role="alert" style={EMPTY_NOTICE_STYLE}>本命盘计算失败：{natalError}</div>
      ) : !sixHouses.available ? (
        <div style={EMPTY_NOTICE_STYLE}>{sixHouses.reason ?? "六宫框暂无数据：请先完成星盘计算。"}</div>
      ) : !sixHouseReady ? (
        <div style={EMPTY_NOTICE_STYLE}>六宫框暂无数据：缺少 {sixMissingAnchors.join("、") || "上升点/天顶/东点"}。</div>
      ) : !activeSixFrame ? (
        <div style={EMPTY_NOTICE_STYLE}>{sixHouses.unavailable[sixFrame] ?? `${activeSixDef?.label ?? "该框"}暂无数据。`}</div>
      ) : (
        <>
          <div className="aux-six-house-chart">
            {sixOverview ? (
              <SixHouseOverview result={sixHouses} />
            ) : frameChart ? (
              <AstroWheel
                onToggleAspectLines={toggleRelativeAspectLines}
                chartData={frameChart}
                settings={wheelSettings}
                ariaLabel={`${activeSixFrame.label}六宫框轮盘`}
              />
            ) : (
              <SixHouseWheel frame={activeSixFrame} points={sixHouses.points} />
            )}
          </div>
          <aside className="aux-six-house-table" aria-label="六宫框落宫表">
            <div className="aux-six-house-table-title">
              <strong>{activeSixFrame.label} · 落宫表</strong>
              <span>{sixHouseRows.length}</span>
              <small>● 角宫</small>
            </div>
            <SharedTable density="compact" containerProps={{ role: "region", tabIndex: 0, "aria-label": "数据表，可横向滚动" }}>
              <thead><tr><th>点</th><th>黄经</th><th>落宫</th></tr></thead>
              <tbody>
                {sixHouseRows.map(({ point, house }) => {
                  const angular = house === 1 || house === 4 || house === 7 || house === 10;
                  return (
                    <tr key={point.id}>
                      <td>
                        <span className="aux-six-house-point">
                          {tnpGlyph(point.id, 14) || (
                            <PlanetIcon
                              planet={point.id}
                              size="1.05em"
                              className="aux-six-house-glyph"
                              fallback={
                                resolveZodiacSign(point.id === "AriesPoint" ? "Aries" : point.id) ? (
                                  <ZodiacIcon sign={point.id === "AriesPoint" ? "Aries" : point.id} size="1.05em" className="aux-six-house-glyph" />
                                ) : (
                                  <span className="aux-six-house-glyph">{sixHousePointLabel(point)}</span>
                                )
                              }
                            />
                          )}
                          {sixHousePointName(point.id)}
                        </span>
                      </td>
                      <td><SixHouseLongitude lon={point.lon} /></td>
                      <td>
                        <span className={angular ? "aux-six-house-angular" : "aux-six-house-house"} title={angular ? "角宫（1/4/7/10）" : undefined}>
                          {house}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </SharedTable>
          </aside>
        </>
      )}
    </section>
  );
}
