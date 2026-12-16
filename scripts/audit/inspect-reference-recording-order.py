"""Inspect the recorded order of one active backend case without running or modifying any gate."""
import argparse
from datetime import datetime
import gzip
import hashlib
import importlib
import io
import json
from pathlib import Path
import re
import sys

active = importlib.import_module("replay-active-techniques")
ROOT = active.ROOT


class Recording:
    """Read a gzip document in producer order (metadata then cases), retaining at most one row."""
    def __init__(self, stream):
        self.stream = stream
        self.decoder = json.JSONDecoder()
        self.buffer = ""
        self.eof = False

    def more(self, size=65536):
        chunk = self.stream.read(size)
        self.eof = not chunk
        self.buffer += chunk

    def trim(self):
        self.buffer = self.buffer.lstrip()
        while not self.buffer and not self.eof:
            self.more()
            self.buffer = self.buffer.lstrip()

    def punctuation(self, token):
        self.trim()
        if not self.buffer.startswith(token):
            raise ValueError("Expected JSON token " + token)
        self.buffer = self.buffer[len(token):]

    def value(self):
        self.trim()
        while True:
            try:
                item, end = self.decoder.raw_decode(self.buffer)
            except json.JSONDecodeError:
                if self.eof:
                    raise
                self.more(max(65536, len(self.buffer)))
            else:
                self.buffer = self.buffer[end:]
                return item

    def header(self):
        self.punctuation("{")
        if self.value() != "meta":
            raise ValueError("No leading recording metadata")
        self.punctuation(":")
        meta = self.value()
        self.punctuation(",")
        if self.value() != "cases":
            raise ValueError("No case array after recording metadata")
        self.punctuation(":")
        self.punctuation("[")
        return meta

    def at(self, index):
        for number in range(index + 1):
            if number:
                self.punctuation(",")
            row = self.value()
            if number == index:
                return row
            del row
        raise ValueError("Invalid case index")


coverage_for = active.effective_coverage


def catalog(coverage, source_id, case_id):
    groups = {}
    found = []
    full_replay_index = 0
    for entry in coverage["entries"]:
        for case in entry["cases"]:
            ref = case["recording"]
            shard = groups.setdefault(ref["path"], {"sha256": ref["sha256"], "rows": {}})
            i = ref["index"]
            if shard["sha256"] != ref["sha256"] or type(i) is not int or i < 0 or i in shard["rows"]:
                raise ValueError("Ambiguous digest or duplicate recording index: " + ref["path"])
            row = {"index": i, "sourceId": entry["sourceId"], "caseId": case["id"],
                   "recordedId": ref["id"], "endpoint": entry["referenceEndpoint"]}
            shard["rows"][i] = row
            if entry["sourceId"] == source_id and case["id"] == case_id:
                found.append((ref["path"], {**row, "fullReplayIndex": full_replay_index}))
            full_replay_index += 1
    if len(found) != 1:
        raise ValueError(f"Expected one active source/case match, found {len(found)}")
    return groups, found[0]


def process_key(process):
    """Use a stable loopback listener fingerprint; a port or PID alone is insufficient."""
    if not isinstance(process, dict):
        return None
    pid, port = process.get("pid"), process.get("port")
    exe = process.get("executablePath")
    ticks = process.get("startTicks")
    sha = process.get("sha256")
    if (type(pid) is not int or pid <= 0 or type(port) is not int or not 0 < port < 65536
            or not isinstance(ticks, str) or not re.fullmatch(r"[1-9]\d*", ticks)
            or not isinstance(exe, str) or not exe or not isinstance(sha, str)
            or not re.fullmatch(r"[0-9a-f]{64}", sha)
            or process.get("listeners") != [{"address": "127.0.0.1", "pid": pid, "port": port}]):
        return None
    return pid, port, ticks, exe.replace("\\", "/").casefold(), sha


def interval(meta):
    try:
        begin, end = (datetime.fromisoformat(meta[k].replace("Z", "+00:00"))
                      for k in ("startedUtc", "finishedUtc"))
        if begin.utcoffset() is not None and end.utcoffset() is not None and begin <= end:
            return begin, end
    except (AttributeError, KeyError, TypeError, ValueError):
        pass
    return None


def chronology(other, focus):
    if other is None or focus is None:
        return "unknown"
    if other[1] < focus[0]:
        return "before"
    if other[0] > focus[1]:
        return "after"
    return "overlapping-or-touching"


UTC_STAMP = re.compile(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|\+00:00)\Z")


def checked_interval(record):
    if not isinstance(record, dict) or not all(isinstance(record.get(k), str)
            and UTC_STAMP.fullmatch(record[k]) for k in ("startedUtc", "finishedUtc")):
        raise ValueError("Expected a complete UTC request window")
    window = interval(record)
    if window is None:
        raise ValueError("Invalid UTC request window")
    return window


def inspect_shard(root, path, group, target, revision, *, read_windows=False):
    f = (root / path).resolve(strict=True)
    if not f.is_relative_to(root) or ".data" in f.relative_to(root).parts:
        raise ValueError("Recording is outside workspace evidence: " + path)
    with f.open("rb") as stream:
        if hashlib.file_digest(stream, "sha256").hexdigest() != group["sha256"]:
            raise ValueError("Recorded shard SHA-256 differs: " + path)
        stream.seek(0)
        raw = gzip.GzipFile(fileobj=stream) if path.endswith(".gz") else stream
        with io.TextIOWrapper(raw, encoding="utf-8") as text:
            reader = Recording(text)
            meta = reader.header()
            count = meta.get("caseCount")
            if (meta.get("referenceRevision") != revision or meta.get("complete") is not True
                    or type(count) is not int or count <= max(group["rows"])):
                raise ValueError("Incomplete recording, changed revision or invalid index: " + path)
            detail, windows = None, None
            timing = meta.get("caseTiming")
            if (target or read_windows) and "caseTiming" in meta and timing != "utc-request-window-v1":
                raise ValueError(f"Unsupported case timing in {path}: {timing}")
            if timing == "utc-request-window-v1" and (target or read_windows):
                batch = checked_interval(meta)
                previous_end = batch[0]
                windows = []
                for i in range(count):
                    if i:
                        reader.punctuation(",")
                    record = reader.value()
                    window = checked_interval(record)
                    if window[0] < previous_end or window[1] > batch[1]:
                        raise ValueError(f"Out-of-batch or nonserial UTC request window: {path}[{i}]")
                    previous_end = window[1]
                    stamp = {k: record[k] for k in ("startedUtc", "finishedUtc")}
                    windows.append((window, stamp))
                    if target and i == target["index"]:
                        detail = selected_detail(record, target, stamp)
                    del record
                reader.punctuation("]")
                reader.punctuation("}")
                reader.trim()
                if reader.buffer:
                    raise ValueError("Unexpected data after recording: " + path)
            elif target:
                detail = selected_detail(reader.at(target["index"]), target, None)
    runtime = meta.get("runtimeIdentity") or {}
    witnessed = (meta.get("runtimeUnchanged") is True
                 and (meta.get("snapshotBefore") or {}).get("runtime") == runtime
                 and (meta.get("snapshotAfter") or {}).get("runtime") == runtime)
    return {"path": path, "recordedCases": count, "activeCases": len(group["rows"]),
            "sha256": group["sha256"], "startedUtc": meta.get("startedUtc"), "finishedUtc": meta.get("finishedUtc"),
            "kind": meta.get("source"), "_timing": timing, "_windows": windows, "_interval": interval(meta),
            "_process": process_key(runtime.get("process")) if witnessed else None,
            "_python": process_key(runtime.get("pairedPython")) if witnessed else None}, detail


def selected_detail(record, target, stamp):
    if record["id"] != target["recordedId"] or record["endpoint"] != target["endpoint"]:
        raise ValueError("Recorded case identity differs from the active catalogue")
    return {**{k: record[k] for k in ("requestSha256", "decodedSha256", "httpStatus")}, "caseTimestamp": stamp}


def case_order(group, shard, focus_window):
    # Include rows outside active scope as well as those following the target.
    windows = shard["_windows"]
    result = []
    for i in range(shard["recordedCases"]):
        row = group["rows"].get(i, {"index": i, "unindexedInActiveScope": True})
        window, stamp = windows[i] if windows is not None else (None, None)
        result.append({**row, "caseTimestamp": stamp, "intervalRelativeToTargetCase": chronology(window, focus_window)})
    return result


def inspect(release, coverage, root, source_id, case_id, include_rows=False):
    groups, (name, row) = catalog(coverage, source_id, case_id)
    shards = {}
    detail = None
    for path, group in groups.items():
        h, selected = inspect_shard(root, path, group, row if path == name else None, release["referenceRevision"])
        shards[path] = h
        if selected:
            detail = selected
    target = shards[name]
    focus_window = target["_windows"][row["index"]][0] if target["_windows"] and target["_process"] else None
    same = []
    dependencies = []
    different, unknown = [], []
    for path, h in shards.items():
        interval_relation = chronology(h["_interval"], target["_interval"])
        view = {k: v for k, v in h.items() if not k.startswith("_")}
        view["intervalRelativeToTarget"] = "target" if path == name else interval_relation
        if path == name or (target["_process"] and h["_process"] == target["_process"]):
            if include_rows:
                if path != name and h["_timing"] is not None:
                    h, _ = inspect_shard(root, path, groups[path], None, release["referenceRevision"], read_windows=True)
                view["recordedOrder"] = case_order(groups[path], h, focus_window)
            view["overlapsInSameProcess"] = sorted(
                other for other, j in shards.items() if other != path and h["_process"]
                and h["_process"] == j["_process"]
                and chronology(h["_interval"], j["_interval"]) == "overlapping-or-touching")
            same.append(view)
        elif not h["_process"] or not target["_process"]:
            unknown.append(path)
        else:
            different.append(path)
        # A Java driver can touch the same Python listener even when its own listener differs.
        python = target["_python"] if target["kind"] == "java-direct" else target["_process"]
        if path != name and python and ((h["kind"] == "java-direct" and h["_python"] == python)
                                      or (target["kind"] == "java-direct" and h["_process"] == python)):
            dependencies.append({"path": path, "kind": h["kind"], "intervalRelativeToTarget": interval_relation,
                                 "downstreamCallOrder": "unknown"})
    key = target["_process"]
    report = {"diagnosticOnly": True, "referenceRevision": release["referenceRevision"],
              "lookup": {**row, **detail, "path": name},
              "originalListener": dict(zip(("pid", "port", "startTicks", "executable", "sha256"), key)) if key else None,
              "sameListenerShards": sorted(same, key=lambda h: (h["startedUtc"] or "", h["path"])),
              "otherIdentifiedListeners": sorted(different), "unverifiedListenerShards": sorted(unknown),
              "sharedPythonDependencies": sorted(dependencies, key=lambda x: x["path"]),
              "coverage": {"shards": len(groups), "activeCases": sum(len(g["rows"]) for g in groups.values())},
              "unknowns": ["traffic outside the active recording set, including before the earliest shard",
                           "unrecorded request windows and relative order of touching or overlapping requests",
                           "cross-process worker and cache state", "Java downstream requests and warm-up order"]}
    return report


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--source-id", required=True)
    p.add_argument("--case-id", required=True)
    p.add_argument("--include-rows", action="store_true",
                   help="include recorded row indices and catalogue identities for each same-listener shard")
    args = p.parse_args()
    release = json.loads(active.RELEASE.read_bytes())
    print(json.dumps(inspect(release, coverage_for(release), ROOT, args.source_id, args.case_id, args.include_rows),
                     ensure_ascii=True, separators=(",", ":")))


if __name__ == "__main__":
    try:
        main()
    except (OSError, KeyError, ValueError) as exc:
        sys.exit(str(exc))
