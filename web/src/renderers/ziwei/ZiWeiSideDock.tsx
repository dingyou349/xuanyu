import { Button as ShadcnButton } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import React from "react";
import {
  DI_ZI,
  NA_YIN_MAP,
  SI_HUA_COLORS,
  type ZiWeiChartData,
  type ZiWeiHouseData,
} from "./ziweiConstants";

export interface ZiWeiLimitItem {
  originalIndex: number;
  ziIndex: number;
  name: string;
  ganzi: string;
  direction?: [number, number];
}

export interface ZiWeiSideDockProps {
  chartData: ZiWeiChartData;
  /** 盘名（原版「基本信息」姓名行）。 */
  name?: string;
  currentHouse?: ZiWeiHouseData;
  houseByZi: Map<number, ZiWeiHouseData>;
  limitsList: ZiWeiLimitItem[];
  selectedLimitIdx: number | null;
  onSelectLimit: (limitIdx: number, ziIdx: number) => void;
  onResetLimit: () => void;
  sangheDuiGong: { dui: number; san1: number; san2: number };
  onSelectZi: (ziIdx: number) => void;
  getStarHuaBadges: (
    starName: string,
    houseGanzi: string,
  ) => { type: string; isSelf?: boolean }[];
}

export const ZiWeiSideDock: React.FC<ZiWeiSideDockProps> = ({
  chartData,
  name,
  currentHouse,
  houseByZi,
  limitsList,
  selectedLimitIdx,
  onSelectLimit,
  onResetLimit,
  sangheDuiGong,
  onSelectZi,
  getStarHuaBadges,
}) => {
  const nl: any = typeof chartData.nongli === "object" ? chartData.nongli : {};
  const genderText = (() => {
    const rawG = String(chartData.gender || "").toLowerCase();
    const isFemale = rawG === "female" || rawG === "女" || rawG === "坤造" || rawG === "阴女";
    const rawPol = String(chartData.yearPolar || "").toLowerCase();
    const isYang = rawPol === "positive" || rawPol === "阳" || rawPol.includes("阳");
    return `${isYang ? "阳" : "阴"}${isFemale ? "女" : "男"}`;
  })();
  const lunarText = (() => {
    if (!nl || (!nl.year && !nl.yearGanZi)) return "-";
    const yearText = nl.yearGanZi || nl.year || "";
    const timeText = String(nl.time || "");
    const hourText = timeText.length >= 2 ? `${timeText.slice(-1)}时` : timeText;
    return `${yearText}年 ${nl.month || ""} ${nl.day || ""} ${hourText}`.replace(/\s+/g, " ").trim();
  })();
  const solarText = nl?.birth || chartData.birth || "-";
  const fp: any = chartData.fourPillars;
  const pillars = typeof fp === "string"
    ? fp.trim().split(/\s+/)
    : fp && typeof fp === "object"
      ? [fp.year, fp.month, fp.day, fp.time]
      : [];

  return (
    <div className="ziwei-side-dock">
      {/* 0. 基本信息 + 四柱 (原版命盘页签信息卡) */}
      <div className="side-card zw-basic-card">
        <div className="side-card-header">
          <h5>基本信息</h5>
        </div>
        <div className="zw-basic-grid">
          <div><span>姓名</span><strong>{name || "匿名"}</strong></div>
          <div><span>命主</span><strong>{chartData.lifeMaster || "-"}</strong></div>
          <div><span>身主</span><strong>{chartData.bodyMaster || "-"}</strong></div>
          <div><span>子斗</span><strong>{chartData.zidou || "-"}</strong></div>
          <div><span>斗君</span><strong>{chartData.doujun || "-"}</strong></div>
          <div><span>命局</span><strong>{`${genderText} ${chartData.wuxingJuText || "-"}`}</strong></div>
          {/* 命宫 / 身宫：原先只在上方元数据横条里显示，而该横条已按用户要求移除（其余字段与下面重复）。
              这一项右栏原本没有，故连同 data-testid 一起搬到这里 —— 测试按 testid 查，不受影响。 */}
          {Number.isInteger(Number(chartData.lifeHouseIndex)) && (
            <div data-testid="ziwei-backend-house-index">
              <span>命宫/身宫</span>
              <strong>
                {`${(chartData.houses || [])[Number(chartData.lifeHouseIndex)]?.name || "未取数"} / ${
                  (chartData.houses || [])[Number(chartData.bodyHouseIndex)]?.name || "未取数"
                }`}
              </strong>
            </div>
          )}
          <div><span>{chartData.timeAlg === 0 ? "真太阳时" : "直接时间"}</span><strong>{solarText}</strong></div>
          <div><span>农历</span><strong>{lunarText}</strong></div>
          <div><span>时区</span><strong>{(chartData as any).zone || "-"}</strong></div>
          <div><span>经纬度</span><strong>{`${(chartData as any).lon ?? "-"}，${(chartData as any).lat ?? "-"}`}</strong></div>
        </div>
        <div className="zw-basic-pillars" aria-label="四柱">
          {["年", "月", "日", "时"].map((label, idx) => (
            <div key={label} className="zw-basic-pillar">
              <span>{label}</span>
              <strong>{pillars[idx] || "-"}</strong>
            </div>
          ))}
        </div>
      </div>

      {/* 1. 行运大限 12 宫矩阵 (对齐 PC 右侧大限表) */}
      <div className="side-card limits-matrix-card">
        <div className="side-card-header">
          <h5>✦ 行运大限 (十年一限)</h5>
          {selectedLimitIdx !== null && (
            <ShadcnButton unstyled
              type="button"
              className="reset-limit-btn"
              onClick={onResetLimit}
            >
              复位原盘
            </ShadcnButton>
          )}
        </div>

        <RadioGroup<number | null> className="limits-grid-cells" aria-label="行运大限" value={selectedLimitIdx}
          onValueChange={index => {
            if (index !== null && limitsList[index]) onSelectLimit(index, limitsList[index].ziIndex);
          }}>
          {limitsList.map((item, lIdx) => {
            const isActive = selectedLimitIdx === lIdx;
            return (
              <RadioGroupItem variant="segment" nativeButton render={<button type="button" />}
                key={`limit-${lIdx}`}
                value={lIdx}
                className={`limit-cell-btn ${isActive ? "active-limit" : ""}`}
                onClick={() => { if (isActive) onSelectLimit(lIdx, item.ziIndex); }}
              >
                <span className="limit-age">
                  {item.direction?.[0]} ~ {item.direction?.[1]}
                </span>
                <strong className="limit-name">{item.ganzi}限</strong>
              </RadioGroupItem>
            );
          })}
        </RadioGroup>
      </div>

      {/* 2. 选中宫位详尽透镜 */}
      {currentHouse && (
        <div className="side-card palace-detail-card">
          <div className="side-card-header">
            <div className="detail-title-group">
              <h3>{currentHouse.name}</h3>
              <span className="badge-ganzi">{currentHouse.ganzi}</span>
              <span className="badge-nayin">
                {NA_YIN_MAP[currentHouse.ganzi] || ""}
              </span>
            </div>
            <div className="detail-badges">
              {currentHouse.isLife && <span className="tag-gold">命宫极位</span>}
              {currentHouse.isBody && <span className="tag-cyan">身宫同缠</span>}
            </div>
          </div>

          {/* 星曜详表 */}
          <div className="detail-stars-list">
            <div className="stars-category-section">
              <span className="cat-title">主星甲曜</span>
              <div className="cat-stars">
                {Array.isArray(currentHouse.starsMain) &&
                currentHouse.starsMain.length > 0 ? (
                  currentHouse.starsMain.map((s, idx) => {
                    const badges = getStarHuaBadges(s.name, currentHouse.ganzi);
                    const effectiveHua =
                      s.sihua || (badges.length > 0 ? badges[0].type : undefined);
                    const specText = [s.name, s.starlight, effectiveHua]
                      .filter((v) => typeof v === "string")
                      .join(" · ");
                    return (
                      <div key={idx} className="star-detail-chip main">
                        <span
                          className="star-spec-text"
                          style={{ fontWeight: 600 }}
                        >
                          {specText}
                        </span>
                        {badges.map((b, bi) => (
                          <span
                            key={bi}
                            className="hua-tag"
                            style={{
                              backgroundColor: SI_HUA_COLORS[b.type]?.bg,
                              color: SI_HUA_COLORS[b.type]?.text,
                            }}
                          >
                            {b.type}
                          </span>
                        ))}
                      </div>
                    );
                  })
                ) : (
                  <span className="empty-stars-text">空宫 (无甲级主星)</span>
                )}
              </div>
            </div>

            <div className="stars-category-section">
              <span className="cat-title">六吉与辅曜</span>
              <div className="cat-stars">
                {Array.isArray(currentHouse.starsAssist) &&
                currentHouse.starsAssist.length > 0 ? (
                  currentHouse.starsAssist.map((s, idx) => (
                    <span key={idx} className="star-detail-chip assist">
                      {s.name}
                    </span>
                  ))
                ) : (
                  <span className="empty-stars-text">—</span>
                )}
              </div>
            </div>

            <div className="stars-category-section">
              <span className="cat-title">六煞与刑耗</span>
              <div className="cat-stars">
                {Array.isArray(currentHouse.starsEvil) &&
                currentHouse.starsEvil.length > 0 ? (
                  currentHouse.starsEvil.map((s, idx) => (
                    <span key={idx} className="star-detail-chip evil">
                      {s.name}
                    </span>
                  ))
                ) : (
                  <span className="empty-stars-text">无凶煞入度</span>
                )}
              </div>
            </div>

            {Array.isArray(currentHouse.starsOthersGood) && currentHouse.starsOthersGood.length > 0 && (
              <div className="stars-category-section">
                <span className="cat-title">杂曜吉曜</span>
                <div className="cat-stars">
                  {currentHouse.starsOthersGood.map((s, idx) => (
                    <span key={idx} className="star-detail-chip assist minor-good">
                      {s.name}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {Array.isArray(currentHouse.starsOthersBad) && currentHouse.starsOthersBad.length > 0 && (
              <div className="stars-category-section">
                <span className="cat-title">杂曜凶煞</span>
                <div className="cat-stars">
                  {currentHouse.starsOthersBad.map((s, idx) => (
                    <span key={idx} className="star-detail-chip evil minor-bad">
                      {s.name}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {Array.isArray(currentHouse.starsSmall) && currentHouse.starsSmall.length > 0 && (
              <div className="stars-category-section">
                <span className="cat-title">流曜神煞</span>
                <div className="cat-stars">
                  {currentHouse.starsSmall.map((s, idx) => (
                    <span key={idx} className="star-detail-chip small">
                      {s.name}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 三方四正对应宫位卡片 */}
          <div className="sanhe-duigong-preview">
            <span className="preview-title">✦ 三方四正拱照联动</span>
            <div className="preview-chips-row">
              <ShadcnButton unstyled type="button"
                className="aspect-chip dui"
                onClick={() => onSelectZi(sangheDuiGong.dui)}
              >
                <span className="rel">对冲</span>
                <strong>{houseByZi.get(sangheDuiGong.dui)?.name}</strong>
                <small>({DI_ZI[sangheDuiGong.dui]})</small>
              </ShadcnButton>
              <ShadcnButton unstyled type="button"
                className="aspect-chip san"
                onClick={() => onSelectZi(sangheDuiGong.san1)}
              >
                <span className="rel">三合一</span>
                <strong>{houseByZi.get(sangheDuiGong.san1)?.name}</strong>
                <small>({DI_ZI[sangheDuiGong.san1]})</small>
              </ShadcnButton>
              <ShadcnButton unstyled type="button"
                className="aspect-chip san"
                onClick={() => onSelectZi(sangheDuiGong.san2)}
              >
                <span className="rel">三合二</span>
                <strong>{houseByZi.get(sangheDuiGong.san2)?.name}</strong>
                <small>({DI_ZI[sangheDuiGong.san2]})</small>
              </ShadcnButton>
            </div>
          </div>
        </div>
      )}

      {/* 3. 格局与断语列表 (若有) */}
      {Array.isArray(chartData.patterns) && chartData.patterns.length > 0 && (
        <div className="side-card patterns-side-card">
          <div className="side-card-header">
            <h5>✦ 命造格局 ({chartData.patterns.length})</h5>
          </div>
          <div className="patterns-scroll-list">
            {chartData.patterns.map((pt, pIdx) => (
              <div
                key={`p-${pIdx}`}
                className={`pattern-bubble ${
                  pt.category === "破格" ? "broken" : "good"
                }`}
              >
                <div className="pattern-top">
                  <strong>{pt.name}</strong>
                  <span className="pat-cat">{pt.category || "成格"}</span>
                </div>
                {pt.duanyi && <p className="pat-duan">{pt.duanyi}</p>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
