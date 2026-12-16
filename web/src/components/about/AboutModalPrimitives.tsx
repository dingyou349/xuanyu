import { cva } from "class-variance-authority";
import React, { useState } from "react";
import type { BundledLicenseId } from "../../../../shared/legal/openSourceNotices";
import { INLINE_LICENSES, loadBundledLicenseText } from "./bundledLicenses";

export const aboutCatChipVariants = cva(
  "inline-flex h-7 cursor-pointer items-center gap-1 rounded-sm border px-[9px] text-xs transition-[border-color,background-color,color] duration-140",
  {
    variants: {
      active: {
        true: "border-[color-mix(in_srgb,var(--xy-accent)_46%,var(--xy-hairline-strong))] bg-[color-mix(in_srgb,var(--xy-accent-soft)_64%,var(--xy-surface-raised))] font-semibold text-xy-accent",
        false: "border-xy-hairline bg-xy-surface-raised font-medium text-xy-text-secondary hover:border-xy-hairline-strong hover:text-xy-text",
      },
    },
    defaultVariants: {
      active: false,
    },
  },
);

export const aboutLicenseTagVariants = cva(
  "inline-flex items-center rounded-codex border bg-xy-surface px-[7px] py-px font-mono text-[11px] font-medium leading-normal",
  {
    variants: {
      kind: {
        standard: "border-xy-hairline-strong text-xy-text-secondary",
        "no-explicit-license":
          "border-[color-mix(in_srgb,var(--xy-warning)_44%,var(--xy-hairline))] text-xy-warning",
        inspiration: "border-dashed border-xy-hairline-strong text-xy-text-muted",
      },
    },
    defaultVariants: {
      kind: "standard",
    },
  },
);

export const repoLinkClass =
  "inline-flex max-w-full items-center gap-1.5 rounded-md border border-xy-hairline-strong bg-xy-surface px-2.5 py-[5px] text-[12.5px] font-medium wrap-anywhere text-xy-accent no-underline transition-[border-color,background-color] duration-140 hover:border-xy-accent hover:bg-[color-mix(in_srgb,var(--xy-accent-soft)_50%,var(--xy-surface-raised))]";

export function AboutSectionBar() {
  return <span className="h-0.5 w-2.5 shrink-0 rounded-[1px] bg-xy-seal" aria-hidden="true" />;
}

export function LicenseTextDisclosure({
  licenseId,
  summaryTitle,
  summaryMeta,
  repoPath,
}: {
  licenseId: BundledLicenseId;
  summaryTitle: string;
  summaryMeta?: string;
  repoPath?: string;
}) {
  const inlineText = INLINE_LICENSES[licenseId] ?? null;
  const [text, setText] = useState<string | null>(inlineText);
  const [loading, setLoading] = useState(false);

  const handleToggle = async (event: React.SyntheticEvent<HTMLDetailsElement>) => {
    if (!event.currentTarget.open || text || loading) return;
    setLoading(true);
    const loaded = await loadBundledLicenseText(licenseId);
    setText(
      loaded
      ?? (repoPath
        ? `完整许可原文随源码与分发包保存在：${repoPath}`
        : "完整许可原文随项目分发包保留。"),
    );
    setLoading(false);
  };

  return (
    <details className="mt-0.5 text-xs text-xy-text-secondary" onToggle={handleToggle}>
      <summary className="cursor-pointer select-none font-medium text-xy-accent">
        <strong>{summaryTitle}</strong>
        {summaryMeta ? <span className="text-xy-text-muted"> — {summaryMeta}</span> : null}
      </summary>
      <pre className="mt-1.5 mb-0 max-h-[200px] overflow-auto whitespace-pre-wrap wrap-anywhere rounded-sm border border-xy-hairline bg-xy-surface px-3 py-2.5 font-mono text-[11px] leading-normal text-xy-text-secondary">
        {loading ? "正在读取许可原文…" : (text ?? (repoPath ? `原文位置：${repoPath}` : ""))}
      </pre>
    </details>
  );
}
