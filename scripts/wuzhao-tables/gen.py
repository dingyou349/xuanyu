# -*- coding: utf-8 -*-
"""把旧核心 wuzhao 三个文本层模块的纯数据表机械导出为 JSON。

用法（仓库根）：
    python scripts/wuzhao-tables/gen.py

输出：`rust/kinwuzhao/data/tables.json`

编码约定（与 `rust/kinwuzhao/src/tables.rs` 对应）：
- dict       -> JSON object；键为 tuple 时按 `\\u0001` 连接（如 ('兄弟','子孙') -> "兄弟\\u0001子孙"）
- list/tuple -> JSON array
- str/int/float/bool/None -> 原值
只导出模块级**非可调用**对象，函数/类全部跳过。
"""
import json
import os
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SEP = "\u0001"


def find_core():
    base = os.path.join(ROOT, ".runtime", "core")
    for name in os.listdir(base):
        p = os.path.join(base, name, "project", "astropy", "websrv", "wuzhao_classics.py")
        if os.path.isfile(p):
            return os.path.join(base, name, "project")
    raise SystemExit("core not found")


CORE = find_core()


def key_text(k):
    if isinstance(k, (list, tuple)):
        return SEP.join(str(x) for x in k)
    return str(k)


def enc(v):
    if isinstance(v, dict):
        return {key_text(k): enc(val) for k, val in v.items()}
    if isinstance(v, (list, tuple)):
        return [enc(x) for x in v]
    if isinstance(v, (str, int, float, bool)) or v is None:
        return v
    return str(v)


def dump_module(mod):
    out = {}
    for name in dir(mod):
        if name.startswith("__"):
            continue
        val = getattr(mod, name)
        if callable(val) or type(val).__name__ == "module":
            continue
        out[name] = enc(val)
    return out


def main():
    # 旧核心是 `astropy.websrv` 包，`wuzhao_classics` 里有 `from . import wuzhao_duanci`。
    # 直接 import 包会触发 websrv/__init__.py 的 cherrypy 依赖，故用合成包按文件路径加载。
    import importlib.util
    import types

    websrv = os.path.join(CORE, "astropy", "websrv")
    pkg = types.ModuleType("wztables")
    pkg.__path__ = [websrv]  # type: ignore[attr-defined]
    sys.modules["wztables"] = pkg
    mods = {}
    for name in ("wuzhao_duanci", "wuzhao_classics", "wuzhao_leizhan"):
        spec = importlib.util.spec_from_file_location(
            "wztables." + name, os.path.join(websrv, name + ".py"))
        m = importlib.util.module_from_spec(spec)
        sys.modules["wztables." + name] = m
        spec.loader.exec_module(m)
        mods[name] = m

    data = {
        "_source": "astropy/websrv/{wuzhao_classics,wuzhao_duanci,wuzhao_leizhan}.py",
        "classics": dump_module(mods["wuzhao_classics"]),
        "duanci": dump_module(mods["wuzhao_duanci"]),
        "leizhan": dump_module(mods["wuzhao_leizhan"]),
    }
    dst = os.path.join(ROOT, "rust", "kinwuzhao", "data", "tables.json")
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    with open(dst, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"), sort_keys=False)
    print("wrote", dst, os.path.getsize(dst))
    for key in ("classics", "duanci", "leizhan"):
        print(key, len(data[key]))


if __name__ == "__main__":
    main()
