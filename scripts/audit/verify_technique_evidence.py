"""Validate producer results against this invocation's plan, identities and case ledger."""
from collections import Counter
from decimal import Decimal
import gzip
import hashlib
import importlib
import json
from pathlib import Path
import re
import subprocess


def require(condition, message):
    if not condition:
        raise ValueError(message)


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def read_json(path):
    with (gzip.open if path.suffix == ".gz" else open)(path, "rt", encoding="utf-8-sig") as stream:
        return json.load(stream)


def is_hash(value):
    return isinstance(value, str) and bool(re.fullmatch(r"[0-9a-f]{64}", value))


def exact_keys(actual, expected, label):
    actual, expected = list(actual), list(expected)
    require(bool(expected) and len(set(expected)) == len(expected), f"{label}: empty or duplicate plan")
    missing = sorted(set(expected) - set(actual), key=str)
    extra = sorted(set(actual) - set(expected), key=str)
    duplicates = [key for key, count in Counter(actual).items() if count > 1]
    require(not (missing or extra or duplicates),
            f"{label}: missing {len(missing)} {missing[:3]}, extra {len(extra)} {extra[:3]}, duplicate {duplicates[:3]}")


def check_counts(counts):
    require(isinstance(counts, dict), "No executed case counts")
    for key in ("collected", "passed", "failed", "skipped"):
        require(type(counts.get(key)) is int and counts[key] >= 0, f"Invalid count: {key}")
    require(counts["collected"] > 0 and counts["collected"] == counts["passed"] + counts["failed"]
            and all(counts.get(key, 0) == 0 for key in ("skipped", "todo", "cancelled")),
            f"Empty, skipped or unaccounted cases: {counts}")


def check_cases(rows, expected, counts, key=lambda row: row["id"]):
    check_counts(counts)
    exact_keys((key(row) for row in rows), expected, "executed cases")
    states = Counter(row["status"] for row in rows)
    require(len(rows) == counts["collected"] and states == Counter(passed=counts["passed"], failed=counts["failed"]),
            "Per-case statuses differ from the producer totals")


def compared(rows, counts):
    failures = []
    for row in rows:
        if row["status"] in ("fail", "failed"):
            failure = {k: row[k] for k in ("sourceId", "id", "caseId", "behaviorId", "error", "differenceCount", "evidence")
                       if k in row}
            paths = row.get("differences", row.get("firstPaths"))
            if paths:
                failure["firstDifferences"] = paths[:3]
            failures.append(failure)
    return {"status": "failed" if counts["failed"] else "passed", "counts": counts, "failures": failures}


def check_artifact(path, expected):
    require(is_hash(expected) and digest(Path(path)) == expected, f"Evidence bytes changed: {path}")


def owned_artifact(directory, name, expected):
    path = (directory / name).resolve(strict=True)
    require(path.is_relative_to(directory.resolve()), f"Evidence outside this run: {name}")
    check_artifact(path, expected)
    return path


def process_ok(result):
    return (isinstance(result, dict) and result.get("finished") is True and result.get("exitCode") == 0
            and not result.get("signal") and not result.get("timedOut"))


def behavior_result(report, revision):
    source, counts, rows = report["source"], report["summary"], report["obligations"]
    require(source.get("status") == "current" and source.get("referenceRevision") == revision,
            "Behavior inventory is not bound to the reviewed active reference")
    ids = [row["id"] for row in rows]
    require(all(isinstance(key, str) and key for key in ids) and bool(ids) and len(set(ids)) == len(ids),
            "Empty or duplicate behavior obligations")
    observed = Counter(row["status"] for row in rows)
    keys = ("verified", "failed", "missing", "blocked")
    require(counts["applicable"] == len(rows) and set(observed) <= set(keys)
            and all(type(counts.get(k)) is int and counts[k] == observed[k] for k in keys),
            "Behavior totals do not match the individual obligations")
    return {"status": "failed" if observed["failed"] else "blocked" if observed["missing"] or observed["blocked"]
            else "passed", "counts": counts,
            "outstanding": [{"id": row["id"], "status": row["status"], "reason": row.get("reason")}
                            for row in rows if row["status"] != "verified"]}


def http_result(report, inputs, coverage):
    gate, = [g for g in report["gates"] if g["id"] == "reference-techniques"]
    require(gate.get("complete") is True and "selection" not in gate and not gate.get("diagnostics"),
            gate.get("reason") or f"Incomplete or scoped HTTP replay: {gate.get('diagnostics')}")
    require(report["collection"]["ok"] and report["inputSnapshot"]["unchanged"]
            and report["inputSnapshot"]["before"]["sha256"] == inputs["workspace"]["sha256"],
            "HTTP workflow used a different workspace snapshot or an incomplete collection")
    require(gate["referenceCheckout"] == inputs["reference"] and
            gate["referenceRevision"] == inputs["reference"]["referenceRevision"], "HTTP reference checkout differs")
    stamps = gate["inputSnapshot"]
    require(stamps["unchanged"] and stamps["before"] == stamps["after"], "HTTP evidence changed during replay")
    for kind, sha in inputs.get("formalInputs", inputs["effectiveInputs"]).items():
        require(any(Path(path).name == f"{kind}-{sha}.json" and value == sha for path, value in stamps["before"].items()),
                f"HTTP replay did not use the pinned {kind}")
    before, after = gate["identityBefore"], gate["identityAfter"]
    require(before["ok"] and after["ok"] and before["observed"] == after["observed"] and
            before["observed"]["sha256"] == inputs["candidate"]["sha256"] and
            Path(before["observed"]["executablePath"]).resolve() == Path(inputs["candidate"]["path"]),
            "HTTP candidate process differs")
    rows, counts = gate["cases"], gate["counts"]
    expected = [(entry["sourceId"], case["id"]) for entry in coverage["entries"] for case in entry["cases"]]
    check_cases(rows, expected, counts, key=lambda row: (row["sourceId"], row["id"]))
    require(all(all(is_hash(row.get(k)) for k in ("requestSha256", "referenceSha256", "comparisonSha256"))
                and (row["status"] == "failed" or is_hash(row.get("candidateResponseSha256"))) for row in rows),
            "HTTP result has no recorded request, reference, comparison policy or candidate response")
    result = compared(rows, counts)
    require(gate["status"] == result["status"] and process_ok(gate["process"]), "HTTP comparison or audit status differs")
    return {**result, "sources": len({row["sourceId"] for row in rows})}


def chart_entry_result(report, plan, inputs, run_id, exit_code):
    reference = inputs["reference"]
    kind = "chart-entries"
    endpoint = "/api/v1/charts/calculate"
    identity = report["candidateIdentity"]["before"]
    require(report.get("schemaVersion") == 1 and report.get("collector") == kind and report.get("endpoint") == endpoint
            and report.get("runId") == run_id and report.get("referenceRevision") == plan.get("referenceRevision") == reference["referenceRevision"]
            and Path(report["referenceRoot"]).resolve() == Path(reference["sourceRoot"]).resolve()
            and report.get("coverageSha256") == plan.get("coverageSha256")
            and report["driverHashes"] == plan["driverHashes"]
            and identity == report["candidateIdentity"]["after"] and identity["sha256"] == report["candidateSha256"] == inputs["candidate"]["sha256"]
            and Path(identity["executablePath"]).resolve() == Path(inputs["candidate"]["path"]).resolve(),
            "Chart entry replay identity or active reference differs")
    require(report["missingKinds"] == plan["missingKinds"], "Missing chart entry kinds differ from plan")
    raw, rows = report["counts"], report["cases"]
    counts = {"collected": raw["total"], "passed": raw["passed"], "failed": raw["failed"], "skipped": 0}
    check_cases(rows, (row["id"] for row in plan["cases"]), counts)
    by_kind = {key: {"cases": 0} for key in plan["byKind"]}
    for row, expected in zip(rows, plan["cases"], strict=True):
        require(all(row.get(key) == expected[key] for key in ("id", "kind", "targetId")) and row.get("method") == "POST"
                and row.get("path") == endpoint and row["input"].get("kind") == row["kind"]
                and (row["status"] == "passed") == (row["differenceCount"] == 0)
                and (row["status"] != "passed" or row["candidate"]["httpStatus"] == 200), "Chart entry case or outcome differs")
        for data, txt, sha in ((row["source"], "requestText", "requestSha256"), (row["source"], "decodedText", "decodedSha256"),
                               (row["candidate"], "decodedText", "decodedSha256")):
            require(hashlib.sha256(data[txt].encode()).hexdigest() == data[sha], "Raw chart entry body differs from its digest")
        count = by_kind[row["kind"]]
        count["cases"] += 1
        count[row["status"]] = count.get(row["status"], 0) + 1
    require(by_kind == report["byKind"] and all(by_kind[key]["cases"] == value["cases"] for key, value in plan["byKind"].items()),
            "Chart entry results differ from their per-kind totals")
    require(exit_code == int(bool(counts["failed"] or report["missingKinds"])), "Chart entry process exit and evidence disagree")
    result = compared(rows, counts)
    result.update(byKind=by_kind, missingKinds=report["missingKinds"])
    if report["missingKinds"]:
        if result["status"] == "passed":
            result["status"] = "blocked"
        result["reason"] = "No comparable source cases for service kinds: " + ", ".join(report["missingKinds"])
    return result


def stateful_result(report, inputs):
    if not report.get("replays") and report.get("status") in ("blocked", "invalid"):
        return {"status": report["status"], "reason": report.get("reason"), "counts": report.get("counts")}
    require(report["sourceRevision"] == inputs["reference"]["referenceRevision"], "Stateful reference revision differs")
    groups = report["replays"]
    exact_keys((row["id"] for row in groups), ("bazi-pattern", "archives"), "stateful groups")
    result = {"status": report["status"], "counts": report.get("counts"), "reason": report.get("reason"), "groups": []}
    for group in groups:
        detail = {k: group[k] for k in ("id", "status", "reason", "counts", "declarations", "reportPath", "reportSha256")
                  if k in group}
        result["groups"].append(detail)
        if group["status"] != "passed":
            continue
        check_counts(group["counts"])
        require(group["counts"]["failed"] == 0 and process_ok(group["process"]) and group["declarations"],
                f"Stateful group incomplete: {group['id']}")
        check_artifact(group["reportPath"], group["reportSha256"])
        raw = read_json(Path(group["reportPath"]))
        identities = ([item["identity"] for item in raw["candidates"]] if group["id"] == "bazi-pattern"
                      else [raw["candidateIdentity"]])
        require(identities and all(i["sha256"] == inputs["candidate"]["sha256"] for i in identities),
                "Stateful candidate differs")
    if result["status"] == "passed":
        check_counts(result["counts"])
        require(all(row["status"] == "passed" for row in groups) and result["counts"]["failed"] == 0 and
                result["counts"]["collected"] == sum(row["counts"]["collected"] for row in groups),
                "Stateful aggregate dropped a group")
    return result


def consumer_result(report, plan, name, inputs, run_id):
    ref = inputs["reference"]
    require(report["lane"] == name and report["runId"] == run_id and report["complete"] is True
            and report["referenceRevision"] == plan["referenceRevision"] == ref["referenceRevision"]
            and Path(report["sourceRoot"]).resolve() in (Path(ref["sourceRoot"]), Path(inputs["checkout"])),
            report.get("error") or f"{name} run, reference or completeness differs")
    artifact = report["candidate"]
    baseline = inputs["candidate" if name == "browser" else "wasm"]
    require(artifact["sha256"] == baseline["sha256"] and
            Path(artifact["path"]).resolve() == Path(baseline["path"]), f"{name} used another artifact")
    require(report["referenceCheckout"] == ref and report["selection"] == plan["selection"]
            and report["expectedCaseSetSha256"] == plan["expectedCaseSetSha256"], "Consumer case plan or source changed")
    require(report.get("orderedCases") == plan.get("orderedCases") and
            report.get("sequence") == plan.get("sequence") and
            report.get("sequenceIdentity") == plan.get("sequenceIdentity") and
            report.get("workbenchSource") == plan.get("workbenchSource"),
            "Consumer request-order or workbench plan changed")
    check_artifact(artifact["path"], artifact["sha256"])
    check_artifact(report["observations"], report["observationsSha256"])
    rows, counts = report["cases"], report["counts"]
    case_key = lambda r: (r["id"], r["obligationId"], r["entry"], r["scope"])
    check_cases(rows, map(case_key, plan["cases"]), counts, case_key)
    if "sequence" in plan:
        ordered_key = lambda r: (r["id"], r["recording"], r["sequenceIndex"], r["sourceRequestSha256"])
        require(list(map(ordered_key, rows)) == list(map(ordered_key, plan["cases"])), "Ordered consumer input or execution order changed")
    if plan["selection"] == "offline-worker":
        engine = report["engine"]
        require(name == "wasm" and engine["offline"] is True and engine["product"].startswith("Chrome/") and
                engine["wasm"]["sha256"] == artifact["sha256"] and engine["cache"]["available"] is True and
                all(engine["cache"][group]["cachedFiles"] == engine["cache"][group]["totalFiles"] > 0
                    for group in ("core", "history")) and
                all(is_hash(engine["warmup"][key]) for key in ("requestSha256", "responseSha256")),
                "Actual disconnected browser worker or cached engine evidence differs")
        require(list(map(case_key, rows)) == list(map(case_key, plan["cases"])),
                "Offline worker execution order differs from its reviewed warm-up plan")
    require(all(row.get("scope") and row.get("entry") and (row["status"] == "failed" or
                all(is_hash(row.get(key)) for key in ("requestSha256", "referenceSha256", "candidateSha256"))) for row in rows),
            f"{name} comparison is missing its entry, scope or original bytes digest")
    result = compared(rows, counts)
    require(report["status"] == result["status"], f"{name} report status differs")
    return {**result, "artifact": artifact, "candidate": artifact,
            "caseIds": [r["id"] for r in rows],
            "orderedCases": [r["id"] for r in report.get("orderedCases", [])]}


def consumer_suite_result(name, groups, components):
    exact_keys(components, {"independent", *groups, *(["offline-worker"] if name == "wasm" else [])}, "required consumer groups")
    independent = components["independent"]
    ordered = [components[group] for group in groups]
    statuses = [r["status"] for r in components.values()]
    if "invalid" in statuses or "blocked" in statuses:
        return {"status": "invalid" if "invalid" in statuses else "blocked", "groups": components}
    displaced = independent["orderedCases"]
    require(displaced and set(displaced) <= {case for r in ordered for case in r["caseIds"]},
            "State-dependent case missing from the registered ordered comparisons")
    if name == "browser":
        identities = [(r["candidate"]["pid"], r["candidate"]["startTicks"]) for r in components.values()]
        require(len(set(identities)) == len(identities), "Each browser order requires a fresh distinct worker process")
    return {"status": "failed" if "failed" in statuses else "passed", "groups": components,
            "counts": {key: sum(r.get("counts", {}).get(key, 0) for r in components.values())
                       for key in ("collected", "passed", "failed", "skipped")}}


def sequence_result(report, plan, candidate_sha, revision, run_id):
    require(report["schema"] == "xuanyu-technique-sequences-v1" and report["complete"] is True and
            report["runId"] == run_id and report["referenceRevision"] == plan["referenceRevision"] == revision and
            report["candidateSha256"] == candidate_sha, report.get("error") or "Ordered replay identity differs")
    groups = report["groups"]
    exact_keys((g["id"] for g in groups), plan["sequences"], "ordered groups")
    rows = []
    for group in groups:
        original, actual = plan["sequences"][group["id"]], group["rows"]
        order = lambda data: [(r["sourceId"], r["caseId"], r["requestSha256"]) for r in data]
        require(order(actual) == order(original) and
                len(original) == group["observed"] == group["expected"] and
                group["candidateIdentityAfterVerified"] is True and group["candidateIdentity"]["sha256"] == candidate_sha,
                f"Ordered requests or candidate identity differ: {group['id']}")
        counts = dict(collected=len(original), skipped=0, passed=group["passed"], failed=group["failed"])
        check_cases(actual, order(original), counts, key=lambda r: (r["sourceId"], r["caseId"], r["requestSha256"]))
        require(all(is_hash(r["referenceSha256"]) and is_hash(r["candidateSha256"])
                    and (r["differenceCount"] == 0) == (r["status"] == "passed") for r in actual),
                "Ordered results are not bound to both responses")
        rows.extend(actual)
    result = compared(rows, report["counts"])
    check_counts(result["counts"])
    require(all(result["counts"][key] == sum(g[key] for g in groups) for key in ("passed", "failed")) and
            result["status"] == report["status"], "Ordered replay totals differ")
    return result


def check_comparison(row):
    require(all(is_hash(row.get(key)) for key in ("inputSha256", "expectedSha256", "actualSha256")),
            "Missing request, original result or candidate result digest")
    status = {"pass": "passed", "fail": "failed", "passed": "passed", "failed": "failed"}.get(row["status"])
    require(status and (status == "passed") == (row["expectedSha256"] == row["actualSha256"]),
            "Per-case status differs from the compared output hashes")
    return status


def totals(rows):
    counted = Counter(row["status"] for row in rows)
    require(rows and set(counted) <= {"passed", "failed"}, "No complete comparison cases")
    return {"collected": len(rows), "passed": counted["passed"], "failed": counted["failed"], "skipped": 0}


def packs_result(report, plan, inputs, run_id, directory):
    ref = report["reference"]
    require(report["runId"] == run_id and report["collector"] == plan["collector"] == "source-packs"
            and Path(ref["root"]).resolve() == Path(inputs["checkout"])
            and ref["revision"] == inputs["reference"]["checkoutHead"]
            and report["candidate"]["revision"] == inputs["workspace"]["head"]
            and report["candidate"]["executableSha256"] == inputs["candidate"]["sha256"],
            "Original source pack or candidate identity differs")
    exact_keys((p["pack"] for p in report["packs"]), (p["pack"] for p in plan["packs"]), "source packs")
    expected = {p["pack"]: p["cases"] for p in plan["packs"]}
    states, problems = Counter(), []
    partial = 0
    for pack in report["packs"]:
        key = lambda row: (row["behaviorId"], row["caseId"])
        rows = pack["cases"]
        exact_keys(map(key, rows), map(key, expected[pack["pack"]]), pack["pack"])
        raw = (directory / pack["rawPath"]).resolve(strict=True)
        require(raw.is_relative_to(directory), "Source pack observations outside run")
        check_artifact(raw, pack["rawSha256"])
        for file, sha in pack.get("sources", {}).items():
            owned_artifact(Path(inputs["checkout"]), file, sha)
        measured = Counter(row["status"] for row in rows)
        require(measured == pack["counts"] and set(measured) <= {"pass", "fail", "blocked", "retired"},
                "Source pack includes missing or unaccounted cases")
        states.update(measured)
        with gzip.open(raw, "rt", encoding="utf-8") as observed:
            for index, row in enumerate(rows):
                values = json.loads(next(observed))
                require(row["rawIndex"] == index and key(values) == key(row) and "input" in values,
                        "Source pack row is bound to another input")
                require(row.get("scope") in {"case", "partial"}, "Invalid source pack comparison scope")
                if row["status"] in {"pass", "fail"}:
                    check_comparison({**row, "expectedSha256": row["referenceSha256"], "actualSha256": row["candidateSha256"]})
                    require((values["expected"] == values["actual"]) == (row["status"] == "pass"),
                            "Source pack raw results do not agree with their comparison")
                    if row["scope"] == "partial":
                        require(isinstance(row.get("fields"), list) and row["fields"] and
                                all(isinstance(field, str) and field for field in row["fields"]),
                                "Partial source comparison is missing its fields")
                        partial += row["status"] == "pass"
                if row["status"] != "pass":
                    problems.append({"pack": pack["pack"], "caseId": row["caseId"], "status": row["status"],
                                     "reason": row.get("reason")})
            require(next(observed, None) is None, "Unexpected raw source pack row")
    if states["retired"]:
        workspace = Path(__file__).resolve().parents[2]
        audit = workspace / "acceptance/oracle/tools/source-pack-retirement.mjs"
        checked = subprocess.run(["node", str(audit), "-", str(workspace)], input=json.dumps(report),
                                 text=True, encoding="utf-8", capture_output=True, timeout=60, check=False)
        require(checked.returncode == 0, f"Source pack retirement proof failed: {checked.stderr.strip()}")
    return {"status": "failed" if states["fail"] else "blocked" if states["blocked"] or not states["pass"] else "passed",
            "counts": {"collected": sum(states.values()), "passed": states["pass"], "failed": states["fail"],
                       "blocked": states["blocked"], "retired": states["retired"],
                       "partialPassed": partial, "fullPassed": states["pass"] - partial}, "failures": problems}


def historical_result(report, plan, inputs, run_id):
    require(report["runId"] == run_id and report["referenceRevision"] == inputs["reference"]["referenceRevision"] and
            Path(report["reference"]["root"]).resolve() == Path(inputs["checkout"]) and
            report["reference"]["head"] == inputs["reference"]["checkoutHead"] and
            is_hash(report["reference"]["bundleSha256"]) and is_hash(report["candidateBundleSha256"]) and
            report["candidateSha256"] == inputs["candidate"]["sha256"],
            "Historical original or candidate bundle identity differs")
    case_key = lambda r: (r["id"], r["scope"], tuple(sorted(r["behaviorIds"])))
    rows = [{**r, "status": check_comparison(r)} for r in report["cases"]]
    counts = totals(rows)
    check_cases(rows, (case_key(r) for r in plan["cases"]), counts, case_key)
    require(report["counts"] == {"total": len(rows), "passed": counts["passed"], "failed": counts["failed"]},
            "Historical summary differs from the measured cases")
    return {**compared(rows, counts), "candidateBundleSha256": report["candidateBundleSha256"],
            "scopeCounts": dict(Counter(r["scope"] for r in rows))}


def http_behavior_result(report, plan, inputs, run_id, directory):
    require(report["schemaVersion"] == 1 and report["runId"] == run_id
            and report["referenceRevision"] == plan["referenceRevision"] == inputs["reference"]["referenceRevision"]
            and Path(report["referenceRoot"]).resolve() == Path(plan["referenceRoot"]).resolve() == Path(inputs["reference"]["sourceRoot"])
            and report["candidateSha256"] == inputs["candidate"]["sha256"], "HTTP behavior identities differ")
    if report["status"] == "invalid":
        return {"status": "invalid", "reason": report.get("error") or "HTTP behavior producer did not finish",
                "observed": len(report.get("cases", []))}
    rows = report["cases"]
    require(report["complete"] is True and report["candidateIdentity"]["sha256"] == inputs["candidate"]["sha256"]
            and report["referenceProvenance"]["checkout"] == inputs["reference"], "HTTP behavior run was incomplete or used another runtime")
    key = lambda r: (r["id"], r["caseId"], r["behaviorId"], r["scope"])
    counts = totals(rows)
    check_cases(rows, (key(r) for r in plan["cases"]), counts, key)
    compare = importlib.import_module("replay-reference-archive-storage").differences
    checked = {}
    def recorded_file(row, kind):
        key = (row[kind + "File"], row[kind + "Sha256"])
        if key not in checked:
            checked[key] = owned_artifact(directory, *key)
        return checked[key]
    for row in rows:
        recorded_file(row, "input")
        original, candidate = recorded_file(row, "reference"), recorded_file(row, "candidate")
        # A source error or HTTP status difference can fail an otherwise equal projection.
        if row["status"] == "failed" or row["referenceSha256"] == row["candidateSha256"]:
            continue
        a, b = (json.loads(file.read_bytes(), parse_float=Decimal) for file in (original, candidate))
        require(next(compare(a, b), None) is None,
                f"HTTP behavior result disagrees with its recorded values: {row['id']}")
    result = compared(rows, counts)
    require(result["status"] == report["status"], "HTTP behavior summary differs")
    return result


def skill_result(report, plan, inputs, run_id, directory):
    require(report["schemaVersion"] == 2 and report["runId"] == run_id and
            report["referenceRevision"] == inputs["reference"]["referenceRevision"] and
            Path(report["referenceRoot"]).resolve() == Path(inputs["checkout"]), "Skill run or reference identity differs")
    expected = {group["id"]: group["cases"] for group in plan["techniques"]}
    exact_keys((g["id"] for g in plan["techniques"]), ("astrochart", "bazi", "solarreturn", "rizi"), "four selected Skill engines")
    groups = report["techniques"]
    exact_keys((g["id"] for g in groups), expected, "executed Skill engines")
    cases = [case for group in groups for case in group["cases"]]
    result = {"status": report["status"], "reason": report.get("error"), "groups": [
        {"id": g["id"], "status": g["status"], "observed": len(g["cases"]), "expected": len(expected[g["id"]])} for g in groups]}
    if result["status"] == "blocked":
        return result
    reference = report.get("referenceIdentityBefore") or {}
    candidate = report.get("candidateIdentityBefore") or {}
    require(report.get("referenceProof", {}).get("checkout") == inputs["reference"] and
            set(reference) == {"python", "java"} and reference == report.get("referenceIdentityAfter") and
            set(candidate) == {"bridge", "gateway"} and candidate == report.get("candidateIdentityAfter") and report["enginePin"],
            "Skill or original runtime identity changed")
    identities = [*reference.values(), *candidate.values()]
    pids = [row.get("pid") for row in identities]
    require(all(type(pid) is int and pid > 0 for pid in pids) and len(set(pids)) == len(pids),
            "Skill or original runtime identity has no distinct process IDs")
    ports = report.get("releasedPorts") or []
    require(isinstance(ports, list) and len(ports) == 5 and
            all(type(port) is int and 0 < port <= 65535 for port in ports) and len(set(ports)) == 5 and
            ports[0] == reference["python"].get("port") and ports[1] == reference["java"].get("port") and
            ports[4] == candidate["gateway"].get("port") and report.get("gatewayOrigin") == f"http://127.0.0.1:{ports[4]}" and
            re.search(rf"(?:^|\s)--port\s+{ports[3]}(?:\s|$)", candidate["bridge"].get("command", "")),
            "Skill test did not prove the five owned ports were released")
    archive = {}
    for recording in report["recordings"]:
        name = recording["file"]
        require(name not in archive, f"Duplicate Skill recording: {name}")
        archive[name] = owned_artifact(directory, name, recording["sha256"])
    pilot = importlib.import_module("verify-skill-pilot")
    declared = {(row["technique"], row["id"]): row for row in pilot.cases()}
    for group in groups:
        rows = group["cases"]
        exact_keys((r["id"] for r in rows), expected[group["id"]], "Skill " + group["id"])
        for row in rows:
            if row["status"] == "passed":
                checks = row["checks"]
                require(row["referenceFile"] in archive and row["candidateFile"] in archive and row["differenceCount"] == 0
                        and all(is_hash(row.get(k)) for k in ("inputSha256", "expectedSha256", "actualSha256"))
                        and {"sameInput", "fullOriginalResult", "selectedConsumer", "complete", "rawHashes", "enginePin",
                             "sameRunExport", "referenceIdentity"} <= checks.keys() and all(v is True for v in checks.values()),
                        f"Incomplete Skill comparison: {row['id']}")
                if row["id"] in plan["exportCases"]:
                    require(checks.get("realFileExports") is True and all(row["id"] + ext in archive for ext in
                            ("-exports.json", ".txt", ".docx", ".pdf")), "Missing real Skill export evidence")
            recomputed = pilot.assess(declared[(group["id"], row["id"])], directory, report)
            require(row == recomputed, f"Skill captures do not support the recorded comparison: {row['id']}")
    counts = totals(cases)
    if result["status"] == "passed":
        require(not counts["failed"] and all(g["status"] == "passed" for g in groups)
                and report["consumerExitCode"] == 0 and report["consumerTestsPassed"] is True
                and report["invalidSelectedRejected"] is True and plan["errorCases"] == ["invalid-selected"]
                and "invalid-selected.json.gz" in archive, "Skill consumer, export or invalid input gate is incomplete")
    return {**compared(cases, counts), **result, "exports": plan["exportCases"], "errorCases": plan["errorCases"]}


def desktop_result(wrapper, binary, sha, inputs, run_id, folder, predictive_source="python-direct"):
    if "evidence" not in wrapper:
        return {"status": "invalid" if wrapper["status"] == "passed" else wrapper["status"],
                "reason": wrapper.get("reason", "Missing live WebView report"), "counts": wrapper.get("counts")}
    meta = wrapper["evidence"]
    raw = Path(meta["report"]).read_bytes()
    require(hashlib.sha256(raw).hexdigest() == meta["reportSha256"], "WebView report changed after the child exited")
    copy = folder / "webview.json"
    with copy.open("xb") as f:
        f.write(raw)
    data = json.loads(raw)
    require(predictive_source in {"python-direct", "java-direct"} and
            data.get("predictiveSource", "python-direct") == meta.get("predictiveSource", "python-direct") == predictive_source and
            "selectedTargets" not in data and "orderedSequence" not in data and
            not data.get("signedPredictiveNatal") and not data.get("pcRelative") and not data.get("planetariumJava"),
            "WebView evidence is for another desktop scope")
    require(data["runId"] == run_id and data["sha256"] == meta["executableSha256"] == sha and
            data["referenceRevision"] == inputs["reference"]["referenceRevision"] and
            Path(data["referenceRoot"]).resolve() == Path(inputs["checkout"]) and
            data["referenceCheckout"] == inputs["reference"] and data["cleanupConfirmed"] is True,
            "WebView evidence is for another run, host or original build")
    check_artifact(binary, sha)
    coverage = data["coverage"]
    rows = data["consumerCases"]
    require(rows and all(is_hash(r.get(k)) for r in rows for k in ("requestSha256", "referenceSha256", "replySha256"))
            and len({r["id"] for r in rows}) == len(rows), "WebView case evidence is missing or duplicated")
    measured = set(coverage["tested"])
    require(measured <= {r["targetId"] for r in rows}, "WebView tested targets lack individual IPC evidence")
    result = {"status": wrapper["status"], "counts": wrapper.get("counts"), "coverage": coverage,
              "predictiveSource": predictive_source,
              "artifact": {"path": str(binary), "sha256": sha}, "collectorReport": str(copy),
              "collectorReportSha256": meta["reportSha256"]}
    if result["status"] == "passed":
        check_counts(result["counts"])
        require(not result["counts"]["failed"] and process_ok(wrapper["process"]), "WebView runtime did not pass")
        if coverage["missing"] or coverage["partial"] or set(coverage["registered"]) != measured:
            result.update(status="blocked", reason="WebView cases cover only a subset of the applicable final results")
    return result
