"""Replay synthetic archive queries in the verified original's isolated local document cache."""
import argparse
import os
import gzip
import importlib
import json
from pathlib import Path
import subprocess
import tempfile

capture = importlib.import_module("capture-technique-source-order")
current = importlib.import_module("current-reference")
ROOT = capture.ROOT
SOURCE = ROOT / "rust/xuanyu-contract/test-data/archive-query-final.json.gz"
PORT = 8899
PROBE = """
import boundless.spring.help.interceptor.TransData;
import boundless.utility.JsonUtility;
import spacex.astrostudy.helper.AstroHelper;
import spacex.astrostudy.helper.AstroCacheHelper;
import spacex.astrostudycn.controller.QueryChartController;
import java.nio.file.*;
import java.util.*;

public class ArchiveProbe {
  public static void main(String[] args) {
    try {
      if (!"http://127.0.0.1:8899".equals(AstroHelper.AstroSrvUrl)) throw new IllegalStateException();
      if (!"1".equals(System.getenv("HOROSA_DESKTOP_MONGO_OPTIONAL")) ||
          !"1".equals(System.getenv("HOROSA_DESKTOP_MONGO_SKIP_PING")) ||
          !Path.of("db").toAbsolutePath().equals(Path.of(System.getenv("HOROSA_MONGO_FALLBACK_DIR"))))
        throw new IllegalStateException("The synthetic cache must be local");
      boundless.types.cache.CacheFactory.build(Path.of("test-caches.json").toAbsolutePath().toString());
      AstroCacheHelper.saveChart(JsonUtility.toDictionary(Files.readString(Path.of("chart.json"))));
      int index = 0;
      for (String request : Files.readAllLines(Path.of("queries.jsonl"))) {
        TransData.clearThreadContext();
        TransData.setRequestData(new HashMap<>(), JsonUtility.toDictionary(request));
        new QueryChartController().chart();
        Files.writeString(Path.of("original-" + index++ + ".json"), TransData.getResponseJson());
      }
      System.exit(0);
    } catch (Throwable error) {
      error.printStackTrace();
      System.exit(1);
    }
  }
}
"""


def run_original(state, runtime, boot, archive, inputs):
    # Invoke the original controller with a synthetic local record. Authentication
    # and HTTP response wrapping are deliberately outside this computation probe.
    (state / "chart.json").write_bytes(capture.active.encoded(archive))
    (state / "queries.jsonl").write_bytes(b"".join(capture.active.encoded(q) for q in inputs * 2))
    (state / "ArchiveProbe.java").write_text(PROBE, encoding="utf8")
    factories = [{"name": name, "class": "boundless.types.cache.MongoCacheFactory",
                  "config": "classpath:conf/properties/cache/mongo" + name + ".properties"}
                 for name in ("chart", "nongli")]
    (state / "test-caches.json").write_bytes(capture.active.encoded({"cachefactoryclass": factories}))
    jdk = capture.active.inventory_tool.REFERENCE_CHECKOUT / "runtime/windows/java/bin"
    cp = os.pathsep.join(map(str, [state, boot / "horosa-classes.jar", boot / "lib/*"]))
    subprocess.run([jdk / "javac.exe", "-proc:none", "-encoding", "UTF-8", "-cp", cp, "ArchiveProbe.java"],
                   cwd=state, check=True, timeout=120)
    project = runtime / "project"
    ephe = str(project / "flatlib-ctrad2/flatlib/resources/swefiles")
    env = {**os.environ, "HOROSA_CHART_PORT": str(PORT), "XUANYU_MOUNT_PYTHON_STATE": str(state),
           "HOROSA_NONGLI_DAY_PERSIST": "0", "HOROSA_DATA_DIR": str(state / "data"),
           "HOROSA_SWISSEPH_PATH": ephe, "HOROSA_SWEPH_PATH": ephe, "SE_EPHE_PATH": ephe,
           "HOROSA_DESKTOP_MONGO_OPTIONAL": "1", "HOROSA_DESKTOP_MONGO_SKIP_PING": "1",
           "HOROSA_MONGO_FALLBACK_DIR": str(state / "db")}
    command = [runtime / "rt/python/python.exe", "-E", "-s", "-B", "-X", "utf8",
               capture.HERE / "run-reference-python.py", "--horosa-reference-project=" + str(project),
               "--horosa-reference-profile=" + capture.PROFILE]
    capture.verify_released((PORT,))
    with capture.original.service(state, PORT, command, env, state / "python.log"):
        command = [runtime / "rt/java/bin/java.exe", "-Duser.language=zh", "-Duser.country=CN",
                   "-Duser.timezone=Asia/Shanghai", "-Duser.home=" + str(state), "-Djava.io.tmpdir=" + str(state),
                   "-Dparamhash.cache.enable=false", "-Dparamhash.cache.redis.enable=false",
                   "-Dcachehelper.needcache=false", "-cp", cp, "ArchiveProbe"]
        subprocess.run(command, cwd=state, env=env, check=True, timeout=180, stdout=subprocess.DEVNULL)
    capture.verify_released((PORT,))
    return [(state / f"original-{i}.json").read_text(encoding="utf8") for i in range(len(inputs) * 2)]


def record(runtime, proof, output):
    source, revision = current.checkout()
    before = capture.snapshot(source, runtime, revision, proof)
    original = json.loads(gzip.decompress(SOURCE.read_bytes()))
    archive = original["archive"]
    if archive["creator"] != "xuanyu_archive_owner_synthetic" or archive["name"] != "合成档案 A":
        raise ValueError("Expected the reviewed synthetic chart")
    inputs = [{"cid": archive["cid"], **case["options"]} for case in original["cases"]]
    with tempfile.TemporaryDirectory(dir=ROOT / "target") as tmp:
        state = Path(tmp)
        rows = run_original(state, runtime, Path(before["javaBootInf"]), archive, inputs)
    if before != capture.snapshot(source, runtime, revision, proof):
        raise ValueError("Reference files changed")
    cases = []
    for case, result, repeat in zip(original["cases"], rows[:len(inputs)], rows[len(inputs):], strict=True):
        if json.loads(result) != json.loads(repeat) or "chart" not in json.loads(result):
            raise ValueError(f"Missing or unstable chart: {case['label']}")
        cases.append(dict(label=case["label"], options=case["options"], resultText=result))
    fixture = dict(referenceRevision=revision, archive=archive, cases=cases,
                   origin="QueryChartController.chart via TransData, synthetic original LocalDocumentCache",
                   sourceFixtureSha256=capture.original.file_hash(SOURCE),
                   javaClassesSha256=before["javaClassesSha256"], pythonPackageSha256=before["pythonPackageSha256"])
    with output.open("xb") as file:
        file.write(gzip.compress(capture.active.encoded(fixture), mtime=0))
    print(revision, len(cases), capture.original.file_hash(output))


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    for key in ["runtime", "java-proof", "output"]:
        p.add_argument("--" + key, required=True, type=Path)
    args = p.parse_args()
    target = args.output.resolve()
    if not target.is_relative_to(ROOT / "target"):
        p.error("Use a new output file in the workspace target")
    record(args.runtime.resolve(strict=True), args.java_proof.resolve(strict=True), target)
