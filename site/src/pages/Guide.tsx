import type { Locale, SiteCopy } from "../content/types";
import { useThemeMode } from "../theme";
import { CheckIcon } from "../components/Icons";
import { PageHero } from "../components/PageHero";
import { TOC } from "../components/TOC";
import "./Docs.css";

interface Props {
  locale: Locale;
  copy: SiteCopy;
}

export function Guide({ locale, copy }: Props) {
  const guide = copy.guide;
  const { resolved } = useThemeMode();
  const showInk = resolved === "ink";

  return (
    <div className="page page--guide">
      <PageHero eyebrow={guide.eyebrow} title={guide.title} lead={guide.lead} />

      <div className="doc-layout">
        <TOC
          sections={guide.sections.map((section) => ({ id: section.id, title: section.title }))}
          copy={copy}
          ariaLabel={guide.tocLabel}
        />

        <article className="doc-body">
          {guide.sections.map((section, index) => (
            <section
              key={section.id}
              id={section.id}
              className="guide-section"
              aria-labelledby={`guide-${section.id}-title`}
            >
              <div className="guide-section__head">
                <span className="doc-section__index">{String(index + 1).padStart(2, "0")}</span>
                <h2 id={`guide-${section.id}-title`}>{section.title}</h2>
              </div>

              <div className="guide-section__content">
                <div className="doc-prose">
                  {section.paragraphs.map((paragraph) => (
                    <p key={paragraph}>{paragraph}</p>
                  ))}

                  {section.steps ? (
                    <div className="step-list-panel">
                      <ol className="step-list">
                        {section.steps.map((step) => (
                          <li key={step}>
                            <span>{step}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  ) : null}

                  {section.bullets ? (
                    <ul className="check-list">
                      {section.bullets.map((item) => (
                        <li key={item}>
                          <CheckIcon width={16} height={16} />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  ) : null}

                  {section.note ? (
                    <aside className="inline-note">
                      <span className="inline-note__label">{locale === "zh" ? "提示" : "Note"}</span>
                      <p>{section.note}</p>
                    </aside>
                  ) : null}
                </div>

                {section.figure ? (
                  <figure className="guide-figure">
                    <div className="guide-figure__frame">
                      <span className="xy-dual-shot">
                        <img
                          src={section.figure.srcInk}
                          alt={section.figure.alt}
                          width={section.figure.width}
                          height={section.figure.height}
                          hidden={!showInk}
                          loading={index === 0 ? undefined : "lazy"}
                          fetchPriority={index === 0 ? "high" : "low"}
                          decoding="async"
                        />
                        <img
                          src={section.figure.srcPaper}
                          alt={section.figure.alt}
                          width={section.figure.width}
                          height={section.figure.height}
                          hidden={showInk}
                          loading="lazy"
                          fetchPriority="low"
                          decoding="async"
                        />
                      </span>
                    </div>
                    <figcaption>{section.figure.caption}</figcaption>
                  </figure>
                ) : null}
              </div>
            </section>
          ))}
        </article>
      </div>
    </div>
  );
}
