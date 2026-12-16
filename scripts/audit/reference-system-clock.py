"""Capture original v3.15 system clock behavior and optionally compare a built local server.

Without arguments, write v315-system-clock.reference.json using the original Java server only.
Pass --candidate to write v315-system-clock.dual.json after both live HTTP runs pass.
Set XUANYU_REFERENCE_ROOT and XUANYU_REFERENCE_RUNTIME for alternate original installations.
"""
import argparse
import hashlib
import http.client
import importlib
import json
import os
import pathlib
import re
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import zipfile
from contextlib import ExitStack
from datetime import datetime, timezone
from urllib.parse import urlencode
from urllib.request import ProxyHandler, build_opener
from zoneinfo import ZoneInfo
from observation_clock import observation_millis

P = pathlib.Path
ROOT = P(__file__).resolve().parents[2]
HERE = P(__file__).resolve().parent
REF = P(
    os.environ.get(
        "XUANYU_REFERENCE_ROOT",
        ROOT.parent
        / "Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c",
    )
).resolve()
REL = json.loads((ROOT / "scripts/audit/manifests/backend-active-release.json").read_text(encoding="utf-8"))[
    "referenceRevision"
]


def runtime_root():
    configured = os.environ.get("XUANYU_REFERENCE_RUNTIME")
    if configured:
        return P(configured).resolve(strict=True)
    installed = P(os.environ["LOCALAPPDATA"]) / "HorosaDesktop/embedded-runtime"
    choices = [p for p in installed.iterdir() if (p / "rt/java/bin/java.exe").is_file()]
    if len(choices) != 1:
        raise ValueError("Set XUANYU_REFERENCE_RUNTIME to the vetted local original installation")
    return choices[0]


CLOCK_ROUTES = ("/common/time", "/common/tm", "/common/tmdetail", "/common/prevmonth")
MAVEN_PACKAGE = {"groupid": "spacex", "artifactid": "basecomm"}
MISSING_PACKAGE = {"groupid": "synthetic", "artifactid": "absent-ref-test"}
DETAIL_FIELDS = {"Day", "Hour", "Milli", "Minute", "Month", "Second", "WeekDay", "Year"}
SOURCE = "astrostudysrv/basecomm/src/main/java/spacex/basecomm/controller/SystemController.java"
CONTROLLER = "spacex/basecomm/controller/SystemController.class"


def sha(data):
    return hashlib.sha256(data).hexdigest()


def checked(cmd, **kwargs):
    p = subprocess.run(
        [str(t) for t in cmd],
        capture_output=True,
        timeout=65,
        creationflags=subprocess.CREATE_NO_WINDOW,
        **kwargs,
    )
    if p.returncode:
        raise ValueError(p.stderr.decode("utf-8", "replace")[-1800:])
    return p.stdout


def git(*args):
    return checked(["git", "-C", REF, *args])


def port(sock):
    return sock.getsockname()[1]


def idle():
    s = socket.socket()
    s.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
    s.bind(("127.0.0.1", 0))
    return s


def belongs(n, pid):
    lines = checked(["netstat", "-ano", "-p", "tcp"]).decode("ascii", "ignore").splitlines()
    return any(
        len(fields) >= 5
        and fields[1] == f"127.0.0.1:{n}"
        and fields[-1] == str(pid)
        and fields[2] == "0.0.0.0:0"
        for fields in map(str.split, lines)
    )


def observe_clock(port_number, method, path, params, signing=None):
    url = path
    data = None
    if method == "POST":
        data = json.dumps(params, separators=(",", ":")).encode()
    elif params:
        url += "?" + urlencode(params)
    headers = {"Content-Type": "application/json"}
    if signing:
        client = {key: signing[key] for key in ("ClientChannel", "ClientApp", "ClientVer")}
        headers.update(client)
        headers.update(Token="", Signature=sha(
            (signing["SignatureKey"] + "".join(client.values())).encode() + (data or b"")
        ))
    conn = http.client.HTTPConnection("127.0.0.1", port_number, timeout=30)
    try:
        start = observation_millis()
        conn.request(method, url, body=data, headers=headers)
        res = conn.getresponse()
        body = res.read(65537)
        end = observation_millis()
        if len(body) > 65536:
            raise ValueError(f"Oversized {method} {path} response")
        return {"method": method, "path": path, "params": params,
                "startMs": start, "endMs": end, "status": res.status,
                "contentType": res.getheader("Content-Type"), "encrypted": res.getheader("Encrypted") == "1",
                "rawSha256": sha(body), "text": body.decode("utf-8")}
    finally:
        conn.close()


def capture_original(dual=False, *, extra_requests=()):
    """Capture signed original HTTP. Version probes may add raw observations for their own contract checks."""
    extra_requests = tuple(extra_requests)
    for method, path, params in extra_requests:
        if method not in ("GET", "POST") or path != "/common/ver" or not isinstance(params, dict):
            raise ValueError("Extra version probes require GET/POST, /common/ver and a parameter object")
    runtime = runtime_root()
    boot = runtime / "rt/bundle/astrostudyboot-exploded/BOOT-INF"
    lib = boot / "lib"
    classes = boot / "horosa-classes.jar"
    cp = str(classes) + os.pathsep + str(lib / "*")
    java = runtime / "rt/java/bin/java.exe"
    prefix = git("rev-parse", "--show-prefix").decode().strip()
    files = [
        SOURCE,
        "astrostudysrv/boundless/src/main/java/boundless/console/Diagnostic.java",
        "astrostudysrv/boundless/src/main/java/boundless/spring/help/interceptor/RequestHeaderInterceptor.java",
        "astrostudysrv/astrostudyboot/src/main/resources/conf/spring-mvc.xml",
        "astrostudyui/src/utils/constants.js",
        "astrostudyui/src/utils/rsahelper.js",
        "astrostudyui/src/utils/request.js",
        "astrostudyui/src/services/app.js",
    ]
    sources = {p: sha(git("show", REL + ":" + prefix + p)) for p in files}
    if any(
        (REF / p).read_bytes().replace(b"\r\n", b"\n")
        != git("show", REL + ":" + prefix + p).replace(b"\r\n", b"\n")
        for p in files
    ):
        raise ValueError("Reference working tree differs from active revision")
    jars = {
        str(j.name): sha(j.read_bytes())
        for j in [lib / "basecomm-1.1.1.jar", lib / "boundless-1.2.1.2.jar", classes]
    }
    with zipfile.ZipFile(lib / "basecomm-1.1.1.jar") as z:
        class_sha = sha(z.read(CONTROLLER))
    release = {
        "utc": datetime.now(timezone.utc).isoformat(),
        "referenceRevision": REL,
        "sources": sources,
        "jars": jars,
        "controllerClass": class_sha,
    }
    code = (HERE / "lib/ReferenceSystemClockProbe.java").read_text(encoding="utf8")
    decoder = HERE / "lib/reference-system-decoder.cjs"
    ui = REF / "astrostudyui/src"
    constants = (ui / "utils/constants.js").read_text(encoding="utf8")
    cfg = {
        k: re.search("export const " + k + r""" = ['"]([^'"]+)""", constants)[1]
        for k in ["ClientChannel", "ClientApp", "ClientVer", "SignatureKey"]
    }
    points = ["1704038400000", "1709222400000"]
    with tempfile.TemporaryDirectory(prefix="xuanyu-system-clock-") as w:
        tmp = P(w)
        probe = tmp / "ReferenceSystemClockProbe.java"
        probe.write_text(code, encoding="utf8")
        checked([shutil.which("javac"), "--release", "8", "-encoding", "UTF-8", "-cp", cp, probe], cwd=tmp)
        server_zone = "Asia/Shanghai"
        if dual:
            # The Rust server uses the OS local zone. Ask the installed JVM for its local zone, then
            # pin the original HTTP process to that zone and validate both against its IANA rules.
            zone_out = checked([java, "-cp", w + os.pathsep + cp, "ReferenceSystemClockProbe", "--zone"], cwd=tmp)
            server_zone = zone_out.decode("utf-8").strip()
        live_zone = ZoneInfo(server_zone)
        fixed = []
        for zone in ["Asia/Shanghai", "UTC"]:
            out = checked(
                [
                    java,
                    "-Duser.timezone=" + zone,
                    "-Duser.home=" + w,
                    "-Dfile.encoding=UTF-8",
                    "-cp",
                    w + os.pathsep + cp,
                    "ReferenceSystemClockProbe",
                    *points,
                ],
                cwd=tmp,
            ).decode("utf8")
            fixed.extend(x for x in out.splitlines() if x.startswith("FIX "))
        if sorted(fixed) != sorted(expected_fixed(points)):
            raise ValueError(f"Unexpected original fixed clock fields: {fixed}")
        release["fixedClassLevel"] = {
            "note": "Only isolated classloader intercepts the original controller class calls to java.util.Calendar.getInstance() (2) and java.lang.System.currentTimeMillis() (2). Epoch equality with time() and timeJson.Time checked on all 4 rows. System clock, original jar, and actual HTTP process stay unchanged.",
            "rows": fixed,
        }
        with ExitStack() as stack:
            dummy = [port(stack.enter_context(idle())) for i in range(3)]
            with idle() as addr:
                n = port(addr)
            env = dict(
                os.environ,
                HOROSA_DESKTOP_MONGO_OPTIONAL="1",
                HOROSA_DESKTOP_MONGO_SKIP_PING="1",
                HOROSA_MONGO_FALLBACK_DIR=w + "/db",
            )
            args = [
                "-Duser.language=zh",
                "-Duser.country=CN",
                "-Duser.timezone=" + server_zone,
                "-Duser.home=" + w,
                "-Djava.awt.headless=true",
                "-Dhorosa.desktop.fastPath=true",
                "-Dhorosa.trustedRuntime=true",
                "-Dhorosa.mongo.serverSelectionTimeoutMS=180",
                "-Dhorosa.mongo.connectTimeoutMS=180",
                "-Dhorosa.mongo.readTimeoutMS=220",
                "-Dhorosa.log.basedir=" + w,
                "-Dparamhash.cache.local.dir=" + w + "/paramhash",
                "-Dparamhash.cache.enable=false",
                "-Dparamhash.cache.redis.enable=false",
                "-Dparamhash.cache.local.enable=false",
                "-Dcachehelper.needcache=false",
                "-Dlog4j2.disable.jmx=true",
                "-XX:+UseSerialGC",
                "-Xmx320m",
                "-cp",
                cp,
                "spacex.astrostudyboot.AstroStudyProgram",
                "--server.address=127.0.0.1",
                "--server.port=" + str(n),
                "--astrosrv=http://127.0.0.1:" + str(dummy[0]),
                "--mongodb.ip=127.0.0.1",
                "--mongodb.host=127.0.0.1",
                "--mongodb.port=" + str(dummy[1]),
                "--redis.ip=127.0.0.1",
                "--redis.port=" + str(dummy[2]),
                "--cachehelper.needcache=false",
                "--paramhash.cache.enable=false",
                "--paramhash.cache.redis.enable=false",
                "--paramhash.cache.local.enable=false",
                "--needtranslog=false",
                "--spring.main.log-startup-info=false",
                "--mongo.statement.log=false",
            ]
            proc = subprocess.Popen(
                [str(java), *args],
                cwd=tmp,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                creationflags=subprocess.CREATE_NO_WINDOW,
                env=env,
            )
            try:
                deadline = time.monotonic() + 60
                while True:
                    if proc.poll() is not None:
                        raise RuntimeError("Original reference server exited")
                    if time.monotonic() >= deadline:
                        raise RuntimeError("Original reference startup timed out")
                    try:
                        with socket.create_connection(("127.0.0.1", n), timeout=0.5):
                            break
                    except OSError:
                        time.sleep(0.3)
                if not belongs(n, proc.pid):
                    raise ValueError("Loopback listener is not the original process")
                rows = []
                for method in ("POST", "GET"):
                    for path in CLOCK_ROUTES:
                        inputs = ({}, {"time": 0, "zone": "UTC"}) if dual else ({},)
                        for params in inputs:
                            rows.append(observe_clock(n, method, path, params, cfg))
                    for params in (MAVEN_PACKAGE, MISSING_PACKAGE):
                        rows.append(observe_clock(n, method, "/common/ver", params, cfg))
                extra_rows = [observe_clock(n, method, path, params, cfg)
                              for method, path, params in extra_requests]
            finally:
                if proc.poll() is None:
                    proc.terminate()
                try:
                    proc.wait(8)
                except subprocess.TimeoutExpired:
                    proc.kill()
                    proc.wait(8)
            if belongs(n, proc.pid):
                raise ValueError("Original listener still active")
        observations = rows + extra_rows
        actual = json.loads(
            checked(["node", decoder, str(ui)], cwd=REF / "astrostudyui", input=json.dumps(observations).encode())
        )
        for row, value in zip(observations, actual, strict=True):
            del row["text"]
            row["decodedText"] = value
        for row in rows:
            if row["path"] == "/common/ver":
                verify_version(row, lib)
            else:
                verify_clock(row, live_zone, encrypted=True)
        release["versionLookup"] = {
            "resource": "META-INF/maven/{groupid}/{artifactid}/pom.properties",
            "property": "version",
            "verifiedPackage": MAVEN_PACKAGE,
            "missingPackage": MISSING_PACKAGE,
            "scope": "Original Java classpath. Candidate version lookup is outside the four clock routes.",
        }
        release["realHttp"] = {
            "note": "Installed original Java only; system clock untouched and live. Owned loopback endpoint, temporary state, no cloud, user profiles, or host ID routes queried. Distinct bound, non-listening loopback ports for Mongo, Redis and astrology.",
            "pidMatched": True,
            "serverZone": server_zone,
            "rows": rows,
        }
        if extra_rows:
            release["realHttp"]["extraRows"] = extra_rows
    release["scratchRemoved"] = not tmp.exists()
    return release


def date_fields(dt):
    return dict(
        Day=dt.day,
        Hour=dt.hour,
        Milli=dt.microsecond // 1000,
        Minute=dt.minute,
        Month=dt.month - 1,
        Second=dt.second,
        WeekDay=(dt.isoweekday() % 7) + 1,
        Year=dt.year,
    )


def previous_month(dt):
    return f"{dt.year - (dt.month == 1):04}-{(dt.month - 2)%12 + 1:02}"


def expected_fixed(points):
    for zone in ("UTC", "Asia/Shanghai"):
        for value in points:
            dt = datetime.fromtimestamp(int(value) / 1000, ZoneInfo(zone))
            fields = ", ".join(f"{k}={v}" for k, v in date_fields(dt).items())
            yield f"FIX {zone} {value} {{{fields}}} {previous_month(dt)}"


def unique_object(pairs):
    obj = {}
    for key, value in pairs:
        if key in obj:
            raise ValueError(f"Duplicate response field {key}")
        obj[key] = value
    return obj


def check_transport(row, status, mime, encrypted):
    if (row["status"] != status or row["encrypted"] != encrypted
            or row["contentType"] != mime + ";charset=UTF-8"):
        raise ValueError(f"Unexpected HTTP response for {row['method']} {row['path']}: "
                         f"{row['status']}, {row['contentType']}, encrypted={row['encrypted']}")


def verify_version(row, lib):
    if row["params"] == MISSING_PACKAGE:
        check_transport(row, 500, "application/json", True)
        obj = json.loads(row["decodedText"], object_pairs_hook=unique_object)
        if (not isinstance(obj, dict) or set(obj) != {"Result", "ResultCode"} or obj["ResultCode"] != 9999
                or not isinstance(obj["Result"], str) or not obj["Result"]):
            raise ValueError("Missing Maven package did not return the original error envelope")
    elif row["params"] == MAVEN_PACKAGE:
        check_transport(row, 200, "text/html", True)
        with zipfile.ZipFile(lib / "basecomm-1.1.1.jar") as module:
            props = module.read("META-INF/maven/spacex/basecomm/pom.properties").decode("ascii").splitlines()
        if [line.removeprefix("version=") for line in props if line.startswith("version=")] != [row["decodedText"]]:
            raise ValueError("Version differs from the original Maven package")
    else:
        raise ValueError("Unknown Maven version probe")


def verify_clock(row, zone, *, encrypted):
    path = row["path"]
    if path not in CLOCK_ROUTES:
        raise ValueError(f"Unknown clock route {path}")
    wrapped = path in ("/common/tm", "/common/tmdetail")
    check_transport(row, 200, "application/json" if wrapped else "text/html", encrypted)
    start, end = row["startMs"], row["endMs"]
    if end < start:
        raise ValueError("Host clock moved backwards during request")
    value = row["decodedText"]
    if path == "/common/prevmonth":
        months = {previous_month(datetime.fromtimestamp(ms / 1000, zone)) for ms in (start, end)}
        if value not in months:
            raise ValueError(f"Previous month {value} outside {zone} request window")
        row["previousMonthInsideRequestWindow"] = True
        return
    if not wrapped:
        if not re.fullmatch(r"-?(?:0|[1-9][0-9]*)", value):
            raise ValueError("Expected a scalar millisecond epoch")
        samples = [int(value)]
    else:
        envelope = json.loads(value, object_pairs_hook=unique_object)
        if (type(envelope) is not dict or set(envelope) != {"ResultCode", "Result"}
                or type(envelope["ResultCode"]) is not int or envelope["ResultCode"] != 0):
            raise ValueError("Unexpected clock envelope")
        obj = envelope["Result"]
        fields = {"Time"} if path == "/common/tm" else DETAIL_FIELDS
        if type(obj) is not dict or set(obj) != fields or any(type(v) is not int for v in obj.values()):
            raise ValueError("Unexpected clock fields or types")
        if path == "/common/tm":
            samples = [obj["Time"]]
        else:
            dt = datetime(obj["Year"], obj["Month"] + 1, obj["Day"], obj["Hour"], obj["Minute"],
                          obj["Second"], tzinfo=zone)
            if not 0 <= obj["Milli"] < 1000:
                raise ValueError("Invalid clock milliseconds")
            # Both instants can have identical civil fields when clocks move back.
            epochs = [int(dt.replace(fold=fold).timestamp()) * 1000 + obj["Milli"] for fold in (0, 1)]
            samples = [ms for ms in epochs if date_fields(datetime.fromtimestamp(ms / 1000, zone)) == obj]
    if not any(start <= ms <= end for ms in samples):
        raise ValueError(f"{row['method']} {path} value outside request window in {zone}")
    row["epochInsideRequestWindow"] = True


def compare_candidate(report, binary, expected, server):
    opener = build_opener(ProxyHandler({}), server.NoRedirect())
    zone = ZoneInfo(report["realHttp"]["serverZone"])
    rows = []
    with tempfile.TemporaryDirectory(prefix="xuanyu-clock-candidate-") as work:
        with server.isolated_candidate(opener, binary, expected, P(work)) as identity:
            for original in report["realHttp"]["rows"]:
                path = original["path"]
                if path not in CLOCK_ROUTES:
                    continue
                row = observe_clock(server.PORT, original["method"], path, original["params"])
                row["decodedText"] = row.pop("text")
                verify_clock(row, zone, encrypted=False)
                rows.append(row)
    return {
        "identity": identity, "serverZone": str(zone), "scratchRemoved": not P(work).exists(),
        "comparison": "Same method, path, parameters, HTTP status, content type and complete decoded clock "
                      "contract. Each live value is checked against its own host request interval.",
        "rows": rows,
    }


def arguments():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--candidate", type=P, nargs="?", const=ROOT / "target/debug/xuanyu-server.exe",
                        metavar="EXE", help="compare an owned loopback candidate (default target/debug/xuanyu-server.exe)")
    parser.add_argument("--candidate-sha256", metavar="SHA256", help="require this executable digest before capture")
    args = parser.parse_args()
    if args.candidate_sha256 and not args.candidate:
        parser.error("--candidate-sha256 requires --candidate")
    return args


def main():
    args = arguments()
    dual = args.candidate is not None
    if dual:
        server = importlib.import_module("replay-reference-archive-storage")
        binary = args.candidate.resolve(strict=True)
        expected = args.candidate_sha256
        if expected is None:
            with binary.open("rb") as stream:
                expected = hashlib.file_digest(stream, "sha256").hexdigest()
        server.verify_candidate_binary(binary, expected)
    report = capture_original(dual)
    if dual:
        report["candidateHttp"] = compare_candidate(report, binary, expected, server)
    report["probeFiles"] = {
        str(f.relative_to(ROOT).as_posix()): sha(f.read_bytes())
        for f in [
            P(__file__).resolve(),
            HERE / "lib/ReferenceSystemClockProbe.java",
            HERE / "lib/reference-system-decoder.cjs",
        ]
    }
    report["command"] = "python -B scripts/audit/reference-system-clock.py"
    mode = "dual" if dual else "reference"
    if dual:
        report["command"] += f' --candidate "{binary.relative_to(ROOT).as_posix()}" --candidate-sha256 {expected}'
    evidence = ROOT / f"target/workspace-test-artifacts/backend-source-cases/v315-system-clock.{mode}.json"
    evidence.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile("w", encoding="utf8", dir=evidence.parent, delete=False) as output:
        tmp = P(output.name)
        try:
            json.dump(report, output, ensure_ascii=False, indent=2)
            output.write("\n")
        except BaseException:
            output.close()
            tmp.unlink(missing_ok=True)
            raise
    try:
        os.replace(tmp, evidence)
    finally:
        tmp.unlink(missing_ok=True)
    n_candidate = len(report.get("candidateHttp", {}).get("rows", []))
    print(f"{evidence}: {len(report['fixedClassLevel']['rows'])} fixed, {len(report['realHttp']['rows'])} original HTTP, "
          f"{n_candidate} candidate HTTP, SHA-256 {sha(evidence.read_bytes())}")


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, RuntimeError, subprocess.SubprocessError, KeyError) as error:
        sys.exit(str(error))
