import { APP_PATH } from "../config";
import { DOWNLOADS, FEATURES } from "../content";
import type { Locale, SiteCopy } from "../content/types";
import { pathFor } from "../routes";
import { FAQItem } from "../components/FAQItem";
import { ArrowIcon, DownloadIcon, ExternalIcon } from "../components/Icons";
import { Astrolabe, RuleMark, Seal, StarField } from "../components/Ornaments";
import { ScreenshotFrame } from "../components/ScreenshotFrame";
import { SectionHeading } from "../components/SectionHeading";

interface Props {
  locale: Locale;
  copy: SiteCopy;
  pathname: string;
}

const HOME_GROUPS = ["命", "卜", "工具"];

export function Home({ locale, copy, pathname }: Props) {
  const home = copy.home;
  const text = (zh: string, en: string) => (locale === "zh" ? zh : en);
  const counts = FEATURES.counts;

  return (
    <>
      <section className="home-hero">
        <StarField />
        <div className="home-hero__inner">
          <div className="home-hero__copy">
            <p className="eyebrow home-hero__eyebrow">{home.heroEyebrow}</p>
            <h1>
              {home.heroTitle.map((line) => (
                <span key={line} className="home-hero__line">
                  {line}
                </span>
              ))}
            </h1>
            <p className="home-hero__lead">{home.heroLead}</p>
            <ul className="hero-badges">
              {home.heroBadges.map((badge) => (
                <li key={badge}>{badge}</li>
              ))}
            </ul>
            <div className="hero-actions">
              <a className="button button--primary button--large" href={pathFor("download", locale)}>
                <DownloadIcon />
                {home.primaryCta}
              </a>
              <a className="button button--quiet button--large" href={APP_PATH}>
                {home.secondaryCta}
                <ArrowIcon />
              </a>
            </div>
            <p className="hero-platforms">{home.platformLine}</p>
          </div>

          <div className="home-hero__visual">
            <div className="hero-plate">
              <div className="hero-plate__meta">
                <span>PLATE I</span>
                <span>{text("星盘 · 细线稿", "ASTROLABE · LINE STUDY")}</span>
              </div>
              <div className="hero-plate__art">
                <Astrolabe />
                <span className="hero-plate__vertical">{home.heroArtVertical}</span>
                <span className="hero-plate__annotation hero-plate__annotation--a">I</span>
                <span className="hero-plate__annotation hero-plate__annotation--b">II</span>
              </div>
              <div className="hero-plate__footer">
                <div>
                  <span className="hero-plate__tag">{home.heroScreenshotTitle}</span>
                  <p>{home.heroScreenshotCaption}</p>
                </div>
                <span className="hero-plate__seal">
                  <Seal />
                </span>
              </div>
              <span className="sr-only">{home.heroArtLabel}</span>
            </div>
          </div>
        </div>

        <div className="home-hero__statline">
          <div className="home-hero__stats">
            <span>
              <strong>{counts.menus}</strong>
              {text("个主菜单", "menus")}
            </span>
            <span>
              <strong>{counts.subtabs}</strong>
              {text("个子页签", "subpanels")}
            </span>
            <span>
              <strong>{counts.groups}</strong>
              {text("个分组", "groups")}
            </span>
            <span>
              <strong>{counts.byStatus.ready}</strong>
              {text("项整体可用", "available")}
            </span>
          </div>
          <span className="home-hero__scroll">{text("向下阅读", "SCROLL")}</span>
        </div>
      </section>

      <section className="section commitments">
        <SectionHeading
          eyebrow={home.commitmentsEyebrow}
          title={home.commitmentsTitle}
          lead={home.commitmentsLead}
          index="01"
        />
        <div className="commitment-grid">
          {home.commitments.map((item, index) => (
            <article key={item.title} className="commitment-card">
              <span className="commitment-card__number">{String(index + 1).padStart(2, "0")}</span>
              <h3>{item.title}</h3>
              <p>{item.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="section capability-section">
        <SectionHeading
          eyebrow={home.capabilityEyebrow}
          title={home.capabilityTitle}
          lead={home.capabilityLead}
          index="02"
          action={
            <a className="text-link" href={pathFor("features", locale)}>
              {home.capabilityViewAll}
              <ArrowIcon width={16} height={16} />
            </a>
          }
        />
        <div className="capability-grid">
          {HOME_GROUPS.map((groupId, index) => {
            const group = copy.groups[groupId];
            const items = FEATURES.items.filter((item) => item.group === groupId);
            const featured = items.slice(0, 6);
            return (
              <article className="capability-card" key={groupId}>
                <div className="capability-card__head">
                  <span className="capability-card__index">{group?.index || String(index + 1).padStart(2, "0")}</span>
                  <span className="capability-card__count">
                    {home.capabilityCountTemplate
                      .replace("{menus}", String(items.length))
                      .replace("{subtabs}", String(items.reduce((total, item) => total + item.subtabs.length, 0)))}
                  </span>
                </div>
                <h3>{group?.name || groupId}</h3>
                <p>{group?.tagline}</p>
                <ul className="capability-chips">
                  {featured.map((item) => {
                    const itemName = locale === "zh" ? item.name : item.nameEn;
                    return (
                      <li key={item.id} className={item.status === "ready" ? "" : `is-${item.status}`}>
                        {itemName}
                        {item.status !== "ready" ? <span className="chip-mark" aria-hidden="true"> · </span> : null}
                        {item.status !== "ready" ? (
                          <span className="chip-status">{copy.status[item.status]}</span>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
                <a className="capability-card__link" href={`${pathFor("features", locale)}#group-${groupId}`}>
                  {home.capabilityViewAll}
                  <ArrowIcon width={15} height={15} />
                </a>
              </article>
            );
          })}
        </div>
      </section>

      <section className="section gallery-section">
        <SectionHeading eyebrow={home.galleryEyebrow} title={home.galleryTitle} lead={home.galleryLead} index="03" />
        <div className="gallery-scroller">
          {home.gallery.map((item, index) => (
            <ScreenshotFrame
              key={item.title}
              title={item.title}
              caption={item.caption}
              copy={copy}
              ratio={index === 0 ? "4 / 3" : "16 / 10"}
              dark={index % 2 === 0}
              className={index === 0 ? "gallery-card gallery-card--lead" : "gallery-card"}
            />
          ))}
        </div>
        <p className="section-footnote section-footnote--mark">{home.galleryNote}</p>
      </section>

      <section className="section local-section">
        <div className="local-section__grid">
          <div className="local-section__intro">
            <p className="eyebrow">{home.localEyebrow}</p>
            <h2>{home.localTitle}</h2>
            <p>{home.localLead}</p>
            <RuleMark />
          </div>
          <div className="local-points">
            {home.localPoints.map((point, index) => (
              <article key={point.title} className="local-point">
                <span>{String(index + 1).padStart(2, "0")}</span>
                <div>
                  <h3>{point.title}</h3>
                  <p>{point.text}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
        <div className="online-note">
          <div>
            <p className="eyebrow">{home.localOnlineTitle}</p>
            <p>{home.localOnlineText}</p>
          </div>
          <a className="text-link" href={APP_PATH}>
            {home.localOnlineCta}
            <ArrowIcon width={16} height={16} />
          </a>
        </div>
      </section>

      <section className="section download-cta">
        <SectionHeading
          eyebrow={home.downloadEyebrow}
          title={home.downloadTitle}
          lead={home.downloadLead}
          index="04"
          action={
            <a className="text-link" href={pathFor("download", locale)}>
              {home.downloadPageCta}
              <ArrowIcon width={16} height={16} />
            </a>
          }
        />
        <div className="mini-platform-grid">
          {DOWNLOADS.platforms.map((platform) => (
            <a className="mini-platform" href={`${pathFor("download", locale)}#platform-${platform.id}`} key={platform.id}>
              <span className="mini-platform__label">{locale === "zh" ? platform.labelZh : platform.labelEn}</span>
              <span className="mini-platform__status">{home.downloadStatus}</span>
              <span className="mini-platform__arrow">
                <ArrowIcon width={18} height={18} />
              </span>
            </a>
          ))}
        </div>
        <div className="download-cta__footer">
          <p>
            <span className="status-dot" aria-hidden="true" />
            {home.downloadStatus}
          </p>
          <a className="button button--quiet" href={APP_PATH}>
            {home.downloadOnlineCta}
            <ArrowIcon width={15} height={15} />
          </a>
        </div>
      </section>

      <section className="section faq-section">
        <SectionHeading eyebrow={home.faqEyebrow} title={home.faqTitle} index="05" />
        <div className="faq-list">
          {home.faq.map((item, index) => (
            <FAQItem key={item.question} question={item.question} answer={item.answer} index={index} />
          ))}
        </div>
      </section>

      <section className="closing-section">
        <div className="closing-section__inner">
          <p className="eyebrow">{home.closingEyebrow}</p>
          <h2>{home.closingTitle}</h2>
          <p>{home.closingText}</p>
          <div className="hero-actions">
            <a className="button button--primary" href={pathFor("features", locale)}>
              {copy.nav.features}
              <ArrowIcon />
            </a>
            <a className="button button--quiet" href={APP_PATH}>
              {copy.actions.online}
              <ExternalIcon width={14} height={14} />
            </a>
          </div>
        </div>
        <span className="closing-section__seal">
          <Seal />
        </span>
        <span className="closing-section__pathname">{pathname}</span>
      </section>
    </>
  );
}
