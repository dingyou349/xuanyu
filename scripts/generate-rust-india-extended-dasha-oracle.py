"""Record complete actual-source extended dashas; Python is test tooling only."""
import argparse
import copy
import hashlib
import itertools
import json
import math
from pathlib import Path
import random
import sys
sys.dont_write_bytecode = True


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--reference-root', type=Path, required=True)
    parser.add_argument('--ephe-path', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    reference = args.reference_root.resolve()
    if args.output.resolve().is_relative_to(reference):
        raise SystemExit('Read-only reference output rejected')
    sys.path.insert(0, str(reference / 'flatlib-ctrad2'))
    sys.path.insert(0, str(reference / 'astropy'))
    import jsonpickle
    import swisseph
    from flatlib import const
    from flatlib.ephem import swe
    from astrostudy.india import dasha_extended as source
    from astrostudy.india import jyotish_engine as engine_source
    from astrostudy.india.dasha_variants import VARIANT_SPECS
    from astrostudy.india.india_chart_kernel import IndiaChartKernel, INDIA_AYANAMSA_MODES
    from astrostudy.india.varga import apply_varga_chart, VARGA_VARIANT_CHOICES
    if swisseph.version != '2.10.03':
        raise SystemExit('Swiss version mismatch')
    swe.setPath(str(args.ephe_path.resolve()))
    files = ['astropy/astrostudy/india/' + name for name in
             ('dasha_extended.py', 'jyotish_engine.py', 'dasha_variants.py', 'rasi_dasha.py',
              'primitives.py', 'india_chart_kernel.py', 'varga.py', 'upagraha.py', 'supplementary_lagna.py', 'arudha.py')]
    files += ['astropy/astrostudy/nakshatra.py', 'flatlib-ctrad2/flatlib/datetime.py',
              'flatlib-ctrad2/flatlib/utils.py', 'flatlib-ctrad2/flatlib/chart.py',
              'flatlib-ctrad2/flatlib/ephem/eph.py', 'flatlib-ctrad2/flatlib/ephem/swe.py']
    files += ['flatlib-ctrad2/flatlib/' + name for name in
              ('angle.py', 'const.py', 'geopos.py', 'object.py', 'lists.py', 'dignities/essential.py', 'dignities/tables.py')]
    files += [str(path.relative_to(reference)).replace('\\', '/')
              for path in sorted((reference/'astropy/astrostudy/india/jyotish_parts').glob('*.py'))]
    before = {file: hashlib.sha256((reference/file).read_bytes()).hexdigest() for file in files}
    globals_before = (source.YEAR_MODE, source.AD_START, source.CHARA_VARIANT)
    def encode(value):
        return json.loads(jsonpickle.encode(value, unpicklable=False, make_refs=False))
    cases, pure_cases = [], []
    def pure(name, *values, **kwargs):
        row = {'name': name, 'args': encode(values), 'kwargs': encode(kwargs)}
        try:
            if name == 'build_nakshatra_dasha':
                actual = source.build_nakshatra_dasha(source.CONDITIONAL_SPEC_BY_KEY[values[0]], *values[1:], **kwargs)
            elif name == 'seed_index':
                spec = source.CONDITIONAL_SPEC_BY_KEY[values[0]]
                actual = spec.seed_fn(values[1], spec.lords)
            elif name == 'lord_dicts':
                actual = source.CONDITIONAL_SPEC_BY_KEY[values[0]].lord_dicts()
            elif name in ('_count_seed_fn', '_count_seed_fn_reverse'):
                actual = getattr(source, name)(values[0])(values[1], values[2])
            else:
                actual = getattr(source, name)(*values, **kwargs)
            row['expected'] = encode(actual)
        except Exception as exc:
            row['expectedError'] = type(exc).__name__
        pure_cases.append(row)
    rng = random.Random(2026101141)
    def adjacent(value):
        return (math.nextafter(float(value), -math.inf), float(value), math.nextafter(float(value), math.inf))
    numeric = [None, False, True, 0, -1, 1, 1.5, '1', '１_２', '1.0', 'bad', [], {}, '', ' ٣.٥ ', '1__2']
    for mode in [None, False, 0, '', 'julian', 'solar', 'savana', 'tropical', 'sidereal', 'bad', [], {}, ['julian']]:
        pure('year_days', mode)
    for days in numeric + ['nan', 'NaN', '+INF', '-Infinity', '1e999', '-１e９９９'] + [365.25, 365.2425, 360, 365.2422, 365.2563] + list(adjacent(365.25 + 1e-6)):
        pure('year_mode_of', days)
    for key in list(source.LORD_ID) + ['unknown', None, False, 7, [], {}]:
        pure('_lord_dict', key, 7)
    pure('_validate_totals')
    for name in ('_count_seed_fn', '_count_seed_fn_reverse'):
        for start, index in itertools.product((None, False, True, 1, 8, 22, 27, '１_２', 'bad'), (None, False, 1, 9, -1, 3.5, '٣', 'bad')):
            pure(name, start, index, list(range(8)))
        for lords in (None, False, [], {}, [1], '日月星', {'Sun': 1}):
            pure(name, 1, 27, lords)
    predicates = ['_cond_day_krishna_or_night_shukla', '_cond_lagna_venus_navamsa',
                  '_cond_lagna_cancer_d12_cancer', '_cond_lagna_vargottama', '_cond_tenth_lord_in_tenth',
                  '_cond_lagna_lord_in_1_or_7', '_cond_sun_in_lagna', '_cond_day_sunhora_or_night_moonhora']
    contexts = [None, {}, False, [], 'bad']
    contexts += [{'is_day': day, 'paksha': paksha, 'lagna_hora': hora}
                 for day, paksha, hora in itertools.product((None, False, True, 0, 1, '', 'bad', []),
                                                           (None, 'Shukla', 'Krishna', 'bad'),
                                                           (None, 'Sun', 'Moon', 'bad'))]
    contexts += [{'lagna_sign': a, 'd9_lagna_sign': b, 'd12_lagna_sign': c}
                 for a, b, c in itertools.product(('Aries', 'Cancer', None), ('Aries', 'Taurus', 'Libra', None), ('Cancer', 'Aries', None))]
    for key in ('lagna_is_vargottama', 'tenth_lord_in_tenth', 'lagna_lord_in_1_or_7', 'sun_in_lagna'):
        contexts += [{key: value, 'lagna_sign': 'Aries', 'd9_lagna_sign': 'Aries'} for value in numeric]
    contexts += [{'lagna_sign': a, 'd9_lagna_sign': b}
                 for a,b in [(False,0), (True,1), (1,1.0), ([False],[0]), ({'key':True},{'key':1})]]
    for ctx in contexts:
        for predicate in predicates:
            pure(predicate, ctx)
    for key, spec in source.CONDITIONAL_SPEC_BY_KEY.items():
        pure('lord_dicts', key)
        if spec.seed_fn:
            for index in list(range(-5, 35)) + numeric + ['9'*400, -10**40]:
                pure('seed_index', key, index)
        for index in range(1, 28):
            ctx = {'is_day': index%2 == 0, 'paksha': 'Krishna', 'd9_lagna_sign': 'Taurus',
                   'lagna_sign': 'Cancer', 'd12_lagna_sign': 'Cancer', 'lagna_is_vargottama': index%3 == 0,
                   'tenth_lord_in_tenth': True, 'lagna_lord_in_1_or_7': True, 'sun_in_lagna': True, 'lagna_hora': 'Sun'}
            pure('build_nakshatra_dasha', key, 280.5, index, (index%7)/7, ctx=ctx)
        for depth in (0, 1, 2, 3, 4):
            # Deeper trees exercise both actual child orders; null/invalid
            # start metadata is already independently checked at lower depth.
            for ad_start in (('next',) if depth == 4 else ('self', 'next') if depth == 3 else (None, 'self', 'next', 'bad', False)):
                pure('build_nakshatra_dasha', key, 280.5, 22, 0.31, ctx={}, ad_start=ad_start, max_depth=depth)
        for field in ('moon_nak_index', 'moon_nak_remaining_ratio', 'year_length_days', 'ctx', 'moon_nak_name', 'max_depth', 'ad_start'):
            for value in numeric:
                values = [key, 280.5, 22, 0.5]
                kw = {}
                if field == 'moon_nak_index': values[2] = value
                elif field == 'moon_nak_remaining_ratio': values[3] = value
                else: kw[field] = value
                pure('build_nakshatra_dasha', *values, **kw)
    for index in range(1, 29):
        pure('shashtihayani_seed_index', index, source.SHASHTIHAYANI.lords)
    for lon in [v for center in (0, 276.6666666666667, 280.8888888888889, 360) for v in adjacent(center)] + numeric:
        for name in (None, 'Abhijit', 'unknown', 'Ashwini', False, [], {}):
            pure('shashtihayani_seed_index', 22, source.SHASHTIHAYANI.lords, moon_lon=lon, moon_nak_name=name)
    for offset, depth in itertools.product((-1, 0, 1, 2), (1, 2, 3, 4)):
        lords = source.SHASHTIHAYANI.lord_dicts()
        pure('_sub_periods', lords, 60, lords[3], 6.0, depth, offset)
    lords = source.SHASHTIHAYANI.lord_dicts()
    for field in (0,1,2,3,4,5):
        for value in numeric:
            sub_args = [lords, 60, lords[3], 6.0, 3, 0]
            sub_args[field] = value
            pure('_sub_periods', *sub_args)
    signs = {pid: const.LIST_SIGNS[(i*2+1)%12] for i, pid in enumerate(engine_source.JYOTISH_PLANETS)}
    lons = {pid: 30*const.LIST_SIGNS.index(signs[pid]) + i*3.01 for i, pid in enumerate(signs)}
    for sign in const.LIST_SIGNS + ['unknown', None, False, 0, [], {}]:
        pure('_chara_direction', sign)
        pure('_chara_lord', sign, signs, lons)
        for count in (None, -1, 1, 1.0, True, False, '1'):
            pure('chara_period_years', sign, signs, lons, count_direction=count)
        for direction in (-1, 1):
            pure('_chara_antardashas', sign, direction, signs, lons, antar_first='dasa_sign_last')
    for variant, antars in itertools.product((None, 'classic', 'stronger', False, [], {}), (False, True)):
        pure('chara_dasha', 'Scorpio', signs, lons, variant=variant, with_antardashas=antars)
    basic = {'lagna_sign': 'Aries', 'planet_signs': signs, 'planet_lons': lons,
             'moon_lon': 280.5, 'moon_nak_index': 22, 'moon_nak_name': 'Shravana', 'moon_nak_remaining_ratio': 0.37}
    for index in range(32):
        pure('build_all_conditional_dashas', 280.5, index, 0.5, ctx=contexts[5 + index])
    for field in ('lagna_sign', 'planet_signs', 'planet_lons', 'moon_lon', 'moon_nak_index', 'moon_nak_name',
                  'moon_nak_remaining_ratio', 'conditionContext', 'year_length_days', 'charaVariant', 'dashaVariants'):
        for value in numeric:
            pure('build_extended_dashas', dict(basic, **{field: value}))
    for seed, variant, direction, dignity, first in itertools.product(const.LIST_SIGNS, ('classic', 'stronger'),
            ('lagna_parity_sign', 'ninth_foot'), ('plus_minus_one', 'none'), ('dasa_sign_first', 'dasa_sign_last')):
        # Chara school combinations do not alter the already-covered eight
        # conditional arrays, so test their aggregate missing-moon branch here.
        pure('build_extended_dashas', dict(basic, lagna_sign=seed, charaVariant=variant, moon_nak_index=None,
            dashaVariants={'charaDirection': direction, 'charaDignity': dignity, 'rasiAntarFirst': first}))
    pure('build_extended_dashas', {})
    pure('build_extended_dashas', {'lagna_sign': 'Aries'})
    base = {'date': '1987/09/04', 'time': '23:48:51', 'zone': '+05:30', 'ad': 1, 'lat': 19.076, 'lon': 72.8777,
            'indiaAyanamsa': 'lahiri', 'indiaHsys': 0, 'nodeType': 'mean'}
    def compact(kernel, params):
        response = encode(kernel.to_response(params))
        response['chart'] = {key: response['chart'][key] for key in ('objects', 'date', 'geo', 'isDiurnal')}
        return {'params': response['params'], 'chart': response['chart']}
    def record(case_id, params=None, chartnum=1, variant=None, mutate=None):
        params = dict(base, **(params or {}))
        display = IndiaChartKernel(params)
        d1 = copy.deepcopy(display) if chartnum != 1 else display
        if chartnum != 1:
            apply_varga_chart(display, chartnum, variant)
        display_json, d1_json = compact(display, params), compact(d1, params)
        if mutate:
            mutate(display, d1)
            for kernel, data in ((display, display_json), (d1, d1_json)):
                data['chart']['objects'] = encode(list(kernel.chart.objects) + list(kernel.chart.angles))
                data['chart']['geo'] = encode(kernel.chart.pos)
                data['chart']['date'] = encode(kernel.dateTime)
        engine = engine_source.JyotishEngine(display, chartnum=chartnum, d1_perchart=d1 if chartnum != 1 else None,
                dasha_seed=params.get('dashaSeed'), dasha_year_days=params.get('dashaYearLength'), dasha_variants=params.get('dashaVariants'))
        row = {'id': case_id, 'params': params, 'display': display_json, 'd1': d1_json,
               'nativeKernel': mutate is None, 'chartnum': chartnum, 'variant': variant}
        try:
            row['resolvedSeedLon'] = encode(engine._dasha_seed_lon())
            row['conditionContext'] = encode(engine._dasha_condition_context())
            row['expected'] = encode(engine.extended_dashas())
        except Exception as exc:
            row['expectedError'] = type(exc).__name__
        cases.append(row)
    record('default')
    seeds = [None, False, '', 'moon', 'asc', 'lagna', 'sun', 'mars', 'mercury', 'jupiter', 'venus', 'saturn',
             'rahu', 'ketu', 'bhavalagna', 'horalagna', 'ghatikalagna', 'ghatilagna', 'sreelagna',
             'gulika', 'mandi', 'kala', 'mrityu', 'artha', 'yama', 'dhuma', 'vyatipata', 'parivesha',
             'indrachapa', 'upaketu', 'maandi', 'arthaprahara', 'yamaghantaka', 'pranapada', 'none',
             'unknown', 'SUN', True, 1, 7.0, ['Moon'], {'seed': 'Moon'}, 0, [], {}]
    for seed in seeds:
        record('seed-' + repr(seed), {'dashaSeed': seed}, chartnum=9)
    for key, spec in VARIANT_SPECS.items():
        for value in spec['values']:
            record('variant-' + key + '-' + value, {'dashaVariants': {key: value}})
    for year in [None, False, True, 0, 365.25, 365.2425, 360, 365.2422, 365.2563, '３６０', '365.25', 'bad', 'NaN', 'Infinity', [], {}] + list(adjacent(365.25 + 1e-6)):
        record('year-' + repr(year), {'dashaYearLength': year})
    for ayan in INDIA_AYANAMSA_MODES:
        record('ayan-' + ayan, {'indiaAyanamsa': ayan})
    for house in range(8): record('house-' + str(house), {'indiaHsys': house})
    for chartnum in (2, 3, 9, 12, 24, 30, 60): record('D' + str(chartnum), chartnum=chartnum)
    for chartnum, variants in VARGA_VARIANT_CHOICES.items():
        for variant in variants: record(f'D{chartnum}-{variant}', chartnum=chartnum, variant=variant)
    for label, params in [('polar', {'lat': 78.2232, 'lon': 15.6469, 'date': '2024/06/21', 'time': '12:00:00'}),
            ('south-polar', {'lat': -78, 'date': '2024/12/21'}), ('BC', {'date': '0500/01/01', 'ad': -1}),
            ('julian', {'date': '1500/02/19', 'calendar': 'julian'}), ('zero', {'time': '00:00:00', 'zone': '+00:00'})]:
        record(label, params)
    for i in range(32):
        record('random-' + str(i), {'date': f'{rng.randint(1800,2100)}/{rng.randint(1,12):02d}/{rng.randint(1,28):02d}',
               'time': f'{rng.randrange(24):02d}:{rng.randrange(60):02d}:17', 'lat': rng.uniform(-60,60),
               'lon': rng.uniform(-170,170), 'nodeType': rng.choice(['mean','true'])}, chartnum=rng.choice([1,2,9,30]))
    for index in range(109):
        for lon in adjacent(index * (360.0/108.0)):
            def mutate(display, d1, lon=lon): d1.chart.get(const.ASC).relocate(lon % 360.0)
            record('asc-boundary-' + repr(lon), chartnum=9, mutate=mutate)
    for center in [index * (360.0/27.0) for index in range(28)] + [276.6666666666667, 280.8888888888889, 180.0]:
        for lon in adjacent(center):
            def mutate(display, d1, lon=lon): d1.chart.get(const.MOON).relocate(lon % 360.0)
            record('moon-boundary-' + repr(lon), mutate=mutate)
    for missing in engine_source.JYOTISH_PLANETS + [const.ASC, const.MC]:
        def mutate(display, d1, missing=missing):
            d1.chart.objects.content = {key: value for key,value in d1.chart.objects.content.items() if key != missing}
            d1.chart.angles.content = {key: value for key,value in d1.chart.angles.content.items() if key != missing}
        record('missing-' + missing, mutate=mutate)
    for pid in (const.ASC, const.MOON, const.SUN, const.MARS, const.MC):
        for field in ('lon', 'sign', 'lat'):
            for value in (None, 'bad', '1_2.34', 'NaN', 'Infinity', False, [], {}):
                def mutate(display, d1, pid=pid, field=field, value=value): setattr(d1.chart.get(pid), field, value)
                record('malformed-' + pid + '-' + field + '-' + repr(value), chartnum=9, mutate=mutate)
    for value in (None, 'bad', '33.5', False):
        def mutate(display, d1, value=value): d1.pos.lat = value
        record('latitude-' + repr(value), mutate=mutate)
    for value in (None, False, True, 0, 1.5, 'bad', '33.5'):
        def mutate(display, d1, value=value): display.dateTime.date.jdn = value
        record('display-weekday-' + repr(value), chartnum=9, mutate=mutate)
    for pid in (const.ASC, const.MOON, const.SUN):
        for field in ('lon', 'sign'):
            for seed in ('moon', 'asc', 'sun', 'bhavalagna'):
                def mutate(display, d1, pid=pid, field=field): setattr(d1.chart.get(pid), field, None)
                record('null-' + pid + '-' + field + '-seed-' + seed, {'dashaSeed': seed}, chartnum=9, mutate=mutate)
    record('ignore-injected-context', {'conditionContext': {'sun_in_lagna': True, 'lagna_is_vargottama': True},
                                     '_dashaConditionContext': {'tenth_lord_in_tenth': True}}, chartnum=30)
    after = {file: hashlib.sha256((reference/file).read_bytes()).hexdigest() for file in files}
    if before != after or globals_before != (source.YEAR_MODE, source.AD_START, source.CHARA_VARIANT):
        raise SystemExit('Reference source hashes or source globals changed')
    result = {'generator': Path(__file__).name, 'pythonVersion': sys.version.split()[0], 'swissephVersion': swisseph.version,
              'provenance': 'Actual original complete dasha_extended and JyotishEngine.extended_dashas/context functions',
              'sources': [{'file': file, 'sha256': digest} for file,digest in after.items()],
              'sourceHashesVerifiedAfterRecording': True,
              'coldState': {'independentKernelPerCase': True, 'referenceBytecodeWritesDisabled': True,
                            'globalsBefore': list(globals_before), 'globalsAfter': list(globals_before)},
              'cases': cases, 'pureCases': pure_cases}
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, ensure_ascii=False, separators=(',', ':'), allow_nan=False) + '\n', encoding='utf-8')
    print(f'Recorded {len(cases)} wrappers ({sum(c["nativeKernel"] for c in cases)} actual kernels), {len(pure_cases)} pure functions, {len(after)} source hashes')


if __name__ == '__main__': main()
