import { Sparkles } from "lucide-react";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import type { PosterEdition } from "@/ai/oracle/posterCanvasExport";

export const SHARE_POSTER_EDITIONS: readonly { value: PosterEdition; label: string; requiredSku?: string }[] = [
  { value: "obsidian", label: "松墨素金" },
  { value: "codex", label: "宋刻宣纸" },
  { value: "vermilion", label: "朱砂印谱" },
  { value: "dunhuang", label: "敦煌长卷" },
  { value: "celadon", label: "天青手卷" },
];

export function resolvePosterCosmeticGate(_edition: PosterEdition, _sealText: string) {
  return {
    editionSku: null,
    sealSku: null,
  };
}

export interface SharePosterCosmeticBarProps {
  edition: PosterEdition;
  onEditionChange: (next: PosterEdition) => void;
  sealText: string;
  onSealTextChange: (next: string) => void;
}

export function SharePosterCosmeticBar({
  edition,
  onEditionChange,
  sealText,
  onSealTextChange,
}: SharePosterCosmeticBarProps) {
  return (
    <div className="grid gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-xy-text-secondary">装帧版式</span>
        <SegmentedControl
          value={edition}
          options={SHARE_POSTER_EDITIONS.map((item) => ({
            value: item.value,
            label: item.label,
          }))}
          onValueChange={(next) => onEditionChange(next as PosterEdition)}
          ariaLabel="选择长图版式"
          size="xs"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-xy-border bg-xy-surface-sunken/50 px-3 py-2">
        <div className="flex items-center gap-1.5 text-xs text-xy-text-secondary">
          <Sparkles size={13} className="text-xy-accent" aria-hidden="true" />
          <span>自定义落款印章</span>
          <span className="text-[11px] text-xy-text-muted">随长图免费导出</span>
        </div>
        <Input
          type="text"
          value={sealText}
          maxLength={6}
          placeholder="刻入 2-6 字斋号"
          aria-label="自定义落款朱文印章"
          className="h-7 w-36 text-xs"
          onChange={(e) => onSealTextChange(e.target.value.slice(0, 6))}
        />
      </div>
    </div>
  );
}
