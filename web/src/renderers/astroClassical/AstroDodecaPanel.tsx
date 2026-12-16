import { astroSymbol, fmtNum, SmallTable } from "./AstroExtraCommon";
import { SIGNS } from "./signs.js";
import { buildDodecaRows, type DodecaRow } from "./dodeca";
import { ClassicalBlock, type ClassicalChartObject, MUTED } from "./classicalCommon";

/**
 * 十二分度（Dodecatemoria）面板（components/astro/AstroDodeca.js 的面板移植）。
 * 座内度数 ×12 自该座 0° 起前进取得；「再12分度」= 对 12 分度再取一次 12 分度（双重细分）。
 * 口径与既有 dodecatemoria 技法同式（dodeca.ts 三函数逐字搬自）；
 * 取数：chart.objects + chart.angles 的真实 lon/sign/signlon，缺 lon 不产出行（不补造）。
 */

const sn = (s: string) => (s ? (SIGNS[String(s).toLowerCase()] && SIGNS[String(s).toLowerCase()].cn) || s : "-");

export function AstroDodecaPanel({ value }: { value: ClassicalChartObject | null | undefined }) {
  const rows = value && value.chart ? buildDodecaRows(value.chart) : [];
  return (
    <ClassicalBlock title="十二分度（Dodecatemoria）">
      {rows.length ? (
        <SmallTable<DodecaRow>
          scrollX
          rowKey={(r) => r.id}
          rows={rows}
          columns={[
            { key: "id", title: "星体", render: (v) => astroSymbol(String(v ?? "")) },
            { key: "natalSign", title: "本命", render: (_v, r) => `${sn(r.natalSign)} ${fmtNum(r.natalSignlon, 1)}°` },
            { key: "sign", title: "12分度", render: (_v, r) => `${sn(r.sign)} ${fmtNum(r.signlon, 1)}°` },
            { key: "sign2", title: "再12分度", render: (_v, r) => `${sn(r.sign2)} ${fmtNum(r.signlon2, 1)}°` },
          ]}
        />
      ) : (
        <div style={{ fontSize: 12, opacity: 0.72, padding: "4px 0" }}>暂无数据：缺少星体与四轴黄经数据</div>
      )}
      <div style={{ fontSize: 11, color: MUTED, opacity: 0.8, marginTop: 6 }}>
        座内度数×12 自该座 0° 起前进取得；古典用于细察星体精微落点。「再12分度」= 对 12 分度再取一次 12 分度（双重细分），用于区分出生时刻极为接近的两盘。
      </div>
    </ClassicalBlock>
  );
}
