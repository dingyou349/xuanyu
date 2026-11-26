"""Record reversible source edits for the v3.14 help migration.

The reference prose oracle is recorded separately by record-v314-help.mjs.
This file records import/type/layout adapters and declared local differences,
so reviewers can recover every original source byte instead of trusting a
replacement checksum made from the port itself.
"""
import argparse
import difflib
import hashlib
import json
from pathlib import Path

ROOT=Path(__file__).resolve().parents[2]
HELP=ROOT/'web/src/renderers/help'
FIXTURE=ROOT/'web/tests/fixtures/help-books-v314.json'
OUT=ROOT/'web/tests/fixtures/help-port-v314-source.json'
sha=lambda value:hashlib.sha256(value).hexdigest()

def record(reference_root):
    oracle=json.loads(FIXTURE.read_text(encoding='utf8'))
    sources={doc['name']:(doc['source'],doc['sha256']) for doc in oracle['documents']}
    for name in ['direction/chaptersDirectional','direction/chaptersTimelord']:
        sources[name]=(f'components/help/{name}.js',None)
    sources['AstroPatternHelp']=('components/homepage/AstroPatternHelp.js',None)
    sources['fengshuiStanceData']=('components/fengshui/fengshuiStanceData.js',None)
    files={}
    for name,(relative,expected) in sources.items():
        original_bytes=(reference_root/relative).read_bytes()
        if expected and sha(original_bytes)!=expected:raise ValueError(f'Reference source changed: {relative}')
        target=ROOT/'web/src/platform/fengshui/fengshuiStanceData.js' if name=='fengshuiStanceData' else HELP/f'{name}.tsx'
        raw_original=original_bytes.decode('utf8')
        if '\r\n' in raw_original and raw_original.count('\r\n')!=raw_original.count('\n'):raise ValueError(f'Mixed reference line endings: {name}')
        original=raw_original.replace('\r\n','\n')
        ported_bytes=target.read_bytes()
        ported=ported_bytes.decode('utf8').replace('\r\n','\n')
        original_lines,ported_lines=original.splitlines(keepends=True),ported.splitlines(keepends=True)
        edits=[]
        for tag,i,j,a,b in difflib.SequenceMatcher(None,original_lines,ported_lines,autojunk=False).get_opcodes():
            if tag!='equal':edits.append({'originalLine':i,'portedLine':a,'from':''.join(original_lines[i:j]),'to':''.join(ported_lines[a:b])})
        restored=ported_lines[:]
        for edit in reversed(edits):
            a=edit['portedLine'];b=a+len(edit['to'].splitlines(keepends=True))
            if ''.join(restored[a:b])!=edit['to']:raise ValueError(f'Invalid reverse edit {name}')
            restored[a:b]=edit['from'].splitlines(keepends=True)
        restored=''.join(restored)
        newline='crlf' if '\r\n' in raw_original else 'lf'
        if newline=='crlf':restored=restored.replace('\n','\r\n')
        if restored.encode('utf8')!=original_bytes:raise ValueError(f'Not reversible {name}')
        files[str(target.relative_to(ROOT)).replace('\\','/')]={
            'source':relative,'originalSha256':sha(original_bytes),'originalLineEndings':newline,
            'portedSha256':sha(ported_bytes),'normalizedPortedSha256':sha(ported.encode()),'edits':edits,
        }
        if name=='fengshuiStanceData':
            previous=json.loads((ROOT/'web/tests/fixtures/fengshui-remainder-original-source-oracle.json').read_text(encoding='utf8'))
            files[str(target.relative_to(ROOT)).replace('\\','/')]['previousOracleSha256']=previous['meta']['originalFiles']['fengshuiStanceData.js']
    result={'schema':1,'version':'v3.14.0','oracle':'help-books-v314.json','adaptations':'help-local-adaptations-v314.json',
            'note':'Exact reversible import, JSX type, layout and local-control edits; original prose is independently asserted by chapter.',
            'files':files}
    data=(json.dumps(result,ensure_ascii=False,indent=2)+'\n').encode()
    with OUT.open('r+b' if OUT.exists() else 'xb') as handle:handle.write(data);handle.truncate()
    print(f'Recorded {len(files)} reversible help sources; {sum(len(item["edits"]) for item in files.values())} edit spans.')

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('reference_src',type=Path)
    record(parser.parse_args().reference_src)
