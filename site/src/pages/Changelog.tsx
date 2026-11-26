import { CHANGELOG } from "../content";
import type { Locale, SiteCopy } from "../content/types";
import { PageHero } from "../components/PageHero";
import { RuleMark } from "../components/Ornaments";

interface Props {
  locale: Locale;
  copy: SiteCopy;
}

export function Changelog({ locale, copy }: Props) {
  const page = copy.changelog;
  return (
    <div className="page page--changelog">
      <PageHero eyebrow={page.eyebrow} title={page.title} lead={page.lead} index="02" />

      <section className="release-note">
        <p className="eyebrow">{page.releaseNoteTitle}</p>
        <p>{page.releaseNoteText}</p>
        <span className="release-note__version">{CHANGELOG.currentVersion}</span>
      </section>

      <div className="timeline">
        {CHANGELOG.entries.map((entry, entryIndex) => {
          const isCurrent = entry.version === CHANGELOG.currentVersion;
          return (
            <article className="timeline-entry" key={entry.version} id={`v${entry.version.replaceAll(".", "-")}`}>
              <div className="timeline-entry__rail">
                <span className="timeline-entry__dot" />
                {entryIndex < CHANGELOG.entries.length - 1 ? <span className="timeline-entry__line" /> : null}
              </div>
              <div className="timeline-entry__content">
                <div className="timeline-entry__head">
                  <div>
                    <p className="timeline-entry__version">
                      v{entry.version}
                      {isCurrent ? <span>{page.currentLabel}</span> : null}
                    </p>
                    <h2>{locale === "zh" ? entry.titleZh : entry.titleEn}</h2>
                  </div>
                  <div className="timeline-entry__meta">
                    <span className={`status-badge ${entry.state === "published" ? "status-badge--ready" : "status-badge--needs-backend"}`}>
                      <span className="status-badge__dot" aria-hidden="true" />
                      {entry.state === "published" ? page.publishedLabel : page.unpublishedLabel}
                    </span>
                    {entry.date ? (
                      <time dateTime={entry.date}>
                        {locale === "zh" ? entry.dateLabelZh : entry.dateLabelEn} · {entry.date}
                      </time>
                    ) : (
                      <span>{locale === "zh" ? entry.dateLabelZh : entry.dateLabelEn}</span>
                    )}
                  </div>
                </div>

                <p className="timeline-entry__summary">{locale === "zh" ? entry.summaryZh : entry.summaryEn}</p>

                <div className="timeline-sections">
                  {entry.sections.map((section) => (
                    <section className={`timeline-section timeline-section--${section.kind}`} key={`${entry.version}-${section.kind}`}>
                      <h3>{locale === "zh" ? section.titleZh : section.titleEn}</h3>
                      <ul>
                        {(locale === "zh" ? section.itemsZh : section.itemsEn).map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    </section>
                  ))}
                </div>
                <RuleMark />
              </div>
            </article>
          );
        })}
      </div>

      <a className="back-to-top" href="#top">
        {page.backToTop}
      </a>
    </div>
  );
}
