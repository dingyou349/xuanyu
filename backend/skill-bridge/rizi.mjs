/** Thin adapter: all calendar/BaZi/ranking/snapshot algorithms stay in skill. */
import { pathToFileURL } from 'node:url';
import path from 'node:path';

export async function runRizi(root, input) {
  const load = relative => import(pathToFileURL(path.join(root, 'horosa-skill/horosa-core-js/src', relative)).href);
  const [engine, snapshots, huangli] = await Promise.all([
    load('vendor/calendar/riziEngine.js'), load('vendor/calendar/riziSnapshot.js'), load('vendor/calendar/huangliDay.js'),
  ]);
  const persons = input.persons.map(person => ({ ...person, bazi: engine.personBazi({
    ...person, after23NewDay: input.after23NewDay, lateZiHourUseNextDay: input.lateZiHourUseNextDay,
  }) }));
  if (persons.some(person => !person.bazi)) throw Error('当事人八字未取数，本次不生成不完整评分');
  const result = engine.buildPersonalizedDates({ event: input.event, year: input.year, topN: input.topN, persons });
  const selectedYmd = input.selectedYmd ?? result.list[0]?.ymd ?? null;
  if (selectedYmd && !result.list.some(day => day.ymd === selectedYmd)) throw Error('所选日期不在当前榜单，请重新选择');
  const day = selectedYmd ? huangli.buildHuangliDay(...selectedYmd.split('-').map(Number)) : null;
  const text = snapshots.buildRiziSnapshotText({ event: input.event, year: input.year, persons, result, selectedYmd });
  return { persons, result, selectedYmd, day, snapshot_text: text, compute_sources: { rizi: 'horosa-skill-module' } };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  let raw = '';
  for await (const chunk of process.stdin) raw += chunk;
  try {
    const { root, input } = JSON.parse(raw);
    process.stdout.write(JSON.stringify(await runRizi(root, input)));
  } catch (error) {
    process.stderr.write(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
