/** A usable response contains the three methods and the fields consumed by the panels. */
export function hasCompleteProgressionResult(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  const methods = (value as {methods?: unknown}).methods;
  if (!Array.isArray(methods)) return false;
  return ['secondary', 'tertiary', 'minor'].every(method => {
    const item = methods.find(candidate => candidate?.method === method);
    const date = item?.progressedDate?.date;
    const time = item?.progressedDate?.timeFull || item?.progressedDate?.time;
    return typeof date === 'string' && !!date.trim()
      && typeof time === 'string' && !!time.trim()
      && Array.isArray(item?.positions) && Array.isArray(item?.aspectsToNatal);
  });
}
