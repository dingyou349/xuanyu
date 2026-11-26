"""统计 MOSEPH 与 SWIEPH 交节时刻差异：秒级字段、分钟桶、日。
用法：python -X utf8 scripts/spike/analyze-solcross.py [dump.txt]
输入行格式：YEAR TERM_INDEX JD_SWIEPH JD_MOSEPH
"""
import datetime as dt
import sys
import os

TXT = sys.argv[1] if len(sys.argv) > 1 else '.artifacts/wasm-ephe/solcross-dump.txt'
NAMES = ['315_LICHUN', '330_YUSHUI', '345_JINGZHE', '0_CHUNFEN', '15_QINGMING', '30_GUYU',
         '45_LIXIA', '60_XIAOMAN', '75_MANGZHONG', '90_XIAZHI', '105_XIAOSHU', '120_DASHU',
         '135_LIQIU', '150_CHUSHU', '165_BAILU', '180_QIUFEN', '195_HANLU', '210_SHUANGJIANG',
         '225_LIDONG', '240_XIAOXUE', '255_DAXUE', '270_DONGZHI', '285_XIAOHAN', '300_DAHAN']


def jd_to_dt(jd):
    jd = jd + 0.5
    z = int(jd)
    f = jd - z
    if z < 2299161:
        a = z
    else:
        alpha = int((z - 1867216.25) / 36524.25)
        a = z + 1 + alpha - alpha // 4
    b = a + 1524
    c = int((b - 122.1) / 365.25)
    d = int(365.25 * c)
    e = int((b - d) / 30.6001)
    day = b - d - int(30.6001 * e) + f
    month = e - 1 if e < 14 else e - 13
    year = c - 4716 if month > 2 else c - 4715
    di = int(day)
    return dt.datetime(year, month, di) + dt.timedelta(seconds=(day - di) * 86400.0)


rows = []
for line in open(TXT, encoding='utf-8'):
    p = line.split()
    if len(p) == 4:
        rows.append((int(p[0]), int(p[1]), float(p[2]), float(p[3])))
if not rows:
    raise SystemExit('empty dump: ' + TXT)

deltas = [(mo - sw) * 86400.0 for _, _, sw, mo in rows]
absd = sorted(abs(d) for d in deltas)
flip_sec = flip_min = flip_day = 0
samples = []
for (y, i, sw, mo), d in zip(rows, deltas):
    a = jd_to_dt(sw)
    b = jd_to_dt(mo)
    if a.date() != b.date():
        flip_day += 1
    if a.replace(second=0, microsecond=0) != b.replace(second=0, microsecond=0):
        flip_min += 1
        if len(samples) < 8:
            samples.append((y, NAMES[i], a, b, d))
    if a.replace(microsecond=0) != b.replace(microsecond=0):
        flip_sec += 1

n = len(rows)
print('terms=%d' % n)
print('delta_seconds: min=%+.4f max=%+.4f mean=%+.4f p50=%.4f p90=%.4f p99=%.4f'
      % (min(deltas), max(deltas), sum(deltas) / n, absd[n // 2], absd[int(n * 0.9)], absd[int(n * 0.99)]))
print('flip_second_field=%d (%.2f%%)  flip_minute_bucket=%d (%.2f%%)  flip_day=%d'
      % (flip_sec, 100.0 * flip_sec / n, flip_min, 100.0 * flip_min / n, flip_day))
for y, nm, a, b, d in samples:
    print('  MINUTE_FLIP y=%d %-18s swieph=%s mosh=%s delta=%+.4fs' % (y, nm, a, b, d))
print('dump=%s' % os.path.abspath(TXT))
