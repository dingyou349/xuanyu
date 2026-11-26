import { Button as ShadcnButton } from "@/components/ui/button";
import { useEffect, useMemo, useRef, useState } from "react";

type CoinFace = "standard" | "alt";
type DefaultYaoState = "shaoyang" | "shaoyin";

type Props = {
  value?: string;
  coinFace?: CoinFace;
  defaultYaoState?: DefaultYaoState;
  onCast?: (value: { coinFaces: string }) => void;
};

const YAO_NAMES = [
  "初",
  "二",
  "三",
  "四",
  "五",
  "上",
];

function parseBacks(value: string | undefined): number[] | null {
  if (!value || !value.trim()) return null;
  const rows = value.split(/[,，;；\s/|]+/).filter(Boolean);
  if (rows.length !== 6) return null;
  const counts = rows.map((row) => {
    if (!/^[01背字阳阴]{3}$/.test(row)) return null;
    const chars = row.split("");
    return chars.filter((char) => char === "1" || char === "背" || char === "阳").length;
  });
  return counts.every((count) => count !== null) ? counts as number[] : null;
}

function serializeBacks(backs: number[]): string {
  return backs.map((count) => "1".repeat(count) + "0".repeat(3 - count)).join(",");
}

function initialBacks(defaultYaoState: DefaultYaoState, coinFace: CoinFace): number[] {
  const standardBacks = defaultYaoState === "shaoyin" ? 2 : 1;
  return Array.from({ length: 6 }, () => coinFace === "alt" ? 3 - standardBacks : standardBacks);
}

function tossName(backCount: number, coinFace: CoinFace): string {
  const backs = coinFace === "alt" ? 3 - backCount : backCount;
  if (backs === 3) return "重 · 老阳 · ○ (动)";
  if (backs === 0) return "交 · 老阴 · × (动)";
  if (backs === 1) return "单 · 少阳 · 丶";
  return "拆 · 少阴 · --";
}

export function LiuYaoCoinCastPad({
  value,
  coinFace = "standard",
  defaultYaoState = "shaoyang",
  onCast,
}: Props) {
  const parsed = useMemo(() => parseBacks(value), [value]);
  const [backs, setBacks] = useState<number[]>(() => parsed || initialBacks(defaultYaoState, coinFace));
  const externalValue = useRef(value || "");
  const previousFace = useRef(coinFace);
  const previousDefault = useRef(defaultYaoState);

  useEffect(() => {
    const nextValue = value || "";
    if (nextValue === externalValue.current) return;
    externalValue.current = nextValue;
    // A face change mirrors the local draft below, including unsaved edits.
    if (previousFace.current !== coinFace) return;
    if (parsed) setBacks(parsed);
  }, [value, parsed, coinFace]);

  useEffect(() => {
    if (previousFace.current === coinFace) return;
    previousFace.current = coinFace;
    setBacks((previous) => previous.map((count) => 3 - count));
  }, [coinFace]);

  useEffect(() => {
    if (previousDefault.current === defaultYaoState) return;
    previousDefault.current = defaultYaoState;
    setBacks(initialBacks(defaultYaoState, coinFace));
  }, [defaultYaoState, coinFace]);

  const setBack = (index: number, count: number) => {
    setBacks((previous) => {
      const next = [...previous];
      next[index] = count;
      return next;
    });
  };

  const cast = () => {
    const serialized = serializeBacks(backs);
    externalValue.current = serialized;
    onCast?.({ coinFaces: serialized });
  };

  return (
    <section className="xy-liuyao-coin-pad" aria-label="逐掷录入 · 手动摇钱">
      <div className="xy-liuyao-coin-pad-title">逐掷录入 · 手动摇钱</div>
      <p className="xy-liuyao-coin-pad-hint">
        选每爻「背」面数；当前口径 {coinFace === "alt" ? "字为阳，三背=老阴／三字=老阳" : "背为阳，三背=老阳／三字=老阴"}
      </p>
      <div className="xy-liuyao-coin-rows">
        {backs.map((count, index) => (
          <div key={index} className="xy-liuyao-coin-row" role="group" aria-label={YAO_NAMES[index] + "爻逐掷"}>
            <span className="xy-liuyao-coin-row-name">{YAO_NAMES[index]}爻</span>
            <div className="xy-liuyao-coin-buttons">
              {[0, 1, 2, 3].map((option) => (
                <ShadcnButton
                  key={option}
                  type="button"
                  size="sm"
                  variant={count === option ? "default" : "outline"}
                  className="xy-liuyao-coin-button min-w-0 px-0"
                  aria-pressed={count === option}
                  onClick={() => setBack(index, option)}
                >
                  {option}背
                </ShadcnButton>
              ))}
            </div>
            <span className="xy-liuyao-coin-result" aria-live="polite">{tossName(count, coinFace)}</span>
          </div>
        ))}
      </div>
      <ShadcnButton type="button" size="sm" className="justify-self-start" onClick={cast}>按录入成卦</ShadcnButton>
    </section>
  );
}
