/** PC BaZiFineChart.js collectGods: root, stem, branch in source order.
 * Read existing nested gods only: no invented values or fixture lookup.
 */
export function collectBaZiPillarGods(pillar: any): string[] {
  const result: string[] = [];
  const walk = (node: any, depth: number): void => {
    if (!node || typeof node !== "object" || depth > 2) return;
    for (const key of ["shenSha", "goodGods", "neutralGods", "badGods"]) {
      if (Array.isArray(node[key])) {
        result.push(...node[key].filter((x: unknown): x is string => typeof x === "string" && !!x));
      }
    }
    if (depth < 2) {
      walk(node.stem, depth + 1);
      walk(node.branch, depth + 1);
    }
  };
  walk(pillar, 0);
  return Array.from(new Set(result));
}
