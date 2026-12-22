import type { CSSProperties } from "react";
import { APP_PATH, XUANYU_REPO } from "../config";
import type { Locale, SiteCopy } from "../content/types";
import { useTasteMotion } from "../lib/tasteMotion";
import { pathFor } from "../routes";
import { useThemeMode } from "../theme";
import { CelestialField } from "../components/landing/CelestialField";
import { HeroPlate } from "../components/landing/HeroPlate";
import { MomentClock } from "../components/landing/MomentClock";
import { TechniqueIndex } from "../components/landing/TechniqueIndex";
import { WorkbenchShowcase } from "../components/landing/WorkbenchShowcase";

interface Props {
  locale: Locale;
  copy: SiteCopy;
  pathname: string;
}

function PauseIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
      <rect x="2.2" y="2" width="2.6" height="8" rx="0.8" fill="currentColor" />
      <rect x="7.2" y="2" width="2.6" height="8" rx="0.8" fill="currentColor" />
    </svg>
  );
}

function ArrowMark() {
  return (
    <svg className="m-arrow" viewBox="0 0 12 12" aria-hidden="true">
      <path className="m-arrow__stem" d="M1 6h8" />
      <path className="m-arrow__head" d="M4.5 2.5 8 6l-3.5 3.5" />
    </svg>
  );
}

export function Home({ locale, copy }: Props) {
  useTasteMotion();
  const home = copy.home;
  const { mode, resolved } = useThemeMode();
  const appHref = `${APP_PATH}?theme=${mode}`;
  const isZh = locale === "zh";

  const heroTitle = home.hero.title.join(" ");
  const dualShot = (ink: string, paper: string) => (resolved === "ink" ? ink : paper);
  const srcSetFor = (src: string) => `${src.replace(/\.webp$/, "-sm.webp")} 720w, ${src} 1440w`;
  const heroShot1 = dualShot("/screens/techniques-ink.webp", "/screens/techniques.webp");
  const heroShot2 = dualShot("/screens/ziwei-ink.webp", "/screens/ziwei.webp");
  const heroShot3 = dualShot("/screens/xuanshi-ink.webp", "/screens/xuanshi.webp");
  const tileAlmanac = dualShot("/screens/almanac-ink.webp", "/screens/almanac-card.webp");
  const tileDianji = dualShot("/screens/dianji-ink.webp", "/screens/dianji.webp");
  const verifyShot = dualShot("/screens/verify-ink.webp", "/screens/verify.webp");

  const proofItems = isZh
    ? [
        { value: "29", label: "门中西技法" },
        { value: "186", label: "部离线传世古籍" },
        { value: "7,921", label: "条中国玄学史料" },
        { value: "59,199", label: "份名人案例样本" },
      ]
    : [
        { value: "29", label: "Eastern & Western arts" },
        { value: "186", label: "Offline classical works" },
        { value: "7,921", label: "Historical chronicles" },
        { value: "59,199", label: "Notable birth records" },
      ];

  const faqItems = home.faq.slice(0, 4);

  return (
    <>
      {/* Act 0 / Screen 1: Darkroom Observatory Hero with live starfield, armillary dial & triptych lens */}
      <section className="hero hero--triptych hero--observatory" data-enter aria-labelledby="xy-hero-title">
        <CelestialField
          pauseLabel={home.hero.pauseSky}
          resumeLabel={home.hero.resumeSky}
          targetSelector=".hero--observatory"
        />
        <div className="xy-cinema-armillary" aria-hidden="true">
          <HeroPlate />
        </div>
        <div className="xy-cinema-vignette" aria-hidden="true" />

        <div className="wrap">
          <div className="hero-text grid hero__grid xy-observatory-grid">
            <div className="span-5 hero__copy xy-observatory-copy">
              <div className="xy-observatory-telemetry">
                <span className="xy-observatory-badge">
                  <span className="xy-observatory-badge__dot" aria-hidden="true" />
                  <span>{isZh ? "v0.3.0 · 免费开源 · 全离线" : "v0.3.0 · Free OSS · Offline"}</span>
                </span>
                <MomentClock
                  label={home.hero.momentLabel}
                  hint={home.hero.momentHint}
                  locale={locale}
                />
              </div>

              <h1 id="xy-hero-title" className="xy-gold-display">
                {heroTitle}
              </h1>
              <p className="hero__lead">{home.hero.lead}</p>

              <div className="hero__cta xy-observatory-actions">
                <a className="btn btn--primary" href={appHref}>
                  <span>{home.hero.primaryCta}</span>
                  <ArrowMark />
                </a>
                <a className="btn btn--secondary" href={pathFor("download", locale)}>
                  <span>{home.hero.secondaryCta}</span>
                  <ArrowMark />
                </a>
              </div>
            </div>

            <div
              className="ly-collage span-7 start-6 xy-observatory-stage"
              data-m-loop
              role="img"
              aria-label={
                isZh
                  ? "玄语西洋占星专业研盘、紫微斗数四化飞星盘与中国玄学史三千年图谱实机画幅"
                  : "Xuanyu Western astrology wheel, Zi Wei Dou Shu board and 3,000-year Chinese Metaphysics History captures"
              }
            >
              {/* Frame 1: Western Astrology Wheel + Single-Row Top Optical Telemetry Bar */}
              <div className="ly-collage__set is-on">
                <div className="ly-piece xy-cinema-frame">
                  <img
                    src={heroShot1}
                    srcSet={srcSetFor(heroShot1)}
                    sizes="(max-width: 1023px) 92vw, 56vw"
                    alt=""
                    width={1440}
                    height={900}
                    fetchPriority="high"
                    decoding="async"
                  />
                </div>
                <div className="ly-piece xy-cinema-bar xy-cinema-hud">
                  <div className="xy-cinema-bar__meta">
                    <span className="xy-cinema-bar__eyebrow">
                      {isZh ? "瑞士星历 · 24 Rust Crates" : "Swiss Ephemeris · 24 Crates"}
                    </span>
                    <strong className="xy-cinema-bar__title">
                      {isZh ? "西洋占星专业研盘 · 全本机真太阳时" : "Western Astrology Studio · True solar"}
                    </strong>
                  </div>
                  <div className="xy-cinema-bar__pills">
                    <span className="xy-pc-pill">{isZh ? "29 门技法" : "29 arts"}</span>
                    <span className="xy-pc-pill">{isZh ? "0 追踪离线" : "100% offline"}</span>
                  </div>
                </div>
              </div>

              {/* Frame 2: Zi Wei Dou Shu Board */}
              <div className="ly-collage__set" aria-hidden="true">
                <div className="ly-piece xy-cinema-frame">
                  <img
                    src={heroShot2}
                    srcSet={srcSetFor(heroShot2)}
                    sizes="(max-width: 1023px) 92vw, 56vw"
                    alt=""
                    width={1440}
                    height={900}
                    decoding="async"
                  />
                </div>
                <div className="ly-piece xy-cinema-bar xy-cinema-hud">
                  <div className="xy-cinema-bar__meta">
                    <span className="xy-cinema-bar__eyebrow">
                      {isZh ? "紫微斗数 · 三方四正" : "Zi Wei Dou Shu · Flying stars"}
                    </span>
                    <strong className="xy-cinema-bar__title">
                      {isZh ? "十大传本流派 · 五层运限联动" : "10 classical schools · 5 cycle layers"}
                    </strong>
                  </div>
                  <div className="xy-cinema-bar__pills">
                    <span className="xy-pc-pill">{isZh ? "66 项视角" : "66 views"}</span>
                    <span className="xy-pc-pill">⌘K</span>
                  </div>
                </div>
              </div>

              {/* Frame 3: 3,000-Year Chinese Metaphysics History */}
              <div className="ly-collage__set" aria-hidden="true">
                <div className="ly-piece xy-cinema-frame">
                  <img
                    src={heroShot3}
                    srcSet={srcSetFor(heroShot3)}
                    sizes="(max-width: 1023px) 92vw, 56vw"
                    alt=""
                    width={1440}
                    height={900}
                    decoding="async"
                  />
                </div>
                <div className="ly-piece xy-cinema-bar xy-cinema-hud">
                  <div className="xy-cinema-bar__meta">
                    <span className="xy-cinema-bar__eyebrow">
                      {isZh ? "中国玄学史 · 典籍双专馆" : "XuanShi History & Codex"}
                    </span>
                    <strong className="xy-cinema-bar__title">
                      {isZh ? "7,921 条史料 · 186 部传世原典" : "7,921 chronicles · 186 works"}
                    </strong>
                  </div>
                  <div className="xy-cinema-bar__pills">
                    <span className="xy-pc-pill">{isZh ? "662 万字" : "6.62M chars"}</span>
                    <span className="xy-pc-pill">{isZh ? "27,196 天象" : "27,196 logs"}</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                className="loop-pause"
                aria-pressed="false"
                data-pause-label={isZh ? "Pause 暂停画面轮播" : "Pause frame preview"}
                data-play-label={isZh ? "Play 继续画面轮播" : "Play frame preview"}
                aria-label={isZh ? "Pause 暂停画面轮播" : "Pause frame preview"}
              >
                <PauseIcon />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Act I / Screen 2: Widescreen Interactive Workbench Cinema Stage */}
      <section id="showcase" className="section ground-surface xy-act-stage" aria-labelledby="xy-showcase-h">
        <div className="wrap">
          <div className="section-head section-head--row">
            <div>
              <span className="xy-act-label">01 · {isZh ? "宽银幕工作台" : "Widescreen Studio"}</span>
              <h2 id="xy-showcase-h">{isZh ? "实时工作台剧场" : "Interactive workbench cinema"}</h2>
              <p>
                {isZh
                  ? "切换西洋占星、紫微斗数、186 部古籍、中国玄学史、实算历典与本地 AI 接入实景，或点击画面直接进入原地实时操作。"
                  : "Inspect Western Astrology, Zi Wei, 186 Classics, XuanShi History, Almanac and Local AI MCP, or launch the live workbench inline."}
              </p>
            </div>
            <a className="link" href={pathFor("guide", locale)}>
              {isZh ? "阅读使用指南" : "Read the guide"}
            </a>
          </div>
          <div className="fill">
            <WorkbenchShowcase
              showcase={home.showcase}
              scrollHint={copy.common.figureScrollHint}
              compact
              initialSlideId="techniques"
            />
          </div>
        </div>
      </section>

      {/* Act II / Screen 3: Proof (counter-rolls) + 3 Cinematic Showcase Tiles */}
      <section
        id="highlights"
        className="section ground-base xy-act-proof"
        style={{ "--hm": 2 } as CSSProperties}
        aria-labelledby="xy-highlights-h"
      >
        <div className="wrap">
          <div className="section-head section-head--row">
            <div>
              <span className="xy-act-label">02 · {isZh ? "一体引擎" : "Unified Core"}</span>
              <h2 id="xy-highlights-h">
                {isZh ? "一套本机星历，贯通排盘、典籍与史脉" : "One local ephemeris uniting charts, texts, history and privacy"}
              </h2>
            </div>
            <a className="link" href={pathFor("features", locale)}>
              {isZh ? "查看全部 29 门技法" : "Browse all 29 arts"}
            </a>
          </div>

          <dl className="stats xy-cinema-stats" data-moment="counter-rolls">
            {proofItems.map((item) => (
              <div key={item.label}>
                <dt>{item.label}</dt>
                <dd className="t-stat" data-cr>
                  {item.value}
                </dd>
              </div>
            ))}
          </dl>

          <div className="grid xy-tiles-row">
            <a className="tile xy-cinema-tile span-4" href={pathFor("features", locale)}>
              <div className="tile__media">
                <img
                  src={tileAlmanac}
                  srcSet={srcSetFor(tileAlmanac)}
                  sizes="(max-width: 639px) 92vw, (max-width: 1023px) 46vw, 410px"
                  alt={isZh ? "玄语东方天文历典与实算通书界面" : "Xuanyu live ephemeris almanac interface"}
                  width={1440}
                  height={900}
                  loading="lazy"
                  decoding="async"
                />
              </div>
              <div className="tile__head">
                <h3>{isZh ? "东西方排盘与实算历典" : "Charting & live almanac"}</h3>
                <span className="tile__meta">29 / 66</span>
              </div>
              <p>
                {isZh
                  ? "一次录入生辰与出生地，在东西方 29 门技法、七十二候与择日通书间同标对照。"
                  : "Enter birth details once to compare 29 arts, 72 solar pentads and electional scans on one solar clock."}
              </p>
            </a>

            <a className="tile xy-cinema-tile span-4" href={`${pathFor("guide", locale)}#xuanshi`}>
              <div className="tile__media">
                <img
                  src={tileDianji}
                  srcSet={srcSetFor(tileDianji)}
                  sizes="(max-width: 639px) 92vw, (max-width: 1023px) 46vw, 410px"
                  alt={isZh ? "玄语典籍书房 186 部古籍线装书架界面" : "Xuanyu 186-work Classical Codex bookshelf"}
                  width={1440}
                  height={900}
                  loading="lazy"
                  decoding="async"
                />
              </div>
              <div className="tile__head">
                <h3>{isZh ? "186 部古籍 × 三千年玄学史" : "186 classics × 3,000-year history"}</h3>
                <span className="tile__meta">{isZh ? "662 万字" : "6.62M"}</span>
              </div>
              <p>
                {isZh
                  ? "双专馆全离线随包内置，支持简繁互搜、底本对照与 27,196 条历代天象一键起盘。"
                  : "Dedicated offline studios with cross-script search, source editions and 27,196 ancient sky dates."}
              </p>
            </a>

            <a className="tile xy-cinema-tile span-4" href={`${pathFor("legal", locale)}#privacy`}>
              <div className="tile__media" aria-hidden="true">
                <div className="tile__ui-panel xy-cinema-panel">
                  <div className="tile__ui-row">
                    <span>{isZh ? "开源许可" : "Licence"}</span>
                    <strong>AGPL-3.0 · {isZh ? "全免费" : "Free"}</strong>
                  </div>
                  <div className="tile__ui-row">
                    <span>{isZh ? "排盘与典籍" : "Core & Corpora"}</span>
                    <strong>{isZh ? "100% 本机离线" : "100% Offline"}</strong>
                  </div>
                  <div className="tile__ui-row">
                    <span>{isZh ? "客户端升级" : "Delta Updates"}</span>
                    <strong>Minisign + Zstd</strong>
                  </div>
                </div>
              </div>
              <div className="tile__head">
                <h3>{isZh ? "免费开源与零追踪私算" : "Free, open-source & private"}</h3>
                <span className="tile__meta">100%</span>
              </div>
              <p>
                {isZh
                  ? "无会员订阅墙、无广告追踪，断网照常排盘查古籍；个人档案随时导出完整备份。"
                  : "Zero paywalls and zero trackers. Everything runs offline while your archives stay portable."}
              </p>
            </a>
          </div>
        </div>
      </section>

      {/* Act III / Screen 4: 29-Technique Precision Instrument Explorer */}
      <section
        id="techniques"
        className="section ground-surface xy-act-matrix"
        style={{ "--hm": 2 } as CSSProperties}
        aria-labelledby="xy-techniques-h"
      >
        <div className="wrap">
          <div className="section-head section-head--row">
            <div>
              <span className="xy-act-label">03 · {isZh ? "技法仪轨" : "Discipline Matrix"}</span>
              <h2 id="xy-techniques-h">{home.techniques.title}</h2>
              <p>
                {isZh
                  ? "按命理、占卜与工具筛选查看每门技法的实测离线支持状态。"
                  : "Filter Natal, Divination and Tools to inspect live verified offline coverage."}
              </p>
            </div>
            <a className="link" href={pathFor("features", locale)}>
              {home.techniques.viewAllCta}
            </a>
          </div>
          <TechniqueIndex locale={locale} copy={copy} compact />
        </div>
      </section>

      {/* Act IV / Screen 5: Dealt Moment #2 (liquid-type) + Local AI MCP & Privacy Boundary */}
      <section id="ask" className="section section--statement ground-base xy-act-mcp" aria-labelledby="xy-ask-h">
        <div className="wrap">
          <span className="xy-act-label">04 · {isZh ? "本地 AI · MCP 协议" : "Local AI · MCP"}</span>
          <div className="mo-lt" data-moment="liquid-type">
            <h2 id="xy-ask-h" className="mo-lt__type">
              {isZh ? "排盘留在本机，AI 经你核准直连" : "Charting stays local. AI connects on your terms."}
            </h2>
          </div>

          <p className="xy-ask-lead">{home.ask.lead}</p>

          <div className="grid">
            <article className="xy-boundary-card xy-boundary-card--send xy-cinema-card span-6">
              <div className="xy-boundary-card__top">
                <h3>{home.ask.sendTitle}</h3>
                <span className="xy-cinema-chip">xuanyu-mcp</span>
              </div>
              <ul className="xy-boundary-list">
                {home.ask.sendItems.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </article>

            <article className="xy-boundary-card xy-boundary-card--hold xy-cinema-card span-6">
              <div className="xy-boundary-card__top">
                <h3>{home.ask.holdTitle}</h3>
                <span className="xy-cinema-chip xy-cinema-chip--emerald">
                  {isZh ? "零静默上传" : "Zero uploads"}
                </span>
              </div>
              <ul className="xy-boundary-list">
                {home.ask.holdItems.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </article>
          </div>

          <ol className="xy-ask-steps">
            {home.ask.steps.map((step, index) => (
              <li key={step.title}>
                <strong>
                  0{index + 1} · {step.title}
                </strong>
                <span>{step.text}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Act V / Screen 6: Statistical Verification Split (SR-8: top-aligned, text left, visual right) */}
      <section
        id="verify"
        className="section ground-surface xy-act-verify"
        style={{ "--hm": 2 } as CSSProperties}
        aria-labelledby="xy-verify-h"
      >
        <div className="wrap">
          <div className="grid xy-split-grid">
            <div className="span-5 xy-split-copy">
              <span className="xy-act-label">05 · {isZh ? "命题实证" : "Exact Verification"}</span>
              <h2 id="xy-verify-h">{home.verify.title}</h2>
              <p>{home.verify.lead}</p>
              <dl className="xy-verify-points">
                {home.verify.points.map((point) => (
                  <div key={point.title}>
                    <dt>{point.title}</dt>
                    <dd>{point.text}</dd>
                  </div>
                ))}
              </dl>
              <div>
                <a className="link" href={`${pathFor("guide", locale)}#verify`}>
                  {isZh ? "了解统计验证流程" : "Read the verification guide"}
                </a>
              </div>
            </div>

            <div className="span-7 xy-split-visual">
              <div className="xy-split-frame xy-cinema-frame">
                <img
                  src={verifyShot}
                  srcSet={srcSetFor(verifyShot)}
                  sizes="(max-width: 1023px) 92vw, 730px"
                  alt={home.verify.figureAlt}
                  width={1440}
                  height={900}
                  loading="lazy"
                  decoding="async"
                />
              </div>
              <div className="xy-verify-strip" data-ui="stat">
                <div>
                  <strong>59,199</strong>
                  <span>{isZh ? "名人星盘样本库" : "Notable birth archives"}</span>
                </div>
                <div>
                  <strong>60</strong>
                  <span>{isZh ? "例先试核对判据" : "Case preview check"}</span>
                </div>
                <div>
                  <strong>100%</strong>
                  <span>{isZh ? "锁定与修订留档" : "Locked audit trail"}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Act VI / Screen 7: v0.3.0 Full-Offline Downloads & Always-Open FAQ */}
      <section
        id="faq"
        className="section ground-base xy-act-downloads"
        style={{ "--hm": 2 } as CSSProperties}
        aria-labelledby="xy-faq-h"
      >
        <div className="wrap">
          <div className="grid">
            <div className="span-5">
              <div className="section-head">
                <span className="xy-act-label">06 · {isZh ? "全端发行" : "v0.3.0 Release"}</span>
                <h2 id="xy-faq-h">{home.faqTitle}</h2>
                <p>{home.faqLead}</p>
              </div>
              <div className="xy-platform-card xy-cinema-card" data-ui="status">
                <div className="xy-platform-card__head">
                  <svg className="xy-platform-icon" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
                    <rect x="3" y="4" width="18" height="12" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
                    <path d="M8 20h8M12 16v4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                  </svg>
                  <span className="t-label">{isZh ? "v0.3.0 全端免费发行" : "v0.3.0 Free Offline Releases"}</span>
                </div>
                <div className="xy-platform-card__row">
                  <div>
                    <strong>{isZh ? "网页版观象台" : "Web Observatory"}</strong>
                    <span>{isZh ? "浏览器免安装 · 本地离线计算" : "Zero install · Local WASM"}</span>
                  </div>
                  <a className="link" href={appHref}>
                    {isZh ? "立即打开" : "Launch"}
                  </a>
                </div>
                <div className="xy-platform-card__row">
                  <div>
                    <strong>Windows 64-bit / Android APK</strong>
                    <span>{isZh ? "570.95 MB / 316.17 MB · 随包全离线" : "570.95 MB / 316.17 MB · Full offline"}</span>
                  </div>
                  <a className="link" href={pathFor("download", locale)}>
                    {isZh ? "下载 v0.3.0" : "Download"}
                  </a>
                </div>
                <div className="xy-platform-card__row">
                  <div>
                    <strong>{isZh ? "独立 MCP 包 / Docker / 源码" : "Standalone MCP / Docker / Source"}</strong>
                    <span>{isZh ? "211.90 MB · AGPL-3.0 GitHub 公开" : "211.90 MB · AGPL-3.0 on GitHub"}</span>
                  </div>
                  <a className="link" href={XUANYU_REPO} target="_blank" rel="noopener noreferrer">
                    GitHub
                  </a>
                </div>
              </div>
            </div>

            <div className="span-7 start-6">
              <div className="faq">
                {faqItems.map((item) => (
                  <div key={item.question} className="faq__item">
                    <h3>{item.question}</h3>
                    <p>{item.answer}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
