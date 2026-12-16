import { useState } from "react";
import type { HakataResult } from "../../platform/geomancy/hakata";

export const HAKATA_TABLET_ASSETS = {
  open: "/assets/ritual/hakata-open.webp",
  closed: "/assets/ritual/hakata-closed.webp",
} as const;

function HakataBoneVisual({ open, label }: { open: boolean; label: string }) {
  const [imgFailed, setImgFailed] = useState(false);

  if (imgFailed) {
    return (
      <span className="xy-geomancy-hakata-fallback" aria-hidden="true">
        {open ? "◎" : "▬"}
      </span>
    );
  }

  return (
    <img
      src={open ? HAKATA_TABLET_ASSETS.open : HAKATA_TABLET_ASSETS.closed}
      alt={`${label} · ${open ? "开面雕纹古骨" : "合面素面古骨"}`}
      width={64}
      height={102}
      loading="lazy"
      decoding="async"
      draggable={false}
      className="xy-geomancy-hakata-img"
      onError={() => setImgFailed(true)}
    />
  );
}

export function GeoMancyHakata({ result }: { result: HakataResult }) {
  return (
    <section className="xy-geomancy-hakata" aria-label="四片盘">
      <div className="xy-geomancy-hakata-tablets">
        {result.tablets.map((tablet) => (
          <article
            className={`xy-geomancy-hakata-tablet ${tablet.open ? "is-open" : "is-closed"}`}
            key={tablet.id}
          >
            <HakataBoneVisual open={tablet.open} label={tablet.label} />
            <strong>{tablet.label}</strong>
            <span>{tablet.open ? "开（单）" : "合（双）"}</span>
          </article>
        ))}
      </div>
      <div className="xy-geomancy-hakata-result">
        <strong data-tone={result.tone}>{result.figure_zh}</strong>
        <span>{result.figure}</span>
        <p>{result.reading}</p>
        <small>{result.orientation}</small>
      </div>
    </section>
  );
}
