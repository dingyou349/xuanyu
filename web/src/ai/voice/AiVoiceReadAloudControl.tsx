import { useState } from "react";
import { ChevronDown, Lock, Square, Volume2 } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "../../components/ui/popover";
import { equipCosmeticSku, startCosmeticTryOn, useCosmetics } from "../../cosmetics/cosmeticStore";
import { useVoicePlayer } from "./useVoicePlayer";

export interface AiVoiceReadAloudControlProps {
  text: string;
  disabled?: boolean;
}

const SPEED_OPTIONS = [0.9, 1.0, 1.25] as const;

export function AiVoiceReadAloudControl({ text, disabled = false }: AiVoiceReadAloudControlProps) {
  const { items, effectiveLoadout } = useCosmetics();
  const { playState, voiceSpeed, setVoiceSpeed, voiceNotice, play, stop } = useVoicePlayer();
  const [menuOpen, setMenuOpen] = useState(false);

  const voices = items.filter((item) => item.category === "voice_pack");
  const activeVoiceSku = effectiveLoadout.voicePackSku || "voice-standard-clear";
  const isBusy = playState === "loading" || playState === "playing";

  const handleTogglePlay = () => {
    if (isBusy) stop();
    else void play(text, activeVoiceSku);
  };

  return (
    <span className="inline-flex items-center gap-0.5">
      <ShadcnButton
        type="button"
        variant="ghost"
        size="xs"
        className="ai-bubble-btn"
        disabled={disabled || !text.trim()}
        aria-label={isBusy ? "停止语音朗读" : "语音朗读解盘"}
        title={isBusy ? "停止语音朗读" : "朗读本段解盘"}
        onClick={handleTogglePlay}
      >
        {isBusy ? (
          <Square size={12} aria-hidden="true" />
        ) : (
          <Volume2 size={13} aria-hidden="true" />
        )}
        <span>{playState === "loading" ? "合成中…" : playState === "playing" ? "停止" : "朗读"}</span>
      </ShadcnButton>

      <Popover open={menuOpen} onOpenChange={setMenuOpen}>
        <PopoverTrigger
          render={
            <ShadcnButton
              type="button"
              variant="ghost"
              size="icon-xs"
              className="ai-bubble-btn is-icon-only"
              disabled={disabled}
              aria-label="切换播报音色与语速"
              title="切换播报音色与语速"
            />
          }
        >
          <ChevronDown size={12} aria-hidden="true" />
        </PopoverTrigger>
        <PopoverContent align="start" className="w-64 p-2.5">
          <div className="grid gap-2">
            <div className="flex items-center justify-between text-[11px] font-medium text-xy-text-muted">
              <span>播报音色</span>
              <span>语速 {voiceSpeed}x</span>
            </div>
            <div className="grid gap-1">
              {voices.map((v) => {
                const selected = v.sku === activeVoiceSku;
                return (
                  <button
                    key={v.sku}
                    type="button"
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors ${
                      selected
                        ? "bg-xy-accent-soft font-medium text-xy-accent"
                        : "text-xy-text hover:bg-xy-surface-sunken"
                    }`}
                    onClick={() => {
                      if (v.usable) {
                        void equipCosmeticSku(v.sku);
                        void play(text, v.sku);
                        setMenuOpen(false);
                      } else {
                        startCosmeticTryOn(v.sku);
                        setMenuOpen(false);
                      }
                    }}
                  >
                    <span className="truncate">{v.title}</span>
                    {v.usable ? (
                      <span className="shrink-0 text-[10px] text-xy-text-muted">
                        {selected ? "当前" : v.priceFen === 0 ? "免费" : "已解锁"}
                      </span>
                    ) : (
                      <span className="inline-flex shrink-0 items-center gap-0.5 text-[10px] text-xy-text-muted">
                        <Lock size={10} aria-hidden="true" />
                        <span>解锁</span>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center justify-between gap-1 border-t border-xy-border pt-2">
              <span className="text-[11px] text-xy-text-muted">朗读倍速</span>
              <div className="inline-flex items-center gap-1">
                {SPEED_OPTIONS.map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    className={`rounded-md px-2 py-0.5 text-[11px] ${
                      voiceSpeed === spd
                        ? "bg-xy-accent-soft font-semibold text-xy-accent"
                        : "text-xy-text-secondary hover:bg-xy-surface-sunken"
                    }`}
                    onClick={() => setVoiceSpeed(spd)}
                  >
                    {spd}x
                  </button>
                ))}
              </div>
            </div>
            {voiceNotice ? (
              <p className="m-0 text-[11px] text-xy-text-muted" role="status">
                {voiceNotice}
              </p>
            ) : null}
          </div>
        </PopoverContent>
      </Popover>
    </span>
  );
}
