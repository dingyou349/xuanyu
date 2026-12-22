import { UPSTREAM_REPO, XUANYU_REPO } from "../config";
import type { Locale, SiteCopy } from "../content/types";
import { ExternalIcon } from "../components/Icons";
import { Astrolabe, Seal } from "../components/Ornaments";
import { PageHero } from "../components/PageHero";
import { SectionHeading } from "../components/SectionHeading";
import "./About.css";

interface Props {
  locale: Locale;
  copy: SiteCopy;
}

export function About({ locale, copy }: Props) {
  const about = copy.about;
  const isZh = locale === "zh";
  return (
    <div className="page page--about">
      <PageHero eyebrow={about.eyebrow} title={about.title} lead={about.lead} />

      <section className="about-intro">
        <div className="about-intro__text">
          {about.intro.map((paragraph, index) => (
            <p key={paragraph} className={index === 0 ? "about-intro__lead" : undefined}>
              {paragraph}
            </p>
          ))}
        </div>
        <div className="about-quote-shell">
          <blockquote className="about-quote">
            <span className="about-quote__mark" aria-hidden="true">
              “
            </span>
            <p>{about.quote}</p>
            <cite>{about.quoteSource}</cite>
            <Seal />
          </blockquote>
        </div>
      </section>

      <section className="section about-principles">
        <SectionHeading eyebrow={about.principlesEyebrow} title={about.principlesTitle} />
        <div className="principles-grid">
          {about.principles.map((principle, index) => (
            <article key={principle.title} className="principle-card">
              <span className="principle-card__index">{String(index + 1).padStart(2, "0")}</span>
              <h3>{principle.title}</h3>
              <p>{principle.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="section about-stack">
        <div className="about-stack__visual" aria-hidden="true">
          <Astrolabe />
        </div>
        <div className="about-stack__content">
          <h2>{about.stackTitle}</h2>
          <p className="about-stack__lead">{about.stackText}</p>
          <dl className="stack-list">
            {about.stack.map((item) => (
              <div key={item.label}>
                <dt>{item.label}</dt>
                <dd>{item.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="section credits-section" id="credits">
        <SectionHeading
          eyebrow={about.creditsEyebrow}
          title={about.creditsTitle}
          lead={about.creditsText}
        />
        <div className="credits-list">
          {about.credits.map((credit, index) => (
            <article key={credit.name} className="credit-item">
              <span className="credit-item__index">{String(index + 1).padStart(2, "0")}</span>
              <div className="credit-item__copy">
                <h3>{credit.name}</h3>
                <p>{credit.text}</p>
              </div>
              <span className="credit-item__license">{credit.license}</span>
            </article>
          ))}
        </div>
      </section>

      <section className="about-status">
        <div className="about-status__copy">
          <h2>{about.statusTitle}</h2>
          <p>{about.statusText}</p>
        </div>
        <div className="about-status__upstream">
          <p>{about.upstreamNote}</p>
          <div className="about-status__links">
            <a className="text-link" href={XUANYU_REPO} target="_blank" rel="noopener noreferrer">
              {isZh ? "访问玄语 GitHub 开源仓库" : "Visit Xuanyu GitHub Repository"}
              <ExternalIcon width={15} height={15} />
            </a>
            <a className="text-link" href={UPSTREAM_REPO} target="_blank" rel="noopener noreferrer">
              {copy.legal.upstreamLinkLabel}
              <ExternalIcon width={15} height={15} />
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
