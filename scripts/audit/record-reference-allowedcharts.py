"""Record signed allowed-chart requests against an isolated Windows reference release."""
import argparse
from contextlib import ExitStack, contextmanager
import gzip
import hashlib
import http.client
import importlib
import json
import os
from pathlib import Path
import secrets
import shutil
import socket
import subprocess
import sys
import tempfile
import time

ROOT = Path(__file__).resolve().parents[2]
ARTIFACTS = ROOT / "target/workspace-test-artifacts/backend-source-cases"
FIXTURES = ROOT / "scripts/audit/fixtures"
ARCHIVE = importlib.import_module("replay-reference-archive-storage")
INVENTORY = importlib.import_module("reference-backend-inventory")
JAVA_PACKAGE = importlib.import_module("reference-java-package")
ROLES = {"A": "qa_allowed_owner_a", "B": "qa_allowed_owner_b"}
SOURCE_FILES = [
    "astrostudyui/src/utils/" + name + ".js" for name in ("constants", "request", "rsahelper")
] + [
    "astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/" + name + ".java" for name in (
        "controller/AllowedChartController", "controller/LoginController", "helper/AstroCacheHelper",
        "helper/PrivilegeHelper", "service/UserService",
    )
] + ["astrostudysrv/boundless/src/main/java/boundless/spring/help/interceptor/TransData.java"]
SEED_JAVA = """import org.springframework.boot.builder.SpringApplicationBuilder;
import spacex.astrostudyboot.AstroStudyProgram;
import spacex.astrostudy.model.AstroUser;
import spacex.astrostudy.service.UserService;
import spacex.astrostudy.helper.PrivilegeHelper;
public class AllowedChartSeed {
    public static void main(String[] args) throws Exception {
        boundless.net.http.LoopbackDirectProxySelector.install();
        boundless.utility.ProgArgsHelper.init(args);
        try (var context = new SpringApplicationBuilder(AstroStudyProgram.class).run(args)) {
            var users = context.getBean(UserService.class);
            for (String id : new String[]{"qa_allowed_owner_a", "qa_allowed_owner_b"}) {
                var user = new AstroUser();
                user.setLoginId(id);
                user.setPassword(PrivilegeHelper.getPwdHash(System.getenv("AR_SYNTHETIC_PASSWORD")));
                users.saveUser(user);
            }
        }
        System.exit(0);
    }
}
"""


def file_hash(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def require(check, message):
    if not check:
        raise RuntimeError(message)


def check_release(source, proof, revision):
    package = json.loads(proof.read_bytes())
    require(package["schemaVersion"] == 1 and package["revision"] == revision and package["matching"] is True
            and package["issues"] == [], "Java package proof mismatch")
    boot = Path(package["bootInf"]).resolve(strict=True)
    require(JAVA_PACKAGE.classpath_hashes(boot) == package["jars"], "Release classpath differs from the verified proof")
    hashes = {}
    for filename in SOURCE_FILES:
        recorded = subprocess.check_output(["git", "-C", source, "show", revision + ":./" + filename], timeout=20)
        require(recorded.replace(b"\r\n", b"\n") == (source / filename).read_bytes().replace(b"\r\n", b"\n"),
                "Source checkout mismatch: " + filename)
        hashes[filename] = hashlib.sha256(recorded).hexdigest()
    return boot, hashes


@contextmanager
def reserved(port):
    with socket.socket() as listener:
        listener.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        listener.bind(("127.0.0.1", port))
        yield


@contextmanager
def service(work, port, cmd, env, log):
    with log.open("wb") as output:
        process = subprocess.Popen([sys.executable, "-B", ROOT / "scripts/run-owned.py", "--claim",
                                    "port-" + str(port), "--stop-on-stdin-close", "--", *cmd],
                                   cwd=work, env=env, stdin=subprocess.PIPE, stdout=output, stderr=output)
        try:
            for _ in range(240):
                require(process.poll() is None, "Test service exited before readiness")
                try:
                    with socket.create_connection(("127.0.0.1", port), timeout=.3):
                        break
                except OSError:
                    time.sleep(.2)
            else:
                raise TimeoutError("Isolated service did not start on " + str(port))
            yield process
        finally:
            process.stdin.close()
            process.wait(timeout=50)


def identity(supervisor, port, exe, extra=()):
    ARCHIVE.PORT = port
    pid = ARCHIVE.owned_listener(supervisor.pid)
    raw = ARCHIVE.run_identity_probe(["powershell.exe", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass",
                                     "-File", ROOT / "scripts/reference-test-workflow/adapters/candidate-identity.ps1",
                                     "-ProcessId", str(pid), "-Port", str(port), *extra])
    data = json.loads(raw.decode("utf-8-sig"))
    require(Path(data["executablePath"]).resolve() == exe and
            data["listeners"] == [{"address": "127.0.0.1", "pid": pid, "port": port}], "Unexpected service identity")
    return data


def check_nonce(port, nonce):
    connection = http.client.HTTPConnection("127.0.0.1", port, timeout=4)
    try:
        connection.request("GET", "/horosaIdentity")
        response = connection.getresponse()
        require(response.status == 200 and json.loads(response.read())["nonce"] == nonce, "Unexpected source nonce")
    finally:
        connection.close()


def capture(args):
    require(sys.platform == "win32", "This release capture uses the packaged Windows runtime")
    source = args.source_root.resolve(strict=True)
    release = args.reference_revision or json.loads(
        (ROOT / "scripts/audit/manifests/backend-active-release.json").read_bytes())["referenceRevision"]
    checkout = INVENTORY.check_reference_revision(source, release)
    fixtures = [json.loads((FIXTURES / name).read_bytes()) for name in ("allowedcharts-v315.json", "allowedcharts-search-v315.json")]
    seed_revision = fixtures[0]["revision"]
    require(all(item["revision"] == seed_revision for item in fixtures), "Fixture revisions differ")
    require(args.reference_revision is not None or seed_revision == release, "Pass --reference-revision for a pending release")
    seed = [row for fixture in fixtures for row in fixture["seed"]]
    boot, hashes = check_release(source, args.proof, release)
    java = (args.java or boot.parents[2] / "java/bin/java.exe").resolve(strict=True)
    javac = java.with_name("javac.exe").resolve(strict=True)
    redis = Path(shutil.which("redis-server") or "redis-server.exe").resolve(strict=True)
    jar = boot / "horosa-classes.jar"
    base = args.port
    require(1024 <= base <= 65532, "Four consecutive loopback ports are required")
    java_port, redis_port, mongo_port, python_port = range(base, base + 4)
    origin = f"http://127.0.0.1:{java_port}"
    python_origin = f"http://127.0.0.1:{python_port}"
    tmp = ROOT / "target/tmp"
    tmp.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="allowedcharts-", dir=tmp) as name, ExitStack() as stack:
        work = Path(name)
        for port in (java_port, redis_port):
            with reserved(port):
                pass
        for port in (mongo_port, python_port):
            stack.enter_context(reserved(port))
        for directory in ("mongo", "logs", "redis", "classes"):
            (work / directory).mkdir()
        (work / "mongo/charts.json").write_text(json.dumps({"cacheName":"charts", "keyField":"cid", "valueField":"v",
                                                           "docs":seed}, ensure_ascii=False), encoding="utf-8")
        nonce = secrets.token_hex(16)
        env = {**os.environ, "HOROSA_DESKTOP_MONGO_OPTIONAL":"1", "HOROSA_DESKTOP_MONGO_SKIP_PING":"1",
               "HOROSA_MONGO_FALLBACK_DIR":str(work / "mongo"), "HOROSA_LAUNCH_NONCE":nonce,
               "AR_SYNTHETIC_PASSWORD":secrets.token_urlsafe(32),
               "AR_PLAN":json.dumps({"src":str(source), "origin":origin, "users":ROLES,
                                      "requireHistoricalMatch":seed_revision == release})}
        jvm = ["-Duser.language=zh", "-Duser.country=CN", "-Duser.timezone=Asia/Shanghai", "-Duser.home=" + name,
               "-Djava.io.tmpdir=" + name, "-Djava.awt.headless=true", "-Dhorosa.desktop.fastPath=true",
               "-Dhorosa.trustedRuntime=true", "-Dhorosa.mongo.serverSelectionTimeoutMS=180",
               "-Dhorosa.mongo.connectTimeoutMS=180", "-Dhorosa.mongo.readTimeoutMS=220",
               "-Dhorosa.log.basedir=" + str(work / "logs"), "-Dparamhash.cache.local.dir=" + str(work / "paramhash"),
               "-Dparamhash.cache.enable=false", "-Dparamhash.cache.redis.enable=false", "-Dparamhash.cache.local.enable=false",
               "-Dcachehelper.needcache=false", "-Dlog4j2.disable.jmx=true", "-XX:+UseSerialGC", "-Xmx512m"]
        options = ["--server.address=127.0.0.1", f"--server.port={java_port}", "--astrosrv=" + python_origin,
                   "--mongodb.ip=127.0.0.1", "--mongodb.host=127.0.0.1", f"--mongodb.port={mongo_port}",
                   "--redis.ip=127.0.0.1", "--redis.ips=", f"--redis.port={redis_port}", "--redis.pool.timeout=400",
                   "--cachehelper.needcache=false", "--paramhash.cache.enable=false", "--needtranslog=false",
                   "--spring.main.log-startup-info=false", "--mongo.statement.log=false"]
        classpath = os.pathsep.join((str(jar), str(boot / "lib/*")))
        seedfile = work / "AllowedChartSeed.java"
        seedfile.write_text(SEED_JAVA, encoding="utf-8")
        subprocess.run([javac, "-proc:none", "-encoding", "UTF-8", "-cp", classpath, "-d", work / "classes", seedfile],
                       check=True, cwd=work, timeout=90)
        redis_conf = work / "redis.conf"
        redis_conf.write_text(f'bind 127.0.0.1\nport {redis_port}\nsave ""\nappendonly no\ndir "./redis"\n', encoding="ascii")
        redis_process = stack.enter_context(service(work, redis_port, [redis, redis_conf], env, work / "redis.log"))
        redis_id = identity(redis_process, redis_port, redis)
        with (work / "seed.log").open("wb") as seed_log:
            subprocess.run([java, *jvm, "-cp", str(work / "classes") + os.pathsep + classpath, "AllowedChartSeed", *options],
                           check=True, cwd=work, env=env, stdout=seed_log, stderr=seed_log, timeout=130)
        process = stack.enter_context(service(work, java_port, [java, *jvm, "-cp", classpath,
                                      "spacex.astrostudyboot.AstroStudyProgram", *options], env, work / "java.log"))
        extra = ["-ReferenceJavaClasses", str(jar), "-ReferencePythonOrigin", python_origin]
        before = identity(process, java_port, java, extra)
        check_nonce(java_port, nonce)
        raw = subprocess.check_output(["node", ROOT / "scripts/audit/lib/record-reference-allowedcharts.mjs"], cwd=ROOT,
                                      env=env, timeout=150)
        result = json.loads(raw)
        require(env["AR_SYNTHETIC_PASSWORD"].encode() not in raw, "Unexpected credential in test report")
        check_nonce(java_port, nonce)
        after = identity(process, java_port, java, extra)
        require(after == before and redis_id == identity(redis_process, redis_port, redis), "Test service identity changed")
    for port in (java_port, redis_port, mongo_port, python_port):
        with reserved(port):
            pass
    require(INVENTORY.check_reference_revision(source, release) == checkout and check_release(source, args.proof, release) == (boot, hashes),
            "Reference source or Java classpath changed during capture")
    return {"schemaVersion":1, "referenceRevision":release, "seedRevision":seed_revision, "checkout":checkout,
            "sourceHashes":hashes, "sourceProofSha256":file_hash(args.proof), "classesSha256":file_hash(jar),
            "referenceIdentityBefore":before, "referenceIdentityAfter":after, "redisIdentity":redis_id,
            "releasedPorts":[java_port, redis_port, mongo_port, python_port], "seed":seed, "roles":ROLES, **result}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-root", type=Path, required=True, help="Upstream directory containing astrostudyui and astrostudysrv")
    parser.add_argument("--reference-revision", help="Exact reference commit for a pending release")
    parser.add_argument("--proof", type=Path, default=ARTIFACTS / "v315-java-provenance.package.json")
    parser.add_argument("--java", type=Path, help="Original Java executable when the verified JARs were rebuilt into workspace target")
    parser.add_argument("--output", type=Path, help="New gzip receipt path for a pending release")
    parser.add_argument("--port", type=int, default=18917, help="First of four dedicated loopback ports")
    args = parser.parse_args()
    if args.reference_revision and (not args.output or args.output.exists()):
        parser.error("A pending release requires a new --output path")
    out = args.output or ARTIFACTS / "v315-allowedcharts-recapture.reference.json.gz"
    report = capture(args)
    with tempfile.NamedTemporaryFile(dir=out.parent, suffix=".tmp", delete=False) as temporary:
        staging = Path(temporary.name)
    try:
        staging.write_bytes(gzip.compress(json.dumps(report, ensure_ascii=False, separators=(",", ":")).encode(), mtime=0))
        if args.reference_revision:
            staging.rename(out)
        else:
            staging.replace(out)
    finally:
        staging.unlink(missing_ok=True)
    print(f"Recorded {len(report['rows'])} source responses with {len(report['changedFromSeed'])} differences from the seed. "
          f"SHA-256 {file_hash(out)}  {out}")


if __name__ == "__main__":
    main()
