import { Sparkles } from "lucide-react";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import type { PosterEdition } from "@/ai/oracle/posterCanvasExport";
import { commercialFeaturesEnabled } from "@/cloudCapabilities";
import { useCosmetics } from "@/cosmetics/cosmeticStore";

export const SHARE_POSTER_EDITIONS: readonly { value: PosterEdition; label: string; requiredSku?: string }[] = [
  { value: "obsidian", label: "松墨素金" },
  { value: "codex", label: "宋刻宣纸" },
  { value: "vermilion", label: "朱砂印谱" },
  { value: "dunhuang", label: "敦煌长卷", requiredSku: "poster-dunhuang-scroll" },
  { value: "celadon", label: "天青手卷", requiredSku: "poster-celadon-folio" },
];

export function resolvePosterCosmeticGate(edition: PosterEdition, sealText: string) {
  const editionMeta = SHARE_POSTER_EDITIONS.find((e) => e.value === edition);
  return {
    editionSku: editionMeta?.requiredSku ?? null,
    sealSku: sealText.trim() ? "seal-custom-vermilion" : null,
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
  const commercial = commercialFeaturesEnabled();
  const { items } = useCosmetics();
  const bySku = new Map(items.map((it) => [it.sku, it]));
  const sealUnlocked = !commercial || Boolean(bySku.get("seal-custom-vermilion")?.usable);
  const currentMeta = SHARE_POSTER_EDITIONS.find((e) => e.value === edition);
  const editionUnlocked = !commercial || !currentMeta?.requiredSku || Boolean(bySku.get(currentMeta.requiredSku)?.usable);

  return (
    <div className="grid gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-xy-text-secondary">装帧版式</span>
        <SegmentedControl
          value={edition}
          options={SHARE_POSTER_EDITIONS.map((item) => ({
            value: item.value,
            label: commercial && item.requiredSku && !bySku.get(item.requiredSku)?.usable ? `${item.label} · 试穿` : item.label,
          }))}
          onValueChange={(next) => onEditionChange(next as PosterEdition)}
          ariaLabel="选择长图版式"
          size="xs"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-xy-border bg-xy-surface-sunken/50 px-3 py-2">
        <div className="flex items-center gap-1.5 text-xs text-xy-text-secondary">
          <Sparkles size={13} className="text-xy-accent" aria-hidden="true" />
          <span>专属朱文印章</span>
          <span className="text-[11px] text-xy-text-muted">
            {sealUnlocked ? "已解锁 · 无水印" : "可先试刻预览"}
          </span>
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

      {!editionUnlocked ? (
        <p className="m-0 text-[11px] text-xy-text-muted">
          当前正在预览典藏版式「{currentMeta?.label}」；解锁后即可直接导出无水印高清长图（基础三套版式永久免费导出）。
        </p>
      ) : null}
    </div>
  );
}
