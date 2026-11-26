"""Record actual Python Chart3DSrv state results without starting a server.

The two request-to-JD functions are compiled unchanged from the source AST;
chart3d.state is imported unmodified and its full result is JSON serialized.
No reference files are written and no Python proxy is used in production.
"""
import argparse
import ast
import hashlib
import json
import sys
from pathlib import Path

sys.dont_write_bytecode = True
REPO = Path(__file__).resolve().parents[1]
REFERENCE = Path(r"C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c")

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--source-root", type=Path, default=REFERENCE)
    parser.add_argument("--output", type=Path, default=REPO / "rust/horosa-western/test-data/backend-chart3d-source-oracle.json")
    args = parser.parse_args()
    root = args.source_root.resolve()
    paths = [root / "astropy/websrv/webchart3dsrv.py", root / "astropy/astrostudy/chart3d.py",
             root / "flatlib-ctrad2/flatlib/datetime.py", root / "flatlib-ctrad2/flatlib/ephem/swe.py"]
    for path in paths:
        if not path.is_file(): parser.error(f"missing source file: {path}")
    sys.path[:0] = [str(root / "astropy"), str(root / "flatlib-ctrad2")]
    import swisseph
    from flatlib.datetime import Datetime
    from astrostudy import chart3d
    source = ast.parse(paths[0].read_text(encoding="utf8"))
    nodes = [node for node in source.body if isinstance(node, ast.FunctionDef)
             and node.name in ("_normalize_date", "_jd_from_data")]
    assert len(nodes) == 2
    scope = {"Datetime": Datetime}
    exec(compile(ast.Module(body=nodes, type_ignores=[]), str(paths[0]), "exec"), scope)
    base = {"date":"2000-01-01", "time":"12:00:00", "zone":"+00:00", "orbitSamples":8}
    inputs = [
        ("default-python", {"date":"2000-01-01"}),
        ("geo-basic", base),
        ("helio-default-moon", {**base,"center":"helio"}),
        ("helio-normalized", {**base,"center":"  HELIO  ","includeMoon":"false"}),
        ("unknown-center", {**base,"center":"invalid","includeMoon":0}),
        ("moon-center", {**base,"center":"Moon","includeMoon":"yes"}),
        ("numeric-center", {**base,"center":3,"includeMoon":2}),
        ("aspect-custom", {**base,"aspects":[15,45,135],"asporb":8}),
        ("aspect-zero-orb", {**base,"aspects":[0,90],"asporb":0}),
        ("aspect-filter", {**base,"aspects":["60", "bad", -1, 180, 181],"asporb":"2.5"}),
        ("aspect-fallback", {**base,"aspects":["bad",-1,181],"asporb":"bad"}),
        ("aspect-string-iteration", {**base,"aspects":"60","asporb":8}),
        ("aspect-duplicates", {**base,"aspects":[60,60,90],"asporb":8}),
        ("aspect-null", {**base,"aspects":None}),
        ("aspect-false", {**base,"aspects":False}),
        ("aspect-zero", {**base,"aspects":0}),
        ("aspect-empty-object", {**base,"aspects":{}}),
        ("aspect-object-keys", {**base,"aspects":{"60":1,"90":1},"asporb":8}),
        ("aspect-noniterable", {**base,"aspects":3}),
        ("samples-round-even", {**base,"orbitSamples":"8.5"}),
        ("samples-round-up", {**base,"orbitSamples":9.5}),
        ("samples-clamp", {**base,"orbitSamples":3}),
        ("numeric-time-zone", {"date":"2000/01/01","time":6.5,"zone":5.5,"orbitSamples":8}),
        ("signed-list-time-zone", {"date":"2000/01/01","time":["-",5,30,0],"zone":["+",5,30,0],"orbitSamples":8}),
        ("bce-ad-flag", {"date":"0044/03/15","time":"12:00:00","zone":"+08:00","ad":-1,"orbitSamples":8}),
        ("bce-ad-zero", {"date":"0044/03/15","time":"12:00:00","zone":"+08:00","ad":0,"orbitSamples":8}),
        ("bce-signed", {"date":"-44-03-15","time":"12:00:00","zone":"+08:00","orbitSamples":8}),
        ("julian-date", {"date":"1500-02-29","time":"06:30:00","zone":"-05:00","orbitSamples":8}),
        ("reform-gap-date", {"date":"1582-10-10","time":"12:00:00","zone":"+00:00","orbitSamples":8}),
        ("python-ignores-options-object", {**base,"options":{"center":"helio","includeMoon":False,"orbitSamples":24,"aspects":[45],"asporb":20}}),
    ]
    cases = []
    for name, data in inputs:
        try:
            out = chart3d.state(center=data.get("center", "geo"), jd_ut=scope["_jd_from_data"](data),
                include_moon=data.get("includeMoon"), orbit_samples=data.get("orbitSamples", chart3d.DEFAULT_ORBIT_SAMPLES),
                asporb=data.get("asporb", chart3d.DEFAULT_ASPECT_ORB), aspect_angles=data.get("aspects"))
        except TypeError as exc:
            if name != "aspect-noniterable": raise
            cases.append({"id":name,"params":data,"expectedError":{"type":type(exc).__name__}})
        else:
            if name == "aspect-noniterable": raise AssertionError("source accepted noniterable aspects")
            cases.append({"id":name,"params":data,"expected":out})
        print(name, flush=True)
    hashes = {str(p.relative_to(root)).replace("\\", "/"): hashlib.sha256(p.read_bytes()).hexdigest() for p in paths}
    output = {"meta":{"source":str(root),"sourceHashes":hashes,"swissephVersion":swisseph.version,
                      "method":"original request-to-JD AST plus imported chart3d.state", "count":len(cases)},"cases":cases}
    args.output.write_text(json.dumps(output,ensure_ascii=False,separators=(",",":")) + "\n",encoding="utf8")
    print("recorded",len(cases),"cases",args.output)

if __name__ == "__main__": main()
