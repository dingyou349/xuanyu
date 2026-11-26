import {
  OUTER_RING_LAYOUT, LIURENG_RING_LAYOUT, QIMEN_RING_POSITIONS, WEAK_SOLID_POS,
  buildSanshiWeakSolid, buildShenShaMap, computeSanshiXun, shortTianJiang, splitGanZhi,
} from "../../platform/sanshi";
import type { DivinationMoment } from "../horary/DivinationTimeField";
import { QiMenCellOverlay } from "../qimen/QiMenOverlay";
import { QiMenJianChuMark } from "../qimen/QiMenJianChu";

type Props = {
  moment: DivinationMoment;
  nongli?: any;
  liureng?: any;
  dunjia?: any;
  lrLayout?: any;
  keData?: any;
  sanChuan?: any;
  outerData?: any;
  showWeakSolid?: boolean;
};

const text = (value: unknown) => value === null || value === undefined || value === "" ? "—" : String(value);
// 星阙盘面采用六壬的「雀」字，保留合参引擎的原文。
const displayJiang = (name: string) => name === "朱雀" ? "雀" : shortTianJiang(name);

/** The layers are all drawn from the same computed cast; an absent layer stays empty. */
export function SanShiUnifiedBoard({ moment, nongli, liureng, dunjia, lrLayout, keData, sanChuan, outerData, showWeakSolid = true }: Props) {
  const pillars = [
    { label: "年", value: liureng?.fourColumns?.year },
    { label: "月", value: liureng?.fourColumns?.month },
    { label: "日", value: liureng?.fourColumns?.day },
    { label: "时", value: liureng?.fourColumns?.time },
  ];
  const shensha = dunjia ? buildShenShaMap(dunjia) : {};
  const shenshaRows = [
    ["驿马", dunjia?.yiMa?.yimaZhi], ["日德", shensha?.日德], ["幕贵", shensha?.幕贵],
    ["日禄", shensha?.日禄], ["天马", shensha?.天马], ["破碎", shensha?.破碎],
  ];
  const byPalace: Record<number, any> = {};
  if (Array.isArray(dunjia?.cells)) dunjia.cells.forEach((cell: any) => { byPalace[cell.palaceNum] = cell; });
  const xun = dunjia ? computeSanshiXun(dunjia) : {};
  const weakSolid = showWeakSolid && dunjia ? buildSanshiWeakSolid(dunjia) : null;
  const rawKe = Array.isArray(keData?.raw) ? keData.raw : [];
  const solar = dunjia?.realSunTime ? String(dunjia.realSunTime).split(" ").at(-1)?.slice(0, 5) : "—";

  return <div className="sanshi-unified-stack" aria-label="三式合一盘面">
    <div className="sanshi-unified-top">
      <div className="sanshi-unified-top-main">
        <div className="sanshi-date-row"><span>农历</span><strong>{nongli ? `${nongli.leap && !String(nongli.month || "").startsWith("闰") ? "闰" : ""}${text(nongli.month)}${text(nongli.day)}` : "—"}</strong><small>直接时间 {moment.time.slice(0, 5)}</small></div>
        <div className="sanshi-date-row"><span>日期</span><strong>{text(moment.date)}</strong><small>真太阳时 {solar}</small></div>
        <div className="sanshi-pillars" aria-label="四柱">
          {pillars.map(({ label, value }) => <div className="sanshi-pillar" key={label}><strong>{text(value)}</strong><small>{label}</small></div>)}
          <div className="sanshi-pillar sanshi-pillar-meta"><small>月将</small><strong>{text(lrLayout?.yue)}</strong></div>
          <div className="sanshi-pillar sanshi-pillar-meta"><small>年命</small><strong>{text(liureng?.nianMing)}</strong></div>
        </div>
      </div>
      <div className="sanshi-shensha" aria-label="神煞">
        {shenshaRows.map(([label, value]) => <div key={String(label)}><span>{label}</span><strong>{text(value)}</strong></div>)}
      </div>
    </div>
    <div className="sanshi-unified-board" data-testid="sanshi-unified-board">
      <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">
        <rect className="sanshi-fill-outer" x="0" y="0" width="1000" height="1000" />
        <rect className="sanshi-fill-qimen" x="111" y="111" width="778" height="778" />
        <rect className="sanshi-fill-liureng" x="222" y="222" width="556" height="556" />
        <rect className="sanshi-fill-center" x="333.33" y="333.33" width="333.34" height="333.34" />
        <g className="sanshi-board-lines">
          <rect x="1" y="1" width="998" height="998" />
          <rect x="111" y="111" width="778" height="778" />
          <rect x="222" y="222" width="556" height="556" />
          <rect x="333.33" y="333.33" width="333.34" height="333.34" />
          <path d="M333.33 0V1000 M666.67 0V1000 M0 333.33H1000 M0 666.67H1000 M0 0L333.33 333.33 M1000 0L666.67 333.33 M0 1000L333.33 666.67 M1000 1000L666.67 666.67" />
        </g>
      </svg>
      <div className="sanshi-outer-ring" aria-label={outerData ? "三式星曜外圈" : undefined}>
      {OUTER_RING_LAYOUT.map((item: any) => {
        const houses = outerData?.housesByBranch?.[item.branch] || [];
        const stars = outerData?.starsByBranch?.[item.branch] || [];
        const full = outerData?.starsByBranchFull?.[item.branch] || [];
        const ws = weakSolid?.[item.branch];
        const jianChu = dunjia?.jianChu?.byZhi?.[item.branch];
        return <div key={item.branch} className={`sanshi-outer-cell sanshi-outer-${item.side}`}
          style={{left:`${item.x0}%`,top:`${item.y0}%`,width:`${item.x1-item.x0}%`,height:`${item.y1-item.y0}%`}}
          aria-label={`${item.branch}宫 ${houses.join("、")} ${full.join("、")}${jianChu ? ` ${jianChu.title}` : ""}`}>
          <span className="sanshi-outer-branch">{jianChu && <QiMenJianChuMark item={jianChu} />}{item.branch}</span>
          <span className="sanshi-outer-house">{houses.join("/")}</span>
          <span className="sanshi-outer-stars">{stars.map((star: string, index: number) => <span key={`${index}-${star}`} title={full[index] || star}>{star}</span>)}</span>
          {ws && (ws.solid || ws.weak) ? <span className="sanshi-weak-solid" style={WEAK_SOLID_POS[item.branch]}>
            {ws.solid ? <i className="solid" title={`实${(ws.solidPillars || []).join("")}`} /> : null}
            {ws.weak ? <i className="weak" title={`虚${(ws.weakPillars || []).join("")}`} /> : null}
          </span> : null}
        </div>;
      })}
      </div>
      {Array.isArray(lrLayout?.downZi) && lrLayout.downZi.map((branch: string, index: number) => {
        const pos = (LIURENG_RING_LAYOUT as any)[branch];
        if (!pos) return null;
        const up = lrLayout.upZi?.[index] || "";
        const god = lrLayout.houseTianJiang?.[index] || "";
        return <div key={branch} className={`sanshi-liureng-mark ${pos.kind}`} style={{left:pos.left,top:pos.top}}
          title={`${branch}：${up} ${god}`}><span>{up}</span><span>{displayJiang(god)}</span></div>;
      })}
      {[1, 2, 3, 4, 6, 7, 8, 9].map((number) => {
        const pos = (QIMEN_RING_POSITIONS as any)[number];
        const cell = byPalace[number];
        if (!cell) return null;
        return <div key={number} className="sanshi-qimen-mark" data-qimen-palace={number} style={{left:pos.left,top:pos.top}}
          aria-label={`${text(cell.palaceName)}宫 天${text(cell.tianGan)} 地${text(cell.diGan)} ${text(cell.god)} ${text(cell.tianXing)} ${text(cell.door)}门`}>
          <span className="tian">{cell.tianGan}</span><span className="god">{cell.god}</span>
          <span className="di">{cell.diGan}</span><span className="star">{cell.tianXing}</span>
          <span className="door">{cell.door}</span>{cell.anGan ? <small className="angan">{cell.anGan}{cell.anZhi || ""}</small> : null}
          <QiMenCellOverlay cell={cell} />
        </div>;
      })}
      <div className="sanshi-unified-center">
        <div className="sanshi-four-lessons" aria-label="四课">
          {[3, 2, 1, 0].map(index => {
            const row = rawKe[index];
            return <div key={index} title={`${["一", "二", "三", "四"][index]}课`}><span>{row ? displayJiang(row[0]) : ""}</span><strong>{row?.[1] || ""}</strong><strong>{row?.[2] || ""}</strong></div>;
          })}
        </div>
        <div className="sanshi-three-transmissions" aria-label="三传">
          {[0,1,2].map(index => {
            const gz = splitGanZhi(sanChuan?.cuang?.[index] || "");
            return <div key={index}><span>{gz?.gan || ""}</span><strong>{gz?.zhi || ""}</strong><span>{displayJiang(sanChuan?.tianJiang?.[index] || "")}</span></div>;
          })}
        </div>
      </div>
    </div>
    <div className="sanshi-unified-bottom">
      <div className="sanshi-bottom-grid">
        {[["本旬",xun.benXun],["旬仪",xun.xunYi],["旬空",xun.riKong],["时空",xun.shiKong]].map(([label,value]) => <div key={String(label)}><span>{label}</span><strong>{text(value)}</strong></div>)}
      </div>
      <div className="sanshi-bottom-dun"><strong>{text(dunjia?.yinYangDun)}</strong><strong>{dunjia?.juShu != null ? `${dunjia.juShu}局` : "—"}</strong></div>
    </div>
    {!dunjia || !lrLayout || !outerData ? <p role="status" className="sanshi-unified-missing">{!dunjia ? "遁甲盘未取数。" : ""}{!lrLayout ? "六壬盘未取数。" : ""}{!outerData ? "星曜与人事宫位未取数。" : ""}</p> : null}
  </div>;
}
