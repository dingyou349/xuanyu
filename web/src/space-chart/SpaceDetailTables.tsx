import { Card } from "@/components/ui/card";
import { Table as SharedTable } from "@/components/ui/table";
import { ZODIAC_SIGNS } from "../renderers/astro/astroConstants";
import { ZodiacGlyph } from "../renderers/astro/ZodiacGlyph";
import { normalizeStarId } from "../renderers/astroSettings/astroSettingsConstants";
import type { SpaceHoverBody } from "../renderers/space/SpaceBodyHint";
import type { SpaceCoordinate } from "../renderers/space/spaceProjectionModel";
import { bodyName, fin } from "./spaceDataModel";
import {
  ASPECT_LABELS,
  type SpaceAspectRow,
  type SpaceDetailState,
  type SpaceLotRow,
  type SpacePlanetRecord,
} from "./types";

function zodiacOf(lon: number) {
  const norm = ((lon % 360) + 360) % 360;
  const index = Math.min(11, Math.floor(norm / 30));
  const degree = norm - index * 30;
  const deg = Math.floor(degree);
  const minute = Math.floor((degree - deg) * 60);
  const sign = ZODIAC_SIGNS[index];
  return (
    <>
      <ZodiacGlyph sign={sign.id} /> {sign.zh} {deg}°{String(minute).padStart(2, "0")}′
    </>
  );
}

export function SpaceAspectsTable({
  aspects,
  details,
  phone,
}: {
  aspects: SpaceAspectRow[];
  details?: SpaceDetailState;
  phone: boolean;
}) {
  if (!aspects.length) {
    return (
      <p role="status" className="space-empty-state">
        {details
          ? "当前命盘暂无相位数据。"
          : "当前三维星图仅展示天体空间位置与轨道，暂不含相位列表；如需查看完整相位，请前往「占星 · 相位」或「星运」。"}
      </p>
    );
  }
  return (
    <>
      {phone && <p className="space-scroll-hint">左右滑动查看完整表格</p>}
      <SharedTable
        density="compact"
        containerProps={{
          className: "table-scroll",
          role: "region",
          "aria-label": "3D 星盘相位表横向滚动",
          tabIndex: 0,
        }}
        aria-label="3D 星盘相位表"
      >
        <thead>
          <tr>
            <th scope="col">星体 A</th>
            <th scope="col">相位</th>
            <th scope="col">星体 B</th>
            <th scope="col">容许度</th>
          </tr>
        </thead>
        <tbody>
          {aspects.map((row, i) => (
            <tr key={`${row.aId}-${row.bId}-${row.degree ?? "na"}-${i}`}>
              <th scope="row">{bodyName(row.aId)}</th>
              <td>{row.degree !== null ? ASPECT_LABELS[row.degree] || `${row.degree}°` : row.type || "—"}</td>
              <td>{bodyName(row.bId)}</td>
              <td>{row.orb !== null ? `${row.orb.toFixed(2)}°` : "—"}</td>
            </tr>
          ))}
        </tbody>
      </SharedTable>
    </>
  );
}

export function SpacePlanetsGrid({
  planets,
  skyCoordinates,
}: {
  planets: SpacePlanetRecord[];
  skyCoordinates: Map<string, SpaceCoordinate> | null;
}) {
  if (!planets.length) {
    return (
      <p role="status" className="space-empty-state">
        当前暂无天体空间坐标数据。
      </p>
    );
  }
  return (
    <div className="space-planet-grid">
      {planets.map((body, i) => {
        const coordinates = body.id ? skyCoordinates?.get(body.id) : undefined;
        const distance = fin(body.dist) ? body.dist : coordinates?.dist;
        const label = body.id ? bodyName(body.id) : `天体${i + 1}`;
        const speed = fin(body.speed) ? body.speed : fin(body.lonspeed) ? body.lonspeed : null;
        return (
          <Card
            as="article"
            variant="default"
            key={body.id || i}
            aria-label={`行星卡 ${body.id || `天体${i + 1}`}`}
            className="space-planet-card"
          >
            <header className="space-planet-card-heading">
              <strong>{label}</strong>
              {body.id && body.id !== label && <small>{body.id}</small>}
            </header>
            <div>
              黄经 {body.lon.toFixed(4)}° · {zodiacOf(body.lon)}
            </div>
            <div>
              黄纬 {fin(body.lat) ? `${body.lat.toFixed(4)}°` : "—"}
              {fin(body.lat)
                ? `（${typeof body.nodeType === "string" ? "交点恒在黄道上" : body.lat >= 0 ? "北黄纬" : "南黄纬"}）`
                : ""}
            </div>
            <div>
              距离{" "}
              {body.distDefined === false || coordinates?.distDefined === false
                ? "无地心距（交点为轨道交点）"
                : fin(distance)
                  ? `${distance.toFixed(6)} AU`
                  : "暂未提供"}
            </div>
            {typeof body.house === "string" && <div>宫位 {body.house}</div>}
            <div>
              日速度{" "}
              {speed !== null ? `${speed.toFixed(4)}°/日${speed < 0 ? " · 逆行 ℞" : ""}` : "暂未提供"}
            </div>
            {fin(body.ra) && fin(body.decl) ? (
              <div>
                赤经 {body.ra.toFixed(4)}° · 赤纬 {body.decl.toFixed(4)}°
              </div>
            ) : null}
            {typeof body.nodeType === "string" ? (
              <div>
                交点类型{" "}
                {body.nodeType === "true"
                  ? "真交点"
                  : body.nodeType === "mean"
                    ? "平交点"
                    : body.nodeType}
                {body.nodeSource != null && body.nodeSource !== "" ? ` · ${String(body.nodeSource)}` : ""}
              </div>
            ) : null}
          </Card>
        );
      })}
    </div>
  );
}

export function SpaceLotsTable({
  lots,
  details,
  phone,
}: {
  lots: SpaceLotRow[];
  details?: SpaceDetailState;
  phone: boolean;
}) {
  if (!lots.length) {
    return (
      <p role="status" className="space-empty-state">
        {details
          ? "当前命盘暂无希腊点数据。"
          : "当前三维星图暂不含希腊点（福点、精神点等）；如需查看完整详表，请前往「占星 · 希腊点」。"}
      </p>
    );
  }
  return (
    <>
      {phone && <p className="space-scroll-hint">左右滑动查看完整表格</p>}
      <SharedTable
        density="compact"
        containerProps={{
          className: "table-scroll",
          role: "region",
          "aria-label": "3D 星盘希腊点表横向滚动",
          tabIndex: 0,
        }}
        aria-label="3D 星盘希腊点表"
      >
        <thead>
          <tr>
            <th scope="col">希腊点</th>
            <th scope="col">黄经 °</th>
            <th scope="col">所在星座</th>
            <th scope="col">宫位</th>
          </tr>
        </thead>
        <tbody>
          {lots.map((lot, i) => (
            <tr key={`${lot.id}-${i}`}>
              <th scope="row">{lot.id}</th>
              <td>{lot.lon !== null ? lot.lon.toFixed(4) : "—"}</td>
              <td>{lot.lon !== null ? zodiacOf(lot.lon) : "—"}</td>
              <td>{lot.house || "—"}</td>
            </tr>
          ))}
        </tbody>
      </SharedTable>
    </>
  );
}

export function SpaceCoordsTable({
  bodies,
  selectedBody,
  focusBodyById,
}: {
  bodies: SpaceCoordinate[];
  selectedBody: SpaceHoverBody | null;
  focusBodyById: (id: string) => void;
}) {
  return (
    <SharedTable
      density="compact"
      containerProps={{
        className: "table-scroll",
        role: "region",
        "aria-label": "天体空间坐标横向滚动",
        tabIndex: 0,
      }}
      aria-label="天体空间坐标"
    >
      <thead>
        <tr>
          <th scope="col">天体</th>
          <th scope="col">黄经 °</th>
          <th scope="col">黄纬 °</th>
          <th scope="col">距离 AU</th>
        </tr>
      </thead>
      <tbody>
        {bodies.map((b, i) => {
          const bodyId = b.id ?? "";
          const isSelected = Boolean(
            bodyId &&
              selectedBody?.id &&
              (selectedBody.id === bodyId || normalizeStarId(selectedBody.id) === normalizeStarId(bodyId)),
          );
          return (
            <tr
              key={bodyId || i}
              className={`space-coord-row${isSelected ? " is-selected" : ""}`}
              data-selected={isSelected ? "true" : undefined}
              tabIndex={bodyId ? 0 : undefined}
              aria-selected={isSelected}
              onClick={() => {
                if (bodyId) focusBodyById(bodyId);
              }}
              onKeyDown={(event) => {
                if (bodyId && (event.key === "Enter" || event.key === " ")) {
                  event.preventDefault();
                  focusBodyById(bodyId);
                }
              }}
            >
              <th scope="row">{bodyId}</th>
              <td className="xy-telemetry-num">{b.lon.toFixed(4)}</td>
              <td className="xy-telemetry-num">{b.lat.toFixed(4)}</td>
              <td className="xy-telemetry-num">{b.dist.toFixed(6)}</td>
            </tr>
          );
        })}
      </tbody>
    </SharedTable>
  );
}
