import { APP_PATH } from "../config";
import { DOWNLOADS } from "../content";
import type { Locale, SiteCopy } from "../content/types";
import { ArrowIcon, DownloadIcon, ShieldIcon } from "../components/Icons";
import { PageHero } from "../components/PageHero";
import { PlatformCard } from "../components/PlatformCard";
import { RuleMark } from "../components/Ornaments";

interface Props {
  locale: Locale;
  copy: SiteCopy;
}

export function Download({ locale, copy }: Props) {
  const data = DOWNLOADS;
  const unpublished = data.releaseState !== "published";

  return (
    <div className="page page--download">
      <PageHero eyebrow={copy.download.eyebrow} title={copy.download.title} lead={copy.download.lead} index="03">
        <div className="release-meta">
          <span>{copy.download.currentVersionLabel}</span>
          <strong>{data.version}</strong>
          <span className="release-meta__state">{unpublished ? copy.download.unpublishedLabel : copy.download.publishedLabel}</span>
        </div>
      </PageHero>

      <section className="release-banner" aria-labelledby="release-banner-title">
        <div className="release-banner__mark">
          <DownloadIcon width={22} height={22} />
        </div>
        <div>
          <h2 id="release-banner-title">{copy.download.statusBannerTitle}</h2>
          <p>{copy.download.statusBannerText}</p>
        </div>
        <span className="status-pulse" aria-hidden="true" />
      </section>

      <section className="platform-list" aria-label={copy.nav.download}>
        {data.platforms.map((platform, index) => (
          <PlatformCard key={platform.id} platform={platform} index={index + 1} locale={locale} copy={copy} />
        ))}
      </section>

      <section className="online-download-card">
        <div>
          <p className="eyebrow">{copy.download.onlineEyebrow}</p>
          <h2>{copy.download.onlineTitle}</h2>
          <p>{copy.download.onlineText}</p>
        </div>
        <a className="button button--primary button--large" href={APP_PATH}>
          {copy.download.onlineCta}
          <ArrowIcon />
        </a>
      </section>

      <section className="download-verification">
        <div className="download-verification__intro">
          <ShieldIcon width={24} height={24} />
          <h2>{copy.download.verifyTitle}</h2>
          <p>{copy.download.verifyText}</p>
          <RuleMark />
        </div>
        <div className="download-verification__rules">
          {copy.download.verifyBullets.map((item, index) => (
            <div key={item} className="verification-rule">
              <span>{String(index + 1).padStart(2, "0")}</span>
              <p>{item}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="download-history" aria-labelledby="download-history-title">
        <div className="download-history__head">
          <div>
            <h2 id="download-history-title">{copy.download.historyTitle}</h2>
          </div>
          <p>{copy.download.historyUnsafeNote}</p>
        </div>
        <div className="download-history__empty">
          <span>—</span>
          <p>{copy.download.historyEmpty}</p>
        </div>
      </section>

      <section className="download-notes" aria-labelledby="download-notes-title">
        <h2 id="download-notes-title">{copy.download.notesTitle}</h2>
        <p>{locale === "zh" ? data.notesZh : data.notesEn}</p>
        <p className="download-notes__secondary">{copy.download.verifyText}</p>
      </section>
    </div>
  );
}
