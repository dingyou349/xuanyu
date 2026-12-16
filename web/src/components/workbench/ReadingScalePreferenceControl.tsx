import { useEffect, useState } from "react";
import { RadioSegmentedControl } from "@/components/ui/segmented-control";
import {
  applyReadingScale,
  READING_SCALE_OPTIONS,
  readReadingScale,
  saveReadingScale,
  subscribeReadingScale,
  type ReadingScale,
} from "../../shell/readingScale";

const SEGMENT_OPTIONS = READING_SCALE_OPTIONS.map((item) => ({
  value: item.value,
  label: item.label,
}));

export function ReadingScalePreferenceControl() {
  const [scale, setScale] = useState<ReadingScale>(() => readReadingScale());

  useEffect(() => {
    applyReadingScale(scale);
  }, [scale]);

  useEffect(() => subscribeReadingScale(setScale), []);

  const currentMeta =
    READING_SCALE_OPTIONS.find((item) => item.value === scale) ?? READING_SCALE_OPTIONS[0];

  const handleChange = (next: ReadingScale) => {
    const resolved = saveReadingScale(next);
    setScale(resolved);
  };

  return (
    <section
      className="grid gap-2.5"
      aria-label="全局阅读字号偏好"
      data-testid="reading-scale-preference"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="xy-field-label m-0">阅读字号</h3>
        <span className="text-xs text-xy-text-muted">{currentMeta.hint}</span>
      </div>

      <RadioSegmentedControl<ReadingScale>
        label="全局阅读字号"
        value={scale}
        options={SEGMENT_OPTIONS}
        onChange={handleChange}
      />

      <div
        className="rounded-xy-control border border-xy-hairline bg-xy-surface-sunken px-3.5 py-3 grid gap-1.5"
        aria-label="字号效果预览"
      >
        <div className="font-semibold text-xy-text leading-snug text-[calc(var(--xy-text-md)*var(--xy-prose-scale,1))]">
          观星识己 · 气机清明
        </div>
        <p className="m-0 text-xy-text-secondary text-[calc(var(--xy-text-base)*var(--xy-prose-scale,1))] leading-[1.76]">
          霞鹜文楷兼顾温润笔意与清晰轮廓，长文解读与盘面要点将按你选定的档位舒展缩放。
        </p>
        <div className="font-mono text-xs text-xy-text-muted xy-telemetry-num">
          1990-01-01 12:00:00 · 太阳摩羯 10°22′ · 土五局
        </div>
      </div>

      <p className="m-0 text-xs leading-relaxed text-xy-text-muted">
        同时自动跟随你的系统与浏览器字号缩放；星盘盘面与紧凑参数栏会保持比例稳定不错位。
      </p>
    </section>
  );
}
