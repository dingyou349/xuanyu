import { preferredScrollBehavior } from "@/design/motion";
import { Button as ShadcnButton } from "@/components/ui/button";
import { useMemo, useState } from "react";
import type { ModuleDefinition } from "./types";
import {
  METAPHYSICAL_REALMS,
  TECHNIQUE_METADATA,
  getRealmForModule,
} from "./domainRegistry";
import { buildHuangliDay } from "./platform/calendar/huangliDay.js";

// Helper to compute Western Zodiac constellation from month and day
export function getZodiacSign(month: number, day: number): string {
  const dates = [20, 19, 21, 20, 21, 22, 23, 23, 23, 24, 23, 22];
  const signs = [
    "摩羯座", "水瓶座", "双鱼座", "白羊座", "金牛座", "双子座",
    "巨蟹座", "狮子座", "处女座", "天秤座", "天蝎座", "射手座"
  ];
  const index = day < dates[month - 1] ? (month - 1) % 12 : month % 12;
  return signs[index];
}

// Real-time astronomical lunar phase and cosmic snapshot helper
export function getRealtimeCosmicSnapshot() {
  const now = new Date();
  const ref = new Date(Date.UTC(2000, 0, 6, 18, 14, 0)).getTime();
  const diffDays = (now.getTime() - ref) / (1000 * 60 * 60 * 24);
  const synodicMonth = 29.530588853;
  const moonAge = ((diffDays % synodicMonth) + synodicMonth) % synodicMonth;
  const illumination = Math.round(((1 - Math.cos((2 * Math.PI * moonAge) / synodicMonth)) / 2) * 100);

  // 月相以名称陈述（新月/上弦/满月…），不用 emoji：字形随系统字体漂移，也破坏节气版式。
  let phaseName = "新月";
  if (moonAge < 1.84 || moonAge >= 27.68) {
    phaseName = "新月";
  } else if (moonAge < 7.38) {
    phaseName = "蛾眉月";
  } else if (moonAge < 9.22) {
    phaseName = "上弦月";
  } else if (moonAge < 14.76) {
    phaseName = "盈凸月";
  } else if (moonAge < 16.61) {
    phaseName = "满月";
  } else if (moonAge < 22.15) {
    phaseName = "亏凸月";
  } else if (moonAge < 23.99) {
    phaseName = "下弦月";
  } else {
    phaseName = "残月";
  }

  const m = now.getMonth() + 1;
  const d = now.getDate();
  const sunSign = getZodiacSign(m, d);

  const startOfYear = new Date(now.getFullYear(), 0, 0);
  const dayOfYear = Math.floor((now.getTime() - startOfYear.getTime()) / (1000 * 60 * 60 * 24));
  const sunLong = ((dayOfYear - 79) * 0.9856 + 360) % 360;
  const moonLong = (sunLong + (moonAge / synodicMonth) * 360) % 360;
  const signs = [
    "白羊", "金牛", "双子", "巨蟹", "狮子", "处女",
    "天秤", "天蝎", "射手", "摩羯", "水瓶", "双鱼"
  ];
  const moonSign = signs[Math.floor(moonLong / 30) % 12] + "座";

  return {
    moonAge: moonAge.toFixed(1),
    illumination,
    phaseName,
    sunSign,
    moonSign,
  };
}



import {
  TechniqueGlyph,
  getTechniqueThemedStyle,
  getTechniqueIconGradient,
  type ThemeType,
} from "./components/TechniqueGlyph";
import { NOVICE_MASTER_PROMPT } from "./ai/AiChatStreamView";
import { triggerHaptic } from "./platform/tauriBridge";

export { getTechniqueIconGradient };


// Map short display names for mobile icon tiles
export function getTechniqueShortName(kind: string, originalLabel: string): string {
  switch (kind) {
    case "astrology": return "星盘";
    case "bazi": return "八字";
    case "ziwei": return "紫微";
    case "qimen": return "奇门";
    case "guazhan": return "六爻";
    case "tarot": return "塔罗牌";
    case "fengshui": return "风水";
    case "fenzhi": return "节气分至";
    case "xiaoliuren": return "小六壬";
    case "lingqijing": return "灵棋经";
    case "synastry": return "合盘比较";
    case "composite": return "时空中点";
    case "qizhengkin": return "七政四余";
    case "india": return "吠陀星盘";
    case "solararc": return "太阳弧";
    case "secondary": return "次限岁运";
    case "profection": return "小限定主";
    case "solarreturn": return "太阳返照";
    case "lunarreturn": return "月亮返照";
    case "zodiacalrelease": return "黄道释放";
    case "geomancy": return "地占术";
    case "taiyi": return "太乙神数";
    case "liureng-gods": return "大六壬";
    case "meihua": return "梅花易数";
    case "nongli": return "时宪历法";
    case "chart3d": return "三维天球";
    case "planetarium": return "天文馆";
    default:
      return originalLabel.replace(/星盘|神数|易数|神算|二十四山|神秘学/g, "");
  }
}

export function MobileDashboardPortal({
  modules,
  kind,
  onSelectTechnique,
  chartDate = "2000-03-01",
  chartName = "自己-示例",
  onOpenEditCoordinates,
  onOpenMobileSecondary,
  onOpenProfileManager,
  onNavigateToAi,
  activeProfileGender = "male",
  theme = "ink",
}: {
  modules: ModuleDefinition[];
  kind: string;
  onSelectTechnique: (chosenKind: string) => void;
  chartDate?: string;
  chartName?: string;
  onOpenEditCoordinates?: () => void;
  onOpenMobileSecondary?: () => void;
  onOpenProfileManager?: () => void;
  onNavigateToAi?: () => void;
  activeProfileGender?: "male" | "female";
  theme?: ThemeType | string;
}) {
  const [activeRealmTab, setActiveRealmTab] = useState<string>("fate");
  const cosmicSnapshot = useMemo(() => getRealtimeCosmicSnapshot(), []);

  // 今日黄历：直接调用随包的原版日课引擎（非估算、非写死）；取不到时如实显示未取数。
  const todayAlmanac = useMemo(() => {
    const now = new Date();
    try {
      const day = buildHuangliDay(now.getFullYear(), now.getMonth() + 1, now.getDate(), 12) as any;
      if (!day || !day.lunar) return null;
      return {
        lunarText: day.lunar?.text || "",
        dayGZ: day.lunar?.dayGZ || "",
        jianchu: day.jianchu?.name || "",
        tianshen: day.tianshen?.name || "",
        tianshenLuck: day.tianshen?.luck || "",
        chong: day.chong?.shengxiao || "",
        yi: (Array.isArray(day.yi) ? day.yi : []).slice(0, 3),
        ji: (Array.isArray(day.ji) ? day.ji : []).slice(0, 3),
      };
    } catch {
      return null;
    }
  }, []);

  // Compute astrological zodiac sign from date string
  const zodiacText = useMemo(() => {
    try {
      const parts = chartDate.split("-").map(Number);
      if (parts.length >= 3 && !isNaN(parts[1]) && !isNaN(parts[2])) {
        const sign = getZodiacSign(parts[1], parts[2]);
        return `${sign} · ${chartDate}`;
      }
    } catch {}
    return `双鱼座 · ${chartDate}`;
  }, [chartDate]);

  // Group modules by Metaphysical Realms (命理推运, 数算, 三式易卜, 时空历象)
  const realmModulesMap = useMemo(() => {
    const map: Record<string, ModuleDefinition[]> = {
      fate: [],
      shusuan: [],
      oracle: [],
      cosmos: [],
    };
    for (const m of modules) {
      const meta = TECHNIQUE_METADATA[m.kind];
      const r = meta?.realm ?? getRealmForModule(m.kind);
      if (map[r]) {
        map[r].push(m);
      } else {
        map.fate.push(m);
      }
    }
    return map;
  }, [modules]);

  const scrollToRealm = (realmId: string) => {
    setActiveRealmTab(realmId);
    const target = document.getElementById(`mobile-realm-block-${realmId}`);
    if (target) {
      target.scrollIntoView({ behavior: preferredScrollBehavior(), block: "nearest" });
    }
  };

  return (
    <div className="mobile-portal-container" role="region" aria-label="移动端排盘工作台门户">
      {/* 1. 顶部个人档案栏 (对齐示例图: 头像 + 自己-示例 + [切换档案] + 双鱼座·2000-03-01 + 铃铛) */}
      <header className="mobile-portal-user-header">
        <div
          className="portal-user-info-group"
          onClick={onOpenProfileManager}
          style={{ cursor: onOpenProfileManager ? "pointer" : "default" }}
          title={onOpenProfileManager ? "点击管理或切换档案" : undefined}
        >
          <div className={`portal-user-avatar-wrap ${activeProfileGender}`}>
            <span className="portal-user-avatar-glyph" aria-hidden="true">
              {activeProfileGender === "female" ? "♀" : "✦"}
            </span>
          </div>
          <div className="portal-user-text-meta">
            <div className="portal-user-name-row">
              <strong className="portal-user-name">{chartName || "自己-示例"}</strong>
              {onOpenProfileManager ? (
                <ShadcnButton unstyled
                  type="button"
                  className="portal-profile-switch-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenProfileManager();
                  }}
                  title="切换全局排盘档案"
                  aria-label="切换排盘档案"
                >
                  <span>切换档案 ▾</span>
                </ShadcnButton>
              ) : (
                <ShadcnButton unstyled
                  type="button"
                  className="portal-edit-badge-btn"
                  onClick={onOpenEditCoordinates}
                  title="编辑出生时空坐标"
                  aria-label="编辑时空参数"
                >
                  <span>✎ 编辑</span>
                </ShadcnButton>
              )}
            </div>
            <span className="portal-user-zodiac-text">{zodiacText}</span>
          </div>
        </div>

        <div className="portal-header-action-group">
          {onOpenEditCoordinates && (
            <ShadcnButton unstyled
              type="button"
              className="portal-edit-coord-icon-btn"
              onClick={onOpenEditCoordinates}
              title="展开时空坐标参数"
              aria-label="编辑时空参数"
            >
              <span>✎</span>
            </ShadcnButton>
          )}
          <ShadcnButton unstyled
            type="button"
            className="portal-bell-btn"
            onClick={() => onSelectTechnique("nongli")}
            title="查看今日黄历宜忌与天象节气"
            aria-label="天象消息"
          >
            <svg
              className="portal-bell-icon"
              aria-hidden="true"
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 3.5a5.5 5.5 0 0 1 5.5 5.5v4l1.5 3H5l1.5-3v-4A5.5 5.5 0 0 1 12 3.5Z" />
              <path d="M10 19a2 2 0 0 0 4 0" />
            </svg>
          </ShadcnButton>
        </div>
      </header>

      {/* 1.5 新手三步极速启程引导条 (让初次使用的小白3秒看懂怎么玩) */}
      <div className="portal-beginner-steps-bar" aria-label="新手三步快速引导">
        <ShadcnButton unstyled
          type="button"
          className="beginner-step-chip"
          onClick={onOpenProfileManager || onOpenEditCoordinates}
        >
          <span className="step-num">1</span>
          <span>录入我的生辰</span>
        </ShadcnButton>
        <span className="step-arrow" aria-hidden="true">➔</span>
        <ShadcnButton unstyled
          type="button"
          className="beginner-step-chip"
          onClick={() => {
            const el = document.getElementById("portal-scenario-guide");
            if (el) el.scrollIntoView({ behavior: preferredScrollBehavior(), block: "nearest" });
          }}
        >
          <span className="step-num">2</span>
          <span>按困惑选场景</span>
        </ShadcnButton>
        <span className="step-arrow" aria-hidden="true">➔</span>
        <ShadcnButton unstyled
          type="button"
          className="beginner-step-chip highlight"
          onClick={() => {
            triggerHaptic("selection");
            try {
              localStorage.setItem("horosa-pending-ai-prompt", NOVICE_MASTER_PROMPT);
            } catch {}
            if (onNavigateToAi) onNavigateToAi();
            else window.location.hash = "#ai";
          }}
        >
          <span className="step-num">3</span>
          <span>AI 导师白话详批</span>
        </ShadcnButton>
      </div>

      {/* 1.8 问事寻津 · 新手场景化智能导览 (不知选哪个术数？直接按你想问的事一键起盘) */}
      <section
        id="portal-scenario-guide"
        className="portal-scenario-guide-section"
        aria-label="问事寻津场景导览"
      >
        <div className="scenario-section-header">
          <div className="scenario-title-group">
            <span className="scenario-eyebrow">问事寻津 · 零门槛向导</span>
            <h3 className="scenario-heading">你今天想探索什么？</h3>
          </div>
          <span className="scenario-sub-hint">点选场景自动匹配最佳术数并排盘</span>
        </div>

        <div className="portal-scenario-cards-grid">
          <div
            className="portal-scenario-card"
            onClick={() => onSelectTechnique("bazi")}
          >
            <div className="scenario-card-top">
              <span className="scenario-tag">认识自己</span>
              <span className="scenario-method-pill">八字 / 本命星盘</span>
            </div>
            <strong className="scenario-card-title">探知天生格局与性格天赋</strong>
            <p className="scenario-card-desc">解读五行喜忌、日主强弱与太阳月亮上升星座底色</p>
            <div className="scenario-card-actions" onClick={(e) => e.stopPropagation()}>
              <ShadcnButton unstyled type="button" className="scenario-act-btn primary" onClick={() => onSelectTechnique("bazi")}>
                排四柱八字 ❯
              </ShadcnButton>
              <ShadcnButton unstyled type="button" className="scenario-act-btn" onClick={() => onSelectTechnique("astrology")}>
                看西洋星盘
              </ShadcnButton>
            </div>
          </div>

          <div
            className="portal-scenario-card"
            onClick={() => onSelectTechnique("tarot")}
          >
            <div className="scenario-card-top">
              <span className="scenario-tag">情感正缘</span>
              <span className="scenario-method-pill">塔罗 / 双人合盘</span>
            </div>
            <strong className="scenario-card-title">测算感情走向与双人缘分</strong>
            <p className="scenario-card-desc">占问对方心意、正缘桃花何时出现或两人星盘契合度</p>
            <div className="scenario-card-actions" onClick={(e) => e.stopPropagation()}>
              <ShadcnButton unstyled type="button" className="scenario-act-btn primary" onClick={() => onSelectTechnique("tarot")}>
                抽塔罗牌阵 ❯
              </ShadcnButton>
              <ShadcnButton unstyled type="button" className="scenario-act-btn" onClick={() => onSelectTechnique("synastry")}>
                双人星盘合盘
              </ShadcnButton>
            </div>
          </div>

          <div
            className="portal-scenario-card"
            onClick={() => onSelectTechnique("ziwei")}
          >
            <div className="scenario-card-top">
              <span className="scenario-tag">事业搞钱</span>
              <span className="scenario-method-pill">紫微 / 星运推运</span>
            </div>
            <strong className="scenario-card-title">推演2026流年机运与财富</strong>
            <p className="scenario-card-desc">洞察十二宫官禄财帛格局、流年四化与未来运势起伏</p>
            <div className="scenario-card-actions" onClick={(e) => e.stopPropagation()}>
              <ShadcnButton unstyled type="button" className="scenario-act-btn primary" onClick={() => onSelectTechnique("ziwei")}>
                起紫微斗数 ❯
              </ShadcnButton>
              <ShadcnButton unstyled type="button" className="scenario-act-btn" onClick={() => onSelectTechnique("direction")}>
                查星运流年
              </ShadcnButton>
            </div>
          </div>

          <div
            className="portal-scenario-card"
            onClick={() => onSelectTechnique("guazhan")}
          >
            <div className="scenario-card-top">
              <span className="scenario-tag">急事决疑</span>
              <span className="scenario-method-pill">六爻 / 奇门遁甲</span>
            </div>
            <strong className="scenario-card-title">眼前一事犹豫？即刻起卦</strong>
            <p className="scenario-card-desc">无需复杂生辰，心中默念所问之事，一卦断吉凶成败</p>
            <div className="scenario-card-actions" onClick={(e) => e.stopPropagation()}>
              <ShadcnButton unstyled type="button" className="scenario-act-btn primary" onClick={() => onSelectTechnique("guazhan")}>
                摇周易六爻 ❯
              </ShadcnButton>
              <ShadcnButton unstyled type="button" className="scenario-act-btn" onClick={() => onSelectTechnique("qimen")}>
                起奇门遁甲
              </ShadcnButton>
            </div>
          </div>
        </div>

        {/* AI 玄语导师直通横幅 (小白一键直通) */}
        <div
          className="portal-ai-mentor-cta-banner"
          role="button"
          tabIndex={0}
          onClick={() => {
            triggerHaptic("selection");
            try {
              localStorage.setItem("horosa-pending-ai-prompt", NOVICE_MASTER_PROMPT);
            } catch {}
            if (onNavigateToAi) onNavigateToAi();
            else window.location.hash = "#ai";
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              triggerHaptic("selection");
              try {
                localStorage.setItem("horosa-pending-ai-prompt", NOVICE_MASTER_PROMPT);
              } catch {}
              if (onNavigateToAi) onNavigateToAi();
              else window.location.hash = "#ai";
            }
          }}
        >
          <div className="ai-cta-left">
            <span className="ai-cta-orb" aria-hidden="true">✦</span>
            <div className="ai-cta-text">
              <div className="ai-cta-title-row">
                <strong>看不懂专业盘面？召唤「玄语 · AI 命理导师」</strong>
                <span className="ai-cta-free-badge">一键白话详批</span>
              </div>
              <span>自动汇聚八字 + 星盘 + 紫微三相合参，30秒用通俗大白话生成我的专属命书</span>
            </div>
          </div>
          <span className="ai-cta-btn-pill">立即详批 ❯</span>
        </div>
      </section>

      {/* 2. 双卡片专区: 今日黄历 (原版 huangliDay 引擎当日真值) + 每日塔罗 (卡片图景) */}
      <section className="mobile-portal-dual-widgets">
        {/* 左卡: 今日黄历 —— 取自 platform/calendar/huangliDay（星阙原版日课引擎） */}
        <div className="portal-index-card">
          <div className="portal-index-card-header">
            <strong className="portal-index-title">今日黄历</strong>
            <span
              className="portal-index-stars"
              aria-label={todayAlmanac ? `建除${todayAlmanac.jianchu}·值神${todayAlmanac.tianshen}` : "当日黄历不可用"}
            >
              {todayAlmanac
                ? `${todayAlmanac.jianchu} · ${todayAlmanac.tianshen}${todayAlmanac.tianshenLuck ? `(${todayAlmanac.tianshenLuck})` : ""}`
                : "未取数"}
            </span>
          </div>
          <div className="portal-index-meters-list">
            {todayAlmanac ? (
              <>
                <div className="index-meter-row">
                  <span className="meter-label">农历</span>
                  <span className="meter-value">{todayAlmanac.lunarText}</span>
                </div>
                <div className="index-meter-row">
                  <span className="meter-label">干支</span>
                  <span className="meter-value">
                    {todayAlmanac.dayGZ}
                    {todayAlmanac.chong ? ` · 冲${todayAlmanac.chong}` : ""}
                  </span>
                </div>
                <div className="index-meter-row">
                  <span className="meter-label">宜</span>
                  <span className="meter-value">{todayAlmanac.yi.join(" · ") || "—"}</span>
                </div>
                <div className="index-meter-row">
                  <span className="meter-label">忌</span>
                  <span className="meter-value">{todayAlmanac.ji.join(" · ") || "—"}</span>
                </div>
              </>
            ) : (
              <div className="index-meter-row">
                <span className="meter-value">黄历数据暂不可用</span>
              </div>
            )}
          </div>
          <div
            className="portal-index-card-footer"
            role="button"
            tabIndex={0}
            onClick={() => onSelectTechnique("nongli")}
            style={{ cursor: "pointer" }}
          >
            <span className="index-footer-more">查看黄历与节气 ❯</span>
          </div>
        </div>

        {/* 右卡: 每日塔罗 */}
        <div className="portal-tarot-card">
          <span className="portal-tarot-card-title">每日塔罗</span>
          <div
            className="portal-tarot-art-plate"
            onClick={() => onSelectTechnique("tarot")}
            role="button"
            tabIndex={0}
            title="点击抽取每日灵感塔罗牌"
          >
            <div className="tarot-art-frame">
              <TechniqueGlyph kind="tarot" theme={theme} size={34} className="tarot-card-seal" />
              <span className="tarot-card-orb" aria-hidden="true">✦</span>
            </div>
          </div>
          <ShadcnButton unstyled
            type="button"
            className="portal-tarot-action-btn"
            onClick={() => onSelectTechnique("tarot")}
            title="开启神秘学塔罗时流全景牌阵"
          >
            查看详情
          </ShadcnButton>
        </div>
      </section>

      {/* 3. 今日宇宙共时与天象看板: 实时月相 + 日月星座 + 即时天象观测 */}
      <div className="mobile-portal-banner cosmic-resonance-banner">
        <div className="portal-banner-content">
          <div className="cosmic-resonance-tag-row">
            <span className="cosmic-badge">COSMIC RESONANCE · 寰宇共时</span>
            <span className="cosmic-phase-pill">
              {cosmicSnapshot.phaseName}（{cosmicSnapshot.illumination}%）
            </span>
          </div>
          <h4>
            日 {cosmicSnapshot.sunSign} · 月 {cosmicSnapshot.moonSign}
          </h4>
          <p>月相流转，星辉共振 · 觉察当下内在心境与时空节律</p>
        </div>
        <ShadcnButton unstyled
          type="button"
          className="cosmic-now-observe-btn"
          onClick={() => onSelectTechnique("astrology")}
          title="以当前此时此刻排盘观测天象"
        >
          <span>观测当下 ↗</span>
        </ShadcnButton>
      </div>

      {/* 4. 术数技法选择专区 (核心需求: 命理推运、三式易卜、时空历象固定不动，单列横向滚动，上图下文卡片式) */}
      <section className="mobile-portal-techniques-section" aria-label="全系术数技法专区">
        {/* 固定吸顶导航栏 (命理推运 · 三式易卜 · 时空历象) */}
        <nav className="mobile-realms-sticky-navbar" aria-label="主境界快速定位">
          {METAPHYSICAL_REALMS.map((realm) => {
            const isTabActive = activeRealmTab === realm.id;
            const count = realmModulesMap[realm.id]?.length ?? 0;
            return (
              <ShadcnButton unstyled
                key={realm.id}
                type="button"
                className={`realm-sticky-tab-btn ${isTabActive ? "active" : ""}`}
                aria-current={isTabActive ? "location" : undefined}
                onClick={() => scrollToRealm(realm.id)}
              >
                <span className="tab-badge">{realm.badge}</span>
                <span className="tab-name">{realm.shortName}</span>
                <span className="tab-count">({count})</span>
              </ShadcnButton>
            );
          })}
          {onOpenMobileSecondary && (
            <ShadcnButton unstyled
              type="button"
              className="realm-all-library-link-btn"
              onClick={onOpenMobileSecondary}
              title="进入全系技法库二级页面"
            >
              全部 ❯
            </ShadcnButton>
          )}
        </nav>

        {/* 境界列表: 每个境界标题固定，单列下的选项进行横向滚动，上图下字 */}
        <div className="mobile-realms-streams-container">
          {METAPHYSICAL_REALMS.map((realm) => {
            const realmModules = realmModulesMap[realm.id] || [];
            if (realmModules.length === 0) return null;

            return (
              <div
                key={realm.id}
                id={`mobile-realm-block-${realm.id}`}
                className="mobile-realm-category-block"
              >
                {/* 境界分类标题 (固定不动的分类栏) */}
                <div className="mobile-realm-title-fixed-bar">
                  <div className="realm-title-badge-wrap">
                    <span className="realm-fixed-badge">{realm.badge}</span>
                    <h3 className="realm-fixed-heading">{realm.shortName}</h3>
                  </div>
                  <span className="realm-row-scroll-tip">左右滑动单列 ❯</span>
                </div>

                {/* 对其单列下的选项进行横向滚动 */}
                <div
                  className="mobile-realm-single-row-scroll"
                  role="region"
                  aria-label={`${realm.shortName}技法横向滑动条`}
                >
                  {realmModules.map((m) => {
                    const isSelected = kind === m.kind;
                    const meta = TECHNIQUE_METADATA[m.kind];
                    const shortName = getTechniqueShortName(m.kind, m.label);
                    const themedStyle = getTechniqueThemedStyle(m.kind, theme);

                    return (
                      <ShadcnButton unstyled
                        key={m.kind}
                        type="button"
                        className={`mobile-technique-app-tile ${isSelected ? "selected active" : ""}`}
                        onClick={() => onSelectTechnique(m.kind)}
                        aria-pressed={isSelected}
                        data-kind={m.kind}
                        title={`${m.label}: ${meta?.subTitle ?? m.description}`}
                      >
                        {/* 上方圆角彩色图标盒子 (对齐示例图) */}
                        <div
                          className="tile-icon-box"
                          style={{
                            background: themedStyle.background,
                            borderColor: themedStyle.borderColor,
                            boxShadow: isSelected ? undefined : themedStyle.boxShadow,
                          }}
                        >
                          <TechniqueGlyph kind={m.kind} theme={theme} size={24} className="tile-glyph" />
                          {isSelected && <span className="tile-selected-glow" aria-hidden="true" />}
                        </div>

                        {/* 图标下面配上对应的文字 (绝对不在同一行) */}
                        <span className="tile-label-text">{shortName}</span>
                        {isSelected && <span className="tile-active-check" aria-hidden="true">✓</span>}
                      </ShadcnButton>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
