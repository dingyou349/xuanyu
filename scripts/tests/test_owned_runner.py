"""Exercise real Windows process trees without touching unrelated services."""
import ctypes
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import unittest


RUNNER = Path(__file__).resolve().parents[1] / "run-owned.py"
CHILD = r'''
import os, pathlib, subprocess, sys, time
marker, release = map(pathlib.Path, sys.argv[1:])
grandchild = subprocess.Popen([sys.executable, '-c', 'import time; time.sleep(30)'])
marker.write_text(f'{os.getpid()} {grandchild.pid}', encoding='utf-8')
deadline = time.monotonic() + 25
while not release.exists() and time.monotonic() < deadline:
    time.sleep(0.05)
'''


@unittest.skipUnless(os.name == "nt", "Windows job objects")
class OwnedRunnerTests(unittest.TestCase):
    def setUp(self):
        self.base = Path(tempfile.gettempdir()).resolve()
        self.directory = Path(tempfile.mkdtemp(prefix="xuanyu-runner-test-", dir=self.base)).resolve()
        self.assertTrue(self.directory.is_relative_to(self.base) and self.directory != self.base)
        self.marker = self.directory / "pids"
        self.release = self.directory / "release"
        self.runner = None
        self.other = subprocess.Popen([sys.executable, "-c", "import time; time.sleep(30)"])
        self.handles = []

    def tearDown(self):
        if self.runner and self.runner.poll() is None:
            self.runner.kill()
            self.runner.wait(timeout=5)
        self.other.terminate()
        self.other.wait(timeout=5)
        kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
        kernel32.CloseHandle.argtypes = (ctypes.c_void_p,)
        for handle in self.handles:
            kernel32.CloseHandle(handle)
        if self.directory.is_relative_to(self.base) and self.directory != self.base and not self.directory.is_symlink():
            shutil.rmtree(self.directory)

    def start_tree(self, runner_args=(), stdin=None):
        self.runner = subprocess.Popen(
            [sys.executable, str(RUNNER), *runner_args, "--", sys.executable, "-c", CHILD,
             str(self.marker), str(self.release)], stdin=stdin, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL
        )
        deadline = time.monotonic() + 12
        while not self.marker.exists() and time.monotonic() < deadline and self.runner.poll() is None:
            time.sleep(0.05)
        self.assertTrue(self.marker.exists(), "supervised child did not start")
        pids = [int(value) for value in self.marker.read_text(encoding="utf-8").split()]
        kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
        kernel32.OpenProcess.argtypes = (ctypes.c_ulong, ctypes.c_int, ctypes.c_ulong)
        kernel32.OpenProcess.restype = ctypes.c_void_p
        for pid in pids:
            handle = kernel32.OpenProcess(0x00100000, False, pid)
            self.assertTrue(handle, f"could not open test process {pid}")
            self.handles.append(handle)

    def assert_tree_exited_and_other_survives(self):
        kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
        kernel32.WaitForSingleObject.argtypes = (ctypes.c_void_p, ctypes.c_ulong)
        kernel32.WaitForSingleObject.restype = ctypes.c_ulong
        for handle in self.handles:
            self.assertEqual(kernel32.WaitForSingleObject(handle, 5000), 0, "owned process remained alive")
        self.assertIsNone(self.other.poll(), "unrelated process was stopped")

    def test_child_exit_also_cleans_up_grandchild(self):
        self.start_tree()
        self.release.touch()
        self.assertEqual(self.runner.wait(timeout=10), 0)
        self.assert_tree_exited_and_other_survives()

    def test_closing_private_input_stops_only_its_owned_tree(self):
        self.start_tree(('--stop-on-stdin-close',), subprocess.PIPE)
        self.runner.stdin.write(b'x')
        self.runner.stdin.flush()
        self.assertIsNone(self.runner.poll())
        self.runner.stdin.close()
        self.assertEqual(self.runner.wait(timeout=10), 0)
        self.assert_tree_exited_and_other_survives()

    def test_supervisor_killed_also_cleans_up_both_descendants(self):
        self.start_tree()
        self.runner.kill()
        self.runner.wait(timeout=10)
        self.assert_tree_exited_and_other_survives()

    def test_parent_crash_closes_supervisor_and_its_descendants(self):
        runner_pid = self.directory / "runner-pid"
        intermediate = r'''
import pathlib, subprocess, sys, time
runner_pid, runner, marker, release, child_code = sys.argv[1:]
child = subprocess.Popen([sys.executable, runner, '--', sys.executable, '-c', child_code, marker, release])
pathlib.Path(runner_pid).write_text(str(child.pid))
time.sleep(30)
'''
        self.runner = subprocess.Popen([sys.executable, "-c", intermediate, str(runner_pid), str(RUNNER),
                                        str(self.marker), str(self.release), CHILD],
                                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        deadline = time.monotonic() + 12
        while (not self.marker.exists() or not runner_pid.exists()) and time.monotonic() < deadline:
            time.sleep(0.05)
        self.assertTrue(self.marker.exists() and runner_pid.exists())
        pids = [int(runner_pid.read_text())] + [int(value) for value in self.marker.read_text().split()]
        kernel = ctypes.WinDLL("kernel32", use_last_error=True)
        kernel.OpenProcess.argtypes = (ctypes.c_ulong, ctypes.c_int, ctypes.c_ulong)
        kernel.OpenProcess.restype = ctypes.c_void_p
        for pid in pids:
            handle = kernel.OpenProcess(0x00100001, False, pid)
            self.assertTrue(handle)
            self.handles.append(handle)
        self.runner.kill()
        self.runner.wait(timeout=5)
        try:
            self.assert_tree_exited_and_other_survives()
        finally:
            kernel.TerminateProcess.argtypes = (ctypes.c_void_p, ctypes.c_uint)
            for handle in self.handles:
                kernel.TerminateProcess(handle, 1)

    def test_exit_code_and_arguments_reach_child(self):
        code = "import sys; print(sys.argv[1]); sys.exit(23)"
        result = subprocess.run([sys.executable, str(RUNNER), "--", sys.executable, "-c", code, "a value & space"],
                                capture_output=True, text=True, timeout=10)
        self.assertEqual(result.returncode, 23, result.stderr)
        self.assertEqual(result.stdout.strip(), "a value & space")

    def test_stdin_stop_mode_preserves_a_natural_child_exit(self):
        with subprocess.Popen([sys.executable, str(RUNNER), '--stop-on-stdin-close', '--',
                               sys.executable, '-c', 'raise SystemExit(23)'], stdin=subprocess.PIPE) as runner:
            self.assertEqual(runner.wait(timeout=10), 23)

    def test_ensure_keeps_the_current_owner(self):
        with socket.socket() as check:
            check.bind(('127.0.0.1', 0))
            port = check.getsockname()[1]
        command = [sys.executable, str(RUNNER), '--ensure', f'port-{port}', '--']
        code = 'import pathlib,socket,sys,time; s=socket.socket(); s.bind(("127.0.0.1",int(sys.argv[1]))); s.listen(); pathlib.Path(sys.argv[2]).touch(); time.sleep(25)'
        self.runner = subprocess.Popen([*command, sys.executable, '-c', code, str(port), str(self.marker)],
                                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        deadline = time.monotonic() + 10
        while not self.marker.exists() and self.runner.poll() is None and time.monotonic() < deadline:
            time.sleep(0.05)
        self.assertTrue(self.marker.exists())
        result = subprocess.run([*command, sys.executable, '-c', 'raise SystemExit(91)'],
                                capture_output=True, timeout=8)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIsNone(self.runner.poll())

    def test_claim_requires_a_new_owner_without_stopping_an_existing_job(self):
        with socket.socket() as check:
            check.bind(('127.0.0.1', 0))
            role = f'port-{check.getsockname()[1]}'
        self.start_tree(('--ensure', role))
        command = [sys.executable, str(RUNNER), '--claim', role, '--', sys.executable, '-c', 'raise SystemExit(23)']
        occupied = subprocess.run(command, capture_output=True, text=True, timeout=8)
        self.assertEqual(occupied.returncode, 1, occupied.stderr)
        self.assertIn('already owns this port', occupied.stderr)
        self.assertIsNone(self.runner.poll())
        self.release.touch()
        self.assertEqual(self.runner.wait(timeout=10), 0)
        self.assert_tree_exited_and_other_survives()
        fresh = subprocess.run(command, capture_output=True, text=True, timeout=8)
        self.assertEqual(fresh.returncode, 23, fresh.stderr)

    def test_missing_standard_input_is_replaced_with_an_empty_stream(self):
        code = ("import ctypes,runpy,sys; "
                "ctypes.windll.kernel32.SetStdHandle(-10,0); "
                f"sys.argv=[{str(RUNNER)!r},'--',{sys.executable!r},'-c',"
                "'import sys; print(repr(sys.stdin.read()))']; "
                f"runpy.run_path({str(RUNNER)!r},run_name='__main__')")
        result = subprocess.run([sys.executable, '-c', code], capture_output=True, text=True, timeout=10)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout.strip(), "''")

    def test_handoff_rejects_a_reused_launcher_identity_before_starting_a_child(self):
        marker = self.directory / 'wrong-parent-started'
        code = "import pathlib,sys; pathlib.Path(sys.argv[1]).write_text('started')"
        result = subprocess.run([sys.executable, str(RUNNER), '--handoff', str(os.getpid()), '0',
                                 'missing-commit', 'missing-ack', '--', sys.executable, '-c', code, str(marker)],
                                capture_output=True, text=True, timeout=10)
        self.assertNotEqual(result.returncode, 0)
        self.assertFalse(marker.exists())
        self.assertIsNone(self.other.poll())

    def test_temporary_runner_rejects_a_reused_parent_pid(self):
        marker = self.directory / 'reused-parent-started'
        wrapper = r'''
import os, runpy, subprocess, sys, time
runner, marker = sys.argv[1:]
fake_parent = subprocess.Popen([sys.executable, '-c', 'import time; time.sleep(20)'])
try:
    os.getppid = lambda: fake_parent.pid
    code = "import pathlib,sys; pathlib.Path(sys.argv[1]).write_text('started')"
    sys.argv = [runner, '--', sys.executable, '-c', code, marker]
    runpy.run_path(runner, run_name='__main__')
finally:
    fake_parent.terminate()
    fake_parent.wait(timeout=5)
'''
        result = subprocess.run([sys.executable, '-c', wrapper, str(RUNNER), str(marker)],
                                capture_output=True, text=True, timeout=10)
        self.assertNotEqual(result.returncode, 0)
        self.assertFalse(marker.exists(), 'a child started under an unrelated reused parent PID')
        self.assertIsNone(self.other.poll())

    def test_replacement_refuses_when_previous_cleanup_reports_failure(self):
        key = 'failure-' + self.directory.name
        old_marker, next_marker = self.directory / 'old-started', self.directory / 'next-started'
        child = "import pathlib,sys,time; pathlib.Path(sys.argv[1]).write_text('started'); time.sleep(30)"
        wrapper = r'''
import ctypes, runpy, sys
real = ctypes.WinDLL
class Failure:
    def __call__(self, *args): return 0
class Wrapped:
    def __init__(self, dll): self.dll, self.QueryInformationJobObject = dll, Failure()
    def __getattr__(self, name): return getattr(self.dll, name)
ctypes.WinDLL = lambda name, **kwargs: Wrapped(real(name, **kwargs)) if name == 'kernel32' else real(name, **kwargs)
runner, key, exe, code, marker = sys.argv[1:]
sys.argv = [runner, '--replace', key, '--', exe, '-c', code, marker]
runpy.run_path(runner, run_name='__main__')
'''
        first = second = None
        try:
            first = subprocess.Popen([sys.executable, '-c', wrapper, str(RUNNER), key, sys.executable, child, str(old_marker)],
                                     stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            deadline = time.monotonic() + 10
            while not old_marker.exists() and first.poll() is None and time.monotonic() < deadline:
                time.sleep(0.05)
            self.assertTrue(old_marker.exists())
            second = subprocess.Popen([sys.executable, str(RUNNER), '--replace', key, '--',
                                       sys.executable, '-c', child, str(next_marker)],
                                      stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            deadline = time.monotonic() + 12
            while second.poll() is None and not next_marker.exists() and time.monotonic() < deadline:
                time.sleep(0.05)
            self.assertFalse(next_marker.exists(), 'replacement started after an unconfirmed cleanup')
            self.assertIsNotNone(second.poll(), 'replacement did not report the cleanup failure')
            self.assertNotEqual(second.returncode, 0)
            self.assertNotEqual(first.wait(timeout=5), 0)
            self.assertIsNone(self.other.poll())
        finally:
            for process in (first, second):
                if process and process.poll() is None:
                    process.kill()
                    process.wait(timeout=5)

    def test_replacement_refuses_an_abandoned_lifetime_lock(self):
        import hashlib
        workspace = os.path.normcase(str(RUNNER.resolve().parent.parent))
        key = 'abandoned-' + self.directory.name
        digest = hashlib.sha256((workspace + '\0' + key.lower()).encode('utf-8')).hexdigest()
        prefix = 'Global\\XuanyuPreview-' + digest
        ready, marker = self.directory / 'lock-ready', self.directory / 'unexpected-start'
        holder_code = r'''
import ctypes, pathlib, sys, time
kernel = ctypes.WinDLL('kernel32', use_last_error=True)
kernel.CreateMutexW.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.c_wchar_p]
kernel.CreateMutexW.restype = ctypes.c_void_p
kernel.CreateEventW.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.c_int, ctypes.c_wchar_p]
kernel.CreateEventW.restype = ctypes.c_void_p
mutex=kernel.CreateMutexW(None, True, sys.argv[1] + '-lifetime')
event=kernel.CreateEventW(None, True, False, sys.argv[1] + '-stop')
assert mutex and event
pathlib.Path(sys.argv[2]).write_text('ready')
time.sleep(30)
'''
        holder = subprocess.Popen([sys.executable, '-c', holder_code, prefix, str(ready)],
                                  stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        replacement = None
        kernel = ctypes.WinDLL('kernel32', use_last_error=True)
        kernel.OpenEventW.argtypes = (ctypes.c_ulong, ctypes.c_int, ctypes.c_wchar_p)
        kernel.OpenEventW.restype = ctypes.c_void_p
        kernel.WaitForSingleObject.argtypes = (ctypes.c_void_p, ctypes.c_ulong)
        kernel.CloseHandle.argtypes = (ctypes.c_void_p,)
        event = None
        try:
            deadline = time.monotonic() + 10
            while not ready.exists() and holder.poll() is None and time.monotonic() < deadline:
                time.sleep(0.05)
            self.assertTrue(ready.exists())
            event = kernel.OpenEventW(0x00100000, False, prefix + '-stop')
            self.assertTrue(event)
            child = "import pathlib,sys; pathlib.Path(sys.argv[1]).write_text('started')"
            replacement = subprocess.Popen([sys.executable, str(RUNNER), '--replace', key, '--',
                                            sys.executable, '-c', child, str(marker)],
                                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            self.assertEqual(kernel.WaitForSingleObject(event, 10000), 0, 'replacement did not request stop')
            holder.kill()
            holder.wait(timeout=5)
            self.assertNotEqual(replacement.wait(timeout=10), 0)
            self.assertFalse(marker.exists(), 'replacement started after an abandoned lock')
            self.assertIsNone(self.other.poll())
        finally:
            for process in (holder, replacement):
                if process and process.poll() is None:
                    process.kill()
                    process.wait(timeout=5)
            if event:
                kernel.CloseHandle(event)

    def test_replacement_releases_the_old_port_before_starting_the_new_service(self):
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        first_marker, second_marker = self.directory / "first", self.directory / "second"
        server = r'''
import os, pathlib, socket, sys, time
sock = socket.socket()
sock.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
sock.bind(('127.0.0.1', int(sys.argv[1])))
sock.listen()
pathlib.Path(sys.argv[2]).write_text(str(os.getpid()))
time.sleep(30)
'''
        def launch(marker):
            return subprocess.Popen([sys.executable, str(RUNNER), "--replace", f"port-{port}", "--",
                                     sys.executable, "-c", server, str(port), str(marker)],
                                    stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        first = second = None
        try:
            first = launch(first_marker)
            deadline = time.monotonic() + 10
            while not first_marker.exists() and first.poll() is None and time.monotonic() < deadline:
                time.sleep(0.05)
            self.assertTrue(first_marker.exists(), "first service did not start")
            second = launch(second_marker)
            deadline = time.monotonic() + 15
            while not second_marker.exists() and second.poll() is None and time.monotonic() < deadline:
                time.sleep(0.05)
            self.assertTrue(second_marker.exists(), "replacement could not claim the released port")
            self.assertIsNotNone(first.poll(), "old supervisor remained alive")
            self.assertIsNone(second.poll())
            self.assertIsNone(self.other.poll(), "unrelated process was stopped")
        finally:
            for process in (first, second):
                if process and process.poll() is None:
                    process.kill()
                    process.wait(timeout=5)

    def test_concurrent_replacements_leave_only_one_service(self):
        key = "test-" + self.directory.name
        code = "import pathlib,sys,time; pathlib.Path(sys.argv[1]).write_text('started'); time.sleep(30)"
        markers = [self.directory / f"started-{n}" for n in range(3)]
        processes = []
        try:
            for marker in markers:
                processes.append(subprocess.Popen([sys.executable, str(RUNNER), "--replace", key, "--",
                                                  sys.executable, "-c", code, str(marker)],
                                                 stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL))
                if len(processes) == 1:
                    deadline = time.monotonic() + 10
                    while not marker.exists() and processes[0].poll() is None and time.monotonic() < deadline:
                        time.sleep(0.05)
                    self.assertTrue(marker.exists())
            deadline = time.monotonic() + 15
            while time.monotonic() < deadline:
                live = [index for index, process in enumerate(processes) if process.poll() is None]
                if len(live) == 1 and live[0] != 0 and markers[live[0]].exists():
                    break
                time.sleep(0.05)
            live = [index for index, process in enumerate(processes) if process.poll() is None]
            self.assertEqual(len(live), 1)
            self.assertNotEqual(live[0], 0)
            self.assertTrue(markers[live[0]].exists())
            self.assertTrue(all(process.returncode in (0, None) for process in processes))
            self.assertIsNone(self.other.poll())
        finally:
            for process in processes:
                if process.poll() is None:
                    process.kill()
                    process.wait(timeout=5)

    def test_same_role_in_another_workspace_is_not_replaced(self):
        other_scripts = self.directory / "different workspace" / "scripts"
        other_scripts.mkdir(parents=True)
        other_runner = other_scripts / RUNNER.name
        shutil.copyfile(RUNNER, other_runner)
        key = "test-" + self.directory.name
        code = "import pathlib,sys,time; pathlib.Path(sys.argv[1]).write_text('started'); time.sleep(30)"
        processes = []
        try:
            for index, runner in enumerate((other_runner, RUNNER, RUNNER)):
                marker = self.directory / f"workspace-{index}"
                process = subprocess.Popen([sys.executable, str(runner), "--replace", key, "--",
                                            sys.executable, "-c", code, str(marker)],
                                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                processes.append(process)
                deadline = time.monotonic() + 10
                while not marker.exists() and process.poll() is None and time.monotonic() < deadline:
                    time.sleep(0.05)
                self.assertTrue(marker.exists())
            self.assertIsNone(processes[0].poll(), "replacement affected another workspace")
            self.assertIsNotNone(processes[1].poll(), "old process in this workspace survived")
            self.assertIsNone(processes[2].poll())
        finally:
            for process in processes:
                if process.poll() is None:
                    process.kill()
                    process.wait(timeout=5)

    def test_unmanaged_listener_is_never_stopped_to_free_a_port(self):
        with socket.socket() as listener:
            listener.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
            listener.bind(("127.0.0.1", 0))
            listener.listen()
            port = listener.getsockname()[1]
            marker = self.directory / 'must-not-start'
            code = "import pathlib,sys; pathlib.Path(sys.argv[1]).write_text('started')"
            result = subprocess.run([sys.executable, str(RUNNER), "--replace", f"port-{port}", "--",
                                     sys.executable, "-c", code, str(marker)],
                                    stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=10)
            self.assertNotEqual(result.returncode, 0)
            self.assertFalse(marker.exists(), 'a new service started while the port was occupied')
            self.assertIsNone(self.other.poll())
            with socket.create_connection(("127.0.0.1", port), timeout=2):
                pass


if __name__ == "__main__":
    unittest.main()
