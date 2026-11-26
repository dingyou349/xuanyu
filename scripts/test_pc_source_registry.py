"""Behavior checks for finite source-route discovery and deterministic drift checking."""
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).with_name('pc-source-registry.py')


class RegistryTest(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.root = Path(self.temporary.name)
        self.source = self.root / 'source'
        self.output = self.root / 'routes.json'
        self.controller = self.source / 'astrostudysrv/app/src/main/java/ChartController.java'
        self.controller.parent.mkdir(parents=True)
        self.controller.write_text('@Controller public class ChartController {\n'
                                   '@RequestMapping("/chart") public void chart() {}\n}', encoding='utf8')
        self.ui = self.source / 'astrostudyui/src/services/astro.js'
        self.ui.parent.mkdir(parents=True)
        self.ui.write_text('request(`${ServerRoot}/chart`, {body: JSON.stringify(values)});\n'
                           'request(`${ServerRoot}/user/login`, {body: JSON.stringify(values)});', encoding='utf8')

    def tearDown(self):
        self.temporary.cleanup()

    def run_tool(self, *extra):
        return subprocess.run([sys.executable, '-X', 'utf8', str(SCRIPT), '--source', str(self.source),
                               '--output', str(self.output), *extra], capture_output=True, text=True)

    def test_real_controller_and_ui_intersection_retains_evidence_and_excludes_private(self):
        result = self.run_tool()
        self.assertEqual(0, result.returncode, result.stderr)
        registry = json.loads(self.output.read_text(encoding='utf8'))
        self.assertEqual(['/chart'], [x['path'] for x in registry['routes']])
        self.assertEqual(['POST'], registry['routes'][0]['methods'])
        self.assertEqual('java', registry['routes'][0]['upstream'])
        self.assertEqual('/user/login', registry['excluded'][0]['path'])
        self.assertTrue(registry['routes'][0]['controllerEvidence'])
        self.assertTrue(registry['routes'][0]['uiEvidence'])

    def test_checker_detects_controller_drift_without_changing_published_registry(self):
        self.assertEqual(0, self.run_tool().returncode)
        before = self.output.read_bytes()
        self.controller.write_text(self.controller.read_text() + '\n// changed source', encoding='utf8')
        result = self.run_tool('--check')
        self.assertNotEqual(0, result.returncode)
        self.assertIn('REGISTRY_DRIFT', result.stderr)
        self.assertEqual(before, self.output.read_bytes())

    def test_unknown_public_callsite_requires_classification_instead_of_silent_omission(self):
        self.ui.write_text('request(`${ServerRoot}/mystery/run`, {body: "{}"});', encoding='utf8')
        result = self.run_tool()
        self.assertNotEqual(0, result.returncode)
        self.assertIn('SOURCE_ROUTE_UNCLASSIFIED', result.stderr)
        self.assertFalse(self.output.exists())

    def test_original_timeout_budget_is_generated_for_the_server_route(self):
        self.ui.write_text('request(`${ServerRoot}/chart`, {body: "{}", timeoutMs: 90000});', encoding='utf8')
        result = self.run_tool()
        self.assertEqual(0, result.returncode, result.stderr)
        registry = json.loads(self.output.read_text(encoding='utf8'))
        self.assertEqual(90000, registry['routes'][0].get('timeoutMs'))
        self.assertEqual(90000, registry['routes'][0]['uiEvidence'][0].get('timeoutMs'))

    def test_read_query_keys_are_specific_to_the_annotated_operation(self):
        self.controller.write_text('@Controller @RequestMapping("/calc") public class CalcController {\n'
                                   '@RequestMapping("/formula") public void formula() {}\n'
                                   '@RequestMapping("/calculate") public void calculate() {TransData.getValueAsString("expression");}\n}',
                                   encoding='utf8')
        self.ui.write_text('request(`${ServerRoot}/calc/formula`, {});', encoding='utf8')
        result = self.run_tool()
        self.assertEqual(0, result.returncode, result.stderr)
        registry = json.loads(self.output.read_text(encoding='utf8'))
        self.assertEqual([], registry['routes'][0]['queryKeys'])

    def test_source_symlink_is_rejected(self):
        link = self.ui.with_name('linked.js')
        try:
            link.symlink_to(self.ui)
        except OSError:
            self.skipTest('Host does not permit symlinks')
        result = self.run_tool()
        self.assertNotEqual(0, result.returncode)
        self.assertIn('SOURCE_PATH_INVALID', result.stderr)


if __name__ == '__main__':
    unittest.main()
