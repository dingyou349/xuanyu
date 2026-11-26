"""Run the real launcher with fixture entrypoints and harmless listener probes."""
import hashlib
import importlib.util
import json
import os
import socket
import subprocess
import sys
import tempfile
import types
import unittest
from pathlib import Path
from unittest.mock import patch

SCRIPT = Path(__file__).resolve().parents[1] / "core-runner.py"
FIXTURE = '''import os, socket, subprocess, sys
from pathlib import Path
import horosa_guard_test_hooks as hooks
def _chart_port_free(host, port):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
        try:
            probe.bind((host, port))
            return True
        except OSError:
            return False
def _pids_listening_on(port):
    return {741}
def _is_stale_chart_python(pid):
    cmd = subprocess.run(['wmic', 'process', 'where', 'ProcessId=%d' % pid, 'get', 'CommandLine'], capture_output=True, text=True).stdout.lower()
    return 'python' in cmd and any(k in cmd for k in ('webchartsrv', 'astropy', 'horosa'))
def _kill_pid(pid):
    subprocess.run(['taskkill', '/F', '/T', '/PID', str(pid)], capture_output=True)
def ensure_chart_port_free(host, port, attempts=12, wait=0.5):
    if _chart_port_free(host, port):
        return True
    for pid in _pids_listening_on(port):
        if _is_stale_chart_python(pid):
            _kill_pid(pid)
    return _chart_port_free(host, port)
if __name__ == '__main__':
    chart_port = int(os.environ['HOROSA_CHART_PORT'])
    ensure_chart_port_free('127.0.0.1', chart_port)
    hooks.start(chart_port)
'''

class CoreStartupGuardTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.workspace = Path(self.temp.name)
        self.snapshot = self.workspace / ".runtime/core" / ("a" * 64)
        self.entrypoint = self.snapshot / "project/astropy/websrv/webchartsrv.py"
        self.entrypoint.parent.mkdir(parents=True)
        self.entrypoint.write_text(FIXTURE, encoding="utf-8")
        (self.snapshot / "manifest.json").write_text(json.dumps({"fingerprint": self.snapshot.name}), encoding="utf-8")
        spec = importlib.util.spec_from_file_location("core_runner_guard_test", SCRIPT)
        self.runner = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.runner)
        self.hooks = types.ModuleType("horosa_guard_test_hooks")
        self.starts = []
        self.hooks.start = lambda port: self.starts.append(port)
        self.previous_cwd = Path.cwd()
        self.commands = []

    def tearDown(self):
        os.chdir(self.previous_cwd)
        self.temp.cleanup()

    def launch(self, port):
        original_digest = hashlib.sha256(self.entrypoint.read_bytes()).hexdigest()
        args = [str(SCRIPT), "--snapshot", str(self.snapshot), "--workspace", str(self.workspace), "--port", str(port)]
        def fake_process(command, **kwargs):
            self.commands.append(command)
            # This unrelated listener meets the pinned runtime's stale-process
            # heuristic. Never execute any real PID query or termination.
            return types.SimpleNamespace(stdout=r"C:\OtherHorosa\python.exe C:\OtherHorosa\astropy\websrv\webchartsrv.py")
        with patch.dict(sys.modules, {"horosa_guard_test_hooks": self.hooks}), patch.object(sys, "argv", args), \
             patch.dict(os.environ), patch.object(sys, "path", list(sys.path)), patch.object(subprocess, "run", side_effect=fake_process):
            try:
                self.runner.main()
            finally:
                self.assertEqual(hashlib.sha256(self.entrypoint.read_bytes()).hexdigest(), original_digest)

    def test_foreign_horosa_listener_is_refused_without_any_termination_command(self):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as listener:
            if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
                listener.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
            listener.bind(("127.0.0.1", 0))
            listener.listen()
            failure = None
            try:
                self.launch(listener.getsockname()[1])
            except RuntimeError as exc:
                failure = exc
            self.assertEqual([c for c in self.commands if c[0] == "taskkill"], [])
            self.assertIsNotNone(failure, "launcher must refuse an occupied port")
            self.assertEqual(self.starts, [])

    def test_available_port_runs_startup_without_querying_or_killing_processes(self):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
            probe.bind(("127.0.0.1", 0))
            port = probe.getsockname()[1]
        self.launch(port)
        self.assertEqual(self.starts, [port])
        self.assertEqual(self.commands, [])

    def test_listener_racing_after_guard_is_never_reclaimed(self):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
            probe.bind(("127.0.0.1", 0))
            port = probe.getsockname()[1]
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as listener:
            def competing_bind(chart_port):
                listener.bind(("127.0.0.1", chart_port))
                listener.listen()
                with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as engine:
                    engine.bind(("127.0.0.1", chart_port))
            self.hooks.start = competing_bind
            with self.assertRaises(OSError):
                self.launch(port)
            self.assertEqual(self.commands, [])
            self.assertEqual(listener.getsockname()[1], port)

    def test_unsupported_startup_function_signature_fails_before_running_snapshot(self):
        self.entrypoint.write_text(FIXTURE.replace("attempts=12, wait=0.5", "attempts=12, wait=0.5, owner=None"), encoding="utf-8")
        with self.assertRaisesRegex(RuntimeError, "unsupported|startup"):
            self.launch(19089)
        self.assertEqual(self.starts, [])

    def test_missing_known_guard_fails_before_running_snapshot(self):
        self.entrypoint.write_text(FIXTURE.replace("ensure_chart_port_free", "different_startup_guard"), encoding="utf-8")
        with self.assertRaisesRegex(RuntimeError, "unsupported|startup"):
            self.launch(19089)
        self.assertEqual(self.starts, [])

    def test_pinned_entrypoint_is_compatible_and_byte_unchanged_without_launching_service(self):
        workspace = SCRIPT.parents[1]
        active = workspace / ".runtime/active-core.json"
        if not active.exists():
            self.skipTest("Import the pinned runtime to verify real entrypoint compatibility")
        snapshot = workspace / ".runtime/core" / json.loads(active.read_text())["fingerprint"]
        entrypoint = snapshot / "project/astropy/websrv/webchartsrv.py"
        before = entrypoint.read_bytes()
        code, _ = self.runner.guarded_entrypoint_code(entrypoint)
        self.assertIsInstance(code, types.CodeType)
        self.assertEqual(entrypoint.read_bytes(), before)

if __name__ == "__main__":
    unittest.main()
