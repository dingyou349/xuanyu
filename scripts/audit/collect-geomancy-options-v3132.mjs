#!/usr/bin/env node
// Collect representative synthetic cases from the locally running 3.13.2 reference.
// Usage: node scripts/audit/collect-geomancy-options-v3132.mjs <reference-root> <new-output-file>
import { writeFile } from 'node:fs/promises';
import { createReferenceClient } from './lib/reference-client.mjs';

const [referenceRoot, output] = process.argv.slice(2);
if (!referenceRoot || !output) throw Error('Expected reference root and a new output path');
const client = await createReferenceClient(referenceRoot);
const base = { date: '1990-01-01', time: '12:00:00', zone: '+08:00', lat: '31n14', lon: '121e28',
  year: 1990, month: 1, day: 1, hour: 12, minute: 0, second: 0, gender: true, hsys: 0,
  zodiacal: 0, ad: 1, castMethod: 'manual', seed: 19900101, question: 'audit' };
const cases = [
  ['default', {}],
  ['health', { questionType: 'health' }],
  ['house_override', { questionType: 'custom', quesitedHouse: 7 }],
  ['arabic_preset', { tradition: 'arabic_raml' }],
  ['arabic_overrides', { tradition: 'arabic_raml', direction: 'LTR', wrapHouses: false,
    reconciler: false, haltEnabled: false, namesSystem: 'greek', questionType: 'marriage' }],
  ['advanced_and_numbers', { direction: 'RTL', parityScope: 'mothers', housePlacement: 'angular',
    reconcilerMode: 'judge_querent_significator', compoundMode: 'reverse', numberSystem: 'abjad',
    namesSystem: 'arabic', zodiacSystem: 'planetary', ascSource: 'judge_figure', questionType: 'career',
    quesitedHouse: 10, castNumbers: '1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16' }],
  ['fresh_and_golden_dawn', { ascSource: 'fresh_points', parityScope: 'houses12', housePlacement: 'golden_dawn' }],
  ['astrological_projection', { houseProjection: 'astro_from_chart', markStyle: 'lines', houseSystem: 'quadrant' }],
  ['explicit_no_projection_l4', { houseProjection: 'sequential', readingScope: 'L4' }],
  ['follow_projection_l4', { readingScope: 'L4' }],
  ['fresh_seed_1', { seed: 1, ascSource: 'fresh_points' }],
  ['fresh_seed_7', { seed: 7, ascSource: 'fresh_points' }],
  ['fresh_seed_max', { seed: 2147483647, ascSource: 'fresh_points' }],
  ['fresh_with_numbers', { ascSource: 'fresh_points', castNumbers: '2 9 3 4 5 6 7 8 9 10 11 12 13 14 15 16' }],
  ...['european_planetary', 'european_modern', 'india_ramal', 'greek'].map(tradition => [`profile_${tradition}`, {tradition}]),
  ...['life', 'wealth', 'marriage', 'children', 'journey', 'religion', 'enemy', 'death'].map(questionType => [`question_${questionType}`, {questionType}]),
  ...['bindu', 'tablets'].map(markStyle => [`marks_${markStyle}`, {markStyle}]),
  ...['hebrew', 'yoruba'].map(namesSystem => [`names_${namesSystem}`, {namesSystem}]),
  ['number_planetary', {numberSystem:'planetary'}],
  ['zodiac_planetary_alt', {zodiacSystem:'planetary_alt'}],
  ['wrap_and_reverse', {wrapHouses:true, compoundMode:'reverse'}],
  ['unreconciled', {reconciler:false}],
  ...['L0', 'L1', 'L2'].map(readingScope => [`scope_${readingScope}`, {readingScope}]),
];
const selected = reading => ({
  profileId: reading.profileId, seed: reading.seed, question: reading.question,
  questionType: reading.questionType, primaryHouse: reading.primaryHouse,
  zodiacSystem: reading.zodiacSystem, readingScope: reading.readingScope,
  haltedOnFirstMother: reading.haltedOnFirstMother, settings: reading.settings,
  figures16: reading.figures16.map(({nameEn, dots}) => ({nameEn, dots})),
  houses: reading.houses.map(({house, figure, roles}) => ({house, nameEn: figure.nameEn, roles})),
  judge: reading.judge?.nameEn ?? null, reconciler: reading.reconciler?.nameEn ?? null,
  ascendantSign: reading.ascendantSign, ascendantFigure: reading.ascendantFigure?.nameEn ?? null,
  planetPlacement: reading.planetPlacement,
  buyut: reading.buyut == null ? null : {
    read_order: reading.buyut.read_order, daira_order: reading.buyut.daira_order,
    overview: reading.buyut.overview.map(({role, figure}) => ({role, figure: {
      int: figure.int, latin: figure.latin, bits: figure.bits,
      number: {system: figure.number.system, value: figure.number.value},
      display_name: figure.display_name, names_system: figure.names_system,
    }})),
  },
  astroErection: Object.fromEntries(['asc_source', 'figure', 'sign', 'house_system',
    'degenerate_to_whole_sign', 'signs'].map(key => [key, key === 'signs'
      ? (reading.astroErection?.signs ?? []).map(({house, sign}) => ({house, sign}))
      : reading.astroErection?.[key] ?? null])),
  technique: { ...Object.fromEntries(['perfection', 'aspect', 'prohibition', 'points_parity',
    'court_verdict'].map(key => [key, reading.technique?.[key] ?? null])),
    reconciler_parity: reading.technique?.reconciler_parity == null ? null :
      Object.fromEntries(['figure', 'points', 'parity', 'code', 'tradition_note'].map(key =>
        [key, reading.technique.reconciler_parity[key] ?? null])) },
});
const collected = [];
for (const [id, options] of cases) {
  const {status, data} = await client('/geomancy/reading', {...base, ...options}, true);
  if (status !== 200 || Number(data?.ResultCode) !== 0 || !data?.Result?.reading)
    throw Error(`${id}: reference did not return a reading (HTTP ${status}, ResultCode ${data?.ResultCode})`);
  collected.push({id, options, expected: selected(data.Result.reading)});
  console.log(`${id}: ${data.Result.reading.figures16.length} figures; target ${data.Result.reading.primaryHouse}`);
}
const fixture = { reference: '星阙 3.13.2 本地服务 /geomancy/reading', base,
  cases: collected };
await writeFile(output, JSON.stringify(fixture, null, 2) + '\n', {flag: 'wx'});
