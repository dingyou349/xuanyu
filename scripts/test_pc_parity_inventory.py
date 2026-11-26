"""Real tiny PC source and JSON artifacts exercise the inventory CLI boundary."""
import copy
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

REPO = Path(__file__).resolve().parents[1]
CLI = REPO / 'scripts/pc-parity-inventory.py'
HELPER = REPO / 'scripts/pc-parity-parse.mjs'


class InventoryTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.ui = self.root / 'pc/ui'
        self.new = self.root / 'new'
        self.new.mkdir()
        self.license = self.root / 'pc/LICENSE'
        self.notices = self.root / 'pc/THIRD_PARTY_NOTICES.md'
        self.write('src/pages/index.js', """import Panel from '../components/Panel';
const MAIN_TABS = [{key:'outer', label:'Outer', children:[
 {key:'inner', label:'Inner'}, ...getRemoteTabs()]}];
const Lazy = lazyPreloadable(() => import('../engine/calc'), {navKey:'inner'});
const Missing = () => import('../missing');
const Computed = () => import('./' + moduleName);
export default () => <Tabs>{MAIN_TABS.map(t =>
 <TabPane tab={t.label} key={t.key}><Panel /></TabPane>)}</Tabs>;
""")
        self.write('src/components/Panel.jsx', """import {SPEC} from '../settings';
export default () => <Select options={SPEC.map(s=>s.options)} defaultValue={0}
 onChange={saveSetting}><Option value='a'>Alpha</Option></Select>;
""")
        self.write('src/engine/calc.js', "export const calculate = input => input + 1;")
        self.write('src/settings.js', """export const SPEC = [{key:'mode', default:0,
 options:[{value:0,label:'zero'}, {value:1,label:'one'}], check:v=>v>=0 && v<=1}];
export const SEED_SPEC = {angle:{def:3, group:'astro', check:v=>v>=0 && v<=10}};
export const SUBTABS = ['first', ['nested'], ...otherTabs];
export const RESTORE_MANIFEST = [{key:'mode', parse:'int'}];
""")
        self.write('src/broken.js', 'export const OPTIONS = [;')
        self.write('src/__tests__/reference.test.js', 'export const CASES = [1];')
        self.write('public/raw.bin', b'\x00\x01\r\n')
        self.write('src/.umi/generated.js', 'generated')
        self.write('src/node_modules/dep.js', 'dependency')
        self.write('scripts/reference.cjs', 'module.exports = {};')
        self.write('test/reference.js', 'export default 1;')
        for name, body in [('package.json', '{}'), ('package-lock.json', '{}'),
                           ('.umirc.js', 'export default {};'), ('jest.config.js', 'module.exports = {};'),
                           ('.npmrc', 'registry=https://registry.npmjs.org')]:
            self.write(name, body)
        self.license.write_text('AGPL-3.0 fixture\n')
        self.notices.write_text('Third-party fixture\n')
        self.baseline = self.new / 'baseline.json'
        self.baseline.write_text('{"status":"static only","navigationGroups":[]}')
        self.output = self.new / 'matrix.json'

    def write(self, name, body):
        path = self.ui / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(body if isinstance(body, bytes) else body.encode())

    def run_cli(self, action, *extra):
        return subprocess.run([sys.executable, str(CLI), action, '--source-root', str(self.ui),
            '--license-file', str(self.license), '--notices-file', str(self.notices),
            '--repo-root', str(self.new), '--baseline', str(self.baseline),
            '--inventory', str(self.output), *extra], capture_output=True, text=True, encoding='utf-8')

    def generated(self):
        result = self.run_cli('--generate')
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        value = json.loads(self.output.read_text(encoding='utf-8'))
        # Independent schema consumer: dictionaries inherit missing fields; lists replace.
        def inherit(base, override):
            if not isinstance(base,dict) or not isinstance(override,dict):
                return copy.deepcopy(override)
            return {k:inherit(base.get(k),override[k]) if k in override else copy.deepcopy(v)
                    for k,v in {**base,**override}.items()}
        value['entries'] = [inherit(value.get('entryDefaults',{}),r) for r in value['entries']]
        return value

    def check_json(self, value):
        self.output.write_text(json.dumps(value), encoding='utf-8')
        return self.run_cli('--check')

    def test_nested_and_dynamic_declarations_remain_pending(self):
        value = self.generated()
        rows = value['entries']
        self.assertTrue(any(r['pc']['entry'] == 'inner' for r in rows))
        self.assertTrue(any(r['declaration'].get('value') == 'nested' for r in rows))
        self.assertTrue(any(r['kind'] == 'dynamic' and 'getRemoteTabs()' in r['source']['expression'] for r in rows))
        self.assertTrue(any(r['kind'] == 'dynamic' and 't.label' in r['source']['expression'] for r in rows))
        self.assertTrue(all(r['status'] == 'pending' for r in rows))
        self.assertTrue(all(p['state'] == 'pending' for r in rows for p in r['platforms'].values()))

    def test_import_graph_resolves_eager_lazy_and_marks_missing_or_computed(self):
        value = self.generated()
        imports = value['imports']
        self.assertTrue(any(i['target'] == 'src/engine/calc.js' and i['kind'] == 'dynamic-import' for i in imports))
        self.assertTrue(any(i['resolution'] == 'missing' and i['specifier'] == '../missing' for i in imports))
        self.assertTrue(any(i['resolution'] == 'dynamic' and 'moduleName' in i['source']['expression'] for i in imports))
        self.assertIn('src/engine/calc.js', value['analysis']['reachableFiles'])
        self.assertIn('src/settings.js', value['analysis']['reachableFiles'])

    def test_parameter_defaults_options_checks_and_restore_have_source_evidence(self):
        rows = self.generated()['entries']
        row = next(r for r in rows if r['pc']['entry'] == 'mode' and r['kind'] == 'parameter')
        self.assertEqual(row['params']['observed']['default'], 0)
        self.assertEqual(row['params']['observed']['options'][1]['value'], 1)
        self.assertIn('v>=0 && v<=1', row['params']['observed']['check']['expression'])
        self.assertTrue(row['restore']['evidence'])
        self.assertTrue(any(r['pc']['entry'] == 'angle' and r['params']['observed'].get('def') == 3 for r in rows))

    def test_parse_errors_are_explicit_pending_and_do_not_hide_other_files(self):
        value = self.generated()
        errors = [r for r in value['entries'] if r['kind'] == 'parse-error']
        self.assertEqual(len(errors), 1)
        self.assertEqual(errors[0]['source']['path'], 'src/broken.js')
        self.assertTrue(errors[0]['unresolved'])
        self.assertEqual(self.check_json(value).returncode, 0)

    def test_manifest_keeps_assets_tests_license_and_exact_bytes_but_excludes_generated(self):
        value = self.generated()
        files = {(r['id'], f['path']): f for r in value['sourceRoots'] for f in r['files']}
        self.assertIn(('ui', 'src/__tests__/reference.test.js'), files)
        self.assertIn(('ui', 'test/reference.js'), files)
        self.assertIn(('license', 'LICENSE'), files)
        self.assertIn(('notices', 'THIRD_PARTY_NOTICES.md'), files)
        self.assertEqual(files[('ui', 'public/raw.bin')]['sha256'], hashlib.sha256(b'\x00\x01\r\n').hexdigest())
        self.assertNotIn(('ui', 'src/.umi/generated.js'), files)
        self.assertNotIn(('ui', 'src/node_modules/dep.js'), files)

    def test_deterministic_rerun_and_check_do_not_mutate_pc_source(self):
        self.generated()
        before = self.output.read_bytes()
        source_before = (self.ui / 'src/settings.js').read_bytes()
        self.generated()
        self.assertEqual(self.output.read_bytes(), before)
        self.assertEqual(self.run_cli('--check').returncode, 0)
        self.assertEqual((self.ui / 'src/settings.js').read_bytes(), source_before)

    def test_duplicate_ids_are_rejected(self):
        value = self.generated()
        value['entries'].append(copy.deepcopy(value['entries'][0]))
        result = self.check_json(value)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('duplicate', result.stderr)

    def test_changed_source_hash_or_new_file_is_rejected(self):
        self.generated()
        self.write('public/raw.bin', b'\x00\x01\n')
        result = self.run_cli('--check')
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('manifest', result.stderr)
        self.generated()
        self.write('public/added.txt', 'new')
        self.assertNotEqual(self.run_cli('--check').returncode, 0)

    def test_row_hash_and_line_tampering_is_rejected(self):
        value = self.generated()
        value['entries'][0]['source']['sha256'] = '0' * 64
        self.assertNotEqual(self.check_json(value).returncode, 0)
        value = self.generated()
        value['entries'][0]['source']['line'] = 99999
        self.assertNotEqual(self.check_json(value).returncode, 0)

    def test_missing_evidence_and_escape_paths_are_rejected_even_while_pending(self):
        value = self.generated()
        value['entries'][0]['comparisonCases'] = [{'id':'c1', 'evidence':[{'root':'new', 'path':'missing.json', 'sha256':'0'*64}]}]
        self.assertNotEqual(self.check_json(value).returncode, 0)
        value['entries'][0]['comparisonCases'][0]['evidence'][0]['path'] = '../pc/LICENSE'
        self.assertNotEqual(self.check_json(value).returncode, 0)

    def test_false_verified_missing_fields_or_platforms_fails(self):
        value = self.generated()
        value['entries'][0]['status'] = 'verified'
        result = self.check_json(value)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('verified', result.stderr)
        value = self.generated()
        value['entries'][0]['platforms']['web']['state'] = 'verified'
        self.assertNotEqual(self.check_json(value).returncode, 0)

    def complete_row(self, value):
        row = next(r for r in value['entries'] if r['kind'] == 'parameter' and r['pc']['entry'] == 'mode')
        row['status'] = 'verified'
        row['unresolved'] = []
        ref = {k: row['source'][k] for k in ('root', 'path', 'sha256', 'line')}
        for section, description in [('params','definition'), ('output','render and operations'),
                                     ('restore','record restore'), ('implementation','source mapping')]:
            row[section].update(status='verified', description=description, evidence=[ref])
        row['output'].update(render='table', operations=['change mode'])
        row['params'].update(definition='mode: integer',defaults={'mode':0},ranges={'mode':[0,1]})
        row['restore']['semantics'] = 'missing mode uses default; saved mode restored'
        impl = self.new / 'impl.js'
        impl.write_text('export const mode = 0;')
        row['implementation']['sources'] = [{'root':'new','path':'impl.js','sha256':hashlib.sha256(impl.read_bytes()).hexdigest()}]
        row['comparisonCases'] = [{'id':'case1','input':{'mode':0},'pcExpected':{'mode':0},'evidence':[ref]}]
        for platform in ('web', 'android', 'harmony'):
            evidence = {'entryId':row['id'],'platform':platform,'status':'passed',
                        'cases':[{'id':'case1','input':{'mode':0},'pcExpected':{'mode':0},'actual':{'mode':0},'status':'passed'}]}
            path = self.new / (platform + '.json')
            path.write_text(json.dumps(evidence))
            row['platforms'][platform] = {'state':'verified','passingEvidence':[{'root':'new','path':path.name,'sha256':hashlib.sha256(path.read_bytes()).hexdigest()}]}
        return row

    def test_complete_three_platform_evidence_can_verify_a_row(self):
        value = self.generated()
        self.complete_row(value)
        result = self.check_json(value)
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_verified_requires_explicit_parameter_contract_and_valid_evidence_refs(self):
        for mutation in ('defaults', 'ranges', 'empty-ref', 'missing-pc-entry'):
            with self.subTest(mutation=mutation):
                value = self.generated()
                row = self.complete_row(value)
                if mutation == 'empty-ref':
                    row['restore']['evidence'] = [{}]
                elif mutation == 'missing-pc-entry':
                    del row['pc']['entry']
                else:
                    del row['params'][mutation]
                self.assertNotEqual(self.check_json(value).returncode, 0)

    def test_wrong_platform_case_actual_or_hash_fails(self):
        for mutation in ('platform', 'actual', 'boolean-as-number', 'hash'):
            with self.subTest(mutation=mutation):
                value = self.generated()
                row = self.complete_row(value)
                ref = row['platforms']['harmony']['passingEvidence'][0]
                path = self.new / ref['path']
                evidence = json.loads(path.read_text())
                if mutation == 'platform':
                    evidence['platform'] = 'web'
                elif mutation == 'actual':
                    evidence['cases'][0]['actual'] = {'mode':1}
                elif mutation == 'boolean-as-number':
                    evidence['cases'][0]['actual'] = {'mode':False}
                else:
                    ref['sha256'] = '0' * 64
                if mutation != 'hash':
                    path.write_text(json.dumps(evidence))
                    ref['sha256'] = hashlib.sha256(path.read_bytes()).hexdigest()
                self.assertNotEqual(self.check_json(value).returncode, 0)

    def test_removed_dynamic_row_is_rejected(self):
        value = self.generated()
        target = next(r for r in value['entries'] if r['kind'] == 'dynamic')
        value['entries'].remove(target)
        result = self.check_json(value)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('coverage', result.stderr)

    def test_same_registry_symbol_in_multiple_scopes_has_unique_ids(self):
        self.write('src/repeated.js', """function first(){ const OPTIONS = ['a']; return OPTIONS; }
function second(){ const OPTIONS = ['b']; return OPTIONS; }
""")
        value = self.generated()
        rows = [r for r in value['entries'] if r['source']['path'] == 'src/repeated.js' and r['kind'] == 'registry-value']
        self.assertEqual({r['declaration']['value'] for r in rows}, {'a','b'})
        self.assertEqual(len({r['id'] for r in rows}), 2)

    def test_multiple_jsx_spreads_keep_distinct_expressions_and_stable_ids(self):
        file = 'src/components/MultipleSpreads.jsx'
        self.write(file, "export default () => <Select {...alpha}\n value={selected} {...beta} />;\n")
        before = self.generated()
        spreads = [r for r in before['entries'] if r['source']['path'] == file
                   and r['kind'] == 'dynamic' and r['source']['expression'] in ('alpha','beta')]
        self.assertEqual({r['source']['expression'] for r in spreads}, {'alpha','beta'})
        self.assertEqual(len(spreads), 2)
        self.assertEqual(len({r['id'] for r in spreads}), 2)
        self.assertEqual(len({r['parentId'] for r in spreads}), 1)
        parent = next(r for r in before['entries'] if r['id'] == spreads[0]['parentId'])
        self.assertEqual(parent['kind'], 'control')
        self.assertEqual({v['expression'] for k,v in parent['declaration']['value'].items()
                          if k.startswith('spread')}, {'alpha','beta'})
        self.assertTrue(all(r['status'] == 'pending' for r in spreads))
        stable_bytes = self.output.read_bytes()
        self.generated()
        self.assertEqual(self.output.read_bytes(), stable_bytes)
        self.assertEqual(self.run_cli('--check').returncode, 0)
        source = self.ui / file
        source.write_bytes(source.read_bytes().replace(b'\n',b'\r\n'))
        after = self.generated()
        after_spreads = [r for r in after['entries'] if r['source']['path'] == file
                         and r['kind'] == 'dynamic' and r['source']['expression'] in ('alpha','beta')]
        self.assertEqual({r['id'] for r in after_spreads}, {r['id'] for r in spreads})
        self.assertEqual({r['parentId'] for r in after_spreads}, {r['parentId'] for r in spreads})
        self.assertNotEqual(after_spreads[0]['source']['sha256'], spreads[0]['source']['sha256'])
        self.assertEqual(self.run_cli('--check').returncode, 0)

    def test_compact_storage_uses_pending_defaults_and_retains_nested_evidence(self):
        value = self.generated()
        stored = json.loads(self.output.read_text(encoding='utf-8'))
        self.assertTrue('entryDefaults' in stored, 'entryDefaults missing from compact storage')
        self.assertEqual(stored['entryDefaults']['platforms']['web']['state'], 'pending')
        self.assertTrue(any('platforms' not in r for r in stored['entries']))
        row = next(r for r in value['entries'] if r['pc']['entry'] == 'mode' and r['kind'] == 'parameter')
        self.assertEqual(row['params']['observed']['options'][1]['value'], 1)
        self.assertTrue(row['restore']['evidence'][0]['sha256'])
        self.assertEqual(self.run_cli('--check').returncode, 0)

    def test_tampered_shared_defaults_cannot_verify_or_drop_required_platforms(self):
        for mutation in ('verified', 'missing-platform'):
            with self.subTest(mutation=mutation):
                self.generated()
                value = json.loads(self.output.read_text(encoding='utf-8'))
                self.assertTrue('entryDefaults' in value, 'entryDefaults missing from compact storage')
                if mutation == 'verified':
                    value['entryDefaults']['status'] = 'verified'
                    value['entryDefaults']['platforms']['web']['state'] = 'verified'
                else:
                    del value['entryDefaults']['platforms']['harmony']
                result = self.check_json(value)
                self.assertNotEqual(result.returncode, 0)
                self.assertIn('entryDefaults',result.stderr)

    def test_explicit_empty_unresolved_override_does_not_inherit_pending_scope(self):
        value = self.generated()
        row = self.complete_row(value)
        self.assertEqual(row['unresolved'],[])
        # Per-entry [] must replace the nonempty shared unresolved list.
        result = self.check_json(value)
        self.assertEqual(result.returncode,0,result.stderr)

    def test_source_ids_survive_line_ending_change_but_source_hashes_change(self):
        self.write('src/spread.js', "export const DEFAULTS = {a:1,\n ...otherDefaults};\n")
        before = self.generated()
        before_ids = {r['id'] for r in before['entries']}
        for path in (self.ui / 'src').rglob('*.js'):
            path.write_bytes(path.read_bytes().replace(b'\n',b'\r\n'))
        after = self.generated()
        self.assertEqual({r['id'] for r in after['entries']},before_ids)
        old = next(r for r in before['entries'] if r['source']['path']=='src/spread.js')
        new = next(r for r in after['entries'] if r['id']==old['id'])
        self.assertNotEqual(new['source']['sha256'],old['source']['sha256'])

    def test_generator_refuses_output_in_read_only_pc_tree(self):
        self.output = self.ui / 'overwrite.json'
        result = self.run_cli('--generate')
        self.assertNotEqual(result.returncode, 0)
        self.assertFalse(self.output.exists())

    def test_helper_missing_parser_reports_prerequisite(self):
        result = subprocess.run(['node', str(HELPER), '--parser', str(self.root / 'absent-parser.cjs')],
                                input='{}', capture_output=True, text=True)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('npm --prefix web ci', result.stderr)


if __name__ == '__main__':
    unittest.main()
