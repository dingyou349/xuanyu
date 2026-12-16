import { useEffect, useMemo, useState } from "react";
import { TechniqueGlyph } from "../../components/TechniqueGlyph";
import { Badge } from "../../components/ui/badge";
import { ZodiacIcon } from "../../components/shared/ZodiacIcon";
import { HexagramIcon } from "../../components/shared/HexagramIcon";
import { SolarTermIcon } from "../../components/shared/EasternSymbolIcon";
import { Icon } from "../../design/icons";
import { dispatchOracleAsk } from "../../ai/oracleBridge";
import { useArmillaryFocusSync } from "../../ai/observatoryBus";
import { formatTermMoment, type SolarTermDef } from "../../design/solarTerms";
import { useSolarTerm } from "../../design/useSolarTerm";
import { isSampleProfile, SAMPLE_PROFILE_TOOLTIP, type UserProfile } from "../../profile/profileManager";
import type { ThemeId } from "../../theme";
import { computeTrueSolarTime } from "../../utils/lunarSolarUtils";
import {
  ArmillaryDialSvg,
  termEclipticDeg,
  termFromDialAngle,
  termStartAngleDeg,
  type BranchPoint,
} from "./ArmillaryDialSvg";

export interface LiveArmillaryDialProps {
  activeProfile: UserProfile;
  theme: ThemeId;
  recent?: { name: string; label: string; date?: string } | null;
  onContinueRecent?: () => void;
  onOpenCommandPalette?: () => void;
  onSelectTechnique: (kind: string, menu?: string, subtab?: string) => void;
  onOpenProfile: () => void;
  onNavigatePage: (page: string) => void;
}

interface QuickInstrument {
  id: string;
  label: string;
  glyphKind: string;
  kind: string;
  menu: string;
}

/** 精选 6 项高频核心技法：桌面宽容器单行 6 列，窄容器与移动端自动收束为对称 3×2 网格。 */
const CORE_TECHNIQUE_DOCK: readonly QuickInstrument[] = [
  { id: "astro", label: "西洋占星", glyphKind: "astrology", kind: "astrology", menu: "astrochart" },
  { id: "bazi", label: "八字命盘", glyphKind: "bazi", kind: "bazi", menu: "bazi" },
  { id: "ziwei", label: "紫微斗数", glyphKind: "ziwei", kind: "ziwei", menu: "ziwei" },
  { id: "guolao", label: "七政四余", glyphKind: "qizhengkin", kind: "qizhengkin", menu: "guolao" },
  { id: "qimen", label: "奇门遁甲", glyphKind: "qimen", kind: "qimen", menu: "dunjia" },
  { id: "liuren", label: "大六壬", glyphKind: "liureng-gods", kind: "liureng-gods", menu: "liureng" },
];

function formatCoord(value: number | undefined, pos: string, neg: string): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  const dir = value >= 0 ? pos : neg;
  return `${Math.abs(value).toFixed(2)}°${dir}`;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function formatClock(now: Date): { hms: string; ymd: string } {
  return {
    hms: `${pad2(now.getHours())}:${pad2(now.getMinutes())}:${pad2(now.getSeconds())}`,
    ymd: `${now.getFullYear()}.${pad2(now.getMonth() + 1)}.${pad2(now.getDate())}`,
  };
}

/**
 * 浑天星历仪（LiveArmillaryDial）
 * --------------------------------------------------------------------------
 * Apple Watch Astronomy 精度与信息克制：
 * 1. 纯净圆心读数室：仅呈现黄经 λ · 节气大字 · 三候辟卦 · 精密时钟。
 * 2. 单行节气遥测条：消费当令色 --xy-term-* 徽章与「✦ 问天象」。
 * 3. 唯一权威档案胶囊：集中承接命主生辰、经纬坐标与真太阳时偏移。
 * 4. 精选 6 项核心技法 Liquid Glass Dock：消除 6+2 孤儿行与顶栏重复入口。
 */
export function LiveArmillaryDial({
  activeProfile,
  theme,
  recent,
  onContinueRecent,
  onSelectTechnique,
  onOpenProfile,
  onNavigatePage,
}: LiveArmillaryDialProps) {
  const solarTerm = useSolarTerm();
  const [now, setNow] = useState<Date>(() => new Date());
  const [hoveredTerm, setHoveredTerm] = useState<SolarTermDef | null>(null);
  const [hoveredCardinal, setHoveredCardinal] = useState<BranchPoint | null>(null);
  const [lockedTerm, setLockedTerm] = useState<SolarTermDef | null>(null);
  const [lockedCardinal, setLockedCardinal] = useState<BranchPoint | null>(null);
  const [scrubAngleDeg, setScrubAngleDeg] = useState<number | null>(null);
  const [lockedAngleDeg, setLockedAngleDeg] = useState<number | null>(null);

  const toggleTermLock = (term: SolarTermDef) => {
    setLockedCardinal(null);
    setHoveredCardinal(null);
    setScrubAngleDeg(null);
    setLockedTerm((prev) => {
      const next = prev?.name === term.name ? null : term;
      setLockedAngleDeg(next ? (termStartAngleDeg(next.index) + 7.5) % 360 : null);
      return next;
    });
  };

  const toggleCardinalLock = (pt: BranchPoint) => {
    if (!pt.isCardinal) return;
    setLockedTerm(null);
    setHoveredTerm(null);
    setScrubAngleDeg(null);
    setLockedAngleDeg(null);
    setLockedCardinal((prev) => (prev?.branch === pt.branch ? null : pt));
  };

  const clearInspectionLock = () => {
    setLockedTerm(null);
    setLockedCardinal(null);
    setScrubAngleDeg(null);
    setLockedAngleDeg(null);
  };

  const handleScrubStart = () => {
    setLockedCardinal(null);
    setHoveredCardinal(null);
    setHoveredTerm(null);
  };

  const handleScrubMove = (angleDeg: number) => {
    setScrubAngleDeg(angleDeg);
  };

  const handleScrubEnd = (finalAngleDeg: number) => {
    const snapped = termFromDialAngle(finalAngleDeg);
    setScrubAngleDeg(null);
    setLockedCardinal(null);
    setLockedTerm(snapped.term);
    setLockedAngleDeg(finalAngleDeg);
  };

  useEffect(() => {
    const tick = () => setNow(new Date());
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  const currentStartDeg = termStartAngleDeg(solarTerm.current.index);
  const liveNeedleAngleDeg = (currentStartDeg + solarTerm.progress * 15) % 360;
  const eclipticLongitudeDeg = ((solarTerm.current.index - 3 + solarTerm.progress) * 15 + 360) % 360;
  const scrubInfo = useMemo(
    () => (scrubAngleDeg !== null ? termFromDialAngle(scrubAngleDeg) : null),
    [scrubAngleDeg],
  );
  const lockedAngleInfo = useMemo(
    () => (lockedAngleDeg !== null && lockedTerm ? termFromDialAngle(lockedAngleDeg) : null),
    [lockedAngleDeg, lockedTerm],
  );
  const needleAngleDeg = scrubAngleDeg ?? (lockedTerm ? lockedAngleDeg ?? liveNeedleAngleDeg : liveNeedleAngleDeg);

  const trueSolar = useMemo(() => {
    if (typeof activeProfile.longitude !== "number" || !Number.isFinite(activeProfile.longitude)) {
      return null;
    }
    try {
      return computeTrueSolarTime(activeProfile.date, activeProfile.time, activeProfile.longitude);
    } catch {
      return null;
    }
  }, [activeProfile.date, activeProfile.time, activeProfile.longitude]);

  const clock = formatClock(now);
  const isSample = isSampleProfile(activeProfile);
  const activeTerm = scrubInfo?.term ?? hoveredTerm ?? lockedTerm;
  const activeCardinal = scrubInfo ? null : hoveredCardinal ?? lockedCardinal;
  const isLockedInspection = Boolean(lockedTerm || lockedCardinal);
  const displayTerm = activeTerm ?? solarTerm.current;
  const isInspectingOther = activeTerm !== null && (scrubInfo !== null || activeTerm.name !== solarTerm.current.name);
  const displayEclipticDeg = scrubInfo
    ? scrubInfo.eclipticDeg
    : !hoveredTerm && lockedAngleInfo && lockedAngleInfo.term.name === displayTerm.name
      ? lockedAngleInfo.eclipticDeg
      : isInspectingOther
        ? termEclipticDeg(displayTerm.index)
        : eclipticLongitudeDeg;
  const displayPentadText = scrubInfo
    ? `${scrubInfo.pentadLabel} · ${scrubInfo.term.pentads[scrubInfo.pentadIndex]}`
    : !hoveredTerm && lockedAngleInfo && lockedAngleInfo.term.name === displayTerm.name
      ? `${lockedAngleInfo.pentadLabel} · ${lockedAngleInfo.term.pentads[lockedAngleInfo.pentadIndex]}`
      : isInspectingOther
        ? `${displayTerm.month} · ${displayTerm.pentads[0]}`
        : `${solarTerm.pentad.label} · ${solarTerm.pentad.name}`;
  const hexagramBits = useMemo(() => displayTerm.lines.map((v) => (v ? 1 : 0)), [displayTerm.lines]);
  useArmillaryFocusSync({
    profileName: activeProfile.name,
    scrubInfo,
    lockedTerm,
    lockedCardinal,
    displayPentadText,
    displayEclipticDeg,
  });

  const telemetryBanner = useMemo(() => {
    if (activeCardinal) {
      return {
        badge: activeCardinal.branch,
        zodiacSign: activeCardinal.zodiacSign,
        primary: activeCardinal.cardinalTitle ?? `${activeCardinal.branch}位`,
        secondary: activeCardinal.cardinalDetail ?? "",
      };
    }
    if (activeTerm) {
      const startLam = termEclipticDeg(activeTerm.index);
      const endLam = (startLam + 15) % 360;
      return {
        badge: activeTerm.traditionalColor,
        primary: `${activeTerm.name} · ${activeTerm.month} · ${activeTerm.hexagram}卦 · λ ${startLam}°–${endLam}°`,
        secondary: `三候：${activeTerm.pentads.join(" / ")}`,
      };
    }
    const nextPart =
      !solarTerm.isPinned && !solarTerm.isFallback && solarTerm.nextAt
        ? `下交 ${solarTerm.next.name} ${formatTermMoment(solarTerm.nextAt)}`
        : solarTerm.isPinned
          ? "驻留品鉴"
          : `下候 ${solarTerm.next.name}`;
    return {
      badge: solarTerm.current.traditionalColor,
      primary: solarTerm.current.motto,
      secondary: `第 ${solarTerm.dayInto}/${solarTerm.spanDays} 日 · ${nextPart}`,
    };
  }, [activeCardinal, activeTerm, solarTerm]);

  return (
    <div className="xy-armillary-stage" data-theme-id={theme}>
      {/* 1. 浑天星历仪主盘面 */}
      <div className="xy-armillary-dial-shell">
        <ArmillaryDialSvg
          solarTerm={solarTerm}
          eclipticLongitudeDeg={displayEclipticDeg}
          needleAngleDeg={needleAngleDeg}
          isScrubbing={scrubAngleDeg !== null}
          hoveredTerm={scrubInfo?.term ?? hoveredTerm}
          lockedTerm={lockedTerm}
          hoveredCardinal={hoveredCardinal}
          lockedCardinal={lockedCardinal}
          onToggleTermLock={toggleTermLock}
          onHoverTerm={setHoveredTerm}
          onToggleCardinalLock={toggleCardinalLock}
          onHoverCardinal={setHoveredCardinal}
          onClearLock={clearInspectionLock}
          onScrubStart={handleScrubStart}
          onScrubMove={handleScrubMove}
          onScrubEnd={handleScrubEnd}
        />

        {/* 纯净中央天文读数室（仅保留黄经 · 节气 · 三候辟卦 · 精密时钟） */}
        <div className="xy-armillary-center" aria-live="polite">
          <div className="xy-armillary-center-kicker">
            <SolarTermIcon term={displayTerm.name} size={14} tone="season" />
            <span className="xy-telemetry-num xy-telemetry-num--tracked">
              {`λ ${displayEclipticDeg.toFixed(1)}°`}
            </span>
            <span className="xy-armillary-sep" aria-hidden="true">·</span>
            <span>{displayTerm.traditionalColor}</span>
          </div>

          <h2 className="xy-armillary-term-name">{displayTerm.name}</h2>

          <div className="xy-armillary-pentad-row">
            <span className="xy-armillary-pentad-text">{displayPentadText}</span>
            <span
              className="xy-armillary-hexagram"
              title={`${displayTerm.month} · ${displayTerm.hexagram}卦`}
              aria-label={`${displayTerm.hexagram}卦`}
            >
              <HexagramIcon
                bits={hexagramBits}
                size={15}
                className="xy-armillary-yao-stack"
              />
              <span className="xy-armillary-hex-label">{displayTerm.hexagram}</span>
            </span>
          </div>

          <hr className="xy-vernier-divider xy-vernier-divider--subtle xy-armillary-center-rule" />

          <div className="xy-armillary-clock-block">
            <time className="xy-armillary-clock xy-telemetry-num" dateTime={now.toISOString()}>
              {clock.hms}
            </time>
            <span className="xy-armillary-date xy-telemetry-num">{clock.ymd}</span>
          </div>
        </div>
      </div>

      {/* 2. 单行时令遥测条（当令色徽章 + ✦ 问天象） */}
      <div className="xy-armillary-telemetry-line" role="status" aria-live="polite">
        <span className="xy-term-badge inline-flex items-center gap-1">
          <span>{telemetryBanner.badge}</span>
          {"zodiacSign" in telemetryBanner && telemetryBanner.zodiacSign ? (
            <ZodiacIcon sign={telemetryBanner.zodiacSign} size={12} />
          ) : null}
        </span>
        <span className="xy-armillary-telemetry-primary">{telemetryBanner.primary}</span>
        {telemetryBanner.secondary ? (
          <span className="xy-armillary-telemetry-secondary xy-telemetry-num">{telemetryBanner.secondary}</span>
        ) : null}
        <button
          type="button"
          className="xy-ask-phenomenon-btn"
          title="结合当前节气天象向灵枢问策"
          onClick={() => {
            dispatchOracleAsk({
              label: `${displayTerm.name} · ${displayPentadText} · λ${displayEclipticDeg.toFixed(1)}°`,
              prompt: `当前观象聚焦于${displayTerm.name}（${displayPentadText}，${displayTerm.hexagram}卦当令，太阳黄经 ${displayEclipticDeg.toFixed(1)}°）。请结合「${activeProfile.name}」的命盘坐标，为我解读此时令气机对我近期事业、心境与行动节奏的具体启示。`,
              technique: "astrology",
              anchor: displayTerm.name,
            });
          }}
        >
          ✦ 问天象
        </button>
        {isLockedInspection ? (
          <>
            <button
              type="button"
              className="xy-obs-focus-btn"
              title="前往历典查看节气与通书"
              onClick={() => onNavigatePage("lidian")}
            >
              历典 ↗
            </button>
            <button
              type="button"
              className="xy-obs-focus-btn"
              title="点击解除当前节气或方位锁定"
              onClick={clearInspectionLock}
            >
              解锁
            </button>
          </>
        ) : null}
      </div>

      {/* 3. 唯一权威生辰档案胶囊 + 最近研习继续 */}
      <div className="xy-armillary-profile-bar">
        <button
          type="button"
          className="xy-armillary-profile-chip"
          data-liquid-glass="pill"
          onClick={onOpenProfile}
          title={isSample ? SAMPLE_PROFILE_TOOLTIP : "点击切换或新建生辰档案"}
          aria-label={isSample ? `${SAMPLE_PROFILE_TOOLTIP}，当前 ${activeProfile.name}` : `切换命盘档案，当前 ${activeProfile.name}`}
        >
          <span className="xy-armillary-profile-avatar" aria-hidden="true">
            <Icon name="user" size={14} />
          </span>
          <span className="xy-armillary-profile-name">{activeProfile.name}</span>
          {isSample ? (
            <Badge variant="warning" size="xs" title={SAMPLE_PROFILE_TOOLTIP}>
              示例
            </Badge>
          ) : null}
          <span className="xy-armillary-profile-meta xy-telemetry-num">
            <span>{activeProfile.date} {(activeProfile.time || "").slice(0, 5)}</span>
            <span className="xy-armillary-dot-sep" aria-hidden="true">·</span>
            <span className="xy-armillary-center-coord-pair">
              {activeProfile.cityName ? <span>{activeProfile.cityName}</span> : null}
              <span>{formatCoord(activeProfile.longitude, "E", "W")}</span>
              <span>{formatCoord(activeProfile.latitude, "N", "S")}</span>
            </span>
            {trueSolar ? (
              <span className="xy-armillary-true-solar-wrap">
                <span className="xy-armillary-dot-sep" aria-hidden="true">·</span>
                <span className="xy-armillary-true-solar">
                  真太阳时 {trueSolar.trueSolarTimeStr.slice(0, 5)} ({trueSolar.formattedOffset})
                </span>
              </span>
            ) : null}
          </span>
          <Icon name="down" size={12} className="xy-armillary-profile-caret" />
        </button>

        {recent && onContinueRecent ? (
          <button
            type="button"
            className="xy-armillary-recent-pill"
            data-liquid-glass="pill"
            onClick={onContinueRecent}
            title={`继续研习：${recent.label} · ${recent.name}`}
          >
            <span className="xy-armillary-recent-dot" aria-hidden="true" />
            <span className="xy-armillary-recent-kicker">继续</span>
            <span className="xy-armillary-recent-label">{recent.label}</span>
            <span className="xy-armillary-recent-name">{recent.name}</span>
            <Icon name="chevron" size={12} />
          </button>
        ) : null}
      </div>

      {/* 4. 精选 6 技法浮动 Liquid Glass Dock */}
      <nav className="xy-armillary-launch-bar" data-liquid-glass="floating" aria-label="核心排盘技法">
        {CORE_TECHNIQUE_DOCK.map((item) => (
          <button
            key={item.id}
            type="button"
            className="xy-armillary-launch-btn"
            onClick={() => onSelectTechnique(item.kind, item.menu)}
          >
            <span className="xy-armillary-launch-glyph" aria-hidden="true">
              <TechniqueGlyph
                kind={item.glyphKind}
                theme={theme}
                size={16}
                style={{ color: "var(--xy-obs-glyph, var(--xy-text-secondary))" }}
              />
            </span>
            <span className="xy-armillary-launch-label">{item.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
