import { Table as SharedTable } from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import React from "react";
import { originalChartPoints } from "./astroReturnOriginalData";
import type { ReturnKind, ReturnSide, ReturnWheelEnvelope } from "./useSolarLunarReturnState";

const CN: Record<string, string> = {
  Sun: "太阳", Moon: "月亮", Mercury: "水星", Venus: "金星",
  Mars: "火星", Jupiter: "木星", Saturn: "土星", Uranus: "天王",
  Neptune: "海王", Pluto: "冥王", Asc: "上升", MC: "中天",
};

interface LotPoint {
  id: string;
  lon: number;
  house?: string;
}

export interface SolarLunarReturnDetailsProps {
  type: ReturnKind;
  moment: ReturnSide;
  visibleZone?: string;
  planets: Array<{ id: string; lon: number; sign?: string; signlon?: number }>;
  showLots: boolean;
  onShowLotsChange: (show: boolean) => void;
  natalLots: LotPoint[];
  returnLots: LotPoint[];
  secondLots: LotPoint[];
  secondWheel: ReturnWheelEnvelope | null;
}

export function SolarLunarReturnDetails({
  type,
  moment,
  visibleZone,
  planets,
  showLots,
  onShowLotsChange,
  natalLots,
  returnLots,
  secondLots,
  secondWheel,
}: SolarLunarReturnDetailsProps) {
  return (
    <div className="direction-return-details">
      <SharedTable
        density="compact"
        containerProps={{ className: "desktop-table-container direction-long-table-scroll", tabIndex: 0 }}
        className="xuanyu-pd-pixel-table"
        aria-label="原生返照星体黄经表"
      >
        <thead>
          <tr><th>星体</th><th>星座</th><th>返照黄经</th></tr>
        </thead>
        <tbody>
          {planets.map((p, i) => (
            <tr key={p.id + i} className={i % 2 === 1 ? "odd-row" : ""}>
              <th>{CN[p.id] || p.id}</th>
              <td className="xy-telemetry-num">
                {p.sign || "—"} {Number.isFinite(p.signlon) ? Number(p.signlon).toFixed(3) + "°" : ""}
              </td>
              <td className="xy-telemetry-num">{Number(p.lon).toFixed(5)}°</td>
            </tr>
          ))}
        </tbody>
      </SharedTable>

      <section aria-label="返照阿拉伯点计算来源" className="direction-return-lots">
        <label className="pd-checkbox-wrap direction-return-lots-toggle">
          <Checkbox aria-label="显示返照阿拉伯点" checked={showLots} onCheckedChange={onShowLotsChange} />
          显示阿拉伯点 · 本命 {natalLots.length} · 返照 {returnLots.length}
          {secondWheel ? ` · 第二次返照 ${secondLots.length}` : ""}
        </label>
        {showLots &&
          (natalLots.length + returnLots.length + secondLots.length === 0 ? (
            <p role="status">原生命盘没有返回可验证的阿拉伯点，不能依据默认公式伪造。</p>
          ) : (
            <SharedTable
              density="compact"
              containerProps={{ className: "desktop-table-container direction-long-table-scroll", tabIndex: 0 }}
              className="xuanyu-pd-pixel-table"
              aria-label="返照本命真实阿拉伯点经度表"
            >
              <thead>
                <tr><th>盘面</th><th>阿拉伯点</th><th>黄经</th><th>落宫</th></tr>
              </thead>
              <tbody>
                {[
                  ...natalLots.map((p) => ({ point: p, scope: "原命盘" })),
                  ...returnLots.map((p) => ({ point: p, scope: "返照盘" })),
                  ...secondLots.map((p) => ({ point: p, scope: "第二返照盘" })),
                ].map(({ point, scope }, i) => (
                  <tr key={scope + point.id + i} className={i % 2 === 1 ? "odd-row" : ""}>
                    <td>{scope}</td>
                    <th>{point.id}</th>
                    <td className="xy-telemetry-num">{point.lon.toFixed(6)}°</td>
                    <td className="xy-telemetry-num">{point.house || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </SharedTable>
          ))}
      </section>

      {type === "lunar" && moment.secLuneReturn && secondWheel && (
        <section aria-label="同月第二次月亮返照" className="direction-return-second">
          <h4 className="xy-telemetry-num">同月第二次月亮返照 · {moment.secLuneReturn.date}</h4>
          <p>
            按月返照逻辑：第一次返照在当月 5 日之前，
            从当月 21 日再次求根；仅当下一次返照仍在同月、且契约层返回自带 dirChart 的 secLuneReturn 时显示。
          </p>
          <p className="xy-telemetry-num">
            第二次返照盘
            {Array.isArray(moment.secLuneReturn.dirChart?.chart?.objects)
              ? moment.secLuneReturn.dirChart!.chart!.objects!.length
              : 0}{" "}
            项星体 · 时区 UTC{moment.secLuneReturn.dirParams?.zone || visibleZone}
          </p>
          <p>第二张原生星盘可通过“显示”选择第二返照盘或第二返照对比盘，双盘内外圈使用同一套设置。</p>
          <SharedTable
            density="compact"
            containerProps={{ className: "desktop-table-container direction-long-table-scroll", tabIndex: 0 }}
            className="xuanyu-pd-pixel-table"
            aria-label="第二次月返照星体黄经表"
          >
            <thead>
              <tr><th>星体</th><th>星座</th><th>黄经</th></tr>
            </thead>
            <tbody>
              {originalChartPoints(secondWheel).map((p, i) => (
                <tr key={p.id + i} className={i % 2 === 1 ? "odd-row" : ""}>
                  <th>{CN[p.id] || p.id}</th>
                  <td>{p.sign || "—"}</td>
                  <td className="xy-telemetry-num">{Number(p.lon).toFixed(5)}°</td>
                </tr>
              ))}
            </tbody>
          </SharedTable>
        </section>
      )}
    </div>
  );
}
