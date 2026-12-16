import { useEffect, useState } from "react";
import {
  OUTER_RING_LAYOUT, LIURENG_RING_LAYOUT, QIMEN_RING_POSITIONS, WEAK_SOLID_POS,
  buildSanshiWeakSolid, buildShenShaMap, computeSanshiXun, shortTianJiang, splitGanZhi,
} from "../../platform/sanshi";
import { RadioSegmentedControl } from "../../components/shared";
import { useCompactViewport } from "../../hooks/useCompactViewport";
import { haptic } from "../../mobile/mobileHaptics";
import type { DivinationMoment } from "../shared/DivinationTimeField";
import { QiMenCellOverlay } from "../qimen/QiMenOverlay";
import { QiMenJianChuMark } from "../qimen/QiMenJianChu";
import type {
  SanshiDunjiaCell,
  SanshiDunjiaView,
  SanshiKeDataView,
  SanshiLiurengView,
  SanshiLrLayoutView,
  SanshiNongliView,
  SanshiOuterDataView,
  SanshiOuterRingSlot,
  SanshiQimenPos,
  SanshiRingPos,
  SanshiSanChuanView,
  SanshiWeakSolidItem,
  SanshiWeakSolidPosMap,
} from "./sanshiTypes";

export type SanShiLayerFocus = "taiyi" | "qimen" | "liuren" | "all";

const LAYER_FOCUS_OPTIONS: ReadonlyArray<{ value: SanShiLayerFocus; label: string; ariaLabel: string }> = [
  { value: "taiyi", label: "太乙", ariaLabel: "聚焦太乙外圈" },
  { value: "qimen", label: "奇门", ariaLabel: "聚焦奇门九宫" },
  { value: "liuren", label: "六壬", ariaLabel: "聚焦六壬课传" },
  { value: "all", label: "全盘", ariaLabel: "显示三式全盘" },
];

const QIMEN_LUOSHU_ORDER = [4, 9, 2, 3, 5, 7, 8, 1, 6] as const;

type Props = {
  moment: DivinationMoment;
  nongli?: SanshiNongliView | null;
  liureng?: SanshiLiurengView | null;
  dunjia?: SanshiDunjiaView | null;
  lrLayout?: SanshiLrLayoutView | null;
  keData?: SanshiKeDataView | null;
  sanChuan?: SanshiSanChuanView | null;
  outerData?: SanshiOuterDataView | null;
  showWeakSolid?: boolean;
  zoomed?: boolean;
};

const text = (value: unknown) => value === null || value === undefined || value === "" ? "—" : String(value);
// 星阙盘面采用六壬的「雀」字，保留合参引擎的原文。
const displayJiang = (name: string) => name === "朱雀" ? "雀" : shortTianJiang(name);

/** The layers are all drawn from the same computed cast; an absent layer stays empty. */
export function SanShiUnifiedBoard({ moment, nongli, liureng, dunjia, lrLayout, keData, sanChuan, outerData, showWeakSolid = true, zoomed = false }: Props) {
  const phone = useCompactViewport("(max-width: 767px)");
  const [layerFocus, setLayerFocus] = useState<SanShiLayerFocus>("qimen");
  useEffect(() => {
    if (zoomed) setLayerFocus("all");
  }, [zoomed]);

  const pillars = [
    { label: "年", value: liureng?.fourColumns?.year },
    { label: "月", value: liureng?.fourColumns?.month },
    { label: "日", value: liureng?.fourColumns?.day },
    { label: "时", value: liureng?.fourColumns?.time },
  ];
  const shensha = (dunjia ? buildShenShaMap(dunjia) : {}) as Record<string, string | undefined>;
  const shenshaRows = [
    ["驿马", dunjia?.yiMa?.yimaZhi], ["日德", shensha?.日德], ["幕贵", shensha?.幕贵],
    ["日禄", shensha?.日禄], ["天马", shensha?.天马], ["破碎", shensha?.破碎],
  ];
  const byPalace: Record<number, SanshiDunjiaCell> = {};
  if (Array.isArray(dunjia?.cells)) dunjia.cells.forEach((cell) => { byPalace[cell.palaceNum] = cell; });
  const centerCell = byPalace[5];
  const xun = (dunjia ? computeSanshiXun(dunjia) : {}) as { benXun?: string; xunYi?: string; riKong?: string; shiKong?: string };
  const weakSolid = (showWeakSolid && dunjia ? buildSanshiWeakSolid(dunjia) : null) as Record<string, SanshiWeakSolidItem> | null;
  const outerRingSlots = OUTER_RING_LAYOUT as readonly SanshiOuterRingSlot[];
  const liurengRingLayout = LIURENG_RING_LAYOUT as Record<string, SanshiRingPos | undefined>;
  const qimenRingPositions = QIMEN_RING_POSITIONS as Record<number, SanshiQimenPos | undefined>;
  const weakSolidPositions = WEAK_SOLID_POS as SanshiWeakSolidPosMap;
  const rawKe = Array.isArray(keData?.raw) ? keData.raw : [];
  const solar = dunjia?.realSunTime ? String(dunjia.realSunTime).split(" ").at(-1)?.slice(0, 5) : "—";
  const showFullBoard = !phone || layerFocus === "all";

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
    {phone && (
      <div className="sanshi-layer-switch" data-testid="sanshi-layer-switch">
        <RadioSegmentedControl<SanShiLayerFocus>
          ariaLabel="三式盘层聚焦"
          size="sm"
          value={layerFocus}
          options={LAYER_FOCUS_OPTIONS}
          onChange={(next) => {
            haptic("selection");
            setLayerFocus(next);
          }}
        />
      </div>
    )}
    {phone && layerFocus === "taiyi" && (
      <section className="sanshi-focus-panel sanshi-focus-taiyi" data-testid="sanshi-focus-taiyi" aria-label="太乙外圈聚焦视图">
        <div className="sanshi-focus-taiyi-grid">
          {outerRingSlots.map((item) => {
            const houses = outerData?.housesByBranch?.[item.branch] || [];
            const stars = outerData?.starsByBranch?.[item.branch] || [];
            const full = outerData?.starsByBranchFull?.[item.branch] || [];
            const ws = weakSolid?.[item.branch];
            const jianChu = dunjia?.jianChu?.byZhi?.[item.branch];
            return (
              <div key={item.branch} className="sanshi-focus-cell">
                <div className="sanshi-focus-cell-head">
                  <strong>{item.branch}宫</strong>
                  <span>{houses.length ? houses.join("/") : "—"}</span>
                  {jianChu && <QiMenJianChuMark item={jianChu} />}
                </div>
                <div className="sanshi-focus-cell-body">
                  {stars.length ? stars.map((star: string, index: number) => (
                    <span key={`${index}-${star}`} title={full[index] || star}>{star}</span>
                  )) : <span className="sanshi-focus-empty">无星曜</span>}
                </div>
                {ws && (ws.solid || ws.weak) ? (
                  <div className="sanshi-focus-ws">
                    {ws.solid ? <span className="is-solid">实{(ws.solidPillars || []).join("")}</span> : null}
                    {ws.weak ? <span className="is-weak">虚{(ws.weakPillars || []).join("")}</span> : null}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>
    )}
    {phone && layerFocus === "qimen" && (
      <section className="sanshi-focus-panel sanshi-focus-qimen" data-testid="sanshi-focus-qimen" aria-label="奇门九宫聚焦视图">
        <div className="sanshi-focus-qimen-grid">
          {QIMEN_LUOSHU_ORDER.map((number) => {
            if (number === 5) {
              return (
                <div key={5} className="sanshi-focus-qimen-cell is-center">
                  <span className="sanshi-focus-qimen-name">中五宫</span>
                  <strong>{text(dunjia?.yinYangDun)}{dunjia?.juShu != null ? `${dunjia.juShu}局` : ""}</strong>
                  {centerCell?.anGan ? (
                    <span className="sanshi-focus-angan">暗 {centerCell.anGan}{centerCell.anZhi || ""}</span>
                  ) : null}
                </div>
              );
            }
            const cell = byPalace[number];
            if (!cell) {
              return <div key={number} className="sanshi-focus-qimen-cell"><span className="sanshi-focus-empty">—</span></div>;
            }
            return (
              <div key={number} className="sanshi-focus-qimen-cell" data-qimen-palace={number}>
                <div className="sanshi-focus-qimen-row">
                  <span className="tian">{cell.tianGan}</span>
                  <span className="god">{cell.god}</span>
                </div>
                <div className="sanshi-focus-qimen-mid">
                  <span className="door">{cell.door}</span>
                  {cell.anGan ? <span className="sanshi-focus-angan">{cell.anGan}{cell.anZhi || ""}</span> : null}
                </div>
                <div className="sanshi-focus-qimen-row">
                  <span className="di">{cell.diGan}</span>
                  <span className="star">{cell.tianXing}</span>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    )}
    {phone && layerFocus === "liuren" && (
      <section className="sanshi-focus-panel sanshi-focus-liuren" data-testid="sanshi-focus-liuren" aria-label="六壬课传聚焦视图">
        <div className="sanshi-focus-lr-top">
          <div className="sanshi-focus-lr-card">
            <span className="sanshi-focus-lr-title">四课</span>
            <div className="sanshi-focus-four-lessons">
              {[3, 2, 1, 0].map((index) => {
                const row = rawKe[index];
                return (
                  <div key={index} className="sanshi-focus-ke-col">
                    <small>{["一", "二", "三", "四"][index]}课</small>
                    <span>{row ? displayJiang(row[0]) : "—"}</span>
                    <strong>{row?.[1] || "—"}</strong>
                    <strong>{row?.[2] || "—"}</strong>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="sanshi-focus-lr-card">
            <span className="sanshi-focus-lr-title">三传</span>
            <div className="sanshi-focus-three-trans">
              {[0, 1, 2].map((index) => {
                const gz = splitGanZhi(sanChuan?.cuang?.[index] || "");
                return (
                  <div key={index} className="sanshi-focus-chuan-row">
                    <small>{["初", "中", "末"][index]}传</small>
                    <span>{gz?.gan || "—"}</span>
                    <strong>{gz?.zhi || "—"}</strong>
                    <span>{displayJiang(sanChuan?.tianJiang?.[index] || "") || "—"}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        {Array.isArray(lrLayout?.downZi) && (
          <div className="sanshi-focus-lr-grid" aria-label="六壬天地盘">
            {lrLayout.downZi.map((branch: string, index: number) => (
              <div key={branch} className="sanshi-focus-lr-cell">
                <span className="sanshi-focus-lr-jiang">{displayJiang(lrLayout.houseTianJiang?.[index] || "")}</span>
                <strong>{lrLayout.upZi?.[index] || "—"}</strong>
                <small>{branch}</small>
              </div>
            ))}
          </div>
        )}
      </section>
    )}
    {showFullBoard && (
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
      {outerRingSlots.map((item) => {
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
          {ws && (ws.solid || ws.weak) ? <span className="sanshi-weak-solid" style={weakSolidPositions[item.branch]}>
            {ws.solid ? <i className="solid" title={`实${(ws.solidPillars || []).join("")}`} /> : null}
            {ws.weak ? <i className="weak" title={`虚${(ws.weakPillars || []).join("")}`} /> : null}
          </span> : null}
        </div>;
      })}
      </div>
      {Array.isArray(lrLayout?.downZi) && lrLayout.downZi.map((branch: string, index: number) => {
        const pos = liurengRingLayout[branch];
        if (!pos) return null;
        const up = lrLayout.upZi?.[index] || "";
        const god = lrLayout.houseTianJiang?.[index] || "";
        return <div key={branch} className={`sanshi-liureng-mark ${pos.kind}`} style={{left:pos.left,top:pos.top}}
          title={`${branch}：${up} ${god}`}><span>{up}</span><span>{displayJiang(god)}</span></div>;
      })}
      {[1, 2, 3, 4, 6, 7, 8, 9].map((number) => {
        const pos = qimenRingPositions[number];
        const cell = byPalace[number];
        if (!cell || !pos) return null;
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
        <div className="sanshi-center-lower">
          {centerCell && (centerCell.anGan || (Array.isArray(centerCell.tuiYanTags) && centerCell.tuiYanTags.some(Boolean))) ? (
            <div className="sanshi-center-overlay" data-sanshi-center-palace="5" aria-label="中五宫暗干">
              {centerCell.anGan ? (
                <span
                  className="sanshi-center-angan"
                  title={`中五宫暗干：${centerCell.anGan}${centerCell.anZhi || ""}`}
                >
                  <small>中</small>
                  {centerCell.anGan}{centerCell.anZhi || ""}
                </span>
              ) : null}
              {Array.isArray(centerCell.tuiYanTags) && centerCell.tuiYanTags.some(Boolean) ? (
                <QiMenCellOverlay cell={{ tuiYanTags: centerCell.tuiYanTags }} />
              ) : null}
            </div>
          ) : null}
          <div className="sanshi-three-transmissions" aria-label="三传">
            {[0,1,2].map(index => {
              const gz = splitGanZhi(sanChuan?.cuang?.[index] || "");
              return <div key={index}><span>{gz?.gan || ""}</span><strong>{gz?.zhi || ""}</strong><span>{displayJiang(sanChuan?.tianJiang?.[index] || "")}</span></div>;
            })}
          </div>
        </div>
      </div>
    </div>
    )}
    <div className="sanshi-unified-bottom">
      <div className="sanshi-bottom-grid">
        {[["本旬",xun.benXun],["旬仪",xun.xunYi],["旬空",xun.riKong],["时空",xun.shiKong]].map(([label,value]) => <div key={String(label)}><span>{label}</span><strong>{text(value)}</strong></div>)}
      </div>
      <div className="sanshi-bottom-dun"><strong>{text(dunjia?.yinYangDun)}</strong><strong>{dunjia?.juShu != null ? `${dunjia.juShu}局` : "—"}</strong></div>
    </div>
    {!dunjia || !lrLayout || !outerData ? <p role="status" className="sanshi-unified-missing">{!dunjia ? "遁甲盘暂无数据。" : ""}{!lrLayout ? "六壬盘暂无数据。" : ""}{!outerData ? "星曜与人事宫位暂无数据。" : ""}</p> : null}
  </div>;
}
