"""Generate true sxtwl day-cursor terms outside the existing 1900..2399 table.

Unlike getJieQiByYear (whose overlapping old-year tails disagree), this uses
the same fromSolar/after/hasJieQi/getJieQiJD cursor as kinqimen.jieqi. Existing
1900..2399 bytes remain in their original file and are never regenerated.
Format: SXTH, version/base/end u16, then per year count u8 + 25 fixed slots (civil JDN i32, minute u16,
term index u8). A civil year can have 23/24/25 terms; the original-table
region is zero and never queried here.
"""
from pathlib import Path
import hashlib
import struct
import sxtwl

root = Path(__file__).resolve().parents[1]
base, end = 1, 9999
rows = [[] for _ in range(end + 1)]
for year in range(base, end + 1):
    if 1900 <= year <= 2399:
        rows[year] = []
        continue
    day = sxtwl.fromSolar(year, 1, 1)
    while day.getSolarYear() == year:
        if day.hasJieQi():
            index = (day.getJieQi() - 1) % 24
            jd = day.getJieQiJD()
            stamp = sxtwl.JD2DD(jd)
            minute = int(stamp.h) * 60 + round(stamp.m)
            # JD2DD returns the same civil labels, with exact local-day JDN.
            jdn = int(jd + 0.5)
            if minute >= 1440:
                jdn += 1
                minute -= 1440
            rows[year].append((jdn, minute, index))
        day = day.after(1)
    if not 23 <= len(rows[year]) <= 25:
        raise RuntimeError(f"Unexpected {year} term count: {len(rows[year])}")
    if year % 250 == 0:
        print(f"sxtwl historical term year {year}", flush=True)
blob = b"SXTH" + struct.pack("<HHH", 1, base, end)
for year in rows[1:]:
    blob += struct.pack("B", len(year))
    blob += b"".join(struct.pack("<iHB", *row) for row in year)
    blob += bytes((25 - len(year)) * 7)
target = root / "rust/horosa-bazi/data/sxtwl-historical-terms.bin"
target.write_bytes(blob)
print(f"bytes={len(blob)} sha256={hashlib.sha256(blob).hexdigest()}", flush=True)
