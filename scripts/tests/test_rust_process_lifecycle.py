"""Real process checks for the Rust launcher's ownership ledger."""
import ctypes
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import unittest


LIFECYCLE = Path(__file__).resolve().parents[1] / "rust-service-lifecycle.ps1"
START = LIFECYCLE.parent / "start-rust-service.ps1"
STOP = LIFECYCLE.parent / "stop-rust-service.ps1"
REAL_EXE = LIFECYCLE.parents[1] / "target" / "debug" / "xuanyu-service.exe"
POWERSHELL = shutil.which("pwsh") or shutil.which("powershell")
GCC = shutil.which('gcc')


def quote(value):
    return "'" + str(value).replace("'", "''") + "'"


@unittest.skipUnless(os.name == "nt" and POWERSHELL, "Windows PowerShell required")
class RustProcessLifecycleTests(unittest.TestCase):
    def setUp(self):
        self.base = Path(tempfile.gettempdir()).resolve()
        self.directory = Path(tempfile.mkdtemp(prefix="xuanyu-rust-owner-", dir=self.base)).resolve()
        self.assertTrue(self.directory.is_relative_to(self.base) and self.directory != self.base)
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            self.port = sock.getsockname()[1]
        self.other = subprocess.Popen([sys.executable, "-c", "import time; time.sleep(30)"])
        self.handle = None
        self.record = None

    def tearDown(self):
        if self.handle:
            kernel = ctypes.WinDLL("kernel32", use_last_error=True)
            kernel.TerminateProcess.argtypes = (ctypes.c_void_p, ctypes.c_uint)
            kernel.WaitForSingleObject.argtypes = (ctypes.c_void_p, ctypes.c_ulong)
            kernel.CloseHandle.argtypes = (ctypes.c_void_p,)
            kernel.TerminateProcess(self.handle, 1)  # test-owned process handle only
            kernel.WaitForSingleObject(self.handle, 5000)
            kernel.CloseHandle(self.handle)
        if self.other.poll() is None:
            self.other.terminate()
        self.other.wait(timeout=5)
        if self.directory.is_relative_to(self.base) and self.directory != self.base and not self.directory.is_symlink():
            # Windows can signal the supervisor's exit before its job's child
            # has finished closing the inherited log handles.
            deadline = time.monotonic() + 5
            while True:
                try:
                    shutil.rmtree(self.directory)
                    break
                except OSError as error:
                    if getattr(error, "winerror", None) != 32 or time.monotonic() >= deadline:
                        raise
                    time.sleep(0.05)

    def shell(self, body):
        code = f"[Console]::OutputEncoding = [Text.UTF8Encoding]::new(); $ErrorActionPreference = 'Stop'; . {quote(LIFECYCLE)}; {body}"
        # A detached child can inherit a console pipe even with its own log
        # files, so capture the launcher's output in files rather than pipes.
        with tempfile.TemporaryFile() as stdout, tempfile.TemporaryFile() as stderr:
            result = subprocess.run([POWERSHELL, "-NoProfile", "-NonInteractive", "-Command", code],
                                    stdin=subprocess.DEVNULL, stdout=stdout, stderr=stderr, timeout=30)
            stdout.seek(0)
            stderr.seek(0)
            result.stdout = stdout.read().decode("utf-8", errors="replace")
            result.stderr = stderr.read().decode("utf-8", errors="replace")
            return result

    def arguments(self):
        return (f"-Workspace {quote(self.directory)} -DataDirectory {quote(self.directory)} "
                f"-Port {self.port} -Executable {quote(sys.executable)}")

    def ledger(self):
        return self.directory / ".data" / f"rust-service-{self.port}.process.json"

    def launch(self):
        result = self.shell(f"$r = Start-XuanyuRustManaged {self.arguments()} "
                            "-Arguments @('-c','import time; time.sleep(30)') "
                            "-WaitReady { param($p) Start-Sleep -Milliseconds 200 }; "
                            "$r | ConvertTo-Json -Compress")
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.record = json.loads(result.stdout.strip())
        kernel = ctypes.WinDLL("kernel32", use_last_error=True)
        kernel.OpenProcess.argtypes = (ctypes.c_ulong, ctypes.c_int, ctypes.c_ulong)
        kernel.OpenProcess.restype = ctypes.c_void_p
        self.handle = kernel.OpenProcess(0x00100001, False, self.record["pid"])
        self.assertTrue(self.handle)

    def process_exited(self, timeout_ms=0):
        kernel = ctypes.WinDLL("kernel32", use_last_error=True)
        kernel.WaitForSingleObject.argtypes = (ctypes.c_void_p, ctypes.c_ulong)
        kernel.WaitForSingleObject.restype = ctypes.c_ulong
        return kernel.WaitForSingleObject(self.handle, timeout_ms) == 0

    def test_launcher_crash_before_record_write_cleans_pending_service(self):
        marker = self.directory / 'pending.json'
        child_marker = self.directory / 'pending-children.json'
        child_code = ("import os,pathlib,subprocess,sys,time; "
                      "p=subprocess.Popen([sys.executable,'-c','import time; time.sleep(30)']); "
                      "pathlib.Path(sys.argv[1]).write_text(f'{os.getpid()} {p.pid}'); time.sleep(30)")
        code = f"""$ErrorActionPreference='Stop'; . {quote(LIFECYCLE)}
function Save-XuanyuRustRecord {{ param($Workspace,$Port,$Record)
    [IO.File]::WriteAllText({quote(marker)}, ($Record | ConvertTo-Json -Compress))
    Start-Sleep -Seconds 30
}}
Start-XuanyuRustManaged {self.arguments()} -Arguments @('-c',{quote(child_code)},{quote(child_marker)}) -WaitReady {{ param($p) }}
"""
        launcher = subprocess.Popen([POWERSHELL, '-NoProfile', '-NonInteractive', '-Command', code],
                                    stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        kernel = ctypes.WinDLL('kernel32', use_last_error=True)
        kernel.OpenProcess.argtypes = (ctypes.c_ulong, ctypes.c_int, ctypes.c_ulong)
        kernel.OpenProcess.restype = ctypes.c_void_p
        kernel.WaitForSingleObject.argtypes = (ctypes.c_void_p, ctypes.c_ulong)
        children = []
        try:
            deadline = time.monotonic() + 10
            while (not marker.exists() or not child_marker.exists()) and launcher.poll() is None and time.monotonic() < deadline:
                time.sleep(0.05)
            self.assertTrue(marker.exists() and child_marker.exists(), 'pending service did not reach record write')
            self.record = json.loads(marker.read_text())
            self.handle = kernel.OpenProcess(0x00100001, False, self.record['pid'])
            self.assertTrue(self.handle)
            for pid in map(int, child_marker.read_text().split()):
                handle = kernel.OpenProcess(0x00100001, False, pid)
                self.assertTrue(handle)
                children.append(handle)
            launcher.kill()
            launcher.wait(timeout=5)
            self.assertTrue(self.process_exited(5000), 'pending service survived launcher crash')
            kernel.WaitForSingleObject.argtypes = (ctypes.c_void_p, ctypes.c_ulong)
            for handle in children:
                self.assertEqual(kernel.WaitForSingleObject(handle, 5000), 0, 'pending descendant survived launcher crash')
            self.assertIsNone(self.other.poll(), 'unrelated process was stopped')
        finally:
            if launcher.poll() is None:
                launcher.kill()
                launcher.wait(timeout=5)
            kernel.TerminateProcess.argtypes = (ctypes.c_void_p, ctypes.c_uint)
            kernel.CloseHandle.argtypes = (ctypes.c_void_p,)
            for handle in children:
                kernel.TerminateProcess(handle, 1)
                kernel.WaitForSingleObject(handle, 5000)
                kernel.CloseHandle(handle)

    def test_launcher_crash_during_readiness_cleans_the_recorded_service(self):
        marker = self.directory / 'ready-pending'
        child_marker = self.directory / 'ready-child'
        child_code = "import os,pathlib,sys,time; pathlib.Path(sys.argv[1]).write_text(str(os.getpid())); time.sleep(30)"
        code = f"""$ErrorActionPreference='Stop'; . {quote(LIFECYCLE)}
Start-XuanyuRustManaged {self.arguments()} -Arguments @('-c',{quote(child_code)},{quote(child_marker)}) `
  -WaitReady {{ param($p) [IO.File]::WriteAllText({quote(marker)}, [string]$p.Id); Start-Sleep -Seconds 30 }}
"""
        launcher = subprocess.Popen([POWERSHELL, '-NoProfile', '-NonInteractive', '-Command', code],
                                    stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        child_handle = None
        try:
            deadline = time.monotonic() + 10
            while (not marker.exists() or not child_marker.exists()) and launcher.poll() is None and time.monotonic() < deadline:
                time.sleep(0.05)
            self.assertTrue(marker.exists() and child_marker.exists())
            self.assertTrue(self.ledger().exists(), 'identity was not saved before readiness')
            kernel = ctypes.WinDLL('kernel32', use_last_error=True)
            kernel.OpenProcess.argtypes = (ctypes.c_ulong, ctypes.c_int, ctypes.c_ulong)
            kernel.OpenProcess.restype = ctypes.c_void_p
            self.handle = kernel.OpenProcess(0x00100001, False, int(marker.read_text()))
            child_handle = kernel.OpenProcess(0x00100001, False, int(child_marker.read_text()))
            self.assertTrue(self.handle and child_handle)
            launcher.kill()
            launcher.wait(timeout=5)
            self.assertTrue(self.process_exited(5000), 'recorded supervisor survived launcher crash')
            kernel.WaitForSingleObject.argtypes = (ctypes.c_void_p, ctypes.c_ulong)
            self.assertEqual(kernel.WaitForSingleObject(child_handle, 5000), 0, 'service survived launcher crash')
            result = self.shell(f'Stop-XuanyuRustManaged {self.arguments()}')
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            self.assertFalse(self.ledger().exists())
            self.assertIsNone(self.other.poll())
        finally:
            if launcher.poll() is None:
                launcher.kill()
                launcher.wait(timeout=5)
            if child_handle:
                kernel.TerminateProcess.argtypes = (ctypes.c_void_p, ctypes.c_uint)
                kernel.CloseHandle.argtypes = (ctypes.c_void_p,)
                kernel.TerminateProcess(child_handle, 1)
                kernel.WaitForSingleObject(child_handle, 5000)
                kernel.CloseHandle(child_handle)

    def test_success_records_and_stops_only_matching_service(self):
        self.launch()
        self.assertTrue(self.ledger().is_file())
        result = self.shell(f"Stop-XuanyuRustManaged {self.arguments()}")
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertTrue(self.process_exited(5000))
        self.assertFalse(self.ledger().exists())
        self.assertIsNone(self.other.poll())

    def test_real_readiness_probe_restarts_listener_then_stops(self):
        server = self.directory / "ready-server.py"
        server.write_text("""from http.server import BaseHTTPRequestHandler, HTTPServer
import sys
class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        payload = b'{"readiness":true,"ephemeris":"ready"}'
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.end_headers()
        self.wfile.write(payload)
HTTPServer(('127.0.0.1', int(sys.argv[1])), Handler).serve_forever()
""", encoding="utf-8")
        result = self.shell(f". {quote(LIFECYCLE.parent / 'rust-service-readiness.ps1')}; "
                            f"$r=Start-XuanyuRustManaged {self.arguments()} "
                            f"-Arguments @('-u',{quote(server)},'{self.port}') "
                            f"-WaitReady {{ param($p) Wait-XuanyuRustReady -Process $p -Url 'http://127.0.0.1:{self.port}/health/ready' -TimeoutSeconds 10; $null=Get-XuanyuRustListenerProcessId $p {quote(sys.executable)} {self.port} }}; "
                            "$r | ConvertTo-Json -Compress")
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.record = json.loads(result.stdout.strip())
        kernel = ctypes.WinDLL("kernel32", use_last_error=True)
        kernel.OpenProcess.argtypes = (ctypes.c_ulong, ctypes.c_int, ctypes.c_ulong)
        kernel.OpenProcess.restype = ctypes.c_void_p
        self.handle = kernel.OpenProcess(0x00100001, False, self.record["pid"])
        self.assertTrue(self.handle)
        previous_handle = self.handle
        self.handle = None
        alternate = self.directory / "alternate-data"
        next_args = (f"-Workspace {quote(self.directory)} -DataDirectory {quote(alternate)} "
                     f"-Port {self.port} -Executable {quote(sys.executable)}")
        try:
            result = self.shell(f". {quote(LIFECYCLE.parent / 'rust-service-readiness.ps1')}; "
                                f"$r=Start-XuanyuRustManaged {next_args} "
                                f"-Arguments @('-u',{quote(server)},'{self.port}') "
                                f"-WaitReady {{ param($p) Wait-XuanyuRustReady -Process $p -Url 'http://127.0.0.1:{self.port}/health/ready' -TimeoutSeconds 10; $null=Get-XuanyuRustListenerProcessId $p {quote(sys.executable)} {self.port} }}; "
                                "$r | ConvertTo-Json -Compress")
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            self.record = json.loads(result.stdout.strip())
            self.handle = kernel.OpenProcess(0x00100001, False, self.record["pid"])
            self.assertTrue(self.handle)
            kernel.WaitForSingleObject.argtypes = (ctypes.c_void_p, ctypes.c_ulong)
            self.assertEqual(kernel.WaitForSingleObject(previous_handle, 5000), 0)
        finally:
            kernel.TerminateProcess.argtypes = (ctypes.c_void_p, ctypes.c_uint)
            kernel.CloseHandle.argtypes = (ctypes.c_void_p,)
            kernel.TerminateProcess(previous_handle, 1)
            kernel.CloseHandle(previous_handle)
        result = self.shell(f"Stop-XuanyuRustManaged {next_args}")
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertTrue(self.process_exited(5000))
        with socket.socket() as probe:
            probe.settimeout(1)
            self.assertNotEqual(probe.connect_ex(("127.0.0.1", self.port)), 0)
        self.assertIsNone(self.other.poll())

    def test_changed_start_time_refuses_to_stop_or_erase_record(self):
        self.launch()
        ledger = self.ledger()
        changed = dict(self.record, startedAt="2000-01-01T00:00:00.0000000Z")
        ledger.write_text(json.dumps(changed), encoding="utf-8")
        result = self.shell(f"Stop-XuanyuRustManaged {self.arguments()}")
        self.assertNotEqual(result.returncode, 0)
        self.assertFalse(self.process_exited())
        self.assertTrue(ledger.exists())
        self.assertIsNone(self.other.poll())

    def test_stop_with_wrong_data_directory_preserves_the_service(self):
        self.launch()
        alternate = self.directory / "other-data"
        args = (f"-Workspace {quote(self.directory)} -DataDirectory {quote(alternate)} "
                f"-Port {self.port} -Executable {quote(sys.executable)}")
        result = self.shell(f"Stop-XuanyuRustManaged {args}")
        self.assertNotEqual(result.returncode, 0)
        self.assertFalse(self.process_exited())
        self.assertTrue(self.ledger().exists())
        self.assertIsNone(self.other.poll())

    def test_start_replaces_the_previous_recorded_service(self):
        self.launch()
        previous_handle = self.handle
        previous_pid = self.record["pid"]
        self.handle = None
        try:
            self.launch()
            self.assertNotEqual(self.record["pid"], previous_pid)
            kernel = ctypes.WinDLL("kernel32", use_last_error=True)
            kernel.WaitForSingleObject.argtypes = (ctypes.c_void_p, ctypes.c_ulong)
            self.assertEqual(kernel.WaitForSingleObject(previous_handle, 5000), 0, "old service survived replacement")
            self.assertFalse(self.process_exited())
            self.assertIsNone(self.other.poll())
        finally:
            kernel = ctypes.WinDLL("kernel32", use_last_error=True)
            kernel.TerminateProcess.argtypes = (ctypes.c_void_p, ctypes.c_uint)
            kernel.CloseHandle.argtypes = (ctypes.c_void_p,)
            kernel.TerminateProcess(previous_handle, 1)
            kernel.CloseHandle(previous_handle)

    def test_replacement_is_per_port_even_when_data_directory_changes(self):
        self.launch()
        previous_handle = self.handle
        self.handle = None
        alternate = self.directory / "alternate-data"
        args = (f"-Workspace {quote(self.directory)} -DataDirectory {quote(alternate)} "
                f"-Port {self.port} -Executable {quote(sys.executable)}")
        try:
            result = self.shell(f"$r=Start-XuanyuRustManaged {args} "
                                "-Arguments @('-c','import time; time.sleep(30)') "
                                "-WaitReady { param($p) Start-Sleep -Milliseconds 200 }; $r | ConvertTo-Json -Compress")
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            new_record = json.loads(result.stdout.strip())
            kernel = ctypes.WinDLL("kernel32", use_last_error=True)
            kernel.OpenProcess.argtypes = (ctypes.c_ulong, ctypes.c_int, ctypes.c_ulong)
            kernel.OpenProcess.restype = ctypes.c_void_p
            kernel.WaitForSingleObject.argtypes = (ctypes.c_void_p, ctypes.c_ulong)
            self.handle = kernel.OpenProcess(0x00100001, False, new_record["pid"])
            self.assertTrue(self.handle)
            self.assertEqual(kernel.WaitForSingleObject(previous_handle, 5000), 0,
                             "old service survived when the data directory changed")
            self.assertFalse(self.process_exited())
            self.assertIsNone(self.other.poll())
        finally:
            kernel = ctypes.WinDLL("kernel32", use_last_error=True)
            kernel.TerminateProcess.argtypes = (ctypes.c_void_p, ctypes.c_uint)
            kernel.CloseHandle.argtypes = (ctypes.c_void_p,)
            kernel.TerminateProcess(previous_handle, 1)
            kernel.CloseHandle(previous_handle)

    def test_failed_readiness_terminates_child_and_removes_ledger(self):
        marker = self.directory / "child-pid"
        result = self.shell(f"try {{ Start-XuanyuRustManaged {self.arguments()} "
                            "-Arguments @('-c','import time; time.sleep(30)') "
                            f"-WaitReady {{ param($p) [IO.File]::WriteAllText({quote(marker)}, [string]$p.Id); "
                            "throw 'readiness failed' } } catch { exit 7 }; exit 9")
        self.assertEqual(result.returncode, 7, result.stdout + result.stderr)
        pid = int(marker.read_text())
        check = self.shell(f"if (Get-Process -Id {pid} -ErrorAction SilentlyContinue) {{ exit 4 }}")
        self.assertEqual(check.returncode, 0, check.stderr)
        self.assertFalse(self.ledger().exists())
        self.assertIsNone(self.other.poll())

    def test_failed_record_write_terminates_the_new_child(self):
        marker = self.directory / "child-pid"
        result = self.shell(f"function Save-XuanyuRustRecord {{ param($DataDirectory,$Port,$Record) "
                            f"[IO.File]::WriteAllText({quote(marker)}, [string]$Record.pid); throw 'write failed' }}; "
                            f"try {{ Start-XuanyuRustManaged {self.arguments()} "
                            "-Arguments @('-c','import time; time.sleep(30)') "
                            "-WaitReady { param($p) }; exit 9 } catch { exit 7 }")
        self.assertEqual(result.returncode, 7, result.stdout + result.stderr)
        pid = int(marker.read_text())
        check = self.shell(f"if (Get-Process -Id {pid} -ErrorAction SilentlyContinue) {{ exit 4 }}")
        self.assertEqual(check.returncode, 0, check.stderr)
        self.assertIsNone(self.other.poll())

    def test_record_write_never_overwrites_an_existing_ledger(self):
        self.ledger().parent.mkdir()
        original = b'existing record must remain intact'
        self.ledger().write_bytes(original)
        result = self.shell(f"try {{ Save-XuanyuRustRecord {quote(self.directory)} {self.port} "
                            "([pscustomobject]@{pid=123}); exit 9 } catch { exit 7 }")
        self.assertEqual(result.returncode, 7, result.stdout + result.stderr)
        self.assertEqual(self.ledger().read_bytes(), original)
        self.assertEqual(list(self.ledger().parent.glob('rust-owner-*.tmp')), [])

    def test_busy_port_is_left_untouched(self):
        with socket.socket() as listener:
            listener.bind(("127.0.0.1", self.port))
            listener.listen(1)
            result = self.shell(f"try {{ Start-XuanyuRustManaged {self.arguments()} "
                                "-Arguments @('-c','import time; time.sleep(30)') "
                                "-WaitReady { param($p) }; exit 9 } catch { exit 7 }")
            self.assertEqual(result.returncode, 7, result.stdout + result.stderr)
            self.assertFalse(self.ledger().exists())
            self.assertGreater(listener.fileno(), 0)
        self.assertIsNone(self.other.poll())

    def test_ready_listener_from_an_unrelated_process_is_not_accepted(self):
        with socket.socket() as listener:
            listener.bind(('127.0.0.1', self.port))
            listener.listen(1)
            result = self.shell(f"$p=Get-Process -Id {self.other.pid}; "
                                f"try {{ Get-XuanyuRustListenerProcessId $p {quote(sys.executable)} {self.port}; exit 9 }} "
                                "catch { exit 7 }")
            self.assertEqual(result.returncode, 7, result.stdout + result.stderr)
            with socket.create_connection(('127.0.0.1', self.port), timeout=2):
                pass
            self.assertIsNone(self.other.poll())

    @unittest.skipUnless(REAL_EXE.is_file(), "build the Rust service for integration")
    def test_entry_script_leaves_no_service_when_storage_is_invalid(self):
        workspace = self.directory / "isolated-project"
        scripts = workspace / "scripts"
        scripts.mkdir(parents=True)
        for name in ("start-rust-service.ps1", "rust-service-lifecycle.ps1", "rust-service-readiness.ps1",
                     "local-processes.ps1", "owned-handoff.ps1", "run-owned.py"):
            shutil.copyfile(LIFECYCLE.parent / name, scripts / name)
        executable = workspace / "target/debug/xuanyu-service.exe"
        executable.parent.mkdir(parents=True)
        try:
            os.link(REAL_EXE, executable)
        except OSError:  # hard links cannot cross volumes
            shutil.copyfile(REAL_EXE, executable)
        invalid = self.directory / "invalid-data"
        invalid.mkdir()
        (invalid / "xuanyu.db").mkdir()  # a directory cannot be opened as the DB file
        result = self.shell(f"try {{ & {quote(scripts / 'start-rust-service.ps1')} -DataDirectory {quote(invalid)} -Port {self.port}; exit 8 }} "
                            "catch { exit 7 }")
        self.assertEqual(result.returncode, 7, result.stdout + result.stderr)
        self.assertFalse((workspace / ".data" / f"rust-service-{self.port}.process.json").exists())
        error_log = workspace / ".data" / "logs" / f"rust-service-{self.port}.err.log"
        self.assertTrue(error_log.is_file())
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", self.port))
        self.assertIsNone(self.other.poll())

    def test_stop_entry_rejects_record_for_a_different_executable(self):
        self.launch()
        scripts = self.directory / "scripts"
        scripts.mkdir()
        for name in ("stop-rust-service.ps1", "rust-service-lifecycle.ps1", "owned-handoff.ps1"):
            shutil.copyfile(LIFECYCLE.parent / name, scripts / name)
        result = self.shell(f"& {quote(scripts / 'stop-rust-service.ps1')} -DataDirectory {quote(self.directory)} -Port {self.port}")
        self.assertNotEqual(result.returncode, 0)
        self.assertFalse(self.process_exited())
        self.assertIsNone(self.other.poll())

    @unittest.skipUnless(GCC, 'C compiler required for the isolated entry-point test')
    def test_entry_scripts_start_and_stop_a_verified_listener(self):
        self.verify_entry_scripts_for_profile(release=False)

    @unittest.skipUnless(GCC, 'C compiler required for the isolated entry-point test')
    def test_release_entry_scripts_require_the_matching_profile_to_stop(self):
        self.verify_entry_scripts_for_profile(release=True)

    def verify_entry_scripts_for_profile(self, release):
        workspace = self.directory / 'entry-fixture'
        scripts = workspace / 'scripts'
        scripts.mkdir(parents=True)
        for name in ('start-rust-service.ps1', 'stop-rust-service.ps1', 'rust-service-lifecycle.ps1',
                     'rust-service-readiness.ps1', 'local-processes.ps1', 'owned-handoff.ps1', 'run-owned.py'):
            shutil.copyfile(LIFECYCLE.parent / name, scripts / name)
        profile = 'release' if release else 'debug'
        executable = workspace / 'target' / profile / 'xuanyu-service.exe'
        executable.parent.mkdir(parents=True)
        source = workspace / 'listener.c'
        source.write_text(r'''#include <winsock2.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
int main(void) {
    WSADATA data; if (WSAStartup(MAKEWORD(2,2), &data)) return 1;
    const char *address = getenv("XUANYU_RUST_ADDR");
    const char *colon = address ? strrchr(address, ':') : NULL;
    if (!colon) return 2;
    SOCKET server = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
    struct sockaddr_in addr = {0}; addr.sin_family = AF_INET;
    addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK); addr.sin_port = htons((u_short)atoi(colon + 1));
    if (bind(server, (struct sockaddr *)&addr, sizeof(addr)) || listen(server, 4)) return 3;
    const char *body = "{\"readiness\":true,\"ephemeris\":\"ready\"}";
    char response[512];
    int count = snprintf(response, sizeof(response), "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: %d\r\nConnection: close\r\n\r\n%s", (int)strlen(body), body);
    for (;;) { SOCKET client = accept(server, NULL, NULL); if (client == INVALID_SOCKET) return 4;
        char request[1024]; recv(client, request, sizeof(request), 0); send(client, response, count, 0); closesocket(client); }
}
''', encoding='utf-8')
        compiled = subprocess.run([GCC, str(source), '-o', str(executable), '-lws2_32'],
                                  capture_output=True, text=True, timeout=30)
        self.assertEqual(compiled.returncode, 0, compiled.stdout + compiled.stderr)
        data = self.directory / 'entry-data'
        start = scripts / 'start-rust-service.ps1'
        stop = scripts / 'stop-rust-service.ps1'
        child_handle = None
        try:
            profile_arg = ' -Release' if release else ''
            result = self.shell(f"$r=& {quote(start)} -DataDirectory {quote(data)} -Port {self.port}{profile_arg}; $r | ConvertTo-Json -Compress")
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            record = json.loads(result.stdout.strip())
            self.assertGreater(record['ProcessId'], 0)
            self.assertNotEqual(record['ProcessId'], record['SupervisorProcessId'])
            kernel = ctypes.WinDLL('kernel32', use_last_error=True)
            kernel.OpenProcess.argtypes = (ctypes.c_ulong, ctypes.c_int, ctypes.c_ulong)
            kernel.OpenProcess.restype = ctypes.c_void_p
            kernel.WaitForSingleObject.argtypes = (ctypes.c_void_p, ctypes.c_ulong)
            self.handle = kernel.OpenProcess(0x00100001, False, record['SupervisorProcessId'])
            child_handle = kernel.OpenProcess(0x00100001, False, record['ProcessId'])
            self.assertTrue(self.handle and child_handle)
            if release:
                wrong = self.shell(f"& {quote(stop)} -DataDirectory {quote(data)} -Port {self.port}")
                self.assertNotEqual(wrong.returncode, 0, 'debug stop must not claim the release service')
                self.assertFalse(self.process_exited(), 'wrong profile stopped the release service')
            result = self.shell(f"& {quote(stop)} -DataDirectory {quote(data)} -Port {self.port}{profile_arg}")
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            self.assertTrue(self.process_exited(5000))
            self.assertEqual(kernel.WaitForSingleObject(child_handle, 5000), 0)
            self.assertFalse((workspace / '.data' / f'rust-service-{self.port}.process.json').exists())
            self.assertIsNone(self.other.poll())
        finally:
            if (workspace / '.data' / f'rust-service-{self.port}.process.json').exists():
                self.shell(f"& {quote(stop)} -DataDirectory {quote(data)} -Port {self.port}{profile_arg}")
            if child_handle:
                kernel.TerminateProcess.argtypes = (ctypes.c_void_p, ctypes.c_uint)
                kernel.CloseHandle.argtypes = (ctypes.c_void_p,)
                kernel.TerminateProcess(child_handle, 1)
                kernel.WaitForSingleObject(child_handle, 5000)
                kernel.CloseHandle(child_handle)


if __name__ == "__main__":
    unittest.main()
