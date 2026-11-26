/** 从原版 vendored 常量层导出骰子所需的三个真值数组 + 用真实 rollDice 生成对拍 oracle。
 *  不手抄、不猜测：全部来自 web/src/platform/dice/diceCore.js 与它 import 的 astroConst.js。 */
import { writeFileSync } from 'node:fs';
import * as Core from '../../web/src/platform/dice/diceCore.js';

const ALL = Core.ALL_PLANETS;
const TRAD = Core.TRAD_PLANETS;
const SIGNS = (await import('../../web/src/renderers/astroClassical/astroConst.js')).LIST_SIGNS;

/** 40 组确定性随机源：第 i 组用 r_k = ((i*37 + k*11) % 999) / 1000，逐点可复现。 */
const cases = [];
for (let i = 0; i < 40; i += 1) {
  let k = 0;
  const seq = [];
  const random = () => {
    const v = ((i * 37 + k * 11) % 999) / 1000;
    k += 1;
    seq.push(v);
    return v;
  };
  for (const tradition of [0, 1]) {
    k = 0;
    seq.length = 0;
    const cast = Core.rollDice({ tradition }, random);
    cases.push({
      tradition,
      random_seq: seq.slice(),
      // 原版 randomNum(3) = floor(r * 1000)
      draws: seq.slice(0, 3).map((r) => Math.floor(r * 1000)),
      planet: cast.planet,
      sign: cast.sign,
      house: cast.house,
    });
  }
}

writeFileSync(
  new URL('../../rust/server-rs/tests/fixtures/dice_parity.json', import.meta.url),
  JSON.stringify({ source: 'web/src/platform/dice/diceCore.js rollDice via injected random', all_planets: ALL, trad_planets: TRAD, list_signs: SIGNS, cases }, null, 1),
);
console.log('ALL_PLANETS', JSON.stringify(ALL));
console.log('TRAD_PLANETS', JSON.stringify(TRAD));
console.log('LIST_SIGNS', JSON.stringify(SIGNS));
console.log('cases', cases.length, 'sample', JSON.stringify(cases[0]), JSON.stringify(cases[1]));
