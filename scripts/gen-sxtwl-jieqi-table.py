# -*- coding: utf-8 -*-
"""生成 sxtwl（寿星天文历）节气时刻表，供 Rust 侧复刻 Python 参考实现的分钟级交节口径。

为什么需要这张表
----------------
参考工程的奇门/太乙等 kind 的「当前节气」来自 sxtwl（vendor/kinqimen/jieqi.py 的
_jieqi_instant / jq()，以及 :506-560 的年月柱修正块），而本仓 Rust 节气链走 Swiss 星历，
两者对同一节气相差 14-16 秒：
  2024 立春  sxtwl 16:26:53 / Swiss 16:27:07
参考实现把 sxtwl 时刻丢秒成 HH:MM（jieqi.py:158-166:
`datetime(t.Y,t.M,t.D)+timedelta(hours=int(t.h), minutes=round(t.m))`），于是「16:26:53」
这一档在参考里等价 16:26:00，请求 16:26:xx 判为立春；本仓 Swiss 口径要等到 16:27:07。
这不是取整规则能救的差异，只能复刻参考的数据源（Lead 批准的「方案 A」）。

输出格式（rust/horosa-bazi/data/sxtwl-jieqi.bin，全部小端）
----------------------------------------------------------
  magic   4s  b"SXTJ"
  ver     H   1
  base    H   基准年 1800
  years   H   覆盖年数 600（1800..=2399）
  随后每年 24 条，顺序见 ORDER（0=小寒 … 11=夏至 … 23=冬至）：
    day     I   距 1800-01-01 的 JDN 差
    minute  H   当日分钟数 0..1439（已按参考语义丢秒）

生成命令（必须用 .runtime 内置 python，sxtwl 只装在那个环境）：
  .runtime/core/90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30/python/python.exe \
      scripts/gen-sxtwl-jieqi-table.py
脚本会打印：sxtwl 模块文件路径与其 sha256、表字节数与 sha256、未丢秒版本（含秒）
的 seconds_sha256 以及 24 气各自的秒值 sha256 —— 后者用于将来核验「口径没被偷换」。
"""
import hashlib
import struct
import sys
from pathlib import Path

import sxtwl

# 覆盖范围 1900..2399。**下界不是随手取的**：sxtwl 的 getJieQiByYear(y) 会把「跨年尾巴」
# （次年 小寒/大寒/立春）一并返回，而 1900 年之前它与下一年的头部自相矛盾，例：
#   1806 的尾巴给 立春 1807-02-04 00:14:33，
#   1807 的头部给 立春 1807-02-05 00:14:33（整数日差 1 天）。
# 参考实现的 jq() 是逐日回扫真实日期，不会遇到这个自相矛盾；我们按年取表就必须避开。
# 实测 1900..2400 跨年边界无一处矛盾（scripts 内可复跑同一段比较）。
BASE_YEAR = 1900
END_YEAR = 2399
# horosa-bazi::traditional_solar_terms 的 24 气顺序（0=小寒 … 11=夏至 … 23=冬至）
ORDER = ["小寒", "大寒", "立春", "雨水", "驚蟄", "春分", "清明", "穀雨",
         "立夏", "小滿", "芒種", "夏至", "小暑", "大暑", "立秋", "處暑",
         "白露", "秋分", "寒露", "霜降", "立冬", "小雪", "大雪", "冬至"]
# sxtwl.getJieQiByYear() 的 jqIndex → 名称（0=冬至，依次小寒/大寒/立春…）
SXTWL_NAMES = ["冬至", "小寒", "大寒", "立春", "雨水", "驚蟄", "春分", "清明", "穀雨",
               "立夏", "小滿", "芒種", "夏至", "小暑", "大暑", "立秋", "處暑",
               "白露", "秋分", "寒露", "霜降", "立冬", "小雪", "大雪"]


def jdn_of(y, m, d):
    a = (14 - m) // 12
    yy = y + 4800 - a
    mm = m + 12 * a - 3
    return d + (153 * mm + 2) // 5 + 365 * yy + yy // 4 - yy // 100 + yy // 400 - 32045


def main():
    root = Path(__file__).resolve().parent.parent
    out_dir = root / "rust" / "horosa-bazi" / "data"
    out_dir.mkdir(parents=True, exist_ok=True)
    base_jdn = jdn_of(BASE_YEAR, 1, 1)
    table = {y: [None] * 24 for y in range(BASE_YEAR, END_YEAR + 1)}
    second = {y: [None] * 24 for y in range(BASE_YEAR, END_YEAR + 1)}
    seen = 0
    # 从 BASE_YEAR-1 起：首年的 小寒/大寒 只出现在上一年的「跨年尾巴」里
    for probe_year in range(BASE_YEAR - 1, END_YEAR + 2):
        for term in sxtwl.getJieQiByYear(probe_year):
            name = SXTWL_NAMES[term.jqIndex]
            dd = sxtwl.JD2DD(term.jd)
            y, m, d = int(dd.Y), int(dd.M), int(dd.D)
            if not (BASE_YEAR <= y <= END_YEAR):
                continue
            minute = int(dd.h) * 60 + int(round(dd.m))          # 参考语义：丢秒
            second_of_day = minute * 60 + int(round(dd.s))      # 仅用于秒值指纹
            pos = ORDER.index(name)
            slot = table[y]
            if slot[pos] is not None:
                # getJieQiByYear(y) 会带回「跨年」的尾巴，相邻年调用重复给出同一条：
                # 值必须完全一致（否则上游行为变了，宁可失败）
                if slot[pos] != (jdn_of(y, m, d) - base_jdn, minute):
                    raise SystemExit("conflicting term %d %s" % (y, name))
                continue
            slot[pos] = (jdn_of(y, m, d) - base_jdn, minute)
            second[y][pos] = (jdn_of(y, m, d) - base_jdn, second_of_day)
            seen += 1
    missing = [(y, ORDER[i]) for y, row in table.items() for i, v in enumerate(row) if v is None]
    if missing:
        raise SystemExit("missing %d terms, first=%s" % (len(missing), missing[:3]))
    blob = bytearray()
    blob += b"SXTJ"
    blob += struct.pack("<HHH", 1, BASE_YEAR, END_YEAR - BASE_YEAR + 1)
    for y in range(BASE_YEAR, END_YEAR + 1):
        for day, minute in table[y]:
            blob += struct.pack("<IH", day, minute)
    path = out_dir / "sxtwl-jieqi.bin"
    path.write_bytes(bytes(blob))
    module = Path(sxtwl.__file__)
    print("sxtwl_module=%s" % module)
    print("sxtwl_module_sha256=%s" % hashlib.sha256(module.read_bytes()).hexdigest())
    print("terms=%d bytes=%d file=%s" % (seen, len(blob), path.relative_to(root)))
    print("sha256=%s" % hashlib.sha256(bytes(blob)).hexdigest())
    seconds_blob = bytearray()
    for y in range(BASE_YEAR, END_YEAR + 1):
        for day, sec in second[y]:
            seconds_blob += struct.pack("<II", day, sec)
    print("seconds_sha256=%s" % hashlib.sha256(bytes(seconds_blob)).hexdigest())
    for i, name in enumerate(ORDER):
        per_term = bytearray()
        for y in range(BASE_YEAR, END_YEAR + 1):
            day, sec = second[y][i]
            per_term += struct.pack("<II", day, sec)
        print("term_sha256[%02d] %s %s" % (i, name, hashlib.sha256(bytes(per_term)).hexdigest()))
    for probe in [(2024, "立春"), (2024, "冬至"), (2024, "夏至"), (1984, "立春"), (2020, "小滿")]:
        day, minute = table[probe[0]][ORDER.index(probe[1])]
        print("%d %s -> jdn+%d %02d:%02d" % (probe[0], probe[1], day, minute // 60, minute % 60))


if __name__ == "__main__":
    sys.exit(main())
