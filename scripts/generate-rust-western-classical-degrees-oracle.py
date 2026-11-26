#!/usr/bin/env python3
"""Execute seven *actual* original Windows StarQue classical degree methods.

The source tables are input constants; golden results are independently
executed from the source module, not from Rust or synthetic expectations.
"""
import hashlib,importlib.util,json,math
from pathlib import Path
PROJECT=Path(__file__).resolve().parents[1]
SOURCE=Path(r'C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astropy/astrostudy/classical_tables.py')
spec=importlib.util.spec_from_file_location('starque_original_classical_tables',SOURCE)
original=importlib.util.module_from_spec(spec)
spec.loader.exec_module(original)
tables={
 'lunarMansions':original.LUNAR_MANSIONS,
 'masculineDegrees':original.MASCULINE_DEGREES,
 'degreeQuality':original.DEGREE_QUALITY,
 'pittedDegrees':original.PITTED_DEGREES,
 'azemeneDegrees':original.AZEMENE_DEGREES,
 'fortuneDegrees':original.FORTUNE_DEGREES,
}
# Runtime reads *only* these original tables, never golden expected outputs.
asset=PROJECT/'web/src-tauri/resources/western-classical-degree-tables.json'
asset.write_text(json.dumps(tables,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf8')
methods={
 'mansion':lambda lon,sign,d:original.mansion_of(lon),
 'gender':lambda lon,sign,d:original.degree_gender(sign,d),
 'monomoiria':lambda lon,sign,d:original.monomoiria_ruler(lon),
 'ninthPart':lambda lon,sign,d:original.ninth_part_sign(lon),
 'darijan':lambda lon,sign,d:original.darijan_ruler(sign,d),
 'quality':lambda lon,sign,d:original.degree_quality(sign,d),
 'special':lambda lon,sign,d:original.special_degree(sign,d)
}
probes=[]
for si,sign in enumerate(original.SIGNS_ORDER):
    for deg in range(30):
        probes.append((si*30+deg+0.13,sign,deg+0.13))
        # Include multiple exact integer and fraction cutovers.
        if deg in (0,1,2,8,9,10,19,20,28,29):
            probes.append((si*30+deg+0.999999,sign,deg+0.999999))
for i in range(29):
    start=360.*i/28.
    for off in (-0.000001,0.0,0.000001):
        lon=start+off
        si=int((lon%360)//30)%12
        probes.append((lon,original.SIGNS_ORDER[si],lon%30))
for lon in (-721.,-360.,-0.5,0.,0.5,359.9999,360.,720.,1123.345):
    si=int((lon%360)//30)%12
    probes.append((lon,original.SIGNS_ORDER[si],lon%30))
# Explicit unusual sign-local inputs retained because the source APIs take
# sign and signlon separately and clamp certain functions differently.
for d in (-7.,-0.1,0.,9.99999,10.,19.99999,20.,29.999,30.,31.):
    probes.append((12.5,'Aries',d))
cases=[]
for i,(lon,sign,d) in enumerate(probes):
    params={'lon':lon,'sign':sign,'signlon':d}
    for method,func in methods.items():
        cases.append({'id':f'{method}-{i:04d}','method':method,'params':params,
                      'expected':func(lon,sign,d)})
source_sha=hashlib.sha256(SOURCE.read_bytes()).hexdigest()
oracle={'source':'Original StarQue astrostudy/classical_tables.py functions actually executed',
        'sourceSha256':source_sha,'cases':cases}
dest=PROJECT/'web/src-tauri/test-data/western-classical-degree-source-oracle.json'
dest.write_text(json.dumps(oracle,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf8')
print('source:',SOURCE,'sha256:',source_sha)
print('distinct traditional techniques:',list(methods))
print('inputs:',len(probes),'actual original calls:',len(cases))
print('source constant asset:',asset,'golden:',dest)
