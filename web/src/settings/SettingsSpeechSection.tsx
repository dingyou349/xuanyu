import { Check, Lock, Play, Square, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { equipCosmeticSku, startCosmeticTryOn, useCosmetics } from "../cosmetics/cosmeticStore";
import { useVoicePlayer } from "../ai/voice/useVoicePlayer";
import { VOICE_SPEED_OPTIONS, type VoiceSpeedOption } from "./voicePreferences";

const SAMPLE_PREVIEW_TEXT = "你好，这里是玄语灵枢。愿你今天节奏平和，把最重要的一件事稳稳落地。";

export function SettingsSpeechSection() {
  const { items, effectiveLoadout } = useCosmetics();
  const { playState, voiceSpeed, setVoiceSpeed, voiceNotice, play, stop } = useVoicePlayer();

  const voices = items.filter((item) => item.category === "voice_pack");
  const activeVoiceSku = effectiveLoadout.voicePackSku || "voice-standard-clear";
  const isBusy = playState === "loading" || playState === "playing";

  const handleTogglePreview = () => {
    if (isBusy) stop();
    else void play(SAMPLE_PREVIEW_TEXT, activeVoiceSku);
  };

  return (
    <div>
      <header className="xy-cgpt-settings-section-head">
        <h3 className="xy-cgpt-settings-section-title">语音</h3>
        <p className="xy-cgpt-settings-section-desc">
          选择播报音色与默认朗读语速，设置后将同步作用于解盘朗读与全屏语音对话。
        </p>
      </header>

      <div className="xy-cgpt-row-list">
        <div className="xy-cgpt-row">
          <div className="xy-cgpt-row-copy">
            <span className="xy-cgpt-row-label">默认朗读语速</span>
            <p className="xy-cgpt-row-hint">
              {VOICE_SPEED_OPTIONS.find((o) => o.value === voiceSpeed)?.hint || "自然标准"}
            </p>
          </div>
          <div className="xy-cgpt-row-control">
            <div className="xy-cgpt-seg-group" role="group" aria-label="默认朗读语速">
              {VOICE_SPEED_OPTIONS.map((opt) => (
                <Button
                  key={opt.value}
                  unstyled
                  type="button"
                  className={`xy-cgpt-seg-btn${voiceSpeed === opt.value ? " is-active" : ""}`}
                  aria-pressed={voiceSpeed === opt.value}
                  onClick={() => setVoiceSpeed(opt.value as VoiceSpeedOption)}
                >
                  {opt.label}
                </Button>
              ))}
            </div>
          </div>
        </div>

        <div className="xy-cgpt-row">
          <div className="xy-cgpt-row-copy">
            <span className="xy-cgpt-row-label">试听当前音色</span>
            <p className="xy-cgpt-row-hint">点击即可试听当前选中的播报音色与语速效果</p>
          </div>
          <div className="xy-cgpt-row-control">
            <Button type="button" variant="outline" size="xs" onClick={handleTogglePreview}>
              {isBusy ? (
                <Square className="size-3 fill-current" aria-hidden="true" />
              ) : (
                <Play className="size-3.5" aria-hidden="true" />
              )}
              <span>{playState === "loading" ? "准备中…" : playState === "playing" ? "停止试听" : "试听效果"}</span>
            </Button>
          </div>
        </div>

        <div className="xy-cgpt-row xy-cgpt-row-stack">
          <div className="xy-cgpt-row-copy">
            <span className="xy-cgpt-row-label">
              <Volume2 className="size-4 text-xy-text-secondary" aria-hidden="true" />
              <span>播报音色包</span>
            </span>
            <p className="xy-cgpt-row-hint">点选即可切换，支持随时切换回默认音色</p>
          </div>

          <div className="xy-cgpt-voice-list" role="radiogroup" aria-label="播报音色选择">
            {voices.map((voice) => {
              const selected = voice.sku === activeVoiceSku;
              return (
                <button
                  key={voice.sku}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className={`xy-cgpt-voice-row${selected ? " is-active" : ""}`}
                  onClick={() => {
                    if (voice.usable) {
                      void equipCosmeticSku(voice.sku);
                    } else {
                      startCosmeticTryOn(voice.sku);
                    }
                  }}
                >
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="truncate text-sm font-medium text-xy-text">{voice.title}</span>
                    {voice.subtitle ? (
                      <span className="truncate text-xs text-xy-text-muted">{voice.subtitle}</span>
                    ) : null}
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-xy-text-muted">
                    {voice.usable ? (
                      selected ? (
                        <>
                          <Check className="size-4 text-xy-accent" aria-hidden="true" />
                          <span className="font-medium text-xy-accent">当前使用</span>
                        </>
                      ) : (
                        <span>{voice.priceFen === 0 ? "免费" : "已解锁"}</span>
                      )
                    ) : (
                      <>
                        <Lock className="size-3.5" aria-hidden="true" />
                        <span>会员音色</span>
                      </>
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          {voiceNotice ? (
            <p className="m-0 text-xs text-xy-text-muted" role="status">
              {voiceNotice}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
