import { CHANGELOG } from "../content/data";
import type { Locale, SiteCopy } from "../content/types";
import { PageHero } from "../components/PageHero";
import "./Changelog.css";

interface Props {
  locale: Locale;
  copy: SiteCopy;
}

export function Changelog({ locale, copy }: Props) {
  const page = copy.changelog;
  return (
    <div className="page page--changelog">
      <PageHero
        eyebrow={page.eyebrow}
        title={page.title}
        lead={page.lead}
        index={`v${CHANGELOG.currentVersion}`}
      />

      <section className="release-note-wrap" aria-label={page.releaseNoteTitle}>
        <div className="release-note">
          <div className="release-note__copy">
            <strong>{page.releaseNoteTitle}</strong>
            <p>{page.releaseNoteText}</p>
          </div>
          <span className="release-note__version">v{CHANGELOG.currentVersion}</span>
        </div>
      </section>

      <div className="timeline">
        {CHANGELOG.entries.map((entry, entryIndex) => {
          const isCurrent = entry.version === CHANGELOG.currentVersion;
          return (
            <article className="timeline-entry" key={entry.version} id={`v${entry.version.replaceAll(".", "-")}`}>
              <div className="timeline-entry__rail" aria-hidden="true">
                <span className={`timeline-entry__dot${isCurrent ? " is-current" : ""}`} />
                {entryIndex < CHANGELOG.entries.length - 1 ? <span className="timeline-entry__line" /> : null}
              </div>
              <div className="timeline-entry__content">
                <div className="timeline-entry__head">
                  <div>
                    <p className="timeline-entry__version">
                      v{entry.version}
                      {isCurrent ? <span className="timeline-entry__current">{page.currentLabel}</span> : null}
                    </p>
                    <h2>{locale === "zh" ? entry.titleZh : entry.titleEn}</h2>
                  </div>
                  <div className="timeline-entry__meta">
                    <span
                      className={`status-badge ${entry.state === "published" ? "status-badge--ready" : "status-badge--upcoming"}`}
                    >
                      <span className="status-badge__dot" aria-hidden="true" />
                      <span>{entry.state === "published" ? page.publishedLabel : page.unpublishedLabel}</span>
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
                    <div
                      key={`${entry.version}-${section.kind}`}
                      className={`timeline-section timeline-section--${section.kind}`}
                    >
                      <h3>{locale === "zh" ? section.titleZh : section.titleEn}</h3>
                      <ul>
                        {(locale === "zh" ? section.itemsZh : section.itemsEn).map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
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
