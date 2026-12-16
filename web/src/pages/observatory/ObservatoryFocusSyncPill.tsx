import { clearObservatoryFocus, useObservatoryFocus } from "../../ai/observatoryBus";
import { dispatchOracleAsk } from "../../ai/oracleBridge";
import styles from "./observatory-focus-sync.module.css";

/**
 * 星台双核实时状态总线同步条：
 * 右侧拨转浑天仪或切换/聚焦实时盘面时，左侧灵枢对话舱零延迟同步当前焦点，
 * 支持一键「就此提问」直达输入框。
 */
export function ObservatoryFocusSyncPill() {
  const focus = useObservatoryFocus();
  if (!focus) return null;

  return (
    <div
      className={styles.syncBar}
      role="status"
      aria-live="polite"
      data-testid="observatory-focus-sync"
      data-focus-source={focus.source}
    >
      <div className={styles.syncMain}>
        <span
          className={`${styles.syncDot}${focus.isLiveScrub ? ` ${styles.syncDotLive}` : ""}`}
          aria-hidden="true"
        />
        <span className={styles.syncLabel}>{focus.label}</span>
        {focus.detail ? <span className={styles.syncDetail}>{focus.detail}</span> : null}
      </div>
      <div className={styles.syncActions}>
        <button
          type="button"
          className={styles.syncAskBtn}
          onClick={() => {
            dispatchOracleAsk({
              label: focus.detail ? `${focus.label} · ${focus.detail}` : focus.label,
              prompt: focus.promptHint,
              technique: focus.technique ?? "astrology",
              anchor: focus.anchor ?? focus.label,
              stayOnHome: true,
            });
          }}
        >
          就此提问
        </button>
        <button
          type="button"
          className={styles.syncCloseBtn}
          aria-label="关闭同步焦点"
          onClick={clearObservatoryFocus}
        >
          ×
        </button>
      </div>
    </div>
  );
}
