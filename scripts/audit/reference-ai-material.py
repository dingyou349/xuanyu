"""Replay the released Java AI-material endpoint and the local Rust endpoint on loopback.

Build the candidate first and obtain its SHA-256 with Get-FileHash. From the project root run
  python -B scripts/audit/reference-ai-material.py --candidate target/debug/xuanyu-server.exe --candidate-sha256 HEX
Set XUANYU_REFERENCE_ROOT to select an upstream checkout; --proof selects its verified JAR manifest.
The Node client signs the reference requests and decodes its response envelopes. Only synthetic
files are sent. The temporary local bearer credential is not written to the report.
"""
import argparse
from contextlib import ExitStack
import gzip
import hashlib
import http.client
import importlib
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import sys
import tempfile
import time

rig = importlib.import_module("record-reference-allowedcharts")
clock = importlib.import_module("reference-system-clock")
ROOT = rig.ROOT
ARTIFACTS = rig.ARTIFACTS
SOURCES = (
    "astrostudyui/src/utils/constants.js", "astrostudyui/src/utils/rsahelper.js",
    "astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/controller/AIAnalysisController.java",
    "astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/service/AIAnalysisMaterialService.java",
)


def verified_package(proof_file, revision, compare_installed):
    proof = json.loads(proof_file.read_bytes())
    rig.require(proof["revision"] == revision, "Wrong upstream proof revision")
    if not compare_installed:
        rig.require(proof["matching"] and not proof["issues"], "Upstream package audit did not match")
    boot = Path(proof["bootInf"]).resolve(strict=True)
    expected = {"horosa-classes.jar", *("lib/" + j.name for j in (boot / "lib").glob("*.jar"))}
    rig.require(expected == set(proof["jars"]), "Unverified runtime classpath")
    for name in expected:
        rig.require(rig.file_hash(boot / name) == proof["jars"][name], "Changed JAR: " + name)
    prefix = clock.git("rev-parse", "--show-prefix").decode().strip()
    hashes = {}
    for name in SOURCES:
        pinned = clock.git("show", revision + ":" + prefix + name)
        actual = (clock.REF / name).read_bytes()
        rig.require(actual.replace(b"\r\n", b"\n") == pinned.replace(b"\r\n", b"\n"), "Changed source: " + name)
        hashes[name] = hashlib.sha256(pinned).hexdigest()
    return boot, hashes, len(expected), proof["issues"]


def java_command(boot, work, port, mongo, redis, astro, java_path=None):
    java = (java_path or (boot.parents[2] / "java/bin/java.exe")).resolve(strict=True)
    cp = os.pathsep.join([str(boot / "horosa-classes.jar"), str(boot / "lib/*")])
    properties = {
        "user.language": "zh", "user.country": "CN", "user.timezone": "Asia/Shanghai",
        "user.home": work, "java.io.tmpdir": work, "horosa.log.basedir": work, "java.awt.headless": "true",
        "horosa.desktop.fastPath": "true", "horosa.trustedRuntime": "true",
        "horosa.mongo.serverSelectionTimeoutMS": 180, "horosa.mongo.connectTimeoutMS": 180,
        "horosa.mongo.readTimeoutMS": 220, "paramhash.cache.local.dir": work / "paramhash",
        "paramhash.cache.enable": "false", "paramhash.cache.redis.enable": "false",
        "paramhash.cache.local.enable": "false", "cachehelper.needcache": "false", "log4j2.disable.jmx": "true",
    }
    settings = {
        "server.address": "127.0.0.1", "server.port": port, "astrosrv": f"http://127.0.0.1:{astro}",
        "mongodb.ip": "127.0.0.1", "mongodb.host": "127.0.0.1", "mongodb.port": mongo,
        "redis.ip": "127.0.0.1", "redis.ips": "", "redis.port": redis, "redis.pool.timeout": 400,
        "cachehelper.needcache": "false", "paramhash.cache.enable": "false", "mongo.statement.log": "false",
        "needtranslog": "false", "spring.main.log-startup-info": "false",
    }
    return java, [java, "-XX:+UseSerialGC", "-Xmx384m", *[f"-D{k}={v}" for k, v in properties.items()],
                  "-cp", cp, "spacex.astrostudyboot.AstroStudyProgram", *[f"--{k}={v}" for k, v in settings.items()]]


def verify_nonce(port, route, nonce):
    for _ in range(50):
        connection = http.client.HTTPConnection("127.0.0.1", port, timeout=2)
        try:
            connection.request("GET", route)
            response = connection.getresponse()
            body = response.read()
            if response.status == 200:
                rig.require(json.loads(body).get("nonce") == nonce, "Unexpected runtime nonce")
                return
        except (OSError, http.client.HTTPException):
            pass
        finally:
            connection.close()
        time.sleep(.15)
    raise TimeoutError("Runtime identity unavailable: " + route)


def replay(args):
    boot, sources, jars, issues = verified_package(args.proof, args.revision, args.compare_installed)
    binary = args.candidate.resolve(strict=True)
    sha = args.candidate_sha256.lower()
    rig.require(re.fullmatch("[0-9a-f]{64}", sha) and rig.file_hash(binary) == sha, "Candidate hash mismatch")
    rig.require(1024 <= args.port <= 65531, "Five consecutive local ports are required")
    rust_port, java_port, mongo, astro, redis = range(args.port, args.port + 5)
    harness = ROOT / "scripts/audit/replay-ai-material.mjs"
    with tempfile.TemporaryDirectory(prefix="xuanyu-material-") as folder, ExitStack() as stack:
        work = Path(folder)
        for port in (mongo, astro, redis):
            stack.enter_context(rig.reserved(port))
        nonce = secrets.token_hex(24)
        env = dict(os.environ, HOROSA_LAUNCH_NONCE=nonce, XUANYU_LAUNCH_NONCE=nonce,
                   HOROSA_DESKTOP_MONGO_OPTIONAL="1", HOROSA_DESKTOP_MONGO_SKIP_PING="1",
                   HOROSA_MONGO_FALLBACK_DIR=str(work / "mongo"),
                   HOROSA_DATA_DIR=str(work / "sqlite"), XUANYU_DATA_DIR=str(work / "sqlite"),
                   XUANYU_RUST_ADDR=f"127.0.0.1:{rust_port}",
                   XUANYU_EPHE_PATH=str(ROOT / "web/src-tauri/resources/ephe"))
        for key in ("HOROSA_HEADLESS_TOKEN", "HOROSA_HEADLESS_ADMIN_TOKEN", "HOROSA_IDENTITY_DEEP_FAIL",
                    "HOROSA_REFERENCE_PYTHON_WORKERS", "XUANYU_HEADLESS_TOKEN", "XUANYU_HEADLESS_ADMIN_TOKEN",
                    "XUANYU_IDENTITY_DEEP_FAIL", "XUANYU_REFERENCE_PYTHON_WORKERS"):
            env.pop(key, None)
        java, command = java_command(boot, work, java_port, mongo, redis, astro, args.java)
        java_sha256 = rig.file_hash(java)
        original = stack.enter_context(rig.service(work, java_port, command, env, work / "java.log"))
        env["XUANYU_HEADLESS_TOKEN"] = secrets.token_urlsafe(32)
        candidate = stack.enter_context(rig.service(work, rust_port, [binary], env, work / "candidate.log"))

        def identities():
            verify_nonce(java_port, "/horosaIdentity", nonce)
            verify_nonce(rust_port, "/api/v1/reference/java/horosaIdentity", nonce)
            return {"java": rig.identity(original, java_port, java)["pid"],
                    "candidate": rig.identity(candidate, rust_port, binary)["pid"]}

        before = identities()
        proc = subprocess.run(["node", str(harness), "--source", str(clock.REF), "--reference",
                               f"http://127.0.0.1:{java_port}", "--candidate", f"http://127.0.0.1:{rust_port}"],
                              cwd=ROOT, env=env, capture_output=True, timeout=150)
        rig.require(before == identities() and rig.file_hash(binary) == sha and rig.file_hash(java) == java_sha256,
                    "Runtime identity changed during capture")
        if not proc.stdout.strip():
            raise RuntimeError(proc.stderr.decode("utf8", errors="replace")[:1200])
        report = json.loads(proc.stdout.decode("utf8"))
        report.update(schemaVersion=1, referenceRevision=args.revision, sourceHashes=sources, javaJarCount=jars,
                      candidateSha256=sha, packageProofSha256=rig.file_hash(args.proof), replaySha256=rig.file_hash(harness),
                      javaExecutableSha256=java_sha256, processes=before, status=proc.returncode)
        if args.compare_installed:
            report.update(referenceScope="installed package observation", packageAuditIssues=issues)
    destination = args.report
    destination.parent.mkdir(parents=True, exist_ok=True)
    body = gzip.compress(json.dumps(report, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode(), mtime=0)
    with tempfile.NamedTemporaryFile(dir=destination.parent, delete=False) as temp:
        temp.write(body)
    try:
        os.replace(temp.name, destination)
    finally:
        Path(temp.name).unlink(missing_ok=True)
    print(json.dumps({"matched": report["matched"], "failed": report["failed"], "denied": report["denied"],
                      "file": str(destination), "sha256": rig.file_hash(destination)}))
    return proc.returncode


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--candidate", type=Path, required=True)
    parser.add_argument("--candidate-sha256", required=True)
    parser.add_argument("--proof", type=Path, default=ARTIFACTS / "v315-java-provenance.package.json")
    parser.add_argument("--java", type=Path, help="Java executable for a separately audited BOOT-INF directory")
    parser.add_argument("--revision", default=clock.REL, help="exact full commit identified by the proof")
    parser.add_argument("--report", type=Path, default=ARTIFACTS / "v315-ai-materials.http.json.gz")
    parser.add_argument("--compare-installed", action="store_true",
                        help="record installed behavior with all package-audit differences in a separate report")
    parser.add_argument("--port", type=int, default=18931)
    args = parser.parse_args()
    if args.compare_installed and args.report.resolve() == (ARTIFACTS / "v315-ai-materials.http.json.gz").resolve():
        parser.error("installed package observations require a separate --report path")
    sys.exit(replay(args))
