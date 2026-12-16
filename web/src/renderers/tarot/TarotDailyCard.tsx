import { Button as ShadcnButton } from "@/components/ui/button";
import { RitualCard3D } from "@/components/ritual";
import { useEffect, useMemo, useState } from "react";
import { buildDailyCourse, todayStr } from "./tarotDaily";
import { sourceCardArtUrl } from "./starqueCardArt";
import { TarotCardBack } from "./TarotCardBack";
import { TarotVectorCardFace } from "./TarotVectorCardFace";
import { isTrumpArcana } from "./engine/cardSchema.js";
import {
  appendDailyLog,
  dailyStats,
  loadDailyLog,
  saveDailyLog,
} from "./engine/dailyCourse.js";
import { readJsonStorage, writeJsonStorage } from "../shared/rendererStorage";
import { playTarotCue } from "./tarotRitualAudio";
import type { TarotDailyLogEntry, TarotDailyTopCard } from "./tarotTypes";

const DAILY_REVEAL_KEY = "xuanyu.tarot.daily.revealed.v1";

function isDailyRevealed(token: string): boolean {
  const map = readJsonStorage<Record<string, boolean>>(DAILY_REVEAL_KEY, {});
  return Boolean(map && map[token]);
}

function markDailyRevealed(token: string): void {
  const map = readJsonStorage<Record<string, boolean>>(DAILY_REVEAL_KEY, {});
  writeJsonStorage(DAILY_REVEAL_KEY, { ...(map || {}), [token]: true });
}

/**
 * 塔罗日课卡（原版 TarotMain.renderDaily 的等价物）。
 *
 * 契约（与星阙原版一致）：
 * - 今日牌由「日期 + 生辰种子 + 牌组」确定性推得，同日同人同牌组恒此一张，跨日自然轮转；
 * - 三镜解读（具体一日/原型一课/向上一层）与计时对应全部来自原版引擎；
 * - 日课仅存本机（localStorage 单键），**不入案例、不入 AI 快照**——本组件不注册任何快照。
 */
export interface TarotDailyCardProps {
  /** 注入固定日期（默认当日；测试/回放用） */
  today?: string;
  /** 生辰种子（宿主按原版 seedFromFields 口径传入；缺省 anon） */
  baseSeed?: string;
  deckId?: string;
  reversals?: boolean;
  reversalMode?: string;
  /** 开启每日首次轻触 3D 翻牌小仪式（简明问牌「今日一牌」默认开启；专业直览与金标测试默认直接展开） */
  interactiveFlip?: boolean;
  soundEnabled?: boolean;
}

export function TarotDailyCard({
  today,
  baseSeed,
  deckId = "rws",
  reversals,
  reversalMode,
  interactiveFlip = false,
  soundEnabled = true,
}: TarotDailyCardProps) {
  const dateStr = today || todayStr();
  const revealToken = `${dateStr}:${deckId}`;
  const course = useMemo(
    () => buildDailyCourse({ dateStr, baseSeed, deckId, reversals, reversalMode }),
    [dateStr, baseSeed, deckId, reversals, reversalMode],
  );
  const [logVersion, setLogVersion] = useState(0);
  const [saveHint, setSaveHint] = useState<string>("");
  const [revealed, setRevealed] = useState<boolean>(
    () => !interactiveFlip || isDailyRevealed(revealToken),
  );

  useEffect(() => {
    setRevealed(!interactiveFlip || isDailyRevealed(revealToken));
  }, [interactiveFlip, revealToken]);

  const log = useMemo(() => loadDailyLog() as TarotDailyLogEntry[], [logVersion]);
  const stats = useMemo(() => dailyStats(log), [log]);
  const loggedToday = !!course && log.some((x) => x && x.d === dateStr && x.deck === deckId);
  if (!course) {
    return (
      <section className="technique-sub-panel tarot-daily-deluxe" aria-label="塔罗日课" data-testid="tarot-daily-card">
        <div className="xuanyu-huangli-muted">日课暂不可用（牌组无牌或引擎未返回单牌阵）。</div>
      </section>
    );
  }

  const artUrl = sourceCardArtUrl(deckId, course.card);

  const handleRevealDaily = () => {
    if (revealed) return;
    setRevealed(true);
    markDailyRevealed(revealToken);
    playTarotCue("flip", soundEnabled);
    if (isTrumpArcana(course.card?.arcana)) {
      window.setTimeout(() => playTarotCue("major", soundEnabled), 240);
    }
  };

  const onLog = () => {
    const next = appendDailyLog(log, { d: dateStr, deck: deckId, sid: course.card.sid, rev: course.isReversed });
    const ok = saveDailyLog(next);
    setSaveHint(ok ? "已记入日课" : "本地存储不可用，未能记入");
    setLogVersion((v) => v + 1);
  };

  const frontFace = artUrl ? (
    <img
      src={artUrl}
      alt={course.nameCn}
      className={course.isReversed ? "is-reversed" : undefined}
      loading="lazy"
    />
  ) : (
    <TarotVectorCardFace card={course.card} deckId={deckId} isReversed={course.isReversed} compact />
  );

  return (
    <section
      className="technique-sub-panel tarot-daily-deluxe"
      aria-label="塔罗日课"
      data-testid="tarot-daily-card"
    >
      <div className="tarot-daily-hero">
        <div className="tarot-daily-art-frame">
          {interactiveFlip ? (
            <button
              type="button"
              className="tarot-daily-flip-btn"
              aria-label={revealed ? `今日一牌：${course.nameCn}（${course.orientation}）` : "轻触牌背翻开今日一牌"}
              onClick={handleRevealDaily}
            >
              <RitualCard3D
                revealed={revealed}
                front={frontFace}
                back={<TarotCardBack deckId={deckId} compact />}
              />
            </button>
          ) : (
            frontFace
          )}
        </div>
        <div className="tarot-daily-hero-copy">
          <div className="tarot-daily-eyebrow">今日牌 · {dateStr}</div>
          {revealed ? (
            <>
              <div className="tarot-daily-name" data-testid="tarot-daily-name">
                <b>{course.nameCn}</b>（{course.orientation}）
              </div>
              <div className="tarot-daily-meta">
                同日同人同牌组恒此一张，跨日自然轮转。
              </div>
            </>
          ) : (
            <>
              <div className="tarot-daily-name" data-testid="tarot-daily-name">
                <b>静候揭晓</b>
              </div>
              <div className="tarot-daily-meta">
                每日为你定格一张专属指引，深呼吸一次后轻触翻开。
              </div>
              <div className="pt-1">
                <ShadcnButton size="xs" type="button" onClick={handleRevealDaily}>
                  翻开今日一牌
                </ShadcnButton>
              </div>
            </>
          )}
        </div>
      </div>

      {revealed ? (
        <div className="tarot-daily-section">
          <div className="tarot-daily-section-title">三镜解读</div>
          <div className="tarot-daily-mirror-row" data-testid="tarot-daily-mirror-manual">
            具体一日：{course.mirrors.manual}
          </div>
          <div className="tarot-daily-mirror-row" data-testid="tarot-daily-mirror-waite">
            原型一课：{course.mirrors.waite}
          </div>
          <div className="tarot-daily-mirror-row" data-testid="tarot-daily-mirror-degrees">
            向上一层：{course.mirrors.degrees}
          </div>
          {course.timing ? (
            <div className="tarot-daily-timing" data-testid="tarot-daily-timing">
              对应：{course.timing}
            </div>
          ) : null}
        </div>
      ) : (
        <div className="tarot-daily-sealed-prompt">
          轻触左侧牌背或点击「翻开今日一牌」，即可揭晓你今日的三镜指引与对应节点。
        </div>
      )}

      <div className="tarot-daily-section">
        <div className="tarot-daily-section-title">日志与统计</div>
        <div className="tarot-daily-actions">
          <ShadcnButton
            variant="outline"
            size="sm"
            type="button"
            onClick={onLog}
            disabled={loggedToday || !revealed}
          >
            {loggedToday ? "今日已记入" : "记入日课"}
          </ShadcnButton>
          {saveHint ? <span className="tarot-daily-timing">{saveHint}</span> : null}
        </div>
        <div data-testid="tarot-daily-stats" className="tarot-daily-stats">
          {stats.total ? (
            <>
              <div>累计 {stats.total} 天 · 逆位 {stats.reversed} 次</div>
              <div>
                分布：大牌 {stats.suitCount.major} · 权杖 {stats.suitCount.wands} · 圣杯 {stats.suitCount.cups} · 宝剑 {stats.suitCount.swords} · 钱币 {stats.suitCount.pentacles}
              </div>
              <div>
                大牌占比 {stats.majorPct}%（理论基线约 {stats.baselinePct}%）
                {stats.majorPct > stats.baselinePct + 10 ? "——近期主题偏「大事/命题」" : ""}
              </div>
              {stats.top.length ? <div>高频牌：{(stats.top as TarotDailyTopCard[]).map((t) => `${t.name}×${t.count}`).join("、")}</div> : null}
            </>
          ) : (
            <div>尚无日志——每日记入一张，月余即可看出你的牌面气候。</div>
          )}
          <div className="tarot-daily-footnote">日课仅存本机，不入案例，也不随问牌分享外发。</div>
        </div>
      </div>
    </section>
  );
}
