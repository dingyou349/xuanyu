#!/usr/bin/env python3
"""Generate date conversion examples using the installed 3.13 SignAscTime."""
import hashlib
import json
import os
import sys
from pathlib import Path

repo = Path(__file__).resolve().parents[2]
default = Path(os.environ.get('LOCALAPPDATA', '')) / 'Programs/Horosa/resources/rt/project'
original = Path(os.environ.get('HOROSA_ORIGINAL_ROOT', default))
sys.path[:0] = [str(original/'astropy'), str(original/'flatlib-ctrad2'), str(original/'vendor')]
from astrostudy.signasctime import SignAscTime

births = [
    ('utc-day-crossing', '1990/01/01', '02:15:00', '+08:00'),
    ('leap-day', '2000/02/29', '23:45:30', '+10:00'),
    ('historical', '1500/03/01', '05:20:00', '-04:30'),
    ('bce', '-44/03/15', '12:00:00', '+00:00'),
]
ages = [0, 0.1, 0.5, 0.999, 1, 1.25, 3.9, 4, 20.5, 100.25]
cases = []
for name, date, time, zone in births:
    for year_days in (0, 1):
        convert = SignAscTime(date, time, 'Aries', 0, zone, year_days=year_days)
        birth_jd = float(convert.birth.jd)
        # Include the last part of both a 365- and 366-day interval, where
        # calendar-year reverse conversion may clamp or choose the next year.
        targets = [birth_jd + d for d in (0, 0.5, 100, 364.8, 365.2, 365.9, 366.2, 731, 7305.75)]
        cases.append({'name':name, 'date':date, 'time':time, 'zone':zone,
                      'birthJd':birth_jd, 'yearDays':year_days,
                      'forward':[{'age':age,'jd':convert.getJDFromPDArc(age)} for age in ages],
                      'reverse':[{'jd':target,'age':convert.getPDArcFromDate(target)} for target in targets]})
source = original/'astropy/astrostudy/signasctime.py'
out = repo/'rust/horosa-ephe/test-data/primary-year-days-v313.json'
out.parent.mkdir(parents=True, exist_ok=True)
out.write_bytes((json.dumps({'source':'installed StarQue 3.13 SignAscTime',
    'sourceSha256':hashlib.sha256(source.read_bytes()).hexdigest(),'cases':cases},
    ensure_ascii=False, separators=(',',':'))+'\n').encode('utf-8'))
print(f'Wrote {len(cases)} cases to {out}')
