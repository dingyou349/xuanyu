import { useState } from "react";
import { ChevronDown, HelpCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { HexagramIcon } from "@/components/shared/HexagramIcon";
import { AlmanacCompassGrid } from "../../components/almanac";
import type { HuangliDayData } from "./lidianHuangliTypes";
import type { DayTongshuDeep } from "./lidianPersonalDay";

export interface LidianYearGuaView {
  name: string;
  guaCi?: string | null;
  desc?: string | null;
}

export interface LidianDeepAlmanacPanelProps {
  day: HuangliDayData;
  yearGua: LidianYearGuaView | null;
  deep: DayTongshuDeep;
  onInspectTerm: (termKey: string, categoryHint?: string) => void;
}

export function LidianDeepAlmanacPanel({
  day,
  yearGua,
  deep,
  onInspectTerm,
}: LidianDeepAlmanacPanelProps) {
  const [mobileGodsOpen, setMobileGodsOpen] = useState(false);
  const [mobileSpiritsOpen, setMobileSpiritsOpen] = useState(false);
  const [mobileTongshuOpen, setMobileTongshuOpen] = useState(false);
  const [guaOpen, setGuaOpen] = useState(false);

  const jishen = Array.isArray(day.jishen) ? day.jishen : [];
  const xiongsha = Array.isArray(day.xiongsha) ? day.xiongsha : [];
  const { donggong, wutu } = deep;

  const wutuTone = wutu?.isSun
    ? "上吉"
    : wutu?.isMoon
      ? "次吉"
      : wutu?.jx === "good"
        ? "吉"
        : "宜稳";

  return (
    <div className="xy-lidian-deep-stack">
      {/* 折叠组 1：五神方位 · 岁破三煞 · 奇门年卦 */}
      <aside
        className={`xy-lidian-gods-col${mobileGodsOpen ? " is-mobile-open" : ""}`}
        aria-label="神煞方位与奇门年卦"
      >
        <button
          type="button"
          className="xy-lidian-gods-mobile-toggle"
          aria-expanded={mobileGodsOpen}
          onClick={() => setMobileGodsOpen((v) => !v)}
        >
          <span className="font-display text-[13px] font-semibold text-xy-text">
            五神方位 · 岁破三煞{yearGua ? ` · ${yearGua.name}卦` : ""}
          </span>
          <span className="inline-flex items-center gap-1 text-[11.5px] text-xy-text-muted">
            <span>{mobileGodsOpen ? "收起" : "展开"}</span>
            <ChevronDown
              size={14}
              aria-hidden="true"
              className={`transition-transform duration-150${mobileGodsOpen ? " rotate-180" : ""}`}
            />
          </span>
        </button>

        <div className="xy-lidian-gods-content">
          <div className="xy-lidian-mini-heading">
            <span>五神方位</span>
            <span className="xy-telemetry-num text-[11px] text-xy-text-muted">
              日禄 {day.lu || "—"}
            </span>
          </div>
          <AlmanacCompassGrid
            entries={[
              { label: "喜神", value: day.positions?.xi },
              { label: "福神", value: day.positions?.fu },
              { label: "财神", value: day.positions?.cai },
              { label: "阳贵", value: day.positions?.yangGui },
              { label: "阴贵", value: day.positions?.yinGui },
              { label: "太岁", value: day.yearGods?.taisui?.dir },
            ]}
          />

          {day.yearGods && (
            <p className="xy-lidian-yeargods-note">
              岁破 {day.yearGods.suipo?.zhi}（{day.yearGods.suipo?.dir}）· 三煞 {day.yearGods.sansha?.ju || "—"}
            </p>
          )}

          {yearGua && (
            <div className="xy-lidian-yeargua-box">
              <Button
                variant="ghost"
                size="compact"
                type="button"
                className="xy-lidian-yeargua-trigger h-auto min-h-8 w-full justify-between rounded-(--xy-radius-codex) border-0 bg-transparent px-1.5 font-display text-[12.5px] font-medium text-xy-gold shadow-none hover:border-transparent hover:bg-xy-surface-sunken hover:text-xy-gold max-md:min-h-(--xy-touch)"
                aria-expanded={guaOpen}
                onClick={() => setGuaOpen((v) => !v)}
              >
                <span className="inline-flex items-center gap-1.5">
                  <HexagramIcon hexagram={yearGua.name} size={14} />
                  <span>奇门年卦 · {yearGua.name}</span>
                </span>
                <span className="inline-flex items-center gap-1 font-sans text-[11px] font-normal text-xy-text-muted">
                  <span>{guaOpen ? "收起" : "释义"}</span>
                  <ChevronDown
                    size={13}
                    aria-hidden="true"
                    className={`transition-transform duration-150${guaOpen ? " rotate-180" : ""}`}
                  />
                </span>
              </Button>
              {guaOpen && (
                <div className="xy-lidian-yeargua-detail">
                  {yearGua.guaCi && <p className="font-display text-xy-text">{yearGua.guaCi}</p>}
                  {yearGua.desc && <p className="text-xy-text-secondary">{yearGua.desc}</p>}
                </div>
              )}
            </div>
          )}
        </div>
      </aside>

      {/* 折叠组 2：吉神宜趋 · 凶神宜忌 */}
      {(jishen.length > 0 || xiongsha.length > 0) && (
        <aside
          className={`xy-lidian-deep-panel${mobileSpiritsOpen ? " is-mobile-open" : ""}`}
          aria-label="每日吉神宜趋与凶煞宜忌"
        >
          <button
            type="button"
            className="xy-lidian-gods-mobile-toggle"
            aria-expanded={mobileSpiritsOpen}
            onClick={() => setMobileSpiritsOpen((v) => !v)}
          >
            <span className="font-display text-[13px] font-semibold text-xy-text">
              吉神宜趋 · 凶神宜忌
              <span className="xy-telemetry-num ml-1.5 font-sans text-[11px] font-normal text-xy-text-muted">
                吉 {jishen.length} / 煞 {xiongsha.length}
              </span>
            </span>
            <span className="inline-flex items-center gap-1 text-[11.5px] text-xy-text-muted">
              <span>{mobileSpiritsOpen ? "收起" : "展开"}</span>
              <ChevronDown
                size={14}
                aria-hidden="true"
                className={`transition-transform duration-150${mobileSpiritsOpen ? " rotate-180" : ""}`}
              />
            </span>
          </button>

          <div className="xy-lidian-deep-panel-body">
            <div className="xy-lidian-mini-heading">
              <span>吉神宜趋 · 凶神宜忌</span>
              <span className="xy-telemetry-num text-[11px] text-xy-text-muted">
                吉 {jishen.length} · 煞 {xiongsha.length}
              </span>
            </div>
            <div className="xy-lidian-spirits-rows">
              <div className="xy-lidian-spirit-row">
                <span className="xy-lidian-spirit-label is-good">吉神</span>
                <div className="xy-lidian-spirit-chips">
                  {jishen.length > 0
                    ? jishen.map((name) => <span key={name} className="xy-lidian-spirit-chip is-good">{name}</span>)
                    : <span className="text-[12px] text-xy-text-muted">无特殊吉神</span>}
                </div>
              </div>
              <div className="xy-lidian-spirit-row">
                <span className="xy-lidian-spirit-label is-bad">凶煞</span>
                <div className="xy-lidian-spirit-chips">
                  {xiongsha.length > 0
                    ? xiongsha.map((name) => <span key={name} className="xy-lidian-spirit-chip is-bad">{name}</span>)
                    : <span className="text-[12px] text-xy-text-muted">无显著凶煞</span>}
                </div>
              </div>
            </div>
          </div>
        </aside>
      )}

      {/* 折叠组 3：董公择日 · 天元乌兔多派通书摘要 */}
      {(donggong || wutu) && (
        <aside
          className={`xy-lidian-deep-panel${mobileTongshuOpen ? " is-mobile-open" : ""}`}
          aria-label="董公择日与天元乌兔摘要"
        >
          <button
            type="button"
            className="xy-lidian-gods-mobile-toggle"
            aria-expanded={mobileTongshuOpen}
            onClick={() => setMobileTongshuOpen((v) => !v)}
          >
            <span className="font-display text-[13px] font-semibold text-xy-text">
              董公择日 · 天元乌兔
              {donggong?.sanxing ? ` · ${donggong.sanxing}` : wutu ? ` · ${wutu.star}` : ""}
            </span>
            <span className="inline-flex items-center gap-1 text-[11.5px] text-xy-text-muted">
              <span>{mobileTongshuOpen ? "收起" : "展开"}</span>
              <ChevronDown
                size={14}
                aria-hidden="true"
                className={`transition-transform duration-150${mobileTongshuOpen ? " rotate-180" : ""}`}
              />
            </span>
          </button>

          <div className="xy-lidian-deep-panel-body">
            <div className="xy-lidian-mini-heading">
              <span>多派通书摘要</span>
              <span className="text-[11px] text-xy-text-muted">点词条看白话</span>
            </div>

            {donggong && (
              <div className="xy-lidian-school-box">
                <div className="xy-lidian-school-head">
                  <button
                    type="button"
                    className="xy-lidian-term-help-btn"
                    onClick={() => onInspectTerm("董公择日")}
                  >
                    <span>董公择日 · {donggong.monthName}{donggong.jianchu}日</span>
                    <HelpCircle size={12} aria-hidden="true" />
                  </button>
                  <span
                    className={`xy-lidian-school-badge is-${donggong.verdict?.level || "neutral"}`}
                  >
                    {donggong.jinshen?.hit
                      ? `金神七煞（${donggong.jinshen.xiu}）`
                      : donggong.sanxing
                        ? `${donggong.sanxing}值日`
                        : donggong.verdict?.text || "按断语参酌"}
                  </span>
                </div>
                {donggong.text && (
                  <p className="xy-lidian-school-text">{donggong.text}</p>
                )}
              </div>
            )}

            {wutu && (
              <div className="xy-lidian-school-box">
                <div className="xy-lidian-school-head">
                  <button
                    type="button"
                    className="xy-lidian-term-help-btn"
                    onClick={() => onInspectTerm("天元乌兔")}
                  >
                    <span>天元乌兔九星</span>
                    <HelpCircle size={12} aria-hidden="true" />
                  </button>
                  <span className={`xy-lidian-school-badge is-${wutu.jx === "good" ? "good" : "bad"}`}>
                    {wutu.star}值日 · {wutuTone}
                  </span>
                </div>
                <p className="xy-lidian-school-text">
                  当日飞临第 {wutu.gong} 宫，{wutu.isSun
                    ? "太阳星值日为乌兔法上吉，利百事兴作。"
                    : wutu.isMoon
                      ? "太阴星值日为乌兔法次吉，温和顺遂。"
                      : wutu.jx === "good"
                        ? `${wutu.star}属五吉星之一，整体偏顺宜用。`
                        : `${wutu.star}值日偏宜稳守日常，大事可另择日月吉星日。`}
                </p>
              </div>
            )}
          </div>
        </aside>
      )}
    </div>
  );
}
