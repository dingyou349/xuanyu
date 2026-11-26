"""Generate/check finite anonymous PC routes from read-only Java/Python + UI evidence.

Never imports source modules. New destinations/selectors require explicit curation; private
chart, account, AI and file workflows are recorded for finite parent adapters.
"""
import argparse
import ast
import hashlib
import json
import re
import stat
import sys
from collections import defaultdict
from functools import lru_cache
from pathlib import Path

DEFAULT_SOURCE = Path('C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/'
                      'Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c')
DEFAULT_OUTPUT = Path(__file__).resolve().parents[1] / 'backend/src/main/resources/pc-source/routes.v1.json'
JAVA_PUBLIC = set("""
/chart /chart12 /chart13 /chart3d/state /planetarium/state /bazi/birth /bazi/direct /bazi/pattern
/calendar/month /gua/desc /gua/meiyi /jieqi/year /liureng/gods /liureng/runyear /nongli/time
/qizheng/moira /ziwei/birth /ziwei/rules /ziwei/luck /jdn/date /jdn/num
/location/acg /location/acgevent /location/acgpoint /germany/midpoint /india/chart /india/rectify
/modern/relative /calc/azimuth /calc/cotrans /calc/formula /calc/calculate
/common/naying /common/inversebazi /common/gong12gods /common/pithy /common/gong12
/common/time /common/tm /common/tmdetail /common/prevmonth
/predict/solararc /predict/planetaryarc /predict/persianchart /predict/dist /predict/agepoint
/predict/solarreturn /predict/lunarreturn /predict/givenyear /predict/profection /predict/pd
/predict/pdchart /predict/pd3d /predict/pdpoles /predict/zr /predict/dice
/astroextra/analysis /astroextra/prenatal_syzygy /astroextra/ephemeris /astroextra/progressions
/astroextra/jaynesprog /astroextra/returns /astroextra/harmonic /astroextra/draconic
/astroextra/relocation /astroextra/greatconj /astroextra/planetcycles /astroextra/barbault
/astroextra/planetreturn /astroextra/eclipsedetail /astroextra/relative
""".split())
JAVA_READ = set("""/bazi/pattern /ziwei/rules /gua/desc /gua/meiyi /calc/formula /common/naying
/common/gong12gods /common/pithy /common/gong12 /common/time /common/tm /common/tmdetail
/common/prevmonth""".split())
PYTHON_FAMILIES = {'qimen', 'taiyi', 'jinkou', 'wangji', 'wuzhao', 'taixuan', 'jingjue', 'shenyishu',
                   'geomancy', 'shaozi', 'tieban', 'fendjing', 'beiji', 'nanji', 'chunzi', 'xianqin',
                   'cetian', 'qizhengkin', 'qizhengelection', 'electionscan', 'qizhengelectionscan',
                   'indiaelectionscan', 'xuanshi', 'jieqi'}
ALIASES = {'/xuanshi/celestial-terms': '/xuanshi/celestial_terms',
           '/xuanshi/celestial-term': '/xuanshi/celestial_term',
           '/xuanshi/persons-graph': '/xuanshi/persons_graph'}
PRIVATE_PREFIXES = {'/user': 'account/cloud chart records', '/admin': 'administration',
                    '/usermgmt': 'account administration', '/astroreader': 'books/files/media',
                    '/astromedia': 'books/files/media', '/live': 'live media', '/aianalysis': 'AI authorization/providers/files',
                    '/deeplearn': 'persisted chart machine learning', '/statis': 'persisted chart statistics',
                    '/bak': 'database backups', '/clientapp': 'private client keys', '/log': 'private logs',
                    '/auth': 'authentication', '/door': 'device writes', '/test': 'internal tests',
                    '/xunfei': 'remote speech/media'}
PRIVATE_EXACT = {'/allowedcharts': 'persisted chart/creator search', '/qry/chart': 'persisted chart lookup',
                 '/bazi/pattern/update': 'mutable private pattern write', '/common/delquerycaches': 'mutable cache management',
                 '/common/imageToken': 'private challenge token', '/common/imgToken': 'private challenge token',
                 '/common/smsToken': 'private challenge token', '/common/hostid': 'private host identity',
                 '/common/hid': 'private host identity', '/common/hidmd5': 'private host identity',
                 '/common/ver': 'internal component identity', '/heartbeat': 'runtime control', '/': 'runtime root'}


def safe(path):
    for candidate in (path, *path.parents):
        if candidate.exists() or candidate.is_symlink():
            mode = candidate.lstat()
            if stat.S_ISLNK(mode.st_mode) or getattr(mode, 'st_file_attributes', 0) & 0x400:
                raise ValueError('SOURCE_PATH_INVALID')


@lru_cache(maxsize=None)
def digest(path):
    safe(path)
    return hashlib.sha256(path.read_bytes()).hexdigest()


def evidence(root, path, line):
    return {'file': path.relative_to(root).as_posix(), 'line': line, 'sha256': digest(path)}


def private(path):
    if path in PRIVATE_EXACT:
        return PRIVATE_EXACT[path]
    for prefix, reason in PRIVATE_PREFIXES.items():
        if path.startswith(prefix):
            return reason
    return None


def java_inventory(root):
    routes = {}
    pattern = re.compile(r'@(RequestMapping|GetMapping|PostMapping)\(([^\n]+?)\)')
    for path in sorted((root / 'astrostudysrv').rglob('*Controller.java')):
        safe(path)
        text = path.read_text(encoding='utf8')
        clz = re.search(r'\bclass\s+\w+', text)
        if not clz:
            continue
        prefix = ''
        mappings = list(pattern.finditer(text))
        for index, match in enumerate(mappings):
            literals = re.findall(r'"([^"\n]+)"', match[2])
            if len(literals) != 1 or not literals[0].startswith('/'):
                raise ValueError('SOURCE_ANNOTATION_UNSUPPORTED: ' + path.name)
            segment = literals[0]
            if match.start() < clz.start():
                prefix = segment
                continue
            full = prefix + segment
            method = re.findall(r'RequestMethod\.(\w+)', match[2])
            if match[1] != 'RequestMapping':
                method = ['GET' if match[1] == 'GetMapping' else 'POST']
            if full in routes:
                if full != '/heartbeat':
                    raise ValueError('SOURCE_ROUTE_DUPLICATE: ' + full)
                continue
            end = mappings[index + 1].start() if index + 1 < len(mappings) else len(text)
            operation = text[match.end():end]
            routes[full] = {'evidence': evidence(root, path, text.count('\n', 0, match.start()) + 1),
                            'methods': method, 'params': sorted(set(re.findall(
                                r'TransData\.(?:get\w*|containsParam)\("([^"]+)"', operation)))}
    return routes


def python_inventory(root):
    mounts = []
    for name, variable in [('astropy/websrv/webchartsrv.py', 'CORE_SERVICE_SPECS'),
                           ('astropy/websrv/kentang/registry.py', 'KENTANG_SERVICE_SPECS')]:
        path = root / name
        if not path.exists():
            continue
        safe(path)
        for node in ast.parse(path.read_text(encoding='utf8')).body:
            if isinstance(node, ast.Assign) and any(isinstance(t, ast.Name) and t.id == variable for t in node.targets):
                for spec in ast.literal_eval(node.value):
                    mounts.append((spec, evidence(root, path, node.lineno)))
    routes = {}
    for spec, mounting in mounts:
        if spec['mount'].strip('/') not in PYTHON_FAMILIES:
            continue
        path = root / 'astropy' / (spec['module'].replace('.', '/') + '.py')
        safe(path)
        text = path.read_text(encoding='utf8')
        for node in ast.walk(ast.parse(text)):
            if not isinstance(node, ast.FunctionDef) or not any(ast.unparse(d) == 'cherrypy.expose' for d in node.decorator_list):
                continue
            body = ast.get_source_segment(text, node)
            keys = set(re.findall(r'(?:_str|_int|_bool|_list)\(\w+,\s*[\'"]([^\'"]+)', body))
            keys.update(re.findall(r'(?:data|d|params)\.get\([\'"]([^\'"]+)', body))
            keys.update(re.findall(r'(?:data|d|params)\[[\'"]([^\'"]+)', body))
            full = spec['mount'] + '/' + node.name
            routes[full] = {'evidence': evidence(root, path, node.lineno), 'mountEvidence': mounting,
                            'params': sorted(keys), 'response': 'envelope' if 'ResultCode' in body else 'raw-json'}
    return routes


def ui_inventory(root):
    calls = defaultdict(list)
    local, unresolved = [], []
    wrapper_names = {'postWangJi': 'wangji', 'postGeomancy': 'geomancy', 'postJingJue': 'jingjue',
                     'postShenYiShu': 'shenyishu', 'postTaiXuan': 'taixuan', 'postWuZhao': 'wuzhao',
                     'postJieqi': 'jieqi', 'postXuanShi': 'xuanshi', 'postXuanShiCached': 'xuanshi'}

    def add(route, path, text, position, method='POST', selector=None):
        item = evidence(root, path, text.count('\n', 0, position) + 1)
        item['method'] = method
        if selector:
            item['selector'] = selector
        budget = re.search(r'timeoutMs:\s*([0-9]+)', text[position:position + 550])
        # Only the options of this callsite, ending at its first closing call statement.
        boundary = text.find('});', position)
        if budget and (boundary < 0 or position + budget.start() < boundary):
            item['timeoutMs'] = int(budget[1])
            item['timeoutEvidence'] = evidence(root, path, text.count('\n', 0, position + budget.start()) + 1)
        if item not in calls[route]:
            calls[route].append(item)

    for path in sorted((root / 'astrostudyui/src').rglob('*')):
        if path.suffix not in {'.js', '.jsx', '.ts', '.tsx'} or '__tests__' in path.parts:
            continue
        safe(path)
        text = path.read_text(encoding='utf8')
        for match in re.finditer(r'\$\{(?:Constants\.)?ServerRoot\}([^\x60\s]*)', text):
            route = match[1]
            tail = text[match.end():match.end() + 180]
            method_match = re.search(r'method:\s*[\'"](GET|POST)[\'"]', tail)
            method = method_match[1] if method_match else 'POST'
            if route == '/horosaIdentity':
                method = 'GET'
            if '$' + '{' not in route and route.startswith('/'):
                add(route, path, text, match.start(), method)
            elif route in ('$' + '{BAZI_CORE_ENDPOINT}', '$' + '{BAZI_DIRECT_ENDPOINT}'):
                value = re.search(r'const\s+' + route[2:-1] + r'\s*=\s*[\'"]([^\'"]+)', text)
                if not value:
                    raise ValueError('SOURCE_SELECTOR_UNCLASSIFIED: ' + route)
                add(value[1], path, text, match.start(), method, route)
            elif route == '/$' + '{ep}' and path.name == 'AstroChart13.js':
                for endpoint in ('chart13', 'chart12'):
                    if endpoint not in text:
                        raise ValueError('SOURCE_SELECTOR_UNCLASSIFIED: ' + endpoint)
                    add('/' + endpoint, path, text, match.start(), method, route)
            elif route == '/$' + '{serviceKey}/pan' and path.name == 'KinAstroMain.js':
                config = text[text.index('const TECHNIQUE_CONFIG'):text.index('// normBinaryGender')]
                for block in re.finditer(r'serviceKey:\s*[\'"]([^\'"]+)[\'"]([\s\S]*?)(?=serviceKey:|\Z)', config):
                    family = block[1]
                    if re.search(r'native:\s*true', block[2]):
                        local.append({'workflow': family, 'reason': 'native:true source-local calculation',
                                      'uiEvidence': evidence(root, path, text.count('\n', 0, text.index(config) + block.start()) + 1)})
                    else:
                        add('/' + family + '/pan', path, text, match.start(), method, route)
            elif route.startswith('/predict/$' + '{') and path.name == 'aiAnalysisContext.js':
                for endpoint in ('solararc', 'planetaryarc', 'solarreturn', 'lunarreturn', 'givenyear', 'profection', 'pd'):
                    if re.search(r'[\'"]' + endpoint + r'[\'"]', text):
                        add('/predict/' + endpoint, path, text, match.start(), method, route)
            elif re.fullmatch(r'/(?:geomancy|jingjue|wangji|shenyishu|taixuan|wuzhao|qizhengelection|xuanshi)/\$\{(?:path|action)\}', route):
                pass  # Literal wrapper invocations below supply the finite selector evidence.
            elif route:
                unresolved.append(route + ' ' + path.relative_to(root).as_posix())
        for match in re.finditer(r'(?:Constants\.)?ServerRoot\s*\+\s*[\'"](/[^\'"]+)', text):
            add(match[1], path, text, match.start())
        for wrapper, family in wrapper_names.items():
            for match in re.finditer(r'\b' + wrapper + r'\(\s*[\'"]([A-Za-z_][A-Za-z0-9_-]*)[\'"]', text):
                add('/' + family + '/' + match[1], path, text, match.start(), selector=wrapper)
        for match in re.finditer(r'buildKentangEndpoint\(\s*[\'"]([^\'"]+)[\'"]\s*,\s*[\'"]([^\'"]+)[\'"]', text):
            tail = text[match.end():match.end() + 140]
            method_match = re.search(r'method:\s*[\'"](GET|POST)[\'"]', tail)
            add('/' + match[1] + '/' + match[2], path, text, match.start(), method_match[1] if method_match else 'POST')
        if path.name == 'qizheng.js':
            for match in re.finditer(r"fetchQizhengElectionRaw\(values,\s*'([^']+)'", text):
                add('/qizhengelection/' + match[1], path, text, match.start(), selector='fetchQizhengElectionRaw')
    if unresolved:
        raise ValueError('SOURCE_SELECTOR_UNCLASSIFIED: ' + '; '.join(unresolved))
    return calls, local


def generate(root):
    safe(root)
    if not (root / 'astrostudyui/src').is_dir() or not (root / 'astrostudysrv').is_dir():
        raise ValueError('SOURCE_PATH_INVALID')
    java, python = java_inventory(root), python_inventory(root)
    calls, local = ui_inventory(root)
    included, excluded = [], []
    for route in sorted(set(java) | set(calls)):
        reason = private(route)
        if reason:
            excluded.append({'path': route, 'reason': reason, 'workflow': reason,
                             'controllerEvidence': [java[route]['evidence']] if route in java else [],
                             'uiEvidence': calls.get(route, [])})
    for route, refs in sorted(calls.items()):
        if private(route) or route == '/horosaIdentity':
            continue
        destination = ALIASES.get(route, route)
        if route in JAVA_PUBLIC and route in java:
            upstream, source = 'java', java[route]
            classification = 'public-read' if route in JAVA_READ else 'public-calculation'
            contract = 'envelope'
        elif destination in python and destination.split('/')[1] in PYTHON_FAMILIES:
            upstream, source = 'python', python[destination]
            classification = 'public-read' if destination.startswith('/xuanshi/') or destination.endswith(
                ('/texts', '/conditiontypes', '/catalog', '/classic')) else 'public-calculation'
            contract = source['response']
        else:
            raise ValueError('SOURCE_ROUTE_UNCLASSIFIED: ' + route)
        methods = sorted({ref['method'] for ref in refs})
        if classification == 'public-read' and (not source.get('methods') or 'GET' in source['methods']):
            methods = sorted(set(methods) | {'GET'})
        if source.get('methods') and not set(methods).issubset(source['methods']):
            raise ValueError('SOURCE_METHOD_UNSUPPORTED: ' + route)
        item = {'path': route, 'upstreamPath': destination, 'upstream': upstream, 'methods': methods,
                'classification': classification, 'response': contract, 'body': 'json-object',
                'emptyBody': classification == 'public-read',
                'queryKeys': source['params'] if classification == 'public-read' else [],
                'controllerEvidence': [source['evidence']], 'uiEvidence': refs}
        item['timeoutMs'] = max((ref.get('timeoutMs', 30000) for ref in refs), default=30000)
        if route in ('/electionscan/scan', '/qizhengelectionscan/scan', '/indiaelectionscan/scan'):
            engine_name = {'/electionscan/scan': 'election_scan',
                           '/qizhengelectionscan/scan': 'qizheng_election_scan',
                           '/indiaelectionscan/scan': 'india_election_scan'}[route]
            engine_file = root / ('astropy/astrostudy/' + engine_name + '.py')
            engine_text = engine_file.read_text(encoding='utf8')
            limit = re.search(r'^MAX_SPAN_DAYS\s*=\s*93\.0', engine_text, re.MULTILINE)
            if not limit:
                raise ValueError('SOURCE_TIMEOUT_UNCLASSIFIED: ' + route)
            item['timeoutMs'] = 120000
            item['timeoutCuration'] = {
                'reason': 'fixed 120s budget for source scan permitting 93-day spans without a UI timeout',
                'evidence': evidence(root, engine_file, engine_text.count('\n', 0, limit.start()) + 1)}
        if not 1 <= item['timeoutMs'] <= 120000:
            raise ValueError('SOURCE_TIMEOUT_UNSUPPORTED: ' + route)
        if 'mountEvidence' in source:
            item['mountEvidence'] = source['mountEvidence']
        if destination != route:
            item['curation'] = 'exact UI hyphen alias to actual exposed underscore method'
        included.append(item)
    identity = {'path': '/horosaIdentity', 'method': 'GET', 'kind': 'local-verified-release',
                'controllerEvidence': [java['/horosaIdentity']['evidence']] if '/horosaIdentity' in java else [],
                'uiEvidence': calls.get('/horosaIdentity', [])}
    return {'version': 1, 'adapterVersion': 'pc-workspace-1', 'routes': included,
            'identity': identity, 'excluded': excluded, 'localWorkflows': local}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, default=DEFAULT_SOURCE)
    parser.add_argument('--output', type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    try:
        generated = (json.dumps(generate(args.source), ensure_ascii=False, sort_keys=True, indent=2) + '\n').encode('utf8')
        safe(args.output)
        if args.check:
            if not args.output.is_file() or args.output.read_bytes() != generated:
                raise ValueError('REGISTRY_DRIFT')
        else:
            source, output = args.source.resolve(), args.output.resolve()
            if output.is_relative_to(source) or source.is_relative_to(output):
                raise ValueError('SOURCE_PATH_INVALID')
            args.output.parent.mkdir(parents=True, exist_ok=True)
            args.output.write_bytes(generated)
    except (ValueError, OSError, SyntaxError) as error:
        print(str(error), file=sys.stderr)
        return 1
    registry = json.loads(generated)
    print(json.dumps({'routes': len(registry['routes']), 'excluded': len(registry['excluded']),
                      'localWorkflows': len(registry['localWorkflows']), 'sha256': hashlib.sha256(generated).hexdigest()}))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
