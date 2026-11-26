/** su28 mag：ROSTER 命中用源表字符串，否则用锚点名；RA 试 NONUT。 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/kinperchart/src/fixed_stars.rs', import.meta.url);
let t = readFileSync(p, 'utf8');

t = t.replace(
  `        let (mag, _resolved) = match roster_lookup.get(*anchor).copied() {
            Some((m, _)) => (m, String::new()),
            None => session.fixstar_mag(anchor).unwrap_or((0.0, String::new())),
        };`,
  `        let (mag, mag_source) = match roster_lookup.get(*anchor).copied() {
            Some((m, src)) => (m, src.to_string()),
            None => session
                .fixstar_mag(anchor)
                .map(|(m, _)| (m, (*anchor).to_string()))
                .unwrap_or((0.0, (*anchor).to_string())),
        };`,
);
t = t.replace(`            "mag": [mag, anchor],\n            "name": crate::su28::SU28_NAME[i],`, `            "mag": [mag, mag_source],\n            "name": crate::su28::SU28_NAME[i],`);

// RA：试 NONUT（不做章动）
t = t.replace(
  `        let Ok(eq) = session.fixed_star_tt(jd, anchor, flags | horosa_lib::ephemeris::EQUATORIAL)
        else {
            continue;
        };`,
  `        // RA：先试 NONUT（金标与 TT/UT 均差整 0.004°，疑为章动口径）。
        let eq_flags = flags | horosa_lib::ephemeris::EQUATORIAL | horosa_lib::ephemeris::NONUT;
        let Ok(eq) = session.fixed_star_tt(jd, anchor, eq_flags) else {
            continue;
        };`,
);

writeFileSync(p, t);
console.log('[ok] su28 mag source + NONUT RA');
