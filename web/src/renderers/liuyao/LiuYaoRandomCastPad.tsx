import { Button as ShadcnButton } from "@/components/ui/button";
import { REDUCED_MOTION } from "@/design/motion";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { forwardRef, useCallback, useContext, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { randYao } from "../../platform/liuyao/GuaConst.js";
import { yarrowYaoFromRoll } from "../../platform/liuyao/LiuYaoConst.js";
import { randomInt } from "../../platform/castRandom";
import { TechniqueVisibility } from "../../pages/technique/TechniqueVisibility";
import type { ManualLiuYaoCast } from "../../platform/liuyao/moreCast";
import { XQModal } from "../../components/xq-ui/XQModal";
import { LIUYAO_LINE_NAMES as names } from "./LiuYaoCastControls";

type Target = "all" | number;
type Line = { value: number; change: boolean };
type Draft = Array<Line | null>;
type Run = { target: Target; basis: Draft; preview: Draft; algorithm: "coins" | "yarrow" };
export type LiuYaoCastPreview = { lines: Draft; target: Target | null };

function validCast(cast: ManualLiuYaoCast | null): cast is ManualLiuYaoCast {
  return !!cast && cast.lines.length === 6 && cast.lines.every(value => value === 0 || value === 1)
    && cast.moving.every(position => Number.isInteger(position) && position >= 1 && position <= 6);
}
function rollFrame(basis: Draft, target: Target, algorithm: Run["algorithm"]): Draft {
  const roll = () => algorithm === "yarrow" ? yarrowYaoFromRoll(randomInt(16)) : randYao();
  return basis.map((line, index) => target === "all" || target === index ? roll() : line);
}

export type LiuYaoRandomCastHandle = { toggleAll: () => void; cancel: () => void };
type Props = {
  cast: ManualLiuYaoCast | null; castMode: string; castSignature: string; timeSignature: string;
  randomAlgo: "coins" | "yarrow"; randomConfirm: boolean; onCast: (cast: ManualLiuYaoCast) => void;
  onRunningChange?: (running: boolean) => void;
  onPreviewChange?: (preview: LiuYaoCastPreview | null) => void;
  onTime?: () => void;
  onYarrow?: () => void;
};

/** Publish visual frames separately from the cast committed to the workspace. */
export const LiuYaoRandomCastPad = forwardRef<LiuYaoRandomCastHandle, Props>(function LiuYaoRandomCastPad({ cast, castMode, castSignature, timeSignature, randomAlgo, randomConfirm, onCast, onRunningChange, onPreviewChange, onTime, onYarrow }, ref) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [run, setRun] = useState<Run | null>(null);
  const [pending, setPending] = useState<Target | null>(null);
  const [error, setError] = useState("");
  const running = useRef<Run | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const reducedMotion = useMediaQuery(REDUCED_MOTION);
  const active = useContext(TechniqueVisibility);
  const target = run?.target ?? null;
  const visible = run?.preview ?? draft;
  const isRunning = target !== null;
  useEffect(() => { onRunningChange?.(isRunning); }, [isRunning, onRunningChange]);
  useEffect(() => () => { onRunningChange?.(false); }, [onRunningChange]);

  const cancel = useCallback(() => {
    running.current = null;
    setRun(null);
    setDraft(null);
    setPending(null);
    onPreviewChange?.(null);
  }, [onPreviewChange]);
  useLayoutEffect(() => {
    cancel();
    return () => { running.current = null; onPreviewChange?.(null); };
  }, [castSignature, timeSignature, randomAlgo, cancel, onPreviewChange]);

  const stopOnFailure = useCallback((cause: unknown) => {
    cancel();
    setError(cause instanceof Error ? cause.message : String(cause));
  }, [cancel]);

  useEffect(() => {
    if (target === null || reducedMotion || !active) return;
    const timer = setInterval(() => {
      const current = running.current;
      if (!current) return;
      let preview;
      try { preview = rollFrame(current.basis, current.target, current.algorithm); }
      catch (cause) { stopOnFailure(cause); return; }
      if (preview.every((line, index) =>
        line?.value === current.preview[index]?.value && line?.change === current.preview[index]?.change)) return;
      const frame = { ...current, preview };
      running.current = frame;
      setRun(frame);
      onPreviewChange?.({ lines: preview, target: current.target });
    }, target === "all" ? 200 : 100);
    return () => clearInterval(timer);
  }, [target, reducedMotion, active, onPreviewChange, stopOnFailure]);

  const start = (target: Target) => {
    const basis = draft ?? (validCast(cast)
      ? cast.lines.map((value, index) => ({ value, change: cast.moving.includes(index + 1) }))
      : Array<Line | null>(6).fill(null));
    setError("");
    try {
      const next: Run = { target, basis, algorithm: randomAlgo, preview: rollFrame(basis, target, randomAlgo) };
      running.current = next;
      setRun(next);
      onPreviewChange?.({ lines: next.preview, target });
    } catch (cause) { stopOnFailure(cause); }
  };
  const finish = () => {
    const current = running.current;
    if (!current) return;
    let lines;
    try { lines = rollFrame(current.basis, current.target, current.algorithm); }
    catch (cause) { stopOnFailure(cause); return; }
    running.current = null;
    setRun(null);
    if (lines.every((line): line is Line => line !== null)) {
      setDraft(null);
      onPreviewChange?.(null);
      onCast({ lines: lines.map(line => line.value), moving: lines.flatMap((line, index) => line.change ? [index + 1] : []) });
    } else {
      setDraft(lines);
      onPreviewChange?.({ lines, target: null });
    }
  };
  const activate = (target: Target, button: HTMLButtonElement | null) => {
    if (running.current?.target === target) { finish(); return; }
    if (running.current) return;
    trigger.current = button;
    if (randomConfirm && castMode !== "time" && validCast(cast)) setPending(target);
    else start(target);
  };
  useImperativeHandle(ref, () => ({
    toggleAll: () => {
      if (running.current) finish();
      else activate("all", document.activeElement instanceof HTMLButtonElement ? document.activeElement : null);
    },
    cancel,
  }));
  return (
    <div className="pd-tool-group xy-liuyao-quick-cast" aria-label="六爻快捷起卦">
      <div className="xy-liuyao-cast-grid">
        {onTime && <ShadcnButton type="button" size="sm" onClick={onTime}>时间起卦</ShadcnButton>}
        <ShadcnButton type="button" variant="outline" size="sm" disabled={!!run && run.target !== "all"}
          onClick={(event) => activate("all", event.currentTarget)}>{run?.target === "all" ? "停止随机" : "整卦随机"}</ShadcnButton>
        {onYarrow && <ShadcnButton type="button" variant="outline" size="sm" onClick={onYarrow}>蓍草起卦</ShadcnButton>}
        {names.map((name, index) => <ShadcnButton key={name} type="button" variant="outline" size="sm"
          disabled={!!run && run.target !== index} onClick={(event) => activate(index, event.currentTarget)}>
          {run?.target === index ? `停止${name}爻` : `随机${name}爻`}
        </ShadcnButton>)}
      </div>
      {error && <p role="alert">{error}</p>}
      {visible && <div aria-label="随机爻预览" className="xy-liuyao-cast-grid text-xs text-xy-text-secondary">
        {visible.map((line, index) => <span key={names[index]}>{names[index]}：{line ? `${line.value ? "阳" : "阴"}${line.change ? "动" : "静"}` : "未定"}</span>)}
      </div>}
      {draft?.some(line => line === null) && !run && <span className="xy-liuyao-hint">六爻全部落定后才生成盘面。</span>}
      <XQModal open={pending !== null} title="覆盖当前卦象？" okText="覆盖并随机" cancelText="取消"
        finalFocus={() => trigger.current} onClose={() => setPending(null)} onOk={() => {
          const target = pending;
          setPending(null);
          if (target !== null) start(target);
        }}>当前卦为非时间卦，随机起卦将覆盖它。</XQModal>
    </div>
  );
});
