import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, Compass, Sparkles } from "lucide-react";
import { bodyName } from "../planetariumFormatters";
import type { CelestialItem, PlanetariumFields, PlanetariumSceneData } from "../planetariumTypes";

export interface GuidedTourTarget {
  id: string;
  label: string;
  badge: string;
  summary: string;
  body: CelestialItem;
}

const ZODIAC_RANGES: ReadonlyArray<{ name: string; startMonth: number; startDay: number; lon: number }> = [
  { name: "白羊座", startMonth: 3, startDay: 21, lon: 15 },
  { name: "金牛座", startMonth: 4, startDay: 20, lon: 45 },
  { name: "双子座", startMonth: 5, startDay: 21, lon: 75 },
  { name: "巨蟹座", startMonth: 6, startDay: 22, lon: 105 },
  { name: "狮子座", startMonth: 7, startDay: 23, lon: 135 },
  { name: "处女座", startMonth: 8, startDay: 23, lon: 165 },
  { name: "天秤座", startMonth: 9, startDay: 23, lon: 195 },
  { name: "天蝎座", startMonth: 10, startDay: 24, lon: 225 },
  { name: "射手座", startMonth: 11, startDay: 23, lon: 255 },
  { name: "摩羯座", startMonth: 12, startDay: 22, lon: 285 },
  { name: "水瓶座", startMonth: 1, startDay: 20, lon: 315 },
  { name: "双鱼座", startMonth: 2, startDay: 19, lon: 345 },
];

function natalSunSignFromFields(fields: PlanetariumFields | undefined): { name: string; lon: number } | null {
  const raw = fields?.date?.value;
  let month = 0;
  let day = 0;
  if (typeof raw === "string") {
    const m = raw.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) {
      month = Number(m[2]);
      day = Number(m[3]);
    }
  } else if (raw && typeof raw === "object") {
    month = Number(raw.month);
    day = Number(raw.date);
  }
  if (!month || !day) return null;
  const md = month * 100 + day;
  if (md >= 321 && md <= 419) return ZODIAC_RANGES[0];
  if (md >= 420 && md <= 520) return ZODIAC_RANGES[1];
  if (md >= 521 && md <= 621) return ZODIAC_RANGES[2];
  if (md >= 622 && md <= 722) return ZODIAC_RANGES[3];
  if (md >= 723 && md <= 822) return ZODIAC_RANGES[4];
  if (md >= 823 && md <= 922) return ZODIAC_RANGES[5];
  if (md >= 923 && md <= 1023) return ZODIAC_RANGES[6];
  if (md >= 1024 && md <= 1122) return ZODIAC_RANGES[7];
  if (md >= 1123 && md <= 1221) return ZODIAC_RANGES[8];
  if (md >= 1222 || md <= 119) return ZODIAC_RANGES[9];
  if (md >= 120 && md <= 218) return ZODIAC_RANGES[10];
  return ZODIAC_RANGES[11];
}

function horizonHint(item: CelestialItem): string {
  const alt = Number(item.altitudeAppa ?? item.altitudeTrue);
  if (!Number.isFinite(alt)) return "天球实时定位";
  return alt >= 0 ? `地平线上 ${Math.round(alt)}°` : `地平线下 ${Math.abs(Math.round(alt))}°`;
}

function signHint(item: CelestialItem): string {
  const sign = item.zodiacSign || item.sign || "";
  const su = item.su28 ? ` · ${item.su28}` : "";
  return sign ? `${sign}${su}` : su.replace(/^ · /, "");
}

export function buildGuidedTourTargets(
  data: PlanetariumSceneData | null | undefined,
  fields?: PlanetariumFields,
): GuidedTourTarget[] {
  const bodies = Array.isArray(data?.bodies) ? data.bodies : [];
  const targets: GuidedTourTarget[] = [];

  const findBody = (pattern: RegExp) =>
    bodies.find((b) => pattern.test(String(b.id || "")) || pattern.test(bodyName(b)));

  const sun = findBody(/^(sun|太阳|日)$/i);
  if (sun) {
    targets.push({
      id: "tour-sun",
      label: "太阳",
      badge: horizonHint(sun),
      summary: `当前太阳位于${signHint(sun) || "黄道中段"}，${horizonHint(sun)}，是此刻昼夜气象与黄道节令的核心坐标。`,
      body: sun,
    });
  }

  const moon = findBody(/^(moon|月亮|月|太阴)$/i);
  if (moon) {
    const phase = data?.sky?.moonPhase?.phaseName || data?.sky?.moonPhase?.name || "";
    targets.push({
      id: "tour-moon",
      label: "月亮",
      badge: phase || horizonHint(moon),
      summary: `月亮行经${signHint(moon) || "当下星区"}${phase ? `，月相呈「${phase}」` : ""}，${horizonHint(moon)}。`,
      body: moon,
    });
  }

  const majorPlanets = bodies.filter((b) =>
    /^(jupiter|saturn|venus|mars|木星|土星|金星|火星)$/i.test(String(b.id || "")) ||
    /^(木星|土星|金星|火星)$/.test(bodyName(b)),
  );
  const featuredPlanet =
    majorPlanets.find((b) => Number(b.altitudeAppa ?? b.altitudeTrue ?? -99) > 5) ?? majorPlanets[0];
  if (featuredPlanet) {
    const pname = bodyName(featuredPlanet);
    const retro = typeof featuredPlanet.lonspeed === "number" && featuredPlanet.lonspeed < 0 ? "（逆行中）" : "";
    targets.push({
      id: `tour-planet-${featuredPlanet.id || pname}`,
      label: pname,
      badge: retro ? "逆行" : horizonHint(featuredPlanet),
      summary: `${pname}${retro}落于${signHint(featuredPlanet) || "黄道星野"}，${horizonHint(featuredPlanet)}，适合观察行运能量走向。`,
      body: featuredPlanet,
    });
  }

  const su28 = Array.isArray(data?.traditions?.su28) ? data.traditions.su28 : [];
  if (su28.length > 0) {
    const activeSu =
      (sun?.su28 ? su28.find((item) => bodyName(item).includes(String(sun.su28).slice(0, 1))) : undefined) ??
      su28.find((item) => Number(item.altitudeAppa ?? item.altitudeTrue ?? -99) > 0) ??
      su28[0];
    if (activeSu) {
      const suLabel = bodyName(activeSu);
      targets.push({
        id: `tour-su28-${activeSu.id || suLabel}`,
        label: suLabel.endsWith("宿") ? suLabel : `${suLabel}宿`,
        badge: "二十八宿",
        summary: `古天星二十八宿「${suLabel}」，${horizonHint(activeSu)}，可对照中式星官与黄道宿度方位。`,
        body: activeSu,
      });
    }
  }

  const natalSign = natalSunSignFromFields(fields);
  if (natalSign) {
    const zodiacItem = data?.overlays?.zodiac?.find((z) => String(z.label || "").includes(natalSign.name.slice(0, 2)));
    const firstPoint = zodiacItem?.points?.[Math.floor((zodiacItem.points.length || 1) / 2)];
    const targetBody: CelestialItem = firstPoint
      ? {
          id: `natal-sign-${natalSign.name}`,
          name: `本命太阳 · ${natalSign.name}`,
          displayName: `本命太阳 · ${natalSign.name}`,
          zodiacSign: natalSign.name,
          ra: firstPoint.ra,
          decl: firstPoint.decl,
          lon: firstPoint.lon ?? natalSign.lon,
          lat: firstPoint.lat ?? 0,
        }
      : {
          ...(sun ?? {}),
          id: `natal-sign-${natalSign.name}`,
          name: `本命太阳 · ${natalSign.name}`,
          displayName: `本命太阳 · ${natalSign.name}`,
          zodiacSign: natalSign.name,
          lon: natalSign.lon,
          lat: 0,
        };
    targets.push({
      id: "tour-natal-sun",
      label: `本命${natalSign.name}`,
      badge: "本命星区",
      summary: `你的本命太阳星座为「${natalSign.name}」，点击可飞镜定位该黄道星区在当下天球中的方位。`,
      body: targetBody,
    });
  }

  return targets.slice(0, 5);
}

export interface PlanetariumGuidedTourBarProps {
  data: PlanetariumSceneData | null | undefined;
  fields?: PlanetariumFields;
  selectedName?: string;
  onSelectTarget: (target: GuidedTourTarget) => void;
  onAskAboutSelected: () => void;
}

/**
 * Stellarium Web style collapsible "今晚天象导览" strip for effortless 1-click fly-to discovery.
 */
export function PlanetariumGuidedTourBar({
  data,
  fields,
  selectedName,
  onSelectTarget,
  onAskAboutSelected,
}: PlanetariumGuidedTourBarProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const targets = useMemo(() => buildGuidedTourTargets(data, fields), [data, fields]);
  const activeTarget = useMemo(
    () => targets.find((t) => t.id === activeId) ?? null,
    [activeId, targets],
  );

  if (targets.length === 0) return null;

  return (
    <section
      className={`planetarium-tour-wrap${collapsed ? " is-collapsed" : ""}`}
      data-canvas-glass="true"
      aria-label="今晚天象导览"
      data-testid="planetarium-guided-tour"
    >
      <div className="planetarium-tour-row">
        <button
          type="button"
          className="planetarium-tour-toggle"
          aria-expanded={!collapsed}
          onClick={() => setCollapsed((prev) => !prev)}
        >
          <Compass size={13} aria-hidden="true" />
          <span>今晚天象导览</span>
          {collapsed ? <ChevronDown size={12} aria-hidden="true" /> : <ChevronUp size={12} aria-hidden="true" />}
        </button>

        {!collapsed ? (
          <div className="planetarium-tour-chips" role="list">
            {targets.map((target) => {
              const isSelected =
                activeId === target.id ||
                Boolean(selectedName && selectedName.includes(target.label));
              return (
                <button
                  key={target.id}
                  type="button"
                  role="listitem"
                  className={`planetarium-tour-chip${isSelected ? " is-active" : ""}`}
                  title={target.summary}
                  onClick={() => {
                    setActiveId(target.id);
                    onSelectTarget(target);
                  }}
                >
                  <span>{target.label}</span>
                  <span className="planetarium-tour-chip-meta">{target.badge}</span>
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      {!collapsed && activeTarget ? (
        <div className="planetarium-tour-note" role="status">
          <p className="planetarium-tour-note-text">{activeTarget.summary}</p>
          <button
            type="button"
            className="planetarium-tour-ask-btn"
            onClick={onAskAboutSelected}
          >
            <Sparkles size={12} aria-hidden="true" />
            <span>就此问策</span>
          </button>
        </div>
      ) : null}
    </section>
  );
}
