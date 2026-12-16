import { useEffect, useMemo, useState } from "react";
import { Solar } from "lunar-javascript";
import { ChevronDown, ChevronUp, Loader2, MessageSquareShare, Square, Sunrise, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cloudAccountEnabled, communityEnabled } from "../../cloudCapabilities";
import { buildHuangliDay } from "../../platform/calendar/huangliDay.js";
import type { UserProfile } from "../../profile/profileManager";
import { useVoicePlayer } from "../voice/useVoicePlayer";
import { persistDailyBriefing, type DailyBriefingPayload } from "./companionApi";
import "./companion.css";

interface DailyBriefingBarProps {
  selfProfile: UserProfile | null;
  onSelectPrompt?: (prompt: string) => void;
}

function buildTodayBriefing(profile: UserProfile | null): DailyBriefingPayload {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const d = now.getDate();
  const dateStr = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

  let ganzhiDay = "";
  let lunarLabel = "";
  let yiText = "整理计划、温和推进";
  let jiText = "仓促签约、情绪化决定";

  try {
    const solar = Solar.fromYmd(y, m, d);
    const lunar = solar.getLunar();
    ganzhiDay = `${lunar.getYearInGanZhi()}年 ${lunar.getMonthInGanZhi()}月 ${lunar.getDayInGanZhi()}日`;
    lunarLabel = `农历${lunar.getMonthInChinese()}月${lunar.getDayInChinese()}`;

    const hl = buildHuangliDay(y, m, d);
    if (hl?.yi?.length) yiText = hl.yi.slice(0, 4).join("、");
    if (hl?.ji?.length) jiText = hl.ji.slice(0, 3).join("、");
  } catch {
    /* keep safe fallback strings */
  }

  const title = `今日天象早报 · ${m}月${d}日`;
  const sections = [
    {
      key: "almanac",
      label: "岁时干支",
      content: [lunarLabel, ganzhiDay].filter(Boolean).join(" · ") || `${dateStr} 日课节律平稳`,
    },
    {
      key: "focus",
      label: "今日顺势",
      content: `宜${yiText}；重要事项先理清边界与节奏，再小步推进。`,
    },
    {
      key: "caution",
      label: "留白提醒",
      content: `忌${jiText}；遇分歧先缓半拍，把直觉落回事实核对。`,
    },
  ];

  const summaryText = `${title}。${sections.map((s) => `${s.label}：${s.content}`).join(" ")} 祝你今天思路清明，顺势而为。`;
  return {
    date: dateStr,
    profileSig: profile?.id || "default",
    title,
    summaryText,
    sections,
  };
}

export function DailyBriefingBar({ selfProfile, onSelectPrompt }: DailyBriefingBarProps) {
  const [expanded, setExpanded] = useState(false);
  const { playState, voiceNotice, play, stop } = useVoicePlayer();
  const briefing = useMemo(() => buildTodayBriefing(selfProfile), [selfProfile]);

  useEffect(() => {
    if (!cloudAccountEnabled()) return;
    void persistDailyBriefing(briefing);
  }, [briefing]);

  const handleToggleVoice = () => {
    if (playState === "playing" || playState === "loading") {
      stop();
      return;
    }
    setExpanded(true);
    void play(briefing.summaryText);
  };

  const handleShareToResonance = () => {
    window.location.hash = "#community";
  };

  return (
    <section className="xy-briefing-card" aria-label="每日个人天象语音早报">
      <div className="xy-briefing-head">
        <div className="xy-briefing-title-wrap">
          <span className="xy-briefing-dot" aria-hidden="true">
            <Sunrise className="size-4" />
          </span>
          <div className="min-w-0">
            <span className="xy-briefing-title">{briefing.title}</span>
          </div>
        </div>

        <div className="xy-briefing-actions">
          <Button
            type="button"
            variant={playState === "playing" ? "default" : "ghost"}
            size="xs"
            onClick={handleToggleVoice}
          >
            {playState === "loading" ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            ) : playState === "playing" ? (
              <Square className="size-3" aria-hidden="true" />
            ) : (
              <Volume2 className="size-3.5" aria-hidden="true" />
            )}
            <span>
              {playState === "loading" ? "准备语音…" : playState === "playing" ? "停止播报" : "听早报"}
            </span>
          </Button>
          {communityEnabled() ? (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={handleShareToResonance}
              title="前往星社每日天象共鸣墙记录今日体感"
            >
              <MessageSquareShare className="size-3.5" aria-hidden="true" />
              <span>今日共鸣</span>
            </Button>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="xs"
            aria-expanded={expanded}
            onClick={() => setExpanded((prev) => !prev)}
          >
            <span>{expanded ? "收起" : "读摘要"}</span>
            {expanded ? <ChevronUp className="size-3.5" aria-hidden="true" /> : <ChevronDown className="size-3.5" aria-hidden="true" />}
          </Button>
        </div>
      </div>

      {voiceNotice && (
        <p className="text-xs text-xy-text-muted" role="status">
          {voiceNotice}
        </p>
      )}

      {expanded && (
        <>
          <div className="xy-briefing-body">
            {briefing.sections.map((sec) => (
              <div key={sec.key} className="xy-briefing-cell">
                <span className="xy-briefing-cell-label">{sec.label}</span>
                <span className="xy-briefing-cell-text">{sec.content}</span>
              </div>
            ))}
          </div>
          {onSelectPrompt && (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => onSelectPrompt(`结合今日${briefing.sections[0]?.content}与我的本命盘，拆解今天最值得推进的一件事`)}
              >
                让灵枢细解今日流日
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
