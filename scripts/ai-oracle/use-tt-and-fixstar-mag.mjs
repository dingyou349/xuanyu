/** fixed_stars：RA 改用 TT 版 fixed_star_tt；非 ROSTER 锚点 mag 用 fixstar_mag（源表口径）。 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/kinperchart/src/fixed_stars.rs', import.meta.url);
let t = readFileSync(p, 'utf8');

// 1) 67 星：赤道坐标改用 TT 版
t = t.replace(
  `        let eq = session
            .fixed_star(jd, id, flags | horosa_lib::ephemeris::EQUATORIAL)
            .map_err(|e| format!("{id} eq: {e}"))?;`,
  `        // 赤经/赤纬用 **TT 版**（\`swe_fixstar\`）：UT 版与金标差整 0.004°（历元/章动口径）。
        let eq = session
            .fixed_star_tt(jd, id, flags | horosa_lib::ephemeris::EQUATORIAL)
            .map_err(|e| format!("{id} eq: {e}"))?;`,
);

// 2) su28：赤道坐标 TT + mag 走 fixstar_mag（非 ROSTER 锚点）
t = t.replace(
  `        let Ok(eq) = session.fixed_star(jd, anchor, flags | horosa_lib::ephemeris::EQUATORIAL) else {
            continue;
        };`,
  `        let Ok(eq) = session.fixed_star_tt(jd, anchor, flags | horosa_lib::ephemeris::EQUATORIAL)
        else {
            continue;
        };`,
);
t = t.replace(
  `        let (mag, source_mag) = roster_lookup.get(*anchor).copied().unwrap_or((0.0, ""));`,
  `        // mag：先查 67 项源表；查不到（多数 28 宿锚点不在 roster 内）走 Swiss \`fixstar_mag\` 源表。
        // 金标第二元素 = **锚点常量本身**（如 ",zeAnd"），不是 Swiss 解析名。
        let (mag, _resolved) = match roster_lookup.get(*anchor).copied() {
            Some((m, _)) => (m, String::new()),
            None => session.fixstar_mag(anchor).unwrap_or((0.0, String::new())),
        };`,
);
t = t.replace(`            "mag": [mag, source_mag],\n            "name": crate::su28::SU28_NAME[i],`, `            "mag": [mag, anchor],\n            "name": crate::su28::SU28_NAME[i],`);

writeFileSync(p, t);
console.log('[ok] TT + fixstar_mag wired');
