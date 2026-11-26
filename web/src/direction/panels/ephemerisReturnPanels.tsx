/** Windows original: dailyPositions and Swiss-precision planetary returns.
 * The previous orbital-mean-slope and fixed-age sample implementations were
 * removed intentionally. Require actual native Swiss Ephemeris results.
 */
export { SwissEphemerisPanel as EphemerisPanel, SwissReturnTimelinePanel as ReturnTimelinePanel }
  from '../AstroSwissOriginalPanels';
