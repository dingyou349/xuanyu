import { Button as ShadcnButton } from "@/components/ui/button";
import { MoonPhaseIcon } from "../components/shared/MoonPhaseIcon";
import { TechniqueGlyph, type ThemeType } from "../components/TechniqueGlyph";
import type { CosmicSnapshot, TodayAlmanacSummary } from "./cosmicSnapshot";

interface PortalDualWidgetsProps {
  todayAlmanac: TodayAlmanacSummary | null;
  cosmicSnapshot: CosmicSnapshot;
  theme: ThemeType | string;
  onSelectTechnique: (chosenKind: string) => void;
}

export function PortalDualWidgets({
  todayAlmanac,
  cosmicSnapshot,
  theme,
  onSelectTechnique,
}: PortalDualWidgetsProps) {
  return (
    <>
      {/* 2. 双卡片专区: 今日黄历 + 每日塔罗 */}
      <section className="mobile-portal-dual-widgets">
        <div className="portal-index-card">
          <div className="portal-index-card-header">
            <strong className="portal-index-title">今日黄历</strong>
            <span
              className="portal-index-stars"
              aria-label={
                todayAlmanac
                  ? `建除${todayAlmanac.jianchu}·值神${todayAlmanac.tianshen}`
                  : "当日黄历不可用"
              }
            >
              {todayAlmanac
                ? `${todayAlmanac.jianchu} · ${todayAlmanac.tianshen}${todayAlmanac.tianshenLuck ? `(${todayAlmanac.tianshenLuck})` : ""}`
                : "暂不可用"}
            </span>
          </div>
          <div className="portal-index-meters-list">
            {todayAlmanac ? (
              <>
                <div className="index-meter-row">
                  <span className="meter-label">农历</span>
                  <span className="meter-value">{todayAlmanac.lunarText}</span>
                </div>
                <div className="index-meter-row">
                  <span className="meter-label">干支</span>
                  <span className="meter-value">
                    {todayAlmanac.dayGZ}
                    {todayAlmanac.chong ? ` · 冲${todayAlmanac.chong}` : ""}
                  </span>
                </div>
                <div className="index-meter-row">
                  <span className="meter-label">宜</span>
                  <span className="meter-value">{todayAlmanac.yi.join(" · ") || "—"}</span>
                </div>
                <div className="index-meter-row">
                  <span className="meter-label">忌</span>
                  <span className="meter-value">{todayAlmanac.ji.join(" · ") || "—"}</span>
                </div>
              </>
            ) : (
              <div className="index-meter-row">
                <span className="meter-value">黄历数据暂不可用</span>
              </div>
            )}
          </div>
          <div
            className="portal-index-card-footer"
            role="button"
            tabIndex={0}
            onClick={() => onSelectTechnique("nongli")}
            style={{ cursor: "pointer" }}
          >
            <span className="index-footer-more">查看黄历与节气 ❯</span>
          </div>
        </div>

        {/* 右卡: 每日塔罗 */}
        <div className="portal-tarot-card">
          <span className="portal-tarot-card-title">每日塔罗</span>
          <div
            className="portal-tarot-art-plate"
            onClick={() => onSelectTechnique("tarot")}
            role="button"
            tabIndex={0}
            title="点击抽取每日灵感塔罗牌"
          >
            <div className="tarot-art-frame">
              <TechniqueGlyph kind="tarot" theme={theme} size={34} className="tarot-card-seal" />
              <span className="tarot-card-orb" aria-hidden="true">✦</span>
            </div>
          </div>
          <ShadcnButton
            variant="outline"
            size="compact"
            type="button"
            className="portal-tarot-action-btn"
            onClick={() => onSelectTechnique("tarot")}
            title="开启神秘学塔罗时流全景牌阵"
          >
            查看详情
          </ShadcnButton>
        </div>
      </section>

      {/* 3. 今日宇宙共时与天象看板 */}
      <div className="mobile-portal-banner cosmic-resonance-banner">
        <div className="portal-banner-content">
          <div className="cosmic-resonance-tag-row">
            <span className="cosmic-badge">实时天象</span>
            <span className="cosmic-phase-pill">
              <MoonPhaseIcon elongation={cosmicSnapshot.elongation} size={13} style={{ marginRight: 5 }} />
              {cosmicSnapshot.phaseName}（{cosmicSnapshot.illumination}%）
            </span>
          </div>
          <h4>
            日 {cosmicSnapshot.sunSign} · 月 {cosmicSnapshot.moonSign}
          </h4>
        </div>
        <ShadcnButton
          variant="pill"
          size="compact"
          type="button"
          className="cosmic-now-observe-btn"
          onClick={() => onSelectTechnique("astrology")}
          title="以当前此时此刻排盘观测天象"
        >
          <span>观测当下 ↗</span>
        </ShadcnButton>
      </div>
    </>
  );
}
