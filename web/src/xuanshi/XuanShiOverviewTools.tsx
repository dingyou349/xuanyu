import { Button } from "@/components/ui/button";
import {
  ArrowUpRight,
  CalendarDays,
  Clock3,
  MapPin,
  Network,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import React from "react";
import { formatCount } from "./dataService";
import type { FacetSelection } from "./XuanShiFacetSearch";
import type { SubpageKey } from "./xuanshiNavConfig";

interface ToolSpec {
  key: SubpageKey;
  name: string;
  sub: string;
  eyebrow: string;
  featured?: "celestial" | "map";
  icon: LucideIcon;
}

export interface CollectionMetric {
  num: number | undefined;
  label: string;
  unit: string;
  onClick?: () => void;
}

export interface XuanShiOverviewToolsProps {
  celestialCount?: number;
  collection: CollectionMetric[];
  onSetSubpage: (key: SubpageKey) => void;
  onFacetSearch?: (sel: Partial<FacetSelection>) => void;
}

const CelestialMiniArt: React.FC = () => (
  <span className="xuanshi-ov-tool-art is-gold" aria-hidden="true">
    <svg className="size-full" viewBox="0 0 180 112" fill="none" aria-hidden="true">
      <circle cx="118" cy="56" r="46" stroke="currentColor" strokeWidth="1" strokeOpacity="0.46" />
      <circle cx="118" cy="56" r="30" stroke="currentColor" strokeWidth="0.9" strokeDasharray="2.5 3" strokeOpacity="0.6" />
      <ellipse cx="118" cy="56" rx="58" ry="20" transform="rotate(-18 118 56)" stroke="currentColor" strokeWidth="1.15" strokeOpacity="0.64" />
      <circle cx="72" cy="70" r="2.8" fill="currentColor" fillOpacity="0.8" />
      <circle cx="101" cy="40" r="3.4" fill="currentColor" fillOpacity="0.92" />
      <circle cx="146" cy="36" r="2.4" fill="currentColor" fillOpacity="0.72" />
      <circle cx="158" cy="64" r="3" fill="currentColor" fillOpacity="0.84" />
      <circle cx="118" cy="56" r="5" fill="currentColor" fillOpacity="0.24" />
      <circle cx="118" cy="56" r="2" fill="currentColor" fillOpacity="0.98" />
    </svg>
  </span>
);

const MapMiniArt: React.FC = () => (
  <span className="xuanshi-ov-tool-art" aria-hidden="true">
    <svg className="size-full" viewBox="0 0 180 112" fill="none" aria-hidden="true">
      <path d="M24 24H168M24 56H168M24 88H168" stroke="currentColor" strokeWidth="0.85" strokeOpacity="0.32" />
      <path d="M52 14V98M96 14V98M140 14V98" stroke="currentColor" strokeWidth="0.85" strokeOpacity="0.32" />
      <path
        d="M54 74C74 52 98 44 122 48C136 50 146 38 156 30"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeDasharray="3.5 3"
        strokeOpacity="0.72"
      />
      <circle cx="72" cy="59" r="8" fill="currentColor" fillOpacity="0.18" />
      <circle cx="72" cy="59" r="2.8" fill="currentColor" fillOpacity="0.88" />
      <circle cx="118" cy="48" r="11" fill="currentColor" fillOpacity="0.22" />
      <circle cx="118" cy="48" r="3.4" fill="currentColor" fillOpacity="0.98" />
      <circle cx="148" cy="36" r="7" fill="currentColor" fillOpacity="0.18" />
      <circle cx="148" cy="36" r="2.5" fill="currentColor" fillOpacity="0.8" />
    </svg>
  </span>
);

const TimelineMiniArt: React.FC = () => (
  <span className="xuanshi-ov-tool-art is-compact" aria-hidden="true">
    <svg className="size-full" viewBox="0 0 140 90" fill="none" aria-hidden="true">
      <path d="M16 62H128" stroke="currentColor" strokeWidth="1" strokeOpacity="0.44" />
      <rect x="26" y="42" width="6" height="20" rx="3" fill="currentColor" fillOpacity="0.32" />
      <rect x="44" y="30" width="6" height="32" rx="3" fill="currentColor" fillOpacity="0.48" />
      <rect x="62" y="18" width="6" height="44" rx="3" fill="currentColor" fillOpacity="0.74" />
      <rect x="80" y="36" width="6" height="26" rx="3" fill="currentColor" fillOpacity="0.44" />
      <rect x="98" y="26" width="6" height="36" rx="3" fill="currentColor" fillOpacity="0.58" />
      <rect x="116" y="40" width="6" height="22" rx="3" fill="currentColor" fillOpacity="0.36" />
    </svg>
  </span>
);

const MicroMiniArt: React.FC = () => (
  <span className="xuanshi-ov-tool-art is-compact" aria-hidden="true">
    <svg className="size-full" viewBox="0 0 140 90" fill="none" aria-hidden="true">
      <circle cx="88" cy="48" r="28" stroke="currentColor" strokeWidth="1" strokeDasharray="2 3" strokeOpacity="0.52" />
      <path d="M88 20V76M60 48H116" stroke="currentColor" strokeWidth="0.85" strokeOpacity="0.32" />
      <circle cx="88" cy="30" r="2.6" fill="currentColor" fillOpacity="0.76" />
      <circle cx="106" cy="48" r="3" fill="currentColor" fillOpacity="0.88" />
      <circle cx="74" cy="60" r="2.2" fill="currentColor" fillOpacity="0.62" />
      <circle cx="88" cy="48" r="3.4" fill="currentColor" fillOpacity="0.32" />
    </svg>
  </span>
);

const NetworkMiniArt: React.FC = () => (
  <span className="xuanshi-ov-tool-art is-compact" aria-hidden="true">
    <svg className="size-full" viewBox="0 0 140 90" fill="none" aria-hidden="true">
      <path d="M52 56L84 32L114 48L88 70L52 56ZM84 32L88 70" stroke="currentColor" strokeWidth="1" strokeOpacity="0.48" />
      <circle cx="52" cy="56" r="4" fill="currentColor" fillOpacity="0.68" />
      <circle cx="84" cy="32" r="5" fill="currentColor" fillOpacity="0.88" />
      <circle cx="114" cy="48" r="3.6" fill="currentColor" fillOpacity="0.64" />
      <circle cx="88" cy="70" r="4.2" fill="currentColor" fillOpacity="0.76" />
    </svg>
  </span>
);

export const XuanShiOverviewTools: React.FC<XuanShiOverviewToolsProps> = ({
  celestialCount,
  collection,
  onSetSubpage,
}) => {
  const toolCards: ToolSpec[] = [
    {
      key: "celestial",
      name: "星象大典",
      sub: celestialCount ? `${formatCount(celestialCount)} 条天象` : "历代天象实录",
      eyebrow: "二十四史天文志",
      featured: "celestial",
      icon: Sparkles,
    },
    {
      key: "map",
      name: "玄学地图",
      sub: "分野与地脉",
      eyebrow: "九州时空地理",
      featured: "map",
      icon: MapPin,
    },
    {
      key: "timeline",
      name: "朝代时间轴",
      sub: "三千年事件分布",
      eyebrow: "历代流变",
      icon: Clock3,
    },
    {
      key: "micro",
      name: "天象微年表",
      sub: "逐年逐旬观象",
      eyebrow: "年旬尺度",
      icon: CalendarDays,
    },
    {
      key: "persons",
      name: "人物关系图",
      sub: "史料共现网络",
      eyebrow: "师承交往",
      icon: Network,
    },
  ];

  return (
    <>
      <section className="xuanshi-ov-section" aria-label="图谱工具">
        <div className="xuanshi-ov-sec-head">
          <div className="xuanshi-ov-sec-title-wrap">
            <h2 className="xuanshi-ov-sec-title">图谱与年表</h2>
            <span className="xuanshi-ov-sec-sub">从天球星变、九州分野到三千年人物共现</span>
          </div>
        </div>
        <div className="xuanshi-ov-tool-bento">
          {toolCards.map((t) => {
            const Icon = t.icon;
            const isFeatured = Boolean(t.featured);
            return (
              <Button
                variant="ghost"
                motionPreset="none"
                type="button"
                data-slot="glass-card"
                className={`xy-ios-glass-card xuanshi-ov-tool-card xuanshi-action-card h-auto w-full flex-col items-stretch justify-between gap-3.5 rounded-[22px] border-[0.5px] border-[var(--xuanshi-card-border)] bg-[var(--xuanshi-card-bg)] text-left font-normal whitespace-normal text-xy-text hover:border-[var(--xuanshi-card-border-hover)] hover:bg-[var(--xuanshi-card-bg-hover)] hover:text-xy-text ${
                  isFeatured ? "is-featured px-[22px] pt-5 pb-[18px]" : "px-[18px] pt-[18px] pb-4"
                }`}
                key={t.key}
                onClick={() => onSetSubpage(t.key)}
              >
                {t.featured === "celestial" ? <CelestialMiniArt /> : null}
                {t.featured === "map" ? <MapMiniArt /> : null}
                {t.key === "timeline" ? <TimelineMiniArt /> : null}
                {t.key === "micro" ? <MicroMiniArt /> : null}
                {t.key === "persons" ? <NetworkMiniArt /> : null}
                <span className="xuanshi-ov-tool-top">
                  <span className={`xuanshi-ov-tool-ico${t.featured === "celestial" ? " is-gold" : ""}`} aria-hidden="true">
                    <Icon className="size-4" />
                  </span>
                  <span className="xuanshi-ov-tool-eyebrow">{t.eyebrow}</span>
                  <ArrowUpRight className="xuanshi-ov-tool-arrow" aria-hidden="true" />
                </span>
                <span className="xuanshi-ov-tool-body">
                  <span className="xuanshi-ov-tool-name">{t.name}</span>
                  <span className="xuanshi-ov-tool-sub">{t.sub}</span>
                </span>
              </Button>
            );
          })}
        </div>
      </section>

      <section className="xuanshi-ov-section" aria-label="馆藏统计">
        <div className="xuanshi-ov-sec-head">
          <div className="xuanshi-ov-sec-title-wrap">
            <h2 className="xuanshi-ov-sec-title">馆藏刻录</h2>
            <span className="xuanshi-ov-sec-sub">全库离线可检，每一条目均可溯源原文卷次</span>
          </div>
        </div>
        <div className="xuanshi-collection xuanshi-ov-collection">
          {collection.map((s) => {
            const inner = (
              <>
                <div className="xuanshi-coll-num">{formatCount(s.num)}</div>
                <div className="xuanshi-coll-label">
                  <span>{s.label}</span>
                  <span className="xuanshi-ov-coll-unit">{s.unit}</span>
                </div>
              </>
            );
            if (s.onClick) {
              return (
                <Button
                  key={s.label}
                  variant="ghost"
                  motionPreset="press"
                  type="button"
                  className="xuanshi-coll-cell xuanshi-ov-coll-btn h-auto w-full flex-col items-start justify-between rounded-none border-0 bg-[var(--xuanshi-coll-bg)] font-normal hover:border-transparent hover:bg-[color-mix(in_srgb,var(--xy-accent)_6%,var(--xuanshi-coll-bg))]"
                  onClick={s.onClick}
                >
                  {inner}
                </Button>
              );
            }
            return (
              <div className="xuanshi-coll-cell" key={s.label}>
                {inner}
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
};
