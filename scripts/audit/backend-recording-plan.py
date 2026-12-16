"""Translate reviewed reference impact into scoped target-version recording batches."""


def prepare_recording_inputs(active, release):
    """Materialize the existing pinned request seeds without examining the target checkout."""
    inventory, coverage = active.prepare_inputs(release)
    values = {"inventory": inventory, "coverage": coverage}
    digests = {kind: active.audit.sha256(active.encoded(value)) for kind, value in values.items()}
    if digests != active.replay_input_hashes(release):
        raise ValueError("Active recording input digests differ from the pinned release")
    if not active.EVIDENCE.resolve().is_relative_to(active.ROOT / "target"):
        raise ValueError("Recording inputs must stay in the workspace target")
    paths = {}
    for kind, value in values.items():
        path, _ = active.store_input(active.EVIDENCE, kind, value)
        paths[kind] = path.relative_to(active.ROOT).as_posix()
    return coverage, paths


def recording_work(plan, coverage, seed_revision, *, inputs=None):
    required = set(plan["selection"]["technique"])
    direct = set(plan["firstSources"])
    batches = {"java-direct": [], "python-direct": []}
    matched = set()
    case_count = 0
    for entry in (coverage or {}).get("entries", []):
        source_id = entry["sourceId"]
        if source_id not in required or entry["referenceKind"] not in batches or not entry["cases"]:
            continue
        ids = [case["id"] for case in entry["cases"]]
        if source_id in matched or len(ids) != len(set(ids)):
            raise ValueError(f"Duplicate active recording seeds for {source_id}")
        matched.add(source_id)
        case_count += len(ids)
        batches[entry["referenceKind"]].append({"sourceId": source_id, "endpoint": entry["referenceEndpoint"],
                                                "priority": "direct" if source_id in direct else "dependency", "caseIds": ids})

    result = []
    for kind, sources in batches.items():
        if not sources:
            continue
        flags = ["--source-root", plan["sourceRoot"], "--revision", plan["target"]]
        if inputs:
            flags.extend(["--inventory", inputs["inventory"], "--coverage", inputs["coverage"]])
        for source in sources:
            flags.extend(["--source-id", source["sourceId"]])
        runtime = ["--runtime-project", "--origin", "--identity"]
        if kind == "java-direct":
            runtime.extend(["--python-identity", "--java-package"])
        result.append({"referenceKind": kind, "sources": sources, "requiresRuntimeArgs": runtime,
                       "recordPlanArgv": ["python", "-X", "utf8", "-B", "scripts/audit/refresh-technique-recordings.py",
                                          "record-plan", *flags] if inputs else None})

    available = coverage is not None or not required
    return {"mode": "target-capture-with-active-request-seeds", "seedRevision": seed_revision, "targetRevision": plan["target"],
            "available": available, "inputFiles": inputs, "caseCount": case_count if available else None, "batches": result,
            "statefulSources": plan["selection"]["stateful"], "manualSources": plan["selection"]["manual"],
            "sourceReview": {"added": plan["addedSources"], "removed": plan["removedSources"],
                             "unclassified": plan["unclassifiedSources"], "missingSeeds": sorted(required - matched)},
            "upstreamTestChanges": plan["testChanges"], "consumerPaths": plan["consumerPaths"],
            "workingTreePaths": plan["workingTreePaths"]}
