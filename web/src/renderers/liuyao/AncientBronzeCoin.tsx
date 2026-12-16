import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import styles from "./liuyao-coin-ritual.module.css";

export const COIN_FRONT_ASSET = "/assets/ritual/coin-front.webp";
export const COIN_BACK_ASSET = "/assets/ritual/coin-back.webp";

export type CoinPreviewTrick = "toss720" | "gyroWobble" | "sideFlip" | "inertialFling";
const TAP_TRICK_CYCLE: readonly Exclude<CoinPreviewTrick, "inertialFling">[] = [
  "toss720",
  "gyroWobble",
  "sideFlip",
];

export interface AncientBronzeCoinProps {
  isBack: boolean;
  tossing: boolean;
  index: number;
  tossRun: number;
  arcStyle: CSSProperties;
}

function FallbackCoinSvg({ isBack }: { isBack: boolean }) {
  return (
    <svg viewBox="0 0 88 88" className="liuyao-coin-svg" aria-hidden="true">
      <circle cx="44" cy="44" r="41" className="liuyao-coin-rim" />
      <circle cx="44" cy="44" r="35" className="liuyao-coin-inner" />
      <rect x="33" y="33" width="22" height="22" rx="2" className="liuyao-coin-hole" />
      {isBack ? (
        <g className="liuyao-coin-glyph">
          <path d="M20 44 C20 35, 27 33, 27 44 C27 55, 20 53, 20 44 Z" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <path d="M68 44 C68 35, 61 33, 61 44 C61 55, 68 53, 68 44 Z" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <circle cx="44" cy="21" r="2.2" fill="currentColor" />
          <circle cx="44" cy="67" r="2.2" fill="currentColor" />
        </g>
      ) : (
        <g className="liuyao-coin-glyph" textAnchor="middle" dominantBaseline="central">
          <text x="44" y="21" fontSize="11.5" fontWeight="600">玄</text>
          <text x="44" y="67" fontSize="11.5" fontWeight="600">易</text>
          <text x="67" y="44" fontSize="11.5" fontWeight="600">通</text>
          <text x="21" y="44" fontSize="11.5" fontWeight="600">宝</text>
        </g>
      )}
    </svg>
  );
}

/**
 * 实物影棚级 3D 透明古铜钱（带真实物理阻尼）：
 * - 正面（玄易通宝）与背面（云纹）采用去白底并掏空方孔的透明 WebP 实拍级渲染；
 * - 悬停响应指针 3D 倾斜与拉丝金属高光；
 * - 摇卦时执行 720° 真实双面抛翻与动态接触投影；
 * - 空闲时支持按住甩出角动量惯性旋停，连点轮换触发 720° 抛翻 / 陀螺摇摆 / 3D 侧翻 3 种把玩花式；
 * - 图片异常时优雅回落至轻量 SVG，零空白。
 */
export function AncientBronzeCoin({
  isBack,
  tossing,
  index,
  tossRun,
  arcStyle,
}: AncientBronzeCoinProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [activeTrick, setActiveTrick] = useState<CoinPreviewTrick | null>(null);
  const [flingDeg, setFlingDeg] = useState(1080);
  const [flingMs, setFlingMs] = useState(820);
  const [tilt, setTilt] = useState<{ rx: number; ry: number; sx: number; sy: number }>({
    rx: 0,
    ry: 0,
    sx: 34,
    sy: 26,
  });

  const trickIdxRef = useRef(0);
  const dragRef = useRef<{ pointerId: number; x0: number; y0: number; t0: number; moved: boolean } | null>(null);
  const suppressClickRef = useRef(false);
  const spinTimerRef = useRef<number | null>(null);
  const spinRafRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (spinTimerRef.current !== null) window.clearTimeout(spinTimerRef.current);
      if (spinRafRef.current !== null) window.cancelAnimationFrame(spinRafRef.current);
    };
  }, []);

  const triggerTrick = (trick: CoinPreviewTrick, durationMs: number) => {
    if (spinTimerRef.current !== null) window.clearTimeout(spinTimerRef.current);
    if (spinRafRef.current !== null) window.cancelAnimationFrame(spinRafRef.current);
    if (activeTrick && activeTrick === trick) {
      setActiveTrick(null);
      spinRafRef.current = window.requestAnimationFrame(() => {
        spinRafRef.current = null;
        setActiveTrick(trick);
      });
    } else {
      setActiveTrick(trick);
    }
    spinTimerRef.current = window.setTimeout(() => {
      setActiveTrick(null);
      spinTimerRef.current = null;
    }, durationMs);
  };

  const handlePointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (tossing || (event.button !== 0 && event.pointerType === "mouse")) return;
    dragRef.current = {
      pointerId: event.pointerId,
      x0: event.clientX,
      y0: event.clientY,
      t0: performance.now(),
      moved: false,
    };
  };

  const handlePointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    if (tossing) return;
    const drag = dragRef.current;
    if (drag && drag.pointerId === event.pointerId) {
      const dist = Math.hypot(event.clientX - drag.x0, event.clientY - drag.y0);
      if (dist >= 16) drag.moved = true;
    }
    if (event.pointerType === "touch") return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    setTilt({
      rx: Math.max(-14, Math.min(14, -ny * 14)),
      ry: Math.max(-14, Math.min(14, nx * 14)),
      sx: Math.round(((nx + 1) / 2) * 100),
      sy: Math.round(((ny + 1) / 2) * 100),
    });
  };

  const handlePointerUp = (event: PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (!drag.moved || tossing) return;

    // 根据拖拽甩动距离与速度计算角动量圈数（2~4 圈 360° 整数倍，保证落回真实当前面）
    const dx = event.clientX - drag.x0;
    const dy = event.clientY - drag.y0;
    const dist = Math.hypot(dx, dy);
    const dt = Math.max(24, performance.now() - drag.t0);
    const velocity = dist / dt;
    const turns = Math.min(4, Math.max(2, Math.round(1.6 + velocity * 1.4)));
    const sign = Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 1 : -1) : (dy <= 0 ? 1 : -1);
    const dur = Math.round(620 + turns * 130);

    setFlingDeg(sign * turns * 360);
    setFlingMs(dur);
    suppressClickRef.current = true;
    triggerTrick("inertialFling", dur + 40);
  };

  const handlePointerLeave = () => {
    dragRef.current = null;
    setTilt({ rx: 0, ry: 0, sx: 34, sy: 26 });
  };

  const handlePreviewSpin = () => {
    if (tossing) return;
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    const trick = TAP_TRICK_CYCLE[trickIdxRef.current % TAP_TRICK_CYCLE.length];
    trickIdxRef.current += 1;
    triggerTrick(trick, 660);
  };

  const activeSrc = isBack ? COIN_BACK_ASSET : COIN_FRONT_ASSET;
  const oppositeSrc = isBack ? COIN_FRONT_ASSET : COIN_BACK_ASSET;

  const trickClass =
    !tossing && activeTrick === "toss720"
      ? ` ${styles.isPreviewSpin}`
      : !tossing && activeTrick === "gyroWobble"
        ? ` ${styles.isGyroWobble}`
        : !tossing && activeTrick === "sideFlip"
          ? ` ${styles.isSideFlip}`
          : !tossing && activeTrick === "inertialFling"
            ? ` ${styles.isInertialFling}`
            : "";

  const stageStyle: CSSProperties = {
    ...arcStyle,
    "--coin-rx": `${tilt.rx.toFixed(1)}deg`,
    "--coin-ry": `${tilt.ry.toFixed(1)}deg`,
    "--sheen-x": `${tilt.sx}%`,
    "--sheen-y": `${tilt.sy}%`,
    "--coin-fling-deg": `${flingDeg}deg`,
    "--coin-fling-ms": `${flingMs}ms`,
  } as CSSProperties;

  return (
    <div
      className={`liuyao-coin-disc ${styles.coinStage}${isBack ? " is-back" : " is-front"}${tossing ? ` is-tossing ${styles.isTossing}` : ""}${trickClass}`}
      data-coin-index={index}
      data-toss-run={tossing ? tossRun : undefined}
      data-coin-render={imgFailed ? "svg-fallback" : "webp-3d"}
      data-coin-trick={!tossing && activeTrick ? activeTrick : undefined}
      style={stageStyle}
      aria-label={`第${index + 1}枚铜钱：${isBack ? "背面" : "字面"}`}
    >
      <button
        type="button"
        className={styles.coinHit}
        disabled={tossing}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerLeave}
        onPointerLeave={handlePointerLeave}
        onClick={handlePreviewSpin}
        aria-label={`轻拨第${index + 1}枚铜钱（当前${isBack ? "背面云纹" : "字面玄易通宝"}）`}
        title="轻点切换 3 种把玩花式，或按住甩动试转；正式摇卦请点下方按钮"
      >
        <span className={styles.coinShadow} aria-hidden="true" />
        <div className={styles.coinTilt}>
          <div className={styles.coinBody}>
            {imgFailed ? (
              <FallbackCoinSvg isBack={isBack} />
            ) : (
              <>
                <span className={styles.coinFace}>
                  <img
                    src={activeSrc}
                    alt=""
                    width={96}
                    height={96}
                    decoding="async"
                    draggable={false}
                    className={styles.coinImg}
                    onError={() => setImgFailed(true)}
                  />
                  <span className={styles.coinSheen} aria-hidden="true" />
                </span>
                <span className={`${styles.coinFace} ${styles.coinFaceOpposite}`} aria-hidden="true">
                  <img
                    src={oppositeSrc}
                    alt=""
                    width={96}
                    height={96}
                    decoding="async"
                    draggable={false}
                    className={styles.coinImg}
                  />
                </span>
              </>
            )}
          </div>
        </div>
      </button>
      <span className="liuyao-coin-caption">{isBack ? "背" : "字"}</span>
    </div>
  );
}
