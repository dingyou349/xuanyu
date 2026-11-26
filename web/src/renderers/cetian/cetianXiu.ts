import tables from "./cetian-xiu-tables.json";

// The same source tables and +/−3° convention used by the reference's
// cetian_yiyu.compute_xiu. Longitude comes from the native chart's Swiss result.
const boundaries = (tables.ecliptic as [string, number][]).slice().sort((a, b) => a[1] - b[1]);
const fenye: Record<string, { guo: string; sign: string; xingci: string; region: string; xiu: (string | number)[][] }> = tables.fenye;

function xiuAt(longitude: number): string {
  const lon = ((longitude % 360) + 360) % 360;
  let name = boundaries[boundaries.length - 1][0];
  for (const [next, start] of boundaries) {
    if (lon < start) break;
    name = next;
  }
  return name;
}
function fenyeAt(index: number): string {
  const value = fenye[String(index)];
  if (!value) return "未取数";
  return `${value.guo} · ${value.sign} · ${value.xingci} · ${value.region} · ${value.xiu.map(([name, degree]) => `${name}${degree}度`).join("、")}`;
}
export function cetianXiu(longitude: unknown, ming: number, shen: number) {
  if (typeof longitude !== "number" || !Number.isFinite(longitude) || !Number.isInteger(ming) || ming < 0 || ming > 11 || !Number.isInteger(shen) || shen < 0 || shen > 11) return null;
  return {
    current: xiuAt(longitude), front: xiuAt(longitude + 3), back: xiuAt(longitude - 3),
    frontBranch: (ming + 2) % 12, backBranch: (ming + 10) % 12,
    mingFenye: fenyeAt(ming), shenFenye: fenyeAt(shen),
    note: "三日宫：顺数二宫为前三日，逆数二宫为后三日，分别论前后四十五年。躔宿按现代距星黄经界计算，分野宿度保留古书口径。",
  };
}
