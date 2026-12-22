import { SITE_LAST_UPDATED, UPSTREAM_REPO, XUANYU_REPO } from "../config";
import type { Locale, SiteCopy } from "../content/types";
import { ExternalIcon } from "../components/Icons";
import { PageHero } from "../components/PageHero";
import { TOC } from "../components/TOC";
import "./Docs.css";

interface Props {
  locale: Locale;
  copy: SiteCopy;
}

export function Legal({ locale, copy }: Props) {
  const page = copy.legal;
  const isZh = locale === "zh";
  return (
    <div className="page page--legal">
      <PageHero eyebrow={page.eyebrow} title={page.title} lead={page.lead}>
        <p className="legal-updated">
          {page.updatedLabel}: <time dateTime={SITE_LAST_UPDATED}>{SITE_LAST_UPDATED}</time>
        </p>
      </PageHero>

      <div className="doc-layout doc-layout--legal">
        <TOC
          sections={page.sections.map((section) => ({ id: section.id, title: section.title }))}
          copy={copy}
          ariaLabel={page.tocLabel}
        />

        <article className="doc-body doc-body--legal">
          {page.sections.map((section, index) => (
            <section
              key={section.id}
              id={section.id}
              className="legal-section"
              aria-labelledby={`legal-${section.id}-title`}
            >
              <div className="legal-section__head">
                <span className="doc-section__index">{String(index + 1).padStart(2, "0")}</span>
                <h2 id={`legal-${section.id}-title`}>{section.title}</h2>
              </div>
              <div className="doc-prose">
                {section.paragraphs.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
                {section.bullets ? (
                  <ul className="legal-bullets">
                    {section.bullets.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </section>
          ))}

          <aside className="upstream-panel">
            <h2>{page.upstreamTitle}</h2>
            <p>{page.upstreamText}</p>
            <div className="upstream-panel__links">
              <a className="text-link" href={XUANYU_REPO} target="_blank" rel="noopener noreferrer">
                {isZh ? "玄语开源仓库（dingyou349/xuanyu）" : "Xuanyu Open-Source Repo (dingyou349/xuanyu)"}
                <ExternalIcon width={15} height={15} />
              </a>
              <a className="text-link" href={UPSTREAM_REPO} target="_blank" rel="noopener noreferrer">
                {page.upstreamLinkLabel}
                <ExternalIcon width={15} height={15} />
              </a>
            </div>
          </aside>
        </article>
      </div>
    </div>
  );
}
