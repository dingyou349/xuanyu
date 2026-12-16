import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Search, MapPin } from "lucide-react";
import React, { useMemo, useState } from "react";
import starMeaningJson from "../../platform/ziwei/tables/ziweiStarMeaning.json";
import {
  SI_HUA_MAP,
  SI_HUA_NAMES,
  SI_HUA_COLORS,
  type ZiWeiHouseData,
} from "./ziweiConstants";
import type { SiHuaTable } from "./ziweiDisplayOverrides";

interface ZiWeiMainStarMeaning {
  wuxing: string;
  dou: string;
  huaqi: string;
  zhu: string;
  xing: string;
}

interface ZiWeiStarMeaningTable {
  mainStars?: Record<string, ZiWeiMainStarMeaning>;
  assistStars?: Record<string, string>;
  sihua?: Record<string, string>;
  houses?: Record<string, string>;
}

const STAR_MEANING_DATA = starMeaningJson as unknown as ZiWeiStarMeaningTable;

const TAI_WEI_FU_EXCERPTS = [
  {
    title: "太微赋（精粹）",
    text: "斗数至玄，察微知著。先观命身之主，次审三合之宫。紫微居午无杀凑，格名极向离明；天府临戌无羊破，位至三公。日月同临，佐九重于尧殿；贪武同度，早年播誉于诸侯。杀破廉贪为开创之将，机月同梁作经纶之士。逢吉则富贵扬名，遇煞则劳碌奔波。",
  },
  {
    title: "骨髓赋（精粹）",
    text: "太极动而生阴阳，乾坤运而设星宿。欲晓生平祸福，先观命里吉凶。三奇嘉会，处世必成栋梁；紫府同宫，终生福禄绵远。文昌文曲，才高八斗于翰林；天魁天钺，常遇贵人于仕途。巨日同宫，官封三代；火贪一宿，威震边疆。煞忌重逢，纵吉亦需谨慎；凶星会照，运晦宜修心德。",
  },
  {
    title: "诸星问答论（精粹）",
    text: "问紫微所主若何？答曰：紫微为北斗主星，属己土，在天为帝座，在人为主君。最喜百官朝拱，左右昌曲相扶，天府禄存相映。若无辅佐而独居，谓之孤君，纵使聪明亦多劳心。问天机所主若何？答曰：天机属乙木，南斗善星，司智慧谋略，动静不常，逢权禄则智谋超群。",
  },
];

export interface ZiWeiRulePanelProps {
  /** 当前生效的四化表（随所选流派或自定义四化实时联动）。 */
  sihuaMap?: SiHuaTable;
  /** 当前四化流派名称标注。 */
  sihuaSchoolLabel?: string;
  /** 本盘生年天干，用于高亮四化对照表对应行。 */
  birthYearGan?: string;
  /** 当前盘十二宫映射，用于在星情/宫论中标注本盘落宫并支持点击跳盘。 */
  houseByZi?: Map<number, ZiWeiHouseData>;
  /** 点击落宫徽章跳转高亮左侧盘面。 */
  onSelectZi?: (ziIdx: number) => void;
}

export const ZiWeiRulePanel: React.FC<ZiWeiRulePanelProps> = ({
  sihuaMap,
  sihuaSchoolLabel,
  birthYearGan,
  houseByZi,
  onSelectZi,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<"sihua" | "houses" | "stars" | "fu">("sihua");
  const [starQuery, setStarQuery] = useState("");
  const data = STAR_MEANING_DATA;

  const activeTable = sihuaMap || SI_HUA_MAP;

  // 索引本盘每颗星与每个宫名对应的地支位置（实现参考资料 ↔ 盘面双向联动）
  const { starLocationMap, houseLocationMap } = useMemo(() => {
    const sMap = new Map<string, { zi: number; palaceName: string; starlight?: string }>();
    const hMap = new Map<string, { zi: number; ganzi: string }>();
    if (houseByZi) {
      for (const [zi, house] of houseByZi.entries()) {
        hMap.set(house.name, { zi, ganzi: house.ganzi });
        const allStars = [
          ...(house.starsMain || []),
          ...(house.starsAssist || []),
          ...(house.starsEvil || []),
        ];
        for (const st of allStars) {
          if (st?.name && !sMap.has(st.name)) {
            sMap.set(st.name, { zi, palaceName: house.name, starlight: st.starlight });
          }
        }
      }
    }
    return { starLocationMap: sMap, houseLocationMap: hMap };
  }, [houseByZi]);

  const query = starQuery.trim().toLowerCase();
  const filteredMainStars = useMemo(() => {
    const entries = Object.entries(data?.mainStars || {});
    if (!query) return entries;
    return entries.filter(([star, info]) =>
      `${star} ${info?.wuxing || ""} ${info?.dou || ""} ${info?.huaqi || ""} ${info?.zhu || ""} ${info?.xing || ""}`
        .toLowerCase()
        .includes(query),
    );
  }, [data?.mainStars, query]);

  const filteredAssistStars = useMemo(() => {
    const entries = Object.entries(data?.assistStars || {}) as [string, string][];
    if (!query) return entries;
    return entries.filter(([star, text]) =>
      `${star} ${text || ""}`.toLowerCase().includes(query),
    );
  }, [data?.assistStars, query]);

  return (
    <div className="xuanyu-ziwei-rule-container ziwei-rule-v2">
      {/* 顶部二级导航 */}
      <RadioGroup<"sihua" | "houses" | "stars" | "fu">
        liquidTabs
        data-variant="sub-segmented"
        data-shape="rounded"
        className="xuanyu-ziwei-rule-subnav ziwei-rule-v2-subnav flex w-full"
        aria-label="紫微规则"
        value={activeSubTab}
        onValueChange={setActiveSubTab}
      >
        {(
          [
            ["sihua", "天干四化"],
            ["houses", "十二宫论"],
            ["stars", "主辅星情"],
            ["fu", "经典赋文"],
          ] as const
        ).map(([key, label]) => (
          <RadioGroupItem
            variant="segment"
            nativeButton
            render={<button type="button" />}
            key={key}
            value={key}
            className={`rule-subnav-btn ${activeSubTab === key ? "is-active" : ""}`}
          >
            {label}
          </RadioGroupItem>
        ))}
      </RadioGroup>

      <div className="xuanyu-ziwei-rule-body">
        {/* 1. 天干四化表（实时联动所选流派 + 高亮生年干） */}
        {activeSubTab === "sihua" && (
          <div className="rule-section ziwei-rule-card-v2">
            <div className="rule-section-head ziwei-rule-head-v2">
              <div className="ziwei-rule-head-top">
                <h4>✦ 十干四化对照表</h4>
                {sihuaSchoolLabel && (
                  <span className="ziwei-rule-school-badge" data-testid="ziwei-rule-sihua-school">
                    {sihuaSchoolLabel}
                  </span>
                )}
              </div>
              <p>生年四化为造化之源，行运四化为时运之机。禄为春生、权为夏长、科为秋收、忌为冬藏。</p>
            </div>

            <div className="sihua-table-card ziwei-sihua-table-v2">
              <div className="sihua-table-row head">
                <span>天干</span>
                {SI_HUA_NAMES.map((hua) => (
                  <span
                    key={hua}
                    className="ziwei-sihua-th-badge"
                    style={{ color: SI_HUA_COLORS[hua]?.text, background: SI_HUA_COLORS[hua]?.bg }}
                  >
                    化{hua}
                  </span>
                ))}
              </div>
              {Object.entries(activeTable).map(([gan, stars]) => {
                const isBirthGan = Boolean(birthYearGan && gan === birthYearGan);
                return (
                  <div
                    key={gan}
                    className={`sihua-table-row ${isBirthGan ? "is-birth-gan-row" : ""}`}
                    data-birth-gan={isBirthGan ? "true" : undefined}
                  >
                    <strong className="gan-cell">
                      {gan}干
                      {isBirthGan && <em className="ziwei-birth-gan-tag">生年</em>}
                    </strong>
                    {stars.slice(0, 4).map((starName, idx) => {
                      const loc = starLocationMap.get(starName);
                      if (loc && onSelectZi) {
                        return (
                          <button
                            key={`${gan}-${idx}`}
                            type="button"
                            className="star-cell ziwei-rule-star-link"
                            title={`本盘落${loc.palaceName}（点击跳转）`}
                            onClick={() => onSelectZi(loc.zi)}
                          >
                            {starName}
                          </button>
                        );
                      }
                      return (
                        <span key={`${gan}-${idx}`} className="star-cell">
                          {starName}
                        </span>
                      );
                    })}
                  </div>
                );
              })}
            </div>

            <div className="sihua-meaning-grid">
              {SI_HUA_NAMES.map((name) => (
                <div key={name} className="sihua-desc-card ziwei-sihua-desc-v2">
                  <div
                    className="sihua-desc-badge"
                    style={{
                      backgroundColor: SI_HUA_COLORS[name]?.bg,
                      color: SI_HUA_COLORS[name]?.text,
                    }}
                  >
                    化{name}
                  </div>
                  <p>{data?.sihua?.[name] || ""}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 2. 十二宫论（可点跳盘面对应宫位） */}
        {activeSubTab === "houses" && (
          <div className="rule-section ziwei-rule-card-v2">
            <div className="rule-section-head ziwei-rule-head-v2">
              <h4>✦ 十二宫位吉凶主掌</h4>
              <p>十二宫位分主六亲人事与财富事业，三方四正互为表里，点击宫位可定位命盘宫位对照。</p>
            </div>
            <div className="houses-meaning-list">
              {Object.entries(data?.houses || {}).map(([house, desc]) => {
                const loc = houseLocationMap.get(house);
                return (
                  <div key={house} className="house-meaning-item ziwei-house-meaning-v2">
                    <div className="ziwei-house-meaning-top">
                      <strong className="house-name-tag">{house}</strong>
                      {loc && onSelectZi && (
                        <button
                          type="button"
                          className="ziwei-rule-loc-pill"
                          onClick={() => onSelectZi(loc.zi)}
                        >
                          <MapPin size={10} aria-hidden="true" />
                          本盘 {loc.ganzi}
                        </button>
                      )}
                    </div>
                    <span className="house-desc-text">{desc}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 3. 主辅星情（支持实时搜索 + 本盘落宫直跳） */}
        {activeSubTab === "stars" && (
          <div className="rule-section ziwei-rule-card-v2">
            <div className="rule-section-head ziwei-rule-head-v2">
              <h4>✦ 十四正曜与辅煞星情</h4>
              <p>十四正曜为命盘骨架，吉星为羽翼，煞星为砥砺；点「本盘落宫」可定位命盘宫位查看。</p>
            </div>

            <div className="ziwei-rule-search-box">
              <Search size={13} aria-hidden="true" className="ziwei-rule-search-icon" />
              <Input
                unstyled
                type="search"
                className="ziwei-rule-search-input"
                aria-label="搜索星曜名称或司职"
                placeholder="搜索星名、五行或司职（如：紫微 / 财帛）…"
                value={starQuery}
                onChange={(e) => setStarQuery(e.target.value)}
              />
            </div>

            <div className="stars-meaning-stack">
              {filteredMainStars.length > 0 && (
                <>
                  <h5 className="sub-title">十四正曜（{filteredMainStars.length}）</h5>
                  <div className="stars-grid">
                    {filteredMainStars.map(([star, info]) => {
                      const loc = starLocationMap.get(star);
                      return (
                        <div key={star} className="star-card ziwei-rule-star-card-v2">
                          <div className="star-card-top">
                            <strong className="star-title">{star}</strong>
                            <span className="star-wuxing">{info.wuxing}</span>
                            <span className="star-dou">{info.dou}</span>
                            {loc && onSelectZi && (
                              <button
                                type="button"
                                className="ziwei-rule-loc-pill"
                                onClick={() => onSelectZi(loc.zi)}
                              >
                                <MapPin size={10} aria-hidden="true" />
                                {loc.palaceName}
                                {loc.starlight ? `·${loc.starlight}` : ""}
                              </button>
                            )}
                          </div>
                          <div className="star-card-meta">
                            <span>化气：{info.huaqi}</span>
                            <span>司职：{info.zhu}</span>
                          </div>
                          <p className="star-card-xing">{info.xing}</p>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}

              {filteredAssistStars.length > 0 && (
                <>
                  <h5 className="sub-title ziwei-rule-sub-gap">
                    吉煞杂曜（{filteredAssistStars.length}）
                  </h5>
                  <div className="assist-stars-grid">
                    {filteredAssistStars.map(([star, text]) => {
                      const loc = starLocationMap.get(star);
                      return (
                        <div key={star} className="assist-item ziwei-assist-item-v2">
                          <div className="ziwei-assist-item-head">
                            <strong>{star}</strong>
                            {loc && onSelectZi && (
                              <button
                                type="button"
                                className="ziwei-rule-loc-pill"
                                onClick={() => onSelectZi(loc.zi)}
                              >
                                {loc.palaceName}
                              </button>
                            )}
                          </div>
                          <span>{text}</span>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}

              {filteredMainStars.length === 0 && filteredAssistStars.length === 0 && (
                <p className="ziwei-plain-empty-note">未找到匹配「{starQuery}」的星曜词条。</p>
              )}
            </div>
          </div>
        )}

        {/* 4. 经典赋文 */}
        {activeSubTab === "fu" && (
          <div className="rule-section ziwei-rule-card-v2">
            <div className="rule-section-head ziwei-rule-head-v2">
              <h4>✦ 紫微斗数经典赋文选录</h4>
              <p>源自《紫微斗数全书》、《骨髓赋》、《太微赋》等权威典籍传本断语。</p>
            </div>
            <div className="fu-cards-list">
              {TAI_WEI_FU_EXCERPTS.map((fu, idx) => (
                <div key={idx} className="fu-card ziwei-fu-card-v2">
                  <h5 className="fu-card-title">{fu.title}</h5>
                  <p className="fu-card-text">{fu.text}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
