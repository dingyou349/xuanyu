import { Slider as SliderPrimitive } from "@base-ui/react/slider";
import { Button } from "@/components/ui/button";
import { useEffect, useState } from "react";
import { describeReasoningEffort, type ThinkingLevel } from "../aiModelService";
import { clampThinkingLevelToSupport, type ModelReasoningSupport } from "./providerTelemetry";
import "./ai-reasoning-stars.css";

/**
 * 问策「推理等级」星辰滑块。
 *
 * 轨道是一条圆角胶囊：档位越高，沿轨道散布的星辰点亮得越多；
 * 「默认」（接口自行决定，相当于 Auto）是独立的液态金属形态；
 * 「关闭」（仅对支持显式关闭思考的模型呈现）呈现静默无光形态。
 */

export const REASONING_LEVELS: readonly ThinkingLevel[] = ["default", "low", "medium", "high", "xhigh", "max"];

const LEVEL_LABELS: Record<ThinkingLevel, string> = {
  off: "关闭",
  default: "默认",
  low: "低",
  medium: "中",
  high: "高",
  xhigh: "极高",
  max: "最大",
};

export function reasoningLevelLabel(level: ThinkingLevel): string {
  return LEVEL_LABELS[level];
}

const STARS: ReadonlyArray<{ x: number; lift: number; scale: number }> = [
  { x: 0.075, lift: -3.5, scale: 0.9 },
  { x: 0.185, lift: 3, scale: 0.66 },
  { x: 0.325, lift: -2.5, scale: 1.05 },
  { x: 0.455, lift: 3.5, scale: 0.68 },
  { x: 0.575, lift: -3.5, scale: 0.95 },
  { x: 0.685, lift: 2.5, scale: 0.64 },
  { x: 0.795, lift: -2.5, scale: 1.02 },
  { x: 0.885, lift: 3, scale: 0.72 },
];

function starLit(x: number, fraction: number): boolean {
  return x <= fraction + 0.012;
}

export interface AiReasoningStarSliderProps {
  thinkingLevel: ThinkingLevel;
  /** 当前模型是否支持调节推理档；不支持时整条置灰。 */
  reasoningAvailable: boolean;
  disabled: boolean;
  /** 动态限定当前模型真实支持的档位序列；缺省沿用 6 档完整刻度。 */
  levels?: readonly ThinkingLevel[];
  /** 当前模型推理支持对象（用于准确显示无误导的档位文案）。 */
  reasoningSupport?: ModelReasoningSupport;
  /** 是否在轨道下方渲染可点按的快速档位刻度按钮。 */
  showTicks?: boolean;
  /** 配色：xuanyu 走玄语主题令牌（墨夜暖金 / 宣纸玉青）；nebula 是备选的星云紫。 */
  palette?: "xuanyu" | "nebula";
  /** 显示档位名时把生效档位讲清楚；缺省用档位本名。 */
  model?: string;
  /** 是否在轨道上方渲染「推理等级 / 当前档」行；有外部标签（设置表单行）时关闭。 */
  showHeader?: boolean;
  /** 滑块的无障碍名称，默认「推理等级」。 */
  ariaLabel?: string;
  className?: string;
  onChange: (level: ThinkingLevel) => void;
}

export function AiReasoningStarSlider({
  thinkingLevel,
  reasoningAvailable,
  disabled,
  levels,
  reasoningSupport,
  showTicks = false,
  palette = "xuanyu",
  model,
  showHeader = true,
  ariaLabel = "推理等级",
  className,
  onChange,
}: AiReasoningStarSliderProps) {
  const activeLevels = levels && levels.length >= 2 ? levels : REASONING_LEVELS;
  const resolvedLevel = reasoningSupport
    ? clampThinkingLevelToSupport(thinkingLevel, reasoningSupport)
    : thinkingLevel;
  const exactIndex = activeLevels.indexOf(resolvedLevel);
  const fallbackIndex = activeLevels.indexOf("default");
  const committedIndex = exactIndex >= 0 ? exactIndex : fallbackIndex >= 0 ? fallbackIndex : 0;

  // 拖动过程中拇指与星辰跟着预览值走（实时预览），存储只在 commit 写一次。
  const [previewIndex, setPreviewIndex] = useState(committedIndex);
  useEffect(() => { setPreviewIndex(committedIndex); }, [committedIndex, activeLevels.length]);

  const index = Math.min(Math.max(0, previewIndex), activeLevels.length - 1);
  const fraction = activeLevels.length > 1 ? index / (activeLevels.length - 1) : 0;
  const previewLevel = activeLevels[index] ?? "default";
  const isAuto = previewLevel === "default";
  const isOff = previewLevel === "off";
  const inactive = !reasoningAvailable || disabled;

  const levelText = index === committedIndex && previewLevel !== "default" && model
    ? describeReasoningEffort(model, previewLevel, reasoningSupport)
    : LEVEL_LABELS[previewLevel];
  const valueText = `${LEVEL_LABELS[previewLevel]}档，共 ${activeLevels.length} 档`;

  const thumbSize = 26;
  const fillWidth = `calc(${(thumbSize / 2).toFixed(0)}px + (100% - ${thumbSize}px) * ${fraction})`;

  return (
    <div
      className={`xy-rs${className ? ` ${className}` : ""}${inactive ? " is-inactive" : ""}`}
      data-palette={palette}
      data-mode={isOff ? "off" : isAuto ? "auto" : undefined}
    >
      {showHeader && (
        <div className="xy-rs-head">
          <span className="xy-rs-caption">{ariaLabel}</span>
          <span className="xy-rs-level" data-mode={isOff ? "off" : isAuto ? "auto" : undefined}>{levelText}</span>
        </div>
      )}
      <SliderPrimitive.Root
        className="xy-rs-root"
        data-slot="slider"
        min={0}
        max={activeLevels.length - 1}
        step={1}
        thumbAlignment="edge"
        value={index}
        disabled={inactive}
        onValueChange={(next: number) => {
          if (activeLevels[next] !== undefined) setPreviewIndex(next);
        }}
        onValueCommitted={(next: number) => {
          if (activeLevels[next] !== undefined && next !== committedIndex) onChange(activeLevels[next]);
        }}
      >
        <SliderPrimitive.Control data-slot="slider-control" className="xy-rs-control">
          {/* 胶囊轨道：暗底是夜空，亮段是随档位生长的发光填充，Auto 是整条液态金属，Off 保持静默。 */}
          <div className="xy-rs-capsule" aria-hidden="true">
            {isOff ? null : isAuto ? (
              <div className="xy-rs-metal">
                <div className="xy-rs-metal-sheen" />
              </div>
            ) : (
              <div className="xy-rs-fill" style={{ width: fillWidth }} />
            )}
            <div className="xy-rs-stars">
              {STARS.map((star, starIndex) => {
                const lit = !inactive && !isOff && (isAuto ? true : starLit(star.x, fraction));
                return (
                  <span
                    key={`s${starIndex}-${lit ? "lit" : "dim"}`}
                    className={`xy-rs-star${lit ? " is-lit" : ""}`}
                    style={{
                      left: `${star.x * 100}%`,
                      top: `calc(50% + ${star.lift}px)`,
                      fontSize: `${(14 * star.scale).toFixed(1)}px`,
                    }}
                  >
                    <svg viewBox="0 0 24 24" width="1em" height="1em" focusable="false" aria-hidden="true">
                      <path d="M12 1.8c.7 4.9 1.9 7 3.4 8.2 1.4 1.1 3.6 1.8 6.8 2-3.2.2-5.4.9-6.8 2-1.5 1.2-2.7 3.3-3.4 8.2-.7-4.9-1.9-7-3.4-8.2-1.4-1.1-3.6-1.8-6.8-2 3.2-.2 5.4-.9 6.8-2C9.9 8.8 11.3 6.7 12 1.8Z" />
                    </svg>
                  </span>
                );
              })}
            </div>
          </div>
          <SliderPrimitive.Thumb
            data-slot="slider-thumb"
            className="xy-rs-thumb"
            aria-label={ariaLabel}
            aria-valuetext={valueText}
          />
        </SliderPrimitive.Control>
      </SliderPrimitive.Root>
      {showTicks && (
        <div className="xy-rs-ticks" role="group" aria-label="快捷选择推理档">
          {activeLevels.map((lvl, idx) => {
            const active = idx === committedIndex;
            return (
              <Button
                key={lvl}
                type="button"
                variant="ghost"
                size="xs"
                className={`xy-rs-tick${active ? " is-active" : ""}${lvl === "off" ? " is-off" : ""}`}
                aria-pressed={active}
                disabled={inactive}
                onClick={() => {
                  if (!inactive && lvl !== activeLevels[committedIndex]) {
                    setPreviewIndex(idx);
                    onChange(lvl);
                  }
                }}
              >
                {LEVEL_LABELS[lvl]}
              </Button>
            );
          })}
        </div>
      )}
    </div>
  );
}
