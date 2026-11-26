import { readFileSync, writeFileSync } from 'node:fs';
const p = new URL('../../rust/horosa-engine/src/contract/astro_relative.rs', import.meta.url);
let t = readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const marker = '    #[test]\n    fn synastry_golden_non_chart()';
if (!t.includes('fn debug_synastry_inner_fields')) {
  if (!t.includes(marker)) throw new Error('[miss] test marker');
  const test = [
    '    #[test]',
    '    fn debug_synastry_inner_fields() {',
    '        let v = validate(&serde_json::json!({"kind":"synastry","name":"t","params":{"date":"1990-01-01","time":"12:00:00","zone":"+08:00","latitude":39.9,"longitude":116.4,"gender":"male","hsys":0,"zodiacal":0},"options":{"secondDate":"1990-05-18","secondTime":"16:30:25","secondZone":"+08:00","secondLatitude":39.9,"secondLongitude":116.4,"secondGender":"female"}})).expect("validate");',
    '        let out = super::synastry(&v).expect("synastry");',
    '        let inner = &out["inner"]["chart"];',
    '        println!("isDiurnal={} ", inner["isDiurnal"]);',
    '        for obj in inner["objects"].as_array().unwrap() {',
    '            let id = obj["id"].as_str().unwrap_or("");',
    '            if ["Sun","Venus","Mercury","Jupiter","Saturn","Juno","Dark Moon"].contains(&id) {',
    '                println!("{id} ofSect={} feral={} hayyiz={} viaCombust={}", obj["ofSect"], obj["feral"], obj["hayyiz"], obj["isViaCombust"]);',
    '            }',
    '        }',
    '    }',
    '',
  ].join('\n');
  t = t.replace(marker, test + marker);
}
writeFileSync(p, t, 'utf8');
console.log('[patch] debug test');
