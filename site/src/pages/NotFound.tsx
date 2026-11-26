import type { Locale, SiteCopy } from "../content/types";
import { pathFor } from "../routes";
import { ArrowIcon } from "../components/Icons";
import { Astrolabe } from "../components/Ornaments";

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
        <p className="eyebrow">404</p>
        <h1>{copy.common.notFoundTitle}</h1>
        <p>{copy.common.notFoundText}</p>
        <div className="hero-actions">
          <a className="button button--primary" href={pathFor("home", locale)}>
            {copy.common.backHome}
            <ArrowIcon />
          </a>
          <a className="button button--quiet" href={pathFor("features", locale)}>
            {copy.nav.features}
          </a>
        </div>
      </div>
    </div>
  );
}
