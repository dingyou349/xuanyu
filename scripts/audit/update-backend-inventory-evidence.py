"""Import the reviewed backend mapping into the source-anchored inventory.

This is a static evidence updater, not a test runner or a parity check. Every
mapping remains `identified` until a human reviews the actual run reports.
The original source anchors and any already-verified rows are never changed.

  python -B scripts/audit/update-backend-inventory-evidence.py             # dry run
  python -B scripts/audit/update-backend-inventory-evidence.py --write     # import
  python -B scripts/audit/update-backend-inventory-evidence.py --refresh-hashes --write

The first two commands need the local audit mapping. `--refresh-hashes` works
from the checked-in inventory alone. It refreshes only identified evidence;
verified hashes are checked, never silently rewritten. It does not promote any
status, start services, run tests, modify source files, or write under .data.
"""

import argparse
import copy
import hashlib
import json
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
INVENTORY = ROOT / "docs/verification/reference-backend-inventory.json"
AUDIT = ROOT / ".scratch/backend-technique-completion/remaining-mapping.json"
ANCHORS = ("id", "language", "source", "symbol", "paths", "mapping")
ALLOWED = {"pending", "identified", "in-progress", "verified", "out-of-scope"}
FIELDS = ("engine", "entrypoints", "tests", "reports", "fixtures")
MARKER = "scripts/audit/update-backend-inventory-evidence.py"

# Each tuple names a directly inspected adapter, its actual tests, and reports.
# A report's existence does not turn its claims into this inventory's verdict.
SERVICE = "rust/xuanyu-contract/src/reference_techniques/mod.rs::dispatch"
ROUTER_TESTS = "rust/xuanyu-service/src/reference_techniques_tests.rs"
TAURI = "web/src-tauri/src/lib.rs::universal_backend_rpc"
ROUTES_REPORT = "docs/verification/2026-11-16-backend-reference-routes.md"


def group(symbols, route, engines, tests, reports, notes, fixtures=(), extra_entrypoints=()):
    return {"symbols": symbols, "route": route, "engine": engines, "tests": tests,
            "reports": reports, "notes": notes, "fixtures": fixtures,
            "extra_entrypoints": extra_entrypoints}


GROUPS = [
    group(["CalcController.formula"], "reference/java/calc/formula",
          ["rust/xuanyu-contract/src/reference_catalogues.rs::dispatch"],
          [f"{ROUTER_TESTS}::formula_help_has_the_same_final_envelope_on_both_native_routes",
           "scripts/abi/replay-formula-wasm.mjs"],
          ["docs/verification/2026-11-28-backend-v315-recapture.md"],
          "本地目录保留星阙最终回包的 454 个条目、字段和顺序。",
          ["rust/xuanyu-contract/src/data/reference-catalogues/mxparser-4.4.2-formula.json"]),
    group(["CalcController.calculate"], "reference/java/calc/calculate",
          ["rust/xuanyu-contract/src/reference_techniques/formula.rs::calculate",
           "rust/xuanyu-contract/src/reference_techniques/formula/special.rs",
           "rust/xuanyu-contract/src/reference_techniques/formula/math.rs"],
          [f"{ROUTER_TESTS}::formula_calculation_matches_signed_reference_on_both_routes",
           f"{ROUTER_TESTS}::formula_calculation_matches_reference_runtime_semantics",
           "scripts/audit/reference-formula-oracle.py", "scripts/abi/replay-formula-wasm.mjs",
           "scripts/abi/smoke-browser.mjs"],
          ["docs/verification/2026-11-28-backend-v315-recapture.md"],
          "Windows 后端和 WASM 对同一批星阙签名请求和 JVM 表达式执行严格回放。矩阵外的浮点边界见验收记录。",
          ["rust/xuanyu-contract/test-data/formula-calculate-final.json",
           "rust/xuanyu-contract/test-data/formula-special-function-oracle.json"],
          [f"{SERVICE} endpoint=reference/java/calc/calculate; HTTP POST /api/v1/predict/native"]),
    *[group([f"{owner}.{'prenatalSyzygy' if language == 'java' and action == 'prenatal_syzygy' else action}"], f"astroextra/{language}/{action}",
          [f"rust/xuanyu-contract/src/astroextra_reference_api.rs::calculate_{language}",
           "rust/xuanyu-contract/src/astroextra_reference_api.rs::core"]
          + (["rust/xuanyu-western/src/astroextra_java.rs::project_params"] if language == "java" else []),
          [f"{ROUTER_TESTS}::astroextra_java_and_python_match_final_http_observations",
           "web/tests/tauriBridge-predictive-payload.test.ts"],
          ["docs/verification/2026-11-17-reference-technique-validation.md"],
          "Java 控制器白名单、类型转换和错误信封与 Python 原始对象分入口。完整最终 HTTP 录制与固定目标日期补录分别保留；工作台、PC 和真实 WebView 消费者另行验收。",
          [f"rust/xuanyu-contract/test-data/technique-http-{language}-astroextra.json.gz",
           f"rust/xuanyu-contract/test-data/technique-http-{language}-astroextra-fixed-target.json.gz",
           f"rust/xuanyu-contract/test-data/technique-http-{language}-astroextra-details-fixed-target.json.gz"]
          + (["rust/xuanyu-contract/test-data/backend-full-repair-java-final.json.gz"] if language == "java" else []),
          ["web/src/platform/tauriBridge.ts::WEB_REFERENCE_TECHNIQUE_ENDPOINTS"])
      for language, owner in (("java", "AstroExtraController"), ("python", "AstroExtraSrv"))
      for action in (
          "analysis ashtakoota babylontables barbault bezzafigure chartdetails draconic "
          "eclipsedetail ephemeris greatconj harmonic jaynesprog jayprofection michon "
          "mundanecycles neroman planetcycles planetreturn prenatal_syzygy progressions "
          "relative relocation returns timelords transformchart transitevents zhufang zodiacsystems"
      ).split()],
    *[group([f"PredictSrv.{method}"], f"predict/python/{method}",
          ["rust/xuanyu-contract/src/predictive_reference_api.rs::calculate"],
          ["rust/xuanyu-contract/tests/predictive_reference_api.rs", ROUTER_TESTS,
           "web/src-tauri/src/native_commands.rs::tests::late_reference_endpoints_use_the_registered_native_wrapper",
           "web/tests/tauriBridge-predictive-payload.test.ts"], [],
          "Python 平面接口与 Java 的默认值及结果信封分开；19 条来源请求包含三种技法，领域比较和入口抽样不能代表全部输入。",
          ["rust/xuanyu-contract/test-data/backend-predictive-python-original.json.gz",
           "rust/xuanyu-contract/test-data/backend-predictive-python-boundaries-original.json.gz"],
          ["web/src/platform/tauriBridge.ts::WEB_REFERENCE_TECHNIQUE_ENDPOINTS"])
      for method in ("profection", "solararc", "planetaryarc")],
    *[group([symbol], route,
          [f"rust/xuanyu-contract/src/modern_relative_api.rs::{function}"],
          ["rust/xuanyu-contract/tests/modern_relative_api.rs", ROUTER_TESTS,
           "web/src-tauri/src/native_commands.rs::tests::late_reference_endpoints_use_the_registered_native_wrapper",
           "web/tests/tauriBridge-predictive-payload.test.ts"],
          ["docs/verification/2026-11-16-backend-modern-relative.md"],
          "Java 白名单与类型转换、Python 平铺和根请求口径分入口；完整来源、BCE、空亡模式与运行包构建身份边界见报告。",
          fixtures,
          ["web/src/platform/tauriBridge.ts::WEB_REFERENCE_TECHNIQUE_ENDPOINTS"])
      for symbol, route, function, fixtures in (
          ("ModernChartController.chart", "modern/relative", "calculate_java", [
              "rust/xuanyu-contract/test-data/backend-modern-relative-java-original.json.gz",
              "rust/xuanyu-contract/test-data/backend-modern-relative-java-boundaries-original.json.gz"]),
          ("ModernAstroSrv.relative", "modern/python/relative", "calculate", [
              "rust/xuanyu-contract/test-data/backend-modern-relative-original.json.gz",
              "rust/xuanyu-contract/test-data/backend-modern-relative-scoped-python-original.json.gz",
              "rust/xuanyu-contract/test-data/backend-modern-relative-era-python-original.json.gz",
              "rust/xuanyu-contract/test-data/backend-modern-relative-voc-python-original.json.gz"]),
      )],
    group(["LiuRengController.gods"], "liureng/gods",
          ["rust/xuanyu-contract/src/liureng_gods_reference_api.rs::calculate",
           "rust/xuanyu-contract/src/kinds/a-java-native/liureng-gods.rs::legacy"],
          ["rust/xuanyu-contract/tests/liureng_gods_reference_api.rs",
           "rust/xuanyu-contract/tests/liureng_gods_ke.rs", ROUTER_TESTS,
           "web/src-tauri/src/native_commands.rs::tests::late_reference_endpoints_use_the_registered_native_wrapper",
           "web/tests/tauriBridge-predictive-payload.test.ts"],
          ["docs/verification/2026-11-17-backend-liureng-gods.md"],
          "Java 运行包的 81 条原始样本与 12 条时间算法边界；运行包与来源构建对应关系未确认。",
          ["rust/xuanyu-contract/test-data/backend-liureng-gods-original.json.gz",
           "rust/xuanyu-contract/test-data/backend-liureng-gods-algorithms-original.json.gz"],
          ["web/src/platform/tauriBridge.ts::WEB_REFERENCE_TECHNIQUE_ENDPOINTS"]),
    *[group([symbol], route,
          [f"rust/xuanyu-western/src/calc_coordinates.rs::{function}"],
          ["rust/xuanyu-western/tests/calc_coordinates.rs", ROUTER_TESTS],
          ["docs/verification/2026-11-16-backend-calc-coordinates.md",
           "docs/verification/2026-11-17-backend-calc-python.md", ROUTES_REPORT],
          "Java 默认值与 Python 必填字段、param error 原始对象分入口；与通用公式小工具接口分开。",
          [fixture])
      for symbol, route, function, fixture in (
          ("CalcController.azimuth", "calc/azimuth", "azimuth", "rust/xuanyu-western/test-data/backend-calc-coordinates-original.json"),
          ("CalcController.cotrans", "calc/cotrans", "cotrans", "rust/xuanyu-western/test-data/backend-calc-coordinates-original.json"),
          ("WebCalcSrv.azimuth", "calc/python/azimuth", "azimuth_python", "rust/xuanyu-western/test-data/backend-calc-python-original.json"),
          ("WebCalcSrv.cotrans", "calc/python/cotrans", "cotrans_python", "rust/xuanyu-western/test-data/backend-calc-python-original.json"),
      )],
    group(["ZiWeiController.luck"], "ziwei/luck", ["rust/astrostudycn/src/ziwei_luck.rs::legacy"],
          ["rust/astrostudycn/tests/ziwei_luck.rs", ROUTER_TESTS],
          ["docs/verification/2026-11-16-backend-ziwei-luck.md", ROUTES_REPORT],
          "Java 运行包与源码同版本但尚未独立证明同次构建；细节见报告。",
          ["rust/astrostudycn/test-data/backend-ziwei-luck-original.json"]),
    group(["ZiWeiController.rules"], "ziwei/rules", ["rust/astrostudycn/src/ziwei_rules.rs::rules"],
          ["rust/astrostudycn/tests/ziwei_rules.rs", ROUTER_TESTS],
          ["docs/verification/2026-11-16-backend-reference-texts.md", ROUTES_REPORT],
          "紫微规则完整资料；资源及整理文本的来源边界见报告。",
          ["rust/astrostudycn/test-data/backend-ziwei-rules-original.json"]),
    group(["BaZiBirthController.birth"], "bazi/birth", ["rust/astrostudycn/src/bazi_birth.rs::legacy"],
          ["rust/astrostudycn/tests/backend_bazi_birth.rs", ROUTER_TESTS],
          ["docs/verification/2026-11-16-backend-bazi-birth.md", ROUTES_REPORT],
          "基础八字载荷独立于 /bazi/direct；Java 运行包来源边界见报告。",
          ["rust/astrostudycn/test-data/backend-bazi-birth-original.json.gz"]),
    group(["CommController.inverseBazi"], "common/inversebazi",
          ["rust/xuanyu-bazi/src/inverse_bazi.rs::inverse_bazi"],
          ["rust/xuanyu-bazi/tests/inverse_bazi_original.rs", ROUTER_TESTS],
          ["docs/verification/2026-11-16-backend-inverse-bazi.md", ROUTES_REPORT],
          "四柱反查使用 Java 形态的参数与返回；样本与年份边界见报告。",
          ["rust/xuanyu-bazi/test-data/backend-inverse-bazi-original.json"]),
    group(["PredictSrv.td"], "predict/td", ["rust/xuanyu-western/src/term_direction_api.rs::calculate"],
          ["rust/xuanyu-western/tests/term_direction_api.rs", ROUTER_TESTS,
           "rust/xuanyu-service/src/predictive_protocol_reference_tests.rs"],
          [ROUTES_REPORT, "docs/verification/2026-11-16-backend-pd-parameters.md",
           "docs/verification/2026-11-17-backend-predictive-protocol.md"],
          "独立界推运适配；报告区分入口抽样和领域全量复测状态。",
          ["rust/xuanyu-western/test-data/backend-term-direction-original.json",
           "rust/xuanyu-service/test-data/backend-predictive-protocol-python-original.json.gz",
           "rust/xuanyu-service/test-data/backend-predictive-zodiacal-python-original.json.gz"]),
    *[group([symbol], route,
          [f"rust/xuanyu-western/src/primary_direction_reference_api.rs::{function}"],
          ["rust/xuanyu-western/src/astro_primary_optional_full_validation.rs",
           "rust/xuanyu-service/src/predictive_protocol_reference_tests.rs", ROUTER_TESTS],
          ["docs/verification/2026-11-16-backend-pd-parameters.md",
           "docs/verification/2026-11-17-backend-predictive-protocol.md", ROUTES_REPORT],
          "原平铺协议分 Java/Python 适配；现有 predict/pd 保留工作台嵌套协议，Java 原协议显式命名 predict/java/pd。来源全字段投影与运行包身份边界见报告。",
          [fixture, "rust/xuanyu-western/test-data/backend-pd-parameters-original.json"])
      for symbol, route, function, fixture in (
          ("PredictiveController.pd", "predict/java/pd", "calculate_java", "rust/xuanyu-service/test-data/backend-predictive-protocol-java-original.json.gz"),
          ("PredictSrv.pd", "predict/python/pd", "calculate_python", "rust/xuanyu-service/test-data/backend-predictive-protocol-python-original.json.gz"),
      )],
    *[group([symbol], route,
          [f"rust/xuanyu-contract/src/zodiacal_release_api.rs::{function}"],
          ["rust/xuanyu-contract/tests/zodiacal_release_api.rs",
           "rust/xuanyu-service/src/predictive_protocol_reference_tests.rs", ROUTER_TESTS],
          ["docs/verification/2026-11-16-backend-zodiacal-release.md",
           "docs/verification/2026-11-17-backend-predictive-protocol.md", ROUTES_REPORT],
          "Java Controller 投影与 Python 平面参数分入口；AD、黄道和嵌套参数的完整来源对照范围见报告。",
          [fixture, "rust/xuanyu-contract/test-data/backend-zodiacal-release-original.json.gz"])
      for symbol, route, function, fixture in (
          ("PredictiveController.zr", "predict/zr", "calculate_java", "rust/xuanyu-service/test-data/backend-predictive-protocol-java-original.json.gz"),
          ("PredictSrv.zr", "predict/python/zr", "calculate", "rust/xuanyu-service/test-data/backend-predictive-protocol-python-original.json.gz"),
      )],
    group(["LiuRengController.runyear"], "liureng/runyear",
          ["rust/xuanyu-cnyibu/src/liureng_runyear.rs::compute"],
          ["rust/xuanyu-cnyibu/tests/backend_liureng_runyear.rs", ROUTER_TESTS],
          ["docs/verification/2026-11-16-backend-liureng-runyear.md", ROUTES_REPORT],
          "Java 行年原版结果；运行包构建关系和入口范围见报告。",
          ["rust/xuanyu-cnyibu/test-data/backend-liureng-runyear-original.json"]),
    group(["QizhengMoiraController.moira"], "qizheng/moira",
          ["rust/xuanyu-qizheng/src/qizheng_moira.rs::analyze"],
          ["rust/xuanyu-qizheng/tests/backend-moira-original.rs", ROUTER_TESTS],
          ["docs/verification/2026-11-16-backend-qizheng-moira.md", ROUTES_REPORT],
          "七政 Moira 的输入及原始结果见专项报告。",
          ["rust/xuanyu-qizheng/test-data/backend-moira-original-oracle.json"]),
    group(["QiMenSrv.pan"], "qimen/pan", ["rust/xuanyu-contract/src/qimen_reference_api.rs::calculate"],
          ["rust/xuanyu-contract/tests/qimen_reference_api.rs", ROUTER_TESTS],
          ["docs/verification/2026-11-16-backend-qimen-reference.md", ROUTES_REPORT],
          "参考平面请求与旧 calculate_chart 工作台适配分别记录。",
          ["rust/xuanyu-contract/test-data/backend-qimen-reference-original.json.gz"]),
    *[group([symbol], route,
          [f"rust/xuanyu-western/src/planetarium_state.rs::{function}"],
          ["rust/xuanyu-western/tests/planetarium_state_oracle.rs", ROUTER_TESTS],
          ["docs/verification/2026-11-16-backend-planetarium-state.md",
           "docs/verification/2026-11-17-backend-planetarium-java.md", ROUTES_REPORT],
          "Python 状态与 Java 转发白名单分入口；完整恒星目录、轨迹默认值、运行包身份和资源许可边界见报告。",
          fixtures)
      for symbol, route, function, fixtures in (
          ("PlanetariumController.state", "planetarium/state", "compute_java", [
              "rust/xuanyu-western/test-data/backend-planetarium-state-java-candidate.json",
              "rust/xuanyu-western/test-data/backend-planetarium-state-java-extra-candidate.json"]),
          ("PlanetariumSrv.state", "planetarium/python/state", "compute", [
              "rust/xuanyu-western/test-data/backend-planetarium-state-original-oracle.json"]),
      )],
    group(["Chart3DController.state"], "chart3d/state",
          ["rust/xuanyu-western/src/chart3d_legacy.rs::compute_java"],
          ["rust/xuanyu-western/tests/chart3d_centers_v3132.rs", ROUTER_TESTS],
          ["docs/verification/2026-11-16-backend-chart3d.md", ROUTES_REPORT],
          "Java 运行包样本标为 candidate，尚未证明源码与运行包同次构建。",
          ["rust/xuanyu-western/test-data/backend-chart3d-java-candidate.json",
           "rust/xuanyu-western/test-data/backend-chart3d-infinite-samples-source.json"]),
    group(["Chart3DSrv.state"], "chart3d/python/state",
          ["rust/xuanyu-western/src/chart3d_legacy.rs::compute_python"],
          ["rust/xuanyu-western/tests/chart3d_centers_v3132.rs", ROUTER_TESTS],
          ["docs/verification/2026-11-16-backend-chart3d.md", ROUTES_REPORT],
          "Python 原始请求形态与 Java 适配分开。",
          ["rust/xuanyu-western/test-data/backend-chart3d-source-oracle.json",
           "rust/xuanyu-western/test-data/backend-chart3d-infinite-samples-source.json"]),
    group(["CeTianSrv.texts"], "cetian/texts", ["rust/xuanyu-cnyibu/src/cetian_texts.rs::texts"],
          ["rust/xuanyu-cnyibu/tests/backend_cetian_texts.rs", ROUTER_TESTS],
          ["docs/verification/2026-11-16-backend-reference-texts.md", ROUTES_REPORT],
          "原版典籍文本；整理文本来源及许可边界见报告。",
          ["rust/xuanyu-cnyibu/test-data/backend-cetian-texts-original.json"]),
]

for method in ("profection", "solararc"):
    GROUPS.append(group([f"PredictiveController.{method}"], f"predict/{method}",
        ["rust/xuanyu-contract/src/predictive_reference_api.rs::calculate_java"],
        ["rust/xuanyu-contract/tests/predictive_reference_api.rs", ROUTER_TESTS,
         "web/src-tauri/src/native_commands.rs::tests::java_and_python_protocols_reach_the_registered_native_command"],
        ["docs/verification/2026-11-17-backend-predictive-protocol.md", ROUTES_REPORT],
        "Java 目标日期和时区默认值分别验证，源错误不伪造成 Python 年度数组；安装包构建身份未确认。",
        ["rust/xuanyu-contract/test-data/backend-predictive-java-original.json.gz",
         "rust/xuanyu-contract/test-data/backend-predictive-java-zone-original.json.gz"]))

for symbol, route, function, fixtures in (
    ("GermanyTechController.midpoint", "germany/midpoint", "germany_java_flat", [
        "rust/xuanyu-contract/test-data/backend-germany-java-protocol-candidate.json.gz",
        "rust/xuanyu-contract/test-data/backend-germany-java-errors-candidate.json.gz"]),
    ("GermanyAstroSrv.midpoint", "germany/python/midpoint", "germany_python_flat", [
        "rust/xuanyu-contract/test-data/backend-germany-raw-protocol-original.json",
        "rust/xuanyu-contract/test-data/backend-germany-raw-errors-original.json"]),
):
    GROUPS.append(group([symbol], route,
        [f"rust/xuanyu-contract/src/kinds/c-python-core/germany.rs::{function}"],
        ["rust/xuanyu-contract/src/kinds/c-python-core/germany.rs::tests", ROUTER_TESTS,
         "web/src-tauri/src/native_commands.rs::tests::java_and_python_protocols_reach_the_registered_native_command"],
        ["docs/verification/2026-11-16-backend-germany-sidereal.md", ROUTES_REPORT],
        "Java Controller 白名单与 Python 平面参数分入口，germany_flat 工作台保留嵌套选项；错误对象与项目错误信封的边界分别记录。",
        fixtures))

CATALOGUE = {
    "CommController.baziPithy": "common/pithy", "CommController.naying": "common/naying",
    "GuaController.execute": "gua/desc", "GuaController.meiyi": "gua/meiyi",
    "WangJiSrv.classic": "wangji/classic", "WangJiSrv.xinyi": "wangji/xinyi",
    "GeomancySrv.catalog": "geomancy/catalog",
}
for symbol, route in CATALOGUE.items():
    GROUPS.append(group([symbol], route, ["rust/xuanyu-contract/src/reference_catalogues.rs::dispatch"],
        ["rust/xuanyu-contract/tests/backend_reference_catalogues.rs", ROUTER_TESTS],
        ["docs/verification/2026-11-16-backend-reference-catalogues.md", ROUTES_REPORT],
        "资料独立查询入口；对象顺序、错误信封及资源来源限制见报告。",
        ["rust/xuanyu-contract/test-data/backend-reference-catalogues-original.json.gz"]))

CALENDAR = {
    "JieQiController.year": ("jieqi/year", "java_year"),
    "NongliController.execute": ("nongli/time", "java_nongli"),
    "CalendarController.execute": ("calendar/month", "java_calendar"),
    "JieQiSrv.year": ("jieqi/python/year", "python_year"),
    "JieQiSrv.birth": ("jieqi/birth", "python_birth"),
    "JieQiSrv.nongli": ("jieqi/nongli", "python_nongli"),
}
for symbol, (route, mode) in CALENDAR.items():
    GROUPS.append(group([symbol], route, [f"rust/xuanyu-contract/src/calendar_reference_api.rs::compute ({mode})"],
        ["rust/xuanyu-contract/tests/calendar_reference_api.rs", ROUTER_TESTS],
        ["docs/verification/2026-11-16-backend-calendar-reference.md", ROUTES_REPORT]
        + (["docs/verification/2026-11-17-calendar-final-java.md"] if mode == "java_calendar" else []),
        "Python 与 Java 结果结构不同；Java 运行包与源码构建关系待证。"
        + (" 月历另有全部 24 个原始输入的真实最终回包，批量缓存字段完整比较。" if mode == "java_calendar" else ""),
        ["rust/xuanyu-contract/test-data/calendar-reference-original.json",
         "rust/xuanyu-contract/test-data/calendar-java-reference-candidate.json",
         "rust/xuanyu-contract/test-data/calendar-java-coercions-candidate.json.gz",
         "rust/xuanyu-contract/test-data/calendar-java-coercions-extra-candidate.json.gz",
         "rust/xuanyu-contract/test-data/calendar-java-coercions-unicode-candidate.json.gz"]
        + (["rust/xuanyu-contract/test-data/backend-calendar-final-java.json.gz"] if mode == "java_calendar" else [])))

for symbol, route, function in [
    ("QiZhengElectionSrv.pan", "qizhengelection/pan", "pan"),
    ("QiZhengElectionSrv.eclipses", "qizhengelection/eclipses", "eclipses"),
    ("QiZhengElectionSrv.azimuthsearch", "qizhengelection/azimuthsearch", "azimuth_search"),
]:
    GROUPS.append(group([symbol], route, [f"rust/xuanyu-qizheng/src/qizheng_election_state.rs::{function}"],
        ["rust/xuanyu-qizheng/tests/backend-qizheng-state.rs", ROUTER_TESTS],
        ["docs/verification/2026-11-16-backend-qizheng-state.md", ROUTES_REPORT],
        "参考食相、方位与盘面源口径；采样和错误边界见报告。",
        ["rust/xuanyu-qizheng/test-data/backend-qizheng-state-original-oracle.json"]))
for owner, family, engine, original_fixture, original_test in (
    ("ElectionScanSrv", "electionscan", "rust/xuanyu-western/src/election_scan_engine.rs",
     "web/src-tauri/test-data/electionscan-original-source-oracle.json", "web/src-tauri/src/electionscan_goldens.rs"),
    ("IndiaElectionScanSrv", "indiaelectionscan", "rust/xuanyu-india/src/india_election_scan.rs",
     "rust/xuanyu-india/test-data/india-election-scan-oracle.json", "rust/xuanyu-india/src/india_election_scan.rs::tests"),
    ("QizhengElectionScanSrv", "qizhengelectionscan", "rust/xuanyu-qizheng/src/qizheng_scan_api.rs",
     "rust/xuanyu-qizheng/test-data/backend-qizheng-scan-original.json", "rust/xuanyu-qizheng/src/qizheng_scan_api.rs::tests"),
):
    for name in ("scan", "explain", "conditiontypes"):
        function = "explain_at" if family == "indiaelectionscan" and name == "explain" else name
        GROUPS.append(group([f"{owner}.{name}"], f"reference/python/{family}/{name}",
            [f"{engine}::{function}", "rust/xuanyu-contract/src/reference_techniques/scan_protocol.rs::calculate"],
            [original_test, f"{ROUTER_TESTS}::election_scan_protocols_match_final_http_observations",
             "web/src-tauri/src/native_commands.rs::tests::final_scan_protocols_reach_the_registered_native_wrapper",
             "web/tests/tauriBridge-predictive-payload.test.ts"],
            ["docs/verification/2026-11-17-reference-technique-validation.md"]
            + (["docs/verification/2026-11-16-backend-qizheng-scan.md"] if family == "qizhengelectionscan" else []),
            "九个显式 Python 来源协议保留 ping、非对象输入、历史日期及完整错误信封；741 条真实最终 HTTP 录制精确比较全部字段、数值、区间顺序和采样统计。原能力资料与工作台入口独立保留；来源与运行包构建关联、真实 WebView IPC 另行核对。",
            [original_fixture,
             "rust/xuanyu-contract/test-data/technique-http-python-scans-final.json.gz",
             "rust/xuanyu-contract/test-data/technique-http-python-scans-historical-types.json.gz"],
            ["web/src/platform/tauriBridge.ts::WEB_REFERENCE_TECHNIQUE_ENDPOINTS"]))

for language, owner in (("java", "IndiaChartController"), ("python", "IndiaAstroSrv")):
    for method, engine, original, original_test in (
        ("chart", "india_engine.rs::compute_india_chart", "india-physical-current-source.json.gz",
         "rust/xuanyu-india/tests/india_physical_current_source.rs"),
        ("rectify", "india_rectification_scan.rs::rectify_scan", "india-rectification-full-source-oracle.json",
         "rust/xuanyu-india/src/india_rectification_scan.rs::tests"),
    ):
        GROUPS.append(group([f"{owner}.{method}"], f"reference/{language}/india/{method}",
            [f"rust/xuanyu-india/src/{engine}", "rust/xuanyu-contract/src/reference_techniques/india_protocol.rs::calculate"],
            [original_test,
             f"{ROUTER_TESTS}::india_protocols_match_final_http_observations",
             f"{ROUTER_TESTS}::india_event_boundaries_match_final_http_observations",
             "web/src-tauri/src/native_commands.rs::tests::final_india_protocols_reach_the_registered_native_wrapper",
             "web/tests/tauriBridge-predictive-payload.test.ts", "web/tests/native-india-routing.test.ts",
             "web/tests/vedic-rectification-scan-native.test.tsx", "web/tests/vedic-prashna-unified-native.test.tsx"],
            ["docs/verification/2026-11-17-reference-technique-validation.md"],
            "四个显式印度来源协议分别保留 Java 白名单、类型与完整错误信封，以及 Python 的根参数和 err 值。326 份最终 HTTP 录制严格比较完整字段、数值与数组顺序；仅成功校时的 elapsedMs 按有限非负运行耗时单独验证。旧能力资料保持原字节，当前日出日界、历史事件及事件类型边界均有独立来源。来源与运行包构建关联仍未证明；真实 WebView IPC 另行核对。",
            [f"rust/xuanyu-india/test-data/{original}"] +
            [f"rust/xuanyu-contract/test-data/technique-http-{language}-india-{suffix}.json.gz"
             for suffix in ("final", "stability") + (("events",) if method == "rectify" else ())],
            ["web/src/platform/tauriBridge.ts::WEB_REFERENCE_TECHNIQUE_ENDPOINTS"]))

for language, owner, count, width in (("java", "AcgController", 18, 4), ("python", "AcgSrv", 14, 3)):
    for action in ("acg", "acgpoint", "acgevent"):
        method = "chart" if owner == "AcgController" and action == "acg" else action
        GROUPS.append(group([f"{owner}.{method}"], f"reference/{language}/location/{action}",
            ["rust/xuanyu-western/src/acg_engine.rs::source_request",
             "rust/xuanyu-contract/src/reference_techniques/acg_protocol.rs::calculate"],
            ["rust/xuanyu-service/src/reference_acg_final_tests.rs",
             "web/src-tauri/src/native_commands.rs::tests::final_acg_protocols_and_legacy_consumers_reach_the_registered_native_wrapper",
             "web/tests/tauriBridge-predictive-payload.test.ts",
             "web/tests/acg-layers-v314.test.ts", "web/tests/acg-panel.test.tsx",
             "web/tests/aux-acg-workbench-v313.test.tsx", "web/tests/acg-moment-v313.test.ts"],
            ["docs/verification/2026-11-17-reference-technique-validation.md"],
            "六个显式 ACG 来源协议分别保留 Java 白名单、必填参数与完整错误信封，以及 Python 的原始根参数和 err 值。796 份真实最终 HTTP 录制严格比较完整字段、数值与数组顺序，覆盖几何、点击报告、事件、历史历法和非法输入；旧工作台保留独立外层错误契约。来源与运行包构建关联仍未证明；真实 WebView IPC 另行核对。",
            [f"rust/xuanyu-contract/test-data/technique-http-{language}-acg-part-{part:0{width}}.json.gz"
             for part in range(1, count + 1)]
            + [f"rust/xuanyu-contract/test-data/technique-http-{language}-acg-boundaries.json.gz"],
            ["web/src/platform/tauriBridge.ts::WEB_REFERENCE_TECHNIQUE_ENDPOINTS",
             f"{SERVICE} endpoint=location/{action}; HTTP POST /api/v1/predict/native",
             f"{TAURI} endpoint=location/{action}"]))

# The native workbench keeps its established errors. These twelve named source
# protocols independently preserve the final Python/Java response boundary.
SKY_PROTOCOLS = {
    "JdnController.date": ("java", "jdn/date"),
    "JdnController.num": ("java", "jdn/num"),
    "WebJdnSrv.date": ("python", "jdn/date"),
    "WebJdnSrv.num": ("python", "jdn/num"),
    "GermanyTechController.midpoint": ("java", "germany/midpoint"),
    "GermanyAstroSrv.midpoint": ("python", "germany/midpoint"),
    "ModernChartController.chart": ("java", "modern/relative"),
    "ModernAstroSrv.relative": ("python", "modern/relative"),
    "Chart3DController.state": ("java", "chart3d/state"),
    "Chart3DSrv.state": ("python", "chart3d/state"),
    "PlanetariumController.state": ("java", "planetarium/state"),
    "PlanetariumSrv.state": ("python", "planetarium/state"),
}
for symbol, (language, action) in SKY_PROTOCOLS.items():
    existing = [spec for spec in GROUPS if symbol in spec["symbols"]]
    if not existing:
        assert action.startswith("jdn/"), symbol
        function = "compute_jdn_" + action.rsplit("/", 1)[1] + ("_java" if language == "java" else "")
        spec = group([symbol], f"reference/{language}/{action}",
            [f"rust/xuanyu-bazi/src/calendar_engine.rs::{function}"],
            [ROUTER_TESTS], ["docs/verification/2026-11-17-backend-pc-jdn.md"],
            "JDN 直连来源与 PC 日期操作分开登记。")
        GROUPS.append(spec)
    else:
        assert len(existing) == 1, symbol
        spec = existing[0]
        old_route = spec["route"]
        spec["extra_entrypoints"] = list(spec["extra_entrypoints"]) + [
            f"{SERVICE} endpoint={old_route}; HTTP POST /api/v1/{old_route}",
            f"{TAURI} endpoint={old_route}",
        ]
        spec["route"] = f"reference/{language}/{action}"
    spec["engine"] = ["rust/xuanyu-contract/src/reference_techniques/sky_protocol.rs::calculate"] + list(spec["engine"])
    spec["tests"] = list(spec["tests"]) + [
        f"{ROUTER_TESTS}::sky_and_relative_protocols_match_final_http_observations",
        "web/src-tauri/src/native_commands.rs::tests::final_sky_protocols_preserve_source_errors_through_the_native_wrapper",
        "web/tests/tauriBridge-predictive-payload.test.ts",
    ]
    spec["reports"] = list(spec["reports"]) + ["docs/verification/2026-11-17-reference-technique-validation.md"]
    spec["fixtures"] = list(spec["fixtures"]) + [
        f"rust/xuanyu-contract/test-data/technique-http-{language}-sky-relative.json.gz",
    ] + (["rust/xuanyu-contract/test-data/technique-http-java-sky-relative-required.json.gz"] if language == "java" else [])
    spec["extra_entrypoints"] = list(spec["extra_entrypoints"]) + [
        "web/src/platform/tauriBridge.ts::WEB_REFERENCE_TECHNIQUE_ENDPOINTS",
    ]
    spec["notes"] += " 显式 reference/java|python 来源入口复用计算内核；缺失/null、Java 类型异常与 Python err 值独立于工作台错误契约。295 条同输入最终 HTTP 录制保留原始响应，仅排除天文馆运行耗时；源码与运行包的构建关联仍未证明。"

SPECIAL_PAN = {
    "symbol": "CeTianSrv.pan",
    "engine": ["rust/xuanyu-contract/src/cetian_reference_api.rs::calculate",
               "rust/xuanyu-cnyibu/src/cetian_full_chart.rs::compute",
               "rust/xuanyu-contract/src/cetian_mount.rs::compute"],
    "entrypoints": [
                    f"{SERVICE} endpoint=cetian/pan; HTTP POST /api/v1/cetian/pan",
                    f"{TAURI} endpoint=cetian/pan",
                    "rust/xuanyu-contract/src/predictive_rpc.rs::calculate endpoint=mingother/cetian/ai-mount",
                    "web/src-tauri/src/lib.rs::universal_backend_rpc endpoint=mingother/cetian/ai-mount"],
    "tests": ["rust/xuanyu-contract/tests/cetian_reference_api.rs", ROUTER_TESTS,
              "rust/xuanyu-cnyibu/tests/backend_cetian_classic.rs",
              "rust/xuanyu-cnyibu/tests/backend_cetian_classic_historical.rs",
              "rust/xuanyu-cnyibu/tests/backend_cetian_sxtwl_historical.rs",
              "rust/xuanyu-contract/tests/backend_cetian_classic.rs",
              "rust/xuanyu-contract/tests/backend_cetian_classic_historical.rs",
              "rust/xuanyu-contract/tests/backend_cetian_sxtwl_historical.rs",
              "rust/xuanyu-contract/tests/cetian_mount_reference.rs"],
    "reports": ["docs/verification/2026-11-16-backend-cetian-calendar.md",
                "docs/verification/2026-11-17-backend-cetian-raw-pan.md", ROUTES_REPORT],
    "fixtures": ["rust/xuanyu-contract/test-data/backend-cetian-pan-original.json.gz",
                 "rust/xuanyu-cnyibu/test-data/backend-cetian-classic-original.json",
                 "rust/xuanyu-cnyibu/test-data/backend-cetian-classic-historical-original.json",
                 "rust/xuanyu-cnyibu/test-data/backend-cetian-sxtwl-historical-original.json"],
    "notes": "经典朔望月与修正农历分别计算；历史星历与原版无效月号边界见报告。",
}

# Final eastern protocols are independent of the workbench's input schema.
# Update existing groups in place so an old entry point remains traceable and
# override_table continues rejecting duplicate source mappings.
MANCY_PROTOCOLS = {
    "python": {
        "BeiJiSrv.pan": "beiji/pan", "ChunZiSrv.pan": "chunzi/pan",
        "FenDingJingSrv.pan": "fendjing/pan", "GeomancySrv.reading": "geomancy/reading",
        "JingJueSrv.pan": "jingjue/pan", "JinKouSrv.pan": "jinkou/pan",
        "NanJiSrv.pan": "nanji/pan", "ShaoZiSrv.pan": "shaozi/pan",
        "ShenYiShuSrv.pan": "shenyishu/pan", "TaiXuanSrv.pan": "taixuan/pan",
        "TaiYiSrv.pan": "taiyi/pan", "TieBanSrv.pan": "tieban/pan",
        "WangJiSrv.pan": "wangji/pan", "WuZhaoSrv.pan": "wuzhao/pan",
        "XianQinSrv.pan": "xianqin/pan", "QiZhengKinSrv.pan": "qizhengkin/pan",
        "QiMenSrv.pan": "qimen/pan", "CeTianSrv.pan": "cetian/pan",
        "CeTianSrv.texts": "cetian/texts",
        "QiZhengElectionSrv.pan": "qizhengelection/pan",
        "QiZhengElectionSrv.eclipses": "qizhengelection/eclipses",
        "QiZhengElectionSrv.azimuthsearch": "qizhengelection/azimuthsearch",
    },
    "java": {
        "CommController.inverseBazi": "common/inversebazi",
        "BaZiBirthController.birth": "bazi/birth", "PaiBaZiController.birth": "bazi/direct",
        "ZiWeiController.birth": "ziwei/birth", "ZiWeiController.luck": "ziwei/luck",
        "ZiWeiController.rules": "ziwei/rules", "LiuRengController.gods": "liureng/gods",
        "LiuRengController.runyear": "liureng/runyear", "QizhengMoiraController.moira": "qizheng/moira",
        "CommController.queryGong12": "common/gong12", "CommController.gong12Gods": "common/gong12gods",
    },
}
MANCY_NEW_JAVA_ENGINES = {
    "bazi/direct": "rust/astrostudycn/src/bazi.rs::reference_direct",
    "ziwei/birth": "rust/astrostudycn/src/ziwei.rs::reference_birth",
    "common/gong12": "rust/xuanyu-bazi/src/auxiliary_gong12.rs::gong12_query",
    "common/gong12gods": "rust/xuanyu-bazi/src/auxiliary_gong12.rs::gong12_catalog",
}
for language, protocols in MANCY_PROTOCOLS.items():
    for symbol, action in protocols.items():
        route = f"reference/{language}/{action}"
        if symbol == SPECIAL_PAN["symbol"]:
            spec = SPECIAL_PAN
            spec["entrypoints"] = [
                f"{SERVICE} endpoint={route}; HTTP POST /api/v1/{route}",
                f"{TAURI} endpoint={route}",
            ] + list(spec["entrypoints"])
            spec["entrypoints"].append("web/src/platform/tauriBridge.ts::WEB_REFERENCE_TECHNIQUE_ENDPOINTS")
        else:
            existing = [item for item in GROUPS if symbol in item["symbols"]]
            if existing:
                assert len(existing) == 1 and existing[0]["symbols"] == [symbol], symbol
                spec = existing[0]
                old_route = spec["route"]
                spec["extra_entrypoints"] = list(spec["extra_entrypoints"]) + [
                    f"{SERVICE} endpoint={old_route}; HTTP POST /api/v1/{old_route}",
                    f"{TAURI} endpoint={old_route}",
                ]
                spec["route"] = route
            else:
                engine = (MANCY_NEW_JAVA_ENGINES[action] if language == "java" else
                          "rust/xuanyu-contract/src/mancy_reference_api.rs::calculate")
                spec = group([symbol], route, [engine], [], [], "")
                GROUPS.append(spec)
            spec["extra_entrypoints"] = list(spec["extra_entrypoints"]) + [
                "web/src/platform/tauriBridge.ts::WEB_REFERENCE_TECHNIQUE_ENDPOINTS",
            ]
        spec["engine"] = ["rust/xuanyu-contract/src/reference_techniques/eastern_protocol.rs::calculate"] + list(spec["engine"])
        spec["tests"] = list(spec["tests"]) + [
            f"{ROUTER_TESTS}::mancy_and_eastern_protocols_match_final_http_observations",
            "web/tests/tauriBridge-predictive-payload.test.ts",
        ]
        spec["reports"] = list(spec["reports"]) + ["docs/verification/2026-11-17-reference-technique-validation.md"]
        spec["fixtures"] = list(spec["fixtures"]) + [
            f"rust/xuanyu-contract/test-data/technique-http-{language}-mancy-final.json.gz",
        ]
        if language == "java" and action == "common/gong12":
            spec["fixtures"].append("rust/xuanyu-contract/test-data/technique-http-java-mancy-components.json.gz")
        if language == "python":
            if action.split("/", 1)[0] in {"geomancy", "jingjue", "jinkou", "taixuan", "taiyi", "wuzhao", "qimen"}:
                spec["fixtures"].append("rust/xuanyu-contract/test-data/technique-http-python-mancy-options.json.gz")
            if action == "jingjue/pan":
                spec["fixtures"].append("rust/xuanyu-contract/test-data/technique-http-python-mancy-controlled.json.gz")
            if action in {"wangji/pan", "wuzhao/pan"}:
                spec["fixtures"].append("rust/xuanyu-contract/test-data/technique-http-python-mancy-boundaries.json.gz")
        spec["notes"] += " 33 个显式来源协议保留 Java 必填字段/错误信封和 Python 根参数/类型回显；1226 条确定性最终 HTTP 录制严格比较全部字段，另保留一个随机契约。23 点换日、直时农历与部分四化表独立覆盖；源码与运行包构建关联仍未证明，命令包装不等于真实 WebView IPC。"

XUANSHI_EVENTS = {"events", "event", "map", "persons_graph", "timeline", "facets", "events_meta"}
XUANSHI_CELESTIAL = {"celestial", "celestial_event", "microchronology", "decade_omens", "celestial_term_profile"}
XUANSHI_EDITORIAL = {"figures", "figure", "techniques", "technique", "celestial_terms", "celestial_term",
                    "dynasties", "dynasty", "stories", "story", "channels", "daily"}
XUANSHI_OTHER = {"summary", "search"}
XUANSHI_ALL = XUANSHI_EVENTS | XUANSHI_CELESTIAL | XUANSHI_EDITORIAL | XUANSHI_OTHER

# Additional test-source references for old mappings. These are evidence only:
# their presence does not imply that this checkout ran or passed the tests.
GERMANY_TESTS = ["rust/xuanyu-contract/src/kinds/c-python-core/germany.rs::tests::" + name for name in (
    "germany_current_reference_tnp_tropical_and_sidereal", "germany_current_reference_complete_midpoint_aspects",
    "germany_current_reference_legacy_sidereal_full_response", "germany_current_reference_sidereal_equatorial_midpoints",
    "germany_current_reference_options_complete_responses", "germany_golden",
    "germany_declination_matches_independent_v314_reference", "v313_germany_options_match_reference",
    "v313_coordinate_midpoints_match_reference", "v313_davison_matches_reference")]
ENDPOINT_TEST = "rust/server-rs/tests/endpoint_goldens.rs::endpoint_goldens"
ENRICHMENTS = {
    **{symbol: {"tests": GERMANY_TESTS,
        "fixtures": ["rust/xuanyu-contract/test-data/backend-germany-sidereal-original.json",
                     "rust/xuanyu-contract/test-data/germany-options-v313.json",
                     "rust/xuanyu-contract/test-data/germany-coordinates-v313.json",
                     "rust/xuanyu-contract/test-data/germany-davison-v313.json"],
        "reports": ["docs/verification/2026-11-16-backend-germany-sidereal.md"],
        "note": "当前 Python 来源 41 条是领域输入，旧版完整金标保留；Java 参数与信封和戴维森恒星制不由其自动证明。"}
       for symbol in ("GermanyTechController.midpoint", "GermanyAstroSrv.midpoint")},
    **{symbol: {"tests": ["rust/xuanyu-contract/src/astro_predictive.rs::tests::" + name for name in (
                     "v314_south_pdchart_matches_reference", "v313_pdchart_year_days_matches_reference",
                     "v313_pdchart_time_keys_match_reference")] + [ENDPOINT_TEST],
        "fixtures": ["rust/xuanyu-contract/test-data/primary-south-pdchart-v314.json",
                     "rust/xuanyu-contract/test-data/primary-year-days-chart-v313.json",
                     "rust/xuanyu-contract/test-data/primary-timekeys-chart-v313.json",
                     "rust/server-rs/tests/endpoints/predict-native.json.gz"],
        "reports": [], "note": "v3.14 18 条比较完整结果，历史录制身份未独立证明；v3.13 两组仅比较弧和日期，旧 BFF 入口金标不是当前 Java 原线协议证明。"}
       for symbol in ("PredictiveController.pdchart", "PredictSrv.pdchart")},
    "PredictiveController.profection": {"tests": [
        "rust/xuanyu-contract/src/kinds/c-python-core/profection.rs::tests::profection_golden",
        "rust/xuanyu-service/src/lib.rs::tests::profection_solar_return_boundary_matches_v313_oracle", ENDPOINT_TEST],
        "fixtures": ["rust/xuanyu-service/test-data/profection-boundary-v313.json",
                     "rust/server-rs/tests/endpoints/predict-native.json.gz"], "reports": [],
        "note": "旧 BFF kind 全结果与 17 条入口星体黄经边界分别覆盖；Java 的默认值、空目标和信封不由 Python 录制自动证明。"},
    "PredictiveController.solararc": {"tests": [
        "rust/xuanyu-contract/src/kinds/c-python-core/solararc.rs::tests::solararc_golden",
        "rust/xuanyu-service/src/lib.rs::tests::solar_arc_native_uses_reference_birth_location", ENDPOINT_TEST],
        "fixtures": ["rust/server-rs/tests/endpoints/predict-native.json.gz"], "reports": [],
        "note": "旧 BFF kind 全结果与本机单盘太阳位置断言分别覆盖；Java 的空目标和信封不由 Python 录制自动证明。"},
}


def sha256(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def get_target(relative):
    if not isinstance(relative, str) or not relative:
        raise ValueError(f"invalid evidence path: {relative!r}")
    target = (ROOT / relative).resolve()
    if not target.is_relative_to(ROOT.resolve()) or not target.is_file():
        raise ValueError(f"missing or out-of-workspace evidence: {relative}")
    return target


HASHES = {}


def evidence(reference):
    if not isinstance(reference, str) or not reference:
        raise ValueError(f"invalid audit reference: {reference!r}")
    if reference.startswith("/"):
        # Prior static audit sometimes recorded an HTTP path alone; preserve it
        # as a route reference anchored to its actual service registration file.
        path = "rust/xuanyu-service/src/lib.rs"
    else:
        path = reference.split("::", 1)[0].split(" (", 1)[0]
    target = get_target(path)
    if path not in HASHES:
        HASHES[path] = sha256(target)
    return {"path": path, "sha256": HASHES[path], "reference": reference}


def evidence_list(references):
    result = []
    for reference in references:
        item = evidence(reference)
        if item not in result:
            result.append(item)
    return result


def split_test_references(references):
    # A recorded response is a fixture, not an executed test or test source.
    tests, fixtures = [], []
    for ref in references:
        path = ref.split("::", 1)[0].lower()
        (fixtures if path.endswith((".json", ".json.gz", ".bin")) else tests).append(ref)
    return tests, fixtures


def entrypoints(route):
    return [f"{SERVICE} endpoint={route}; HTTP POST /api/v1/{route}",
            f"{TAURI} endpoint={route}"]


def override_table():
    overrides = {}
    for spec in GROUPS:
        for symbol in spec["symbols"]:
            if symbol in overrides:
                raise ValueError(f"duplicate override: {symbol}")
            overrides[symbol] = {key: spec[key] for key in ("engine", "tests", "reports", "fixtures", "notes")}
            overrides[symbol]["entrypoints"] = entrypoints(spec["route"]) + list(spec["extra_entrypoints"])
    overrides["PlanetariumSrv.index"] = {
        "engine": ["rust/xuanyu-western/src/planetarium_state.rs::compute",
                   "rust/xuanyu-contract/src/reference_techniques/sky_protocol.rs::calculate"],
        "entrypoints": ["rust/xuanyu-service/src/reference_techniques.rs (HTTP POST /api/v1/reference/python/planetarium/)",
                        f"{SERVICE} endpoint=reference/python/planetarium/index; HTTP POST /api/v1/predict/native"],
        "tests": [f"{ROUTER_TESTS}::planetarium_index_preserves_the_mount_and_state_protocol",
                  "scripts/audit/replay-active-techniques.py"],
        "fixtures": ["scripts/audit/manifests/backend-active-release.json"],
        "reports": ["docs/verification/2026-11-28-backend-v315-recapture.md"],
        "notes": "星阙 Python 在 /planetarium 挂载天文馆，index 转发到 state。带尾斜线的计算入口和显式 index 共用天文馆算源，活动发布清单单独登记根入口的原始 HTTP 回包。",
    }
    symbol = SPECIAL_PAN["symbol"]
    if symbol in overrides:
        raise ValueError(f"duplicate override: {symbol}")
    overrides[symbol] = {key: SPECIAL_PAN[key] for key in FIELDS + ("notes",)}
    for method, route, handler in (("pattern", "/bazi/pattern", "query"),
                                   ("update", "/bazi/pattern/update", "update")):
        overrides[f"BaZiPatternController.{method}"] = {
            "engine": ["rust/xuanyu-service/src/reference_techniques/bazi_pattern.rs",
                       "rust/xuanyu-service/migrations/0002_bazi_pattern_records.sql"],
            "entrypoints": [f"rust/xuanyu-service/src/reference_techniques.rs::bazi_pattern::{handler} (HTTP POST /api/v1/reference/java{route})"],
            "tests": ["rust/xuanyu-service/src/reference_bazi_pattern_tests.rs",
                      "scripts/audit/reference-bazi-pattern.py",
                      "scripts/audit/replay-reference-archive-storage.py::isolated_candidate"],
            "reports": ["docs/verification/2026-11-28-backend-v315-recapture.md"],
            "fixtures": ["rust/xuanyu-service/test-data/bazi-pattern-source.json"],
            "notes": "格局查询、权限、排盘写入和重启复读由有序本机 HTTP 回放核对。权限通过本机工具和管理令牌映射。参考端已有资料及 MongoDB 行为另行验收。",
            "replayMode": "stateful-http",
        }
    archive_routes = {
        "UserChartsController.addChart": ("create_archive", "POST /api/v1/archives"),
        "UserChartsController.charts": ("list_archives", "GET /api/v1/archives"),
        "UserChartsController.deleteChart": ("delete_archive", "DELETE /api/v1/archives/{id}"),
        "UserChartsController.saveMemo": ("update_archive", "PATCH /api/v1/archives/{id}"),
        "UserChartsController.updateChart": ("update_archive", "PATCH /api/v1/archives/{id}"),
        "UserDataTransferController.exportData": ("export_backup", "GET /api/v1/backups/export?format=xlsx"),
        "QueryChartController.chart": ("calculate", "POST /api/v1/archives/{id}/calculate"),
    }
    for symbol, (handler, route) in archive_routes.items():
        service = "rust/xuanyu-service/src"
        module = "archive_calculation" if handler == "calculate" else "storage_api"
        engine = {
            "calculate": f"{service}/archive_calculation.rs",
            "export_backup": f"{service}/storage/backup_xlsx.rs::archive_workbook_rows",
        }.get(handler, f"{service}/storage/archives.rs")
        tests = ["scripts/audit/replay-reference-archive-storage.py"]
        fixtures = ["rust/xuanyu-service/test-data/archive-http-source.json"]
        notes = "本地 SQLite 有序 HTTP 回放覆盖档案读写和复算。星阙文件回退的备注与删除差异、MongoDB 和云账号权限单独验收。"
        if handler == "export_backup":
            tests += [f"{service}/storage/backup_xlsx.rs::workbook_rows_follow_reference_name_and_update_order",
                      "scripts/audit/reference-archive-workbook.py", "scripts/audit/reference-archive-name-order.py"]
            fixtures += ["rust/xuanyu-service/test-data/archive-workbook-name-order.json",
                         "rust/xuanyu-service/data/reference/pinyin4j-first-readings.tsv"]
        if handler == "calculate":
            tests.append(f"{service}/reference_techniques_tests.rs::archive_recalculation_matches_starque_over_local_and_portless_transports")
            fixtures.append("rust/xuanyu-contract/test-data/archive-query-final.json.gz")
        overrides[symbol] = {
            "engine": [engine],
            "entrypoints": [f"{service}/{module}.rs::{handler} ({route})"],
            "tests": tests,
            "reports": ["docs/verification/2026-11-28-backend-v315-recapture.md"],
            "fixtures": fixtures,
            "notes": notes,
            "replayMode": "stateful-http",
        }
    clocks = {"time": "/common/time", "timeJson": "/common/tm", "timeDetail": "/common/tmdetail",
              "prevmonth": "/common/prevmonth"}
    clock = "rust/xuanyu-service/src/reference_system_clock.rs"
    for method, route in clocks.items():
        overrides[f"SystemController.{method}"] = {
            "engine": [clock],
            "entrypoints": [f"{clock}::router (HTTP GET and POST {route})"],
            "tests": ["scripts/audit/replay-reference-system-clock.py", "scripts/tests/test_reference_system_clock.py",
                      "scripts/tests/reference-stateful-clock.test.mjs"],
            "reports": ["target/workspace-test-artifacts/backend-source-cases/v315-system-clock.dual.json"],
            "fixtures": ["rust/xuanyu-service/test-data/system-clock-source.json"],
            "notes": "星阙与玄语分别按本机请求时间窗核验完整时钟值、类型和 HTTP 响应。原端录制覆盖 GET、POST、空参数及客户端伪时间。固定回放限本机四个时钟入口。",
            "replayMode": "stateful-http",
        }
    runtime_probes = {
        "HorosaIdentityController.execute": "GET /api/v1/reference/java/horosaIdentity",
        "WebChartSrv.healthz": "GET and POST /api/v1/reference/python/healthz",
        "WebChartSrv.horosaIdentity": "GET and POST /api/v1/reference/python/horosaIdentity",
    }
    for symbol, route in runtime_probes.items():
        probe = "rust/xuanyu-service/src/reference_runtime.rs"
        overrides[symbol] = {
            "engine": [probe],
            "entrypoints": [f"{probe} ({route})"],
            "tests": [f"{probe}::tests", "scripts/audit/reference-runtime-probes.py"],
            "reports": ["docs/verification/2026-11-28-backend-v315-recapture.md"],
            "fixtures": ["rust/xuanyu-service/test-data/runtime-probes-source.json"],
            "notes": "星阙本机探针的 HTTP 状态和完整 JSON 经合成 nonce 实测对照。稳定入口限回环服务，Python 参考预热阶段与玄语连续就绪检测分别记录。",
            "replayMode": "stateful-http",
        }
    for action in sorted(XUANSHI_ALL):
        symbol = f"XuanShiSrv.{action}"
        if action in XUANSHI_EVENTS:
            module, test, report = "queries", "xuanshi_events_oracle.rs", "2026-11-16-backend-xuanshi.md"
        elif action in XUANSHI_CELESTIAL:
            module, test, report = "celestial", "xuanshi_celestial_oracle.rs", "2026-11-16-backend-xuanshi-celestial.md"
        elif action in XUANSHI_EDITORIAL:
            module, test, report = "editorial", "xuanshi_editorial_oracle.rs", "2026-11-16-backend-xuanshi.md"
        else:
            module = "summary" if action == "summary" else "search"
            test, report = "xuanshi_core_oracle.rs", "2026-11-16-backend-xuanshi.md"
        overrides[symbol] = {
            "engine": ["rust/xuanyu-core/src/xuanshi.rs::handle_xuanshi_rpc",
                       f"rust/xuanyu-core/src/xuanshi/{module}.rs"],
            "entrypoints": [f"rust/xuanyu-service/src/xuanshi_api.rs::query POST /api/v1/xuanshi/{action}",
                            f"web/src-tauri/src/lib.rs::universal_backend_rpc endpoint=xuanshi/{action}",
                            f"web/src-tauri/src/native_commands.rs::xuanshi_rpc action={action}"],
            "tests": [f"rust/xuanyu-core/tests/{test}",
                      "rust/xuanyu-service/src/xuanshi_http_tests.rs::all_26_queries_are_reachable_and_match_independent_reference_results"],
            "reports": [f"docs/verification/{report}", "docs/verification/2026-11-16-backend-xuanshi.md"],
            "fixtures": [],
            "notes": "真实只读数据库查询；HTTP/Tauri 与资源部署边界及专项结果见报告。",
        }
    return overrides


def old_audit(row):
    return {"classification": row["status"], "verification": row.get("verification"),
            "engine": row["engine"], "entrypoints": row["entrypoints"],
            "tests": row["tests"], "notes": row.get("notes", "")}


def add_enrichment(impl, spec):
    for key in ("tests", "fixtures", "reports"):
        current = impl.setdefault(key, [])
        existing = {item["reference"] for item in current}
        for ref in spec[key]:
            if ref not in existing:
                current.append(evidence(ref))
                existing.add(ref)
    if spec["note"] not in impl.get("notes", ""):
        impl["notes"] = (impl.get("notes", "").strip() + " " + spec["note"]).strip()
    return impl


def enrich(inventory):
    result = copy.deepcopy(inventory)
    seen = set()
    for row in result["entries"]:
        symbol = row["symbol"]
        if symbol not in ENRICHMENTS:
            continue
        if symbol in seen:
            raise ValueError(f"duplicate enrichment target: {symbol}")
        seen.add(symbol)
        impl = row["implementation"]
        if impl.get("status") != "identified" or impl.get("generatedBy") != MARKER:
            raise ValueError(f"refusing to enrich non-candidate or manually reviewed row: {symbol}")
        add_enrichment(impl, ENRICHMENTS[symbol])
    if seen != set(ENRICHMENTS):
        raise ValueError(f"missing enrichment targets: {set(ENRICHMENTS) - seen}")
    return result


def proposed(audit_row, override):
    prior = old_audit(audit_row)
    status = audit_row["status"]
    if override is not None:
        replay = {"replayMode": override["replayMode"]} if "replayMode" in override else {}
        return {"status": "identified", **replay, **{key: evidence_list(override[key]) for key in FIELDS},
                "notes": override["notes"] + " 此状态只表示已登记候选实现和证据，不表示完整验证通过。",
                "historicalAudit": prior, "evidenceOrigin": "reference-batch-candidate", "generatedBy": MARKER}
    if status == "excluded":
        return {"status": "out-of-scope", "engine": [], "entrypoints": [], "tests": [], "reports": [],
                "fixtures": [], "notes": audit_row["notes"], "historicalAudit": prior, "generatedBy": MARKER}
    static_tests, fixtures = split_test_references(audit_row["tests"])
    has_candidate = bool(audit_row["engine"] or audit_row["entrypoints"] or static_tests)
    state = "identified" if has_candidate else "pending"
    note = audit_row.get("notes", "").strip()
    if status == "client-only":
        note = (note + " 仅发现客户端线索，不代表存在同协议后端或已验证等价。").strip()
    elif status == "partial":
        note = (note + " 原静态审计标为部分映射，尚不可据此声称完整实现。").strip()
    else:
        note = (note + " 静态映射，未据此宣称执行通过或功能完整。").strip()
    result = {"status": state, "engine": evidence_list(audit_row["engine"]),
            "entrypoints": evidence_list(audit_row["entrypoints"]), "tests": evidence_list(static_tests),
            "reports": [], "fixtures": evidence_list(fixtures), "notes": note,
            "historicalAudit": prior, "evidenceOrigin": "prior-static-audit", "generatedBy": MARKER}
    return add_enrichment(result, ENRICHMENTS[symbol]) if symbol in ENRICHMENTS else result


def validate_source_anchors(inventory, audit):
    if inventory.get("schemaVersion") != 1 or audit.get("schemaVersion") != 1:
        raise ValueError("unsupported inventory or audit schema")
    original = inventory.get("entries", [])
    mapped = audit.get("entries", [])
    if len({row["id"] for row in original}) != len(original) or len({row["id"] for row in mapped}) != len(mapped):
        raise ValueError("duplicate source operation identity")
    if {row["id"] for row in original} != {row["id"] for row in mapped}:
        raise ValueError("source inventories differ; review drift before importing")
    indexed = {row["id"]: row for row in mapped}
    for row in original:
        source = indexed[row["id"]]
        for key in ("language", "source", "symbol", "paths"):
            if row[key] != source[key]:
                raise ValueError(f"source anchor {key} drift: {row['id']}")
    return indexed


def check_verified(row):
    impl = row["implementation"]
    for key in ("engine", "entrypoints", "tests", "reports"):
        if not impl.get(key):
            raise ValueError(f"verified entry missing {key}: {row['id']}")
    for key in FIELDS:
        for item in impl.get(key, []):
            if not isinstance(item, dict) or "path" not in item:
                raise ValueError(f"unstructured verified evidence: {row['id']}::{key}")
            if sha256(get_target(item["path"])) != item.get("sha256"):
                raise ValueError(f"verified evidence changed; re-review required: {row['id']}::{key}")


def apply(inventory, audit):
    indexed = validate_source_anchors(inventory, audit)
    result = copy.deepcopy(inventory)
    overrides = override_table()
    symbol_counts = Counter(row["symbol"] for row in result["entries"])
    for symbol in overrides:
        if symbol_counts[symbol] != 1:
            raise ValueError(f"expected a unique source symbol: {symbol} ({symbol_counts[symbol]})")
    for row in result["entries"]:
        current = row["implementation"]
        state = current.get("status")
        if state not in ALLOWED:
            raise ValueError(f"invalid status on {row['id']}: {state}")
        if state == "verified":
            check_verified(row)
            continue
        if state == "in-progress":
            continue
        if state != "pending" and current.get("generatedBy") != MARKER:
            raise ValueError(f"refusing to overwrite manually reviewed implementation: {row['id']}")
        row["implementation"] = proposed(indexed[row["id"]], overrides.get(row["symbol"]))
    if [{k: x[k] for k in ANCHORS} for x in result["entries"]] != [
        {k: x[k] for k in ANCHORS} for x in inventory["entries"]
    ]:
        raise ValueError("source anchors changed during evidence import")
    result["notice"] = ("Static source inventory and evidence references. identified means an implementation "
        "or client-side lead has been located; it does not mean source parity or runtime tests passed. "
        "verified requires independently reviewed actual test reports and matching evidence hashes.")
    return result


def refresh(inventory):
    result = copy.deepcopy(inventory)
    for row in result["entries"]:
        impl = row["implementation"]
        state = impl.get("status")
        if state not in ALLOWED:
            raise ValueError(f"invalid status on {row['id']}: {state}")
        if state == "verified":
            check_verified(row)
        for key in FIELDS:
            for item in impl.get(key, []):
                if not isinstance(item, dict) or "path" not in item:
                    raise ValueError(f"unstructured evidence {row['id']}::{key}")
                actual = sha256(get_target(item["path"]))
                if state == "verified" and actual != item.get("sha256"):
                    raise ValueError(f"verified evidence changed; re-review instead of refreshing: {row['id']}::{key}")
                if state == "identified":
                    item["sha256"] = actual
    return result


def summary(inventory):
    rows = inventory["entries"]
    identified = [row for row in rows if row["implementation"]["status"] == "identified"]
    candidates = [row for row in identified if row["implementation"].get("evidenceOrigin") == "reference-batch-candidate"]
    no_entry = [row["symbol"] for row in identified if not row["implementation"].get("entrypoints")]
    no_test = [row["symbol"] for row in identified if not row["implementation"].get("tests")]
    no_report = [row["symbol"] for row in identified if not row["implementation"].get("reports")]
    client_only = [row["symbol"] for row in identified
                   if row["implementation"].get("historicalAudit", {}).get("classification") == "client-only"
                   and row["implementation"].get("evidenceOrigin") == "prior-static-audit"]
    partial_rows = [row for row in rows if row["implementation"].get("status") not in ("verified", "out-of-scope")
                    and row["implementation"].get("historicalAudit", {}).get("classification") == "partial"]
    old_partial = [row["symbol"] for row in partial_rows]
    partial_without_candidate = [row["symbol"] for row in partial_rows
                                 if row["implementation"].get("evidenceOrigin") != "reference-batch-candidate"]
    return {"entries": len(rows), "status": dict(sorted(Counter(row["implementation"]["status"] for row in rows).items())),
            "referenceBatchCandidates": len(candidates), "candidateSymbols": [r["symbol"] for r in candidates],
            "identifiedWithoutEntrypoint": no_entry, "identifiedWithoutTestSource": no_test,
            "identifiedWithoutReport": no_report, "priorClientOnlyStillUnresolved": client_only,
            "priorPartialStillUnresolved": old_partial,
            "priorPartialWithoutBatchCandidate": partial_without_candidate,
            "pending": [row["symbol"] for row in rows if row["implementation"]["status"] == "pending"]}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--inventory", type=Path, default=INVENTORY)
    parser.add_argument("--mapping", type=Path, default=AUDIT)
    parser.add_argument("--write", action="store_true", help="write the resulting inventory; otherwise dry-run")
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument("--refresh-hashes", action="store_true", help="refresh identified hashes from current files; do not import mapping")
    modes.add_argument("--enrich-only", action="store_true", help="add six reviewed test-source mappings; preserve existing evidence hashes")
    args = parser.parse_args()
    target = args.inventory.resolve()
    if not target.is_relative_to(ROOT.resolve()) or not target.is_file():
        raise ValueError("inventory must be an existing file inside this repository")
    inventory = json.loads(target.read_text(encoding="utf-8"))
    before = [{k: row[k] for k in ANCHORS} for row in inventory["entries"]]
    result = refresh(inventory) if args.refresh_hashes else enrich(inventory) if args.enrich_only else apply(
        inventory, json.loads(args.mapping.read_text(encoding="utf-8")))
    if before != [{k: row[k] for k in ANCHORS} for row in result["entries"]]:
        raise ValueError("source anchors changed")
    if args.write:
        # One targeted output file, no directory creation and no temporary copy.
        target.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"written": args.write, "mode": "refresh" if args.refresh_hashes else "enrich" if args.enrich_only else "import",
                      "inventory": str(target), **summary(result)}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
