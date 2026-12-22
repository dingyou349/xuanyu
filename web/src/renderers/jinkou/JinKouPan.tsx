import "@/styles/modules/metaphysics/metaphysics-jinkou.css";
import "@/styles/modules/metaphysics/metaphysics-ios27.css";
import { Table as SharedTable } from "@/components/ui/table";
import { useMemo } from "react";
import type { JinKouRunYear } from "../../platform/jinkou/runYear";
import { buildKeData, buildLiuRengLayout, buildSanChuan } from "../../platform/liureng/liurenCore.js";
import type { JinKouAstroChart, JinKouData, JinKouLiureng, JinKouRow } from "./jinKouTypes";

interface LiuRengLayout {
  yue: string;
  timezi: string;
  guizi: string;
  downZi: string[];
  upZi: string[];
  houseTianJiang: string[];
}

interface LiuRengSanChuan {
  name?: string;
  cuang?: string[];
  tianJiang?: string[];
  liuQin?: string[];
}

const BRANCHES = Array.from("子丑寅卯辰巳午未申酉戌亥");
const show = (value: unknown) => (value === undefined || value === null || value === "" ? "—" : String(value));
const pairs = (source: unknown): Array<[string, string]> =>
  source && typeof source === "object" && !Array.isArray(source)
    ? Object.entries(source as Record<string, unknown>)
        .filter(([, value]) => typeof value === "string" || typeof value === "number" || Array.isArray(value))
        .map(([key, value]) => [key, Array.isArray(value) ? value.join("、") : String(value)])
    : [];

/** The diagram uses the same committed course as the interpretation panels. */
export function JinKouPan({
  data,
  liureng,
  astroChart,
  rows,
  difen,
  yuejiang,
  zhanshi,
  xunKong,
  siDaKong,
  runyear,
  birthGender,
}: {
  data: JinKouData | null | undefined;
  liureng: JinKouLiureng | null | undefined;
  astroChart?: JinKouAstroChart | null;
  rows: JinKouRow[];
  difen: string;
  yuejiang: string;
  zhanshi: string;
  xunKong: string;
  siDaKong: string;
  runyear: JinKouRunYear | null;
  birthGender?: string;
}) {
  const diagram = useMemo(() => {
    if (!liureng?.nongli?.dayGanZi || typeof astroChart?.isDiurnal !== "boolean") return null;
    // The reference's circle, four lessons and three transmissions are the
    // same-course six-ren chart. Its heaven generals differ from the 金口诀
    // 贵神 table and its solar month is independent of manual 金口 overrides.
    const chart = { ...astroChart, nongli: liureng.nongli };
    const layout = buildLiuRengLayout(chart, 0) as LiuRengLayout | null;
    if (!layout || layout.upZi.some((value) => !BRANCHES.includes(value))) return null;
    const hour = String(liureng.nongli.time || "").charAt(1);
    const ke = buildKeData(layout, chart) as { raw: string[][]; lines: string[] };
    const san = buildSanChuan(layout, ke.raw, chart, { isDiurnal: astroChart.isDiurnal }) as LiuRengSanChuan | null;
    return { layout, ke: ke.raw, san, hour };
  }, [astroChart, liureng]);

  const nongli = liureng?.nongli || {};
  const solarTime = nongli.birth || nongli.realSunTime || "";
  const columns = liureng?.fourColumns || {};
  const pillar = (key: string, fallback: string) => columns[key]?.ganzi || nongli[fallback];
  const summary = [pillar("year", "yearGanZi"), pillar("month", "monthGanZi"), pillar("day", "dayGanZi"), pillar("time", "time")].filter(Boolean).join(" ");
  const point = (radius: number, angle: number) => ({ x: 160 + radius * Math.cos(angle), y: 160 + radius * Math.sin(angle) });
  const sector = (radius: number, inner: number, angle: number) => {
    const a = angle - Math.PI / 12;
    const b = angle + Math.PI / 12;
    const p1 = point(radius, a);
    const p2 = point(radius, b);
    const p3 = point(inner, b);
    const p4 = point(inner, a);
    return `M${p1.x},${p1.y} A${radius},${radius} 0 0 1 ${p2.x},${p2.y} L${p3.x},${p3.y} A${inner},${inner} 0 0 0 ${p4.x},${p4.y} Z`;
  };
  const gods = [
    {
      title: "行年",
      entries: runyear
        ? [
            ["行年", runyear.year],
            ["年龄", `${runyear.age}岁`],
            ["性别", birthGender === "female" ? "女" : birthGender === "male" ? "男" : "未知"],
          ]
        : [],
    },
    { title: "旬日", entries: pairs(liureng?.xun) },
    { title: "旺衰", entries: pairs(liureng?.season) },
    { title: "基础神煞", entries: pairs(liureng?.gods) },
    { title: "干煞", entries: pairs(liureng?.godsGan) },
    { title: "月煞", entries: pairs(liureng?.godsMonth) },
  ];
  return (
    <div className="jinkou-pan" aria-label="金口诀课盘">
      <div className="jinkou-pan-heading">
        {solarTime && <span>真太阳时：{show(solarTime)}</span>}
        {summary && <span>四柱：{summary}</span>}
      </div>
      <div className="jinkou-pan-top">
        {diagram ? (
          <svg className="jinkou-circle" viewBox="0 0 320 320" role="img" aria-label="天地盘与十二天将">
            {[146, 116, 86, 56].map((r) => (
              <circle key={r} cx="160" cy="160" r={r} fill="none" className="jinkou-circle-line" />
            ))}
            {BRANCHES.map((branch, index) => {
              const angle = Math.PI / 2 + (index * Math.PI) / 6;
              const boundary = angle - Math.PI / 12;
              const p1 = point(56, boundary);
              const p2 = point(146, boundary);
              const inner = point(71, angle);
              const middle = point(101, angle);
              const outer = point(131, angle);
              const tian = diagram.layout.upZi[index];
              const jiang = diagram.layout.houseTianJiang[index];
              return (
                <g key={branch}>
                  {branch === diagram.hour && <path d={sector(86, 56, angle)} className="jinkou-circle-highlight" />}
                  {tian === diagram.layout.yue && <path d={sector(116, 86, angle)} className="jinkou-circle-highlight" />}
                  <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} className="jinkou-circle-line" />
                  <text x={inner.x} y={inner.y} className="jinkou-circle-branch">{branch}</text>
                  <text x={middle.x} y={middle.y} className="jinkou-circle-branch">{tian}</text>
                  <text x={outer.x} y={outer.y} className="jinkou-circle-general">{jiang}</text>
                </g>
              );
            })}
            <text x="160" y="150" className="jinkou-circle-center">{show(nongli.dayGanZi)}日</text>
            <text x="160" y="174" className="jinkou-circle-center">{show(diagram.san?.name)}</text>
          </svg>
        ) : (
          <div className="jinkou-pan-empty">当前课式历法数据未就绪，无法显示天地盘</div>
        )}
        <div className="jinkou-lessons" aria-label="四课与三传">
          <div className="jinkou-lesson-group">
            {[3, 2, 1, 0].map((i) => (
              <div className="jinkou-lesson" key={i}>
                <span>{["一课", "二课", "三课", "四课"][i]}</span>
                <strong>{show(diagram?.ke?.[i]?.[0])}</strong>
                <b>
                  {show(diagram?.ke?.[i]?.[1])}
                  <br />
                  {show(diagram?.ke?.[i]?.[2])}
                </b>
              </div>
            ))}
          </div>
          <div className="jinkou-lesson-group jinkou-pass-group">
            {[2, 1, 0].map((i) => (
              <div className="jinkou-lesson" key={i}>
                <span>{["初传", "中传", "末传"][i]}</span>
                <b>{show(diagram?.san?.cuang?.[i])}</b>
                <small>{show(diagram?.san?.tianJiang?.[i])}</small>
                <small>{show(diagram?.san?.liuQin?.[i])}</small>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="jinkou-pan-bottom">
        <div className="jinkou-pan-tables">
          <SharedTable density="compact" containerProps={{ role: "region", tabIndex: 0, "aria-label": "数据表，可横向滚动" }}>
            <tbody>
              <tr>
                <th>地分</th><td>{show(difen)}</td>
                <th>月将</th><td>{show(yuejiang)}</td>
                <th>占时</th><td>{show(zhanshi)}</td>
              </tr>
              <tr>
                <th>旬空</th><td colSpan={2}>{show(xunKong)}</td>
                <th>四大空亡</th><td colSpan={2}>{show(siDaKong)}</td>
              </tr>
            </tbody>
          </SharedTable>
          <SharedTable density="compact" aria-label="金口诀四位">
            <tbody>
              {rows.map((raw, index) => {
                const row: JinKouRow = raw || {};
                const content = row.ganZhi || (row.gan && row.gan !== "-" ? `${row.gan}${row.content || ""}` : row.content);
                const embeddedSign = typeof row.power === "string" ? row.power.match(/[金木水火土]([+−-])/)?.[1] : "";
                const sign = row.sign && ["+", "-", "−"].includes(row.sign) ? row.sign : embeddedSign || "";
                const power = sign && typeof row.power === "string" ? row.power.replace(/[+−-]/g, "") : row.power;
                return (
                  <tr key={`${row.label || "row"}-${index}`} className={row.isYong || row.label === data?.yongYao?.label ? "is-yong" : ""}>
                    <th scope="row">{show(row.label)}</th>
                    <td>{show(content)}</td>
                    <td>{show(sign)}</td>
                    <td>{show(row.shenjiang)}</td>
                    <td>{show(power)}</td>
                  </tr>
                );
              })}
            </tbody>
          </SharedTable>
        </div>
        <div className="jinkou-god-grid">
          {gods.map((group) => (
            <section key={group.title}>
              <h5>{group.title}</h5>
              {group.entries.length ? (
                group.entries.slice(0, 6).map(([name, value]) => (
                  <div key={name}>
                    <span>{name}</span>
                    <strong>{value}</strong>
                  </div>
                ))
              ) : (
                <p>—</p>
              )}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
