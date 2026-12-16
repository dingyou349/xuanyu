"""Read-only source inventory. Extracted methods are pending, never proof of parity."""
import argparse
import ast
import hashlib
import importlib
import io
import json
from pathlib import Path, PurePosixPath
import re
import subprocess

REPO = Path(__file__).resolve().parents[2]
# This checkout is the project's named authority, including when xuanyu itself is relocated.
REFERENCE_CHECKOUT = Path("C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows")
DEFAULT_OUTPUT = REPO / "docs/verification/reference-backend-inventory.json"
ANCHORS = ("id", "language", "source", "symbol", "paths", "mapping")
PROJECT_TREES = ("astropy", "astrostudysrv", "astrostudyui")
CALC_CONTROLLER = "astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/controller/CalcController.java"


def documentation_path(name):
    return (name in {"README.md", "README_EN.md", "README_ZH.md", "windows-adaptations/HARNESS_MANIFEST.md"}
            or name.startswith("docs/") and name.endswith(".md"))


def new_source_files(project):
    # The Windows distribution also contains generated bundles and interpreter caches.
    # Include new source and data under owned trees, excluding their build-only directories.
    scopes = ["astropy", "flatlib-ctrad2", "vendor", "astrostudyui/src", "astrostudyui/public",
              ":(glob)astrostudysrv/**/src/**", ":(glob)astrostudysrv/**/pom.xml",
              ":(exclude,glob)**/__pycache__/**", ":(exclude,glob)**/.pytest_cache/**",
              ":(exclude,glob)astrostudyui/src/.umi*/**"]
    raw = subprocess.check_output(["git", "-C", str(project), "ls-files", "--others", "--exclude-standard",
                                   "-z", "--", *scopes], timeout=90)
    return [path for path in raw.decode("utf-8").split("\0") if path]


def reference_project(checkout=REFERENCE_CHECKOUT):
    checkout = checkout.resolve(strict=True)
    pointer = checkout / "HOROSA_PROJECT_DIR.txt"
    if pointer.is_file():
        candidates = (checkout / line for raw in pointer.read_text(encoding="utf-8-sig").splitlines()
                      if (line := raw.strip()) and not line.startswith("#"))
    else:
        candidates = (checkout / "local/workspace").glob("*")
    projects = []
    for candidate in candidates:
        if all((candidate / tree).is_dir() for tree in PROJECT_TREES):
            project = candidate.resolve(strict=True)
            if not project.is_relative_to(checkout):
                raise ValueError(f"Reference project is outside the designated checkout: {project}")
            if pointer.is_file():
                return project
            projects.append(project)
    if len(projects) != 1:
        raise ValueError(f"Cannot identify the reference project in {checkout}; check {pointer.name}")
    return projects[0]


def pinned_reference(source_root, revision, checkout):
    checkout = checkout.resolve(strict=True)
    project = reference_project(checkout)
    if source_root.resolve(strict=True) != project:
        raise ValueError(f"Expected the designated reference project: {project}")
    if not re.fullmatch(r"(?:[0-9a-f]{40}|[0-9a-f]{64})", revision):
        raise ValueError("Expected the full reference Git commit")

    def git(*args):
        return subprocess.check_output(["git", "--no-replace-objects", "-C", str(checkout), *args],
                                       timeout=30).decode("utf-8")

    if Path(git("-C", str(project), "rev-parse", "--show-toplevel").strip()).resolve() != checkout:
        raise ValueError("Reference project belongs to a different Git checkout")
    if git("rev-parse", "--verify", revision + "^{commit}").strip() != revision:
        raise ValueError("Reference revision must identify the recorded commit")
    prefix = project.relative_to(checkout).as_posix() + "/"
    trees = {prefix + tree for tree in PROJECT_TREES}
    if set(git("ls-tree", "-d", "--name-only", revision, "--", *sorted(trees)).splitlines()) != trees:
        raise ValueError("Reference project is absent from the recorded commit")
    return checkout, project, prefix, git


def check_reference_revision(source_root, revision, checkout=REFERENCE_CHECKOUT):
    _checkout, project, prefix, git = pinned_reference(source_root, revision, checkout)
    # The launcher and packaged runtime outside the source tree also affect results.
    changes = git("diff", "--no-ext-diff", "--no-renames", "--name-only", "-z", revision, "--").split("\0")
    relevant = [name for name in changes if name and not documentation_path(name.removeprefix(prefix))]
    relevant.extend(prefix + name for name in new_source_files(project) if not documentation_path(name))
    if relevant:
        raise ValueError(f"Reference files differ from {revision}: " + ", ".join(relevant[:10]))
    return {"sourceRoot": str(project), "referenceRevision": revision, "checkoutHead": git("rev-parse", "HEAD").strip()}


def check_recorded_reference(inventory, revision, checkout=REFERENCE_CHECKOUT, *, source_ids=None):
    """Bind frozen recording anchors to the designated Git tree without using its live files."""
    checkout, project, prefix, git = pinned_reference(Path(inventory["sourceRoot"]), revision, checkout)
    expected = {}
    for row in inventory["entries"]:
        if source_ids is not None and row["id"] not in source_ids:
            continue
        source = row["source"]
        path = PurePosixPath(source["path"])
        if path.is_absolute() or ".." in path.parts or "\\" in str(path) or not path.parts:
            raise ValueError(f"Invalid reference source path: {path}")
        expected.setdefault(prefix + path.as_posix(), set()).add(source["sha256"])
    if not expected:
        raise ValueError("Recorded reference inventory has no source anchors")

    blobs = {}
    for entry in git("ls-tree", "-r", "-z", revision, "--", prefix).split("\0"):
        if entry:
            header, name = entry.split("\t", 1)
            if name not in expected:
                continue
            mode, kind, blob = header.split()
            if mode not in {"100644", "100755"} or kind != "blob":
                raise ValueError(f"Expected a regular recorded source: {name}")
            blobs[name] = blob
    if missing := expected.keys() - blobs.keys():
        raise ValueError("Recorded sources absent from reference commit: " + ", ".join(sorted(missing)[:10]))

    contents = read_git_blobs(checkout, blobs.values())
    for name, blob in blobs.items():
        raw = contents[blob]
        lf = raw.replace(b"\r\n", b"\n")
        allowed = {hashlib.sha256(data).hexdigest() for data in (raw, lf, lf.replace(b"\n", b"\r\n"))}
        if not expected[name] <= allowed:
            raise ValueError(f"Recorded source differs from the reference commit: {name.removeprefix(prefix)}")
    return {"sourceRoot": str(project), "referenceRevision": revision, "checkoutHead": git("rev-parse", "HEAD").strip()}


def read_git_blobs(root, ids):
    ids = sorted(set(ids))
    batch = subprocess.check_output(["git", "--no-replace-objects", "-C", str(root), "cat-file", "--batch"],
                                    input=b"".join(blob.encode("ascii") + b"\n" for blob in ids), timeout=30)
    stream, contents = io.BytesIO(batch), {}
    for expected in ids:
        blob, kind, size = stream.readline().decode("ascii").split()
        if blob != expected or kind != "blob":
            raise ValueError(f"Missing reference source blob: {expected}")
        contents[blob] = stream.read(int(size))
        if stream.read(1) != b"\n":
            raise ValueError(f"Truncated reference source blob: {expected}")
    return contents


def _row(root, path, digest, language, symbol, line, paths=None, mapping=None):
    relative = path.relative_to(root).as_posix()
    return {
        "id": f"{language}:{relative}:{symbol}",
        "language": language,
        "source": {"path": relative, "sha256": digest, "line": line},
        "symbol": symbol,
        "paths": paths or [],
        "mapping": mapping,
        "implementation": {"status": "pending", "engine": [], "entrypoints": [], "tests": [], "reports": [], "notes": "Source declaration only; runtime behavior has not been reviewed."},
    }


def extract(root, *, source_paths=None, read_bytes=Path.read_bytes):
    root = Path(root).resolve()
    rows = []
    python_paths = (root / "astropy/websrv").glob("web*.py")
    java_paths = (root / "astrostudysrv").rglob("*Controller.java")
    if source_paths is not None:
        python_paths = (root / name for name in source_paths if is_python_controller(name))
        java_paths = (root / name for name in source_paths if is_java_controller(name))
    for path in sorted(python_paths):
        raw = read_bytes(path)
        digest = hashlib.sha256(raw).hexdigest()
        tree = ast.parse(raw.decode("utf-8-sig"), filename=str(path))
        for cls in (node for node in tree.body if isinstance(node, ast.ClassDef)):
            for node in cls.body:
                if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)) and any(
                    getattr(decorator.func if isinstance(decorator, ast.Call) else decorator, "attr", None) == "expose"
                    for decorator in node.decorator_list
                ):
                    rows.append(_row(root, path, digest, "python", f"{cls.name}.{node.name}", node.lineno))
    # Preserve the full annotation as evidence. Paths with dynamic expressions remain
    # explicitly empty; they must be reviewed, rather than inferred from file names.
    annotation = re.compile(r"@(?:RequestMapping|GetMapping|PostMapping|PutMapping|DeleteMapping|PatchMapping)\b(?:\s*\(([^)]*)\))?")
    declaration = re.compile(r"\b(?:public|protected|private)\s+(?:final\s+)?(?:class\s+(\w+)|[\w<>?,.\[\]\s]+?\s+(\w+)\s*\()")
    comments = re.compile(r'''"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|//[^\n]*|/\*[\s\S]*?\*/''')
    for path in sorted(java_paths):
        if "/src/main/java/" not in path.as_posix():
            continue
        raw = read_bytes(path)
        digest = hashlib.sha256(raw).hexdigest()
        text = raw.decode("utf-8-sig").replace("\r\n", "\n").replace("\r", "\n")
        text = comments.sub(lambda match: re.sub(r"[^\n]", " ", match.group(0)) if match.group(0).startswith("/") else match.group(0), text)
        base = [""]
        cls = path.stem
        for match in annotation.finditer(text):
            after = declaration.search(text, match.end())
            if after is None:
                raise ValueError(f"unresolved Java mapping: {path}:{text[:match.start()].count(chr(10)) + 1}")
            next_mapping = annotation.search(text, match.end())
            if next_mapping and next_mapping.start() < after.start():
                raise ValueError(f"multiple unresolved Java mappings before declaration: {path}")
            arguments = (match.group(1) or "").strip()
            paths = re.findall(r'"([^"\n]*)"', arguments) if arguments else [""]
            if after.group(1):
                cls = after.group(1)
                base = paths or [""]
                continue
            routes = ["/" + "/".join(filter(None, (prefix.strip("/"), suffix.strip("/")))) for prefix in base for suffix in paths]
            rows.append(_row(root, path, digest, "java", f"{cls}.{after.group(2)}", text[:after.start()].count("\n") + 1, routes, match.group(0)))
    rows.sort(key=lambda row: row["id"])
    ids = [row["id"] for row in rows]
    if len(ids) != len(set(ids)):
        raise ValueError("duplicate source operation identity")
    if not rows and source_paths is None:
        raise ValueError("source contains no exposed backend methods")
    return rows


def is_python_controller(name):
    return bool(re.fullmatch(r"astropy/websrv/web[^/]*\.py", name))


def is_java_controller(name):
    return (name.startswith("astrostudysrv/") and "/src/main/java/" in name
            and name.endswith("Controller.java"))


def diff_anchors(inventory, current):
    """Return source changes for review, keeping recorded implementation statuses."""
    previous = inventory.get("entries", [])
    before = {row["id"]: row for row in previous}
    after = {row["id"]: row for row in current}
    if (inventory.get("schemaVersion") != 1 or len(before) != len(previous)
            or len(after) != len(current)):
        raise ValueError("invalid inventory schema or duplicate identities")
    common = before.keys() & after.keys()
    changed = []
    for source_id in sorted(common):
        old, new = before[source_id], after[source_id]
        fields = [key for key in ANCHORS if key != "source" and old[key] != new[key]]
        fields.extend("source." + key for key in sorted(old["source"].keys() | new["source"].keys())
                      if old["source"].get(key) != new["source"].get(key))
        if fields:
            changed.append({
                "id": source_id,
                "fields": fields,
                "before": {key: old[key] for key in ANCHORS},
                "after": {key: new[key] for key in ANCHORS},
                "previousStatus": old["implementation"]["status"],
            })
    return {
        "previousCount": len(before),
        "currentCount": len(after),
        "added": [{key: after[source_id][key] for key in ANCHORS} for source_id in sorted(after.keys() - before.keys())],
        "removed": [{key: before[source_id][key] for key in ANCHORS} for source_id in sorted(before.keys() - after.keys())],
        "changed": changed,
        "commonOrderChanged": ([key for key in before if key in common] != [key for key in after if key in common]),
    }


def is_upstream_test_input(name):
    if name.startswith("astrostudysrv/"):
        return "/src/test/" in name
    if not name.startswith(("astropy/", "flatlib-ctrad2/", "vendor/")):
        return False
    parts = name.split("/")
    filename = parts[-1]
    return "tests" in parts[:-1] or (filename.endswith(".py") and (
        filename.startswith("test_") or filename.endswith("_test.py") or filename == "conftest.py"
    ))


def upgrade_impact(paths, current, *, outer_paths=()):
    """Prioritize direct declarations while conservatively retaining transitive callers."""
    runtime = {"python": [], "java": [], "shared": []}
    tests, clients, other, unclassified = [], [], [], []
    changed = set(paths)
    for name in sorted(changed):
        if is_upstream_test_input(name):
            tests.append(name)
        elif documentation_path(name):
            other.append(name)
        elif name.startswith(("astropy/", "flatlib-ctrad2/")):
            runtime["python"].append(name)
        elif name.startswith(("astrostudysrv/", "astrostudyui/src/utils/rsahelper",
                              "astrostudyui/src/utils/constants.")):
            runtime["java"].append(name)
        elif name.startswith(("vendor/", "scripts/", "start_horosa_", "stop_horosa_", "verify_horosa_")):
            runtime["shared"].append(name)
        elif name.startswith("astrostudyui/"):
            clients.append(name)
        else:
            unclassified.append(name)
    # Java controllers forward to Python. Shared, packaging and unknown files
    # require a broad replay because static declarations cannot bound impact.
    outer_runtime = [name for name in outer_paths if not documentation_path(name)]
    cross_runtime_change = runtime["python"] or runtime["shared"] or unclassified or outer_runtime
    replay_languages = {"java", "python"} if cross_runtime_change else set()
    if runtime["java"]:
        replay_languages.add("java")
    direct = [row for row in current if row["source"]["path"] in changed]
    replay = [row["id"] for row in current if row["language"] in replay_languages]
    # CalcController only exposes four leaf HTTP handlers. A change to a helper, the
    # shared dispatcher or the set of handlers falls back to the full language scope.
    if (not cross_runtime_change and runtime["java"] == [CALC_CONTROLLER]
            and {row["symbol"] for row in direct} == {"CalcController." + name for name in
                                                      ("azimuth", "cotrans", "formula", "calculate")}):
        replay = [row["id"] for row in direct]
    return {
        "directSources": sorted(row["id"] for row in direct),
        "backendReplaySources": sorted(replay),
        "runtimePaths": runtime,
        "upstreamTestInputs": tests,
        "clientPaths": clients,
        "documentationPaths": other,
        "unclassifiedPaths": unclassified,
        "outerRepositoryPaths": sorted(outer_paths),
    }


def read_upgrade_impact(root, inventory, from_revision, to_revision, *, committed_only=False):
    root = root.resolve(strict=True)

    def git(*args):
        return subprocess.check_output(["git", "--no-replace-objects", "-C", str(root), *args], timeout=30).decode("utf-8")

    def commit(revision):
        return git("rev-parse", "--verify", "--end-of-options", revision + "^{commit}").strip()

    before, after = commit(from_revision), commit(to_revision)
    prefix = git("rev-parse", "--show-prefix").strip()
    target_blobs = {}
    for entry in git("ls-tree", "-r", "-z", after, "--", ".").split("\0"):
        if entry:
            header, name = entry.split("\t", 1)
            if is_python_controller(name) or is_java_controller(name):
                mode, kind, blob = header.split()
                if mode not in {"100644", "100755"} or kind != "blob":
                    raise ValueError(f"Expected a regular reference controller: {name}")
                target_blobs[name] = blob
    if not committed_only:
        local_changes = git("diff", "--relative", "--no-renames", "--name-only", "-z", after, "--", ".").split("\0")
        if stale := target_blobs.keys() & set(local_changes):
            raise ValueError("Check out the target declarations before measuring impact: " + ", ".join(sorted(stale)))
    # One raw diff supplies both paths and the exact pre/post objects, including deletions.
    records = git("diff", "--no-relative", "--no-renames", "--raw", "--no-abbrev", "-z", before, after).split("\0")
    if records.pop() != "" or len(records) % 2:
        raise ValueError("Incomplete Git change records")
    local_paths, outer_paths, test_changes = [], [], []
    changed_controllers, old_blobs = set(), {}
    for header, path in zip(records[::2], records[1::2], strict=True):
        if not path.startswith(prefix):
            outer_paths.append(path)
            continue
        name = path[len(prefix):]
        local_paths.append(name)
        _old_mode, _new_mode, old, new, status = header.split()
        if is_python_controller(name) or is_java_controller(name):
            changed_controllers.add(name)
            if status != "A":
                old_blobs[name] = old
        if is_upstream_test_input(name):
            test_changes.append({"path": name, "status": status,
                                 "beforeObject": old if status != "A" else None,
                                 "afterObject": new if status != "D" else None})
    previous = {row["id"]: row["implementation"] for row in inventory["entries"]}
    if inventory.get("schemaVersion") != 1 or len(previous) != len(inventory["entries"]):
        raise ValueError("Invalid reviewed inventory")

    # Compare the two Git revisions. The separately reviewed inventory identifies owners
    # and can predate both revisions. Read previous blobs even when a controller was deleted.
    contents = read_git_blobs(root, set(target_blobs.values()) | set(old_blobs.values()))

    def read_rows(paths):
        return extract(root, source_paths=paths, read_bytes=lambda p: contents[paths[p.relative_to(root).as_posix()]])

    current = read_rows(target_blobs)
    baseline = [row for row in current if row["source"]["path"] not in changed_controllers] + read_rows(old_blobs)
    reviewed = [{**row, "implementation": previous.get(row["id"], row["implementation"])} for row in baseline]
    anchors = diff_anchors({"schemaVersion": 1, "entries": sorted(reviewed, key=lambda row: row["id"])}, current)
    impact = upgrade_impact(local_paths, current, outer_paths=outer_paths)
    impact["upstreamTestChanges"] = sorted(test_changes, key=lambda change: change["path"])
    technique, other, unknown = [], [], []
    for source_id in impact["backendReplaySources"]:
        if source_id not in previous:
            unknown.append(source_id)
        else:
            implementation = previous[source_id]
            profile = implementation.get("replayMode")
            if profile == "stateful-http" or implementation["status"] == "out-of-scope":
                item = {"sourceId": source_id, "reason": implementation["notes"]}
                if profile is not None:
                    item["replayMode"] = profile
                other.append(item)
            else:
                technique.append(source_id)
    worktree = [name for name in git("diff", "--no-relative", "--name-only", "-z", "HEAD", "--",
                                     ":/").split("\0") if name]
    worktree.extend(prefix + name for name in new_source_files(root))
    return {"fromRevision": before, "toRevision": after, "declarations": anchors, **impact,
            "workingTreePaths": sorted(set(worktree)),
            "techniqueReplaySources": technique,
            "statefulReplaySources": [row["sourceId"] for row in other if row.get("replayMode") == "stateful-http"],
            "manualReviewSources": [row["sourceId"] for row in other if row.get("replayMode") != "stateful-http"],
            "unclassifiedSources": unknown, "otherBackendReview": other}


def check(inventory, current, repo=REPO):
    entries = inventory.get("entries", [])
    if inventory.get("schemaVersion") != 1 or len({row["id"] for row in entries}) != len(entries):
        raise ValueError("invalid inventory schema or duplicate identities")
    anchors = lambda rows: [{key: row[key] for key in ANCHORS} for row in rows]
    if anchors(entries) != anchors(current):
        raise ValueError("source drift: review changed/new/removed methods and preserve existing evidence")
    for row in entries:
        implementation = row["implementation"]
        state = implementation.get("status")
        if state not in ("pending", "identified", "in-progress", "verified", "out-of-scope"):
            raise ValueError(f"invalid status: {row['id']}")
        if state == "out-of-scope" and not implementation.get("notes", "").strip():
            raise ValueError(f"out-of-scope needs a reason: {row['id']}")
        if implementation.get("replayMode") not in (None, "stateful-http"):
            raise ValueError(f"unknown replay mode: {row['id']}")
        if state != "verified":
            continue
        for key in ("engine", "entrypoints", "tests", "reports"):
            evidence = implementation.get(key)
            if not evidence:
                raise ValueError(f"verified method missing {key} evidence: {row['id']}")
            for item in evidence:
                target = (repo / item["path"]).resolve()
                if not target.is_relative_to(repo.resolve()) or not target.is_file() or hashlib.sha256(target.read_bytes()).hexdigest() != item.get("sha256"):
                    raise ValueError(f"invalid {key} evidence: {row['id']}")


def python_mounts(project):
    """Read the launcher's CherryPy mounts without importing or executing upstream code."""
    mounts = {}

    def register(path, owner, mount):
        key = (path, owner)
        if key in mounts or not isinstance(mount, str) or not mount.startswith("/"):
            raise ValueError(f"Ambiguous reference mount: {key}")
        mounts[key] = mount

    for name in ("astropy/websrv/webchartsrv.py", "astropy/websrv/kentang/registry.py"):
        tree = ast.parse((project / name).read_text(encoding="utf-8-sig"), filename=name)
        for node in tree.body:
            if isinstance(node, ast.Assign) and any(isinstance(t, ast.Name) and t.id.endswith("_SERVICE_SPECS")
                                                   for t in node.targets):
                for item in ast.literal_eval(node.value):
                    register("astropy/" + item["module"].replace(".", "/") + ".py",
                             item["class_name"], item["mount"])
        for call in ast.walk(tree):
            if (isinstance(call, ast.Call) and ast.unparse(call.func) == "cherrypy.tree.mount"
                    and len(call.args) >= 2 and isinstance(call.args[1], ast.Constant)
                    and isinstance(call.args[0], ast.Call) and isinstance(call.args[0].func, ast.Name)):
                register(name, call.args[0].func.id, call.args[1].value)
    return mounts


def coverage_delta(inventory, coverage, current, mounts):
    """Compare registered inputs with current declarations, separately from recording/replay validation."""
    audit = importlib.import_module("reference-technique-coverage")
    delta = diff_anchors(inventory, current)
    previous = {row["id"]: row for row in inventory["entries"]}
    required = {key for key, row in previous.items() if audit.requires_technique_replay(row)}
    stateful = {key for key, row in previous.items() if row["implementation"].get("replayMode") == "stateful-http"}
    registered, counts = {}, {}
    for entry in coverage["entries"]:
        key = entry["sourceId"]
        ids = [case["id"] for case in entry["cases"]]
        if key in registered or len(ids) != len(set(ids)):
            raise ValueError(f"duplicate coverage entry or case: {key}")
        registered[key] = entry["referenceEndpoint"]
        if ids:
            counts[key] = len(ids)

    represented, routes, unresolved = set(), [], []
    for row in current:
        key, paths = row["id"], row["paths"]
        if row["language"] == "python":
            owner, method = row["symbol"].split(".", 1)
            service = (row["source"]["path"], owner)
            represented.add(service)
            if service in mounts:
                paths = [mounts[service].rstrip("/") + "/" + ("" if method == "index" else method)]
        if not paths:
            unresolved.append(key)
        elif key in registered and registered[key] not in paths:
            routes.append({"sourceId": key, "recorded": registered[key], "current": paths})

    changes = {kind: [row["id"] for row in delta[kind]] for kind in ("added", "changed", "removed")}
    affected = set(changes["changed"] + changes["removed"] + unresolved) | {row["sourceId"] for row in routes}
    gaps = {
        **changes, "missingCoverage": sorted(required - counts.keys()),
        "unexpectedCoverage": sorted(registered.keys() - required),
        "unrepresentedServices": sorted(f"{path}:{owner}" for path, owner in mounts.keys() - represented),
        "unresolvedRoutes": sorted(unresolved), "routeChanges": routes,
    }
    return {
        "declarations": len(previous), "techniqueSources": len(required), "statefulSources": len(stateful),
        "outOfScope": len(previous.keys() - required - stateful), "registeredCases": sum(counts.values()),
        "affectedSources": len(affected & counts.keys()),
        "affectedCases": sum(counts[k] for k in affected & counts.keys()),
        "declarationsCovered": not any(gaps.values()), **gaps,
    }


def read_projection(directory, read_file):
    folder = Path(directory)
    comparison = json.loads(read_file(folder / "comparison.json"))
    inputs = []
    for name in ("inventory", "coverage"):
        raw = read_file(folder / (name + ".json"))
        if hashlib.sha256(raw).hexdigest() != comparison[name + "Sha256"]:
            raise ValueError(f"Projected {name} digest differs from comparison")
        inputs.append(json.loads(raw))
    inventory, coverage = inputs
    if (comparison.get("schemaVersion") != 1 or comparison.get("published") is not True
            or comparison.get("provisional") is not False
            or sum(len(e["cases"]) for e in coverage["entries"]) != comparison.get("total")):
        raise ValueError("Unpublished or incomplete reference projection")
    return inventory, coverage, comparison


def offline_runtime(checkout, project):
    """A bundled file can be stale or bypassed by the launcher. It never proves a live process identity."""
    artifacts = {}
    for path in (checkout / "local/Horosa_Local_Windows.ps1", checkout / "windows-adaptations/python-payload.lock",
                 checkout / "runtime/windows/java/bin/java.exe", checkout / "runtime/windows/python/python.exe",
                 checkout / "runtime/windows/python/python3.exe", project / "astrostudysrv/astrostudyboot/target/astrostudyboot.jar",
                 project / "astropy/websrv/webchartsrv.py", project / "astropy/websrv/kentang/registry.py"):
        relative = path.relative_to(checkout).as_posix()
        if not path.resolve().is_relative_to(checkout) or ".data" in path.resolve().relative_to(checkout).parts:
            raise ValueError(f"Runtime candidate outside the reference tree: {relative}")
        artifacts[relative] = None
        if path.is_file():
            with path.open("rb") as stream:
                artifacts[relative] = hashlib.file_digest(stream, "sha256").hexdigest()
    return {"artifacts": artifacts, "processArtifactIdentityVerified": False, "sourceBuildVerified": False}


def audit_current(project, projected_dir=None):
    active = importlib.import_module("replay-active-techniques")
    audit = active.audit
    checkout = REFERENCE_CHECKOUT.resolve(strict=True)
    head = subprocess.check_output(["git", "--no-replace-objects", "-C", str(checkout), "rev-parse", "HEAD"],
                                   timeout=30).decode().strip()
    identity = check_reference_revision(project, head, checkout)
    project = Path(identity["sourceRoot"])
    citation = (checkout / "CITATION.cff").read_bytes()
    version = re.search(r"^version:\s*([^\r\n]+)", citation.decode("utf-8-sig"), re.MULTILINE)
    if not version:
        raise ValueError("Missing reference release version in CITATION.cff")
    current, mounts = extract(project), python_mounts(project)
    release = json.loads(active.RELEASE.read_bytes())

    def baseline(inventory, coverage, revision):
        active.check_base_coverage(inventory, coverage)
        result = coverage_delta(inventory, coverage, current, mounts)
        recorded = {row["sourceId"] for row in coverage["entries"]}
        check_recorded_reference(inventory, revision, checkout, source_ids=recorded)
        try:
            check_recorded_reference(inventory, revision, checkout)
        except ValueError as exc:
            result["otherAnchorIssue"] = str(exc)
        return {"referenceRevision": revision, "sameRevision": revision == head, **result}

    report = {
        "schemaVersion": 1, **identity, "releaseVersion": version.group(1).strip(),
        "citationSha256": hashlib.sha256(citation).hexdigest(),
        "inventoryAnchorSha256": audit.inventory_anchor_sha256({"entries": current}),
        "declarations": len(current), "python": sum(r["language"] == "python" for r in current),
        "java": sum(r["language"] == "java" for r in current), "runtimeCandidates": offline_runtime(checkout, project),
        "active": baseline(*active.prepare_inputs(release, recorded=True), release["referenceRevision"]),
        "recordingsVerified": False, "candidateExecutionVerified": False,
    }
    if projected_dir is not None:
        inventory, coverage, comparison = read_projection(projected_dir, audit.read_workspace_file)
        report["projected"] = baseline(inventory, coverage, comparison["referenceRevision"])
        report["projected"]["historicalComparison"] = {
            name: comparison[name] for name in ("total", "strictPassed", "releasePassed", "inventorySha256", "coverageSha256")
        }
    if check_reference_revision(project, head, checkout) != identity:
        raise ValueError("Reference checkout changed during audit")
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-root", type=Path)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true")
    mode.add_argument("--audit-current", action="store_true", help="read-only checkout, route and frozen input comparison")
    parser.add_argument("--projected-dir", type=Path, help="also compare a published projection directory inside the workspace")
    mode.add_argument("--check-reference-revision", metavar="COMMIT", help="verify the designated checkout against a recording revision")
    mode.add_argument("--diff", action="store_true", help="report source anchor changes against the saved inventory")
    mode.add_argument("--impact-from", help="report backend and upstream test impact from this Git revision")
    parser.add_argument("--impact-to", default="HEAD", help="target Git revision for --impact-from")
    args = parser.parse_args()
    if args.projected_dir and not args.audit_current:
        parser.error("--projected-dir requires --audit-current")
    if args.source_root is None:
        args.source_root = reference_project()
    if args.audit_current:
        print(json.dumps(audit_current(args.source_root, args.projected_dir), ensure_ascii=False, indent=2))
        return
    if args.check_reference_revision is not None:
        print(json.dumps(check_reference_revision(args.source_root, args.check_reference_revision)))
        return
    if args.impact_from:
        inventory = json.loads(args.output.read_text(encoding="utf-8"))
        print(json.dumps(read_upgrade_impact(args.source_root, inventory, args.impact_from, args.impact_to),
                         ensure_ascii=False, indent=2))
        return
    rows = extract(args.source_root)
    if args.diff:
        print(json.dumps(diff_anchors(json.loads(args.output.read_text(encoding="utf-8")), rows),
                         ensure_ascii=False, indent=2))
        return
    if args.check:
        check(json.loads(args.output.read_text(encoding="utf-8")), rows)
    else:
        output = args.output.resolve()
        if not output.is_relative_to(REPO) or output.is_relative_to(args.source_root.resolve()):
            raise ValueError("output must stay in this repository and outside the reference tree")
        output.parent.mkdir(parents=True, exist_ok=True)
        with output.open("x", encoding="utf-8", newline="\n") as handle:
            json.dump({"schemaVersion": 1, "sourceRoot": str(args.source_root.resolve()), "notice": "Static source inventory; pending is not a missing-algorithm claim. Each equivalent engine and runtime workflow needs review.", "entries": rows}, handle, ensure_ascii=False, indent=2)
            handle.write("\n")
    print(json.dumps({"check": args.check, "entries": len(rows), "python": sum(row["language"] == "python" for row in rows), "java": sum(row["language"] == "java" for row in rows)}, ensure_ascii=False))


if __name__ == "__main__":
    main()
