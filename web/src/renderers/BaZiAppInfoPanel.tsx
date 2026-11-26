import { preferredScrollBehavior } from "@/design/motion";
import { Button as ShadcnButton } from "@/components/ui/button";
import React, { useEffect, useMemo } from "react";
import { baziGenderLabel, baziOriginalContextLines, baziOriginalLuckLines } from "./baziOriginalContext";
import "./BaZiRightDeckOriginal.css";
import { computeWuxingStrength } from "./baziWuxing";
import { computeGejuYongShen, type YongShenSchool } from "./baziGejuYongShen";
import {BaZiFlowGodsSection} from "./BaZiFlowGodsSection";
import type {FlowSelection} from "./BaZiLuckFlowPanel";
import { registerAiSnapshot } from "../ai/snapshotRegistry";
/** Exact original BaZiAppInfoPanel.js NaYin element/element-chain rules. */
const NAYIN_EL_TOKEN:Record<string,string>={木:"wood",火:"fire",土:"earth",金:"metal",水:"water"};
const NAYIN_GEN:Record<string,string>={木:"火",火:"土",土:"金",金:"水",水:"木"};
const NAYIN_KE:Record<string,string>={木:"土",火:"金",土:"水",金:"木",水:"火"};
export function nayinElOf(text:string):string{return text?text.charAt(text.length-1):"";}
export function nayinRelate(a:string,b:string):string{
  if(!a||!b)return "";
  if(a===b)return "比和";
  if(NAYIN_GEN[a]===b)return "我生";
  if(NAYIN_KE[a]===b)return "我克";
  if(NAYIN_GEN[b]===a)return "生我";
  if(NAYIN_KE[b]===a)return "克我";
  return "";
}
const nayinColor=(el:string)=>"var(--horosa-bazi-"+(NAYIN_EL_TOKEN[el]||"earth")+")";


export interface BaZiAppInfoPanelProps {
  baziResult: any;
  chartName?: string;
  chartParams?: any;
  school?: string;
  showShenSha?: boolean;
  shenshaGroups?: any;
  zodiacBoundary?: "lichun" | "lunar";
  flowSelection?: FlowSelection | null;
  tianyiSchool?: "xieji" | "ziping";
  ageStyle?: "nominal" | "real";
}

const TOKEN_COLORS: Record<string, string> = {
  木: "var(--horosa-bazi-wood)",
  火: "var(--horosa-bazi-fire)",
  土: "var(--horosa-bazi-earth)",
  金: "var(--horosa-bazi-metal)",
  水: "var(--horosa-bazi-water)",
};

const SCHOOL_NAME_MAP: Record<string, string> = {
  fuyi: "扶抑派",
  geju: "格局派",
  tiaohou: "调候派",
  bingyao: "病药派",
  tongguan: "通关派",
  mangpai: "盲派",
  nayin: "纳音古法",
};

export const BaZiAppInfoPanel: React.FC<BaZiAppInfoPanelProps> = ({
  baziResult,
  chartName,
  chartParams,
  school = "zonghe",
  showShenSha = true,
  flowSelection,
  tianyiSchool,
  shenshaGroups,
  zodiacBoundary = "lichun",
  ageStyle = "nominal",
}) => {
  const four = baziResult?.fourColumns;
  const nongli = baziResult?.nongli || {};

  // 五行力量计算 (PC 权威量化算法)
  const wuxingStat = useMemo(() => {
    // Frozen Windows-original UI source computes wuxingStat in the Rust pan.
    // Recalculating with default JS weights loses cangVersion=fenye and
    // returns a verdict contradicting the native source chart.
    return baziResult?.wuxingStat ?? computeWuxingStrength(four);
  }, [baziResult?.wuxingStat, four]);

  // 格局用神判定 (PC 权威定格与用神算法)
  const gejuYongShen = useMemo(() => {
    return baziResult?.gejuYongShen || computeGejuYongShen(four, wuxingStat);
  }, [baziResult?.gejuYongShen, four, wuxingStat]);

  // AI 快照：仅在拿到真实原版四柱结果时注册（原版 buildBaZiSnapshotText 同口径）。
  // 五行力量/格局成败等原生字段缺失时明确写「未取数」，绝不用前端兜底权重代造结论。
  useEffect(() => {
    if (!baziResult || !four) return;
    const nl = baziResult.nongli || {};
    const name = chartName || "命主命盘";
    const timeParams = chartParams?.date
      ? `${chartParams.date} ${chartParams.time || ""}`.trim()
      : nl.birth || "";
    const sex = baziGenderLabel(baziResult.gender ?? chartParams?.gender);
    const contextLines = baziOriginalContextLines(baziResult);
    const luckLines = baziOriginalLuckLines(baziResult)
      .filter((line) => !line.startsWith("· 起运：") && !line.startsWith("· 交运："));
    const lines = [
      `盘名：${name}；时间参数：${timeParams || "未取数"}；命造：${sex === "未知" ? "未取数" : sex}`,
      ...(contextLines.length
        ? contextLines
        : ["· 四柱与宫柱：未取数（本盘未含四柱干支）"]),
      ...(baziResult.wuxingStat?.dayMaster?.verdict || Array.isArray(baziResult.wuxingStat?.scores)
        ? []
        : ["· 五行力量：未取数（原生盘未提供 wuxingStat，不以本地权重代算）"]),
      ...(baziResult.gejuYongShen?.geju
        ? []
        : ["· 月令格局：未取数（原生盘未提供 gejuYongShen）"]),
      ...(luckLines.length
        ? luckLines
        : ["· 大运：未取数（本盘未含起运岁数与运限）"]),
    ];
    return registerAiSnapshot("bazi.natal", () => ({
      id: "bazi.natal",
      title: "八字四柱与大运",
      text: lines.join(String.fromCharCode(10)),
    }));
  }, [baziResult, four, chartName, chartParams]);

  if (!baziResult || !four) {
    return null;
  }

  const genderLabel = baziGenderLabel(baziResult.gender ?? chartParams?.gender);
  const name = chartName || "命主命盘";
  const solarDateStr = chartParams?.date ? `${chartParams.date} ${chartParams.time || ""}` : nongli.birth || "";
  const lunarStr = nongli.year ? `${nongli.year}年${nongli.leap ? "闰" : ""}${nongli.month || ""}${nongli.day || ""}` : "";
  const SHENG_XIAO: Record<string, string> = {
    子: "鼠", 丑: "牛", 寅: "虎", 卯: "兔", 辰: "龙", 巳: "蛇",
    午: "马", 未: "羊", 申: "猴", 酉: "鸡", 戌: "狗", 亥: "猪",
  };
  const shengXiao =
    (zodiacBoundary === "lunar"
      ? nongli.shengXiaoLunar || ""
      : nongli.shengXiaoLichun || nongli.shengXiaoLunar || "") ||
    SHENG_XIAO[four?.year?.branch?.cell || ""] || "";

  const timeAlgNames: Record<number, string> = {
    0: "真太阳时", 1: "直接时间", 2: "春分定卯时", 3: "平太阳时",
  };
  const timeAlgVal = Number(
    chartParams?.options?.timeAlg ?? chartParams?.timeAlg ?? 0
  );
  const timeAlgLabel = timeAlgNames[timeAlgVal] || "真太阳时";
  const directAge = Number(baziResult?.directAge);

  const dm = wuxingStat?.dayMaster;
  const gy = gejuYongShen;
  const ge = gy?.geju;
  const cb = gy?.chengBai;
  const schools: YongShenSchool[] = gy?.schools || [];

  const scrollToBaziCard = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: preferredScrollBehavior(), block: "start" });
    }
  };

  return (
    <div className="horosa-bazi-info-deck-container" aria-label="八字研学信息甲板">
      {/* 手机判读的章节捷径 */}
      <nav className="bazi-info-quick-anchor-bar" aria-label="八字断语章节速跳">
        {wuxingStat && (
          <ShadcnButton variant="ghost" size="field" type="button" className="bazi-anchor-pill" aria-controls="bazi-card-wuxing" onClick={() => scrollToBaziCard("bazi-card-wuxing")}>
            五行力量
          </ShadcnButton>
        )}
        {gy && (ge || schools.length > 0) && (
          <ShadcnButton variant="ghost" size="field" type="button" className="bazi-anchor-pill" aria-controls="bazi-card-geju" onClick={() => scrollToBaziCard("bazi-card-geju")}>
            格局用神
          </ShadcnButton>
        )}
        {baziResult.fenYe?.ruler && (
          <ShadcnButton variant="ghost" size="field" type="button" className="bazi-anchor-pill" aria-controls="bazi-card-fenye" onClick={() => scrollToBaziCard("bazi-card-fenye")}>
            月令分野
          </ShadcnButton>
        )}
        {showShenSha !== false && (
          <ShadcnButton variant="ghost" size="field" type="button" className="bazi-anchor-pill" aria-controls="bazi-card-shensha" onClick={() => scrollToBaziCard("bazi-card-shensha")}>
            神煞吉凶
          </ShadcnButton>
        )}
        <ShadcnButton variant="ghost" size="field" type="button" className="bazi-anchor-pill" aria-controls="bazi-card-sanyuan" onClick={() => scrollToBaziCard("bazi-card-sanyuan")}>
          三元命身
        </ShadcnButton>
      </nav>

      {/* 1. 基础起盘信息卡片 */}
      <section id="bazi-card-hero" className="horosa-bazi-info-card horosa-bazi-info-card-hero">
        <div className="horosa-bazi-info-name">{name}（{genderLabel}）</div>

        <div className="horosa-bazi-info-grid">
          <div className="horosa-bazi-info-pair full-row">
            <span>出生公历</span>
            <strong>{solarDateStr}</strong>
          </div>
          {lunarStr && (
            <div className="horosa-bazi-info-pair">
              <span>阴历</span>
              <strong>{lunarStr}</strong>
            </div>
          )}
          {shengXiao && (
            <div className="horosa-bazi-info-pair">
              <span>生肖</span>
              <strong>{shengXiao}</strong>
            </div>
          )}
          {nongli.clockTime && nongli.clockTime !== solarDateStr && (
            <div className="horosa-bazi-info-pair">
              <span>钟表时间</span>
              <strong>{nongli.clockTime}</strong>
            </div>
          )}
          {nongli.solarTime && (
            <div className="horosa-bazi-info-pair">
              <span>真太阳时</span>
              <strong>{nongli.solarTime}</strong>
            </div>
          )}
          <div className="horosa-bazi-info-pair">
            <span>计算基准</span>
            <strong>{timeAlgLabel}</strong>
          </div>
          {nongli.jiedelta && (
            <div className="horosa-bazi-info-pair">
              <span>节气</span>
              <strong>{nongli.jiedelta}</strong>
            </div>
          )}
          {(baziResult.directInfo || Number.isFinite(directAge)) && (
            <div className="horosa-bazi-info-pair full-row">
              <span>起运</span>
              <strong>
                {baziResult.directInfo || `出生后 ${directAge.toFixed(2)} 年起运`}
              </strong>
            </div>
          )}
          {baziResult.directTime && (
            <div className="horosa-bazi-info-pair full-row">
              <span>交运</span>
              <strong>{baziResult.directTime}</strong>
            </div>
          )}
        </div>
      </section>

      {/* 2. 五行力量量化卡片 (5 色进度条 + 身强身弱 + 三维分列) */}
      {wuxingStat && (
        <section id="bazi-card-wuxing" className="horosa-bazi-info-card horosa-bazi-wuxing-card">
          <div className="card-header-line">
            <h3>五行力量</h3>
          </div>

          {/* 5 色进度条 */}
          <div className="horosa-bazi-wuxing-bars">
            {wuxingStat.scores.map((s: {key:string;label:string;score:number;percent:number}) => {
              const col = TOKEN_COLORS[s.label] || "var(--horosa-text)";
              return (
                <div className="horosa-bazi-wuxing-row" key={s.key}>
                  <span className="horosa-bazi-wuxing-label" style={{ color: col }}>
                    {s.label}
                  </span>
                  <span className="horosa-bazi-wuxing-track">
                    <span
                      className="horosa-bazi-wuxing-fill"
                      style={{
                        width: `${Math.max(3, s.percent)}%`,
                        background: col,
                      }}
                    />
                  </span>
                  <span className="horosa-bazi-wuxing-pct">{s.percent}%</span>
                  <small className="horosa-bazi-wuxing-score">({s.score}分)</small>
                </div>
              );
            })}
          </div>

          {/* 日主身强身弱判定 */}
          {dm && (
            <div className="horosa-bazi-wuxing-verdict">
              <div className="verdict-main-row">
                <span className="verdict-el">日主五行 · {dm.element}</span>
                <span className={`verdict-pill is-${dm.verdict === "身强" ? "strong" : dm.verdict === "身弱" ? "weak" : "neutral"}`}>
                  {dm.verdict}
                </span>
              </div>
              <div className="verdict-sub-ratios">
                <em>同党(印比) {dm.samePercent}% ({dm.same}分)</em>
                <em> · </em>
                <em>异党(食财官) {Math.round((100 - dm.samePercent) * 10) / 10}% ({dm.other}分)</em>
              </div>
            </div>
          )}

          {/* 三维分列徽章 (得令 · 得地 · 得势) */}
          {wuxingStat.dimensions && (
            <div className="horosa-bazi-wuxing-dims">
              {wuxingStat.dimensions.summary.split("·").map((seg:string, i:number) => {
                const isMiss = seg.includes("失") || seg.includes("不");
                return (
                  <span key={i} className={`horosa-bazi-dim-pill ${isMiss ? "is-miss" : "is-got"}`}>
                    {seg}
                  </span>
                );
              })}
            </div>
          )}

          <div className="horosa-bazi-wuxing-formula">
            {(wuxingStat as any).cangVersion === "fenye"
              ? "分野加权：天干100 · 地支本气100/中气60/余气30 · 月柱仅当令司令×1.5（余月支藏干不加月乘）"
              : "通行示例权重：天干100 · 地支本气100/中气60/余气30 · 月令×1.5（可调）"}
          </div>
        </section>
      )}

      {/* 3. 格局 · 用神卡片 (月令定格 + 成败救应 + 多流派用神常驻对照表) */}
      {gy && (ge || schools.length > 0) && (
        <section id="bazi-card-geju" className="horosa-bazi-info-card horosa-bazi-geju-card">
          <div className="card-header-line">
            <h3>格局 · 用神</h3>
          </div>

          {/* 月令定格 */}
          {ge && (
            <div className="horosa-bazi-geju-row">
              <span className="geju-title">月令正格</span>
              <strong className="geju-name">{ge.name}</strong>
              <em className="geju-via">{ge.via} ({ge.gan})</em>
            </div>
          )}

          {/* 成败救应 */}
          {cb && (
            <div className={`horosa-bazi-chengbai is-${cb.verdict === "成格" ? "cheng" : cb.verdict === "破格" ? "bai" : cb.verdict === "败中复成" ? "jiu" : "hold"}`}>
              <div className="chengbai-badge">{cb.verdict}</div>
              <span className="chengbai-reason">{cb.reason}</span>
            </div>
          )}

          {/* 多流派用神对照表 */}
          {schools.length > 0 && (
            <div className="horosa-bazi-yong-table-wrap">
              <div className="horosa-bazi-yong-thead">
                <span>流派</span>
                <span>喜用神</span>
                <span>忌神</span>
              </div>
              {(() => {
                const curLabel = SCHOOL_NAME_MAP[school];
                const sortedSchools: YongShenSchool[] = curLabel
                  ? schools.slice().sort((a: YongShenSchool, b: YongShenSchool) => (b.school === curLabel ? 1 : 0) - (a.school === curLabel ? 1 : 0))
                  : schools;
                return sortedSchools.map((s: YongShenSchool, idx: number) => {
                  const isActive = curLabel ? s.school === curLabel : false;
                  return (
                    <div
                      key={idx}
                      className={`horosa-bazi-yong-trow ${isActive ? "is-active" : ""}`}
                      title={s.note}
                    >
                      <div className="yong-school-cell">
                        <strong>
                          {isActive && <em className="yong-school-cur-tag">主用 </em>}
                          {s.school}
                        </strong>
                        {s.verdict && <small>({s.verdict})</small>}
                      </div>
                      <div className="yong-xi-cell">
                        {s.xi.length ? s.xi.join(" · ") : "—"}
                      </div>
                      <div className="yong-ji-cell">
                        {s.ji.length ? s.ji.join(" · ") : "—"}
                      </div>
                    </div>
                  );
                });
              })()}
            </div>
          )}
        </section>
      )}

      {/* Source original: 疑似变格及杂格独立原典提示，非前端新计算 */}
      {gy && (Array.isArray(gy.bianGe)&&gy.bianGe.length>0 ||
              Array.isArray(gy.zaGe)&&gy.zaGe.length>0) && (
        <section className="horosa-bazi-info-card horosa-bazi-bian-zage-card">
          {Array.isArray(gy.bianGe)&&gy.bianGe.length>0&&
          <div className="horosa-bazi-bge">
            <div className="horosa-bazi-bge-head">疑似变格（需复核成立条件）</div>
            {gy.bianGe.map((b:any,i:number)=><div className="horosa-bazi-bge-item" key={"bian-"+i}>
              <span className="horosa-bazi-bge-name">{b.type}·{b.name}</span>
              <em>{b.cond}</em>
              <div className="horosa-bazi-bge-yong">若成立：用{b.yong}、忌{b.bei}</div>
              <div className="horosa-bazi-bge-note">{b.note}</div>
            </div>)}
          </div>}
          {Array.isArray(gy.zaGe)&&gy.zaGe.length>0&&
          <div className="horosa-bazi-bge">
            <div className="horosa-bazi-bge-head">杂格（正格优先，需复核填实刑冲；虚邀暗冲类附真/假）</div>
            {gy.zaGe.map((b:any,i:number)=><div className="horosa-bazi-bge-item" key={"za-"+i}>
              <span className="horosa-bazi-bge-name">{b.name}
                {b.quality&&<em className={"horosa-bazi-zage-q is-"+
                  (({真:"zhen",假:"jia",待复核:"hold"} as Record<string,string>)[b.quality] || "hold")}
                  title={Array.isArray(b.broken)&&b.broken.length?
                    "破局："+b.broken.join("、"):""}>{b.quality}</em>}
              </span>
              <em>{b.cond}{Array.isArray(b.broken)&&b.broken.length?
                "｜破："+b.broken.join("、"):""}</em>
              <div className="horosa-bazi-bge-note">{b.note}</div>
            </div>)}
          </div>}
        </section>
      )}
      {/* Blind-school original model: only when school=mangpai. */}
      {school==="mangpai"&&Array.isArray(baziResult.mangpai?.cells)&&(
        <section className="horosa-bazi-info-card horosa-bazi-mangpai-card" aria-label="八字盲派结构">
          <h3>盲派结构 <em className="horosa-bazi-mp-tag">象法·参考</em></h3>
          <div className="horosa-bazi-mp-cells">
            {baziResult.mangpai.cells.map((c:any,i:number)=>
              <div className={"horosa-bazi-mp-cell "+(c.role==="主"?"is-zhu":"")} key={i}>
                <span className="horosa-bazi-mp-role">{c.label}·{c.role}</span>
                <strong>{c.gan}{c.zhi}</strong>
                <em>{c.ganGod||"—"}/{c.zhiGod||"—"}</em>
              </div>)}
          </div>
          {Array.isArray(baziResult.mangpai.zuogong)&&baziResult.mangpai.zuogong.length>0?(
            <div className="horosa-bazi-mp-block">
              <div className="horosa-bazi-mp-head">做功路线</div>
              {baziResult.mangpai.zuogong.map((z:any,i:number)=>
                <div className="horosa-bazi-mp-gong" key={i} title={z.text}>
                  <b>{z.from}</b><i className={"rel-"+z.kind}>{z.kind}</i><b>{z.to}</b>
                </div>)}
            </div>
          ):<div className="horosa-bazi-mp-empty">
            主位之体未直接取宾位之用（做功不显，多看刑冲合害引动）。
          </div>}
          {Array.isArray(baziResult.mangpai.feishen)&&baziResult.mangpai.feishen.length>0&&
            <div className="horosa-bazi-mp-fei">
              废神：{baziResult.mangpai.feishen.join("、")}
            </div>}
          <div className="horosa-bazi-mp-note">{baziResult.mangpai.note}</div>
        </section>
      )}
      {/* Original NaYin-LuMing: FIVE columns including fetal source pillar. */}
      {school==="nayin"&&(()=>{
        const cols=[
          ["year","年柱·命主纲"],["month","月柱"],["day","日柱"],
          ["time","时柱"],["tai","胎元"]
        ].map(([k,label])=>({k,label,p:four[k]})).filter(c=>c.p&&c.p.naying);
        if(cols.length<2)return null;
        const yearEl=nayinElOf(cols[0].p.naying);
        return <section className="horosa-bazi-info-card horosa-bazi-nayin-card"
          aria-label="八字纳音古法">
          <h3>纳音古法 <em className="horosa-bazi-mp-tag">禄命·纳音派</em></h3>
          <div className="horosa-bazi-nayin-zhu">
            <span>以年柱为纲</span>
            <strong style={{color:nayinColor(yearEl)}}>{cols[0].p.naying||"—"}</strong>
            <em>命主纳音（不以日干为我）</em>
          </div>
          <div className="horosa-bazi-nayin-rows">
            {cols.map(c=><div className="horosa-bazi-nayin-row" key={c.k}>
              <span className="horosa-bazi-nayin-label">{c.label}</span>
              <strong style={{color:nayinColor(nayinElOf(c.p.naying))}}>{c.p.naying}</strong>
              <em>纳音长生 {c.p.nayingPhase||"—"}</em>
            </div>)}
          </div>
          <div className="horosa-bazi-nayin-chain">
            <span className="horosa-bazi-nayin-chain-label">纳音五行生克</span>
            {cols.map((c,i)=>{
              const el=nayinElOf(c.p.naying);
              return <span className="horosa-bazi-nayin-chain-seg" key={c.k}>
                <b style={{color:nayinColor(el)}}>{el||"—"}</b>
                {i<cols.length-1&&nayinRelate(el,nayinElOf(cols[i+1].p.naying))&&
                  <i className={"rel-"+nayinRelate(el,nayinElOf(cols[i+1].p.naying))}>
                    {nayinRelate(el,nayinElOf(cols[i+1].p.naying))}
                  </i>}
              </span>;
            })}
          </div>
        </section>;
      })()}
      {/* Original FenYe always present for valid ruler/segments regardless of school. */}
      {baziResult.fenYe?.ruler&&Array.isArray(baziResult.fenYe.segments)&&
        <section id="bazi-card-fenye" className="horosa-bazi-info-card horosa-bazi-fenye-card" aria-label="八字月令分野">
          <h3>月令司令（分野·{baziResult.fenYe.versionLabel}）</h3>
          <div className="horosa-bazi-fenye-ruler">
            <span>节后 {baziResult.fenYe.daysAfterJie} 日</span>
            <strong>{baziResult.fenYe.ruler.gan} 司令</strong>
            <em>{baziResult.fenYe.ruler.pos}</em>
          </div>
          <div className="horosa-bazi-fenye-segs">
            {baziResult.fenYe.segments.map((seg:any,i:number)=>{
              const active=seg.gan===baziResult.fenYe.ruler.gan&&
                seg.pos===baziResult.fenYe.ruler.pos&&
                seg.start===baziResult.fenYe.ruler.start;
              return <span key={i} className={"horosa-bazi-fenye-seg "+
                (active?"is-active":"")}>
                <b>{seg.gan}</b><i>{seg.pos}·{seg.days}日</i>
              </span>;
            })}
          </div>
        </section>}

      {showShenSha!==false&&<div id="bazi-card-shensha"><BaZiFlowGodsSection
        four={four} flowSelection={flowSelection} groups={shenshaGroups} tianyiSchool={tianyiSchool}/></div>}
      {/* Three natal auxiliary houses from the unmodified original fourColumns. */}
      <section id="bazi-card-sanyuan" className="horosa-bazi-info-card" aria-label="八字三元宫位">
        <h3>三元宫位</h3>
        <div className="horosa-bazi-info-mini-grid">
          {([
            ["胎元",four.tai],
            ["命宫",four.ming],
            ["身宫",four.shen],
            ["串宫",four.ming12]
          ] as [string,any][]).map(([label,item])=>
            <div key={label}>
              <span>{label}</span>
              <strong>{label==="串宫"?(item?.zhi||""):
                (item?.ganzi||item?.ganZhi||
                  ((item?.stem?.cell||"")+(item?.branch?.cell||"")))}</strong>
            </div>)}
        </div>
      </section>
    </div>
  );
};

export default BaZiAppInfoPanel;
