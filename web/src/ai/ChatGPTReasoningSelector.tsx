import { useRef, useState, type KeyboardEvent } from "react";
import { Check, ChevronDown, Lightbulb } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { ThinkingLevel } from "../aiModelService";
import { clampThinkingLevelToSupport, type ModelReasoningSupport } from "./providerTelemetry";
import styles from "./chatgpt-reasoning-selector.module.css";

interface ReasoningOptionMeta {
  level: ThinkingLevel;
  label: string;
  pillLabel: string;
  description: string;
  bars: number;
}

const REASONING_OPTION_META: Record<ThinkingLevel, ReasoningOptionMeta> = {
  default: {
    level: "default",
    label: "自动",
    pillLabel: "思考",
    description: "根据你的问题复杂程度，自动调节思考深度",
    bars: 0,
  },
  off: {
    level: "off",
    label: "关闭",
    pillLabel: "思考 · 关闭",
    description: "跳过思考直接给出回答，响应最快，适合简单提问",
    bars: 0,
  },
  low: {
    level: "low",
    label: "低",
    pillLabel: "思考 · 低",
    description: "快速梳理要点，响应轻快，适合日常简单问答",
    bars: 1,
  },
  medium: {
    level: "medium",
    label: "中",
    pillLabel: "思考 · 中",
    description: "速度与细致度兼顾，适合绝大多数常规问策",
    bars: 2,
  },
  high: {
    level: "high",
    label: "高",
    pillLabel: "思考 · 高",
    description: "充分展开多维交叉推演，逻辑更严谨细致",
    bars: 3,
  },
  xhigh: {
    level: "xhigh",
    label: "极高",
    pillLabel: "思考 · 极高",
    description: "多轮推演与反复核验，适合复杂格局与多盘细析",
    bars: 4,
  },
  max: {
    level: "max",
    label: "最高",
    pillLabel: "思考 · 最高",
    description: "开启最深思考与全面复盘，适合重大抉择，耗时较长",
    bars: 5,
  },
};

const DEFAULT_FALLBACK_LEVELS: readonly ThinkingLevel[] = ["default", "low", "medium", "high"];

export function chatgptReasoningLabel(level: ThinkingLevel): string {
  return REASONING_OPTION_META[level]?.label ?? "自动";
}

function orderedMenuLevels(levels: readonly ThinkingLevel[]): ThinkingLevel[] {
  // ChatGPT menu order: 自动 first, then 关闭 (if supported), then low -> max
  const source = levels.length >= 2 ? levels : DEFAULT_FALLBACK_LEVELS;
  const order: readonly ThinkingLevel[] = ["default", "off", "low", "medium", "high", "xhigh", "max"];
  return order.filter((lvl) => source.includes(lvl));
}

export interface ChatGPTReasoningSelectorProps {
  variant?: "pill" | "inline";
  thinkingLevel: ThinkingLevel;
  reasoningSupport?: ModelReasoningSupport | null;
  modelLabel?: string;
  disabled?: boolean;
  onChange: (level: ThinkingLevel) => void;
}

/**
 * ChatGPT-style Reasoning Effort Selector.
 * - `variant="pill"`: compact composer pill + floating radio popover menu (desktop composer).
 * - `variant="inline"`: clean segmented effort selector (top-left model switcher & mobile tools sheet).
 */
export function ChatGPTReasoningSelector({
  variant = "pill",
  thinkingLevel,
  reasoningSupport,
  modelLabel = "",
  disabled = false,
  onChange,
}: ChatGPTReasoningSelectorProps) {
  const [open, setOpen] = useState(false);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const supported = Boolean(reasoningSupport?.supported);
  const resolvedLevel: ThinkingLevel =
    reasoningSupport && supported
      ? clampThinkingLevelToSupport(thinkingLevel, reasoningSupport)
      : "default";
  const levels = orderedMenuLevels(reasoningSupport?.levels ?? DEFAULT_FALLBACK_LEVELS);
  const activeMeta = REASONING_OPTION_META[resolvedLevel] ?? REASONING_OPTION_META.default;

  const commit = (level: ThinkingLevel) => {
    if (disabled || !supported) return;
    onChange(level);
    setOpen(false);
  };

  const handleMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!levels.length) return;
    const currentIndex = itemRefs.current.findIndex((el) => el === document.activeElement);
    if (event.key === "ArrowDown") {
      event.preventDefault();
      const next = currentIndex < 0 ? 0 : (currentIndex + 1) % levels.length;
      itemRefs.current[next]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      const next = currentIndex <= 0 ? levels.length - 1 : currentIndex - 1;
      itemRefs.current[next]?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      itemRefs.current[0]?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      itemRefs.current[levels.length - 1]?.focus();
    }
  };

  if (variant === "inline") {
    if (!supported) {
      return (
        <div className={styles.inlineRoot}>
          <div className={styles.inlineHeader}>
            <span className={styles.inlineTitle}>
              <Lightbulb className="size-3.5 shrink-0" aria-hidden="true" />
              <span>思考深度</span>
            </span>
            <span className={styles.inlineCurrentMuted}>模型默认</span>
          </div>
          <p className={styles.inlineDesc}>
            {reasoningSupport?.hint || "当前模型暂不支持调节思考深度"}
          </p>
        </div>
      );
    }

    return (
      <div className={styles.inlineRoot}>
        <div className={styles.inlineHeader}>
          <span className={styles.inlineTitle}>
            <Lightbulb className="size-3.5 shrink-0" aria-hidden="true" />
            <span>思考深度</span>
          </span>
          <span className={resolvedLevel === "default" ? styles.inlineCurrentMuted : styles.inlineCurrent}>
            {activeMeta.label}
          </span>
        </div>
        <div
          className={styles.inlineSegmentBar}
          role="radiogroup"
          aria-label="选择思考深度"
        >
          {levels.map((lvl) => {
            const meta = REASONING_OPTION_META[lvl];
            const active = resolvedLevel === lvl;
            const activeClass =
              active && lvl !== "default" && lvl !== "off"
                ? styles.inlineSegmentBtnAccent
                : active
                  ? styles.inlineSegmentBtnActive
                  : "";
            return (
              <button
                key={lvl}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={disabled}
                className={`${styles.inlineSegmentBtn}${activeClass ? ` ${activeClass}` : ""}`}
                onClick={() => commit(lvl)}
              >
                {meta.label}
              </button>
            );
          })}
        </div>
        <p className={styles.inlineDesc}>{activeMeta.description}</p>
      </div>
    );
  }

  if (!supported) return null;

  const isExplicitActive = resolvedLevel !== "default" && resolvedLevel !== "off";
  const isOff = resolvedLevel === "off";

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <button
            type="button"
            disabled={disabled}
            className={`${styles.triggerPill}${isExplicitActive ? ` ${styles.triggerPillActive}` : isOff ? ` ${styles.triggerPillMuted}` : ""}`}
            aria-label={`思考深度：${activeMeta.label}`}
            aria-haspopup="menu"
            aria-expanded={open}
            title={`思考深度：${activeMeta.label}（${activeMeta.description}）`}
          />
        }
      >
        <Lightbulb className="size-3.5 shrink-0" aria-hidden="true" />
        <span>{activeMeta.pillLabel}</span>
        <ChevronDown className={`size-3 shrink-0 ${styles.triggerChevron}`} aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        side="top"
        sideOffset={8}
        collisionPadding={12}
        className={styles.popoverMenu}
      >
        <div className={styles.menuHeader}>
          <span className={styles.menuTitle}>思考深度</span>
          {modelLabel && <span className={styles.menuModelBadge} title={modelLabel}>{modelLabel}</span>}
        </div>
        <div
          className={styles.radioList}
          role="radiogroup"
          aria-label="选择思考深度"
          onKeyDown={handleMenuKeyDown}
        >
          {levels.map((lvl, idx) => {
            const meta = REASONING_OPTION_META[lvl];
            const active = resolvedLevel === lvl;
            return (
              <button
                key={lvl}
                ref={(el) => { itemRefs.current[idx] = el; }}
                type="button"
                role="radio"
                aria-checked={active}
                className={`${styles.radioRow}${active ? ` ${styles.radioRowActive}` : ""}`}
                onClick={() => commit(lvl)}
              >
                <span className={styles.radioRowMain}>
                  <span className={styles.radioRowLabelWrap}>
                    <span className={styles.radioRowLabel}>{meta.label}</span>
                  </span>
                  <span className={styles.radioRowDesc}>{meta.description}</span>
                </span>
                <span className={styles.radioCheckSlot} aria-hidden="true">
                  {active && <Check className="size-4" />}
                </span>
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
