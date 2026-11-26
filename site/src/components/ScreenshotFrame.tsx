import type { CSSProperties } from "react";
import type { SiteCopy } from "../content/types";

interface Props {
  title: string;
  caption: string;
  copy: SiteCopy;
  ratio?: string;
  className?: string;
  dark?: boolean;
}

export function ScreenshotFrame({ title, caption, copy, ratio = "16 / 10", className = "", dark = true }: Props) {
  const style = { "--frame-ratio": ratio } as CSSProperties;
  return (
    <figure className={`screenshot-frame${dark ? " screenshot-frame--ink" : " screenshot-frame--paper"} ${className}`.trim()}>
      <div
        className="screenshot-frame__canvas"
        style={style}
        role="img"
        aria-label={`${copy.common.screenshotPending}: ${title}. ${copy.common.screenshotPendingNote}`}
      >
        <span className="screenshot-frame__grid" aria-hidden="true" />
        <span className="screenshot-frame__orbit screenshot-frame__orbit--one" aria-hidden="true" />
        <span className="screenshot-frame__orbit screenshot-frame__orbit--two" aria-hidden="true" />
        <span className="screenshot-frame__cross" aria-hidden="true" />
        <span className="screenshot-frame__tag">{copy.common.screenshotPending}</span>
        <span className="screenshot-frame__title" aria-hidden="true">
          {title}
        </span>
      </div>
      <figcaption>
        <span className="screenshot-frame__caption-title">{title}</span>
        <span>{caption}</span>
      </figcaption>
    </figure>
  );
}
