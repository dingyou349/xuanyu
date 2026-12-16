import { Button } from "@/components/ui/button";
import { useRitualMotion } from "@/components/ritual";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { GuaInfo } from "./lingqiConstants";
import styles from "./lingqi-piece-3d.module.css";

export const LINGQI_PIECE_ASSETS = {
  upper: "/assets/ritual/lingqi-upper.webp",
  middle: "/assets/ritual/lingqi-middle.webp",
  lower: "/assets/ritual/lingqi-lower.webp",
  back: "/assets/ritual/lingqi-back.webp",
} as const;

export type LingQiCoins = { upper: boolean[]; middle: boolean[]; lower: boolean[] };
const FLIP_DURATION_MS = 520;
const FLIP_STAGGER_MS = 22;
export const LINGQI_TOSS_MS = FLIP_DURATION_MS + 11 * FLIP_STAGGER_MS;
const TOTAL_PIECES = 12;

/**
 * Bespoke circular Han wood/jade divination chess piece (灵棋子).
 * Obverse: double concentric string rim + four bronze-mirror cardinal bosses + carved seal glyph (上/中/下).
 * Reverse: symmetrical four-quadrant Han cloud-thunder fretwork (汉云雷纹) around a central medallion.
 */
function LingQiPieceSvg({
  state,
  label,
}: {
  state: "front" | "back" | "empty";
  label: string;
}) {
  if (state === "empty") {
    return (
      <svg viewBox="0 0 64 64" className="lingqi-piece-svg" aria-hidden="true" focusable="false">
        <circle cx="32" cy="32" r="27" fill="none" stroke="currentColor" strokeWidth="1.2" strokeDasharray="3.5 3.5" strokeOpacity="0.35" />
        <circle cx="32" cy="32" r="20" fill="none" stroke="currentColor" strokeWidth="0.7" strokeOpacity="0.18" />
        <circle cx="32" cy="32" r="2.2" fill="currentColor" fillOpacity="0.22" />
      </svg>
    );
  }

  if (state === "front") {
    return (
      <svg viewBox="0 0 64 64" className="lingqi-piece-svg" focusable="false">
        <circle cx="32" cy="32" r="29.2" fill="currentColor" fillOpacity="0.11" stroke="currentColor" strokeWidth="1.5" strokeOpacity="0.78" />
        <circle cx="32" cy="32" r="25.5" fill="none" stroke="currentColor" strokeWidth="0.85" strokeOpacity="0.52" />
        <circle cx="32" cy="32" r="21.6" fill="none" stroke="currentColor" strokeWidth="1.15" strokeOpacity="0.7" />
        <circle cx="32" cy="8.4" r="1.35" fill="currentColor" fillOpacity="0.68" />
        <circle cx="55.6" cy="32" r="1.35" fill="currentColor" fillOpacity="0.68" />
        <circle cx="32" cy="55.6" r="1.35" fill="currentColor" fillOpacity="0.68" />
        <circle cx="8.4" cy="32" r="1.35" fill="currentColor" fillOpacity="0.68" />
        <text
          x="32"
          y="33.5"
          textAnchor="middle"
          dominantBaseline="central"
          fill="currentColor"
          className="lingqi-piece-glyph"
        >
          {label}
        </text>
      </svg>
    );
  }

  // Reverse (覆): Han cloud-thunder fretwork (云雷纹)
  return (
    <svg viewBox="0 0 64 64" className="lingqi-piece-svg" aria-hidden="true" focusable="false">
      <circle cx="32" cy="32" r="29.2" fill="currentColor" fillOpacity="0.06" stroke="currentColor" strokeWidth="1.3" strokeOpacity="0.46" />
      <circle cx="32" cy="32" r="24.5" fill="none" stroke="currentColor" strokeWidth="0.8" strokeOpacity="0.34" />
      <circle cx="32" cy="32" r="20.2" fill="none" stroke="currentColor" strokeWidth="0.7" strokeOpacity="0.26" />
      <path
        d="M32 14.5 H38 V20.5 H35 V17.5 M32 49.5 H26 V43.5 H29 V46.5 M49.5 32 V38 H43.5 V35 H46.5 M14.5 32 V26 H20.5 V29 H17.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.15"
        strokeLinecap="square"
        strokeLinejoin="miter"
        strokeOpacity="0.42"
      />
      <path
        d="M21 21 L25 25 M43 21 L39 25 M21 43 L25 39 M43 43 L39 39"
        stroke="currentColor"
        strokeWidth="0.9"
        strokeOpacity="0.32"
      />
      <circle cx="32" cy="32" r="9" fill="none" stroke="currentColor" strokeWidth="1" strokeOpacity="0.4" />
      <rect x="28.2" y="28.2" width="7.6" height="7.6" rx="1" fill="none" stroke="currentColor" strokeWidth="1.05" strokeOpacity="0.46" />
    </svg>
  );
}

function LingQiPieceVisual({
  state,
  rowKey,
  label,
  imgFailed,
  onImgError,
}: {
  state: "front" | "back" | "empty";
  rowKey: keyof LingQiCoins;
  label: string;
  imgFailed: boolean;
  onImgError: () => void;
}) {
  if (state === "empty" || imgFailed) {
    return <LingQiPieceSvg state={state} label={label} />;
  }
  const src = state === "front" ? LINGQI_PIECE_ASSETS[rowKey] : LINGQI_PIECE_ASSETS.back;
  return (
    <span className={styles.pieceWrap} data-lingqi-render="webp-3d">
      <span className={styles.pieceShadow} aria-hidden="true" />
      <img
        src={src}
        alt=""
        width={64}
        height={64}
        decoding="async"
        draggable={false}
        className={styles.pieceImg}
        onError={onImgError}
      />
    </span>
  );
}

export function LingQiChessBoard({ coins, counts, toggleCoin, manualMode, gua, busy, tossing, status, onCast, onEmptyCast }: {
  coins: LingQiCoins;
  counts: { u: number; m: number; l: number };
  toggleCoin: (group: keyof LingQiCoins, index: number) => void;
  manualMode: boolean;
  gua: GuaInfo | null;
  busy: boolean;
  tossing: boolean;
  status: string;
  onCast?: () => void;
  onEmptyCast?: () => void;
}) {
  const { reducedMotion, fireTossCue, fireLandCue, fireFlipCue } = useRitualMotion();
  const hasReading = !!gua;
  const prevCoinsRef = useRef<LingQiCoins>(coins);
  const preTossSnapshotRef = useRef<LingQiCoins>(coins);
  const [imgFailed, setImgFailed] = useState(false);
  const [apexMask, setApexMask] = useState<boolean[]>(() => Array(TOTAL_PIECES).fill(true));
  const wasTossingRef = useRef(false);

  useEffect(() => {
    if (!tossing) {
      prevCoinsRef.current = coins;
      if (wasTossingRef.current) {
        wasTossingRef.current = false;
        setApexMask(Array(TOTAL_PIECES).fill(true));
        fireLandCue();
      }
      return;
    }
    wasTossingRef.current = true;
    preTossSnapshotRef.current = prevCoinsRef.current;
    if (reducedMotion) {
      setApexMask(Array(TOTAL_PIECES).fill(true));
      return;
    }
    fireTossCue();
    setApexMask(Array(TOTAL_PIECES).fill(false));
    const timers: number[] = [];
    for (let pieceIdx = 0; pieceIdx < TOTAL_PIECES; pieceIdx += 1) {
      const apexMs = pieceIdx * FLIP_STAGGER_MS + Math.round(FLIP_DURATION_MS * 0.5);
      timers.push(
        window.setTimeout(() => {
          setApexMask((prev) => {
            if (prev[pieceIdx]) return prev;
            const next = [...prev];
            next[pieceIdx] = true;
            return next;
          });
        }, apexMs),
      );
    }
    return () => {
      for (const id of timers) window.clearTimeout(id);
    };
  }, [tossing, reducedMotion, fireTossCue, fireLandCue]);

  const rows = [
    { key: "upper" as const, label: "上", role: "君 · 天", count: counts.u },
    { key: "middle" as const, label: "中", role: "臣 · 人", count: counts.m },
    { key: "lower" as const, label: "下", role: "民 · 地", count: counts.l },
  ];

  return (
    <main className="lingqi-board" aria-label="灵棋盘" aria-busy={busy || undefined} data-tossing={tossing || undefined}>
      <header className="lingqi-board-head">
        <div className="min-w-0"><h2>灵棋盘 · 十二棋</h2>{gua?.pattern && <p>{gua.pattern}</p>}</div>
        {onCast && <Button variant="default" onClick={onCast} disabled={manualMode || busy} type="button">掷棋起卦</Button>}
      </header>
      <div className="lingqi-board-rows">
        {rows.map((row, rowIndex) => (
          <div className="lingqi-row" role="group" aria-label={`${row.label}位 · ${row.role}`} key={row.key}>
            <div className="lingqi-row-label">
              <strong>{row.label}</strong><span>{row.role}</span><small>{hasReading ? `${row.count} 枚` : "—"}</small>
            </div>
            <div className="lingqi-coins">
              {coins[row.key].map((face, index) => {
                const pieceIdx = rowIndex * 4 + index;
                const passedApex = apexMask[pieceIdx];
                const shownFace = tossing
                  ? (passedApex ? face : preTossSnapshotRef.current[row.key][index])
                  : face;
                const showEmpty = !hasReading && !tossing;
                const faceState = tossing ? "tossing" : showEmpty ? "empty" : shownFace ? "front" : "back";
                return (
                  <Button
                    unstyled
                    type="button"
                    key={index}
                    disabled={!manualMode || !hasReading}
                    aria-pressed={manualMode && hasReading ? face : undefined}
                    className="lingqi-coin"
                    data-face={faceState}
                    data-piece-side={showEmpty ? "empty" : shownFace ? "front" : "back"}
                    style={tossing ? {
                      "--lingqi-coin-duration": `${FLIP_DURATION_MS}ms`,
                      "--lingqi-coin-delay": `${pieceIdx * FLIP_STAGGER_MS}ms`,
                    } as CSSProperties : undefined}
                    aria-label={`${row.label}位第${index + 1}枚 · ${tossing ? "抛掷中" : !hasReading ? "未起卦" : face ? "字面朝上" : "覆"}`}
                    title={hasReading ? (face ? `正面：${row.label}` : "背面：空") : undefined}
                    onClick={() => {
                      fireFlipCue();
                      toggleCoin(row.key, index);
                    }}
                  >
                    {showEmpty ? (
                      <LingQiPieceSvg state="empty" label={row.label} />
                    ) : (
                      <span className="lingqi-coin-flipper" data-flipped={shownFace ? "front" : "back"}>
                        <span className="lingqi-coin-face lingqi-coin-face--front" aria-hidden={!shownFace || undefined}>
                          <LingQiPieceVisual
                            state="front"
                            rowKey={row.key}
                            label={row.label}
                            imgFailed={imgFailed}
                            onImgError={() => setImgFailed(true)}
                          />
                        </span>
                        <span className="lingqi-coin-face lingqi-coin-face--back" aria-hidden={shownFace || undefined}>
                          <LingQiPieceVisual
                            state="back"
                            rowKey={row.key}
                            label={row.label}
                            imgFailed={imgFailed}
                            onImgError={() => setImgFailed(true)}
                          />
                        </span>
                      </span>
                    )}
                  </Button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <footer className="lingqi-board-summary" data-ready={hasReading || undefined}>
        {gua ? <div className="lingqi-board-result">
          <div className="lingqi-result-identity"><span>第 {gua.index} 卦</span><h3>{gua.name}卦</h3>{gua.xiang && <span>{gua.xiang}之象</span>}</div>
          {gua.attr && <p>{gua.attr}</p>}
          {manualMode && <p>手动摆棋中，点按棋子翻面。</p>}
        </div> : status ? <div className="flex flex-col items-center gap-2.5"><p className="lingqi-board-note" role="status">{status}</p>{onEmptyCast && !manualMode && !busy ? <Button variant="default" size="sm" onClick={onEmptyCast} type="button">立即掷棋</Button> : null}</div> : <p className="lingqi-board-note">可重新掷棋或调整参数。</p>}
      </footer>
    </main>
  );
}
