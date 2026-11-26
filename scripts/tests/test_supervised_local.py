"""Stopping the managed local web service must also stop its descendants."""
import ctypes
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import time
import unittest


SCRIPTS = Path(__file__).resolve().parents[1]
POWERSHELL = shutil.which("pwsh") or shutil.which("powershell")
NODE = shutil.which("node")


def quote(value):
    return "'" + str(value).replace("'", "''") + "'"


@unittest.skipUnless(os.name == "nt" and NODE and POWERSHELL, "Windows, Node and PowerShell required")
class SupervisedLocalTests(unittest.TestCase):
    def test_launcher_crash_before_readiness_handoff_cleans_recorded_tree(self):
        base = Path(tempfile.gettempdir()).resolve()
        root = Path(tempfile.mkdtemp(prefix='horosa-local-ready-', dir=base)).resolve()
        self.assertTrue(root.is_relative_to(base) and root != base and not root.is_symlink())
        (root / 'scripts').mkdir()
        shutil.copyfile(SCRIPTS / 'run-owned.py', root / 'scripts/run-owned.py')
        child_marker = root / 'children.json'
        record_marker = root / 'record.json'
        child = root / 'service.js'
        child.write_text("""const fs=require('fs');
const child=require('child_process').spawn(process.execPath, ['-e','setInterval(()=>{},1000)'], {stdio:'ignore'});
fs.writeFileSync(process.argv[2],JSON.stringify([process.pid,child.pid])); setInterval(()=>{},1000);
""", encoding='utf-8')
        code = f"""$ErrorActionPreference='Stop'; . {quote(SCRIPTS / 'local-processes.ps1')}
$record=Start-HorosaOwnedProcess -Workspace {quote(root)} -Name 'web' -Executable {quote(NODE)} `
  -Arguments @({quote(child)},{quote(child_marker)}) -WorkingDirectory {quote(root)} -Supervisor {quote(sys.executable)}
[IO.File]::WriteAllText({quote(record_marker)}, ($record | ConvertTo-Json -Compress)); Start-Sleep -Seconds 30
"""
        launcher = subprocess.Popen([POWERSHELL, '-NoProfile', '-NonInteractive', '-Command', code],
                                    stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        other = subprocess.Popen([sys.executable, '-c', 'import time; time.sleep(30)'])
        kernel = ctypes.WinDLL('kernel32', use_last_error=True)
        kernel.OpenProcess.argtypes = (ctypes.c_ulong, ctypes.c_int, ctypes.c_ulong)
        kernel.OpenProcess.restype = ctypes.c_void_p
        kernel.WaitForSingleObject.argtypes = (ctypes.c_void_p, ctypes.c_ulong)
        kernel.TerminateProcess.argtypes = (ctypes.c_void_p, ctypes.c_uint)
        kernel.CloseHandle.argtypes = (ctypes.c_void_p,)
        handles = []
        try:
            deadline = time.monotonic() + 10
            while (not record_marker.exists() or not child_marker.exists()) and launcher.poll() is None and time.monotonic() < deadline:
                time.sleep(0.05)
            self.assertTrue(record_marker.exists() and child_marker.exists())
            self.assertTrue((root / '.data/owned-processes.json').exists())
            pids = [json.loads(record_marker.read_text())['pid'], *json.loads(child_marker.read_text())]
            for pid in pids:
                handle = kernel.OpenProcess(0x00100001, False, pid)
                self.assertTrue(handle)
                handles.append(handle)
            launcher.kill()
            launcher.wait(timeout=5)
            for handle in handles:
                self.assertEqual(kernel.WaitForSingleObject(handle, 5000), 0, 'recorded pending process survived')
            self.assertIsNone(other.poll())
        finally:
            if launcher.poll() is None:
                launcher.kill()
                launcher.wait(timeout=5)
            for handle in handles:
                kernel.TerminateProcess(handle, 1)
                kernel.WaitForSingleObject(handle, 5000)
                kernel.CloseHandle(handle)
            if other.poll() is None:
                other.terminate()
            other.wait(timeout=5)
            if root.is_relative_to(base) and root != base and not root.is_symlink():
                shutil.rmtree(root)

    def test_launcher_crash_before_state_save_cleans_the_pending_service_tree(self):
        base = Path(tempfile.gettempdir()).resolve()
        root = Path(tempfile.mkdtemp(prefix="horosa-local-handoff-", dir=base)).resolve()
        self.assertTrue(root.is_relative_to(base) and root != base and not root.is_symlink())
        (root / "scripts").mkdir()
        shutil.copyfile(SCRIPTS / "run-owned.py", root / "scripts/run-owned.py")
        marker = root / "children.json"
        record_file = root / "record.json"
        child = root / "service.js"
        child.write_text("""const fs = require('fs');
const child = require('child_process').spawn(process.execPath, ['-e', 'setInterval(()=>{},1000)'], {stdio:'ignore'});
fs.writeFileSync(process.argv[2], JSON.stringify([process.pid, child.pid]));
setInterval(()=>{},1000);
""", encoding="utf-8")
        code = f"""$ErrorActionPreference='Stop'; . {quote(SCRIPTS / 'local-processes.ps1')}
function Save-HorosaProcessState {{ param($Workspace, $Records)
    [IO.File]::WriteAllText({quote(record_file)}, ($Records[-1] | ConvertTo-Json -Compress))
    Start-Sleep -Seconds 30
}}
Start-HorosaOwnedProcess -Workspace {quote(root)} -Name 'web' -Executable {quote(NODE)} `
  -Arguments @({quote(child)},{quote(marker)}) -WorkingDirectory {quote(root)} -Supervisor {quote(sys.executable)}
"""
        launcher = subprocess.Popen([POWERSHELL, '-NoProfile', '-NonInteractive', '-Command', code],
                                    stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        other = subprocess.Popen([sys.executable, '-c', 'import time; time.sleep(30)'])
        kernel = ctypes.WinDLL('kernel32', use_last_error=True)
        kernel.OpenProcess.argtypes = (ctypes.c_ulong, ctypes.c_int, ctypes.c_ulong)
        kernel.OpenProcess.restype = ctypes.c_void_p
        kernel.WaitForSingleObject.argtypes = (ctypes.c_void_p, ctypes.c_ulong)
        kernel.CloseHandle.argtypes = (ctypes.c_void_p,)
        kernel.TerminateProcess.argtypes = (ctypes.c_void_p, ctypes.c_uint)
        handles = []
        try:
            deadline = time.monotonic() + 10
            while (not marker.exists() or not record_file.exists()) and launcher.poll() is None and time.monotonic() < deadline:
                time.sleep(0.05)
            self.assertTrue(marker.exists() and record_file.exists(), 'pending service did not start')
            pids = [json.loads(record_file.read_text())['pid'], *json.loads(marker.read_text())]
            for pid in pids:
                handle = kernel.OpenProcess(0x00100001, False, pid)
                self.assertTrue(handle)
                handles.append(handle)
            launcher.kill()
            launcher.wait(timeout=5)
            for handle in handles:
                self.assertEqual(kernel.WaitForSingleObject(handle, 5000), 0, 'pending process survived launcher crash')
            self.assertIsNone(other.poll(), 'unrelated process was stopped')
        finally:
            if launcher.poll() is None:
                launcher.kill()
                launcher.wait(timeout=5)
            for handle in handles:
                kernel.TerminateProcess(handle, 1)  # test-owned processes only
                kernel.WaitForSingleObject(handle, 5000)
                kernel.CloseHandle(handle)
            if other.poll() is None:
                other.terminate()
            other.wait(timeout=5)
            if root.is_relative_to(base) and root != base and not root.is_symlink():
                shutil.rmtree(root)

    def test_stop_local_stops_the_service_tree_and_preserves_unrelated_process(self):
        base = Path(tempfile.gettempdir()).resolve()
        root = Path(tempfile.mkdtemp(prefix="horosa local tree ", dir=base)).resolve()
        self.assertTrue(root.is_relative_to(base) and root != base)
        (root / "scripts").mkdir()
        shutil.copyfile(SCRIPTS / "run-owned.py", root / "scripts/run-owned.py")
        vite = root / "web/node_modules/vite/bin/vite.js"
        vite.parent.mkdir(parents=True)
        marker = root / "pids.json"
        vite.write_text("""const fs = require('fs');
const child = require('child_process').spawn(process.execPath, ['-e', 'setInterval(()=>{},1000)'], {stdio:'ignore', detached:true});
fs.writeFileSync(process.argv[2], JSON.stringify([process.pid, child.pid]));
setInterval(()=>{},1000);
""", encoding="utf-8")
        other = subprocess.Popen([sys.executable, "-c", "import time; time.sleep(45)"])
        handles = []
        kernel = ctypes.WinDLL("kernel32", use_last_error=True)
        kernel.OpenProcess.argtypes = (ctypes.c_ulong, ctypes.c_int, ctypes.c_ulong)
        kernel.OpenProcess.restype = ctypes.c_void_p
        kernel.WaitForSingleObject.argtypes = (ctypes.c_void_p, ctypes.c_ulong)
        kernel.CloseHandle.argtypes = (ctypes.c_void_p,)
        kernel.TerminateProcess.argtypes = (ctypes.c_void_p, ctypes.c_uint)

        def shell(body):
            with tempfile.TemporaryFile() as output:
                code = f"$ErrorActionPreference='Stop'; . {quote(SCRIPTS / 'local-processes.ps1')}; {body}"
                result = subprocess.run([POWERSHELL, "-NoProfile", "-NonInteractive", "-Command", code],
                                        stdin=subprocess.DEVNULL, stdout=output, stderr=output, timeout=20)
                output.seek(0)
                return result.returncode, output.read().decode(errors="replace")

        try:
            rc, diagnostic = shell(f"Start-HorosaOwnedProcess -Workspace {quote(root)} -Name 'web' "
                                   f"-Executable {quote(NODE)} -Arguments @({quote(vite)},{quote(marker)}) "
                                   f"-WorkingDirectory {quote(root)} -Supervisor {quote(sys.executable)} | Out-Null; "
                                   "Complete-HorosaLocalHandoffs; Close-HorosaLocalHandoffs")
            self.assertEqual(rc, 0, diagnostic)
            deadline = time.monotonic() + 10
            while not marker.exists() and time.monotonic() < deadline:
                time.sleep(0.05)
            self.assertTrue(marker.exists(), "owned service failed to start")
            records = json.loads((root / '.data/owned-processes.json').read_text(encoding='utf-8-sig'))['processes']
            supervisor = kernel.OpenProcess(0x00101001, False, records[0]['pid'])
            self.assertTrue(supervisor)
            handles.append(supervisor)
            for pid in json.loads(marker.read_text()):
                handle = kernel.OpenProcess(0x00100001, False, pid)
                self.assertTrue(handle)
                handles.append(handle)
            rc, diagnostic = shell(f"Stop-HorosaOwnedProcesses -Workspace {quote(root)}")
            self.assertEqual(rc, 0, diagnostic)
            for handle in handles:
                self.assertEqual(kernel.WaitForSingleObject(handle, 5000), 0, "a descendant survived")
            exit_code = ctypes.c_ulong()
            kernel.GetExitCodeProcess.argtypes = (ctypes.c_void_p, ctypes.POINTER(ctypes.c_ulong))
            self.assertTrue(kernel.GetExitCodeProcess(supervisor, ctypes.byref(exit_code)))
            self.assertEqual(exit_code.value, 0, 'stop bypassed the supervisor cleanup')
            self.assertIsNone(other.poll(), "unrelated process was stopped")
        finally:
            for handle in handles:
                kernel.TerminateProcess(handle, 1)  # specific test-owned handles only
                kernel.WaitForSingleObject(handle, 5000)
                kernel.CloseHandle(handle)
            if other.poll() is None:
                other.terminate()
            other.wait(timeout=5)
            if root.is_relative_to(base) and root != base and not root.is_symlink():
                shutil.rmtree(root)


if __name__ == "__main__":
    unittest.main()
