"""Convert checked-in upstream tests into inputs for the existing HTTP recorder."""
import argparse
import ast
from datetime import datetime, timedelta
import gzip
import hashlib
import importlib
import json
import math
from pathlib import Path
import subprocess

TEST_PATH = "astropy/tests/test_chart3d_multicenter.py"
TEST_NAME = "test_frozen_longitudes_all_centers"
# Ignore whitespace and comments, but require review if the upstream test
# changes the body selection or the 1e-6 assertion used by the replay.
FROZEN_TEST_BODY_SHA256 = "a93001aa0d8a7ea68325f5f6fe913bdf45b7ed6f5db91eabfbe7ff9c3f847e18"
HTTP_PATH = "astropy/websrv/webchart3dsrv.py"
ENGINE_PATH = "astropy/astrostudy/chart3d.py"
CHART3D_SOURCE_ID = f"python:{HTTP_PATH}:Chart3DSrv.state"
QIZHENG_TEST_PATH = "astropy/tests/test_qizhengkin_polar_latitudes.py"
QIZHENG_HTTP_PATH = "astropy/websrv/webqizhengkinsrv.py"
QIZHENG_ENGINE_PATH = "vendor/kinastro/astro/qizheng/calculator.py"
QIZHENG_SOURCE_ID = f"python:{QIZHENG_HTTP_PATH}:QiZhengKinSrv.pan"
POLAR_TEST_NAME = "test_polar_births_produce_a_full_chart"
POLAR_TEST_AST_SHA256 = "3bade3cd636969af2cb1d801d7353f587d66fa6a457d905bc03e4b57859fe727"
POLAR_REQUEST_AST_SHA256 = "b5d759964e1437e28000d56f13a12ec377dcbda9dcf96b637c07e42d393e8bca"
POLAR_CLIENT_NOW = "2026-11-28T00:00:00+08:00"
BABYLON_TEST_PATH = "astropy/tests/test_babylon_tables.py"
BABYLON_HTTP_PATH = "astropy/websrv/webastroextrasrv.py"
BABYLON_ENGINE_PATH = "astropy/astrostudy/babylon_tables.py"
BABYLON_SOURCE_ID = f"python:{BABYLON_HTTP_PATH}:AstroExtraSrv.babylontables"
# Review newer test modules before updating this pin. Hidden calls or fixture
# mutations would otherwise let the static importer emit an incomplete plan.
BABYLON_TEST_AST_SHA256 = "367e842047850d635cb24d08ed59ff753950e53361d467c343fdf32c6a6dfa45"


SOLAR_TEST = "astrostudysrv/astrostudy/src/test/java/spacex/astrostudy/model/RealSunTimeOffsetTest.java"
SOLAR_MODEL = SOLAR_TEST.replace("src/test", "src/main").replace("OffsetTest.java", "Offset.java")
SOLAR_CONTROLLER = "astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/controller/PaiBaZiController.java"
SOLAR_TEST_SHA256 = "f6e2b160f4dd78b47f0f1fa3455abff7035cded8c2714605b0fd56b46a490656"


def sha256(value):
    return hashlib.sha256(value).hexdigest()


def chart3d_cases(source):
    """Read the test's frozen inputs without importing or executing upstream code."""
    module = ast.parse(source)
    assignments = {}
    for node in module.body:
        if isinstance(node, ast.Assign) and len(node.targets) == 1 and isinstance(node.targets[0], ast.Name):
            assignments[node.targets[0].id] = node.value
    table = assignments.get("FROZEN_LON")
    tests = [node for node in module.body if isinstance(node, ast.FunctionDef) and node.name == TEST_NAME]
    if not isinstance(table, ast.Dict) or not table.keys or len(tests) != 1:
        raise ValueError("Unrecognized upstream 3D chart test")
    body = ast.Module(body=tests[0].body, type_ignores=[])
    if tests[0].decorator_list or sha256(ast.dump(body).encode()) != FROZEN_TEST_BODY_SHA256:
        raise ValueError("Upstream frozen chart assertion changed")
    cases = []
    seen = set()
    for key, value in zip(table.keys, table.values, strict=True):
        if not isinstance(key, ast.Tuple) or len(key.elts) != 2:
            raise ValueError("Expected an upstream (Julian day, centre) key")
        epoch, center = key.elts
        jd = ast.literal_eval(assignments.get(epoch.id)) if isinstance(epoch, ast.Name) else ast.literal_eval(epoch)
        center = ast.literal_eval(center)
        if type(jd) not in (int, float) or not math.isfinite(jd) or not isinstance(center, str) or not center.isascii() or not center.isalpha():
            raise ValueError("Invalid upstream 3D chart input")
        if (jd, center) in seen:
            raise ValueError("Duplicate upstream 3D chart case")
        seen.add((jd, center))
        if not isinstance(value, ast.Dict) or not value.keys:
            raise ValueError("Expected a literal longitude table")
        expected = {}
        for body_node, longitude_node in zip(value.keys, value.values, strict=True):
            body, longitude = ast.literal_eval(body_node), ast.literal_eval(longitude_node)
            if not isinstance(body, str) or not body or body in expected or type(longitude) not in (int, float) or not 0 <= longitude < 360:
                raise ValueError("Invalid upstream body or longitude")
            expected[body] = longitude
        # The upstream values are UT days. The HTTP endpoint accepts civil
        # date/time, which must preserve the epoch to whole seconds.
        seconds = (jd - 2451545.0) * 86400
        if not seconds.is_integer():
            raise ValueError("Upstream epoch cannot be represented as a whole second")
        moment = datetime(2000, 1, 1, 12) + timedelta(seconds=seconds)
        if moment.year <= 1582:
            raise ValueError("Upstream chart epoch requires Julian calendar conversion")
        params = {
            "date": moment.strftime("%Y/%m/%d"),
            "time": moment.strftime("%H:%M:%S"),
            "zone": "+00:00",
            "center": center,
        }
        cases.append({
            "id": f"upstream/chart3d/frozen/{jd:.15g}/{center}",
            "endpoint": "/chart3d/state",
            "requestText": json.dumps(params, separators=(",", ":")),
            "upstreamCase": {"test": TEST_NAME, "julianDay": jd, "expectedLongitudes": expected},
        })
    return cases


def qizheng_polar_cases(source):
    """Extract literal pytest parameters and verify the request helper and assertion."""
    module = ast.parse(source)
    allowed_table_references = set()
    for name, expected in (("_req", POLAR_REQUEST_AST_SHA256), (POLAR_TEST_NAME, POLAR_TEST_AST_SHA256)):
        functions = [node for node in module.body if isinstance(node, ast.FunctionDef) and node.name == name]
        if len(functions) != 1:
            raise ValueError(f"Missing unique upstream Qizheng function: {name}")
        node = functions[0]
        # Project the assertion, its parameterization and the request helper's signature.
        signature = ast.Tuple(elts=[node.args, ast.Module(body=node.body, type_ignores=[]),
                                    ast.List(elts=node.decorator_list)], ctx=ast.Load())
        if sha256(ast.dump(signature).encode()) != expected:
            raise ValueError(f"Upstream Qizheng request or assertion changed: {name}")
        if name == POLAR_TEST_NAME:
            allowed_table_references.update(item for item in ast.walk(signature)
                                            if isinstance(item, ast.Name) and item.id == "POLAR")
    tables = [node for node in module.body if isinstance(node, ast.Assign) and len(node.targets) == 1
              and isinstance(node.targets[0], ast.Name) and node.targets[0].id == "POLAR"]
    if len(tables) != 1 or not isinstance(tables[0].value, ast.List) or not tables[0].value.elts:
        raise ValueError("Expected a nonempty upstream POLAR parameter list")
    table = tables[0]
    allowed_table_references.add(table.targets[0])
    if {node for node in ast.walk(module) if isinstance(node, ast.Name) and node.id == "POLAR"} != allowed_table_references:
        raise ValueError("Upstream POLAR is used outside the reviewed assignment and parameterization")

    cases = []
    seen = set()
    keys = ("date", "time", "zone", "gpsLat", "gpsLon", "gender")
    for row in table.value.elts:
        if not isinstance(row, ast.Tuple) or len(row.elts) != 2:
            raise ValueError("Expected an upstream (label, request) pair")
        label_node, call = row.elts
        label = ast.literal_eval(label_node)
        if (not isinstance(label, str) or not label.strip() or not isinstance(call, ast.Call)
                or not isinstance(call.func, ast.Name) or call.func.id != "_req"
                or call.keywords or len(call.args) not in (5, 6)):
            raise ValueError("Unexpected upstream Qizheng polar parameters")
        values = [ast.literal_eval(value) for value in call.args]
        if len(values) == 5:
            values.append(1)
        _, _, _, lat, lon, gender = values
        if (not all(isinstance(value, str) and value for value in values[:3])
                or type(lat) not in (int, float) or not 66 <= abs(lat) <= 90
                or type(lon) not in (int, float) or not -180 <= lon <= 180
                or type(gender) is not int or gender not in (0, 1)):
            raise ValueError("Invalid upstream Qizheng polar request")
        request = dict(zip(keys, values, strict=True))
        request["clientNow"] = POLAR_CLIENT_NOW
        request_text = json.dumps(request, ensure_ascii=False, separators=(",", ":"))
        case_id = "upstream/qizhengkin/polar/" + sha256(request_text.encode())[:16]
        if case_id in seen:
            raise ValueError("Duplicate upstream Qizheng polar request")
        seen.add(case_id)
        cases.append({"id": case_id, "endpoint": "/qizhengkin/pan", "requestText": request_text,
                      "upstreamCase": {"test": POLAR_TEST_NAME, "label": label}})
    return cases


def babylon_table_cases(source):
    """Import literal requests and their originating functions without executing the tests."""
    module = ast.parse(source)
    if sha256(ast.dump(module).encode()) != BABYLON_TEST_AST_SHA256:
        raise ValueError("Upstream Babylon test structure changed")
    bindings = {}
    for assignment in module.body:
        if isinstance(assignment, ast.Assign) and len(assignment.targets) == 1:
            target = assignment.targets[0]
            if isinstance(target, ast.Name):
                bindings[target.id] = (target, assignment.value)
    mentions = {}
    parameters = set()
    for node in ast.walk(module):
        if isinstance(node, ast.Name):
            mentions.setdefault(node.id, set()).add(node)
        elif isinstance(node, ast.arg):
            parameters.add(node.arg)
    read_bindings = {}

    def read_request(node, seen=frozenset()):
        if isinstance(node, ast.Name) and node.id in bindings:
            target, value = bindings[node.id]
            if node.id in seen:
                raise ValueError(f"Recursive upstream Babylon input: {node.id}")
            read_bindings.setdefault(node.id, {target}).add(node)
            return read_request(value, seen | {node.id})
        if isinstance(node, ast.Dict):
            keys = [ast.literal_eval(key) for key in node.keys]
            if all(isinstance(key, str) for key in keys) and len(set(keys)) == len(keys):
                return dict(zip(keys, map(ast.literal_eval, node.values), strict=True))
        if (isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id == "dict"
                and len(node.args) <= 1 and all(keyword.arg for keyword in node.keywords)):
            kwargs = {keyword.arg: ast.literal_eval(keyword.value) for keyword in node.keywords}
            if len(kwargs) == len(node.keywords):
                base = read_request(node.args[0], seen) if node.args else {}
                return {**base, **kwargs}
        raise ValueError("Expected a literal upstream Babylon input or a named fixture")

    def is_table_call(node):
        if not isinstance(node, ast.Call):
            return False
        func = node.func
        return (isinstance(func, ast.Attribute) and func.attr == "build_babylon_tables"
                or isinstance(func, ast.Name) and func.id == "build_babylon_tables")

    requests = {}
    reviewed = set()
    keys = {"date", "time", "zone", "lat", "lon"}
    for function in module.body:
        if not isinstance(function, ast.FunctionDef):
            continue
        for node in ast.walk(function):
            if not is_table_call(node):
                continue
            if len(node.args) != 1 or node.keywords:
                raise ValueError(f"Unexpected upstream Babylon call in {function.name}")
            request = read_request(node.args[0])
            if request.keys() != keys or not all(isinstance(value, str) and value for value in request.values()):
                raise ValueError(f"Invalid upstream Babylon civil/place input in {function.name}")
            raw = json.dumps(request, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
            requests.setdefault(raw, set()).add(function.name)
            reviewed.add(node)
    if not requests or reviewed != {node for node in ast.walk(module) if is_table_call(node)}:
        raise ValueError("Expected upstream Babylon calls inside test module functions")
    for name, used in read_bindings.items():
        if mentions[name] != used or name in parameters:
            raise ValueError(f"Upstream Babylon input is used outside the reviewed requests: {name}")
    return [{
        "id": "upstream/babylontables/" + sha256(raw.encode())[:16],
        "endpoint": "/astroextra/babylontables",
        "requestText": raw,
        "upstreamCase": {"test": "test_babylon_tables.py", "functions": sorted(functions)},
    } for raw, functions in requests.items()]


def bazi_solar_offset_cases(source):
    """Map the reviewed numerical JUnit anchors to civil inputs on the signed Java endpoint."""
    if sha256(source.replace("\r\n", "\n").encode()) != SOLAR_TEST_SHA256:
        raise ValueError("Upstream solar offset assertions changed; review the HTTP input projection")
    return solar_offset_http_rows()


def solar_offset_http_rows():
    rows = []

    def add(label, day, clock, zone, lon, mode, bounds):
        request = dict(date=day, time=clock, zone=zone, lon=lon, lat="31n38",
                       timeAlg=mode, after23NewDay=0, lateZiHourUseNextDay=1, gender=True)
        rows.append({"id": "upstream/bazi/solar-offset/" + label, "endpoint": "/bazi/direct",
                     "requestText": json.dumps(request, separators=(",", ":")),
                     "upstreamCase": {"test": "RealSunTimeOffsetTest", "offsetSeconds": list(bounds)}})

    # The original JUnit additionally exercises numerical-only APIs such as base longitude at -20:00.
    for label, day, clock, bounds in (
        ("meeus", "1992-10-13", "00:00:00", (820, 826)),
        ("max", "2026-11-03", "12:00:00", (966, 1002)), ("min", "2026-02-11", "12:00:00", (-870, -834)),
        ("apr", "2026-04-15", "12:00:00", (-36, 36)), ("jun", "2026-06-13", "12:00:00", (-36, 36)),
        ("dec", "2026-12-25", "12:00:00", (-36, 36)),
    ):
        add(label, day, clock, "+00:00", "0e00", 0, bounds)
    for label, zone, lon, mode, bounds in (
        ("nanjing-real", "+08:00", "118e27", 0, (592, 632)),
        ("urumqi-real", "+08:00", "87e36", 0, (-6810, -6774)),
        ("beijing-real", "+08:00", "116e00", 0, (4, 44)),
        ("nanjing-mean", "+08:00", "118e27", 3, (-372, -372)),
        ("urumqi-mean", "+08:00", "87e36", 3, (-7776, -7776)),
        ("east-minute", "+08:00", "120e01", 3, (4, 4)), ("east-center", "+08:00", "120e00", 3, (0, 0)),
        ("west", "-05:00", "74w00", 3, (240, 240)), ("sydney", "+10:00", "151e12", 3, (288, 288)),
        ("india", "+05:30", "82e30", 3, (0, 0)), ("india-real", "+05:30", "82e30", 0, (966, 1002)),
        ("beijing-mean", "+08:00", "116e00", 3, (-960, -960)),
    ):
        add(label, "2026-11-03", "12:00:00", zone, lon, mode, bounds)
    return rows


SUITES = {
    'bazi-solar-offset': {
        'test': SOLAR_TEST, 'read': bazi_solar_offset_cases, 'kind': 'java-direct',
        'sourceId': f'java:{SOLAR_CONTROLLER}:PaiBaZiController.birth', 'endpoint': '/bazi/direct',
        'scenario': 'boundary', 'candidatePointer': '',
    },
    'chart3d-frozen': {
        'test': TEST_PATH, 'runtime': (HTTP_PATH, ENGINE_PATH), 'read': chart3d_cases,
        'sourceId': CHART3D_SOURCE_ID, 'endpoint': '/chart3d/state',
        'scenario': 'nondefault', 'candidatePointer': '/Result',
    },
    'qizheng-polar': {
        'test': QIZHENG_TEST_PATH, 'runtime': (QIZHENG_HTTP_PATH, QIZHENG_ENGINE_PATH), 'read': qizheng_polar_cases,
        'sourceId': QIZHENG_SOURCE_ID, 'endpoint': '/qizhengkin/pan',
        'scenario': 'boundary', 'candidatePointer': '',
    },
    'babylon-tables': {
        'test': BABYLON_TEST_PATH, 'runtime': (BABYLON_HTTP_PATH, BABYLON_ENGINE_PATH),
        'read': babylon_table_cases, 'sourceId': BABYLON_SOURCE_ID, 'endpoint': '/astroextra/babylontables',
        'scenario': 'nondefault', 'candidatePointer': '/Result',
    },
}
DEFAULT_SUITE = 'chart3d-frozen'


def build_plan(repository, revision, identity, origin, runtime_project, suite_name=DEFAULT_SUITE, *,
               python_identity=None, java_package=None):
    suite = SUITES[suite_name]
    test_path = suite['test']

    def git(*args):
        return subprocess.check_output(["git", "-C", str(repository), *args], timeout=30)
    repository = Path(git("rev-parse", "--show-toplevel").decode("utf-8").strip()).resolve(strict=True)
    commit = git("rev-parse", "--verify", "--end-of-options", revision + "^{commit}").decode().strip()
    names = git("ls-tree", "-r", "--name-only", "-z", commit).decode("utf8").split("\0")
    tests = [name for name in names if name == test_path or name.endswith("/" + test_path)]
    if len(tests) != 1:
        raise ValueError(f"Expected exactly one versioned upstream test at {test_path}")
    prefix = tests[0][:-len(test_path)]
    source_root = repository / prefix
    if suite.get("kind") == "java-direct":
        if python_identity is None or java_package is None:
            raise ValueError("Signed Java recording requires the paired Python identity and audited Java package")
        refresh = importlib.import_module("refresh-technique-recordings")
        sources = refresh.JAVA_PROTOCOL | {test_path, SOLAR_CONTROLLER, SOLAR_MODEL}
        commit, hashes, _ = refresh.reference_context(source_root, commit, runtime_project, sources, set())
        binding, jars = refresh.java_runtime_binding(runtime_project, identity, python_identity)
        package = java_package.resolve(strict=True)
        if not package.is_relative_to(refresh.ROOT / "target/workspace-test-artifacts"):
            raise ValueError("Use the Java package audit from the workspace test artifacts")
        binding["packageEvidence"] = {"path": workspace_path(refresh.ROOT, package), "sha256": sha256(package.read_bytes())}
        jar_hashes = {}
        for jar in jars:
            with open(jar, "rb") as stream:
                jar_hashes[jar] = hashlib.file_digest(stream, "sha256").hexdigest()
        return {"version": 1, "suite": suite_name, "referenceKind": "java-direct", "referenceRoot": str(source_root),
                "referenceRevision": commit, "sourcePaths": list(hashes), "sourceInputHashes": hashes,
                "runtimeArtifacts": list(jar_hashes), "runtimeArtifactHashes": jar_hashes, "runtimeIdentity": identity,
                "javaRuntime": binding, "origin": origin, "cases": suite["read"]((source_root / test_path).read_text(encoding="utf8"))}
    if python_identity is not None or java_package is not None:
        raise ValueError("Paired Python and Java package arguments are only valid for signed Java tests")
    runtime_paths = suite["runtime"]
    sources = {}
    runtime_hashes = {}
    for name in (test_path, *runtime_paths):
        tagged = git("show", commit + ":" + prefix + name)
        working = (source_root / name).read_bytes()
        if tagged.replace(b"\r\n", b"\n") != working.replace(b"\r\n", b"\n"):
            raise ValueError("Checked-out reference differs from the selected revision: " + name)
        sources[name] = working
        if name in runtime_paths:
            runtime_path = (runtime_project / name).resolve(strict=True)
            if not runtime_path.is_relative_to(runtime_project):
                raise ValueError("Reference runtime artifact is outside the pinned project: " + name)
            installed = runtime_path.read_bytes()
            if installed.replace(b"\r\n", b"\n") != tagged.replace(b"\r\n", b"\n"):
                raise ValueError("Reference runtime source differs from the selected revision: " + name)
            runtime_hashes[str(runtime_path)] = sha256(installed)
    cases = suite['read'](sources[test_path].decode("utf-8-sig"))
    return {
        "version": 1, "suite": suite_name, "referenceKind": "python-direct",
        "referenceRoot": str(source_root), "referenceRevision": commit,
        "sourcePaths": list(sources),
        "sourceInputHashes": {name: sha256(data) for name, data in sources.items()},
        "runtimeArtifacts": list(runtime_hashes), "runtimeArtifactHashes": runtime_hashes,
        "runtimeIdentity": identity, "origin": origin, "cases": cases,
    }


def validated_solar_plan(plan, revision):
    if (plan.get("suite") != "bazi-solar-offset" or plan.get("referenceKind") != "java-direct"
            or plan.get("referenceRevision") != revision or plan.get("diagnostic")
            or not plan.get("javaRuntime", {}).get("packageEvidence")
            or not plan.get("sourceInputHashes", {}).get(SOLAR_TEST)
            or plan.get("cases") != solar_offset_http_rows()):
        raise ValueError("Expected a matching active-release signed solar-offset plan with all reviewed inputs")


def project_coverage(baseline, record_plan_bytes, capture_bytes, capture_path, *, solar_revision=None):
    """Add selected test rows without replacing any existing coverage policy."""
    capture = json.loads(gzip.decompress(capture_bytes))
    meta = capture['meta']
    if solar_revision is not None:
        record_plan_bytes = meta.get("recordPlanText", "").encode()
        if not record_plan_bytes:
            raise ValueError("No embedded solar-offset plan; refresh the signed recording")
    plan = json.loads(record_plan_bytes)
    if solar_revision is not None:
        validated_solar_plan(plan, solar_revision)
    if (meta.get('complete') is not True or meta.get('planSha256') != sha256(record_plan_bytes)
            or not plan.get('referenceRevision') or meta.get('referenceRevision') != plan['referenceRevision']):
        raise ValueError('Complete recording from the selected reference plan required')
    suite_name = plan.get('suite', DEFAULT_SUITE)
    if suite_name not in SUITES:
        raise ValueError(f'Unknown upstream test suite: {suite_name}')
    suite = SUITES[suite_name]
    matches = [entry for entry in baseline['entries'] if entry['sourceId'] == suite['sourceId']]
    if len(matches) != 1 or matches[0]['referenceKind'] != suite.get('kind', 'python-direct') or matches[0]['referenceEndpoint'] != suite['endpoint']:
        raise ValueError(f'Missing or changed coverage entry for {suite_name}')
    if suite.get('kind') == 'java-direct' and (
            plan.get('referenceKind') != 'java-direct' or meta.get('source') != 'java-direct'
            or not all(meta.get(key) is True for key in ('sourceUnchanged', 'runtimeUnchanged', 'inputsUnchanged'))
            or meta.get('upstreamAssertions') != {'passed': len(plan['cases']), 'failed': 0}
            or not plan.get('javaRuntime', {}).get('packageEvidence') or not plan['cases']):
        raise ValueError('Signed Java recording lacks a complete matching set of upstream HTTP checks')
    entry = matches[0]
    cases = list(entry['cases'])
    known = {case['id'] for case in cases}
    planned = plan['cases']
    if not planned or len(planned) != len(capture['cases']):
        raise ValueError('Capture count differs from the reference plan')
    file_hash = sha256(capture_bytes)
    for index, (wanted, actual) in enumerate(zip(planned, capture['cases'], strict=True)):
        if (any(key not in wanted or actual.get(key) != wanted[key]
                for key in ('id', 'endpoint', 'requestText', 'upstreamCase'))
                or actual['endpoint'] != entry['referenceEndpoint'] or actual.get('recordingError')):
            raise ValueError(f'recorded case differs from the plan at index {index}')
        case_id = actual['id']
        if case_id in known:
            raise ValueError('Duplicate upstream case ID: ' + case_id)
        known.add(case_id)
        cases.append({
            'id': case_id, 'scenarios': [suite['scenario']],
            'recording': {'path': capture_path, 'sha256': file_hash, 'index': index, 'id': case_id},
            'comparison': {'mode': 'full-json', 'numericPolicy': 'exact', 'referencePointer': '',
                           'candidatePointer': suite['candidatePointer'], 'excludedPointers': [], 'arrayOrder': 'preserve'},
        })
    return {**baseline, 'entries': [{**entry, 'cases': cases}]}


def workspace_path(root, path):
    resolved = path.resolve()
    if not resolved.is_relative_to(root):
        raise ValueError('Replay evidence must be in the workspace')
    relative = resolved.relative_to(root)
    if not relative.parts or '.data' in relative.parts:
        raise ValueError('Replay evidence must be outside user data')
    return relative.as_posix()


def build_replay_plan(args):
    workspace = Path(__file__).resolve().parents[2]
    capture = workspace_path(workspace, args.capture)
    overlay = workspace_path(workspace, args.coverage_out)
    inventory = workspace_path(workspace, args.inventory)
    plan_bytes = args.record_plan.read_bytes() if args.record_plan else None
    coverage = project_coverage(json.loads(args.coverage.read_bytes()), plan_bytes, args.capture.read_bytes(), capture,
                                solar_revision=getattr(args, "solar_revision", None))
    coverage_bytes = (json.dumps(coverage, ensure_ascii=False, indent=2) + '\n').encode('utf-8')
    identity = json.loads(args.candidate_identity.read_bytes())
    inventory_sha = sha256(args.inventory.read_bytes())
    with args.coverage_out.open('xb') as output:
        output.write(coverage_bytes)
    return {
        'version': 1, 'sourceIds': [coverage['entries'][0]['sourceId']], 'retainEvidence': 'differences',
        'origin': args.candidate_origin, 'identity': identity,
        'inventory': inventory, 'inventorySha256': inventory_sha,
        'coverage': overlay, 'coverageSha256': sha256(coverage_bytes),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest='command', required=True)
    record = commands.add_parser('record-plan', help='import a reviewed upstream test suite')
    record.add_argument('--suite', choices=SUITES, default=DEFAULT_SUITE)
    record.add_argument('--repository', required=True, type=Path)
    record.add_argument('--revision', required=True)
    record.add_argument('--identity', required=True, type=Path)
    record.add_argument('--origin', required=True)
    record.add_argument('--runtime-project', required=True, type=Path)
    record.add_argument('--python-identity', type=Path, help='paired source Python listener identity for signed Java')
    record.add_argument('--java-package', type=Path, help='output of reference-java-package.py for the selected revision')
    replay = commands.add_parser('replay-plan', help='combine a capture with the existing technique coverage')
    replay.add_argument('--record-plan', required=True, type=Path)
    replay.add_argument('--capture', required=True, type=Path)
    replay.add_argument('--coverage-out', required=True, type=Path)
    replay.add_argument('--candidate-origin', required=True)
    replay.add_argument('--candidate-identity', required=True, type=Path)
    replay.add_argument('--coverage', type=Path, default=Path('docs/verification/reference-technique-coverage.json'))
    replay.add_argument('--inventory', type=Path, default=Path('docs/verification/reference-backend-inventory.json'))
    args = parser.parse_args()
    if args.command == 'record-plan':
        plan = build_plan(args.repository.resolve(strict=True), args.revision,
                          json.loads(args.identity.read_bytes()),
                          args.origin, args.runtime_project.resolve(strict=True), args.suite,
                          python_identity=json.loads(args.python_identity.read_bytes()) if args.python_identity else None,
                          java_package=args.java_package)
    else:
        plan = build_replay_plan(args)
    print(json.dumps(plan, indent=2))


if __name__ == '__main__':
    main()
