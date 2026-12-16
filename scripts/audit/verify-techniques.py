"""Run the technique-only acceptance checks against one local build and the reviewed active reference."""
from contextlib import contextmanager
from datetime import datetime, timezone
import importlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
from urllib.request import ProxyHandler, build_opener
from uuid import uuid4

import verify_technique_evidence as evidence
from verify_technique_evidence import behavior_result, check_cases, digest, read_json, require

active = importlib.import_module("replay-active-techniques")
ROOT = active.ROOT
SUITES = ("http", "stateful", "sequences", "browser", "desktop", "wasm", "skill", "historical",
          "source-packs", "http-behaviors", "behaviors")
ADAPTER = "scripts/audit/verify-technique-workflow.mjs"
CONSUMERS = "scripts/audit/replay-technique-consumers.mjs"
HISTORICAL = "acceptance/oracle/tools/diff-historical-exceptions.mjs"
SOURCE_PACKS = "acceptance/oracle/tools/current-source-packs.mjs"
SKILL = "scripts/audit/verify-skill-pilot.py"
HTTP_BEHAVIORS = "acceptance/oracle/tools/replay-http-behaviors.py"
CHART_ENTRIES = "scripts/audit/replay-technique-chart-entries.mjs"
PYTHON = [sys.executable, "-X", "utf8", "-B"]
LATEST = active.server.OUTPUT_ROOT / "verify-techniques.latest.json"
LAST_PASS = active.server.OUTPUT_ROOT / "verify-techniques.last-pass.json"


def add_command(commands):
    p = commands.add_parser("verify-techniques", help=__doc__)
    p.add_argument("--candidate", type=Path, required=True, help="built local xuanyu-server executable")
    p.add_argument("--suite", action="append", choices=SUITES, help="diagnose a subset; incomplete coverage returns nonzero")
    p.add_argument("--plan", action="store_true", help="show required suites without executing or updating evidence")
    p.add_argument("--json", action="store_true", help="print the plan or the completed report as JSON")
    p.add_argument("--browser-origin", help="loopback preview connected to the owned candidate")
    p.add_argument("--desktop-webview-sha256", help="pin the ordinary Windows Tauri build (target/debug/xuanyu.exe)")
    p.add_argument("--desktop-port", type=int, default=18953, help="loopback WebView2 port of the owned desktop build")
    p.add_argument("--desktop-predictive-java", action="store_true",
                   help="compare ordinary desktop prediction to the original Java panel endpoints")
    p.add_argument("--skill-origin", default="http://127.0.0.1:18961", help="dedicated pilot gateway")
    p.add_argument("--skill-java-origin", default="http://127.0.0.1:18962", help="dedicated reference Java HTTP origin")
    p.add_argument("--skill-chart-origin", default="http://127.0.0.1:18963", help="dedicated reference chart HTTP origin")


def now():
    return datetime.now(timezone.utc).isoformat()


def atomic_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as f:
        temp = Path(f.name)
        try:
            f.write((json.dumps(value, ensure_ascii=False, indent=2) + "\n").encode("utf-8"))
            f.flush()
            os.fsync(f.fileno())
            f.close()
            os.replace(temp, path)
        finally:
            f.close()
            temp.unlink(missing_ok=True)


def snapshot(binary, selected):
    data = {"problems": []}
    try:
        resolved = binary.resolve(strict=True)
        candidate_sha = digest(resolved)
        active.server.verify_candidate_binary(resolved, candidate_sha)
        data["candidate"] = {"path": str(resolved), "sha256": candidate_sha}
    except (OSError, ValueError) as err:
        data["problems"].append(f"Candidate {binary}: {err}")
    for name, path in (("desktop", ROOT / "target/debug/xuanyu.exe"),
                       ("wasm", ROOT / "target/wasm32-unknown-unknown/abi/xuanyu_core_abi.wasm")):
        if name in selected:
            try:
                data[name] = {"path": str(path.resolve(strict=True)), "sha256": digest(path)}
            except OSError as err:
                data["problems"].append(f"{name} build: {err}")
    try:
        raw = active.RELEASE.read_bytes()
        release = json.loads(raw)
        require(release["version"] == 1, "Unknown active release manifest")
        review = active.audit.read_workspace_file(release["techniqueReplay"]["reviewedInventory"])
        data.update(releaseSha256=active.audit.sha256(raw), reviewedInventorySha256=active.audit.sha256(review),
                    effectiveInputs=release["techniqueReplay"]["effectiveInputSha256"],
                    formalInputs=active.replay_input_hashes(release, formal_order=True))
        checkout = active.inventory_tool.REFERENCE_CHECKOUT.resolve(strict=True)
        data["checkout"] = str(checkout)
        data["reference"] = active.inventory_tool.check_reference_revision(
            Path(json.loads(review)["sourceRoot"]), release["referenceRevision"], checkout)
    except (OSError, KeyError, ValueError, subprocess.SubprocessError) as err:
        data["problems"].append(f"Active reference: {err}")
    try:
        result = subprocess.run(["node", ADAPTER, "snapshot"], cwd=ROOT, capture_output=True, check=True)
        workspace = json.loads(result.stdout)
        require(evidence.is_hash(workspace.get("sha256")), workspace.get("problem") or "No workspace hash")
        data["workspace"] = workspace
    except (OSError, ValueError, subprocess.SubprocessError) as err:
        data["problems"].append(f"Workspace: {err}")
    return data


def run_report(command, path, cwd, env, *, stdout_json=False):
    if os.path.lexists(path):
        raise ValueError(f"Report already exists before producer ran: {path}")
    log = path if stdout_json else path.with_name(path.name + ".stdout.log")
    stderr = path.with_name(path.name + ".stderr.log")
    with log.open("xb") as out, stderr.open("xb") as errors:
        execution = subprocess.run(command, cwd=cwd, stdout=out, stderr=errors, env={**os.environ, **env})
    record = {"command": [str(arg) for arg in command], "exitCode": execution.returncode,
              "stdout": str(log), "stderr": str(stderr), "report": str(path)}
    try:
        record["reportSha256"] = digest(path)
        record["data"] = read_json(path)
    except (OSError, ValueError) as err:
        detail = stderr.read_bytes()[-2500:].decode("utf-8", "replace").strip()
        record["error"] = f"Producer did not emit a readable fresh report: {err}" + (f"\n{detail}" if detail else "")
    return record


def final_status(result, exit_code):
    status = result.get("status")
    if status not in {"passed", "failed", "invalid", "blocked", "timeout"}:
        return "invalid"
    return "invalid" if status == "passed" and exit_code != 0 else status


def check_page_model_receipt(report, candidate, reference, run_id):
    proof = report.get("proof") or {}
    identity = proof.get("candidateIdentityBefore") or {}
    require(report.get("schemaVersion") == 1 and report.get("status") == "passed" and report.get("runId") == run_id
            and proof.get("referenceProof", {}).get("checkout") == reference
            and proof.get("referenceIdentityBefore") and proof["referenceIdentityBefore"] == proof.get("referenceIdentityAfter")
            and identity == proof.get("candidateIdentityAfter") and identity.get("sha256") == candidate["sha256"]
            and Path(identity.get("executablePath", "")).resolve() == Path(candidate["path"]).resolve(),
            "Page model evidence does not identify the live reference, candidate and current run")


def complete_result(rows, before, after):
    names = [row["id"] for row in rows]
    return (not before["problems"] and before == after and len(names) == len(SUITES)
            and set(names) == set(SUITES) and all(r["status"] == "passed" and r["exitCode"] == 0 for r in rows))


@contextmanager
def candidate_server(inputs, directory):
    candidate = inputs["candidate"]
    target = ROOT / "target"
    tmp = target / "tmp"
    require(tmp.resolve().is_relative_to(target), "Candidate state must stay in workspace target")
    tmp.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="verify-technique-server-", dir=tmp) as folder, (directory / "server.log").open("xb") as log:
        opener = build_opener(ProxyHandler({}), active.server.NoRedirect())
        with active.server.isolated_candidate(opener, Path(candidate["path"]), candidate["sha256"], Path(folder),
                                              nonce=uuid4().hex, log=log) as identity:
            yield identity


def run_suite(name, options, inputs, run_id, folder, index_path):
    folder.mkdir()
    row = {"id": name, "startedAt": now(), "exitCode": None, "processes": []}
    env = {"PYTHONDONTWRITEBYTECODE": "1", "PYTHONUTF8": "1", "XUANYU_BEHAVIOR_RUN_ID": run_id}

    def invoke(command, filename="report.json", *, stdout_json=False):
        path = folder / filename
        record = run_report(command, path, ROOT, env, stdout_json=stdout_json)
        data = record.pop("data", None)
        row["processes"].append(record)
        row["exitCode"] = record["exitCode"]
        if filename.startswith("report."):
            row.update({k: record[k] for k in ("report", "reportSha256") if k in record})
            if isinstance(data, dict):
                observed = next((g for g in data.get("gates", []) if g.get("id") == "reference-techniques"), data)
                row["reportedStatus"] = observed.get("status")
                row["reportedCounts"] = observed.get("counts", observed.get("summary"))
        require(isinstance(data, dict), record.get("error") or "Invalid producer report")
        return data

    def plan(command):
        data = invoke(command, "plan.json", stdout_json=True)
        require(row["exitCode"] == 0, "Case enumeration did not finish successfully")
        return data

    def output(filename="report.json"):
        return str(folder / filename)

    try:
        candidate = inputs.get("candidate", {})
        reference = inputs.get("reference", {})
        require(reference or name == "behaviors", "Active reference unavailable: " + "; ".join(inputs["problems"]))
        revision = reference.get("referenceRevision")
        if name in {"http", "stateful", "browser", "sequences", "source-packs", "http-behaviors", "historical"}:
            require(candidate, "Candidate unavailable: " + "; ".join(inputs["problems"]))

        if name == "http":
            cmd = [*PYTHON, "scripts/audit/replay-active-techniques.py", "--candidate", candidate["path"],
                   "--candidate-sha256", candidate["sha256"], "--workflow-report", output()]
            row["receipts"] = []
            try:
                raw = invoke(cmd)
                http_exit = row["exitCode"]
                require(raw.get("exitCode") == http_exit, "HTTP workflow exit code differs from its process")
                endpoint_result = evidence.http_result(raw, inputs, active.effective_coverage(read_json(active.RELEASE), formal_order=True))
            except (OSError, KeyError, TypeError, ValueError, subprocess.SubprocessError) as err:
                endpoint_result = {"status": "invalid", "reason": str(err)}
            try:
                expected = invoke(["node", CHART_ENTRIES, "--list"], "chart-plan.json", stdout_json=True)
                require(row["exitCode"] == 0, "HTTP chart entry enumeration did not finish")
                journal = folder / "chart-entry-server"
                journal.mkdir()
                chart_report = "chart-entries.json.gz"
                with candidate_server(inputs, journal) as identity:
                    identity_path = journal / "candidate.json"
                    atomic_json(identity_path, identity)
                    charts = invoke(["node", CHART_ENTRIES, "--run-id", run_id, "--candidate-origin", active.server.ORIGIN,
                                    "--candidate-identity", str(identity_path), "--output", output(chart_report)], chart_report)
                observation = row["processes"][-1]
                row["receipts"].append({"collector": "chart-entries", "report": observation["report"],
                                        "sha256": observation["reportSha256"], "exitCode": observation["exitCode"]})
                chart_result = evidence.chart_entry_result(charts, expected, inputs, run_id, observation["exitCode"])
            except (OSError, KeyError, TypeError, ValueError, subprocess.SubprocessError) as err:
                chart_result = {"status": "invalid", "reason": str(err)}
            statuses = [endpoint_result["status"], chart_result["status"]]
            status = next((value for value in ("invalid", "failed", "blocked", "timeout") if value in statuses), "passed")
            row["exitCode"] = int(status != "passed")
            result = {"status": status, "endpointReplay": endpoint_result, "chartEntries": chart_result,
                      "reason": "; ".join(value.get("reason", "") for value in (endpoint_result, chart_result) if value.get("reason"))}
        elif name == "stateful":
            raw = invoke(["node", ADAPTER, name, output(), candidate["path"], candidate["sha256"]])
            result = evidence.stateful_result(raw, inputs)
        elif name == "sequences":
            raw = invoke([*PYTHON, "scripts/audit/replay-technique-sequences.py", "--candidate", candidate["path"],
                          "--candidate-sha256", candidate["sha256"], "--run-id", run_id, "--report", output()])
            recipe = read_json(active.RELEASE)["techniqueSequences"]
            require(raw.get("releaseSha256") == inputs["releaseSha256"] and raw.get("sourceFixtureSha256") == recipe["sha256"],
                    raw.get("error") or "Ordered replay did not use the active release's reviewed sequence")
            expected = active.pinned_json(recipe["path"], recipe["sha256"], active.audit.read_workspace_file)
            result = evidence.sequence_result(raw, expected, candidate["sha256"], revision, run_id)
        elif name in {"browser", "wasm"}:
            groups = read_json(active.RELEASE)["techniqueSequences"]["groups"]
            require(groups, "Active source has no reviewed independent orders")
            row["receipts"] = []
            components = {}
            for group in ["independent", *groups, *(["offline-worker"] if name == "wasm" else [])]:
                try:
                    command = ["node", "--max-old-space-size=6144", CONSUMERS, "--lane", name]
                    if group == "independent":
                        command.append("--independent-scenarios")
                        if not options.suite or set(options.suite) == set(SUITES):
                            command.append("--all-recorded")
                        if name == "browser":
                            command.append("--built-workbench")
                    elif group == "offline-worker":
                        command.append("--offline-worker")
                    else:
                        command.extend(["--sequence", group])
                    expected = invoke([*command, "--list"], group + "-plan.json", stdout_json=True)
                    require(row["exitCode"] == 0, "Consumer enumeration did not finish")
                    filename = group + ".json.gz"
                    command.extend(["--output", output(filename), "--run-id", run_id])
                    if name == "browser":
                        journal = folder / (group + "-server")
                        journal.mkdir()
                        with candidate_server(inputs, journal) as identity:
                            identity_path = journal / "candidate.json"
                            atomic_json(identity_path, identity)
                            if options.browser_origin:
                                command.extend(["--browser-origin", options.browser_origin])
                            raw = invoke([*command, "--candidate-origin", active.server.ORIGIN, "--candidate-identity", str(identity_path)], filename)
                    else:
                        if group == "offline-worker":
                            env.setdefault("XUANYU_OFFLINE_WORKER_PORT", os.environ.get("XUANYU_OFFLINE_WORKER_PORT", "18954"))
                        raw = invoke(command, filename)
                    observation = row["processes"][-1]
                    collector = name if group == "independent" else "wasm-offline-worker" if group == "offline-worker" else f"{name}-sequence:{group}"
                    row["receipts"].append({"collector": collector,
                                            "report": observation["report"], "sha256": observation["reportSha256"],
                                            "exitCode": observation["exitCode"]})
                    detail = evidence.consumer_result(raw, expected, name, inputs, run_id)
                    require(observation["exitCode"] == int(detail["status"] != "passed"), "Consumer report exit code differs")
                    components[group] = detail
                except (OSError, KeyError, TypeError, ValueError, subprocess.SubprocessError) as err:
                    components[group] = {"status": "invalid", "reason": str(err)}
            result = evidence.consumer_suite_result(name, groups, components)
            row["exitCode"] = int(result["status"] != "passed")
        elif name == "desktop":
            binary = ROOT / "target/debug/xuanyu.exe"
            sha = options.desktop_webview_sha256 or inputs["desktop"]["sha256"]
            predictive_source = "java-direct" if options.desktop_predictive_java else "python-direct"
            evidence.check_artifact(binary, sha)
            raw = invoke(["node", ADAPTER, name, output(), str(binary), sha, str(options.desktop_port), predictive_source])
            result = evidence.desktop_result(raw, binary, sha, inputs, run_id, folder, predictive_source)
        elif name == "skill":
            expected = plan([*PYTHON, SKILL, "--list-cases"])
            raw = invoke([*PYTHON, SKILL, "--origin", options.skill_origin, "--java-origin", options.skill_java_origin,
                          "--chart-origin", options.skill_chart_origin, "--reference-root", inputs["checkout"],
                          "--reference-revision", revision, "--run-id", run_id, "--output", str(folder)])
            result = evidence.skill_result(raw, expected, inputs, run_id, folder)
        elif name == "historical":
            expected = plan(["node", HISTORICAL, "--list"])
            with candidate_server(inputs, folder) as identity:
                identity_path = folder / "candidate.json"
                atomic_json(identity_path, identity)
                raw = invoke(["node", HISTORICAL, "--run-id", run_id, "--candidate-origin", active.server.ORIGIN,
                              "--candidate-identity", str(identity_path), "--output", output("report.json.gz")], "report.json.gz")
            result = evidence.historical_result(raw, expected, inputs, run_id)
        elif name == "source-packs":
            expected = plan(["node", SOURCE_PACKS, "--list"])
            with candidate_server(inputs, folder):
                raw = invoke(["node", SOURCE_PACKS, "--core-url", active.server.ORIGIN, "--candidate-exe", candidate["path"],
                              "--run-id", run_id, "--output", output()])
            result = evidence.packs_result(raw, expected, inputs, run_id, folder)
        elif name == "http-behaviors":
            expected = plan([*PYTHON, HTTP_BEHAVIORS, "--list"])
            raw = invoke([*PYTHON, HTTP_BEHAVIORS, "--candidate", candidate["path"],
                          "--run-id", run_id, "--output", output()])
            result = evidence.http_behavior_result(raw, expected, inputs, run_id, folder)
        elif name == "behaviors":
            page_args = []
            if reference:
                try:
                    workbench_report = "workbench-choices.json"
                    invoke(["node", "scripts/audit/replay-technique-workbench-choices.mjs",
                            "--reference-root", reference["sourceRoot"], "--reference-revision", revision,
                            "--run-id", run_id, "--output", output(workbench_report)], workbench_report)
                    process = row["processes"][-1]
                    receipt = {"collector": "workbench-choices", "report": process["report"],
                               "sha256": process["reportSha256"], "exitCode": process["exitCode"]}
                    current_index = read_json(index_path)
                    current_index["reports"].append({"collector": receipt["collector"],
                        "path": Path(receipt["report"]).relative_to(index_path.parent).as_posix(),
                        "sha256": receipt["sha256"], "exitCode": receipt["exitCode"]})
                    atomic_json(index_path, current_index)
                    row.setdefault("receipts", []).append(receipt)
                except (OSError, KeyError, TypeError, ValueError, subprocess.SubprocessError) as error:
                    row["workbenchChoiceProblem"] = str(error)
            if candidate and reference:
                try:
                    report_name = "workbench-liuren.json"
                    invoke([*PYTHON, "scripts/audit/replay-technique-workbench-liuren.py", "--casts", "--candidate", candidate["path"],
                            "--candidate-sha256", candidate["sha256"], "--run-id", run_id, "--output", output(report_name)], report_name)
                    process = row["processes"][-1]
                    receipt = {"collector": "workbench-liuren", "report": process["report"],
                               "sha256": process["reportSha256"], "exitCode": process["exitCode"]}
                    current_index = read_json(index_path)
                    current_index["reports"].append({"collector": receipt["collector"],
                        "path": Path(receipt["report"]).relative_to(index_path.parent).as_posix(),
                        "sha256": receipt["sha256"], "exitCode": receipt["exitCode"]})
                    atomic_json(index_path, current_index)
                    row.setdefault("receipts", []).append(receipt)
                except (OSError, KeyError, TypeError, ValueError, subprocess.SubprocessError) as error:
                    row["liurenProblem"] = str(error)
                try:
                    page = invoke([*PYTHON, "scripts/audit/verify-zhufang-page-models.py",
                                   "--candidate-exe", candidate["path"], "--candidate-sha256", candidate["sha256"],
                                   "--reference-root", inputs["checkout"], "--reference-revision", revision,
                                   "--run-id", run_id, "--output", output("zhufang-page.json")], "zhufang-page.json")
                    require(row["exitCode"] == 0, "The Zhufang page producer did not exit successfully")
                    check_page_model_receipt(page, candidate, reference, run_id)
                    page_args = ["--page-model-evidence", output("zhufang-page.json"), "--candidate-sha256", candidate["sha256"]]
                except (OSError, KeyError, TypeError, ValueError, subprocess.SubprocessError) as error:
                    row["pageModelProblem"] = str(error)
            raw = invoke(["node", "scripts/audit/technique-behavior-coverage.mjs", "--json",
                          "--evidence", str(index_path), "--run-id", run_id, *page_args], stdout_json=True)
            result = behavior_result(raw, revision)
            if row.get("pageModelProblem"):
                result.update(status="blocked", reason=row["pageModelProblem"])
            if row.get("workbenchChoiceProblem"):
                result.update(status="blocked", reason=row["workbenchChoiceProblem"])
            if row.get("liurenProblem"):
                result.update(status="blocked", reason=row["liurenProblem"])
            require(raw["runId"] == run_id and raw["source"]["checkoutHead"] == reference["checkoutHead"] and
                    Path(raw["source"]["sourceRoot"]).resolve() == Path(reference["sourceRoot"]) and
                    evidence.is_hash(raw["source"].get("fingerprint")), "Behavior audit identity differs")
        row.update(result)
        row["status"] = final_status(result, row["exitCode"])
        if row["status"] == "invalid" and result["status"] == "passed":
            row["reason"] = "Producer exit code disagrees with reported passing checks"
    except Exception as err:
        # A broken producer must leave the other independent checks runnable.
        row.update(status="blocked" if row["exitCode"] is None else "invalid", reason=f"{type(err).__name__}: {err}")
    row["finishedAt"] = now()
    return row


def run(args):
    selected = set(args.suite or SUITES)
    require(len(selected) == len(args.suite or SUITES), "Duplicate --suite")
    require(not args.desktop_predictive_java or "desktop" in selected, "--desktop-predictive-java requires the desktop suite")
    plan = {"candidate": str(args.candidate.resolve()), "requiredSuites": list(SUITES),
            "selectedSuites": [name for name in SUITES if name in selected], "executed": False}
    if "desktop" in selected:
        plan["desktopPredictiveSource"] = "java-direct" if args.desktop_predictive_java else "python-direct"
    if args.plan:
        print(json.dumps(plan, ensure_ascii=False, indent=2))
        return 0
    run_id = str(uuid4())
    folder = active.server.WORKFLOW_RUNS / run_id
    require(folder.resolve().is_relative_to(ROOT / "target"), "Evidence must remain within workspace target")
    require(LATEST.parent.resolve().is_relative_to(ROOT / "target"), "Latest report must remain within workspace target")
    folder.mkdir(parents=True, exist_ok=False)
    started = now()
    before = snapshot(args.candidate, selected)
    report = {**plan, "schemaVersion": 1, "runId": run_id, "startedAt": started, "executed": True,
              "status": "incomplete", "exitCode": 1, "evidenceDirectory": str(folder), "inputsBefore": before,
              "suites": [{"id": name, "status": "not_run", "exitCode": None,
                          "reason": "Pending" if name in selected else "Omitted by --suite"} for name in SUITES]}
    index = {"schemaVersion": 1, "runId": run_id, "startedAt": started,
             "referenceRevision": before.get("reference", {}).get("referenceRevision"),
             "candidateSha256": before.get("candidate", {}).get("sha256"),
             "wasmSha256": before.get("wasm", {}).get("sha256"), "reports": []}
    index_path = folder / "evidence-index.json"
    run_path = folder / "verify-techniques.json"
    atomic_json(run_path, report)
    for position, name in enumerate(SUITES):
        if name not in selected:
            continue
        atomic_json(index_path, index)
        print(f"[{name}] {folder / name}", file=sys.stderr, flush=True)
        result = run_suite(name, args, before, run_id, folder / name, index_path)
        report["suites"][position] = result
        if "receipts" in result:
            index["reports"].extend({"collector": observed["collector"], "path": Path(observed["report"]).relative_to(folder).as_posix(),
                                     "sha256": observed["sha256"], "exitCode": observed["exitCode"]} for observed in result["receipts"])
        elif result.get("reportSha256") and name in {"desktop", "skill", "historical", "source-packs", "http-behaviors"}:
            source = Path(result.get("collectorReport", result["report"]))
            index["reports"].append({"collector": name, "path": source.relative_to(folder).as_posix(),
                                     "sha256": result.get("collectorReportSha256", result["reportSha256"]),
                                     "exitCode": result["exitCode"]})
        atomic_json(index_path, index)
        print(f"[{name}] {result['status']} {result.get('reason', '')}", file=sys.stderr, flush=True)
        atomic_json(run_path, report)
    after = snapshot(args.candidate, selected)
    for row in report["suites"]:
        if artifact := row.get("artifact"):
            try:
                evidence.check_artifact(artifact["path"], artifact["sha256"])
            except (OSError, ValueError) as err:
                row.update(status="invalid", reason=str(err))
        for process in row.get("processes", []):
            if process.get("reportSha256"):
                try:
                    evidence.check_artifact(process["report"], process["reportSha256"])
                except (OSError, ValueError) as err:
                    row.update(status="invalid", reason=str(err))
    passed = complete_result(report["suites"], before, after)
    report.update(inputsAfter=after, inputsUnchanged=before == after and not before["problems"],
                  finishedAt=now(), status="passed" if passed else "incomplete", exitCode=0 if passed else 1)
    atomic_json(run_path, report)
    atomic_json(LATEST, report)
    if passed:
        atomic_json(LAST_PASS, report)
    if args.json:
        print(json.dumps(report, ensure_ascii=False, indent=2))
    else:
        print(f"{report['status']} · {LATEST}")
        if not report["inputsUnchanged"]:
            print("候选、活动参考或工作区指纹无法确认或已变化。")
        for item in report["suites"]:
            print(f"  {item['id']}  {item['status']}  {item.get('counts') or item.get('reason', '')}")
    return report["exitCode"]
