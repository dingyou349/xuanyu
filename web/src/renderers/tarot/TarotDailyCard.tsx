import { Button as ShadcnButton } from "@/components/ui/button";
import { useMemo, useState } from "react";
import { buildDailyCourse, todayStr } from "./tarotDaily";
import {
  appendDailyLog,
  dailyStats,
  loadDailyLog,
  saveDailyLog,
} from "./engine/dailyCourse.js";

/**
 * 塔罗日课卡（原版 TarotMain.renderDaily 的移动端等价物）。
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
}

export function TarotDailyCard({ today, baseSeed, deckId = "rws", reversals, reversalMode }: TarotDailyCardProps) {
  const dateStr = today || todayStr();
  const course = useMemo(
    () => buildDailyCourse({ dateStr, baseSeed, deckId, reversals, reversalMode }),
    [dateStr, baseSeed, deckId, reversals, reversalMode],
  );
  const [logVersion, setLogVersion] = useState(0);
  const [saveHint, setSaveHint] = useState<string>("");

  const log = useMemo(() => loadDailyLog(), [logVersion]);
  const stats = useMemo(() => dailyStats(log), [log]);
  const loggedToday = !!course && log.some((x: any) => x && x.d === dateStr && x.deck === deckId);
  if (!course) {
    return (
      <section className="technique-sub-panel" aria-label="塔罗日课" data-testid="tarot-daily-card">
        <div className="horosa-huangli-muted">日课暂不可用（牌组无牌或引擎未返回单牌阵）。</div>
      </section>
    );
  }

  const onLog = () => {
    const next = appendDailyLog(log, { d: dateStr, deck: deckId, sid: course.card.sid, rev: course.isReversed });
    const ok = saveDailyLog(next);
    setSaveHint(ok ? "已记入日课" : "本地存储不可用，未能记入");
    setLogVersion((v) => v + 1);
  };

  return (
    <section className="technique-sub-panel" aria-label="塔罗日课" data-testid="tarot-daily-card"
      style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ border: "1px solid var(--horosa-astro-line, rgba(215,173,105,0.18))", borderRadius: 8, padding: "8px 10px" }}>
        <div style={{ fontSize: 12, fontWeight: 600, color: "var(--horosa-accent)", marginBottom: 4 }}>
          今日牌 · {dateStr}
        </div>
        <div style={{ fontSize: 16 }} data-testid="tarot-daily-name">
          <b>{course.nameCn}</b>（{course.orientation}）
        </div>
        <div style={{ fontSize: 11, opacity: 0.65 }}>
          同日同人同牌组恒此一张（确定性种子）；跨日自然轮转。种子：{course.seed}
        </div>
      </div>

      <div style={{ border: "1px solid var(--horosa-astro-line, rgba(215,173,105,0.18))", borderRadius: 8, padding: "8px 10px" }}>
        <div style={{ fontSize: 12, fontWeight: 600, color: "var(--horosa-accent)", marginBottom: 4 }}>三镜解读</div>
        <div style={{ fontSize: 13 }} data-testid="tarot-daily-mirror-manual">具体一日：{course.mirrors.manual}</div>
        <div style={{ fontSize: 13 }} data-testid="tarot-daily-mirror-waite">原型一课：{course.mirrors.waite}</div>
        <div style={{ fontSize: 13 }} data-testid="tarot-daily-mirror-degrees">向上一层：{course.mirrors.degrees}</div>
        {course.timing ? (
          <div style={{ fontSize: 13, opacity: 0.8 }} data-testid="tarot-daily-timing">对应：{course.timing}</div>
        ) : null}
      </div>

      <div style={{ border: "1px solid var(--horosa-astro-line, rgba(215,173,105,0.18))", borderRadius: 8, padding: "8px 10px" }}>
        <div style={{ fontSize: 12, fontWeight: 600, color: "var(--horosa-accent)", marginBottom: 4 }}>日志与统计</div>
        <ShadcnButton unstyled type="button" className="pd-btn" onClick={onLog}
          disabled={loggedToday}>
          {loggedToday ? "今日已记入" : "记入日课"}
        </ShadcnButton>
        {saveHint ? <span style={{ marginLeft: 8, fontSize: 12, opacity: 0.75 }}>{saveHint}</span> : null}
        <div data-testid="tarot-daily-stats" style={{ fontSize: 12, marginTop: 6 }}>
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
              {stats.top.length ? <div>高频牌：{stats.top.map((t: any) => `${t.name}×${t.count}`).join("、")}</div> : null}
            </>
          ) : (
            <div style={{ opacity: 0.6 }}>尚无日志——每日记入一张，月余即可看出你的牌面气候。</div>
          )}
          <div style={{ fontSize: 11, opacity: 0.6, marginTop: 4 }}>日课仅存本机，不入案例、不入 AI 快照。</div>
        </div>
      </div>
    </section>
  );
}

export default TarotDailyCard;
