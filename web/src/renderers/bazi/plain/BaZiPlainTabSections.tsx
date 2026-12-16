import React from "react";
import { Compass, Sparkles, TrendingUp, Calendar, ChevronRight } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { WuXingIcon } from "@/components/shared/EasternSymbolIcon";
import { dispatchOracleAsk } from "../../../ai/oracleBridge";
import { BAZI_LIFE_TOPICS, ELEMENT_LIFESTYLE_GUIDES } from "../baziBeginnerInsights";
import { TOKEN_COLOR_MAP, type BaZiPlainViewModel } from "./baziPlainDerived";

export function BaZiPlainPortraitTab({ model }: { model: BaZiPlainViewModel }) {
  const {
    dayProfile,
    dayBranch,
    dayBranchMainGod,
    dayHiddenStems,
    dm,
    verdict,
    samePct,
    otherPct,
    wuxingStat,
    ge,
    cb,
    gejuPlain,
  } = model;

  return (
    <div className="bazi-inspector-tabpanel" role="tabpanel" aria-label="命局画像">
      {dayProfile && (
        <section className="bazi-hero-dm-card" aria-label="日主象意核心卡">
          <div className="bazi-hero-dm-head">
            <div
              className="bazi-hero-dm-seal"
              data-element={dayProfile.elementKey}
              style={{ color: TOKEN_COLOR_MAP[dayProfile.element] }}
            >
              <span className="bazi-hero-dm-stem">{dayProfile.stem}</span>
              <small>{dayProfile.polarity}{dayProfile.element}</small>
            </div>
            <div className="bazi-hero-dm-title">
              <div className="bazi-hero-dm-eyebrow">你的命盘核心 · 日元</div>
              <h3>
                {dayProfile.stem}{dayProfile.element}日主 · {dayProfile.imagery}
              </h3>
              <p className="bazi-hero-dm-tagline">{dayProfile.tagline}</p>
            </div>
          </div>
          <p className="bazi-hero-dm-desc">{dayProfile.traits}</p>
          <div className="bazi-hero-dm-points">
            <div className="bazi-hero-dm-point">
              <strong>天赋优势</strong>
              <span>{dayProfile.strengths}</span>
            </div>
            <div className="bazi-hero-dm-point">
              <strong>平衡提示</strong>
              <span>{dayProfile.reminder}</span>
            </div>
            {dayBranch && dayBranchMainGod && (
              <div className="bazi-hero-dm-point">
                <strong>日支「{dayBranch}」坐{dayBranchMainGod.name}</strong>
                <span>
                  藏干 {dayHiddenStems.join("·")} · 代表内在本质与亲密关系底色：{dayBranchMainGod.role}。
                </span>
              </div>
            )}
          </div>
        </section>
      )}

      {dm && (
        <section className="bazi-simple-card" aria-label="身强身弱能量天平">
          <div className="bazi-simple-card-head">
            <h4>
              <WuXingIcon wuxing={dm.element} size={15} tone="wuxing" />
              <span>能量天平 · {dm.element}日主</span>
            </h4>
            <span className={`bazi-verdict-badge is-${verdict === "身强" ? "strong" : verdict === "身弱" ? "weak" : "neutral"}`}>
              {verdict}
            </span>
          </div>
          <div className="bazi-balance-meter" aria-label={`同党 ${samePct}%，异党 ${otherPct}%`}>
            <div className="bazi-balance-bar">
              <span className="bazi-balance-same" style={{ width: `${Math.max(8, Math.min(92, samePct))}%` }} />
              <span className="bazi-balance-other" style={{ width: `${Math.max(8, Math.min(92, otherPct))}%` }} />
            </div>
            <div className="bazi-balance-labels xy-telemetry-num">
              <span>同党（印比生扶）<b>{samePct}%</b></span>
              <span>异党（食财官耗克）<b>{otherPct}%</b></span>
            </div>
          </div>
          <p className="bazi-simple-explain">
            {verdict === "身强"
              ? "日主自身能量充沛、主见强，喜「泄耗克」（食伤、财星、官杀）来释放才华与成就事业。"
              : verdict === "身弱"
              ? "日主自带细腻敏锐，喜「生扶助力」（印星贵人、比劫同盟）来稳固底气与承接大机遇。"
              : "同党与异党力量相对均衡，格局清纯平和，随大运流年顺势借力即可稳步上扬。"}
          </p>
          {wuxingStat?.dimensions?.summary && (
            <div className="bazi-dim-chip-row">
              {String(wuxingStat.dimensions.summary)
                .split("·")
                .map((seg, i) => {
                  const isMiss = seg.includes("失") || seg.includes("不");
                  return (
                    <span key={i} className={`bazi-dim-chip ${isMiss ? "is-miss" : "is-got"}`}>
                      {seg.trim()}
                    </span>
                  );
                })}
            </div>
          )}
        </section>
      )}

      {ge && (
        <section className="bazi-simple-card" aria-label="月令格局速读">
          <div className="bazi-simple-card-head">
            <h4>
              <Compass size={14} aria-hidden="true" />
              <span>月令正格 · {ge.name}</span>
            </h4>
            {cb?.verdict && (
              <span className={`bazi-verdict-badge is-${cb.verdict === "成格" ? "strong" : cb.verdict === "破格" ? "weak" : "neutral"}`}>
                {cb.verdict}
              </span>
            )}
          </div>
          <p className="bazi-simple-explain">{gejuPlain}</p>
          {cb?.reason && <p className="bazi-simple-subnote">格局细判：{cb.reason}</p>}
        </section>
      )}
    </div>
  );
}

export function BaZiPlainWuxingTab({ model }: { model: BaZiPlainViewModel }) {
  const { strongestEl, scores, xiElements, jiElements, weakEls, primarySchool, xiText, jiText } = model;

  return (
    <div className="bazi-inspector-tabpanel" role="tabpanel" aria-label="五行喜忌">
      <section className="bazi-simple-card" aria-label="五行能量分布">
        <div className="bazi-simple-card-head">
          <h4>五行能量分布</h4>
          {strongestEl && (
            <span className="bazi-simple-tag">
              主旺：{strongestEl.label}（{strongestEl.percent}%）
            </span>
          )}
        </div>
        <div className="bazi-wuxing-meter-list">
          {scores.map((s) => {
            const col = TOKEN_COLOR_MAP[s.label] || "var(--xy-text)";
            const isXi = xiElements.includes(s.label);
            const isJi = jiElements.includes(s.label);
            return (
              <div key={s.key} className="bazi-wuxing-meter-row">
                <span className="bazi-wuxing-meter-el inline-flex items-center gap-1" style={{ color: col }}>
                  <WuXingIcon wuxing={s.label} size={13} />
                  <span>{s.label}</span>
                </span>
                <div className="bazi-wuxing-meter-track">
                  <div
                    className="bazi-wuxing-meter-fill"
                    style={{ width: `${Math.max(4, s.percent)}%`, background: col }}
                  />
                </div>
                <span className="bazi-wuxing-meter-pct xy-telemetry-num">{s.percent}%</span>
                <span className={`bazi-wuxing-role-tag ${isXi ? "is-xi" : isJi ? "is-ji" : ""}`}>
                  {isXi ? "喜用" : isJi ? "忌偏" : "平"}
                </span>
              </div>
            );
          })}
        </div>
        {weakEls.length > 0 && (
          <p className="bazi-simple-subnote">
            偏弱五行：{weakEls.map((w) => `${w.label}（${w.percent}%）`).join("、")} —— 并非缺什么就必须盲目补什么，应以喜用神为主。
          </p>
        )}
      </section>

      <section className="bazi-simple-card" aria-label="喜用神与忌神生活指引">
        <div className="bazi-simple-card-head">
          <h4>喜用神 · 生活化调和参考</h4>
          <span className="bazi-simple-tag">{primarySchool?.school || "扶抑基准"}</span>
        </div>
        <div className="bazi-xiji-summary-pills">
          <div className="bazi-xiji-pill is-xi">
            <small>喜用参考</small>
            <strong>{xiText}</strong>
          </div>
          <div className="bazi-xiji-pill is-ji">
            <small>忌神提示</small>
            <strong>{jiText}</strong>
          </div>
        </div>

        {xiElements.length > 0 && (
          <div className="bazi-lifestyle-list">
            {xiElements.slice(0, 3).map((el) => {
              const guide = ELEMENT_LIFESTYLE_GUIDES[el];
              if (!guide) return null;
              return (
                <div key={el} className="bazi-lifestyle-item">
                  <div className="bazi-lifestyle-head">
                    <strong style={{ color: TOKEN_COLOR_MAP[el] }}>喜「{el}」元素</strong>
                    <span>方位：{guide.direction}</span>
                  </div>
                  <p><b>色系：</b>{guide.colors}</p>
                  <p><b>契合领域：</b>{guide.fields}</p>
                  <p><b>日常调和：</b>{guide.habit}</p>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

export function BaZiPlainLuckTab({ model }: { model: BaZiPlainViewModel }) {
  const {
    luckGanzi,
    luckSub,
    luckStem,
    luckBranch,
    luckStemGod,
    luckBranchGod,
    yearNum,
    yearGanzi,
    yearStemGod,
    yearBranchGod,
    yearTriggers,
    topicCtx,
  } = model;

  return (
    <div className="bazi-inspector-tabpanel" role="tabpanel" aria-label="岁运锦囊">
      <section className="bazi-simple-card" aria-label="当前大运与流年解读">
        <div className="bazi-simple-card-head">
          <h4>
            <TrendingUp size={14} aria-hidden="true" />
            <span>当前十年大运 · {luckGanzi || "—"}</span>
          </h4>
          {luckSub && <span className="bazi-simple-tag">{luckSub}</span>}
        </div>
        {luckStemGod || luckBranchGod ? (
          <div className="bazi-luck-explain-block">
            <div className="bazi-luck-god-badges">
              {luckStemGod && (
                <span className="bazi-luck-god-pill">
                  前五年（天干{luckStem}）· {luckStemGod.name}
                </span>
              )}
              {luckBranchGod && (
                <span className="bazi-luck-god-pill">
                  后五年（地支{luckBranch}）· {luckBranchGod.name}
                </span>
              )}
            </div>
            {luckStemGod && <p className="bazi-simple-explain">{luckStemGod.luckHint}</p>}
            {luckBranchGod && luckBranchGod.name !== luckStemGod?.name && (
              <p className="bazi-simple-subnote">大运地支底色：{luckBranchGod.luckHint}</p>
            )}
          </div>
        ) : (
          <p className="bazi-simple-explain">
            当前处于童限小运阶段，以原生家庭呵护与基础成长为主。可在左侧流盘点选任意一步十年大运查看走势。
          </p>
        )}
      </section>

      <section className="bazi-simple-card" aria-label="当前流年焦点">
        <div className="bazi-simple-card-head">
          <h4>
            <Calendar size={14} aria-hidden="true" />
            <span>所选流年 · {yearNum ? `${yearNum}年 ` : ""}{yearGanzi || "—"}</span>
          </h4>
          <ShadcnButton
            type="button"
            size="xs"
            variant="secondary"
            onClick={() =>
              dispatchOracleAsk({
                label: `详批 ${topicCtx.yearText} 流年`,
                prompt: BAZI_LIFE_TOPICS[3].promptBuilder(topicCtx),
                technique: "bazi",
                anchor: `${yearNum || ""}${yearGanzi}`,
              })
            }
          >
            <Sparkles size={12} aria-hidden="true" />
            <span>问此年</span>
          </ShadcnButton>
        </div>
        {(yearStemGod || yearBranchGod) && (
          <div className="bazi-luck-explain-block">
            <div className="bazi-luck-god-badges">
              {yearStemGod && (
                <span className="bazi-luck-god-pill">
                  年度主星 · {yearStemGod.name}
                </span>
              )}
              {yearBranchGod && (
                <span className="bazi-luck-god-pill">
                  年度地支 · {yearBranchGod.name}
                </span>
              )}
            </div>
            {yearStemGod && <p className="bazi-simple-explain">{yearStemGod.luckHint}</p>}
          </div>
        )}

        {yearTriggers.length > 0 ? (
          <div className="bazi-year-triggers">
            <div className="bazi-year-triggers-head">与本命原局的直接引动</div>
            {yearTriggers.map((t, i) => (
              <div key={i} className={`bazi-year-trigger-item is-${t.kind}`}>
                {t.text}
              </div>
            ))}
          </div>
        ) : (
          <p className="bazi-simple-subnote">
            所选流年地支与原局四支无直接六冲或六合，整体节奏偏平稳渐进，适合按自身既定计划推进。
          </p>
        )}
      </section>
    </div>
  );
}

export function BaZiPlainTopicsTab({ model }: { model: BaZiPlainViewModel }) {
  const { topicCtx } = model;
  return (
    <div className="bazi-inspector-tabpanel" role="tabpanel" aria-label="问策解读">
      <section className="bazi-simple-card" aria-label="人生主题一键问AI">
        <div className="bazi-simple-card-head">
          <h4>
            <Sparkles size={14} aria-hidden="true" />
            <span>按人生主题深度解读</span>
          </h4>
          <span className="bazi-simple-tag">已带入四柱与当前岁运</span>
        </div>
        <div className="bazi-life-topics-grid">
          {BAZI_LIFE_TOPICS.map((topic) => (
            <button
              key={topic.id}
              type="button"
              className="bazi-life-topic-btn"
              onClick={() =>
                dispatchOracleAsk({
                  label: `八字 · ${topic.title}`,
                  prompt: topic.promptBuilder(topicCtx),
                  technique: "bazi",
                  anchor: topic.title,
                })
              }
            >
              <div className="bazi-life-topic-copy">
                <strong>{topic.title}</strong>
                <small>{topic.subtitle}</small>
              </div>
              <ChevronRight size={14} aria-hidden="true" className="bazi-life-topic-arrow" />
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
