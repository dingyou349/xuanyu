import { useState, type ReactNode, type Ref } from "react";
import { ChevronDown } from "lucide-react";
import type { buildHuangliDay } from "../../platform/calendar/huangliDay.js";
import { MoonPhaseIcon } from "../../components/shared/MoonPhaseIcon";
import { ChineseZodiacIcon, LunarMansionIcon } from "../../components/shared/EasternSymbolIcon";
import {
  AlmanacCompassGrid,
  AlmanacHoursRibbon,
  AlmanacPillarsBar,
  AlmanacYiJiBlock,
  type AlmanacHourItem,
} from "../../components/almanac";
import { hourToShichenIndex, shichenRangeToHour } from "../../pages/lidian/lidianData";
import { AlmanacHoursTable } from "./AlmanacHoursTable";
import "./calendar-p4.css";
import "./calendar-p4-hours.css";
import "./calendar-p4-rizi.css";
import "./calendar-p4-mobile.css";

type AlmanacDay = ReturnType<typeof buildHuangliDay>;

function localTodayYmd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function AlmanacDaySummary({
  day,
  hour,
  ref,
  children,
}: {
  day: AlmanacDay;
  hour?: number;
  ref?: Ref<HTMLElement>;
  children?: ReactNode;
}) {
  const [mobileLoreOpen, setMobileLoreOpen] = useState(false);
  const { lunar } = day;
  const showDistinctTianshen = Boolean(
    day.tianshen?.name && day.tianshen.name !== day.huanghei?.shen,
  );
  const hoursList: AlmanacHourItem[] = Array.isArray(day.times)
    ? (day.times as AlmanacHourItem[]).slice(0, 12)
    : [];
  const activeHourIdx = typeof hour === "number" ? hourToShichenIndex(hour) : hourToShichenIndex(12);
  const activeHour = hoursList[activeHourIdx] ?? hoursList[0] ?? null;

  return (
    <section className="calendar-p4-day" aria-label="当日日课" ref={ref} tabIndex={ref ? -1 : undefined}>
      <div className="calendar-p4-day-head">
        <div className="calendar-p4-day-title-row">
          <strong className="xy-telemetry-num">{day.solar.ymd} · 星期{day.solar.week}</strong>
          <div className="calendar-p4-day-tags">
            {lunar.jieqi ? (
              <span className="calendar-p4-day-tag is-jieqi">
                {lunar.jieqi} {lunar.jieqiTime ? lunar.jieqiTime.slice(11, 16) : ""}
              </span>
            ) : null}
            {day.solar.festivals?.length ? (
              <span className="calendar-p4-day-tag is-festival">{day.solar.festivals.join("、")}</span>
            ) : null}
          </div>
        </div>
        <span className="calendar-p4-day-lunar">
          {lunar.text}（{lunar.yearGZ}年 {lunar.monthGZ}月 {lunar.dayGZ}日 ·{" "}
          <ChineseZodiacIcon animal={lunar.shengxiao} size={13} style={{ marginRight: 2 }} />
          属{lunar.shengxiao}）
        </span>
      </div>

      <AlmanacPillarsBar
        compact
        className="calendar-p4-day-pillars"
        pillars={[
          { label: "年柱", value: lunar.yearGZ },
          { label: "月柱", value: lunar.monthGZ },
          { label: "日柱", value: lunar.dayGZ, primary: true },
          {
            label: activeHour ? `${activeHour.ganzhi.slice(-1)}时` : "时柱",
            value: activeHour?.ganzhi || "—",
          },
        ]}
      />

      <dl className="calendar-p4-chips">
        <div>
          <dt>建除</dt>
          <dd className={day.jianchu?.jx === "good" ? "is-good" : day.jianchu?.jx === "bad" ? "is-bad" : undefined}>
            <strong>{day.jianchu?.name}</strong>（{day.jianchu?.jx === "good" ? "吉" : "凶"}）
          </dd>
        </div>
        <div>
          <dt>黄黑道</dt>
          <dd className={day.huanghei?.jx === "good" ? "is-good" : day.huanghei?.jx === "bad" ? "is-bad" : undefined}>
            {day.huanghei?.dao} · {day.huanghei?.shen}（{day.huanghei?.jx === "good" ? "吉" : "凶"}）
          </dd>
        </div>
        <div>
          <dt>星宿</dt>
          <dd className="inline-flex items-center gap-1">
            <LunarMansionIcon mansion={day.xiu?.name} size={14} tone="wuxing" />
            <span>{day.xiu?.name}宿（{day.xiu?.xiang} · {day.xiu?.luck}）</span>
          </dd>
        </div>
        <div>
          <dt>冲煞</dt>
          <dd className="text-xy-seal">冲{day.chong?.desc} 煞{day.chong?.sha}</dd>
        </div>
        <div>
          <dt>六曜 / 月相</dt>
          <dd className="inline-flex items-center gap-1">
            <span>{day.liuyao || "—"}</span>
            {day.yuexiang ? (
              <>
                <span>·</span>
                <MoonPhaseIcon phase={day.yuexiang} size={13} />
                <span>{day.yuexiang}</span>
              </>
            ) : null}
          </dd>
        </div>
        {day.nineStar?.name ? (
          <div>
            <dt>日九星</dt>
            <dd>{day.nineStar.name}</dd>
          </div>
        ) : null}
        {showDistinctTianshen ? (
          <div>
            <dt>值神</dt>
            <dd>{day.tianshen.name}（{day.tianshen.type}·{day.tianshen.luck}）</dd>
          </div>
        ) : null}
      </dl>

      <section aria-label="宜忌" className="calendar-p4-section">
        <div className="calendar-p4-section-title">宜忌</div>
        <AlmanacYiJiBlock
          limit={10}
          rows={[
            { kind: "good", badge: "宜", items: day.yi, emptyText: "诸事温和" },
            { kind: "bad", badge: "忌", items: day.ji, emptyText: "余事勿取" },
          ]}
        />
      </section>

      <section
        aria-label="神煞方位"
        className={`calendar-p4-section calendar-p4-lore-section${mobileLoreOpen ? " is-mobile-open" : ""}`}
      >
        <div className="calendar-p4-section-head">
          <div className="calendar-p4-section-title">神煞方位</div>
          <button
            type="button"
            className="calendar-p4-mobile-disclosure"
            aria-expanded={mobileLoreOpen}
            onClick={() => setMobileLoreOpen((prev) => !prev)}
          >
            <span>{mobileLoreOpen ? "收起详情" : "展开方位与历注"}</span>
            <ChevronDown
              size={14}
              aria-hidden="true"
              className={`transition-transform duration-150${mobileLoreOpen ? " rotate-180" : ""}`}
            />
          </button>
        </div>
        <div className="calendar-p4-lore-body">
          <AlmanacCompassGrid
            entries={[
              { label: "喜神", value: day.positions?.xi },
              { label: "福神", value: day.positions?.fu },
              { label: "财神", value: day.positions?.cai },
              { label: "阳贵", value: day.positions?.yangGui },
              { label: "阴贵", value: day.positions?.yinGui },
              { label: "纳音", value: day.nayin },
            ]}
            facts={[
              {
                label: "彭祖百忌",
                value: day.pengzu ? `${day.pengzu.gan}；${day.pengzu.zhi}` : undefined,
              },
              { label: "胎神", value: day.tai || "—" },
              { label: "日禄", value: day.lu || "—" },
              { label: "物候", value: day.hou || undefined },
            ]}
          />
          {children}
        </div>
      </section>
    </section>
  );
}

export function AlmanacDayGods({ day }: { day: AlmanacDay }) {
  return (
    <section aria-label="吉神凶煞" className="calendar-p4-section calendar-day-gods">
      <div className="calendar-p4-section-title">吉神凶煞</div>
      <AlmanacYiJiBlock
        limit={10}
        rows={[
          { kind: "good", badge: "吉神", items: day.jishen, emptyText: "无" },
          { kind: "bad", badge: "凶煞", items: day.xiongsha, emptyText: "无" },
        ]}
      />
      {day.yearGods && (
        <p className="calendar-p4-note">
          年神：太岁 {day.yearGods.yearGanZhi}（{day.yearGods.taisui?.dir}）· 岁破 {day.yearGods.suipo?.zhi}（{day.yearGods.suipo?.dir}）· 三煞 {day.yearGods.sansha?.ju || ""}
        </p>
      )}
    </section>
  );
}

export function AlmanacDayHours({
  day,
  hour,
  onSelectHour,
  ref,
  children,
}: {
  day: AlmanacDay;
  hour?: number;
  onSelectHour?: (hour: number) => void;
  ref?: Ref<HTMLElement>;
  children?: ReactNode;
}) {
  const [tableOpenOnMobile, setTableOpenOnMobile] = useState(false);
  const hoursList: AlmanacHourItem[] = Array.isArray(day.times)
    ? (day.times as AlmanacHourItem[]).slice(0, 12)
    : [];
  const selectedIdx = typeof hour === "number" ? hourToShichenIndex(hour) : hourToShichenIndex(12);
  const now = new Date();
  const isViewingToday = day.solar?.ymd === localTodayYmd();
  const currentShichenIdx = hourToShichenIndex(now.getHours());

  return (
    <section
      className={`calendar-p4-side${tableOpenOnMobile ? " is-mobile-table-open" : ""}`}
      aria-label="时辰吉凶"
      ref={ref}
      tabIndex={ref ? -1 : undefined}
    >
      <div className="calendar-p4-section-head">
        <h4 className="calendar-p4-section-title">时辰吉凶</h4>
        <button
          type="button"
          className="calendar-p4-mobile-disclosure"
          aria-expanded={tableOpenOnMobile}
          onClick={() => setTableOpenOnMobile((prev) => !prev)}
        >
          <span>{tableOpenOnMobile ? "收起详表" : "展开完整详表"}</span>
          <ChevronDown
            size={14}
            aria-hidden="true"
            className={`transition-transform duration-150${tableOpenOnMobile ? " rotate-180" : ""}`}
          />
        </button>
      </div>

      {hoursList.length > 0 && (
        <AlmanacHoursRibbon
          hoursList={hoursList}
          selectedShichenIdx={selectedIdx}
          currentShichenIdx={currentShichenIdx}
          isViewingToday={isViewingToday}
          showHeading={false}
          className="calendar-p4-hours-ribbon"
          onSelectShichen={(idx) => {
            const item = hoursList[idx];
            if (item && onSelectHour) {
              onSelectHour(shichenRangeToHour(item.range));
            }
          }}
        />
      )}

      <div className="calendar-p4-hours-table-wrap">
        <AlmanacHoursTable day={day} selectedHour={hour} onSelectHour={onSelectHour} />
      </div>
      {children}
    </section>
  );
}
