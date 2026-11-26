import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import React, { useState } from "react";
import starMeaningJson from "../../platform/ziwei/tables/ziweiStarMeaning.json";
import { SI_HUA_MAP, SI_HUA_NAMES, SI_HUA_COLORS } from "./ziweiConstants";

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

export const ZiWeiRulePanel: React.FC = () => {
  const [activeSubTab, setActiveSubTab] = useState<"sihua" | "houses" | "stars" | "fu">("sihua");
  const data = starMeaningJson as any;

  return (
    <div className="horosa-ziwei-rule-container">
      {/* 顶部二级导航 */}
      <RadioGroup<"sihua" | "houses" | "stars" | "fu"> liquidTabs className="horosa-ziwei-rule-subnav flex" aria-label="紫微规则"
        value={activeSubTab} onValueChange={setActiveSubTab}>
        {([
          ["sihua", "天干四化"],
          ["houses", "十二宫论"],
          ["stars", "主辅星情"],
          ["fu", "经典赋文"],
        ] as const).map(([key, label]) => (
          <RadioGroupItem variant="segment" nativeButton render={<button type="button" />}
            key={key}
            value={key}
            className={`rule-subnav-btn ${activeSubTab === key ? "is-active" : ""}`}
          >
            {label}
          </RadioGroupItem>
        ))}
      </RadioGroup>

      <div className="horosa-ziwei-rule-body">
        {/* 1. 天干四化表 */}
        {activeSubTab === "sihua" && (
          <div className="rule-section">
            <div className="rule-section-head">
              <h4>✦ 十干四化对照表</h4>
              <p>生年四化为造化之源，行运四化为时运之机。禄为春生、权为夏长、科为秋收、忌为冬藏。</p>
            </div>

            <div className="sihua-table-card">
              <div className="sihua-table-row head">
                <span>天干</span>
                <span style={{ color: SI_HUA_COLORS["禄"]?.text, background: SI_HUA_COLORS["禄"]?.bg }}>化禄</span>
                <span style={{ color: SI_HUA_COLORS["权"]?.text, background: SI_HUA_COLORS["权"]?.bg }}>化权</span>
                <span style={{ color: SI_HUA_COLORS["科"]?.text, background: SI_HUA_COLORS["科"]?.bg }}>化科</span>
                <span style={{ color: SI_HUA_COLORS["忌"]?.text, background: SI_HUA_COLORS["忌"]?.bg }}>化忌</span>
              </div>
              {Object.entries(SI_HUA_MAP).map(([gan, stars]) => (
                <div key={gan} className="sihua-table-row">
                  <strong className="gan-cell">{gan}干</strong>
                  <span className="star-cell">{stars[0]}</span>
                  <span className="star-cell">{stars[1]}</span>
                  <span className="star-cell">{stars[2]}</span>
                  <span className="star-cell">{stars[3]}</span>
                </div>
              ))}
            </div>

            <div className="sihua-meaning-grid">
              {SI_HUA_NAMES.map((name) => (
                <div key={name} className="sihua-desc-card">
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

        {/* 2. 十二宫论 */}
        {activeSubTab === "houses" && (
          <div className="rule-section">
            <div className="rule-section-head">
              <h4>✦ 十二宫位吉凶主掌</h4>
              <p>十二宫位分主六亲人事与财富事业，三方四正互为表里，不可单宫执一而论。</p>
            </div>
            <div className="houses-meaning-list">
              {Object.entries(data?.houses || {}).map(([house, desc]: any) => (
                <div key={house} className="house-meaning-item">
                  <strong className="house-name-tag">{house}</strong>
                  <span className="house-desc-text">{desc}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 3. 主辅星情 */}
        {activeSubTab === "stars" && (
          <div className="rule-section">
            <div className="rule-section-head">
              <h4>✦ 十四正曜与辅煞星情</h4>
              <p>十四正曜为命盘骨架，吉星为羽翼，煞星为砥砺。庙旺入局则善者益善，失陷遇煞则瑕疵毕现。</p>
            </div>
            <div className="stars-meaning-stack">
              <h5 className="sub-title">十四正曜</h5>
              <div className="stars-grid">
                {Object.entries(data?.mainStars || {}).map(([star, info]: any) => (
                  <div key={star} className="star-card">
                    <div className="star-card-top">
                      <strong className="star-title">{star}</strong>
                      <span className="star-wuxing">{info.wuxing}</span>
                      <span className="star-dou">{info.dou}</span>
                    </div>
                    <div className="star-card-meta">
                      <span>化气：{info.huaqi}</span>
                      <span>司职：{info.zhu}</span>
                    </div>
                    <p className="star-card-xing">{info.xing}</p>
                  </div>
                ))}
              </div>

              <h5 className="sub-title" style={{ marginTop: 16 }}>吉煞杂曜</h5>
              <div className="assist-stars-grid">
                {Object.entries(data?.assistStars || {}).map(([star, text]: any) => (
                  <div key={star} className="assist-item">
                    <strong>{star}</strong>
                    <span>{text}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 4. 经典赋文 */}
        {activeSubTab === "fu" && (
          <div className="rule-section">
            <div className="rule-section-head">
              <h4>✦ 紫微斗数经典赋文选录</h4>
              <p>源自《紫微斗数全书》、《骨髓赋》、《太微赋》等权威典籍传本断语。</p>
            </div>
            <div className="fu-cards-list">
              {TAI_WEI_FU_EXCERPTS.map((fu, idx) => (
                <div key={idx} className="fu-card">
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
