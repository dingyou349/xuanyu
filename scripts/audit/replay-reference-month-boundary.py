"""Compare all eight official month-pillar examples at each public StarQue chart operation."""
import argparse
import ast
from contextlib import closing
from decimal import Decimal
import gzip
from http.client import HTTPConnection
import importlib
import json
from pathlib import Path
import subprocess
import tempfile
from urllib.request import build_opener, ProxyHandler

common = importlib.import_module("replay-upstream-calendar-junit")
active, server = common.active, common.server
TEST = "vendor/test_month_pillar_boundary.py"
# kinwuzhao.jieqi.gangzhi and kinastro._compute_four_pillars are separately exercised
# by the vendor test; neither is the pillar supplier for an additional registered Horosa route.
OPERATIONS = {
    "/wuzhao/pan": "kinwuzhao.config", "/wangji/pan": "kinwangji",
    "/shenyishu/pan": "shenyishu", "/taiyi/pan": "kintaiyi",
}


def fixtures(raw):
    tree = ast.parse(raw)
    assigned = [node.value for node in tree.body if isinstance(node, ast.Assign) and
                any(isinstance(target, ast.Name) and target.id == "CASES" for target in node.targets)]
    if len(assigned) != 1:
        raise ValueError("Ambiguous upstream CASES")
    rows = ast.literal_eval(assigned[0])
    if len(rows) != 8 or len({tuple(row[:5]) for row in rows}) != len(rows):
        raise ValueError("Review changed upstream dates")
    for row in rows:
        if (len(row) != 7 or any(type(value) is not int for value in row[:5]) or
                not isinstance(row[5], str) or len(row[5]) != 2 or
                (row[6] is not None and (not isinstance(row[6], str) or len(row[6]) != 2))):
            raise ValueError("Review changed pillar expectations")
    return rows


def extract(route, result):
    if route in ("/wuzhao/pan", "/taiyi/pan"):
        return result["ganzhi"]["year"], result["ganzhi"]["month"]
    if route == "/wangji/pan":
        values = result["raw"]["干支"]
        if not isinstance(values, list) or len(values) < 2:
            raise ValueError("Missing Huangji year and month pillars")
        return values[0], values[1]
    columns = result["shenyishu"]["pillars"]
    return columns[0]["ganzhi"], columns[1]["ganzhi"]


def source_routes(release):
    history = importlib.import_module("inspect-reference-recording-order")
    entries = history.coverage_for(release)["entries"]
    routes = {}
    shards = {}
    interpreters = set()
    for entry in entries:
        path = entry["referenceEndpoint"]
        if entry["referenceKind"] != "python-direct" or path not in OPERATIONS:
            continue
        if path in routes or entry["candidate"]["adapter"] != "native-endpoint" or not entry["cases"] or any(
                case["comparison"] != active.FULL_RESPONSE for case in entry["cases"]):
            raise ValueError("Ambiguous or incomplete active-release comparison: " + path)
        ref = entry["cases"][0]["recording"]
        group = shards.setdefault(ref["path"], {"sha256": ref["sha256"], "rows": {}})
        if group["sha256"] != ref["sha256"]:
            raise ValueError("Conflicting recording references for " + ref["path"])
        group["rows"][ref["index"]] = ref
        routes[path] = entry["candidate"]["endpoint"]
    for path, group in shards.items():
        shard, _ = history.inspect_shard(active.ROOT, path, group, None, release["referenceRevision"])
        if shard["kind"] != "python-direct" or not shard["_process"]:
            raise ValueError("Missing source process provenance: " + path)
        interpreters.add(shard["_process"][4])
    if set(routes) != set(OPERATIONS) or len(interpreters) != 1:
        raise ValueError("Release catalogue or source interpreter mismatch")
    return routes, interpreters.pop()


def source_checkpoint(report):
    # Keep raw source bytes in the local capture. Ignore JSON object order when
    # pinning the original response across independent reference processes.
    return {
        "referenceRevision": report["referenceRevision"],
        "upstreamTestSha256": report["upstreamTestSha256"],
        "runtimePackageSha256": report["runtimePackageSha256"],
        "cases": [
            {"endpoint": row["endpoint"], "request": json.loads(row["requestText"]),
             "sourceJsonSha256": common.digest(active.encoded(json.loads(row["sourceText"])))}
            for row in report["rows"]
        ],
    }


def replay(args):
    state_root = active.ROOT / "target/tmp"
    if state_root.resolve() != state_root or server.OUTPUT_ROOT.resolve() != server.OUTPUT_ROOT:
        raise ValueError("Use direct workspace target directories")
    source = args.source_root.resolve(strict=True)
    runtime = args.runtime.resolve(strict=True)
    python = runtime / "rt/python/python.exe"
    binary = args.candidate.resolve(strict=True)
    server.verify_candidate_binary(binary, args.candidate_sha256)
    release = json.loads(active.RELEASE.read_bytes())
    revision = release["referenceRevision"]
    original = subprocess.check_output(["git", "--no-replace-objects", "-C", source, "show", revision + ":./" + TEST], timeout=30)
    checked = (source / TEST).read_bytes()
    if checked.replace(b"\r\n", b"\n") != original.replace(b"\r\n", b"\n"):
        raise ValueError("Upstream test does not match the active release")
    samples = fixtures(original)
    routes, python_sha = source_routes(release)
    if common.file_digest(python) != python_sha:
        raise ValueError("Interpreter differs from the approved recordings")

    def package():
        result = json.loads(subprocess.check_output([python, "-I", "-B", "-X", "utf8",
            Path(__file__).with_name("reference-python-package.py"), "--reference-root", source,
            "--revision", revision, "--runtime-project", runtime / "project"], timeout=120))
        if not result["matching"] or result["revision"] != revision or result["python"]["sha256"] != python_sha:
            raise ValueError("Release Python package mismatch")
        return result["packageSha256"]

    sha = package()
    common.REFERENCE_PORT = 18917
    server.PORT, server.ORIGIN = 18918, "http://127.0.0.1:18918"
    opener = build_opener(ProxyHandler({}), server.NoRedirect())
    responses = []
    state_root.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=state_root, prefix="month-boundary-") as temporary:
        state = Path(temporary)
        native = state / "native"
        native.mkdir()
        with (common.reference_python(runtime, state) as src_id,
              server.isolated_candidate(opener, binary, args.candidate_sha256, native) as dst_id,
              closing(HTTPConnection("127.0.0.1", common.REFERENCE_PORT, timeout=90)) as src,
              closing(HTTPConnection("127.0.0.1", server.PORT, timeout=90)) as dst):
            if src_id["sha256"] != python_sha:
                raise ValueError("Original process identity mismatch")
            for route, operation in routes.items():
                for y, mo, d, h, mi, month, year in samples:
                    params = dict(year=y, month=mo, day=d, hour=h, minute=mi)
                    if route == "/shenyishu/pan":
                        params["hourSource"] = "auto"
                    request = active.encoded(params)
                    status_a, a = common.post(src, route, request)
                    status_b, b = common.post(dst, "/api/v1/predict/native", active.encoded({"endpoint":operation,"params":params}))
                    sa, sb = json.loads(a, parse_float=Decimal), json.loads(b, parse_float=Decimal)
                    success = all(isinstance(data, dict) and type(data.get("ResultCode")) is int and
                                  data["ResultCode"] == 0 and isinstance(data.get("Result"), dict)
                                  for data in (sa, sb))
                    source_columns = candidate_columns = None
                    if success:
                        try:
                            source_columns = extract(route, sa["Result"])
                            candidate_columns = extract(route, sb["Result"])
                        except (IndexError, TypeError, KeyError, ValueError):
                            pass
                    delta = sorted(server.differences(sa, sb))
                    valid = (status_a == status_b == 200 and success and source_columns is not None and
                             len(source_columns) == 2 and source_columns[1] == month and
                             (year is None or source_columns[0] == year) and candidate_columns == source_columns and not delta)
                    responses.append(dict(endpoint=route, candidateEndpoint=operation, engine=OPERATIONS[route],
                        requestText=request.decode(), sourceStatus=status_a, candidateStatus=status_b,
                        sourceText=a.decode(), candidateText=b.decode(), sourceSha256=common.digest(a), candidateSha256=common.digest(b),
                        expectedMonth=month,expectedYear=year,sourceColumns=source_columns,candidateColumns=candidate_columns,
                        differingPaths=delta[:10], differenceCount=len(delta), passed=valid))
                print(route, sum(r["passed"] for r in responses if r["endpoint"] == route), "/", len(samples), flush=True)
    if package() != sha:
        raise ValueError("Changed source runtime during replay")
    report = dict(referenceRevision=revision, upstreamTest=TEST, upstreamTestSha256=common.digest(original),
                  runtimePackageSha256=sha, candidateSha256=args.candidate_sha256, referenceIdentity=src_id,
                  candidateIdentity=dst_id, rows=responses)
    output = server.OUTPUT_ROOT / "upstream-month-boundary.latest.json.gz"
    common.atomic_output(output, gzip.compress(active.encoded(report), mtime=0))
    print("report", output, common.file_digest(output), flush=True)
    receipt = Path(__file__).with_name("manifests") / "upstream-month-boundary.v315.json"
    if source_checkpoint(report) != json.loads(receipt.read_bytes())["reference"]:
        raise ValueError("Original HTTP responses differ from the reviewed month-boundary recording")
    return int(not all(row["passed"] for row in responses))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for option in ("source-root", "runtime", "candidate"):
        parser.add_argument("--" + option, type=Path, required=True)
    parser.add_argument("--candidate-sha256", required=True)
    raise SystemExit(replay(parser.parse_args()))
