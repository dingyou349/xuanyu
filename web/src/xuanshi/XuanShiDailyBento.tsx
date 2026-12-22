import { Button } from "@/components/ui/button";
import { MotionDirectionalSwap } from "@/components/motion/MotionPrimitives";
import { ArrowRight, ChevronLeft, ChevronRight, Sparkles, UserRound } from "lucide-react";
import React, { useMemo, useState } from "react";
import type {
  CelestialEventItem,
  DailyPickItem,
  DailyPickResponse,
  FigureItem,
  XuanxueEventItem,
} from "./dataService";
import type { SubpageKey } from "./xuanshiNavConfig";

export interface XuanShiDailyBentoProps {
  dailyPick?: DailyPickResponse | null;
  fallbackPicks?: DailyPickItem[];
  leadEvent?: XuanxueEventItem | null;
  celestial?: CelestialEventItem | null;
  figure?: FigureItem | null;
  onOpenEvent: (id: string) => void;
  onOpenFigure: (slug: string) => void;
  onOpenBookmark?: (kind: string, ref: string | number) => void;
  onSetSubpage: (key: SubpageKey) => void;
}

interface ResolvedPickCard {
  key: string;
  title: string;
  blurb: string;
  meta: string;
  dateTag: string;
  onOpen: () => void;
}

function metaForPickKind(kind?: string, storyDynasty?: string, fallbackDynasty?: string): string {
  if (kind === "story") return storyDynasty || "史话专题";
  if (kind === "dynasty" || kind === "dynasty_term") return "朝代流变";
  if (kind === "technique") return "术数源流";
  if (kind === "celestial_term" || kind === "celestial") return "观象词条";
  return fallbackDynasty || "史料精读";
}

function cleanBlurb(raw: string): string {
  return raw.replace("李袁天纲", "李淳风、袁天纲");
}

const ArmillaryBackdropSvg: React.FC = () => (
  <svg className="xuanshi-ov-cover-art" viewBox="0 0 360 280" fill="none" aria-hidden="true">
    <circle cx="272" cy="128" r="118" stroke="currentColor" strokeWidth="0.9" strokeOpacity="0.18" />
    <circle cx="272" cy="128" r="88" stroke="currentColor" strokeWidth="0.8" strokeDasharray="3 5" strokeOpacity="0.22" />
    <circle cx="272" cy="128" r="52" stroke="currentColor" strokeWidth="0.8" strokeOpacity="0.16" />
    <ellipse cx="272" cy="128" rx="142" ry="46" transform="rotate(-24 272 128)" stroke="currentColor" strokeWidth="1" strokeOpacity="0.26" />
    <ellipse cx="272" cy="128" rx="134" ry="38" transform="rotate(28 272 128)" stroke="currentColor" strokeWidth="0.7" strokeDasharray="2 4" strokeOpacity="0.18" />
    <path d="M132 128H352M272 6V262" stroke="currentColor" strokeWidth="0.6" strokeOpacity="0.14" />
    <circle cx="196" cy="96" r="3" fill="currentColor" fillOpacity="0.65" />
    <circle cx="314" cy="72" r="2.4" fill="currentColor" fillOpacity="0.52" />
    <circle cx="238" cy="176" r="2.8" fill="currentColor" fillOpacity="0.58" />
    <circle cx="272" cy="128" r="5" fill="currentColor" fillOpacity="0.18" />
    <circle cx="272" cy="128" r="2" fill="currentColor" fillOpacity="0.8" />
  </svg>
);

export const XuanShiDailyBento: React.FC<XuanShiDailyBentoProps> = ({
  dailyPick,
  fallbackPicks,
  leadEvent,
  celestial,
  figure,
  onOpenEvent,
  onOpenFigure,
  onOpenBookmark,
  onSetSubpage,
}) => {
  const [pickIdx, setPickIdx] = useState(0);
  const [swapDir, setSwapDir] = useState<-1 | 0 | 1>(0);

  const cards = useMemo<ResolvedPickCard[]>(() => {
    const seen = new Set<string>();
    const list: ResolvedPickCard[] = [];

    const pushPick = (item: Pick<DailyPickItem, "pick_kind" | "pick_ref" | "title" | "blurb" | "date_key">, storyDyn?: string) => {
      if (!item.title) return;
      const dedupeKey = `${item.pick_kind || "lead"}:${item.pick_ref || item.title}`;
      if (seen.has(dedupeKey)) return;
      seen.add(dedupeKey);
      list.push({
        key: dedupeKey,
        title: item.title,
        blurb: cleanBlurb(item.blurb || "纵览正史与野载三千年术数天象流变。"),
        meta: metaForPickKind(item.pick_kind, storyDyn, leadEvent?.dynasty),
        dateTag: item.date_key ? item.date_key.slice(5).replace("-", "月") + "日" : "今日特辑",
        onOpen: () => {
          if (item.pick_kind && item.pick_ref && onOpenBookmark) {
            onOpenBookmark(item.pick_kind, item.pick_ref);
            return;
          }
          if (leadEvent?.event_id) {
            onOpenEvent(leadEvent.event_id);
            return;
          }
          onSetSubpage("events");
        },
      });
    };

    if (dailyPick?.title) {
      pushPick(
        {
          date_key: dailyPick.date_key || dailyPick.date || "",
          pick_kind: dailyPick.pick_kind,
          pick_ref: dailyPick.pick_ref || dailyPick.story?.slug || "",
          title: dailyPick.title,
          blurb: dailyPick.blurb || dailyPick.story?.summary || leadEvent?.outcome || leadEvent?.modern_text,
        },
        dailyPick.story?.dynasty,
      );
    } else if (leadEvent?.title) {
      list.push({
        key: leadEvent.event_id || "default-lead",
        title: leadEvent.title,
        blurb: cleanBlurb(leadEvent.outcome || leadEvent.modern_text || "纵览正史与野载三千年术数天象流变。"),
        meta: leadEvent.dynasty || "史料精读",
        dateTag: "今日特辑",
        onOpen: () => {
          if (leadEvent.event_id) onOpenEvent(leadEvent.event_id);
          else onSetSubpage("events");
        },
      });
    }

    const pool = [...(dailyPick?.daily_picks || []), ...(fallbackPicks || [])];
    for (const item of pool) {
      if (list.length >= 5) break;
      pushPick(item);
    }

    if (list.length === 0) {
      list.push({
        key: "default-lead",
        title: "史海一隅",
        blurb: "纵览正史与野载三千年术数天象流变。",
        meta: "史料精读",
        dateTag: "今日特辑",
        onOpen: () => onSetSubpage("events"),
      });
    }

    return list;
  }, [dailyPick, fallbackPicks, leadEvent, onOpenBookmark, onOpenEvent, onSetSubpage]);

  const activeIdx = cards.length > 0 ? pickIdx % cards.length : 0;
  const activeCard = cards[activeIdx];
  const hasMultiple = cards.length > 1;

  const stepPick = (delta: 1 | -1) => {
    setSwapDir(delta);
    setPickIdx((prev) => (prev + delta + cards.length) % cards.length);
  };

  const openDailyCelestial = () => {
    if (celestial?.event_id && onOpenBookmark) {
      onOpenBookmark("celestial", celestial.event_id);
    } else {
      onSetSubpage("celestial");
    }
  };

  return (
    <section className="xuanshi-ov-bento" aria-label="今日一象与每日甄选">
      <article className="xuanshi-ov-cover-card">
        <ArmillaryBackdropSvg />

        <div className="xuanshi-ov-cover-top">
          <div className="xuanshi-ov-cover-kicker">
            <span className="xuanshi-ov-cover-badge">今日甄选</span>
            <span className="xuanshi-ov-cover-meta">{activeCard.meta}</span>
          </div>

          {hasMultiple ? (
            <div className="xuanshi-ov-cover-pager" aria-label="切换今日策展条目">
              <span className="xuanshi-ov-cover-index">
                {activeIdx + 1} / {cards.length}
              </span>
              <Button
                variant="ghost"
                size="icon-xs"
                motionPreset="press"
                type="button"
                className="xuanshi-ov-cover-nav size-7 rounded-full border-0 bg-white/14 text-white/92 hover:border-transparent hover:bg-white/24 hover:text-white"
                aria-label="上一则今日甄选"
                onClick={() => stepPick(-1)}
              >
                <ChevronLeft className="size-3.5" aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="icon-xs"
                motionPreset="press"
                type="button"
                className="xuanshi-ov-cover-nav size-7 rounded-full border-0 bg-white/14 text-white/92 hover:border-transparent hover:bg-white/24 hover:text-white"
                aria-label="下一则今日甄选"
                onClick={() => stepPick(1)}
              >
                <ChevronRight className="size-3.5" aria-hidden="true" />
              </Button>
            </div>
          ) : null}
        </div>

        <MotionDirectionalSwap
          contentKey={activeCard.key}
          direction={swapDir}
          distance={16}
          feel="smooth"
          singleLayer
          className="xuanshi-ov-cover-swap"
        >
          <Button
            variant="ghost"
            motionPreset="none"
            type="button"
            className="xuanshi-ov-cover-body h-auto w-full flex-col items-start justify-start rounded-none border-0 bg-transparent p-0 text-left font-normal whitespace-normal shadow-none hover:bg-transparent"
            onClick={activeCard.onOpen}
          >
            <span className="xuanshi-ov-cover-title">{activeCard.title}</span>
            <span className="xuanshi-ov-cover-blurb">{activeCard.blurb}</span>
          </Button>
        </MotionDirectionalSwap>

        <div className="xuanshi-ov-cover-dock">
          <span className="xuanshi-ov-cover-dock-meta">
            <span>{activeCard.dateTag}</span>
            <span className="xuanshi-ov-cover-dock-sep" aria-hidden="true" />
            <span>玄学史编选</span>
          </span>
          <Button
            variant="ghost"
            size="sm"
            motionPreset="press"
            type="button"
            className="xuanshi-ov-cover-cta h-8 rounded-full border-0 bg-white/94 px-3.5 text-[var(--xuanshi-cover-cta-ink)] shadow-[0_2px_10px_rgb(0_0_0/0.18)] hover:border-transparent hover:bg-white hover:text-[var(--xuanshi-cover-cta-ink)]"
            onClick={activeCard.onOpen}
          >
            <span>展卷细读</span>
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Button>
        </div>
      </article>

      <div className="xuanshi-ov-bento-side">
        <Button
          variant="ghost"
          motionPreset="none"
          type="button"
          data-slot="glass-card"
          className="xy-ios-glass-card xuanshi-ov-side-card xuanshi-action-card h-auto w-full flex-col items-stretch justify-between gap-2.5 rounded-[22px] border-[0.5px] border-[var(--xuanshi-card-border)] bg-[var(--xuanshi-card-bg)] px-5 py-[18px] text-left font-normal whitespace-normal text-xy-text hover:border-[var(--xuanshi-card-border-hover)] hover:bg-[var(--xuanshi-card-bg-hover)] hover:text-xy-text"
          onClick={openDailyCelestial}
        >
          <span className="xuanshi-ov-mini-head">
            <span className="xuanshi-ov-mini-orb is-gold" aria-hidden="true">
              <Sparkles className="size-3.5" />
            </span>
            <span className="xuanshi-ov-mini-kicker">今日观象</span>
            {celestial?.dynasty ? <span className="xuanshi-ov-mini-tag">{celestial.dynasty}</span> : null}
            <ChevronRight className="xuanshi-ov-mini-arrow" aria-hidden="true" />
          </span>
          <span className="xuanshi-ov-mini-body">
            <span className="xuanshi-ov-mini-title">
              {celestial?.omen || celestial?.date_phrase || "历代星象实录"}
            </span>
            <span className="xuanshi-ov-mini-desc">
              {celestial
                ? [
                    celestial.date_phrase,
                    celestial.history ? `《${celestial.history}》` : "",
                    celestial.modern_date_disp,
                  ]
                    .filter(Boolean)
                    .join(" · ")
                : "观二十四史天文志奇异星变"}
            </span>
          </span>
        </Button>

        <Button
          variant="ghost"
          motionPreset="none"
          type="button"
          data-slot="glass-card"
          className="xy-ios-glass-card xuanshi-ov-side-card xuanshi-action-card h-auto w-full flex-col items-stretch justify-between gap-2.5 rounded-[22px] border-[0.5px] border-[var(--xuanshi-card-border)] bg-[var(--xuanshi-card-bg)] px-5 py-[18px] text-left font-normal whitespace-normal text-xy-text hover:border-[var(--xuanshi-card-border-hover)] hover:bg-[var(--xuanshi-card-bg-hover)] hover:text-xy-text"
          onClick={() => (figure ? onOpenFigure(figure.slug || figure.name) : onSetSubpage("figures"))}
        >
          <span className="xuanshi-ov-mini-head">
            {figure?.name ? (
              <span className="xuanshi-fig-seal xuanshi-ov-mini-seal" aria-hidden="true">
                {Array.from(figure.name)[0]}
              </span>
            ) : (
              <span className="xuanshi-ov-mini-orb" aria-hidden="true">
                <UserRound className="size-3.5" />
              </span>
            )}
            <span className="xuanshi-ov-mini-kicker">今日宗师</span>
            {figure?.dynasty ? <span className="xuanshi-ov-mini-tag">{figure.dynasty}</span> : null}
            <ChevronRight className="xuanshi-ov-mini-arrow" aria-hidden="true" />
          </span>
          <span className="xuanshi-ov-mini-body">
            <span className="xuanshi-ov-mini-title">{figure?.name || "历代名家列传"}</span>
            <span className="xuanshi-ov-mini-desc">
              {figure?.one_liner || "通览历代天官、方士与易学宗师行状"}
            </span>
          </span>
        </Button>
      </div>
    </section>
  );
};
