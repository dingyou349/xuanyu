import React, { useLayoutEffect } from "react";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { BAZI_ELEMENT_COLORS, GAN_ELEMENT, ZHI_MAIN_STEM } from "./baziLuckData";

export type FlowRailState = "loading" | "unavailable";

export interface FlowCardSpec {
  key: string | number;
  top: React.ReactNode;
  sub?: React.ReactNode;
  stem?: string;
  branch?: string;
  stemRel?: string;
  branchRel?: string;
  naYin?: string;
  labelOnly?: string[];
  tone?: "xi" | "ji" | null;
  toneTitle?: string;
}

export function useKeepSelectedFlowInView(
  groupRef: React.RefObject<HTMLElement | null>,
  rows: unknown[],
  selectedIdx: number,
) {
  useLayoutEffect(() => {
    const group = groupRef.current;
    const selected = group?.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]');
    if (!group || !selected || group.clientWidth <= 0) return;

    const groupRect = group.getBoundingClientRect();
    const selectedRect = selected.getBoundingClientRect();
    const left = groupRect.left + group.clientLeft;
    const right = left + group.clientWidth;
    if (selectedRect.left < left) {
      group.scrollLeft += selectedRect.left - left;
    } else if (selectedRect.right > right) {
      group.scrollLeft += selectedRect.right - right;
    }
  }, [groupRef, rows, selectedIdx]);
}

function FlowRailPlaceholder({
  level,
  state,
  count,
  mini = false,
}: {
  level: string;
  state: FlowRailState;
  count: number;
  mini?: boolean;
}) {
  return (
    <div
      className={`flow-cards-scroll flow-rail-placeholder is-${state}`}
      role="status"
      aria-label={`${level}${state === "loading" ? "计算中" : "暂不可用"}`}
    >
      {Array.from({ length: count }, (_, index) => (
        <div
          key={index}
          className={`flow-card-item flow-card-placeholder${mini ? " flow-card-mini" : ""}`}
          aria-hidden="true"
        >
          <div className="card-top-info"><span className="flow-skeleton-ink">00/00</span></div>
          {!mini && <div className="card-age-info"><span className="flow-skeleton-ink">00/00</span></div>}
          <div className="card-ganzi-row"><span className="flow-skeleton-ink">甲子</span></div>
          <div className="card-rel-row"><span className="flow-skeleton-ink">甲</span></div>
          {!mini && <div className="card-nayin-foot"><span className="flow-skeleton-ink">甲子甲</span></div>}
        </div>
      ))}
    </div>
  );
}

export function FlowLevelStrip({
  levelClass,
  label,
  hint,
  groupRef,
  selectedIdx,
  onValueChange,
  onReselect,
  state,
  placeholderCount,
  mini,
  cards,
}: {
  levelClass: string;
  label: string;
  hint: React.ReactNode;
  groupRef: React.RefObject<HTMLDivElement | null>;
  selectedIdx: number;
  onValueChange: (idx: number) => void;
  onReselect?: (idx: number) => void;
  state?: FlowRailState | "ready";
  placeholderCount?: number;
  mini?: boolean;
  cards: FlowCardSpec[];
}) {
  return (
    <div className={`flow-level-strip ${levelClass}`}>
      <div className="level-label"><span>{label}</span><small>{hint}</small></div>
      {!state || state === "ready" ? (
        <RadioGroup ref={groupRef} aria-label={label} className="flex flex-row flow-cards-scroll" value={selectedIdx} onValueChange={onValueChange}>
          {cards.map((c, idx) => {
            const isSelected = selectedIdx === idx;
            const stemCol = c.stem ? BAZI_ELEMENT_COLORS[GAN_ELEMENT[c.stem]] : undefined;
            const branchCol = c.branch ? BAZI_ELEMENT_COLORS[GAN_ELEMENT[ZHI_MAIN_STEM[c.branch]]] : undefined;
            return (
              <RadioGroupItem
                variant="segment"
                nativeButton
                render={<button type="button" />}
                value={idx}
                key={c.key}
                className={`flow-card-item${mini ? " flow-card-mini" : ""} ${isSelected ? "is-selected" : ""}${c.labelOnly ? " is-label-only" : ""}`}
                onClick={onReselect ? () => { if (isSelected) onReselect(idx); } : undefined}
              >
                <div className="card-top-info">
                  {c.tone ? (
                    <>
                      <span>{c.top}</span>
                      <span className={`flow-card-tone-dot is-${c.tone}`} title={c.toneTitle} aria-hidden="true">
                        {c.tone === "xi" ? "喜" : "忌"}
                      </span>
                    </>
                  ) : c.top}
                </div>
                {c.sub !== undefined && <div className="card-age-info">{c.sub}</div>}
                {c.labelOnly ? (
                  <div className="card-label-only">{c.labelOnly.map((line) => <b key={line}>{line}</b>)}</div>
                ) : (
                  <>
                    <div className="card-ganzi-row">
                      <span className="card-stem" style={{ color: stemCol }}>{c.stem}</span>
                      <span className="card-branch" style={{ color: branchCol }}>{c.branch}</span>
                    </div>
                    <div className="card-rel-row"><span>{c.stemRel}</span>{!mini && <span>{c.branchRel}</span>}</div>
                    {!mini && <div className="card-nayin-foot">{c.naYin}</div>}
                  </>
                )}
              </RadioGroupItem>
            );
          })}
        </RadioGroup>
      ) : (
        <FlowRailPlaceholder level={label} state={state} count={placeholderCount ?? 12} mini={mini} />
      )}
    </div>
  );
}
