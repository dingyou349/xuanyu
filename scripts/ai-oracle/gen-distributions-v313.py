#!/usr/bin/env python3
"""Freeze real installed 3.13 distribution results and natal inputs.

Run using the installed reference Python. HOROSA_ORIGINAL_ROOT may override
the installed project directory; each case is computed by its PerPredict.
"""
import hashlib
import itertools
import json
import os
import sys
from pathlib import Path

repo = Path(__file__).resolve().parents[2]
default = Path(os.environ.get('LOCALAPPDATA', '')) / 'Programs/Horosa/resources/rt/project'
original = Path(os.environ.get('HOROSA_ORIGINAL_ROOT', default))
sys.path[:0] = [str(original / 'astropy'), str(original / 'flatlib-ctrad2'), str(original / 'vendor')]
from astrostudy import distributions as dist
from astrostudy.perchart import PerChart, push_classical_request, pop_classical_request

base = {'date':'1990/05/18', 'time':'10:00:00', 'zone':'+08:00', 'lat':'30n15', 'lon':'120e10', 'hsys':0}
samples = [
    ('hangzhou', base),
    ('sydney-sidereal', {'date':'2000/02/29','time':'23:45:30','zone':'+10:00','lat':'33s52',
                         'lon':'151e12','hsys':0,'zodiacal':1,'siderealAyanamsa':'lahiri','westNodeType':'true'}),
    ('historical', {'date':'1500/03/01','time':'05:20:00','zone':'-04:30','lat':'19n04','lon':'72w53','hsys':0}),
]
for variant in (1, 2, 3):
    samples.append((f'hangzhou-terms-{variant}', {**base,'termsVariant':variant}))
day = [[['jupiter',6],['venus',6],['mercury',6],['mars',6],['saturn',6]] for _ in range(12)]
night = [[['saturn',8],['jupiter',7],['mercury',6],['venus',5],['mars',4]] for _ in range(12)]
samples += [
    ('hangzhou-night-terms-3', {**base, 'time':'23:00:00', 'termsVariant':3}),
    ('hangzhou-custom-day', {**base, 'termsVariant':4, 'customTermsDay':day, 'customTermsNight':night}),
    ('hangzhou-custom-night', {**base, 'time':'23:00:00', 'termsVariant':4, 'customTermsDay':day, 'customTermsNight':night}),
]

profiles, cases = [], []
for name, raw in samples:
    token = push_classical_request(raw)
    try:
        pc = PerChart(dict(raw))
        chart = pc.getChart()
        predict = pc.getPredict()
        positions = [{'id':key, 'lon':predict._distReleaserLon(chart, key)} for key in dist.RELEASERS]
        # Old input fields allow the initial failure to expose changed behavior.
        positions += [{'id':key, 'lon':float(chart.get(key).lon)}
                      for key in ('South Node', 'Dark Moon', 'Purple Clouds')]
        # Isolate the distribution algorithm from natal-chart calculation.
        params = {**raw, 'asc':next(p['lon'] for p in positions if p['id']=='Asc'), 'objects':positions}
        profiles.append({'name':name, 'params':params})
        settings = [{}]
        if name in ('hangzhou', 'sydney-sidereal'):
            settings += [{'distMethod':method,'distYear':year,'distYears':span}
                         for method, year, span in itertools.product(dist.METHODS, dist.YEAR_DAYS, dist.SPANS)]
        if name in ('hangzhou', 'sydney-sidereal', 'historical'):
            settings += [{'distReleaser':key} for key in dist.RELEASERS]
        if name == 'hangzhou':
            settings += [{'distReleaser':'invalid','distMethod':'invalid','distYear':'invalid','distYears':42}]
        for setting in settings:
            pc.data = {**raw, **setting}
            predict = pc.getPredict()
            rows = predict.getDistributions()
            echo, partners = predict.getDistributionsMeta()
            cases.append({'profile':name,'settings':setting,
                          'expected':{'dist':rows,'distSettings':echo,'distPartners':partners}})
        print(name, len(settings), flush=True)
    finally:
        pop_classical_request(token)

source = original / 'astropy/astrostudy/distributions.py'
fixture = {'source':'installed StarQue 3.13 PerPredict.getDistributions',
           'sourceSha256':hashlib.sha256(source.read_bytes()).hexdigest(),
           'profiles':profiles,'cases':cases}
out = repo / 'rust/horosa-western/test-data/distributions-v313-oracle.json'
with out.open('w', encoding='utf-8', newline='\n') as file:
    file.write(json.dumps(fixture, ensure_ascii=False, separators=(',',':'))+'\n')
print(f'Wrote {len(cases)} cases to {out}')
