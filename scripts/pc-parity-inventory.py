"""Build/check a static, pending PC parity inventory without executing PC code."""
import argparse
import copy
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import subprocess
import sys

REPO = Path(__file__).resolve().parents[1]
PC = Path('C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows')
UI = PC / 'local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui'
ROOT_FILES = ['package.json', 'package-lock.json', '.umirc.js', 'jest.config.js', '.npmrc']
EXCLUDED = ['.git', '.umi', '.umi-production', 'node_modules', 'dist', 'build',
            'coverage', '.cache', '__pycache__', '.pytest_cache']
CODE_SUFFIXES = {'.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx', '.json'}
PLATFORMS = ('web', 'android', 'harmony')
STATES = ('pending', 'in-progress', 'verified')


def digest(data):
    return hashlib.sha256(data).hexdigest()


def entry_defaults():
    pending = {'status':'pending','description':'Static observation; runtime parity evidence required','evidence':[]}
    return {'status':'pending','params':{**pending,'observed':{}},
        'output':{**pending,'render':None,'operations':[]},'restore':{**pending,'semantics':None},
        'implementation':{**pending,'sources':[],'informationalCorrespondence':[]},'comparisonCases':[],
        'platforms':{p:{'state':'pending','passingEvidence':[]} for p in PLATFORMS},
        'unresolved':[{'category':'runtime-parity','reason':'Source literals/declarations do not prove exhaustive workflows or three-platform behavior'}]}


def inherit(base, override):
    """Only dictionaries inherit; arrays (including []) and scalars replace."""
    if not isinstance(base,dict) or not isinstance(override,dict):
        return copy.deepcopy(override)
    return {k:inherit(base.get(k),override[k]) if k in override else copy.deepcopy(v)
            for k,v in {**base,**override}.items()}


def overrides(base, full):
    result = {}
    for key,value in full.items():
        if key not in base or value != base[key]:
            result[key] = overrides(base[key],value) if isinstance(base.get(key),dict) and isinstance(value,dict) else value
    return result


def encode(value):
    compact = lambda data:json.dumps(data,ensure_ascii=False,separators=(',',':'),allow_nan=False)
    pieces = []
    for key,data in value.items():
        if key in ('entries','imports'):
            rows = [overrides(value['entryDefaults'],r) for r in data] if key == 'entries' else data
            pieces.append('  '+json.dumps(key)+': [\n'+',\n'.join('    '+compact(r) for r in rows)+'\n  ]')
        else:
            pieces.append('  '+json.dumps(key)+': '+compact(data))
    return ('{\n'+',\n'.join(pieces)+'\n}\n').encode('utf-8')


def source_id(kind, file, symbol):
    return 'pc-' + digest(f'{kind}\0{file}\0{symbol}'.encode())[:24]


def role(path):
    p = PurePosixPath(path)
    if any(x in p.parts for x in ('__tests__', '__snapshots__', 'test')) or '.test.' in path or '.spec.' in path:
        return 'reference'
    if p.parts[0] == 'public':
        return 'asset'
    if p.parts[0] == 'scripts':
        return 'script'
    return 'source' if p.suffix in CODE_SUFFIXES else 'asset'


def manifest(root):
    paths = []
    for folder in ('src', 'public', 'scripts', 'test'):
        base = root / folder
        if not base.is_dir():
            raise ValueError(f'missing required full-tree root: {base}')
        for directory, dirs, files in os.walk(base):
            dirs[:] = sorted(d for d in dirs if d not in EXCLUDED)
            for name in sorted(files):
                path = Path(directory) / name
                if path.is_symlink():
                    raise ValueError(f'symlink needs explicit provenance boundary: {path}')
                paths.append(path)
    for name in ROOT_FILES:
        path = root / name
        if not path.is_file():
            raise ValueError(f'missing required full-tree config: {path}')
        paths.append(path)
    return [{'path':p.relative_to(root).as_posix(), 'sha256':digest(p.read_bytes()),
             'bytes':p.stat().st_size, 'role':role(p.relative_to(root).as_posix())}
            for p in sorted(paths, key=lambda p:p.relative_to(root).as_posix())]


def fingerprint(files):
    return digest(''.join(f"{f['path']}\0{f['sha256']}\n" for f in files).encode())


def roots(args):
    values = [('ui', args.source_root, manifest(args.source_root), 'Fixed prepared UI tree; repository HEAD does not pin ignored workspace', 'AGPL-3.0 with separately referenced third-party notices')]
    for key, file, provenance in [('license', args.license_file, 'Original PC repository LICENSE'),
                                  ('notices', args.notices_file, 'Sibling prepared workspace THIRD_PARTY_NOTICES.md')]:
        if not file.is_file():
            raise ValueError(f'missing separately rooted provenance: {file}')
        values.append((key, file.parent, [{'path':file.name,'sha256':digest(file.read_bytes()),
                      'bytes':file.stat().st_size,'role':'provenance'}], provenance,
                      'AGPL-3.0' if key == 'license' else 'See exact referenced notices; no blanket relicensing'))
    return [{'id':key,'path':root.resolve().as_posix(),'provenance':provenance,'license':license_name,
             'fingerprint':fingerprint(files),'files':files} for key,root,files,provenance,license_name in values]


def parse(args, files):
    try:
        result = subprocess.run(['node', str(REPO / 'scripts/pc-parity-parse.mjs')],
            input=json.dumps({'root':str(args.source_root), 'files':files}), capture_output=True,
            text=True, encoding='utf-8', check=False)
    except FileNotFoundError as error:
        raise ValueError('Node prerequisite missing; install Node, then npm --prefix web ci in the new repository') from error
    if result.returncode:
        raise ValueError(result.stderr.strip() or 'AST helper failed; no clean inventory generated')
    return json.loads(result.stdout)


def ref(file, hashes, loc=None, expression=None):
    return {'root':'ui','path':file,'sha256':hashes[file], 'line':(loc or {}).get('line',1),
            'column':(loc or {}).get('column',0), 'endLine':(loc or {}).get('endLine',(loc or {}).get('line',1)),
            'expression':expression if expression is not None else file}


def resolve_import(file, specifier, available):
    if specifier is None:
        return None, 'dynamic'
    clean = specifier.split('?',1)[0]
    if clean.startswith('@/'):
        stem = 'src/' + clean[2:]
    elif clean.startswith('.'):
        stem = os.path.normpath(str(PurePosixPath(file).parent / clean)).replace('\\','/')
    else:
        return None, 'external'
    candidates = [stem] + [stem + ext for ext in ('.js','.jsx','.ts','.tsx','.mjs','.cjs','.json','.css','.less','.scss')]
    candidates += [stem + '/index' + ext for ext in ('.js','.jsx','.ts','.tsx','.json')]
    found = next((p for p in candidates if p in available), None)
    return found, 'resolved' if found else 'missing'


def closure(seeds, imports):
    adjacency = {}
    for item in imports:
        if item['target']:
            adjacency.setdefault(item['source']['path'], set()).add(item['target'])
    seen, queue = set(), list(seeds)
    while queue:
        node = queue.pop()
        if node not in seen:
            seen.add(node)
            queue.extend(adjacency.get(node, ()))
    return sorted(seen)


def entry(raw, file, hashes, groups):
    value = raw.get('value')
    labels = value if isinstance(value, dict) else {}
    name = next((labels[k] for k in ('key','id','page','navKey','value','path','tab','label')
                 if isinstance(labels.get(k), (str,int))), None)
    name = str(name) if name is not None else str(value) if isinstance(value,(str,int)) else raw['symbol'].rsplit('.',1)[-1]
    src = ref(file, hashes, raw, raw['expression'])
    source_groups = groups.get(file, [])
    pending = {'status':'pending', 'description':'Static observation; runtime parity evidence required', 'evidence':[]}
    row = {'id':source_id(raw['kind'],file,raw['symbol'] + '\0' + raw['astPath']),
           'kind':raw['kind'], 'parentId':None, 'sourceGroups':source_groups,
           'pc':{'group':source_groups[0]['group'] if source_groups else 'unclassified',
                 'entry':name,'subtechnique':raw['symbol']},
           'source':src, 'declaration':{'symbol':raw['symbol'],'astPath':raw['astPath'],'value':value},
           'status':'pending', 'params':{**pending,'observed':{}},
           'output':{**pending,'render':None,'operations':[]},
           'restore':{**pending,'semantics':None},
           'implementation':{**pending,'sources':[],'informationalCorrespondence':[]},
           'comparisonCases':[], 'platforms':{p:{'state':'pending','passingEvidence':[]} for p in PLATFORMS},
           'unresolved':[{'category':'runtime-parity','reason':'Source literals/declarations do not prove exhaustive workflows or three-platform behavior'}]}
    if raw['kind'] == 'parameter':
        row['params'] = {**pending,'observed':value,'evidence':[src]}
    if raw['kind'] in ('navigation','control','behavior'):
        row['output']['evidence'] = [src]
        row['output']['observed'] = value
    if raw['kind'] == 'restore' or re.search('restore|seed|setting', file + raw['symbol'], re.I):
        row['restore']['evidence'] = [src]
        row['restore']['observed'] = value
    if raw['kind'] in ('dynamic','parse-error','file-review','unresolved-import'):
        row['unresolved'].append({'category':raw['kind'],'reason':raw.get('reason','Requires explicit analysis; never evaluated'),
                                  'expression':raw['expression']})
    return row


def generate(args):
    source_roots = roots(args)
    files = source_roots[0]['files']
    hashes = {f['path']:f['sha256'] for f in files}
    analysis_files = [f['path'] for f in files if f['role'] == 'source' and PurePosixPath(f['path']).suffix in CODE_SUFFIXES]
    ast = parse(args, analysis_files)
    imports = []
    for result in ast['files']:
        for n,item in enumerate(result['imports']):
            target,resolution = resolve_import(result['file'],item['specifier'],hashes)
            imports.append({'id':source_id('import',result['file'],f"{item['symbol']}:{item['kind']}:{n}"),
                'source':ref(result['file'],hashes,item,item['expression']), 'kind':item['kind'],
                'symbol':item['symbol'],'specifier':item['specifier'],'target':target,'resolution':resolution})
    baseline = json.loads(args.baseline.read_text(encoding='utf-8-sig')) if args.baseline.is_file() else {}
    navigation = [{'key':g['key'],'group':g['group'],'label':g['label'],'source':g['source'],'origin':'baseline-informational'}
                  for g in baseline.get('navigationGroups',[]) if g.get('source') in hashes]
    for result in ast['files']:
        for raw in result['rows']:
            if raw['kind'] == 'lazy-root' and isinstance(raw['value'],dict) and raw['value'].get('navKey'):
                targets = [i['target'] for i in imports if i['source']['path'] == result['file'] and i['symbol'] == raw['symbol'] and i['target']]
                for target in targets:
                    if not any(n['key'] == raw['value']['navKey'] and n['source'] == target for n in navigation):
                        navigation.append({'key':raw['value']['navKey'],'group':'unclassified','label':raw['value']['navKey'],
                                           'source':target,'origin':'lazy-root-ast'})
    navigation.sort(key=lambda n:(n['key'],n['source']))
    groups = {}
    for nav in navigation:
        for file in closure([nav['source']],imports):
            groups.setdefault(file,[]).append({k:nav[k] for k in ('key','group','label')})
    rows = []
    for result in ast['files']:
        file = result['file']
        raw_rows = result['rows']
        by_key = {r['key']:source_id(r['kind'],file,r['symbol']+'\0'+r['astPath']) for r in raw_rows}
        for raw in raw_rows:
            row = entry(raw,file,hashes,groups)
            row['parentId'] = by_key.get(raw['parentKey'])
            rows.append(row)
        for n,error in enumerate(result['errors']):
            lines = (args.source_root / file).read_text(encoding='utf-8',errors='replace').splitlines()
            rows.append(entry({'kind':'parse-error','symbol':f'parse-error:{n}','astPath':f'parse-error:{n}',
                'value':error,'reason':error['message'],'expression':lines[error['line']-1] if error['line'] <= len(lines) else '<EOF>',**error},file,hashes,groups))
        rows.append(entry({'kind':'file-review','symbol':'module','astPath':'module','value':None,'line':1,
                          'expression':file,'reason':'File-level behavior and runtime-generated declarations remain unanalysed'},file,hashes,groups))
    for item in imports:
        if item['resolution'] != 'resolved':
            rows.append(entry({'kind':'unresolved-import','symbol':item['id'],'astPath':item['id'],
                'value':{'resolution':item['resolution'],'specifier':item['specifier']},
                'expression':item['source']['expression'],'line':item['source']['line'],
                'reason':'Import graph boundary: '+item['resolution']},item['source']['path'],hashes,groups))
    # Parameter identity joins restore declarations without treating an observed parse mode as verified semantics.
    restore_by_key = {}
    for row in rows:
        if row['kind'] == 'restore':
            restore_by_key.setdefault(row['pc']['entry'],[]).append(row['source'])
    for row in rows:
        if row['kind'] == 'parameter':
            row['restore']['evidence'] = row['restore']['evidence'] + restore_by_key.get(row['pc']['entry'],[])
    rows.sort(key=lambda r:(r['source']['path'],r['source']['line'],r['kind'],r['id']))
    baseline_ref = {'root':'new','path':args.baseline.relative_to(args.repo_root).as_posix(),
                    'sha256':digest(args.baseline.read_bytes())} if args.baseline.is_file() else None
    return {'schemaVersion':1,'status':'static pending inventory; not a functional completeness claim',
        'entryDefaults':entry_defaults(),
        'sourceRoots':source_roots, 'sourceBoundary':{'included':['src','public','scripts','test',*ROOT_FILES],
        'excludedDirectoryNames':EXCLUDED,'rootUnlisted':'Outside the fixed UI tree; separately rooted LICENSE/notices only',
        'runtime':'Installed Java/Python runtime and pinned core snapshot remain separate and untouched; source HEAD is not runtime build identity',
        'hashAlgorithm':'sha256 of exact file bytes; fingerprint = sha256(sorted(path + NUL + fileSha256 + LF))'},
        'baselineInformational':baseline_ref,'parser':ast['parser'],
        'analysis':{'parsedFiles':analysis_files,'provenanceOnlyFiles':[f['path'] for f in files if f['path'] not in analysis_files],
                    'reachabilitySeeds':[p for p in ('src/pages/index.js','.umirc.js') if p in hashes],
                    'reachableFiles':closure([p for p in ('src/pages/index.js','.umirc.js') if p in hashes],imports),
                    'dynamicScope':'AST registry/parameter/navigation/JSX/import declarations; unanalysed runtime computation retained by file-review rows',
                    'navigationRoots':navigation}, 'imports':imports,'entries':rows}


def contained(root, path):
    if not isinstance(path,str) or not path or '\\' in path or PurePosixPath(path).is_absolute() or any(p in ('.','..') for p in path.split('/')) or ':' in path:
        raise ValueError(f'invalid evidence path: {path!r}')
    resolved = (root / path).resolve()
    if not resolved.is_relative_to(root.resolve()):
        raise ValueError(f'evidence escapes root: {path}')
    return resolved


def check(value, expected, args):
    if value.get('schemaVersion') != 1:
        raise ValueError('unsupported schemaVersion')
    if value.get('entryDefaults') != entry_defaults():
        raise ValueError('entryDefaults must match the exact pending-only contract')
    for key in ('sourceRoots','sourceBoundary','baselineInformational','parser','analysis','imports'):
        if value.get(key) != expected[key]:
            raise ValueError(f'{key} manifest/extraction differs from exact live source; regenerate or restore evidence')
    root_paths = {r['id']:Path(r['path']) for r in expected['sourceRoots']}
    root_paths['new'] = args.repo_root
    anchored = {(r['id'],f['path']):f['sha256'] for r in expected['sourceRoots'] for f in r['files']}
    checked_refs = set()
    file_checks = {}

    def evidence(item):
        if not isinstance(item,dict) or not {'root','path','sha256'} <= item.keys():
            raise ValueError('evidence reference requires root/path/sha256')
        root = item.get('root')
        if root not in root_paths:
            raise ValueError(f'unknown evidence root: {root}')
        path = contained(root_paths[root],item.get('path'))
        key = (root,item.get('path'),item.get('sha256'),item.get('line'),item.get('endLine'))
        if key not in checked_refs:
            if path not in file_checks:
                if not path.is_file():
                    raise ValueError(f'missing evidence file: {root}:{item.get("path")}')
                data = path.read_bytes()
                file_checks[path] = (digest(data),len(data.splitlines()) or 1)
            file_hash,line_count = file_checks[path]
            if file_hash != item.get('sha256'):
                raise ValueError(f'missing or changed evidence file/hash: {root}:{item.get("path")}')
            if root != 'new' and anchored.get((root,item['path'])) != item['sha256']:
                raise ValueError('evidence source not in full-tree manifest')
            if 'line' in item:
                if type(item['line']) is not int or not 1 <= item['line'] <= line_count or not item['line'] <= item.get('endLine',item['line']) <= line_count:
                    raise ValueError(f'invalid source line: {item["path"]}')
            checked_refs.add(key)
        return path

    def references(node):
        if isinstance(node,dict):
            if {'root','path','sha256'} <= node.keys():
                evidence(node)
            for child in node.values():
                references(child)
        elif isinstance(node,list):
            for child in node:
                references(child)

    entries = value.get('entries')
    if not isinstance(entries,list):
        raise ValueError('entries must be a list')
    entries = [inherit(value['entryDefaults'],row) for row in entries]
    ids = [r.get('id') for r in entries]
    if len(set(ids)) != len(ids):
        raise ValueError('duplicate entry ID')
    expected_by_id = {r['id']:r for r in expected['entries']}
    if set(ids) != set(expected_by_id):
        raise ValueError('entry extraction coverage differs; declarations/dynamic/parse errors cannot be dropped')
    for row in entries:
        if any(row.get(k) != expected_by_id[row['id']][k] for k in ('kind','parentId','sourceGroups','source','declaration')):
            raise ValueError('immutable source declaration differs: '+row['id'])
        if not isinstance(row.get('pc'),dict) or any(not isinstance(row['pc'].get(k),str) for k in ('group','entry','subtechnique')) or any(not row['pc'][k].strip() for k in ('group','subtechnique')):
            raise ValueError('row requires PC group/entry/subtechnique: '+row['id'])
        references(row)
        if row.get('status') not in STATES or set(row.get('platforms',{})) != set(PLATFORMS):
            raise ValueError('invalid row/platform states: '+row['id'])
        for section in ('params','output','restore','implementation'):
            if not isinstance(row.get(section),dict) or row[section].get('status') not in STATES:
                raise ValueError('missing required section/state: '+section)
            if not isinstance(row[section].get('evidence'),list):
                raise ValueError('evidence must be a list: '+section)
            for item in row[section]['evidence']:
                evidence(item)
        for item in row['implementation'].get('sources',[]):
            evidence(item)
        for case in row.get('comparisonCases',[]):
            for item in case.get('evidence',[]):
                evidence(item)
        for platform,item in row['platforms'].items():
            if item.get('state') not in STATES or not isinstance(item.get('passingEvidence'),list):
                raise ValueError('invalid platform state/evidence: '+platform)
            for artifact in item['passingEvidence']:
                evidence(artifact)
        if row['status'] != 'verified' and any(p['state'] == 'verified' for p in row['platforms'].values()):
            raise ValueError('verified platform requires complete verified row and three-platform evidence')
        if row['status'] != 'verified':
            continue
        if row.get('unresolved'):
            raise ValueError('verified row still has unresolved scope')
        for section in ('params','output','restore','implementation'):
            data = row[section]
            if data['status'] != 'verified' or not data.get('description') or not data.get('evidence'):
                raise ValueError('verified row missing required '+section+' evidence')
        if not row['params'].get('definition') or any(not isinstance(row['params'].get(k),dict) for k in ('defaults','ranges')):
            raise ValueError('verified row missing explicit parameter definition/defaults/ranges contract')
        if not isinstance(row['output'].get('render'),str) or not row['output']['render'] or not isinstance(row['output'].get('operations'),list) or not row['output']['operations'] or not isinstance(row['restore'].get('semantics'),str) or not row['restore']['semantics'] or not row['implementation'].get('sources'):
            raise ValueError('verified row missing render/operations/restore/implementation source')
        if any(ref.get('root') != 'new' for ref in row['implementation']['sources']):
            raise ValueError('verified implementation sources must be in new repository')
        cases = row.get('comparisonCases',[])
        case_ids = [c.get('id') for c in cases]
        if not cases or len(set(case_ids)) != len(case_ids) or any(not c.get('id') or 'input' not in c or 'pcExpected' not in c or not c.get('evidence') for c in cases):
            raise ValueError('verified row missing comparison case input/PC expected/evidence')
        for platform, data in row['platforms'].items():
            if data['state'] != 'verified' or not data['passingEvidence']:
                raise ValueError('verified row missing passing evidence for '+platform)
            covered = set()
            for artifact_ref in data['passingEvidence']:
                if artifact_ref.get('root') != 'new':
                    raise ValueError('platform evidence must be a new-repository JSON artifact')
                artifact = json.loads(evidence(artifact_ref).read_text(encoding='utf-8'))
                if artifact.get('entryId') != row['id'] or artifact.get('platform') != platform or artifact.get('status') != 'passed':
                    raise ValueError('verified artifact entry/platform/status mismatch')
                for result in artifact.get('cases',[]):
                    case = next((c for c in cases if c['id'] == result.get('id')),None)
                    if not case or result.get('status') != 'passed' or any(key not in result for key in ('input','pcExpected','actual')) or any(json.dumps(result[key],sort_keys=True) != json.dumps(case['pcExpected' if key == 'actual' else key],sort_keys=True) for key in ('input','pcExpected','actual')):
                        raise ValueError('verified comparison case failed or mismatched')
                    covered.add(case['id'])
            if covered != set(case_ids):
                raise ValueError('verified platform artifact missing comparison cases')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    action = parser.add_mutually_exclusive_group(required=True)
    action.add_argument('--generate', action='store_true')
    action.add_argument('--check', action='store_true')
    parser.add_argument('--source-root', type=Path, default=UI)
    parser.add_argument('--license-file', type=Path, default=PC / 'LICENSE')
    parser.add_argument('--notices-file', type=Path, default=UI.parent / 'THIRD_PARTY_NOTICES.md')
    parser.add_argument('--repo-root', type=Path, default=REPO)
    parser.add_argument('--baseline', type=Path, default=REPO / 'docs/proposals/2026-10-02-pc-parity-baseline.json')
    parser.add_argument('--inventory', type=Path, default=REPO / 'docs/parity/pc-parity-matrix.json')
    args = parser.parse_args()
    for name in ('source_root','license_file','notices_file','repo_root','baseline','inventory'):
        setattr(args,name,getattr(args,name).resolve())
    try:
        if args.generate and (not args.inventory.is_relative_to(args.repo_root) or any(args.inventory.is_relative_to(p) for p in (args.source_root,args.license_file.parent,args.notices_file.parent)) or args.inventory == args.baseline):
            raise ValueError('inventory output must stay inside new repository and outside read-only PC/provenance/baseline')
        expected = generate(args)
        if args.generate:
            check(expected,expected,args)
            args.inventory.parent.mkdir(parents=True,exist_ok=True)
            args.inventory.write_bytes(encode(expected))
            print(f'Generated {len(expected["entries"])} pending entries, {len(expected["sourceRoots"][0]["files"])} exact-byte UI files, {len(expected["imports"])} imports')
        else:
            check(json.loads(args.inventory.read_text(encoding='utf-8-sig')),expected,args)
            print(f'CHECK OK: {len(expected["entries"])} source-anchored entries; provenance and supplied evidence valid (not runtime parity)')
    except (ValueError, KeyError, TypeError, OSError, json.JSONDecodeError) as error:
        print('PC inventory error: '+str(error), file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
