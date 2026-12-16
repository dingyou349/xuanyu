import React, { useEffect, useRef, useState } from "react";
import { Pencil } from "lucide-react";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "../components/ui/popover";
import { SegmentedControl } from "../components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger } from "../components/ui/select";
import { SAMPLE_PRESETS, type VerifyCasesSpec } from "./claimDraft";
import styles from "./verify-proof-desk.module.css";

export { PredicatePopoverForm } from "./VerifyPredicatePopover";

export interface PremiseTokenProps {
  text: string;
  empty?: boolean;
  placeholder?: string;
  label: string;
  wide?: boolean;
  render: (close: () => void) => React.ReactNode;
}

/** Interactive Proof Desk premise chip opening a Base UI Popover editor. */
export function PremiseToken({
  text,
  empty = false,
  placeholder = "＋ 选一个条件",
  label,
  wide = false,
  render,
}: PremiseTokenProps) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <button
            type="button"
            data-tok={label}
            className={`${styles.tokenBtn}${empty ? ` ${styles.tokenEmpty}` : ""}`}
            aria-label={`${label}：${empty ? placeholder.replace(/^＋\s*/, "") : text}（点开修改）`}
          />
        }
      >
        {empty ? placeholder : text}
      </PopoverTrigger>
      <PopoverContent align="start" className={wide ? "w-[340px] max-w-[calc(100vw-24px)]" : "w-72"}>
        {render(close)}
      </PopoverContent>
    </Popover>
  );
}

export interface ChoiceOption {
  readonly value: string;
  readonly label: string;
  readonly hint?: string;
}

export function ChoiceList({
  options,
  value,
  onPick,
  label,
}: {
  options: readonly ChoiceOption[];
  value: string;
  onPick: (value: string) => void;
  label: string;
}) {
  return (
    <div className={styles.choiceList} role="group" aria-label={label}>
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          aria-pressed={opt.value === value}
          className={`${styles.choiceBtn}${opt.value === value ? ` ${styles.choiceBtnActive}` : ""}`}
          onClick={() => onPick(opt.value)}
        >
          <span className="text-xs font-semibold text-xy-text">{opt.label}</span>
          {opt.hint && <span className="text-[11px] leading-snug text-xy-text-muted">{opt.hint}</span>}
        </button>
      ))}
    </div>
  );
}

const SAMPLE_SOURCE_OPTIONS = [
  { value: "cel", label: "名人库" },
  { value: "mine", label: "我的命盘" },
] as const;

export function SamplePopoverForm({
  sample,
  onChange,
  done,
}: {
  sample: VerifyCasesSpec;
  onChange: (next: VerifyCasesSpec) => void;
  done: () => void;
}) {
  const isMine = Boolean(sample.mine);
  const preset = SAMPLE_PRESETS.find(
    (p) => JSON.stringify(p.cases.celebrities) === JSON.stringify(sample.celebrities),
  );
  const [limitDraft, setLimitDraft] = useState(`${Number.isInteger(sample.limit) ? sample.limit : 300}`);
  const tags = Array.isArray(sample.mine?.tags) ? (sample.mine.tags as string[]) : [];

  useEffect(() => {
    if (Number.isInteger(sample.limit)) setLimitDraft(`${sample.limit}`);
  }, [sample.limit]);

  const commitLimit = () => {
    const parsed = Math.round(Number(limitDraft));
    const clamped = Number.isFinite(parsed) ? Math.max(10, Math.min(2000, parsed)) : 300;
    setLimitDraft(`${clamped}`);
    if (clamped !== sample.limit) onChange({ ...sample, limit: clamped });
  };

  return (
    <div className="flex flex-col gap-2.5 text-xs">
      <div className="flex flex-col gap-1">
        <span className="text-[11px] font-medium text-xy-text-muted">样本来源</span>
        <SegmentedControl
          ariaLabel="样本从哪取"
          value={isMine ? "mine" : "cel"}
          options={SAMPLE_SOURCE_OPTIONS}
          onValueChange={(v) =>
            onChange(v === "mine" ? { mine: { tags: [] } } : structuredClone(SAMPLE_PRESETS[0].cases))
          }
          fullWidth
        />
      </div>

      {isMine ? (
        <div className="flex flex-col gap-1">
          <label htmlFor="verify-mine-tags" className="text-[11px] font-medium text-xy-text-muted">
            筛选标签（空着表示全部命盘）
          </label>
          <Input
            id="verify-mine-tags"
            value={tags.join(" ")}
            onChange={(e) => {
              const nextTags = e.target.value
                .split(/[\s,，、]+/)
                .map((t) => t.trim())
                .filter(Boolean);
              onChange({ mine: { tags: nextTags }, ...(sample.limit ? { limit: sample.limit } : {}) });
            }}
            placeholder="多个标签用空格隔开"
            className="h-8 text-xs"
          />
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-1">
            <span className="text-[11px] font-medium text-xy-text-muted">名人库筛选</span>
            <Select
              value={preset?.key || undefined}
              onValueChange={(v) => {
                const hit = SAMPLE_PRESETS.find((p) => p.key === v);
                if (hit) {
                  onChange({
                    ...structuredClone(hit.cases),
                    limit: Number.isInteger(sample.limit) ? sample.limit : hit.cases.limit,
                  });
                }
              }}
            >
              <SelectTrigger aria-label="名人库样本预设" className="h-8 text-xs">
                <span>{preset?.label || "自定义（见高级 JSON）"}</span>
              </SelectTrigger>
              <SelectContent>
                {SAMPLE_PRESETS.map((p) => (
                  <SelectItem key={p.key} value={p.key}>
                    {p.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="verify-sample-limit" className="text-[11px] font-medium text-xy-text-muted">
              人数上限（10–2000 人）
            </label>
            <Input
              id="verify-sample-limit"
              type="number"
              min={10}
              max={2000}
              value={limitDraft}
              onChange={(e) => {
                setLimitDraft(e.target.value);
                const n = Number(e.target.value);
                if (Number.isInteger(n) && n >= 10 && n <= 2000) onChange({ ...sample, limit: n });
              }}
              onBlur={commitLimit}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitLimit();
              }}
              className="h-8 text-xs"
            />
          </div>
        </>
      )}

      <div className="flex items-center justify-between gap-2 border-t border-xy-border pt-2">
        <span className="text-[11px] text-xy-text-muted">
          {isMine ? "仅统计本地保存的命盘档案" : "内置名人库：AA / A 级有出生时刻"}
        </span>
        <Button size="xs" onClick={done}>完成</Button>
      </div>
    </div>
  );
}

export function ProportionPopoverForm({
  value,
  onChange,
  done,
}: {
  value: string | undefined;
  onChange: (next: string) => void;
  done: () => void;
}) {
  return (
    <div className="flex flex-col gap-2.5 text-xs">
      <div className="flex flex-col gap-1">
        <label htmlFor="verify-p0-input" className="text-[11px] font-medium text-xy-text-muted">
          对照比例（0 到 1 之间，写分数最准如 1/2、1/12）
        </label>
        <Input
          id="verify-p0-input"
          value={value || ""}
          onChange={(e) => onChange(e.target.value)}
          placeholder="如 1/2、1/4、0.3"
          className="h-8 text-xs"
        />
      </div>
      <div className="flex items-center justify-between border-t border-xy-border pt-2">
        <span className="text-[11px] text-xy-text-muted">「大多如此」可对照 1/2</span>
        <Button size="xs" onClick={done}>完成</Button>
      </div>
    </div>
  );
}

/** Inline click-to-edit claim title with IME composition protection. */
export function TitleEdit({ value, onCommit }: { value: string; onCommit: (next: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(value);
  const doneRef = useRef(false);
  const btnRef = useRef<HTMLButtonElement | null>(null);

  const finish = (commit: boolean) => {
    if (doneRef.current) return;
    doneRef.current = true;
    const trimmed = text.trim();
    if (commit && trimmed && trimmed !== value) onCommit(trimmed);
    setEditing(false);
    setTimeout(() => btnRef.current?.focus(), 0);
  };

  if (editing) {
    return (
      <Input
        autoFocus
        aria-label="断语名称"
        value={text}
        maxLength={120}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => finish(true)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Enter") {
            e.preventDefault();
            finish(true);
          } else if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            finish(false);
          }
        }}
        className="h-9 font-serif text-base font-semibold"
        placeholder="给这条断语起个名字"
      />
    );
  }

  return (
    <h2 className="m-0">
      <button
        ref={btnRef}
        type="button"
        className={styles.titleBtn}
        onClick={() => {
          doneRef.current = false;
          setText(value);
          setEditing(true);
        }}
        aria-label={`断语名称：${value || "未命名"}（点开修改）`}
      >
        <span>{value || "给这条断语起个名字"}</span>
        <Pencil className="size-3.5 shrink-0 text-xy-text-muted" aria-hidden="true" />
      </button>
    </h2>
  );
}
