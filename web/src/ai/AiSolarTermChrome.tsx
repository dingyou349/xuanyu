import { Button as ShadcnButton } from "@/components/ui/button";
import { HolographicLayers, useHolographicMotion } from "@/components/ui/holographic-surface";
import { BookOpen } from "lucide-react";
import { useRef, type ReactNode } from "react";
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
export function SolarTermDial({ state, size }: { state: SolarTermState; size?: number }) {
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

export function AiPromptShortcut({ className, onClick, children }: {
  className: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <div className="xy-holographic-slot grid">
      <ShadcnButton unstyled type="button"
        className={`${className} xy-holographic-card`} onClick={onClick}>
        <HolographicLayers />
        {children}
      </ShadcnButton>
    </div>
  );
}

/**
 * 空态：常用问句与节气命书快捷入口，选择后预填问题。
 */
export function SolarTermOpening({
  cards,
  season,
  onAsk,
  onBook,
  description,
  footer,
}: {
  cards: TermPromptCard[];
  season: SolarTermState;
  onAsk: (prompt: string) => void;
  onBook?: () => void;
  description: string;
  footer?: ReactNode;
}) {
  const opening = useRef<HTMLDivElement>(null);
  useHolographicMotion(opening);
  return (
    <div ref={opening} className="ai-hero-empty-state">
      <div className="ai-term-opening">
        <SolarTermHead state={season} showSub={false} />
        <h2 className="ai-term-motto">今天想研判什么</h2>
        <p>{description}</p>
      </div>

      <div className="ai-term-cards" role="region" aria-label="提问建议">
        {cards.map((card) => (
          <AiPromptShortcut
            key={card.key}
            className="ai-term-card"
            onClick={() => onAsk(card.prompt)}
          >
            <span className="ai-term-card-tag">{card.tag}</span>
            <span className="ai-term-card-title">{card.title}</span>
          </AiPromptShortcut>
        ))}
      </div>

      {onBook && (
        <AiPromptShortcut className="ai-term-bookline" onClick={onBook}>
          <BookOpen size={15} aria-hidden="true" />
          <strong>拟定节气命书问题</strong>
        </AiPromptShortcut>
      )}

      {footer}
    </div>
  );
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
