"""Record current Java PredictiveController getParams + original Python PD/ZR.

The actual current Java controller, TransData, ConvertUtility, PdWire and
RuntimeWire sources are compiled directly (dependency jars supply the rest).
A tiny reflection probe invokes the private getParams on synthetic JSON. Those
actual Java projections are then passed to the original Python handlers with
only CherryPy/jsonpickle transport shimmed. No listener is started and no
repository or previous fixture is overwritten. Compilation files live in a
temporary directory and are removed by TemporaryDirectory on completion.
"""
import argparse
import contextlib
import copy
import gzip
import hashlib
import io
import json
import locale
import os
import shutil
import subprocess
import sys
import tempfile
import types
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REFERENCE = Path(r"C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c")
SWISS = ROOT / ".artifacts/qizheng-original-python"
JARS = Path(r"C:\Users\mi\AppData\Local\HorosaDesktop\embedded-runtime\89b68dde9e3daaf4a90e12d1de049a94311cf225\rt\bundle\astrostudyboot-exploded\BOOT-INF\lib")
OUTPUT = ROOT / "rust/horosa-service/test-data/backend-predictive-protocol-java-original.json.gz"
JAVA_SOURCES = [
    "astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/controller/PredictiveController.java",
    "astrostudysrv/boundless/src/main/java/boundless/spring/help/interceptor/TransData.java",
    "astrostudysrv/boundless/src/main/java/boundless/utility/ConvertUtility.java",
    "astrostudysrv/basecomm/src/main/java/spacex/basecomm/constants/PdWire.java",
    "astrostudysrv/basecomm/src/main/java/spacex/basecomm/constants/RuntimeWire.java",
]

DRIVER = r'''import com.fasterxml.jackson.databind.ObjectMapper;
import boundless.spring.help.interceptor.TransData;
import spacex.astrostudy.controller.PredictiveController;
import java.lang.reflect.*;
import java.nio.file.*;
import java.util.*;
public class PredictiveProtocolProbe {
  @SuppressWarnings("unchecked") public static void main(String[] args) throws Exception {
    ObjectMapper mapper = new ObjectMapper();
    List<Map<String,Object>> inputs = mapper.readValue(Files.readString(Path.of(args[0])), List.class);
    Method method = PredictiveController.class.getDeclaredMethod("getParams");
    method.setAccessible(true);
    List<Object> output = new ArrayList<>();
    for (Map<String,Object> input : inputs) {
      TransData.clearThreadContext();
      TransData.setRequestData(new HashMap<>(), input);
      try {
        Object projected = method.invoke(new PredictiveController());
        output.add(Collections.singletonMap("params", projected));
      } catch (InvocationTargetException e) {
        Throwable cause = e.getCause();
        Map<String,Object> error = new LinkedHashMap<>();
        error.put("type", cause.getClass().getName());
        error.put("detail", cause.getMessage());
        output.add(Collections.singletonMap("javaError", error));
      }
    }
    TransData.clearThreadContext();
    System.out.println("@@PREDICTIVE_PARAMS@@" + mapper.writeValueAsString(output));
  }
}'''


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def requests():
    base = {"date": "0044/03/15", "time": "12:30:00", "zone": "+08:00",
            "lat": "39n54", "lon": "116e24", "hsys": 1, "pdaspects": [0]}
    pd = {**base, "pdYears": 3}
    zr = {**base, "startSign": "Gemini", "stopLevelIdx": 0}
    cases = []
    for method, request in [("pd", pd), ("zr", zr)]:
        for name, value in [("bool-false", False), ("float-zero", 0.0),
                            ("float-below-one", 0.9), ("float-above-one", 1.9),
                            ("string-float-zero", "0.0"), ("string-float-one", "1.9"),
                            ("string-invalid", "bad"), ("string-spaced-zero", " 0 "),
                            ("null", None)]:
            cases.append((f"{method}-ad-{name}", method, {**request, "ad": value}))
        cases.append((f"{method}-negative-date-ad-one", method,
                      {**request, "date": "-0044/03/15", "ad": 1}))
    cases.extend([
        ("pd-default-years", "pd", base),
        ("pd-nested-options-years-ignored", "pd", {**base, "options": {"pdYears": 1}}),
        ("pd-nested-pd-years-ignored", "pd", {**base, "pd": {"pdYears": 1}}),
        ("pd-top-level-wins-over-nested", "pd", {**pd, "pd": {"pdYears": 1},
                                                  "options": {"pdYears": 2}}),
        ("pd-only-nested-chart-is-invalid", "pd", {"pd": pd}),
        ("pd-unsupported-gps-ignored", "pd", {**pd, "gpsLat": 91, "gpsLon": 181}),
        ("pd-top-lat-lon-preserved", "pd", {**pd, "lat": 39.9013, "lon": -160.65445,
                                             "latitude": 0, "longitude": 0}),
        ("zr-nested-chart-options-ignored", "zr", {**zr, "options": {
            "ad": False, "zodiacal": 1, "siderealAyanamsa": "lahiri",
            "startSign": "Taurus", "stopLevelIdx": 3}}),
        ("zr-unsupported-gps-ignored", "zr", {**zr, "gpsLat": 91, "gpsLon": 181}),
    ])
    return cases


def java_tools(jdk_bin):
    suffix = ".exe" if os.name == "nt" else ""
    if jdk_bin is None:
        executable = shutil.which("javac")
        if not executable:
            raise FileNotFoundError("javac is not on PATH; use --jdk-bin to select a JDK")
        javac = Path(executable).resolve()
    else:
        javac = (jdk_bin / ("javac" + suffix)).resolve()
    java = javac.with_name("java" + suffix)
    if not javac.is_file() or not java.is_file():
        raise FileNotFoundError(f"JDK must contain both javac and java: {javac}, {java}")
    return str(javac), str(java)


def java_params(reference, jars, cases, jdk_bin):
    if not jars.is_dir():
        raise FileNotFoundError(f"Missing dependency jar directory: {jars}")
    javac, java = java_tools(jdk_bin)
    with tempfile.TemporaryDirectory(prefix="horosa-predictive-protocol-") as temporary:
        temp = Path(temporary)
        (temp / "PredictiveProtocolProbe.java").write_text(DRIVER, encoding="utf-8")
        (temp / "input.json").write_text(json.dumps([case[2] for case in cases]), encoding="utf-8")
        classpath = str(jars / "*")
        compile_cmd = [javac, "-J-Dfile.encoding=UTF-8", "-J-Dstdout.encoding=UTF-8",
                       "-J-Dstderr.encoding=UTF-8", "-encoding", "UTF-8", "-proc:none",
                       "-cp", classpath, "-d", str(temp),
                       *(str(reference / path) for path in JAVA_SOURCES),
                       str(temp / "PredictiveProtocolProbe.java")]
        subprocess.run(compile_cmd, check=True)
        run = subprocess.run([java, "-Dfile.encoding=UTF-8", "-Dstdout.encoding=UTF-8",
                              "-Dstderr.encoding=UTF-8", "-cp", str(temp) + os.pathsep + classpath,
                              "PredictiveProtocolProbe", str(temp / "input.json")],
                             check=False, capture_output=True)

        def decode_output(raw):
            # JVM startup errors may use the Windows console code page even
            # before Java has applied its UTF-8 properties. Preserve any
            # undecodable bytes as escapes rather than losing the root cause.
            for encoding in ("utf-8", locale.getpreferredencoding(False), "gbk"):
                try:
                    return raw.decode(encoding)
                except (UnicodeDecodeError, LookupError):
                    pass
            return raw.decode("utf-8", errors="backslashreplace")

        stdout = decode_output(run.stdout)
        stderr = decode_output(run.stderr)
        if run.returncode:
            raise RuntimeError(f"Java source probe exited {run.returncode}:\n{stderr}\n{stdout}")
        prefix = "@@PREDICTIVE_PARAMS@@"
        lines = [line[len(prefix):] for line in stdout.splitlines() if line.startswith(prefix)]
        if len(lines) != 1:
            raise RuntimeError(f"Java probe did not emit one result: {stdout}\n{stderr}")
        output = json.loads(lines[0])
        if len(output) != len(cases):
            raise RuntimeError("Java projection count mismatch")
        return output


def record(reference, swiss_path, jars, jdk_bin):
    cases = requests()
    projected = java_params(reference, jars, cases, jdk_bin)
    sys.dont_write_bytecode = True
    sys.path[:0] = [str(swiss_path), str(reference / "astropy"),
                    str(reference / "flatlib-ctrad2"), str(reference / "vendor")]
    cherry = types.ModuleType("cherrypy")
    cherry.request = types.SimpleNamespace(method="POST", json=None)
    cherry.response = types.SimpleNamespace(headers={})
    cherry.expose = lambda fn: fn
    cherry.config = lambda **_: (lambda fn: fn)
    cherry.tools = types.SimpleNamespace(json_in=lambda: (lambda fn: fn))
    pickle = types.ModuleType("jsonpickle")
    pickle.encode = lambda value, unpicklable=False: json.dumps(value, allow_nan=False)
    sys.modules["cherrypy"] = cherry
    sys.modules["jsonpickle"] = pickle
    with contextlib.redirect_stdout(io.StringIO()):
        import swisseph
        from websrv.webpredictsrv import PredictSrv

    recorded = []
    server = PredictSrv()
    for (name, method, request), projection in zip(cases, projected):
        if "javaError" in projection:
            expected = {"javaError": projection["javaError"]}
        else:
            cherry.request.json = copy.deepcopy(projection["params"])
            with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
                expected = json.loads(getattr(server, method)())
        error = "javaError" in expected or "err" in expected
        if not error and not isinstance(expected.get(method), list):
            raise RuntimeError(f"{name}: missing original {method} list: {str(expected)[:300]}")
        recorded.append({"name": name, "method": method, "request": request,
                         "javaProjection": projection, "expected": expected})
        print(f"{name}: {'error' if error else str(len(expected[method])) + ' rows'}", flush=True)
    paths = JAVA_SOURCES + ["astrostudysrv/boundless/src/main/java/boundless/utility/JsonUtility.java",
             "astropy/websrv/webpredictsrv.py", "astropy/websrv/_guards.py",
             "astropy/astrostudy/perchart.py", "astropy/astrostudy/perpredict.py",
             "astropy/astrostudy/zreleasing.py", "flatlib-ctrad2/flatlib/datetime.py"]
    commit = subprocess.check_output(["git", "-C", str(reference), "rev-parse", "HEAD"], text=True).strip()
    return {"source": "Current Java PredictiveController.getParams + original Python PredictSrv.pd/zr; Java compiled from source, transport shim only",
            "referenceCommit": commit, "sourceSha256": {path: sha(reference / path) for path in paths},
            "dependencyJars": {name: sha(jars / name) for name in
                               ["astrostudy-1.0.0.jar", "boundless-1.2.1.2.jar", "basecomm-1.1.1.jar"]},
            "swissVersion": swisseph.version, "swissModuleSha256": sha(Path(swisseph.__file__)),
            "cases": recorded}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--reference", type=Path, default=REFERENCE)
    parser.add_argument("--swiss-path", type=Path, default=SWISS)
    parser.add_argument("--jars", type=Path, default=JARS)
    parser.add_argument("--jdk-bin", type=Path, help="directory containing matching javac and java")
    parser.add_argument("--output", type=Path, default=OUTPUT)
    args = parser.parse_args()
    if args.output.exists():
        raise FileExistsError(f"Refusing to overwrite source recording: {args.output}")
    data = record(args.reference, args.swiss_path, args.jars, args.jdk_bin)
    with args.output.open("xb") as raw:
        with gzip.GzipFile(filename="", mode="wb", fileobj=raw, mtime=0) as packed:
            with io.TextIOWrapper(packed, encoding="utf-8", newline="\n") as out:
                json.dump(data, out, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
                out.write("\n")
    print(f"Recorded {len(data['cases'])} cases to {args.output}")


if __name__ == "__main__":
    main()
