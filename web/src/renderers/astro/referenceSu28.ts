import { splitReferenceDegree } from "./astroConstants";
import { asRecord } from "./astroTypes";

/** Reference text uses the point's RA relative to the named mansion's RA. */
export function referenceSu28Text(
  point: unknown,
  fixedStars: unknown,
): { degree: string; name: string; minute: string } | null {
  const pt = asRecord(point);
  if (
    typeof pt.su28 !== "string" ||
    !pt.su28 ||
    typeof pt.ra !== "number" ||
    !Number.isFinite(pt.ra) ||
    !Array.isArray(fixedStars)
  ) {
    return null;
  }
  const starEntry = fixedStars.find((s) => asRecord(s).name === pt.su28);
  const star = asRecord(starEntry);
  if (typeof star.ra !== "number" || !Number.isFinite(star.ra)) return null;
  const distance = (((pt.ra - star.ra + 360) % 360) + 360) % 360;
  const [degree, minute] = splitReferenceDegree(distance);
  return { degree: `${degree}º`, name: pt.su28, minute: `${minute}'` };
}
