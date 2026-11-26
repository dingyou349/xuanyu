import type { Locale, SiteCopy } from "../content/types";
import { CheckIcon } from "../components/Icons";
import { PageHero } from "../components/PageHero";
import { ScreenshotFrame } from "../components/ScreenshotFrame";
import { TOC } from "../components/TOC";

interface Props {
  locale: Locale;
  copy: SiteCopy;
}

export function Guide({ locale, copy }: Props) {
  const guide = copy.guide;
  return (
    <div className="page page--guide">
      <PageHero eyebrow={guide.eyebrow} title={guide.title} lead={guide.lead} index="09" />

      <div className="doc-layout">
        <TOC
          sections={guide.sections.map((section) => ({ id: section.id, title: section.title }))}
          copy={copy}
          ariaLabel={guide.tocLabel}
        />

        <article className="doc-body">
          {guide.sections.map((section, index) => (
            <section key={section.id} id={section.id} className="guide-section" aria-labelledby={`guide-${section.id}-title`}>
              <div className="guide-section__head">
                <span>{String(index + 1).padStart(2, "0")}</span>
                <h2 id={`guide-${section.id}-title`}>{section.title}</h2>
              </div>
              <div className="guide-section__content">
                {section.paragraphs.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}

                {section.steps ? (
                  <ol className="step-list">
                    {section.steps.map((step) => (
                      <li key={step}>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ol>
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
                    <span>{locale === "zh" ? "注意" : "Note"}</span>
                    <p>{section.note}</p>
                  </aside>
                ) : null}

                {section.screenshot ? (
                  <ScreenshotFrame
                    title={section.title}
                    caption={section.screenshot}
                    copy={copy}
                    ratio="16 / 9"
                    className="guide-screenshot"
                  />
                ) : null}
              </div>
            </section>
          ))}
        </article>
      </div>
    </div>
  );
}
