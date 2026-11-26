"""Independent original Gochara, SBC and Tripataki functions and transit services.

Source chart objects are genuine Swiss kernels; only transport and clocks are
test-controlled. Production tables contain fixed source dictionaries only.
"""
import argparse
import copy
import datetime as clock_module
import hashlib
import json
from pathlib import Path
import sys
sys.dont_write_bytecode = True

NOW = '2026-10-11 12:34:56.123456'


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--reference-root', type=Path, required=True)
    parser.add_argument('--ephe-path', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--tables-output', type=Path, required=True)
    args = parser.parse_args()
    ref, out, tables = args.reference_root.resolve(), args.output.resolve(), args.tables_output.resolve()
    if out.is_relative_to(ref) or tables.is_relative_to(ref):
        raise SystemExit('Outputs must stay outside the read-only reference')
    sys.path[:0] = [str(ref/'astropy'), str(ref/'flatlib-ctrad2')]
    import jsonpickle
    import swisseph
    from flatlib import const
    from flatlib.ephem import swe
    from astrostudy.india import gochara, sarvatobhadra, tripataki
    from astrostudy.india import jyotish_engine as source
    from astrostudy.india.india_chart_kernel import IndiaChartKernel
    from astrostudy.india.varga import apply_varga_chart
    from websrv.webindiasrv import IndiaAstroSrv
    if swisseph.version != '2.10.03':
        raise SystemExit('Wrong Swiss version')
    swe.setPath(str(args.ephe_path.resolve()))
    real_datetime = clock_module.datetime

    class FrozenDatetime(real_datetime):
        @classmethod
        def now(cls, tz=None):
            value = real_datetime.fromisoformat(NOW)
            return value if tz is None else value.replace(tzinfo=tz)

    clock_module.datetime = FrozenDatetime
    source.datetime = FrozenDatetime

    def encode(value):
        return json.loads(jsonpickle.encode(value, unpicklable=False, make_refs=False))

    pure = []

    def record(method, params, module=gochara):
        row = {'id': f'{method}-{len(pure)}', 'method': method, 'params': params}
        try:
            row['expected'] = encode(getattr(module, method)(**params))
        except Exception as error:
            row['error'] = str(error)
        pure.append(row)

    signs = const.LIST_SIGNS
    planets = gochara.GOCHARA_PLANETS
    av = {'available': True,
          'bhinna': {pid: {sign: (i+j) % 9 for i, sign in enumerate(signs)} for j, pid in enumerate(planets)},
          'sarva': {sign: 22+i for i, sign in enumerate(signs)}}
    for natal in range(12):
        for rotation in range(12):
            transits = {pid: signs[(i*3+rotation) % 12] for i, pid in enumerate(planets)}
            naks = {pid: (i*4+rotation) % 27+1 for i, pid in enumerate(planets)}
            for blockers in ('all', 'exclude_nodes'):
                record('compute_gochara', {
                    'natal_moon_sign': signs[natal], 'natal_lagna_sign': signs[(natal+5) % 12],
                    'natal_sun_sign': signs[(natal+3) % 12], 'transit_signs': transits,
                    'ashtakavarga': av, 'transit_date': '2027/04/15',
                    'natal_moon_nak_index': natal+1, 'natal_lagna_nak_index': 27-natal,
                    'transit_naks': naks, 'vedha_blockers': blockers})
    for moon in (None, '', 'unknown', 'Aries'):
        for ts in ({}, {'Sun': 'unknown'}, {'Moon': None}, {'Uranus': 'Aries'}):
            record('compute_gochara', {'natal_moon_sign': moon, 'natal_lagna_sign': None,
                                       'transit_signs': ts, 'transit_naks': {'Moon': 'bad'}})
    for ref_sign in signs+[None, 'bad']:
        for target_sign in signs+[None, 'bad']:
            record('house_from', {'reference_sign': ref_sign, 'target_sign': target_sign})
        for house in (-27, 0, 1, 12, 13, 27, '１_２', '9'*4300, 'bad', None):
            record('sign_at_house', {'reference_sign': ref_sign, 'house': house})
    for bav in (None, -1, 0, 3, 3.999, 4, 4.999, 5, 8):
        for sav in (None, 24, 24.999, 25, 30, 30.001, 31):
            record('av_transit_verdict', {'bav_bindu': bav, 'sav_bindu': sav})
    for moon in range(1, 28):
        record('special_nakshatras', {'natal_moon_nak_index': moon})
        for target in range(1, 28):
            record('tara_bala', {'natal_moon_nak_index': moon, 'transit_planet_nak_index': target})
        for planet in planets+['Uranus']:
            record('nakshatra_aspects_from', {'planet': planet, 'transit_nak_index': moon})
            record('latta_afflicts', {'planet': planet, 'transit_nak_index': moon,
                                    'natal_moon_nak_index': (moon+17) % 27+1,
                                    'natal_lagna_nak_index': (moon+7) % 27+1})
    integer_values = [None, False, True, -1, 0, 1, 12, 27, 28, 1.99, ' 12 ', '１_２',
                      '٢٧', '9'*4300, '9'*4301, [], {}, 'bad']
    for value in integer_values:
        record('special_nakshatras', {'natal_moon_nak_index': value})
        record('murthi_for_house', {'transit_moon_house_from_natal_moon': value})
        record('tara_bala', {'natal_moon_nak_index': value, 'transit_planet_nak_index': 27})
        record('nak_at_count', {'reference_nak': 1, 'count': value, 'forward': False})
    for index in range(-28, 56):
        record('ring_cell', {'i': index}, sarvatobhadra)
        for ops in (None, [], ['sammukha'], ['vertical', 'horizontal'], ['konaMain', 'konaAnti']):
            record('vedha_ring_targets', {'i': index, 'ops': ops}, sarvatobhadra)
    for row in range(-1, 10):
        for col in range(-1, 10):
            record('ring_index', {'cell': [row, col]}, sarvatobhadra)
    for index in range(28):
        record('compute_sbc', {'natal_refs': {'moon': index+1, 'lagna': 28-index, 'custom': None},
                              'transit_nak28': {pid: (index+j*3) % 28+1 for j, pid in enumerate(planets)}},
               sarvatobhadra)
    for value in integer_values:
        record('compute_sbc', {'natal_refs': None, 'transit_nak28': {'Moon': value}}, sarvatobhadra)
    for center in signs+[None, 'bad']:
        months = [{'index': k+1, 'label': f'2027-{k+1:02d}-15',
                   'signs': {pid: signs[(k+j) % 12] for j, pid in enumerate(planets)}} for k in range(12)]
        for blockers in ('all', 'exclude_nodes'):
            record('build_tripataki', {'months': months, 'centers': {'moon': center, 'saturn': 'Aquarius'},
                                      'vedha_blockers': blockers}, tripataki)

    base = {'date': '1987/9/4', 'time': '23:48:51', 'zone': '+05:30', 'lat': 19.076, 'lon': 72.8777,
            'indiaHsys': 0, 'indiaAyanamsa': 'lahiri', 'nodeType': 'mean'}
    cases = []
    srv = IndiaAstroSrv()
    settings = [({}, 1), ({}, 9), ({}, 30), ({}, 60)]
    settings += [({'indiaHsys': h, 'transitDate': '2027/4/15'}, 9) for h in (0, 3, 5, 7, 8, 13, 20, 24)]
    settings += [({'indiaAyanamsa': mode, 'dashaVariants': {'vedhaBlockers': vb}}, 9)
                 for mode in ('lahiri', 'raman', 'true_citra', 'fagan_bradley') for vb in ('all', 'exclude_nodes')]
    settings += [(data, 9) for data in (
        {'date': '-43/3/15', 'zone': 0, 'lat': 41.9, 'lon': 12.5}, {'date': '1400/3/1'},
        {'date': '2026/6/21', 'lat': 78.2}, {'time': '00:00:00', 'zone': 0, 'lat': 0, 'lon': 0},
        {'transitDate': '1400/3/1'}, {'transitDate': '-43/3/15'}, {'transitDate': 'bad'},
        {'transitDate': None}, {'transitDate': ''}, {'transitDate': False}, {'transitDate': 0})]
    for index, (custom, varga) in enumerate(settings):
        data = dict(base, **custom)
        data.update(tradition=False, predictive=False, zodiacal=1,
                    hsys=data.get('indiaHsys', data.get('hsys', 0)),
                    siderealMode=data.get('indiaAyanamsa', data.get('ayanamsa', data.get('siderealMode', 'lahiri'))))
        natal = IndiaChartKernel(data)
        display = copy.deepcopy(natal)
        if varga != 1:
            apply_varga_chart(display, varga)
        jyotish = {'ashtakavarga': source.JyotishEngine(display, chartnum=varga,
                                                       d1_perchart=natal if varga != 1 else None).ashtakavarga()}
        context = srv._transit_context(data)
        expected = {'gochara': encode(srv._compute_gochara(data, natal, jyotish, context)),
                    'sarvatobhadra': encode(srv._compute_sarvatobhadra(natal, context))}
        cases.append({'id': f'service-{index}', 'params': data, 'chartnum': varga, 'nowLocal': NOW,
                      'd1': encode(natal.to_response(data)), 'jyotish': jyotish, 'expected': expected})
    files = ['astropy/astrostudy/india/'+name+'.py' for name in
             ('gochara', 'sarvatobhadra', 'tripataki', 'india_chart_kernel', 'jyotish_engine',
              'primitives', 'nakshatra_data', 'dasha_variants')]
    files += ['astropy/astrostudy/nakshatra.py', 'astropy/websrv/webindiasrv.py',
              'flatlib-ctrad2/flatlib/const.py']
    hashes = {file: hashlib.sha256((ref/file).read_bytes()).hexdigest() for file in files}
    dictionaries = {name: encode(getattr(gochara, name)) for name in
                    ('PLANET_CN', 'SIGN_CN', 'NODE_PROXY', 'GOCHARA_GOOD_HOUSES', 'VEDHA_PAIRS',
                     'TARA_NAMES', 'SPECIAL_NAKSHATRA_DEFS', 'NAKSHATRA_ASPECTS', 'LATTA_RULES',
                     'MURTHI_BY_HOUSE', 'SADE_SATI_PHASE')}
    dictionaries['nak28Names'] = sarvatobhadra.nak28_list()
    dictionaries['flagGroups'] = encode(tripataki.FLAG_GROUPS)
    tables.parent.mkdir(parents=True, exist_ok=True)
    tables.write_text(json.dumps({'sourceHashes': hashes, 'tables': dictionaries}, ensure_ascii=False,
                                separators=(',', ':'))+'\n', encoding='utf-8')
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps({'sourceHashes': hashes, 'nowLocal': NOW, 'pureCases': pure,
                              'cases': cases}, ensure_ascii=False, separators=(',', ':'))+'\n', encoding='utf-8')
    print(f'Recorded {len(pure)} pure outputs and {len(cases)} actual service contexts, {out.stat().st_size} bytes')


if __name__ == '__main__':
    main()
