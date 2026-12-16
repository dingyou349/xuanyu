import { Button } from "@/components/ui/button";
import { KeyValueRow } from "@/components/shared/KeyValueRow";
import { normalizeStarId } from "../astroSettings/astroSettingsConstants";
import { isDirectionOnly, type SpaceCoordinate } from "./spaceProjectionModel";

const BODY_DESCRIPTIONS = new Map([
  ["Sun", "太阳系的中心恒星。"],
  ["Moon", "地球的天然卫星。"],
  ["Earth", "我们观测天空所在的行星。"],
  ["Mercury", "距离太阳最近的行星。"],
  ["Venus", "距离太阳第二近的行星，晨见时称启明星，昏见时称长庚星。"],
  ["Mars", "表面富含氧化铁，呈红色的岩石行星。"],
  ["Jupiter", "太阳系中体积最大的行星。"],
  ["Saturn", "具有显著环系的气态巨行星。"],
  ["Uranus", "自转轴高度倾斜的冰巨行星。"],
  ["Neptune", "距离太阳最远的行星，属于冰巨行星。"],
  ["Pluto", "柯伊伯带中的矮行星。"],
  ["Chiron", "太阳系中的半人马族小天体。"],
  ["North Node", "月球轨道由黄道南侧越向北侧的交点。"],
  ["South Node", "月球轨道由黄道北侧越向南侧的交点。"],
  ["Dark Moon", "由月球轨道远地点确定的占星点。"],
  ["Pars Fortuna", "由太阳、月亮和上升点的位置计算得到的占星点。"],
  ["Asc", "黄道与东方地平线的交点。"],
  ["Desc", "黄道与西方地平线的交点。"],
  ["MC", "黄道与上子午圈的交点。"],
  ["IC", "黄道与下子午圈的交点。"],
]);

const LAYER_DESCRIPTIONS = {
  su28: "二十八宿图层中的星点，用于标示宿位。",
  dipper: "北斗图层中的恒星。",
  polar: "北极图层中的恒星。",
  fixed: "恒星星表中的星体，位置随排盘时刻取值。",
};

export type SpaceHoverBody = Partial<SpaceCoordinate> & { name?: string; layer?: keyof typeof LAYER_DESCRIPTIONS; center?: boolean; house?: string };

export function SpaceBodyHint({
  body,
  bodyName,
  selected = false,
  aspectCount,
  onFocus,
  onQuickAsk,
  onClear,
}: {
  body: SpaceHoverBody;
  bodyName: (id: string) => string;
  selected?: boolean;
  aspectCount?: number;
  onFocus?: () => void;
  onQuickAsk?: () => void;
  onClear?: () => void;
}) {
  const { lon, lat, dist } = body;
  const id = typeof body.id === "string" ? normalizeStarId(body.id) : "";
  const localized = id ? bodyName(id) : "";
  const title = body.name || (typeof localized === "string" && localized) || "天体";
  const description = body.layer ? LAYER_DESCRIPTIONS[body.layer] : BODY_DESCRIPTIONS.get(id) ?? "当前盘面中的天体标记。";
  const angles = typeof lon === "number" && typeof lat === "number" && Number.isFinite(lon) && Number.isFinite(lat)
    ? { lon: lon.toFixed(3), lat: lat.toFixed(3) } : null;
  const distance = !isDirectionOnly({ ...body, id }) && typeof dist === "number" && Number.isFinite(dist)
    ? `${dist.toFixed(5)} AU` : null;
  const interactive = Boolean(selected && (onFocus || onQuickAsk || onClear));

  return <div
    className="three-telemetry-hud"
    data-canvas-glass="dense"
    data-selected={selected ? "true" : undefined}
    data-interactive={interactive ? "true" : undefined}
    role="status"
    aria-label="星体说明"
  >
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <strong className="hud-title">{title}</strong>
      {body.center && <span className="space-hud-badge">观测中心</span>}
      {selected && <span className="space-hud-badge is-locked">已锁定</span>}
      {typeof aspectCount === "number" && aspectCount > 0 && <span className="space-hud-badge is-aspect">{aspectCount} 相位</span>}
    </div>
    <p className="m-0 leading-relaxed">{description}</p>
    {angles && <dl className="m-0">
      <KeyValueRow as="div" className="py-0" label="黄经" value={`${angles.lon}°`} />
      <KeyValueRow as="div" className="py-0" label="黄纬" value={`${angles.lat}°`} />
      {body.house && <KeyValueRow as="div" className="py-0" label="宫位" value={body.house} />}
      {distance && <KeyValueRow as="div" className="py-0" label="距离" value={distance} />}
    </dl>}
    {interactive && <div className="space-hud-actions">
      {onFocus && <Button size="sm" variant="outline" type="button" aria-label={`聚焦 ${title}`} onClick={onFocus}>聚焦</Button>}
      {onQuickAsk && <Button size="sm" variant="outline" type="button" aria-label={`✦ 问此星 ${title}`} onClick={onQuickAsk}>✦ 问此星</Button>}
      {onClear && <Button size="sm" variant="ghost" type="button" aria-label="清除星体选中" onClick={onClear}>关闭</Button>}
    </div>}
  </div>;
}
