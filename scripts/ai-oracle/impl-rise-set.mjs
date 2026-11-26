/**
 * 移植 `chart_obj` 最后 3 键：`timerStar`（24/26）、`sunRiseTime`/`sunSetTime`（26/26）。
 *
 * 生成：
 *   1. `rust/kinperchart/src/rise_set.rs`（源模板：`assets/rise_set.rs.txt`）
 *   2. `su28_virtual.rs` 的两个 helper 提为 `pub(crate)`（跨模块复用，单一口径）
 *   3. `rust/kinperchart/src/lib.rs` 注册 `pub mod rise_set;`
 *   4. `rust/kinperchart/src/chart_obj.rs` 接线（插 3 键 + 从 missing 清单移除 + ready 补名）
 *   5. `rust/kinperchart/tests/chart_obj_keys.rs` 追加 3 键的 19 例金标比对
 */
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../../', import.meta.url);

writeFileSync(
  new URL('rust/kinperchart/src/rise_set.rs', root),
  readFileSync(new URL('./assets/rise_set.rs.txt', import.meta.url), 'utf8'),
  'utf8',
);
console.log('[write] rust/kinperchart/src/rise_set.rs');

// 1) su28_virtual：helper 共享
{
  const p = new URL('rust/kinperchart/src/su28_virtual.rs', root);
  let t = readFileSync(p, 'utf8');
  t = t.replace('pub(crate) pub(crate) fn', 'pub(crate) fn');
  if (!t.includes('pub(crate) fn datetime_from_jd')) {
    t = t.replace('fn datetime_from_jd(jd: f64, offset_hours: f64) -> f64 {', 'pub(crate) fn datetime_from_jd(jd: f64, offset_hours: f64) -> f64 {');
  }
  if (!t.includes('pub(crate) fn zone_hours')) {
    t = t.replace('fn zone_hours(zone: Option<&str>) -> Result<f64, String> {', 'pub(crate) fn zone_hours(zone: Option<&str>) -> Result<f64, String> {');
  }
  writeFileSync(p, t, 'utf8');
  console.log('[patch] su28_virtual.rs helpers');
}

// 2) lib.rs：注册模块
{
  const p = new URL('rust/kinperchart/src/lib.rs', root);
  let t = readFileSync(p, 'utf8');
  if (!t.includes('pub mod rise_set;')) {
    const anchor = 'pub mod su28_virtual;\n';
    if (!t.includes(anchor)) throw new Error('[miss] pub mod su28_virtual;');
    t = t.replace(anchor, anchor + 'pub mod rise_set;\n');
  }
  writeFileSync(p, t, 'utf8');
  console.log('[patch] lib.rs mod rise_set');
}

// 3) chart_obj.rs：插 3 键 + missing/ready 更新
{
  const p = new URL('rust/kinperchart/src/chart_obj.rs', root);
  let t = readFileSync(p, 'utf8');

  const beijiAnchor = '    out.insert("beiji".into(), beiji);\n';
  if (!t.includes(beijiAnchor)) throw new Error('[miss] beiji anchor');
  if (!t.includes('rise_set::timer_star')) {
    t = t.replace(
      beijiAnchor,
      beijiAnchor +
        '    // `timerStar`（`getTimerStar@3573`）：西洋盘族走 rise_trans 行星时（`astroextra_engine`）。\n' +
        '    out.insert("timerStar".into(), json!(crate::rise_set::timer_star(base)?));\n',
    );
  }

  const dayofweekAnchor = '    out.insert("dayofweek".into(), json!(day_of_week(jdn)));\n';
  if (!t.includes(dayofweekAnchor)) throw new Error('[miss] dayofweek anchor');
  if (!t.includes('rise_set::sun_rise_time')) {
    t = t.replace(
      dayofweekAnchor,
      dayofweekAnchor +
        '    // `sunRiseTime`/`sunSetTime`（`getSunRiseTime@3512` / `getSunSetTime@3544`）：\n' +
        '    // 牛顿迭代找「太阳黄经 = Asc/Desc」，时间串走 `swe_jdut1_to_utc`（toCNString 口径）。\n' +
        '    out.insert("sunRiseTime".into(), json!(crate::rise_set::sun_rise_time(base)?));\n' +
        '    out.insert("sunSetTime".into(), json!(crate::rise_set::sun_set_time(base)?));\n',
    );
  }

  t = t.replace('        "timerStar（getTimerStar@3573）",\n', '');
  t = t.replace('        "sunRiseTime（getSunRiseTime@3512）",\n', '');
  t = t.replace('        "sunSetTime（getSunSetTime@3544）",\n', '');
  t = t.replace(
    '"signsRA", "dayofweek", "dayerStar", "signsRaDoubingSu28", "su28Adjust", "su28Virtual",',
    '"signsRA", "dayofweek", "dayerStar", "signsRaDoubingSu28", "su28Adjust", "su28Virtual",\n        "timerStar", "sunRiseTime", "sunSetTime",',
  );

  writeFileSync(p, t, 'utf8');
  console.log('[patch] chart_obj.rs');
}

// 4) tests/chart_obj_keys.rs：追加 3 键金标比对
{
  const p = new URL('rust/kinperchart/tests/chart_obj_keys.rs', root);
  let t = readFileSync(p, 'utf8');
  if (!t.includes('fn timer_star_matches_golden')) {
    t += `
/// \`timerStar\`：行星时主星（rise_trans 口径，金标 19 例）。
#[test]
fn timer_star_matches_golden() {
    let mut checked = 0;
    for case in golden_cases().iter().filter(|c| c["status"] == 200) {
        let id = case["id"].as_str().unwrap_or("?");
        let pc = PerChart::new(&args_of(case)).expect("new");
        let mine = kinperchart::rise_set::timer_star(&pc).expect("timerStar");
        let golden = case["response"]["result"]["chart"]["timerStar"]
            .as_str()
            .unwrap_or("");
        assert_eq!(mine, golden, "{id}: timerStar 不一致 我={mine} 金标={golden}");
        checked += 1;
    }
    println!("astrology: timerStar {checked}/19 逐字段一致");
}

/// \`sunRiseTime\`/\`sunSetTime\`：旧迭代算法 + toCNString 秒级截断。
#[test]
fn sun_rise_set_time_matches_golden() {
    let mut checked = 0;
    for case in golden_cases().iter().filter(|c| c["status"] == 200) {
        let id = case["id"].as_str().unwrap_or("?");
        let pc = PerChart::new(&args_of(case)).expect("new");
        let chart = &case["response"]["result"]["chart"];
        let rise = kinperchart::rise_set::sun_rise_time(&pc).expect("sunRiseTime");
        let set = kinperchart::rise_set::sun_set_time(&pc).expect("sunSetTime");
        assert_eq!(
            rise,
            chart["sunRiseTime"].as_str().unwrap_or(""),
            "{id}: sunRiseTime 不一致 我={rise} 金标={}",
            chart["sunRiseTime"]
        );
        assert_eq!(
            set,
            chart["sunSetTime"].as_str().unwrap_or(""),
            "{id}: sunSetTime 不一致 我={set} 金标={}",
            chart["sunSetTime"]
        );
        checked += 1;
    }
    println!("astrology: sunRiseTime/sunSetTime {checked}/19 逐字段一致");
}
`;
  }
  writeFileSync(p, t, 'utf8');
  console.log('[patch] tests/chart_obj_keys.rs (3 keys)');
}
