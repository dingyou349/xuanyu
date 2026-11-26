"""Project recorded reference responses onto the existing native test scopes.

This reads recordings, not the native implementation or the reference engines.
Original fixtures and full recordings are never changed. Every input and row
order is checked before a deterministic gzip is written to a new path.
"""
import argparse
import gzip
import hashlib
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
INPUTS = {
    'ephemeris': 'web/src-tauri/test-data/ephemeris-oracle.json',
    'objects': 'web/src-tauri/test-data/western-objects-oracle.json',
    'lots': 'rust/horosa-western/test-data/western-lots-oracle.json',
    'bazi': 'web/src-tauri/test-data/bazi-calendar-oracle.json',
    'india': 'rust/horosa-india/test-data/india-coordinator-oracle.json',
}


def digest(path):
    result = hashlib.sha256()
    with path.open('rb') as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b''):
            result.update(chunk)
    return result.hexdigest()


def header(path):
    lines = []
    with path.open(encoding='utf-8') as stream:
        for line in stream:
            if line.startswith('  "observations": {'):
                break
            lines.append(line)
        else:
            raise ValueError(f'{path}: missing observations')
    return json.loads(''.join(lines).rstrip().removesuffix(',') + '\n}')


def rows(path, wanted):
    """Stream the recorder's indented JSON one case at a time."""
    family = section = None
    buffer = None
    with path.open(encoding='utf-8') as stream:
        for line in stream:
            if buffer is not None:
                buffer.append(line)
                if line.startswith('        }'):
                    yield family, section, json.loads(''.join(buffer).rstrip().removesuffix(','))
                    buffer = None
                continue
            for name in INPUTS:
                if line.startswith(f'    "{name}": {{'):
                    family, section = name, None
                    break
            else:
                if family not in wanted:
                    continue
                for name in ('cases', 'rejectedCases', 'boundaryCases', 'floatParsing'):
                    if line.startswith(f'      "{name}": ['):
                        section = name
                        break
                else:
                    if section and line.startswith('      ]'):
                        section = None
                    elif section and line.startswith('        {'):
                        buffer = [line]
    if buffer is not None:
        raise ValueError(f'{path}: incomplete case')


def bazi_metadata(path):
    lines = ['{\n']
    with path.open(encoding='utf-8') as stream:
        for line in stream:
            if line.startswith('    "bazi": {'):
                break
        else:
            raise ValueError('missing Java metadata')
        for line in stream:
            if line.startswith('      "cases": ['):
                break
            lines.append(line)
        else:
            raise ValueError('missing Java cases')
    return json.loads(''.join(lines).rstrip().removesuffix(',') + '\n}')


def same(a, b):
    if isinstance(a, bool) or isinstance(b, bool):
        return type(a) is type(b) and a == b
    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        return math.isfinite(a) and math.isfinite(b) and abs(a - b) < 1e-8
    if isinstance(a, list) and isinstance(b, list):
        return len(a) == len(b) and all(same(x, y) for x, y in zip(a, b))
    if isinstance(a, dict) and isinstance(b, dict):
        return a.keys() == b.keys() and all(same(a[k], b[k]) for k in a)
    return type(a) is type(b) and a == b


def india_subset(current, old, label):
    out = {}
    for key, want in old.items():
        # The former coordinator created this synthetic field; the current
        # reference service deliberately omits it. Its helper is separately tested.
        if key == 'shadbala':
            if key in current:
                raise ValueError(f'{label}: shadbala unexpectedly present in source')
            continue
        if key not in current:
            raise ValueError(f'{label}: source missing previously asserted {key}')
        if key == 'jyotishByVarga':
            out[key] = {number: india_subset(current[key][number], child, f'{label}/D{number}')
                        for number, child in want.items()}
        elif key == 'dasha':
            out[key] = {name: current[key][name] for name in want}
        else:
            out[key] = current[key]
    return out


def project(full, india, output):
    old = {key: json.loads((ROOT / path).read_text(encoding='utf-8')) for key, path in INPUTS.items()}
    full_header, india_header = header(full), header(india)
    for name, path in INPUTS.items():
        capture = india_header if name == 'india' else full_header
        if capture['inputHashes'][path] != digest(ROOT / path):
            raise ValueError(f'input changed since capture: {path}')
    if full_header['sampleOnly'] or india_header['sampleOnly'] or full_header['failures'] or india_header['failures']:
        raise ValueError('recording is incomplete or has recorder failures')

    result = {'provenance': {'fullCaptureSha256': digest(full), 'indiaClockCaptureSha256': digest(india),
                              'fullCapture': full_header, 'indiaClockCapture': india_header,
                              'java': bazi_metadata(full)},
              'ephemeris': [], 'objects': [], 'objectsRejected': [], 'lotsChanged': [], 'bazi': [], 'india': []}
    indices = {key: 0 for key in INPUTS}
    object_rejected = 0
    changed = []
    for family, section, row in rows(full, set(INPUTS) - {'india'}):
        if section not in ('cases', 'rejectedCases'):
            continue
        if family == 'objects' and section == 'rejectedCases':
            prior = old[family][section][object_rejected]
            object_rejected += 1
        elif section != 'cases':
            continue
        else:
            prior = old[family]['cases'][indices[family]]
            indices[family] += 1
        if row['id'] != prior['id'] or row.get('request', row.get('params')) != prior['params']:
            raise ValueError(f'{family}/{section}: input or ordering changed at {row["id"]}')
        if family != 'bazi' and not row['sourceSucceeded']:
            if family == 'objects' and section == 'rejectedCases':
                result['objectsRejected'].append(row)
                continue
            raise ValueError(f'{family}/{row["id"]}: source computation failed')
        if family == 'ephemeris':
            result[family].append({'id': row['id'], 'params': row['params'], 'value': row['value']})
        elif family == 'objects':
            key = 'objectsRejected' if section == 'rejectedCases' else 'objects'
            result[key].append(row)
        elif family == 'lots':
            value = row['value']
            if not same(value['isDiurnal'], prior['isDiurnal']) or not same(value['expected'], prior['expected']):
                changed.append(row['id'])
                result['lotsChanged'].append({'id': row['id'], 'params': row['params'],
                                              'isDiurnal': value['isDiurnal'], 'expected': value['expected']})
        elif family == 'bazi':
            item = {k: row[k] for k in ('id', 'request', 'httpStatus', 'resultCode') if k in row}
            if row.get('transportError'):
                raise ValueError(f'Java transport failure: {row["id"]}')
            if row.get('httpStatus') == 200 and row.get('resultCode') == 0:
                source = row['result']['bazi']
                item['bazi'] = {'timeOffset': source['timeOffset'], 'directAge': source['directAge'],
                    'nongli': {k: source['nongli'][k] for k in ('clockTime', 'solarTime')},
                    'fourColumns': {name: {'stem': {'cell': source['fourColumns'][name]['stem']['cell']},
                                            'branch': {'cell': source['fourColumns'][name]['branch']['cell']}}
                                    for name in ('year', 'month', 'day', 'time')},
                    'direction': [{'age': x['age'], 'startYear': x['startYear'],
                                   'mainDirect': {'ganzi': x['mainDirect']['ganzi']}} for x in source['direction']]}
            else:
                item['error'] = row.get('result')
            result[family].append(item)

    for family in ('ephemeris', 'objects', 'lots', 'bazi'):
        if indices[family] != len(old[family]['cases']):
            raise ValueError(f'{family}: missing cases {indices[family]}')
    if object_rejected != len(old['objects']['rejectedCases']) or changed != ['random-21', 'random-41', 'random-46']:
        raise ValueError(f'object errors or lots drift changed: {object_rejected}, {changed}')

    for family, section, row in rows(india, {'india'}):
        if section != 'cases':
            continue
        prior = old[family]['cases'][indices[family]]
        indices[family] += 1
        if row['id'] != prior['id'] or row['params'] != prior['params'] or not row['sourceSucceeded']:
            raise ValueError(f'India row input or source status changed: {row["id"]}')
        value = row['value']
        if not value['serviceSucceeded'] or value['nowLocal'] != prior['nowLocal']:
            raise ValueError(f'India service or clock differs: {row["id"]}')
        response = value['response']
        if any(k not in response for k in prior['response']):
            raise ValueError(f'India response lost a checked field: {row["id"]}')
        jyotish = response['jyotish']
        for key in prior.get('serviceAbsentKeys', []):
            if key in jyotish:
                raise ValueError(f'India previously absent service is now present: {row["id"]}/{key}')
        result[family].append({'id': row['id'], 'params': row['params'], 'nowLocal': value['nowLocal'],
            'response': {key: response[key] for key in prior['response']},
            'jyotish': india_subset(jyotish, prior['jyotish'], row['id']),
            'serviceAbsentKeys': prior.get('serviceAbsentKeys', []),
            'sourcePartialErrors': jyotish.get('partialErrors', [])})
    if indices['india'] != len(old['india']['cases']):
        raise ValueError(f'India: missing cases {indices["india"]}')

    data = (json.dumps(result, ensure_ascii=False, separators=(',', ':'), allow_nan=False) + '\n').encode('utf-8')
    with output.open('xb') as raw:
        with gzip.GzipFile(fileobj=raw, mode='wb', filename='', compresslevel=9, mtime=0) as compressed:
            compressed.write(data)
    print(f'Wrote {output}: uncompressed sha256={hashlib.sha256(data).hexdigest()}, gzip sha256={digest(output)}')
    print('Counts:', {key: len(value) for key, value in result.items() if isinstance(value, list)})


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--full', type=Path, required=True)
    parser.add_argument('--india-clock', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    project(args.full, args.india_clock, args.output)
