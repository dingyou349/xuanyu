import {
  clearChartReverseHighlight,
  clearObservatoryFocus,
  publishChartReverseHighlight,
  useObservatoryFocus,
} from "../../ai/observatoryBus";
import { dispatchOracleAsk } from "../../ai/oracleBridge";
import styles from "./observatory-focus-sync.module.css";

function deriveTermsForFocus(label: string, anchor?: string, technique?: string): string[] {
  const terms = new Set<string>();
  if (label) terms.add(label);
  if (anchor) terms.add(anchor);
  if (/八字|四柱/.test(label) || technique === "bazi") {
    ["八字", "四柱", "日柱", "日主", "大运", "流年", "正官", "比肩", "伤官"].forEach((t) => terms.add(t));
  } else if (/紫微/.test(label) || technique === "ziwei") {
    ["紫微", "命宫", "田宅宫", "官禄宫", "财帛宫", "夫妻宫", "化禄", "化权", "化科", "化忌", "天梁", "武曲", "文曲", "贪狼"].forEach((t) => terms.add(t));
  } else if (/占星|星盘/.test(label) || technique === "astrology") {
    ["占星", "星盘", "太阳", "月亮", "上升", "土星", "木星", "金星", "火星", "水星"].forEach((t) => terms.add(t));
  } else if (/奇门/.test(label) || technique === "qimen") {
    ["奇门", "值符", "值使", "开门", "休门", "生门", "景门", "伤门", "杜门", "死门", "惊门"].forEach((t) => terms.add(t));
  } else if (/六爻/.test(label) || technique === "guazhan") {
    ["六爻", "世爻", "应爻", "动爻", "用神"].forEach((t) => terms.add(t));
  }
  return Array.from(terms);
}

/**
 * 星台双核实时状态总线同步条：
 * 右侧拨转浑天仪或切换/聚焦实时盘面时，左侧灵枢对话舱零延迟同步当前焦点，
 * 支持一键「定位解读」（反向高亮左侧关联段落）与「就此提问」。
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
            publishChartReverseHighlight({
              source: focus.source === "armillary" ? "armillary" : "chart",
              label: focus.label,
              kind: focus.technique ?? "bazi",
              terms: deriveTermsForFocus(focus.label, focus.anchor, focus.technique),
              promptHint: focus.promptHint,
              updatedAt: Date.now(),
            });
          }}
        >
          定位解读
        </button>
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
          onClick={() => {
            clearObservatoryFocus();
            clearChartReverseHighlight();
          }}
        >
          ×
        </button>
      </div>
    </div>
  );
}
