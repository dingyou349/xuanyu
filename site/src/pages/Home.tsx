import type { CSSProperties } from "react";
import { APP_PATH } from "../config";
import type { Locale, SiteCopy } from "../content/types";
import { useTasteMotion } from "../lib/tasteMotion";
import { pathFor } from "../routes";
import { useThemeMode } from "../theme";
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

  const primaryLabel = isZh ? "打开玄语网页版" : "Open Xuanyu Web";
  const heroTitle = home.hero.title.join(" ");
  const dualShot = (ink: string, paper: string) => (resolved === "ink" ? ink : paper);

  const proofItems = isZh
    ? [
        { value: "29", label: "门中西技法" },
        { value: "66", label: "项细分推演视角" },
        { value: "186", label: "部离线传世古籍" },
        { value: "59,199", label: "份名人案例样本" },
      ]
    : [
        { value: "29", label: "Eastern & Western arts" },
        { value: "66", label: "Dedicated study views" },
        { value: "186", label: "Offline classical works" },
        { value: "59,199", label: "Notable birth records" },
      ];

  const faqItems = home.faq.slice(0, 4);

  return (
    <>
      {/* Screen 1: Dealt Hero (triptych) + quiet gradient-mesh + data-enter */}
      <section className="hero hero--triptych" data-enter aria-labelledby="xy-hero-title">
        <div className="wrap">
          <div className="hero-text grid hero__grid">
            <div className="span-3 hero__copy">
              <h1 id="xy-hero-title">{heroTitle}</h1>
              <p className="hero__lead">{home.hero.lead}</p>
            </div>

            <div
              className="ly-collage span-6 start-4"
              data-m-loop
              role="img"
              aria-label={
                isZh
                  ? "玄语星台、29 门技法排盘与 186 部古籍书房的实时工作台画幅"
                  : "Xuanyu Observatory, 29-art charting studio and 186-work Classical Codex captures"
              }
            >
              {/* Set 1: Observatory + Local Ephemeris Engine */}
              <div className="ly-collage__set is-on">
                <div
                  className="ly-piece"
                  style={{ "--px-l": "36%", "--px-t": "34%", "--px-w": "60%", "--px-h": "62%" } as CSSProperties}
                >
                  <img
                    src={dualShot("/screens/observation-ink.webp", "/screens/observation.webp")}
                    alt=""
                    width={1360}
                    height={860}
                    fetchPriority="high"
                    decoding="async"
                  />
                </div>
                <div
                  className="ly-piece xy-pc-card"
                  style={{ "--px-l": "4%", "--px-t": "5%", "--px-w": "50%" } as CSSProperties}
                >
                  <span className="xy-pc-card__eyebrow">{isZh ? "本地星历 · 实时真太阳时" : "Local ephemeris · True solar"}</span>
                  <strong className="xy-pc-card__title">{isZh ? "一次建档，全技法同标对照" : "One profile across 29 arts"}</strong>
                  <div className="xy-pc-row">
                    <span>{isZh ? "西洋占星" : "Western Natal"}</span>
                    <strong>Swiss Ephemeris</strong>
                  </div>
                  <div className="xy-pc-row">
                    <span>{isZh ? "四柱 / 紫微" : "Bazi / Zi Wei"}</span>
                    <strong>{isZh ? "真太阳时校准" : "Solar corrected"}</strong>
                  </div>
                  <div className="xy-pc-row">
                    <span>{isZh ? "隐私边界" : "Data flow"}</span>
                    <strong>{isZh ? "0 上传" : "0 uploads"}</strong>
                  </div>
                </div>
                <div
                  className="ly-piece xy-pc-card"
                  style={{ "--px-l": "56%", "--px-t": "6%", "--px-w": "40%" } as CSSProperties}
                >
                  <span className="xy-pc-card__eyebrow">{isZh ? "离线就绪" : "Offline ready"}</span>
                  <div className="xy-pc-pill-row">
                    <span className="xy-pc-pill">{isZh ? "29 门技法" : "29 arts"}</span>
                    <span className="xy-pc-pill">{isZh ? "186 部古籍" : "186 texts"}</span>
                    <span className="xy-pc-pill">{isZh ? "免注册" : "No sign-up"}</span>
                  </div>
                </div>
              </div>

              {/* Set 2: 29-Art Studio */}
              <div className="ly-collage__set" aria-hidden="true">
                <div
                  className="ly-piece"
                  style={{ "--px-l": "38%", "--px-t": "36%", "--px-w": "58%", "--px-h": "60%" } as CSSProperties}
                >
                  <img
                    src={dualShot("/screens/techniques-ink.webp", "/screens/techniques.webp")}
                    alt=""
                    width={1360}
                    height={860}
                    loading="lazy"
                    decoding="async"
                  />
                </div>
                <div
                  className="ly-piece xy-pc-card"
                  style={{ "--px-l": "4%", "--px-t": "6%", "--px-w": "52%" } as CSSProperties}
                >
                  <span className="xy-pc-card__eyebrow">{isZh ? "择象启盘 · 六大场景" : "Six guided workflows"}</span>
                  <strong className="xy-pc-card__title">{isZh ? "命理、合盘、占问与历典直达" : "Natal, synastry, divination & almanac"}</strong>
                  <div className="xy-pc-row">
                    <span>{isZh ? "命" : "Natal"}</span>
                    <strong>10</strong>
                  </div>
                  <div className="xy-pc-row">
                    <span>{isZh ? "卜" : "Divination"}</span>
                    <strong>9</strong>
                  </div>
                  <div className="xy-pc-row">
                    <span>{isZh ? "工具" : "Tools"}</span>
                    <strong>10</strong>
                  </div>
                </div>
                <div
                  className="ly-piece xy-pc-card"
                  style={{ "--px-l": "58%", "--px-t": "6%", "--px-w": "38%" } as CSSProperties}
                >
                  <span className="xy-pc-card__eyebrow">{isZh ? "快速检索" : "Quick jump"}</span>
                  <div className="xy-pc-pill-row">
                    <span className="xy-pc-pill">⌘K</span>
                    <span className="xy-pc-pill">{isZh ? "66 视角" : "66 views"}</span>
                  </div>
                </div>
              </div>

              {/* Set 3: Classical Codex + Verification */}
              <div className="ly-collage__set" aria-hidden="true">
                <div
                  className="ly-piece"
                  style={{ "--px-l": "36%", "--px-t": "36%", "--px-w": "60%", "--px-h": "60%" } as CSSProperties}
                >
                  <img
                    src={dualShot("/screens/dianji-ink.webp", "/screens/dianji.webp")}
                    alt=""
                    width={1360}
                    height={860}
                    loading="lazy"
                    decoding="async"
                  />
                </div>
                <div
                  className="ly-piece xy-pc-card"
                  style={{ "--px-l": "4%", "--px-t": "6%", "--px-w": "52%" } as CSSProperties}
                >
                  <span className="xy-pc-card__eyebrow">{isZh ? "离线典籍书房" : "Offline Classical Codex"}</span>
                  <strong className="xy-pc-card__title">{isZh ? "186 部古籍 · 662 万字" : "186 works · 6.62M chars"}</strong>
                  <div className="xy-pc-row">
                    <span>{isZh ? "卷目" : "Volumes"}</span>
                    <strong>1,694</strong>
                  </div>
                  <div className="xy-pc-row">
                    <span>{isZh ? "验证样本" : "Cases"}</span>
                    <strong>59,199</strong>
                  </div>
                </div>
                <div
                  className="ly-piece xy-pc-card"
                  style={{ "--px-l": "58%", "--px-t": "6%", "--px-w": "38%" } as CSSProperties}
                >
                  <span className="xy-pc-card__eyebrow">{isZh ? "底本对照" : "Editions"}</span>
                  <div className="xy-pc-pill-row">
                    <span className="xy-pc-pill">{isZh ? "简繁互搜" : "Cross-script"}</span>
                    <span className="xy-pc-pill">{isZh ? "批注留档" : "Notes"}</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                className="loop-pause"
                aria-pressed="false"
                data-pause-label={isZh ? "Pause 暂停预览轮播" : "Pause preview gallery"}
                data-play-label={isZh ? "Play 继续预览轮播" : "Play preview gallery"}
                aria-label={isZh ? "Pause 暂停预览轮播" : "Pause preview gallery"}
              >
                <PauseIcon />
              </button>
            </div>

            <div className="span-3 start-10 hero__cta">
              <a className="btn btn--primary" href={appHref}>
                <span>{primaryLabel}</span>
                <ArrowMark />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Screen 2: Streamlined Interactive Workbench Preview (Zero Captions) */}
      <section id="showcase" className="section ground-surface" aria-labelledby="xy-showcase-h">
        <div className="wrap">
          <div className="section-head section-head--row">
            <div>
              <h2 id="xy-showcase-h">{isZh ? "实时工作台预览" : "Live workbench preview"}</h2>
              <p>
                {isZh
                  ? "切换排盘、星台、典籍、历典与验证界面，或点击画面直接进入原地实时体验。"
                  : "Switch across Chart, Observatory, Codex, Almanac and Verification, or launch the live workspace inline."}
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

      {/* Screen 3: Proof (counter-rolls) + 3 Linked Visual Tiles */}
      <section
        id="highlights"
        className="section ground-base"
        style={{ "--hm": 2 } as CSSProperties}
        aria-labelledby="xy-highlights-h"
      >
        <div className="wrap">
          <div className="section-head section-head--row">
            <div>
              <h2 id="xy-highlights-h">
                {isZh ? "一套本机星历，贯通排盘、典籍与私密计算" : "One local engine across charts, texts and privacy"}
              </h2>
            </div>
            <a className="link" href={pathFor("features", locale)}>
              {isZh ? "查看全部 29 门技法" : "Browse all 29 arts"}
            </a>
          </div>

          <dl className="stats" data-moment="counter-rolls">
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
            <a className="tile span-4" href={pathFor("features", locale)}>
              <div className="tile__media">
                <img
                  src={dualShot("/screens/almanac-ink.webp", "/screens/almanac-card.webp")}
                  alt={isZh ? "玄语东方天文历典与实算通书界面" : "Xuanyu live ephemeris almanac interface"}
                  width={1360}
                  height={860}
                  loading="lazy"
                  decoding="async"
                />
              </div>
              <div className="tile__head">
                <h3>{isZh ? "排盘与实算历典" : "Charting & live almanac"}</h3>
                <span className="tile__meta">29 / 66</span>
              </div>
              <p>
                {isZh
                  ? "一次录入生辰与出生地，在东西方 29 门技法、二十八宿与择日通书间同标对照。"
                  : "Enter birth details once to compare 29 arts, 28 lunar mansions and electional dates on one solar reference."}
              </p>
            </a>

            <a className="tile span-4" href={`${pathFor("guide", locale)}#codex`}>
              <div className="tile__media">
                <img
                  src={dualShot("/screens/dianji-ink.webp", "/screens/dianji.webp")}
                  alt={isZh ? "玄语典籍书房三栏精读界面" : "Xuanyu three-pane Classical Codex reader"}
                  width={1360}
                  height={860}
                  loading="lazy"
                  decoding="async"
                />
              </div>
              <div className="tile__head">
                <h3>{isZh ? "186 部离线典籍书房" : "186-work offline Codex"}</h3>
                <span className="tile__meta">{isZh ? "662 万字" : "6.62M"}</span>
              </div>
              <p>
                {isZh
                  ? "内置 1,694 卷术数原典，断网也能简繁互搜、对照底本并留存逐段批注。"
                  : "1,694 classical volumes built in offline with cross-script search, edition comparison and notes."}
              </p>
            </a>

            <a className="tile span-4" href={`${pathFor("legal", locale)}#privacy`}>
              <div className="tile__media" aria-hidden="true">
                <div className="tile__ui-panel">
                  <div className="tile__ui-row">
                    <span>{isZh ? "排盘引擎与星历" : "Charting engine"}</span>
                    <strong>{isZh ? "本机运行" : "Local"}</strong>
                  </div>
                  <div className="tile__ui-row">
                    <span>{isZh ? "生辰档案库" : "Birth profiles"}</span>
                    <strong>{isZh ? "0 自动上传" : "0 uploads"}</strong>
                  </div>
                  <div className="tile__ui-row">
                    <span>{isZh ? "备份迁移" : "Backup export"}</span>
                    <strong>{isZh ? "随时导出" : "Portable"}</strong>
                  </div>
                </div>
              </div>
              <div className="tile__head">
                <h3>{isZh ? "本地离线私算" : "Private local computing"}</h3>
                <span className="tile__meta">100%</span>
              </div>
              <p>
                {isZh
                  ? "免注册打开即用，首次加载后断网照常排盘查古籍；个人生辰记录始终留在本机。"
                  : "Use immediately with no sign-up. Charts and classics work offline after first load while archives stay local."}
              </p>
            </a>
          </div>
        </div>
      </section>

      {/* Screen 4: 29-Technique Live Specification Explorer */}
      <section
        id="techniques"
        className="section ground-surface"
        style={{ "--hm": 2 } as CSSProperties}
        aria-labelledby="xy-techniques-h"
      >
        <div className="wrap">
          <div className="section-head section-head--row">
            <div>
              <h2 id="xy-techniques-h">{home.techniques.title}</h2>
              <p>
                {isZh
                  ? "按命理、占卜与工具筛选查看每门技法的实测支持状态。"
                  : "Filter Natal, Divination and Tools to inspect live verified status."}
              </p>
            </div>
            <a className="link" href={pathFor("features", locale)}>
              {home.techniques.viewAllCta}
            </a>
          </div>
          <TechniqueIndex locale={locale} copy={copy} compact />
        </div>
      </section>

      {/* Screen 5: Dealt Moment #2 (liquid-type) + AI Privacy Boundary */}
      <section id="ask" className="section section--statement ground-base" aria-labelledby="xy-ask-h">
        <div className="wrap">
          <div className="mo-lt" data-moment="liquid-type">
            <h2 id="xy-ask-h" className="mo-lt__type">
              {isZh ? "问策只发摘要，底盘留在本机" : "Only confirmed highlights leave your device."}
            </h2>
          </div>

          <p className="xy-ask-lead">{home.ask.lead}</p>

          <div className="grid">
            <article className="xy-boundary-card xy-boundary-card--send span-6">
              <h3>{home.ask.sendTitle}</h3>
              <ul className="xy-boundary-list">
                {home.ask.sendItems.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </article>

            <article className="xy-boundary-card xy-boundary-card--hold span-6">
              <h3>{home.ask.holdTitle}</h3>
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
                  {index + 1}. {step.title}
                </strong>
                <span>{step.text}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Screen 6: Statistical Verification Split (SR-8: top-aligned, text left, visual right) */}
      <section
        id="verify"
        className="section ground-surface"
        style={{ "--hm": 2 } as CSSProperties}
        aria-labelledby="xy-verify-h"
      >
        <div className="wrap">
          <div className="grid xy-split-grid">
            <div className="span-5 xy-split-copy">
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
              <div className="xy-split-frame">
                <img
                  src={dualShot("/screens/verify-ink.webp", "/screens/verify.webp")}
                  alt={home.verify.figureAlt}
                  width={1360}
                  height={860}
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
                  <span>{isZh ? "锁定与修订如实留档" : "Locked audit trail"}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Screen 7: Platforms & Always-Open FAQ (ST-47) */}
      <section
        id="faq"
        className="section ground-base"
        style={{ "--hm": 2 } as CSSProperties}
        aria-labelledby="xy-faq-h"
      >
        <div className="wrap">
          <div className="grid">
            <div className="span-5">
              <div className="section-head">
                <h2 id="xy-faq-h">{home.faqTitle}</h2>
                <p>{home.faqLead}</p>
              </div>
              <div className="xy-platform-card" data-ui="status">
                <div className="xy-platform-card__head">
                  <svg className="xy-platform-icon" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
                    <rect x="3" y="4" width="18" height="12" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
                    <path d="M8 20h8M12 16v4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                  </svg>
                  <span className="t-label">{isZh ? "多端运行状态" : "Platform availability"}</span>
                </div>
                <div className="xy-platform-card__row">
                  <div>
                    <strong>{isZh ? "网页版工作台" : "Web Observatory"}</strong>
                    <span>{isZh ? "浏览器免安装 · 离线计算" : "Browser · Offline engine"}</span>
                  </div>
                  <span className="xy-platform-state is-live">{isZh ? "已上线" : "Live"}</span>
                </div>
                <div className="xy-platform-card__row">
                  <div>
                    <strong>Windows / Android / {isZh ? "鸿蒙" : "HarmonyOS"}</strong>
                    <span>{isZh ? "安全签名与校验筹备中" : "Signed builds in preparation"}</span>
                  </div>
                  <a className="link" href={pathFor("download", locale)}>
                    {isZh ? "查看进度" : "Status"}
                  </a>
                </div>
                <div className="xy-platform-card__row">
                  <div>
                    <strong>{isZh ? "命令行与外部 AI" : "CLI & External AI"}</strong>
                    <span>{isZh ? "本机批量排盘与古籍检索" : "Local batch & search"}</span>
                  </div>
                  <span className="xy-platform-state">{isZh ? "本机工具" : "Local"}</span>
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
