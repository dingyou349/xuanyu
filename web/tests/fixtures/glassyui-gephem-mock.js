// Isolated browser fixture: no network, archived charts or real ephemeris data.
export async function fetchGraphicEphemerisDailyPositions(payload) {
  globalThis.__gephemRequests = (globalThis.__gephemRequests || 0) + 1;
  return Array.from({ length: 60 }, (_, index) => ({
    date: `2024-${String(1 + Math.floor(index / 30)).padStart(2, "0")}-${String(1 + index % 30).padStart(2, "0")}`,
    positions: Object.fromEntries(payload.planets.map((id, planet) => [id, { lon: (70 + index * (planet + 1) * .7) % 360 }])),
  }));
}
