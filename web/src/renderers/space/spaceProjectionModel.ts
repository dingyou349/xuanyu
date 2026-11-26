export type SpaceCoordinate = { id?: string; lon: number; lat: number; dist: number; distDefined?: boolean; nodeType?: string };
export type SpaceOrbit = { id: string; points: SpaceCoordinate[] };
export type ProjectionScale = "sky" | "distance";
export type ProjectionView = { yaw: number; pitch: number; zoom: number };

type Vector = { x: number; y: number; z: number };
type PlotPoint = { x: number; y: number; depth: number };
type Bounds = { x: number; y: number; width: number; height: number };

const radians = Math.PI / 180;
const logDistance = (au: number) => Math.log1p(au / 0.01);

export const isDirectionOnly = (point: Pick<SpaceCoordinate, "id" | "distDefined" | "nodeType">) =>
  typeof point.nodeType === "string" || point.distDefined === false || /Node$/.test(point.id ?? "");

export function eclipticVector(lon: number, lat: number, radius = 1): Vector {
  const longitude = (lon % 360) * radians;
  const latitude = lat * radians;
  const equatorialRadius = radius * Math.cos(latitude);
  return { x: equatorialRadius * Math.cos(longitude), y: equatorialRadius * Math.sin(longitude), z: radius * Math.sin(latitude) };
}

export function projectionVector(point: SpaceCoordinate, mode: ProjectionScale, maxDistance: number) {
  // Direction-only objects live on the celestial sphere in either scale. Real distance stays in the readout.
  const radius = mode === "sky" || isDirectionOnly(point) ? 1 : logDistance(point.dist) / logDistance(maxDistance);
  return eclipticVector(point.lon, point.lat, radius);
}

export function orthographicCamera({ yaw, pitch, zoom }: ProjectionView, width: number, height: number) {
  const cosYaw = Math.cos(yaw * radians), sinYaw = Math.sin(yaw * radians);
  const cosPitch = Math.cos(pitch * radians), sinPitch = Math.sin(pitch * radians);
  const radius = Math.max(1, Math.min(width, height) / 2 - 28) * zoom;
  const cx = width / 2, cy = height / 2;
  return {
    cx, cy, radius,
    project({ x, y, z }: Vector): PlotPoint {
      const horizontal = x * cosYaw - y * sinYaw;
      const transverse = x * sinYaw + y * cosYaw;
      return {
        x: cx + horizontal * radius,
        y: cy - (transverse * cosPitch - z * sinPitch) * radius,
        depth: transverse * sinPitch + z * cosPitch,
      };
    },
  };
}

const parallels = [-60, -30, 0, 30, 60].map(lat => ({
  ecliptic: lat === 0,
  points: Array.from({ length: 73 }, (_, i) => eclipticVector(i * 5, lat)),
}));
const meridians = Array.from({ length: 12 }, (_, i) => ({
  ecliptic: false,
  points: Array.from({ length: 37 }, (_, j) => eclipticVector(i * 30, j * 5 - 90)),
}));

export function projectCelestialGrid(project: (point: Vector) => PlotPoint) {
  const paths = { grid: "", ecliptic: "", farGrid: "", farEcliptic: "" };
  const xy = (point: PlotPoint) => `${point.x.toFixed(2)} ${point.y.toFixed(2)}`;
  for (const curve of [...parallels, ...meridians]) {
    const points = curve.points.map(project);
    let previousPath: keyof typeof paths | undefined;
    for (let index = 1; index < points.length; index += 1) {
      const start = points[index - 1], end = points[index];
      const near = start.depth + end.depth >= 0;
      const path = curve.ecliptic ? (near ? "ecliptic" : "farEcliptic") : (near ? "grid" : "farGrid");
      if (path !== previousPath) paths[path] += `M${xy(start)}`;
      paths[path] += `L${xy(end)}`;
      previousPath = path;
    }
  }
  return paths;
}

const labelDirections = [[1, 0], [-1, 0], [0, -1], [0, 1], [1, -1], [-1, -1], [1, 1], [-1, 1]];
export const projectionLabelHeight = 22;

const intersects = (a: Bounds, b: Bounds) =>
  a.x < b.x + b.width + 3 && a.x + a.width + 3 > b.x && a.y < b.y + b.height + 3 && a.y + a.height + 3 > b.y;

/** Route labels around real positions without displacing the data marks. */
export function layoutProjectionLabels(items: { index: number; point: PlotPoint; width: number }[], width: number, height: number, selected: number, center: Bounds) {
  const visible = items.filter(({ point }) => point.x >= 0 && point.x <= width && point.y >= 0 && point.y <= height);
  const occupied = [center, ...visible.map(({ point }) => ({ x: point.x - 5, y: point.y - 5, width: 10, height: 10 }))];
  const labels = new Map<number, Bounds>();
  const priority = [...visible].sort((a, b) => Number(b.index === selected) - Number(a.index === selected));
  for (const item of priority) {
    const { point, width: labelWidth } = item;
    const labelHeight = projectionLabelHeight;
    placeLabel: for (const gap of [10, 16, 28, 44, 64, 88]) {
      for (const [horizontal, vertical] of labelDirections) {
        const label = {
          x: point.x + horizontal * (labelWidth / 2 + gap) - labelWidth / 2,
          y: point.y + vertical * (labelHeight / 2 + gap) - labelHeight / 2,
          width: labelWidth, height: labelHeight,
        };
        if (label.x < 5 || label.y < 5 || label.x + label.width > width - 5 || label.y + label.height > height - 5) continue;
        if (occupied.some(box => intersects(box, label))) continue;
        labels.set(item.index, label);
        occupied.push(label);
        break placeLabel;
      }
    }
  }
  return labels;
}
