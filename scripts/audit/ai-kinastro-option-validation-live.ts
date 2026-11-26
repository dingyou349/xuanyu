// Run against the already-running v3.13.2 reference; this never writes a fixture.
import { validateKinastroOptions } from '../../web/src/ai/kinastroOptionValidation';

const date = [1988, 5, 20, 23, 30, 0];
const base = { date: '1988-05-20', time: '23:30:00', zone: '+08:00', year: 1988, month: 5, day: 20,
  hour: 23, minute: 30, second: 0, lat: 31.2, lon: 121.5, gender: '0', pos: '' };
const cases: [string, Record<string, unknown>][] = [];
for (const value of Array.from('角亢氐房心尾箕斗牛女虛危室壁奎婁胃昴畢觜參井鬼柳星張翼軫'))
  cases.push(['chunzi', { chunziMansion: value }]);
for (const value of Array.from('角亢氏氐房心尾箕斗牛女虛虚危室壁奎婁娄胃昴畢毕觜嘴參参井鬼柳星張张翼翌軫轸'))
  cases.push(['nanji', { nanjiXiu: value }]);
for (const value of Array.from('建除滿满平定執执破危成收開开閉闭'))
  cases.push(['nanji', { nanjiJianchu: value }]);
for (const value of ['海異山同', '山異海同', '將脫這際', '除柳', '蕉局', '財勝局', '原比', '花牌同乾', '跳重', '重肘', '則要荊茨', '天地局', '陰盛'])
  cases.push(['nanji', { nanjiPasswordCode: value }]);
const failures: string[] = [];
for (const [kind, options] of cases) {
  const response = await fetch(`http://127.0.0.1:8899/${kind}/pan`, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...base, ...options }), signal: AbortSignal.timeout(60_000) });
  const body = await response.json();
  if (!response.ok || body?.ResultCode !== 0 || !body.Result) throw Error(`${kind} reference unavailable`);
  try { validateKinastroOptions(kind, body.Result, options, date); }
  catch (error) { failures.push(`${kind} ${JSON.stringify(options)}: ${String(error)}`); }
}
if (failures.length) throw Error(`${failures.length} mismatches:\n${failures.join('\n')}`);
console.log(`${cases.length} reference option values accepted`);
