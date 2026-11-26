"""Collect independent Cetian variants by executing the unmodified reference service in-process.

Run with the reference runtime Python, without starting or contacting a service.
The script writes only this workspace's golden fixture.
"""
import json
import sys
from pathlib import Path
from types import SimpleNamespace

ROOT = Path(__file__).resolve().parents[2]
REFERENCE = Path(r"C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c")
sys.dont_write_bytecode = True
sys.path.insert(0, str(REFERENCE / "astropy"))
sys.path.insert(0, str(REFERENCE / "flatlib-ctrad2"))
from websrv import webcetiansrv as source

source.enable_crossdomain = lambda: None
base = dict(date="1988-04-30", time="10:15:00", zone="+08:00", latitude=31.2, longitude=121.5,
            gender="female", method="book", liunianYear=2026)
cases = [
    dict(base, palaceNameMode="monk", pos="福州", showLiunian=0, showZaYao=0, showShensha=0,
         showDuanjue=0, showXiu=0, showBianyao=0, showBrightness=0, showSolarTerm=0),
    dict(base, date="1996-10-25", time="23:59:37", gender="male", liunianYear=2032,
         palaceNameMode="monk", showLiunian=0, showZaYao=1, showDuanjue=1),
    dict(base, date="2008-01-01", time="12:30:00", latitude=30, longitude=120, method="kentang",
         showWuXingJu=0, showSihua=0, showFlying=0, showBrightness=0, showSolarTerm=0),
    dict(base, date="1990-05-18", time="10:00:00", method="kentang", starOrder="forward"),
    dict(base, date="1976-08-16", time="02:22:00", method="kentang", starOrder="reverse"),
    dict(base, date="2000-02-05", time="01:01:00", showXiu=0, tianluoMode="zhongtian",
         liunianQishaMode="suishu", showLiunian=1, showShensha=0),
]
results = []
for params in cases:
    request = {**params, "gender": "0" if params["gender"] == "female" else "1"}
    source.cherrypy = SimpleNamespace(request=SimpleNamespace(method="POST", json=request))
    result = json.loads(source.CeTianSrv().pan())
    if result["ResultCode"] != 0:
        raise RuntimeError(result)
    results.append({"params": params, "expected": result["Result"]})
target = ROOT / "rust/horosa-cnyibu/test-data/ai-cetian-source-variants-v3132.json"
target.write_text(json.dumps({"source": "unmodified websrv/webcetiansrv.py, executed in-process", "cases": results},
                             ensure_ascii=False, indent=2), encoding="utf-8")
rules = {
    "stars": source.json_safe(source.CETIAN_18_FLYING_STARS),
    "starAttributes": source.json_safe(source.CETIAN_STAR_ATTRIBUTES),
    "mainStars": source.json_safe(source.CETIAN_MAIN_STAR_NAMES),
    "auxStars": source.json_safe(source.CETIAN_AUX_STAR_NAMES),
    "sihuaTable": source.json_safe(source.CETIAN_SIHUA_TABLE),
    "flyingRules": source.json_safe(source.CETIAN_FLYING_RULES),
    "patterns": source.json_safe(source.CETIAN_PATTERNS),
}
(ROOT / "rust/horosa-contract/src/cetian_display_constants.json").write_text(
    json.dumps(rules, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print(f"Wrote {len(results)} independent reference variants to {target}")
