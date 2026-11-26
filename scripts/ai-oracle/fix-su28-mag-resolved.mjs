/** fixedStarSu28 mag[1]：非 ROSTER 锚点用 `fixstar_mag` 返回的 **Swiss 解析名**（金标证据）。 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/kinperchart/src/fixed_stars.rs', import.meta.url);
let t = readFileSync(p, 'utf8');
const old = `        let (mag, mag_source) = match roster_lookup.get(*anchor).copied() {
            Some((m, src)) => (m, src.to_string()),
            None => session
                .fixstar_mag(anchor)
                .map(|(m, _)| (m, (*anchor).to_string()))
                .unwrap_or((0.0, (*anchor).to_string())),
        };`;
const newBlock = `        // mag 口径（金标实测）：ROSTER 命中用源表字符串（如 "Alpheratz,alAnd"）；
        // **非 ROSTER 锚点用 \`swe_fixstar_mag\` 返回的 Swiss 解析名**（如 Sheratan→"Sheratan,beAri"、
        // ,41Ari→"Bharani,41Ari"、,epTau→"Ain,epTau"），**不是**输入锚点串。
        let (mag, mag_source) = match roster_lookup.get(*anchor).copied() {
            Some((m, src)) => (m, src.to_string()),
            None => session
                .fixstar_mag(anchor)
                .unwrap_or((0.0, (*anchor).to_string())),
        };`;
if (!t.includes(old)) {
  console.error('[miss] mag block');
  process.exit(1);
}
t = t.replace(old, newBlock);
writeFileSync(p, t);
console.log('[ok] su28 mag[1] uses Swiss resolved name');
