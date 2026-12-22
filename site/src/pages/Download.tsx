import { APP_PATH, XUANYU_CHECKSUMS_URL, XUANYU_RELEASES_URL, XUANYU_REPO } from "../config";
import { DOWNLOADS } from "../content/data";
import type { Locale, SiteCopy } from "../content/types";
import { ArrowIcon, CheckIcon, DownloadIcon, ExternalIcon, ShieldIcon } from "../components/Icons";
import { RuleMark } from "../components/Ornaments";
import { PageHero } from "../components/PageHero";
import { PlatformCard } from "../components/PlatformCard";
import "./Download.css";

interface Props {
  locale: Locale;
  copy: SiteCopy;
}

export function Download({ locale, copy }: Props) {
  const data = DOWNLOADS;
  const unpublished = data.releaseState !== "published";
  const isZh = locale === "zh";

  return (
    <div className="page page--download">
      <PageHero
        eyebrow={copy.download.eyebrow}
        title={copy.download.title}
        lead={copy.download.lead}
        index={`v${data.version}`}
      >
        <div className="release-meta">
          <span>{copy.download.currentVersionLabel}</span>
          <strong>v{data.version}</strong>
          <span className={`status-badge status-badge--${unpublished ? "partial" : "ready"}`}>
            <span className="status-badge__dot" aria-hidden="true" />
            <span>{unpublished ? copy.download.unpublishedLabel : copy.download.publishedLabel}</span>
          </span>
          {data.publishedAt ? (
            <span className="release-meta__date">
              {copy.download.releaseDateLabel}: <time dateTime={data.publishedAt}>{data.publishedAt}</time>
            </span>
          ) : null}
          <a className="text-link release-meta__link" href={XUANYU_CHECKSUMS_URL} target="_blank" rel="noopener noreferrer">
            <span>SHA256SUMS.txt</span>
            <ExternalIcon width={13} height={13} />
          </a>
        </div>
      </PageHero>

      <section className="download-notice" aria-labelledby="release-banner-title">
        <div className="release-banner release-banner--published">
          <div className="release-banner__mark" aria-hidden="true">
            <DownloadIcon width={20} height={20} />
          </div>
          <div className="release-banner__copy">
            <h2 id="release-banner-title">{copy.download.statusBannerTitle}</h2>
            <p>{copy.download.statusBannerText}</p>
          </div>
          <a
            className="button button--quiet release-banner__action"
            href={XUANYU_RELEASES_URL}
            target="_blank"
            rel="noopener noreferrer"
          >
            <span>{isZh ? "GitHub 发行页" : "GitHub Releases"}</span>
            <ExternalIcon width={14} height={14} />
          </a>
        </div>
      </section>

      <section className="platform-list platform-list--quad" aria-label={copy.nav.download}>
        {data.platforms.map((platform, index) => (
          <PlatformCard key={platform.id} platform={platform} index={index + 1} locale={locale} copy={copy} />
        ))}
      </section>

      <section className="download-spotlight" aria-labelledby="online-workbench-title">
        <div className="online-download-card">
          <div className="online-download-card__body">
            <span className="status-badge status-badge--ready">
              <span className="status-badge__dot" aria-hidden="true" />
              <span>{copy.download.onlineEyebrow}</span>
            </span>
            <h2 id="online-workbench-title">{copy.download.onlineTitle}</h2>
            <p className="online-download-card__lead">{copy.download.onlineText}</p>
            <ul className="online-download-card__list">
              {copy.download.onlineBullets.map((item) => (
                <li key={item}>
                  <CheckIcon width={15} height={15} />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="online-download-card__action">
            <a className="button button--primary button--large download-pill-btn" href={APP_PATH}>
              {copy.download.onlineCta}
              <ArrowIcon width={17} height={17} />
            </a>
          </div>
        </div>
      </section>

      <section className="download-verification">
        <div className="download-verification__intro">
          <span className="download-verification__icon" aria-hidden="true">
            <ShieldIcon width={22} height={22} />
          </span>
          <h2>{copy.download.verifyTitle}</h2>
          <p>{copy.download.verifyText}</p>
          <div className="download-docker-box">
            <span className="download-docker-box__label">
              {isZh ? "Docker 单容器离线自托管" : "Single-container offline Docker"}
            </span>
            <code>docker build -t xuanyu . &amp;&amp; docker run -p 8091:8091 xuanyu</code>
          </div>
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
          <h2 id="download-history-title">{copy.download.historyTitle}</h2>
          <p>{copy.download.historyUnsafeNote}</p>
        </div>
        <div className="download-history__empty download-history__links">
          <p>{copy.download.historyEmpty}</p>
          <div className="download-history__actions">
            <a className="text-link" href={XUANYU_CHECKSUMS_URL} target="_blank" rel="noopener noreferrer">
              <span>{isZh ? "查看 SHA256SUMS.txt" : "View SHA256SUMS.txt"}</span>
              <ExternalIcon width={14} height={14} />
            </a>
            <a className="text-link" href={XUANYU_REPO} target="_blank" rel="noopener noreferrer">
              <span>{isZh ? "浏览 GitHub 仓库" : "Browse GitHub Repo"}</span>
              <ExternalIcon width={14} height={14} />
            </a>
          </div>
        </div>
      </section>

      <section className="download-notes" aria-labelledby="download-notes-title">
        <h2 id="download-notes-title">{copy.download.notesTitle}</h2>
        <p>{locale === "zh" ? data.notesZh : data.notesEn}</p>
      </section>
    </div>
  );
}
