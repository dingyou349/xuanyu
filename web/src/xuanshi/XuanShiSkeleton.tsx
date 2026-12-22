import React from "react";

export const XuanShiOverviewSkeleton: React.FC = () => (
  <div className="xuanshi-skel-stack" aria-busy="true" aria-label="载入玄学史…">
    <div className="xuanshi-skel-bar is-hero" />
    <div className="xuanshi-skel-glass is-spotlight" />
    <div className="xuanshi-skel-bento">
      <div className="xuanshi-skel-glass is-lead" />
      <div className="xuanshi-skel-side">
        <div className="xuanshi-skel-glass is-half" />
        <div className="xuanshi-skel-glass is-half" />
      </div>
    </div>
    <div className="xuanshi-skel-glass is-pulse" />
  </div>
);

export const XuanShiDetailSkeleton: React.FC<{ label?: string }> = ({ label = "载入内容…" }) => (
  <div className="xuanshi-skel-stack" role="status" aria-busy="true" aria-label={label}>
    <div className="xuanshi-skel-row">
      <span className="xuanshi-skel-pill" />
      <span className="xuanshi-skel-pill is-sm" />
      <span className="xuanshi-skel-pill is-sm" />
    </div>
    <div className="xuanshi-skel-bar is-title" />
    <div className="xuanshi-skel-glass is-article" />
    <div className="xuanshi-skel-glass is-article-sm" />
    <span className="sr-only">{label}</span>
  </div>
);

export const XuanShiListSkeleton: React.FC<{ rows?: number; label?: string }> = ({
  rows = 5,
  label = "检索中…",
}) => (
  <div className="xuanshi-skel-list" role="status" aria-busy="true" aria-label={label}>
    {Array.from({ length: rows }).map((_, i) => (
      <div className="xuanshi-skel-glass is-row" key={i} />
    ))}
    <span className="sr-only">{label}</span>
  </div>
);
