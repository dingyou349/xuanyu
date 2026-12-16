import { useState } from "react";
import { SmallTable } from "./AstroExtraCommon";
import { SIGN_CN } from "./hellenisticData.js";
import { buildBands, readLatDeg, currentBandIndex, obliqueAscensions, toSiderealHour, OBLIQUITY } from "./astroClassicalDerived.js";
import { ClassicalBlock, type ClassicalChartObject, GOLD, HILITE, MUTED } from "./classicalCommon";

interface KlimataBand {
  n: number;
  cityCn: string;
  cityEn: string;
  latStr: string;
  longestDay: number;
  valens: number;
  _cur?: boolean;
}

interface SignAscRow {
  idx: number;
  sign: string;
  asc: number;
  hour: number;
}

/**
 * 七气候带 Klimata + 斜升时间表（components/astro/AstroKlimata.js 的面板移植）。
 * ① 七气候带固定常量表（带/城/纬度/最长昼），高亮当前纬度所在带；
 * ② 当前纬度十二座斜升时度（闭式，座和=360）；③ 巨蟹至射手半圆上升时度标当前带。
 * 计算层（七带表/纬度解析/归带/斜升闭式）住 vendored astroClassicalDerived 单源。
 * 取数：出生纬度来自 value.params.lat（真实排盘参数），缺则「未取数」。
 * 本端排盘参数的纬度字段名是 `latitude`（web/src/types.ts 的 Params），不是原版的 `lat`；
 * vendored 的 readLatDeg 只认 `params.lat` 与 `fields.lat[.value]`，故这里按 `fields.lat.value`
 * 的形状把纬度补进去（原版 AstroKlimata.js:26 传的就是 fields 兜底）。**不改 vendored 文件**。
 */

export function AstroKlimataPanel({ value }: { value: ClassicalChartObject | null | undefined }) {
  const [open, setOpen] = useState(false);
  const bands = buildBands() as KlimataBand[];
  const rawParams = value?.params || {};
  const latDeg = readLatDeg(value, { lat: { value: rawParams.latitude ?? rawParams.lat } }) as number | null;
  const curIdx = currentBandIndex(bands, latDeg) as number;
  const hasLat = latDeg !== null;
  const ascs: number[] = hasLat ? (obliqueAscensions(latDeg) as number[]) : [];
  const bandRows: KlimataBand[] = bands.map((b, i) => ({ ...b, _cur: i === curIdx }));
  const signRows: SignAscRow[] = ascs.map((asc, i) => ({ idx: i, sign: SIGN_CN[i], asc, hour: toSiderealHour(asc) }));

  return (
    <ClassicalBlock
      title={<span>七气候带 <span style={{ opacity: 0.6, fontWeight: 400 }}>Klimata · 斜升时间</span></span>}
      onToggle={() => setOpen(!open)}
      extra={<span style={{ color: MUTED, fontSize: 12 }}>{open ? "收起 ▲" : "展开 ▼"}</span>}
    >
      {open ? (
        <div>
          <div style={{ color: MUTED, fontSize: 12, marginBottom: 6 }}>
            古典占星以七条标志性纬线（气候带）划分可居地带，每带最长昼递增半小时。下表标志带为地理固定值；
            {hasLat ? (
              <span>　当前出生纬度 <b style={{ color: GOLD }}>{Math.abs(latDeg).toFixed(2)}°{latDeg < 0 ? "S" : "N"}</b>，归入第 <b style={{ color: GOLD }}>{bands[curIdx] ? bands[curIdx].n : "-"}</b> 带（{bands[curIdx] ? bands[curIdx].cityCn : "-"}）。</span>
            ) : (
              <span>　暂无数据：缺少出生纬度，无法划分气候带与斜升时度。</span>
            )}
          </div>

          <div style={{ fontSize: 12, fontWeight: 600, margin: "8px 0 2px" }}>七气候带表</div>
          <SmallTable<KlimataBand>
            scrollX
            rowKey={(r) => r.n}
            rows={bandRows}
            rowStyle={(r) => (r._cur ? { background: HILITE } : undefined)}
            columns={[
              { key: "n", title: "带", render: (v, r) => (<span style={{ color: r._cur ? GOLD : "inherit", fontWeight: r._cur ? 700 : 400 }}>{String(v ?? "")}</span>) },
              { key: "cityCn", title: "标志地", render: (v, r) => (<span>{String(v ?? "")}<span style={{ color: MUTED }}> · {r.cityEn}</span></span>) },
              { key: "latStr", title: "纬度", render: (v) => String(v ?? "") },
              { key: "longestDay", title: "最长昼", render: (v) => `${String(v ?? "")}h` },
              { key: "valens", title: "半圆上升时度", render: (v, r) => (<span style={{ color: r._cur ? GOLD : "inherit" }}>{String(v ?? "")}</span>) },
            ]}
          />
          <div style={{ color: MUTED, fontSize: 11, marginTop: 3 }}>
            半圆上升时度：巨蟹至射手六座上升时度之和 = 15 × 最长昼（夏至日这半圈恰在白昼内升完），逐带 195 → 240、每带 +7.5。
          </div>

          <div style={{ fontSize: 12, fontWeight: 600, margin: "12px 0 2px" }}>当前纬度 · 十二座斜升时度</div>
          {hasLat ? (
            <div>
              <SmallTable<SignAscRow>
                scrollX
                rowKey={(r) => r.idx}
                rows={signRows}
                columns={[
                  { key: "sign", title: "星座", render: (v) => String(v ?? "") },
                  { key: "asc", title: "上升时度", render: (v) => `${Number(v).toFixed(2)}°` },
                  { key: "hour", title: "折恒星时", render: (v) => `${Number(v).toFixed(2)}h` },
                ]}
              />
              <div style={{ color: MUTED, fontSize: 11, marginTop: 3 }}>
                斜升时度按 δ=asin(sinε·sinλ)、α=atan2(cosε·sinλ,cosλ)、AD=asin(tanδ·tanφ)、OA=α−AD 闭式，
                ε≈{OBLIQUITY}°；各座之和恒为 360 时度（全黄道升起一周），15 时度折 1 恒星小时。
              </div>
            </div>
          ) : (
            <div style={{ color: GOLD, fontSize: 12 }}>暂无数据：缺少出生纬度。</div>
          )}
        </div>
      ) : null}
    </ClassicalBlock>
  );
}
