import { useEffect, useState } from "react";
import { Download, EyeOff, Share2 } from "lucide-react";
import { BottomSheet } from "@/components/ui/adaptive-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { haptic } from "../../mobile/mobileHaptics";
import type { UserProfile } from "../../profile/profileManager";
import type { AgentConversationTurn } from "../agent/types";
import { renderReadingPosterCanvas, type ReadingPosterTheme } from "./readingPosterCanvas";

export interface MobileSharePosterSheetProps {
  turn: AgentConversationTurn | null;
  selfProfile?: UserProfile | null;
  onClose: () => void;
  onShared?: (message: string) => void;
}

/**
 * Oriental aesthetic reading poster generator & share sheet (宣纸 / 松墨 + Privacy mask).
 */
export function MobileSharePosterSheet({
  turn,
  selfProfile,
  onClose,
  onShared,
}: MobileSharePosterSheetProps) {
  const [posterTheme, setPosterTheme] = useState<ReadingPosterTheme>("paper");
  const [hidePrivacy, setHidePrivacy] = useState(true);
  const [previewUrl, setPreviewUrl] = useState("");
  const [busy, setBusy] = useState(false);

  const open = Boolean(turn);
  const techniqueLabels = (turn?.orchestration?.groundedFacts ?? [])
    .filter((f) => f.status === "computed")
    .map((f) => f.label);

  useEffect(() => {
    if (!turn) {
      setPreviewUrl("");
      return;
    }
    const canvas = renderReadingPosterCanvas({
      theme: posterTheme,
      query: turn.query,
      markdown: turn.markdown,
      techniqueLabels,
      subjectLabel: selfProfile ? `${selfProfile.name} (${selfProfile.date})` : undefined,
      hidePrivacy,
    });
    if (canvas) {
      try {
        setPreviewUrl(canvas.toDataURL("image/png"));
      } catch {
        setPreviewUrl("");
      }
    }
  }, [hidePrivacy, posterTheme, selfProfile, techniqueLabels.join(","), turn]);

  const buildCanvas = () =>
    turn
      ? renderReadingPosterCanvas({
          theme: posterTheme,
          query: turn.query,
          markdown: turn.markdown,
          techniqueLabels,
          subjectLabel: selfProfile ? `${selfProfile.name} (${selfProfile.date})` : undefined,
          hidePrivacy,
        })
      : null;

  const handleDownload = () => {
    const canvas = buildCanvas();
    if (!canvas) return;
    haptic("selection");
    const url = canvas.toDataURL("image/png");
    const link = document.createElement("a");
    link.href = url;
    link.download = `xuanyu-reading-${Date.now()}.png`;
    link.click();
    onShared?.("已保存高清解读长图");
    onClose();
  };

  const handleNativeShare = async () => {
    const canvas = buildCanvas();
    if (!canvas) return;
    setBusy(true);
    haptic("selection");
    try {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      if (blob && typeof navigator !== "undefined" && typeof navigator.share === "function") {
        const file = new File([blob], `xuanyu-reading-${Date.now()}.png`, { type: "image/png" });
        const canShareFiles =
          typeof navigator.canShare === "function" ? navigator.canShare({ files: [file] }) : false;
        if (canShareFiles) {
          await navigator.share({
            title: "玄语 · 多维命理解读",
            files: [file],
          });
          onShared?.("已调起系统分享");
          onClose();
          return;
        }
      }
      handleDownload();
    } catch {
      // User dismissed share sheet gracefully
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet open={open} title="生成解读分享长图" onClose={onClose}>
      <div className="flex flex-col gap-3.5 px-4 pb-5 pt-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5" role="radiogroup" aria-label="长图底色主题">
            {(
              [
                { value: "paper", label: "宣纸素笺" },
                { value: "ink", label: "松墨夜卷" },
              ] as const
            ).map((item) => {
              const active = posterTheme === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  className={`min-h-9 rounded-full border px-3 text-xs font-medium transition-colors ${
                    active
                      ? "border-xy-accent bg-xy-accent-soft text-xy-accent"
                      : "border-xy-hairline bg-xy-surface text-xy-text-secondary"
                  }`}
                  onClick={() => {
                    haptic("selection");
                    setPosterTheme(item.value);
                  }}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 text-xs text-xy-text-secondary">
            <Checkbox
              checked={hidePrivacy}
              onCheckedChange={(checked) => {
                haptic("light");
                setHidePrivacy(Boolean(checked));
              }}
            />
            <EyeOff className="size-3.5 text-xy-text-muted" aria-hidden="true" />
            <span>隐藏姓名生辰</span>
          </label>
        </div>

        <div className="max-h-[48dvh] overflow-y-auto rounded-2xl border border-xy-hairline bg-xy-surface-sunken p-2">
          {previewUrl ? (
            <img
              src={previewUrl}
              alt="解读分享长图预览"
              className="mx-auto block w-full max-w-[360px] rounded-xl shadow-sm"
            />
          ) : (
            <p className="py-8 text-center text-xs text-xy-text-muted">正在生成高清预览…</p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <Button type="button" variant="outline" className="min-h-11 rounded-xl" onClick={handleDownload}>
            <Download className="size-4" aria-hidden="true" />
            <span>保存高清图</span>
          </Button>
          <Button
            type="button"
            className="min-h-11 rounded-xl"
            disabled={busy}
            onClick={() => void handleNativeShare()}
          >
            <Share2 className="size-4" aria-hidden="true" />
            <span>立即分享</span>
          </Button>
        </div>
      </div>
    </BottomSheet>
  );
}
