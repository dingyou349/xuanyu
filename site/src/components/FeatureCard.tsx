import type { FeatureItem, Locale, SiteCopy } from "../content/types";
import { SiteGroupGlyph } from "./SiteGlyph";
import { StatusBadge } from "./StatusBadge";

interface Props {
  item: FeatureItem;
  index: number;
  locale: Locale;
  copy: SiteCopy;
}

export function FeatureCard({ item, index, locale, copy }: Props) {
  const name = locale === "zh" ? item.name : item.nameEn;
  const summary = locale === "zh" ? item.summary : item.summaryEn;
  const capabilities = locale === "zh" ? item.capabilities : item.capabilitiesEn;
  const statusNote = locale === "zh" ? item.statusNote : item.statusNoteEn;
  const group = copy.groups[item.group];

  return (
    <article
      id={`feature-${item.id}`}
      className={`feature-card feature-card--${item.status}`}
      data-index={index}
    >
      <div className="feature-card__top">
        <span className="feature-card__group">
          <SiteGroupGlyph group={item.group} size={13} />
          <span>{group?.name || item.group}</span>
        </span>
        <StatusBadge status={item.status} copy={copy} />
      </div>

      <div className="feature-card__body">
        <h3>{name}</h3>
        <p className="feature-card__summary">{summary}</p>

        {capabilities.length > 0 ? (
          <div className="feature-card__block">
            <h4>{copy.features.capabilitiesLabel}</h4>
            <ul className="capability-list">
              {capabilities.map((capability) => (
                <li key={capability}>{capability}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {item.subtabs.length > 0 ? (
          <div className="feature-card__block">
            <h4>
              {copy.features.subtabsLabel} ({item.subtabs.length})
            </h4>
            <ul className="subtab-list">
              {item.subtabs.map((subtab) => {
                const note = locale === "zh" ? subtab.note : subtab.noteEn;
                const label = locale === "zh" ? subtab.label : subtab.labelEn;
                return (
                  <li key={subtab.id}>
                    <span
                      className={`subtab-chip subtab-chip--${subtab.status}`}
                      title={note || undefined}
                    >
                      {label}
                      {subtab.status !== "ready" ? (
                        <span className="subtab-chip__state">{copy.status[subtab.status]}</span>
                      ) : null}
                      {note ? <span className="sr-only">: {note}</span> : null}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
      </div>

      {item.status !== "ready" ? (
        <div className={`feature-card__note feature-card__note--${item.status}`}>
          <strong>{copy.features.statusNoteLabel}</strong>
          <p>{statusNote}</p>
        </div>
      ) : null}
    </article>
  );
}
