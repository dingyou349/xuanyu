/** The catalog at result.figures is reference material, not a cast. */
export interface GeomancyFigure {
  nameZh?: string;
  nameEn?: string;
  displayName?: string;
  dots: (0 | 1)[];
}

export interface GeomancyShield {
  figures: GeomancyFigure[];
  direction: "LTR" | "RTL";
  reconciler: boolean;
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function isFigure(value: unknown): value is GeomancyFigure {
  const figure = record(value);
  const hasName = [figure.nameZh, figure.nameEn, figure.displayName]
    .some((name) => typeof name === "string" && name.trim().length > 0);
  return hasName && Array.isArray(figure.dots) && figure.dots.length === 4 &&
    figure.dots.every((dot) => dot === 0 || dot === 1);
}

/** Read only an intact shield returned for this cast; never substitute the catalog. */
export function readGeomancyShield(result: unknown): GeomancyShield | null {
  const reading = record(record(result).reading);
  const settings = record(reading.settings);
  const figures = reading.figures16;
  if (!Array.isArray(figures)) return null;
  const withoutReconciler = settings.reconciler === false;
  if (figures.length !== (withoutReconciler ? 15 : 16) || !figures.every(isFigure)) return null;
  return {
    figures,
    direction: settings.direction === "RTL" ? "RTL" : "LTR",
    reconciler: !withoutReconciler,
  };
}
