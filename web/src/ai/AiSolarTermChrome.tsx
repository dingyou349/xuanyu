import {
  SOLAR_TERMS,
  formatTermMoment,
  seasonHeadline,
  seasonSubline,
  type SolarTermState,
} from "../design/solarTerms";
import { useSolarTerm } from "../design/useSolarTerm";

// 全站共享的时令状态已下沉到 design/useSolarTerm；这里保留再导出，AI 页面无需改导入。
export { useSolarTerm };

/** 24 刻表盘：每刻 15°，当前节气所在刻用当令色，表心放季名。 */
function SolarTermDial({ state, size }: { state: SolarTermState; size?: number }) {
  const currentIndex = state.current.index;
  return (
    <span
      className="ai-dial"
      style={size ? { width: size, height: size } : undefined}
      role="img"
      aria-label={`${state.current.name}，${state.season.name}，第 ${state.current.index + 1} 个节气`}
    >
      {SOLAR_TERMS.map((term) => (
        <span
          key={term.name}
          className={`ai-dial-tick${term.index % 6 === 0 ? " is-major" : ""}`}
          style={{ transform: `rotate(${term.index * 15}deg)` }}
          aria-hidden="true"
        >
          <i />
        </span>
      ))}
      <span
        className="ai-dial-hand"
        style={{ transform: `rotate(${currentIndex * 15}deg)` }}
        aria-hidden="true"
      >
        <i />
      </span>
      <span className="ai-dial-core" aria-hidden="true">{state.season.glyph}</span>
    </span>
  );
}

/** 会话头的节气块：表盘 + 「春分 · 卯月 / 木气当令 · 东方 · 生发条达」。 */
export function SolarTermHead({ state, showSub = true }: { state: SolarTermState; showSub?: boolean }) {
  return (
    <div className="ai-term-head">
      <SolarTermDial state={state} />
      <div className="ai-term-copy">
        <span className="ai-term-name">
          {seasonHeadline(state)}
          <small>{state.current.hexagram}卦</small>
        </span>
        {showSub && <span className="ai-term-sub">{seasonSubline(state)}</span>}
      </div>
    </div>
  );
}

export interface TermPromptCard {
  key: string;
  tag: string;
  title: string;
  prompt: string;
}

/** 消息流里的节气分界：一条细线夹交节时刻。 */
export function SolarTermEpoch({ state, at }: { state: SolarTermState; at?: Date }) {
  return (
    <div className="ai-epoch">
      <span>
        {state.current.name} · {state.current.month}
        {at ? ` · ${formatTermMoment(at)}` : ""}
      </span>
    </div>
  );
}
