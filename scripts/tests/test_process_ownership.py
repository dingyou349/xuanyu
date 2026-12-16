import ctypes
from datetime import datetime, timezone
import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path


SCRIPT = Path(__file__).resolve().parents[1] / "local-processes.ps1"
POWERSHELL = shutil.which("pwsh") or "powershell"


class ProcessOwnershipTests(unittest.TestCase):
    def verify(self, changes="", expected=True):
        self.assertTrue(SCRIPT.is_file(), "Owned-process validation is not implemented")
        script_path = str(SCRIPT).replace("'", "''")
        code = f"""
            . '{script_path}'
            $workspace = 'C:\\work\\xuanyu'
            $record = [pscustomobject]@{{pid=741; exe='C:\\tools\\java.exe'; startedAt='2026-10-01T12:00:00Z'}}
            $live = [pscustomobject]@{{ProcessId=741; ExecutablePath='C:\\tools\\java.exe'; CreationDate=[datetime]'2026-10-01T12:00:00Z'; CommandLine='java -Dhorosa.mobile.owner=horosa-mobile -jar C:\\work\\xuanyu\\backend\\target\\horosa-mobile-backend.jar'}}
            {changes}
            $result = Test-ProcessOwnership -Record $record -Live $live -Workspace $workspace
            if ($result -eq ${str(expected).lower()}) {{ exit 0 }} else {{ exit 9 }}
        """
        completed = subprocess.run([POWERSHELL, "-NoProfile", "-NonInteractive", "-Command", code], capture_output=True, text=True)
        self.assertEqual(completed.returncode, 0, completed.stdout + completed.stderr)

    def test_matches_owned_process_identity(self):
        self.verify()

    def test_pid_reused_by_new_process_is_rejected(self):
        self.verify("$live.CreationDate = [datetime]'2026-10-02T12:00:00Z'", False)

    def test_reused_pid_half_a_second_later_is_rejected(self):
        self.verify("$live.CreationDate = ([datetime]'2026-10-01T12:00:00Z').AddMilliseconds(500)", False)

    def test_unrelated_application_in_same_workspace_is_rejected(self):
        self.verify("$live.CommandLine = 'java -jar C:\\work\\xuanyu\\unrelated.jar'", False)

    def test_marker_in_another_workspace_is_rejected(self):
        self.verify("$live.CommandLine = 'java -Dhorosa.mobile.owner=horosa-mobile -jar C:\\work\\other\\backend.jar'", False)

    def test_cloud_service_entry_is_owned_only_at_its_exact_path(self):
        setup = ("$record.exe = 'C:\\work\\xuanyu\\backend\\cloud-go\\dist\\xuanyu-cloud.exe'; $live.ExecutablePath = $record.exe; "
                 "$live.CommandLine = '\"C:\\work\\xuanyu\\backend\\cloud-go\\dist\\xuanyu-cloud.exe\"'")
        self.verify(setup)
        self.verify(setup + "; $live.CommandLine = $live.CommandLine.Replace('\"', '')")
        self.verify(setup + "; $workspace = 'C:\\work\\other'", False)
        self.verify(setup + "; $live.CommandLine = $live.CommandLine.Replace('xuanyu-cloud.exe', 'xuanyu-cloud.exe.backup')", False)

    def test_changed_executable_is_rejected(self):
        self.verify("$live.ExecutablePath = 'C:\\other\\java.exe'", False)

    def test_empty_command_line_is_rejected(self):
        self.verify("$live.CommandLine = $null", False)

    def test_missing_process_is_rejected(self):
        self.verify("$live = $null", False)

    def test_port_check_fails_closed_when_a_listener_exists_even_if_provider_returns_nothing(self):
        with socket.socket() as listener:
            listener.bind(('127.0.0.1', 0))
            listener.listen(1)
            port = listener.getsockname()[1]
            script_path = str(SCRIPT).replace("'", "''")
            code = f"""$ErrorActionPreference='Stop'; . '{script_path}'
function Get-NetTCPConnection {{ param($State,$LocalPort,$ErrorAction) }}
try {{ Wait-XuanyuPortsReleased @({port}) -TimeoutSeconds 0; exit 9 }} catch {{ exit 7 }}
"""
            result = subprocess.run([POWERSHELL, '-NoProfile', '-NonInteractive', '-Command', code],
                                    stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=10)
            self.assertEqual(result.returncode, 7, 'occupied port was treated as free')
            with socket.create_connection(('127.0.0.1', port), timeout=2):
                pass

    @unittest.skipUnless(sys.platform == "win32", "Windows process ownership")
    def test_state_write_failure_stops_the_new_child(self):
        with tempfile.TemporaryDirectory(prefix="xuanyu-owner-test-") as directory:
            root = Path(directory).resolve()
            base = Path(tempfile.gettempdir()).resolve()
            self.assertTrue(root.is_relative_to(base) and root != base and not root.is_symlink())
            marker = root / "child.pid"
            script_path = str(SCRIPT).replace("'", "''")
            executable = sys.executable.replace("'", "''")
            workspace = str(root).replace("'", "''")
            marker_path = str(marker).replace("'", "''")
            code = f"""
                $ErrorActionPreference = 'Stop'
                . '{script_path}'
                function Save-XuanyuProcessState {{
                    param($Workspace, $Records)
                    [IO.File]::WriteAllText('{marker_path}', ($Records[-1] | ConvertTo-Json -Compress))
                    throw 'synthetic state failure'
                }}
                try {{ Start-XuanyuOwnedProcess '{workspace}' 'web' '{executable}' @('-c','import time; time.sleep(30)') '{workspace}'; exit 9 }}
                catch {{ exit 7 }}
            """
            with tempfile.TemporaryFile() as output:
                result = subprocess.run([POWERSHELL, "-NoProfile", "-NonInteractive", "-Command", code],
                                        stdin=subprocess.DEVNULL, stdout=output, stderr=output, timeout=15)
                output.seek(0)
                diagnostic = output.read()
            self.assertEqual(result.returncode, 7, diagnostic)
            self.assertTrue(marker.exists(), "state write did not reach the launched child")
            record = json.loads(marker.read_text())
            kernel = ctypes.WinDLL("kernel32", use_last_error=True)
            kernel.OpenProcess.argtypes = (ctypes.c_ulong, ctypes.c_int, ctypes.c_ulong)
            kernel.OpenProcess.restype = ctypes.c_void_p
            kernel.CloseHandle.argtypes = (ctypes.c_void_p,)
            kernel.TerminateProcess.argtypes = (ctypes.c_void_p, ctypes.c_uint)
            kernel.WaitForSingleObject.argtypes = (ctypes.c_void_p, ctypes.c_ulong)
            kernel.GetProcessTimes.argtypes = (ctypes.c_void_p,) + (ctypes.POINTER(ctypes.c_ulonglong),) * 4
            kernel.QueryFullProcessImageNameW.argtypes = (ctypes.c_void_p, ctypes.c_ulong,
                                                          ctypes.c_wchar_p, ctypes.POINTER(ctypes.c_ulong))
            handle = kernel.OpenProcess(0x00101001, False, record["pid"])
            if handle:
                try:
                    if kernel.WaitForSingleObject(handle, 0) == 0:
                        return
                    created, exited, kernel_time, user_time = (ctypes.c_ulonglong() for _ in range(4))
                    self.assertTrue(kernel.GetProcessTimes(handle, ctypes.byref(created), ctypes.byref(exited),
                                                           ctypes.byref(kernel_time), ctypes.byref(user_time)))
                    path = ctypes.create_unicode_buffer(32768)
                    size = ctypes.c_ulong(len(path))
                    self.assertTrue(kernel.QueryFullProcessImageNameW(handle, 0, path, ctypes.byref(size)))
                    stamp = datetime.fromisoformat(record["startedAt"].replace("Z", "+00:00"))
                    elapsed = stamp - datetime(1601, 1, 1, tzinfo=timezone.utc)
                    expected_ticks = (elapsed.days * 86400 + elapsed.seconds) * 10000000 + elapsed.microseconds * 10
                    same_child = (os.path.normcase(path.value) == os.path.normcase(sys.executable)
                                  and abs(created.value - expected_ticks) < 10)
                    if same_child:
                        try:
                            self.assertEqual(kernel.WaitForSingleObject(handle, 0), 0,
                                             "child survived its failed state write")
                        finally:
                            kernel.TerminateProcess(handle, 1)
                            kernel.WaitForSingleObject(handle, 5000)
                finally:
                    kernel.CloseHandle(handle)

    def test_failed_state_write_preserves_the_previous_records(self):
        with tempfile.TemporaryDirectory(prefix="xuanyu-owner-state-") as directory:
            root = Path(directory).resolve()
            base = Path(tempfile.gettempdir()).resolve()
            self.assertTrue(root.is_relative_to(base) and root != base and not root.is_symlink())
            (root / ".data").mkdir()
            state = root / ".data/owned-processes.json"
            original = json.dumps({"workspace": str(root), "processes": [{"pid": 123, "name": "old"}]})
            state.write_text(original, encoding="utf-8")
            quote = lambda value: "'" + str(value).replace("'", "''") + "'"
            code = f"""
                $ErrorActionPreference='Stop'; . {quote(SCRIPT)}
                function Set-Content {{
                    param([Parameter(ValueFromPipeline=$true)]$InputObject, [string]$LiteralPath, $Encoding)
                    process {{ [IO.File]::WriteAllText($LiteralPath, 'partial'); throw 'simulated disk write failure' }}
                }}
                try {{ Save-XuanyuProcessState {quote(root)} @([pscustomobject]@{{pid=456;name='new'}}); exit 9 }}
                catch {{ exit 7 }}
            """
            result = subprocess.run([POWERSHELL, "-NoProfile", "-NonInteractive", "-Command", code],
                                    stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=10)
            self.assertEqual(result.returncode, 7)
            self.assertEqual(state.read_text(encoding="utf-8"), original)
            self.assertEqual(list((root / ".data").glob("*.tmp")), [])

    @unittest.skipUnless(sys.platform == "win32", "Windows process ownership")
    def test_concurrent_local_operations_wait_for_the_same_workspace_lock(self):
        with tempfile.TemporaryDirectory(prefix="xuanyu-owner-lock-") as directory:
            root = Path(directory).resolve()
            base = Path(tempfile.gettempdir()).resolve()
            self.assertTrue(root.is_relative_to(base) and root != base and not root.is_symlink())
            first, second, release = (root / name for name in ("first", "second", "release"))
            quote = lambda value: "'" + str(value).replace("'", "''") + "'"
            code1 = f"""$ErrorActionPreference='Stop'; . {quote(SCRIPT)}; $lock=Enter-XuanyuLocalLock {quote(root)}
              try {{ [IO.File]::WriteAllText({quote(first)},'ready'); while (-not (Test-Path {quote(release)})) {{ Start-Sleep -Milliseconds 50 }} }}
              finally {{ Exit-XuanyuLocalLock $lock }}"""
            code2 = f"""$ErrorActionPreference='Stop'; . {quote(SCRIPT)}; $lock=Enter-XuanyuLocalLock {quote(root)}
              try {{ [IO.File]::WriteAllText({quote(second)},'ready') }} finally {{ Exit-XuanyuLocalLock $lock }}"""
            processes = []
            try:
                processes.append(subprocess.Popen([POWERSHELL, "-NoProfile", "-NonInteractive", "-Command", code1],
                                                  stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL))
                deadline = time.monotonic() + 8
                while not first.exists() and processes[0].poll() is None and time.monotonic() < deadline:
                    time.sleep(0.05)
                self.assertTrue(first.exists(), "first operation failed to acquire the lock")
                processes.append(subprocess.Popen([POWERSHELL, "-NoProfile", "-NonInteractive", "-Command", code2],
                                                  stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL))
                time.sleep(0.5)
                self.assertFalse(second.exists(), "second operation bypassed the lock")
                release.touch()
                self.assertEqual(processes[0].wait(timeout=8), 0)
                self.assertEqual(processes[1].wait(timeout=8), 0)
                self.assertTrue(second.exists())
            finally:
                for process in processes:
                    if process.poll() is None:
                        process.kill()
                        process.wait(timeout=5)


if __name__ == "__main__":
    unittest.main()
