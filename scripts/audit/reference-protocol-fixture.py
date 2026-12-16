"""Join complete historical HTTP requests to the active StarQue release's recorded responses."""
from collections import defaultdict
import gzip
import hashlib
import json
from os.path import commonprefix
import re

# Historical suites keep clock-dependent requests separately alongside their fixed-target counterparts.
SUITES = {
    'astroextra': (
        'technique-http-python-astroextra', 'technique-http-java-astroextra',
        'technique-http-python-astroextra-fixed-target', 'technique-http-java-astroextra-fixed-target',
        'technique-http-python-astroextra-details-fixed-target', 'technique-http-java-astroextra-details-fixed-target',
        'backend-full-repair-java-final',
    ),
    'mancy': (
        'technique-http-python-mancy-final', 'technique-http-java-mancy-final',
        'technique-http-python-mancy-options', 'technique-http-java-mancy-components',
        'technique-http-python-mancy-controlled', 'technique-http-python-mancy-boundaries',
    ),
}
CLOCK_ACTIONS = {'bezzafigure', 'jayprofection', 'michon', 'neroman', 'timelords', 'chartdetails'}
RANDOM = ('python-direct', '/jingjue/pan', 'jingjue-pan/invalid-field-types')
CONTROLLED = RANDOM[2] + '/controlled-seed'


def sha(data):
    return hashlib.sha256(data).hexdigest()


def splice(old, new):
    """Keep the changed wire text, with UTF-8 byte counts for the two shared ends."""
    if old == new:
        return None
    prefix = commonprefix((old, new))
    old_tail, new_tail = old[len(prefix):], new[len(prefix):]
    suffix = commonprefix((old_tail[::-1], new_tail[::-1]))
    return [len(prefix.encode()), new_tail[:len(new_tail) - len(suffix)], len(suffix.encode())]


def restore(old, change):
    if change is None:
        return old
    head, insert, tail = change
    raw = old.encode()
    if head < 0 or tail < 0 or head + tail > len(raw):
        raise ValueError('Invalid reference response splice')
    return (raw[:head] + insert.encode() + raw[len(raw) - tail:]).decode()


def select(case_id, matches):
    if not matches:
        raise ValueError(f'Missing active release request for {case_id}')
    preferred = ([m for m in matches if m[0] == case_id]
                 or [m for m in matches if m[0].endswith('/' + case_id)] or matches)
    if len({(row['httpStatus'], row['decodedSha256']) for _, row in preferred}) != 1:
        raise ValueError(f'Ambiguous active release responses for {case_id}')
    return min(preferred, key=lambda m: m[0])


def checked_text(row):
    for key in ('request', 'decoded'):
        if sha(row[key + 'Text'].encode()) != row[key + 'Sha256']:
            raise ValueError(f'Changed {key} body for {row["id"]}')


def controlled_request(original, row):
    fixed = json.loads(row['requestText'])
    seed = fixed.get('seed')
    replayable = ((type(seed) is int and 0 <= seed <= 999_999_999)
                  or (isinstance(seed, str) and re.fullmatch(r'tr1-(?:[0-9a-fA-F]{2})+', seed)))
    expected = {**json.loads(original), 'seed': seed}
    response = json.loads(row['decodedText'])
    echoed = response.get('Result', {}).get('seed')
    if (not replayable or response.get('ResultCode') != 0 or type(echoed) is not type(seed) or echoed != seed
            or json.dumps(expected, sort_keys=True) != json.dumps(fixed, sort_keys=True)):
        raise ValueError('Controlled draw must preserve the input and return its replayable seed')
    return row['requestText']


def original_requests(read):
    originals = {}
    fixtures = {}
    for suite, names in SUITES.items():
        for name in names:
            filename = name + '.json.gz'
            raw = read('rust/xuanyu-contract/test-data/' + filename)
            capture = json.loads(gzip.decompress(raw))
            kind = capture['meta']['source']
            if not capture['meta']['complete'] or capture['meta']['faults'] or kind not in ('python-direct', 'java-direct'):
                raise ValueError(f'Incomplete historical capture: {filename}')
            file_cases = {}
            fixtures[sha(raw)] = {'file': filename, 'suite': suite, 'cases': file_cases}
            for row in capture['cases']:
                endpoint, cid = row['endpoint'], row['id']
                if suite == 'astroextra' and (not endpoint.startswith('/astroextra/') or (
                        endpoint.rsplit('/', 1)[1] in CLOCK_ACTIONS and cid.endswith(('/default', '/boundary')))):
                    continue
                checked_text(row)
                key = kind, endpoint, cid
                if key in originals:
                    raise ValueError(f'Duplicate historical case: {key}')
                item = {k: row[k] for k in ('requestText', 'decodedText', 'requestSha256')}
                item['matches'] = []
                item['out'] = file_cases.setdefault(endpoint, {})[cid] = {}
                originals[key] = item
    return originals, fixtures


def build(release, read):
    def pinned(path, digest):
        raw = read(path)
        if sha(raw) != digest:
            raise ValueError(f'Reference evidence checksum mismatch: {path}')
        return raw

    coverage = json.loads(pinned(release['coverage'], release['coverageSha256']))
    revision = release['referenceRevision']
    originals, fixtures = original_requests(read)
    inputs = defaultdict(list)
    for (kind, endpoint, _), item in originals.items():
        inputs[kind, endpoint, item['requestSha256']].append(item)
    endpoints = {k[:2] for k in originals}
    shards = defaultdict(list)
    for entry in coverage['entries']:
        kind, endpoint = entry['referenceKind'], entry['referenceEndpoint']
        if (kind, endpoint) not in endpoints:
            continue
        lang = kind.split('-')[0]
        expected_route = ('astroextra/' + lang + endpoint[len('/astroextra'):] if endpoint.startswith('/astroextra/')
                          else 'reference/' + lang + endpoint)
        if entry['candidate'] != {'adapter': 'native-endpoint', 'endpoint': expected_route}:
            raise ValueError(f'Unexpected adapter for {kind} {endpoint}')
        wrapped = endpoint.startswith('/astroextra/') and kind == 'python-direct'
        for case in entry['cases']:
            if case['comparison'] != {'mode': 'full-json', 'referencePointer': '', 'candidatePointer': '/Result' if wrapped else '',
                                      'numericPolicy': 'exact', 'excludedPointers': [], 'arrayOrder': 'preserve'}:
                raise ValueError(f'Expected exact complete response: {kind} {case["id"]}')
            anchor = case['recording']
            shards[anchor['path']].append((entry['sourceId'], kind, endpoint, case['id'], anchor))

    for path, entries in shards.items():
        receipts = {e[-1]['sha256'] for e in entries}
        if len(receipts) != 1:
            raise ValueError(f'Inconsistent reference archive pins: {path}')
        response = json.loads(gzip.decompress(pinned(path, receipts.pop())))
        meta = response['meta']
        if (meta['referenceRevision'] != revision or meta['faults'] or meta['caseCount'] != len(response['cases'])
                or meta['planned'] != len(response['cases']) or not all(meta.get(k) is True for k in
                    ('complete', 'sourceUnchanged', 'runtimeUnchanged', 'inputsUnchanged'))):
            raise ValueError(f'Incomplete active release capture: {path}')
        for source, kind, endpoint, cid, anchor in entries:
            row = response['cases'][anchor['index']]
            if (meta['source'], row['sourceId'], row['endpoint'], row['caseId'], row['id']) != (
                    kind, source, endpoint, cid, anchor['id']):
                raise ValueError(f'Coverage points to a different observation: {path}/{cid}')
            checked_text(row)
            # Do not retain full HTTP headers and base64 bodies after this shard.
            observation = {k: row[k] for k in ('requestSha256', 'decodedSha256', 'decodedText', 'httpStatus')}
            for item in inputs.get((kind, endpoint, row['requestSha256']), ()):
                if row['requestText'] != item['requestText']:
                    raise ValueError(f'Original request bytes differ: {cid}')
                item['matches'].append((cid, observation))
            if (kind, endpoint, cid) == (*RANDOM[:2], CONTROLLED):
                item = originals[RANDOM]
                item['out']['controlledRequest'] = controlled_request(item['requestText'], row)
                item['matches'].append((cid, observation))
        del response

    worker = json.loads(pinned_worker(release, read))
    if (worker['referenceRevision'] != revision or worker['coverageSha256'] != release['coverageSha256']
            or set(worker['sequences']) != set(release['rawSwissWorkerSequences'])):
        raise ValueError('Worker evidence belongs to a different release')
    cold = {(seq['meta']['source'], row['endpoint'], row['requestSha256'], row['decodedSha256'], row['httpStatus']): name
            for name, seq in worker['sequences'].items() if 'fullCoverage' not in release['rawSwissWorkerSequences'][name]
            for row in seq['cases'][:1]}

    for (kind, endpoint, cid), item in originals.items():
        selected, row = select(CONTROLLED if (kind, endpoint, cid) == RANDOM else cid, item['matches'])
        out = item['out']
        if (kind, endpoint, cid) == RANDOM and (selected != CONTROLLED or 'controlledRequest' not in out):
            raise ValueError('Missing reproducible source draw')
        out.update(sourceCase=selected, requestSha256=row['requestSha256'], decodedSha256=row['decodedSha256'],
                   httpStatus=row['httpStatus'])
        change = splice(item['decodedText'], row['decodedText'])
        if change is not None:
            out['splice'] = change
        if restore(item['decodedText'], change) != row['decodedText']:
            raise ValueError(f'Reconstructed response differs from actual source: {cid}')
        first = cold.get((kind, endpoint, row['requestSha256'], row['decodedSha256'], row['httpStatus']))
        if first:
            out['firstOnWorker'] = first
    return {'version': 1, 'referenceRevision': revision, 'coverageSha256': release['coverageSha256'],
            'sourceArchives': {path: entries[0][-1]['sha256'] for path, entries in shards.items()},
            'fixtures': fixtures}


def pinned_worker(release, read):
    payload = gzip.decompress(read('rust/xuanyu-service/test-data/raw-swiss-workers.json.gz'))
    if sha(payload) != release['rawSwissFixtureDecodedSha256']:
        raise ValueError('Reviewed worker sequence checksum mismatch')
    return payload
