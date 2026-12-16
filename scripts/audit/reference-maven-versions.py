"""Refresh or verify the loopback /common/ver index from the vetted Java release.

python -B scripts/audit/reference-maven-versions.py [--refresh] [--candidate PATH]
"""
import argparse
import hashlib
import importlib
import json
import re
import tempfile
import zipfile
from collections import defaultdict
from pathlib import Path
from urllib.request import ProxyHandler, build_opener

clock = importlib.import_module("reference-system-clock")
ROOT = clock.ROOT
EVIDENCE = ROOT / "target/workspace-test-artifacts/backend-source-cases"
INDEX = ROOT / "rust/xuanyu-service/data/reference/maven-versions.json"
RESOURCE = re.compile(r"META-INF/maven/([a-zA-Z0-9_.-]+)/([a-zA-Z0-9_.-]+)/pom\.properties\Z")
MIME_OK = "text/html;charset=UTF-8"
MIME_ERR = "application/json;charset=UTF-8"


def require(condition, message):
    if not condition:
        raise ValueError(message)


def file_hash(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def package_versions():
    proof = json.loads((EVIDENCE / "v315-java-provenance.package.json").read_bytes())
    require(proof["revision"] == clock.REL and proof["matching"] is True and proof["issues"] == [], "stale Java release proof")
    boot = (clock.runtime_root() / "rt/bundle/astrostudyboot-exploded/BOOT-INF").resolve(strict=True)
    require(Path(proof["bootInf"]).resolve(strict=True) == boot, "runtime differs from packaged release proof")
    jars = {"horosa-classes.jar", *("lib/" + p.name for p in (boot / "lib").glob("*.jar"))}
    require(jars == set(proof["jars"]), "release classpath differs from package proof")
    versions = defaultdict(set)
    for relative in sorted(jars):
        jar = boot / relative
        require(file_hash(jar) == proof["jars"][relative], "release JAR changed: " + relative)
        with zipfile.ZipFile(jar) as archive:
            for member in archive.infolist():
                name = member.filename
                if not (name.startswith("META-INF/maven/") and name.endswith("/pom.properties")):
                    continue
                match = RESOURCE.fullmatch(name)
                require(match and member.file_size <= 32768, "unrecognized Maven resource: " + name)
                text = archive.read(member).decode("utf-8")
                lines = [s.strip() for s in text.splitlines() if s.strip() and not s.lstrip().startswith(("#", "!"))]
                # Current verified JARs use simple declarations. Fail if a future
                # release needs Java Properties escapes or another separator.
                require(all("=" in line and "\\" not in line for line in lines), "unsupported Maven syntax: " + name)
                raw = [s.partition("=")[2].lstrip() for s in lines if s.partition("=")[0].strip() == "version"]
                require(len(raw) == 1 and bool(raw[0]), "missing or duplicate version: " + name)
                versions[match.groups()].add(raw[0])
    require(bool(versions), "empty Maven classpath")
    return dict(versions)


def cases(packages):
    queries = [("package", {"groupid": g, "artifactid": a}) for g, a in sorted(packages)]
    queries += [
        ("missing-both", {}), ("missing-group", {"artifactid": "basecomm"}),
        ("missing-artifact", {"groupid": "spacex"}), ("unknown", {"groupid": "synthetic", "artifactid": "absent-ref-test"}),
        ("key-case", {"GROUPID": "spacex", "aRtIfAcTiD": "basecomm"}),
        ("group-case", {"groupid": "SPACEX", "artifactid": "basecomm"}),
        ("artifact-case", {"groupid": "spacex", "artifactid": "BaseComm"}),
        ("leading-space", {"groupid": " spacex", "artifactid": "basecomm"}),
        ("trailing-space", {"groupid": "spacex", "artifactid": "basecomm "}),
        ("empty", {"groupid": "", "artifactid": ""}),
        ("null", {"groupid": None, "artifactid": None}),
        ("numbers", {"groupid": 0, "artifactid": 1}),
        ("booleans", {"groupid": False, "artifactid": True}),
        ("unrelated", {"groupid": "spacex", "artifactid": "basecomm", "v": "irrelevant"}),
    ]
    return [(key, method, params) for method in ("POST", "GET") for key, params in queries]


def original(packages, matrix):
    requests = [(method, "/common/ver", params) for _, method, params in matrix]
    capture = clock.capture_original(extra_requests=requests)
    rows = capture["realHttp"]["extraRows"]
    values, boundaries = {}, {}
    for (case, method, params), row in zip(matrix, rows, strict=True):
        require((row["method"], row["path"], row["params"]) == (method, "/common/ver", params), "source changed request")
        require(row["encrypted"] and capture["realHttp"]["pidMatched"], "unverified Java capture")
        status, mime, body = row["status"], row["contentType"], row["decodedText"]
        if case == "package":
            group, artifact = params["groupid"], params["artifactid"]
            require(status == 200 and mime == MIME_OK and body in packages[group, artifact], "Java disagrees with vetted JARs: " + repr(params))
            name = group + "/" + artifact
            require(values.setdefault(name, body) == body, "GET and POST disagree on " + name)
        else:
            require((status, mime) in ((200, MIME_OK), (500, MIME_ERR)), "unexpected boundary response: " + case)
            if status == 500:
                error = json.loads(body)
                require(set(error) == {"Result", "ResultCode"} and error["ResultCode"] == 9999 and bool(error["Result"]), "unexpected error: " + case)
            boundaries.setdefault(case, {})[method] = {"status": status, "text": body}
    require(len(values) == len(packages), "missing release coordinate")
    return {"revision": clock.REL, "versions": dict(sorted(values.items()))}, boundaries, rows


def compare_candidate(rows, binary, expected_sha=None):
    server = importlib.import_module("replay-reference-archive-storage")
    binary = binary.resolve(strict=True)
    sha = file_hash(binary)
    require(not expected_sha or sha == expected_sha.lower(), "candidate binary digest differs from the requested build")
    # Choose an unused, explicit loopback port while leaving other test owners alone.
    with clock.idle() as lease:
        server.PORT = clock.port(lease)
    server.ORIGIN = f"http://127.0.0.1:{server.PORT}"
    server.verify_candidate_binary(binary, sha)
    opener = build_opener(ProxyHandler({}), server.NoRedirect())
    with tempfile.TemporaryDirectory(prefix="xuanyu-maven-test-") as workspace:
        with server.isolated_candidate(opener, binary, sha, Path(workspace)) as identity:
            for original_row in rows:
                row = clock.observe_clock(server.PORT, original_row["method"], "/common/ver", original_row["params"])
                wanted = (original_row["status"], original_row["contentType"], original_row["decodedText"])
                require((row["status"], row["contentType"], row["text"]) == wanted,
                        "candidate mismatch for " + str((row["method"], row["params"])))
    return {"cases": len(rows), "binarySha256": sha, "identity": identity}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--refresh", action="store_true", help="replace the version index only after every original coordinate is verified")
    parser.add_argument("--candidate", type=Path, help="compare with a fresh, identified loopback Rust process")
    parser.add_argument("--candidate-sha256", help="require this reviewed binary SHA-256")
    args = parser.parse_args()
    if args.candidate_sha256 and (not args.candidate or not re.fullmatch(r"[a-fA-F0-9]{64}", args.candidate_sha256)):
        parser.error("--candidate-sha256 requires --candidate and a 64-digit hexadecimal digest")
    packages = package_versions()
    index, boundaries, rows = original(packages, cases(packages))
    encoded = (json.dumps(index, ensure_ascii=False, indent=2) + "\n").encode()
    if args.refresh:
        INDEX.write_bytes(encoded)
    else:
        require(encoded == INDEX.read_bytes(), "packaged index is stale; review the release and run --refresh")
    report = {"referenceRevision": clock.REL, "versionIndexSha256": hashlib.sha256(encoded).hexdigest(),
              "uniqueCoordinates": len(index["versions"]), "ambiguousVersions": {
                  "/".join(key): sorted(v) for key, v in packages.items() if len(v) > 1},
              "packageProofSha256": file_hash(EVIDENCE / "v315-java-provenance.package.json"),
              "collectorSha256": file_hash(Path(__file__)),
              "decodedResultsSha256": clock.sha(json.dumps([(r["method"], r["params"], r["status"], r["contentType"], r["decodedText"]) for r in rows], separators=(",", ":"), ensure_ascii=False).encode()),
              "boundaries": boundaries, "rows": rows}
    if args.candidate:
        report["candidate"] = compare_candidate(rows, args.candidate, args.candidate_sha256)
    mode = "dual" if args.candidate else "reference"
    output = EVIDENCE / f"v315-maven-versions.{mode}.json"
    output.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"{len(rows)} original HTTP responses, {len(packages)} Maven coordinates, {mode} verified: {output}")


if __name__ == "__main__":
    main()
