import { readFileSync, writeFileSync } from 'node:fs';
const p = new URL('../../rust/kinperchart/src/lib.rs', import.meta.url);
let t = readFileSync(p, 'utf8');
const start = t.indexOf('    #[test]\n    fn chart_obj_reports_unported_fields_with_python_lines()');
const end = t.indexOf('    #[test]', start + 10);
if (start < 0 || end < 0) throw new Error('[miss] obsolete test');
const replacement = [
  '    #[test]',
  '    fn chart_obj_returns_26_keys_after_phase2() {',
  '        // Phase-2 收口（2026-10-20）：chart_obj 已 26 键，不再返回「未移植」Err。',
  '        let pc = PerChart::new(&params()).expect("PerChart::new");',
  '        let chart = pc.chart_obj().expect("chart_obj");',
  '        let keys: Vec<&str> = chart',
  '            .as_object()',
  '            .expect("chart_obj obj")',
  '            .keys()',
  '            .map(String::as_str)',
  '            .collect();',
  '        assert_eq!(keys, CHART_OBJ_KEYS.to_vec(), "chart_obj 键序必须等于 CHART_OBJ_KEYS");',
  '        assert_eq!(chart["nakshatras"], Value::Null, "回归盘 nakshatras = null");',
  '        // Phase-1 已移植段：真实值且按 lon 升序',
  '        let partial = pc.partial_chart_obj();',
  '        assert_eq!(partial["zodiacal"], json!("Tropical"));',
  '        let houses = partial["houses"].as_array().unwrap();',
  '        let lons: Vec<f64> = houses.iter().map(|h| h["lon"].as_f64().unwrap()).collect();',
  '        assert!(lons.windows(2).all(|w| w[0] <= w[1]), "houses must be sorted by lon");',
  '    }',
  '',
  '',
].join('\n');
t = t.slice(0, start) + replacement + t.slice(end);
writeFileSync(p, t, 'utf8');
console.log('[patch] obsolete chart_obj Err test → 26-key assertion');
