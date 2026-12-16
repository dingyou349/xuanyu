import type { Locale, SiteCopy } from "../content/types";
import { pathFor } from "../routes";
import { ArrowIcon } from "../components/Icons";
import { Astrolabe } from "../components/Ornaments";
import "./About.css";

interface Props {
  locale: Locale;
  copy: SiteCopy;
}

export function NotFound({ locale, copy }: Props) {
  return (
    <div className="page page--not-found">
      <div className="not-found__art" aria-hidden="true">
        <Astrolabe />
      </div>
      <div className="not-found__content">
        <p className="not-found__code">404</p>
        <h1>{copy.common.notFoundTitle}</h1>
        <p className="not-found__lead">{copy.common.notFoundText}</p>
        <div className="hero-actions not-found__actions">
          <a className="button button--primary not-found__btn" href={pathFor("home", locale)}>
            {copy.common.backHome}
            <ArrowIcon width={16} height={16} />
          </a>
          <a className="button button--quiet not-found__btn" href={pathFor("features", locale)}>
            {copy.nav.features}
          </a>
        </div>
      </div>
    </div>
  );
}
