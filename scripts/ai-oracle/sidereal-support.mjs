/** sidereal 支持：fixed_stars::build 与 beidou_beiji 按 chart_parameters 设 sidereal mode + SIDEREAL flag。 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/kinperchart/src/fixed_stars.rs', import.meta.url);
let t = readFileSync(p, 'utf8');

// ── build()：去掉 sidereal Err，改用 mode + flag ──
const oldBuild = `    if sidereal {
        // 恒星黄道分支需 ayanamsa 模式（\`chart_parameters::ayanamsa\` 在本 crate 不可达）→ 按缺口处理。
        return Err("fixed_stars: 恒星黄道（Sidereal）分支尚未移植（缺口 SIDEREAL_ONLY）".into());
    }
    let session = horosa_lib::ephemeris::EphemerisSession::new(None)
        .map_err(|e| format!("fixed_stars: 星历会话 {e}"))?;
    let flags = horosa_lib::ephemeris::SWIEPH | horosa_lib::ephemeris::SPEED;`;
const newBuild = `    // 恒星黄道：旧核心走 \`swe_set_sid_mode\` + \`flags|SEFLG_SIDEREAL\`（\`flatlib/ephem/swe.py:40\`
    // \`SEFLG_SIDEREAL = 64*1024\`、\`:188 setSiderealContext\`），**不是**对黄经减 ayanamsa。
    let (_, sid_mode) = horosa_lib::chart_parameters::ayanamsa(q);
    let session = horosa_lib::ephemeris::EphemerisSession::new(if sidereal {
        Some(sid_mode)
    } else {
        None
    })
    .map_err(|e| format!("fixed_stars: 星历会话 {e}"))?;
    let mut flags = horosa_lib::ephemeris::SWIEPH | horosa_lib::ephemeris::SPEED;
    if sidereal {
        flags |= horosa_lib::ephemeris::SIDEREAL;
    }`;
if (!t.includes(oldBuild)) {
  console.error('[miss] build block');
  process.exit(1);
}
t = t.replace(oldBuild, newBuild);

// ── build() 里原来 `let sidereal = ...` 已存在（用 zodiacal 字符串）；改为 chart_parameters 判断 ──
t = t.replace(
  '    let sidereal = chart["chart"]["zodiacal"].as_str() == Some("Sidereal");',
  '    let sidereal = horosa_lib::chart_parameters::is_sidereal(q);',
);

// ── beidou_beiji()：同样处理 ──
const oldBei = `    let flags = horosa_lib::ephemeris::SWIEPH | horosa_lib::ephemeris::SPEED;
    let south = truthy(q.get("southchart")) && lat < 0.0;`;
const newBei = `    let sidereal = horosa_lib::chart_parameters::is_sidereal(q);
    let (_, sid_mode) = horosa_lib::chart_parameters::ayanamsa(q);
    let mut flags = horosa_lib::ephemeris::SWIEPH | horosa_lib::ephemeris::SPEED;
    if sidereal {
        flags |= horosa_lib::ephemeris::SIDEREAL;
    }
    let south = truthy(q.get("southchart")) && lat < 0.0;`;
if (!t.includes(oldBei)) {
  console.error('[miss] beidou flags block');
  process.exit(1);
}
t = t.replace(oldBei, newBei);
t = t.replace(
  `    let session = horosa_lib::ephemeris::EphemerisSession::new(None)
        .map_err(|e| format!("beidou: 星历会话 {e}"))?;`,
  `    let session = horosa_lib::ephemeris::EphemerisSession::new(if sidereal {
        Some(sid_mode)
    } else {
        None
    })
    .map_err(|e| format!("beidou: 星历会话 {e}"))?;`,
);

writeFileSync(p, t);
console.log('[ok] sidereal support wired (build + beidou_beiji)');
