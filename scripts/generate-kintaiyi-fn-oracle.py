#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""kintaiyi 函数/方法 oracle：以 60 个 taiyi golden 请求的 (y,m,d,h,mi,style,tn,sex)
为输入，逐一记录原版 config.* / Taiyi.* 的输出 → rust/kintaiyi/tests/fn_oracle.json.gz。

用法（仓库根目录）：python scripts/generate-kintaiyi-fn-oracle.py
仅限离线开发；Rust 端 fn_oracle.rs 按名对照，未移植项记 skipped。
"""
import gzip
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, ".."))
CORE = os.path.join(
    ROOT,
    ".runtime/core/90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30/project",
)
sys.path.insert(0, os.path.join(CORE, "../python/Lib/site-packages"))
sys.path.insert(0, os.path.join(CORE, "vendor/kintaiyi/src"))
sys.path.insert(0, CORE)

from kintaiyi.kintaiyi import Taiyi  # noqa: E402
from kintaiyi import config, jieqi  # noqa: E402

CONFIG_FN_ARGS = {
    "gendatetime": lambda y, m, d, h, mi: (y, m, d, h, mi),
    "gangzhi": lambda y, m, d, h, mi: (y, m, d, h, mi),
    "lunar_date_d": lambda y, m, d, h, mi: (y, m, d),
    "kingyear": lambda y, m, d, h, mi: (config.lunar_date_d(y, m, d).get("年"),),
    "yangjiu": lambda y, m, d, h, mi: (y, m, d),
    "baliu": lambda y, m, d, h, mi: (y, m, d),
    "wufu_year": lambda y, m, d, h, mi: (config.lunar_date_d(y, m, d).get("年"),),
    "bigyo_year": lambda y, m, d, h, mi: (config.lunar_date_d(y, m, d).get("年"),),
    "smyo_year": lambda y, m, d, h, mi: (config.lunar_date_d(y, m, d).get("年"),),
    "starhouse": lambda y, m, d, h, mi: (y, m, d, h, mi),
    "gpan": lambda y, m, d, h, mi: (y, m, d, h, mi),
    "lijin": lambda y, m, d, h, mi: (y, m, d, h, mi),
    "lion": lambda y, m, d, h, mi: (y, m, d, h, mi),
}
JIEQI_FN_ARGS = {
    "jq": lambda y, m, d, h, mi: (y, m, d, h, mi),
    "jq_count_days": lambda y, m, d, h, mi: (y, m, d, h, mi),
    "distancejq": lambda y, m, d, h, mi: (y, m, d, h, mi, jieqi.jq(y, m, d, h, mi)),
}

METHODS_STYLE_TN = [
    "jigod", "taishui", "hegod", "skyeyes", "skyeyes_des", "accnum", "kook",
    "get_five_yuan_kook", "getepoch", "getyuan", "jiyuan", "ty", "ty_gong",
    "twenty_eightstar", "sf", "sf_num", "se", "shensha",
    "home_cal", "home_general", "home_vgen", "away_cal", "away_general",
    "away_vgen", "set_cal", "set_general", "set_vgen", "sixteen_gong",
    "sixteen_gong1", "sixteen_gong11", "sixteen_gong3", "sixteen_gong2", "kingbase", "officerbase", "pplbase", "fgd", "skyyi",
    "earthyi", "zhifu", "flyfu", "flyfu1", "tianzi_go", "gudan",
    "ming_kingbase", "ming_officerbase", "ming_pplbase", "ming_wufu",
    "wufu_gb", "ming_tiany", "ming_earthy", "ming_zhifu", "flybird_wl",
    "tui_danger", "ty_gong_dist", "threedoors", "fivegenerals", "wc_n_sj",
    "geteightdoors", "geteightdoors_text", "geteightdoors_text2", "pan",
    "souqi_num", "life_start_gua", "year_gua", "month_gua", "day_gua",
    "hour_gua", "minute_gua", "gen_gong", "stars_descriptions",
    "stars_descriptions_text", "sixteen_gong_grades",
]
METHODS_SEX = [
    "gongs_discription", "gongs_discription_list" "gongs_discription_text",
    "twostar_disc", "taiyi_life", "yangjiu_xingxian", "bailiu_xingxian",
    "gen_life_gong", "gen_life_gong_list",
]
NOARG = ["lr", "taiyi_life_accum", "three_cai_num", "year_chin"]
ACC_STYLE_TN = [0, 1, 2, 3, 4]


def safe(value):
    if isinstance(value, dict):
        return {str(k): safe(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [safe(v) for v in value]
    if isinstance(value, (str, int, float, bool)) or value is None:
        return value
    return repr(value)


def run_fn(fn, *args):
    try:
        return {"ok": safe(fn(*args))}
    except Exception as exc:  # noqa: BLE001 - oracle 记录异常亦合法
        return {"err": f"{type(exc).__name__}: {exc}"}


def main():
    goldens = json.load(
        gzip.open(
            os.path.join(ROOT, "rust/server-rs/tests/goldens/taiyi.json.gz"),
            "rt",
            encoding="utf-8",
        )
    )["cases"]

    out = {}
    for case in goldens:
        cid = case["id"]
        params = case["request"]["params"]
        date = params["date"]
        time_ = params["time"]
        y, m, d = [int(x) for x in date.split("-")]
        parts = time_.split(":")
        h = int(parts[0])
        mi = int(parts[1]) if len(parts) > 1 else 0
        opts = params.get("options", {})
        style = int(opts.get("style", 3))
        tn = int(opts.get("tn", 0))
        sex = params.get("gender", "male")

        entry = {"config": {}, "jieqi": {}, "methods": {}}
        for name, argf in CONFIG_FN_ARGS.items():
            entry["config"][name] = run_fn(getattr(config, name), *argf(y, m, d, h, mi))
        for name, argf in JIEQI_FN_ARGS.items():
            entry["jieqi"][name] = run_fn(getattr(jieqi, name), *argf(y, m, d, h, mi))

        ty = Taiyi(y, m, d, h, mi)
        for name in METHODS_STYLE_TN:
            method = getattr(ty, name, None)
            if method is None:
                continue
            per = {}
            for st in ACC_STYLE_TN:
                for t in range(4):
                    per[f"{st},{t}"] = run_fn(method, st, t)
            entry["methods"][name] = per
        for name in METHODS_SEX:
            method = getattr(ty, name, None)
            if method is None:
                continue
            entry["methods"][name] = run_fn(method, "男" if sex == "male" else "女")
        for name in NOARG:
            method = getattr(ty, name, None)
            if method is None:
                continue
            entry["methods"][name] = run_fn(method)
        out[cid] = entry
        print(cid, "done")

    dst = os.path.join(ROOT, "rust/kintaiyi/tests/fn_oracle.json.gz")
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    with gzip.open(dst, "wt", encoding="utf-8") as fh:
        json.dump(out, fh, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    print("wrote", dst)


if __name__ == "__main__":
    main()
