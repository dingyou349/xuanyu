#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""万化仙禽（xianqin）契约移植所需的参考数据 → Rust 内联表片段。

来源（Python 旧核心）：
  .runtime/core/90269b7e…/project/vendor/kinastro/astro/chinstar/
    - chinstar.py（HOSTS / QIN_NAMES / QIN_ELEMENT / PALACE_NAMES / BRANCHES /
      SAN_YUAN_TABLE / PAIRING_TABLE / MONTH_STAR_START / SEASON_QIN /
      PERSONALITY_DICT / ZHENG_XIANG_DICT / NOBLE_DESC / POOR_DESC / SWALLOW_RULES /
      BRANCH_ELEMENT / 五行生克映射 / 大限常量 / 孤辰寡宿表）
    - gui_jian_ge.json / xiangtai_fu.json

产出（写入 TEMP 目录，由人工贴入宿主文件；只做机械搬运）：
  - chinstar_consts_table.rs → static CHINSTAR_CONSTS_JSON + 两个 JSON 字面量

用法：
  <bundled python> scripts/kin-contract-tables/gen-chinstar-tables.py
注意：chinstar.py 顶层 `import streamlit`，故本脚本先注入同语义桩（只影响本次提取）。
"""
import json
import os
import sys
import types

CORE = (
    r"C:\Users\mi\Desktop\Horosa\horosa-mobile\.runtime\core"
    r"\90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30"
)
PKG = os.path.join(CORE, "project", "vendor", "kinastro")
OUT = os.environ.get("CHINSTAR_OUT") or os.path.join(os.environ["TEMP"], "kinport")


def esc(text: str) -> str:
    return (
        text.replace("\\", "\\\\")
        .replace('"', '\\"')
        .replace("\r", "")
        .replace("\n", "\\n")
        .replace("\t", "\\t")
    )


def stub_streamlit() -> None:
    """同 kinastro_common._ensure_streamlit_stub()：cache_data 透传 + 具名属性 no-op。"""
    try:
        import streamlit  # noqa: F401
        return
    except ImportError:
        pass

    def _cache_data(*args, **kwargs):
        if args and callable(args[0]) and not kwargs:
            return args[0]

        def _wrap(fn):
            return fn

        return _wrap

    class _Stub(types.ModuleType):
        def __getattr__(self, name):
            if name.startswith("__") and name.endswith("__"):
                raise AttributeError(name)

            def _noop(*_a, **_k):
                return None

            return _noop

    stub = _Stub("streamlit")
    stub.cache_data = _cache_data
    stub.cache_resource = _cache_data
    components = _Stub("streamlit.components")
    v1 = _Stub("streamlit.components.v1")
    stub.components = components
    components.v1 = v1
    sys.modules["streamlit"] = stub
    sys.modules["streamlit.components"] = components
    sys.modules["streamlit.components.v1"] = v1


def main() -> None:
    sys.path.insert(0, PKG)
    stub_streamlit()
    from astro.chinstar import chinstar as cs  # noqa: E402

    consts = {
        "HOSTS": cs.HOSTS,
        "QIN_NAMES": cs.QIN_NAMES,
        "QIN_ELEMENT": cs.QIN_ELEMENT,
        "PALACE_NAMES": cs.PALACE_NAMES,
        "BRANCHES": cs.BRANCHES,
        "SAN_YUAN_TABLE": cs.SAN_YUAN_TABLE,
        "PAIRING_TABLE": cs.PAIRING_TABLE,
        "MONTH_STAR_START": {str(k): v for k, v in cs.MONTH_STAR_START.items()},
        "SEASON_QIN": cs.SEASON_QIN,
        "PERSONALITY_DICT": cs.PERSONALITY_DICT,
        "ZHENG_XIANG_DICT": cs.ZHENG_XIANG_DICT,
        "NOBLE_DESC": cs.NOBLE_DESC,
        "POOR_DESC": cs.POOR_DESC,
        "SWALLOW_RULES": cs.SWALLOW_RULES,
        "BRANCH_ELEMENT": {str(k): v for k, v in cs.BRANCH_ELEMENT.items()},
        "SHENG_MAP": cs._SHENG_MAP,
        "KE_MAP": cs._KE_MAP,
        "SHENG_WO_MAP": cs._SHENG_WO_MAP,
        "KE_WO_MAP": cs._KE_WO_MAP,
        "QIN_YAO_START_AGE": cs.WanHuaXianQin._QIN_YAO_START_AGE,
        "WUHU_YIN": cs.WanHuaXianQin._WUHU_YIN,
        "STEMS": cs.WanHuaXianQin._STEMS,
        "YANG_STEMS": list(cs.WanHuaXianQin._YANG_STEMS),
        "GUCHEN_GUASU": {k: list(v) for k, v in cs.WanHuaXianQin._GUCHEN_GUASU.items()},
    }
    payload = json.dumps(consts, ensure_ascii=False, separators=(",", ":"))
    gui = json.dumps(cs._get_gui_jian_ge(), ensure_ascii=False, separators=(",", ":"))
    xiang = json.dumps(cs._get_xiangtai_fu(), ensure_ascii=False, separators=(",", ":"))

    body = (
        "// ─── 万化仙禽常量与文献表（机械提取，勿手改）────────────────────────────\n"
        "// 来源：.runtime/core/90269b7e…/project/vendor/kinastro/astro/chinstar/{\n"
        "//   chinstar.py, gui_jian_ge.json, xiangtai_fu.json}\n"
        "// 生成：<bundled python> scripts/kin-contract-tables/gen-chinstar-tables.py\n"
        "//       （脚本先注入 streamlit 桩：chinstar.py 顶层 `import streamlit`，仅用于 UI 缓存装饰器。）\n"
        f"// CHINSTAR_CONSTS_JSON：{len(consts)} 组常量；GUI_JIAN_GE_JSON / XIANGTAI_FU_JSON 为文献表。\n"
        f"static CHINSTAR_CONSTS_JSON: &str = \"{esc(payload)}\";\n"
        f"static GUI_JIAN_GE_JSON: &str = \"{esc(gui)}\";\n"
        f"static XIANGTAI_FU_JSON: &str = \"{esc(xiang)}\";\n"
    )
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, "chinstar_consts_table.rs")
    with open(path, "w", encoding="utf-8", newline="\n") as handle:
        handle.write(body)
    print("chinstar_consts_table.rs", os.path.getsize(path))


if __name__ == "__main__":
    main()
