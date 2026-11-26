import { useMemo } from "react";
import { getRealtimeCosmicSnapshot } from "../../MobileDashboardPortal";
import { buildHuangliDay } from "../../platform/calendar/huangliDay.js";

export function TodayCard() {
  const snapshot = useMemo(() => getRealtimeCosmicSnapshot(), []);
  const almanac = useMemo(() => {
    const now = new Date();
    try {
      const day = buildHuangliDay(now.getFullYear(), now.getMonth() + 1, now.getDate(), 12) as any;
      if (!day?.lunar) return null;
      return {
        lunarText: day.lunar?.text || "未取数",
        dayGZ: day.lunar?.dayGZ || "",
        jianchu: day.jianchu?.name || "",
        tianshen: day.tianshen?.name || "",
        yi: (Array.isArray(day.yi) ? day.yi : []).slice(0, 3),
        ji: (Array.isArray(day.ji) ? day.ji : []).slice(0, 3),
      };
    } catch {
      return null;
    }
  }, []);

  return (
    <section className="xy-today" aria-label="今日历象">
      <div className="xy-today-head">
        <h2>今日历象</h2>
        <span>{almanac?.lunarText ?? "历象未取数"}</span>
      </div>
      <div className="xy-today-grid">
        <div className="xy-today-item">
          <small>干支 · 建除</small>
          <strong>{almanac ? `${almanac.dayGZ || "未取数"} · ${almanac.jianchu || "未取数"}` : "未取数"}</strong>
        </div>
        <div className="xy-today-item">
          <small>值神</small>
          <strong>{almanac?.tianshen || "未取数"}</strong>
        </div>
        <div className="xy-today-item">
          <small>宜</small>
          <strong>{almanac?.yi?.length ? almanac.yi.join(" · ") : "未取数"}</strong>
        </div>
        <div className="xy-today-item">
          <small>忌</small>
          <strong>{almanac?.ji?.length ? almanac.ji.join(" · ") : "未取数"}</strong>
        </div>
      </div>
      <div className="xy-today-item xy-today-sky">
        <small>日月星象</small>
        <strong>{snapshot.phaseName} · {snapshot.illumination}% · 日 {snapshot.sunSign} · 月 {snapshot.moonSign}</strong>
      </div>
    </section>
  );
}
