"""Run one temporary Windows command in a job that owns its descendants.

The job is attached at process creation, before child code can run. Closing the
last job handle kills its members even if this supervisor is terminated.
"""
import ctypes
from ctypes import wintypes
import hashlib
import os
from pathlib import Path
import re
import shutil
import socket
import subprocess
import sys
import threading
import time


def wait_for_port_release(port, timeout=5):
    """Fail closed if any loopback listener still owns the requested port."""
    deadline = time.monotonic() + timeout
    while True:
        busy = False
        for family, host in ((socket.AF_INET, '127.0.0.1'), (socket.AF_INET6, '::1')):
            try:
                with socket.socket(family, socket.SOCK_STREAM) as probe:
                    probe.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
                    if family == socket.AF_INET6:
                        probe.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 1)
                    probe.bind((host, port))
            except OSError as error:
                if family == socket.AF_INET6 and error.winerror in (10047, 10049):
                    continue  # IPv6 is unavailable on this host.
                if error.winerror not in (10013, 10048):
                    raise
                busy = True
                break
        if not busy:
            return
        if time.monotonic() >= deadline:
            raise RuntimeError(f'port {port} is still in use; no process was stopped to free it')
        time.sleep(0.05)


def run(command, watch_parent=True, replace=None, handoff=None, private_stop=None, keep_existing=False,
        stop_on_stdin_close=False, require_new_owner=False):
    if os.name != "nt":
        raise RuntimeError("run-owned.py requires Windows 10 or newer")
    if not command:
        raise ValueError("provide an executable and its arguments after --")
    if stop_on_stdin_close and handoff:
        raise ValueError("the stdin stop pipe is only for temporary jobs")
    if replace is not None and not re.fullmatch(r"[A-Za-z0-9_.-]{1,80}", replace):
        raise ValueError("replacement key must contain only letters, numbers, dot, underscore or hyphen")
    port_match = re.fullmatch(r'port-(\d+)', replace.lower()) if replace else None
    if port_match and not 1 <= int(port_match.group(1)) <= 65535:
        raise ValueError('preview port must be between 1 and 65535')
    if (keep_existing or require_new_owner) and not port_match:
        raise ValueError('--ensure and --claim require a port-<number> role')
    executable = shutil.which(command[0])
    if not executable or not executable.lower().endswith(".exe"):
        raise ValueError("command must be an available .exe (invoke node.exe or cargo.exe directly)")

    from ctypes import WinDLL, byref, sizeof
    import _winapi

    kernel = WinDLL("kernel32", use_last_error=True)
    HANDLE = wintypes.HANDLE
    DWORD = wintypes.DWORD
    SIZE_T = ctypes.c_size_t

    class BasicLimits(ctypes.Structure):
        _fields_ = [("process_time", ctypes.c_longlong), ("job_time", ctypes.c_longlong),
                    ("flags", DWORD), ("min_working_set", SIZE_T), ("max_working_set", SIZE_T),
                    ("active_limit", DWORD), ("affinity", SIZE_T), ("priority", DWORD), ("scheduling", DWORD)]

    class IoCounters(ctypes.Structure):
        _fields_ = [(name, ctypes.c_ulonglong) for name in
                    ("read_ops", "write_ops", "other_ops", "read_bytes", "write_bytes", "other_bytes")]

    class ExtendedLimits(ctypes.Structure):
        _fields_ = [("basic", BasicLimits), ("io", IoCounters), ("process_memory", SIZE_T),
                    ("job_memory", SIZE_T), ("peak_process_memory", SIZE_T), ("peak_job_memory", SIZE_T)]

    class Accounting(ctypes.Structure):
        _fields_ = [("total_user", ctypes.c_longlong), ("total_kernel", ctypes.c_longlong),
                    ("period_user", ctypes.c_longlong), ("period_kernel", ctypes.c_longlong),
                    ("page_faults", DWORD), ("total", DWORD), ("active", DWORD), ("terminated", DWORD)]

    class StartupInfo(ctypes.Structure):
        _fields_ = [("cb", DWORD), ("reserved", wintypes.LPWSTR), ("desktop", wintypes.LPWSTR),
                    ("title", wintypes.LPWSTR), ("x", DWORD), ("y", DWORD), ("x_size", DWORD),
                    ("y_size", DWORD), ("x_chars", DWORD), ("y_chars", DWORD), ("fill", DWORD),
                    ("flags", DWORD), ("show", wintypes.WORD), ("reserved2_size", wintypes.WORD),
                    ("reserved2", ctypes.POINTER(ctypes.c_byte)), ("stdin", HANDLE),
                    ("stdout", HANDLE), ("stderr", HANDLE)]

    class StartupInfoEx(ctypes.Structure):
        _fields_ = [("startup", StartupInfo), ("attributes", ctypes.c_void_p)]

    class ProcessInformation(ctypes.Structure):
        _fields_ = [("process", HANDLE), ("thread", HANDLE), ("pid", DWORD), ("tid", DWORD)]

    kernel.CreateJobObjectW.argtypes = [ctypes.c_void_p, wintypes.LPCWSTR]
    kernel.CreateJobObjectW.restype = HANDLE
    kernel.SetInformationJobObject.argtypes = [HANDLE, ctypes.c_int, ctypes.c_void_p, DWORD]
    kernel.SetInformationJobObject.restype = wintypes.BOOL
    kernel.InitializeProcThreadAttributeList.argtypes = [ctypes.c_void_p, DWORD, DWORD, ctypes.POINTER(SIZE_T)]
    kernel.InitializeProcThreadAttributeList.restype = wintypes.BOOL
    kernel.UpdateProcThreadAttribute.argtypes = [ctypes.c_void_p, DWORD, SIZE_T, ctypes.c_void_p,
                                                SIZE_T, ctypes.c_void_p, ctypes.c_void_p]
    kernel.UpdateProcThreadAttribute.restype = wintypes.BOOL
    kernel.DeleteProcThreadAttributeList.argtypes = [ctypes.c_void_p]
    kernel.CreateProcessW.argtypes = [wintypes.LPCWSTR, wintypes.LPWSTR, ctypes.c_void_p, ctypes.c_void_p,
                                     wintypes.BOOL, DWORD, ctypes.c_void_p, wintypes.LPCWSTR,
                                     ctypes.POINTER(StartupInfoEx), ctypes.POINTER(ProcessInformation)]
    kernel.CreateProcessW.restype = wintypes.BOOL
    kernel.CloseHandle.argtypes = [HANDLE]
    kernel.CloseHandle.restype = wintypes.BOOL
    kernel.OpenProcess.argtypes = [DWORD, wintypes.BOOL, DWORD]
    kernel.OpenProcess.restype = HANDLE
    kernel.CreateMutexW.argtypes = [ctypes.c_void_p, wintypes.BOOL, wintypes.LPCWSTR]
    kernel.CreateMutexW.restype = HANDLE
    kernel.ReleaseMutex.argtypes = [HANDLE]
    kernel.ReleaseMutex.restype = wintypes.BOOL
    kernel.CreateEventW.argtypes = [ctypes.c_void_p, wintypes.BOOL, wintypes.BOOL, wintypes.LPCWSTR]
    kernel.CreateEventW.restype = HANDLE
    kernel.OpenEventW.argtypes = [DWORD, wintypes.BOOL, wintypes.LPCWSTR]
    kernel.OpenEventW.restype = HANDLE
    kernel.SetEvent.argtypes = [HANDLE]
    kernel.SetEvent.restype = wintypes.BOOL
    kernel.ResetEvent.argtypes = [HANDLE]
    kernel.ResetEvent.restype = wintypes.BOOL
    kernel.TerminateJobObject.argtypes = [HANDLE, DWORD]
    kernel.TerminateJobObject.restype = wintypes.BOOL
    kernel.QueryInformationJobObject.argtypes = [HANDLE, ctypes.c_int, ctypes.c_void_p, DWORD, ctypes.c_void_p]
    kernel.QueryInformationJobObject.restype = wintypes.BOOL
    kernel.GetProcessTimes.argtypes = [HANDLE, ctypes.POINTER(wintypes.FILETIME), ctypes.POINTER(wintypes.FILETIME),
                                       ctypes.POINTER(wintypes.FILETIME), ctypes.POINTER(wintypes.FILETIME)]
    kernel.GetProcessTimes.restype = wintypes.BOOL

    def checked(ok):
        if not ok:
            raise ctypes.WinError(ctypes.get_last_error())

    job = kernel.CreateJobObjectW(None, None)  # non-inheritable
    checked(job)
    parent = None
    inherited = []
    info = ProcessInformation()
    attributes = None
    admission = lifetime = stop_event = failed_event = handoff_commit = handoff_accepted = requested_stop = None
    admission_owned = lifetime_owned = False
    try:
        if watch_parent or handoff:
            parent_id = int(handoff[0]) if handoff else os.getppid()
            parent = kernel.OpenProcess(0x00101000, False, parent_id)  # SYNCHRONIZE | QUERY_LIMITED_INFORMATION
            checked(parent)
            created, exited, kernel_time, user_time = (wintypes.FILETIME() for _ in range(4))
            checked(kernel.GetProcessTimes(parent, byref(created), byref(exited), byref(kernel_time), byref(user_time)))
            actual_start = (created.dwHighDateTime << 32) | created.dwLowDateTime
            if handoff:
                if actual_start != int(handoff[1]):
                    raise RuntimeError('the launcher process identity changed')
                handoff_commit = kernel.OpenEventW(0x00100000, False, handoff[2])
                checked(handoff_commit)
                handoff_accepted = kernel.OpenEventW(0x00000002, False, handoff[3])
                checked(handoff_accepted)
            else:
                own_created = wintypes.FILETIME()
                checked(kernel.GetProcessTimes(_winapi.GetCurrentProcess(), byref(own_created), byref(exited),
                                               byref(kernel_time), byref(user_time)))
                own_start = (own_created.dwHighDateTime << 32) | own_created.dwLowDateTime
                if actual_start > own_start:
                    raise RuntimeError('the invoking process ID was reused')
        if private_stop:
            requested_stop = kernel.OpenEventW(0x00100000, False, private_stop)
            checked(requested_stop)
        if replace:
            workspace = os.path.normcase(str(Path(__file__).resolve().parent.parent))
            digest = hashlib.sha256((workspace + "\0" + replace.lower()).encode("utf-8")).hexdigest()
            name = "Global\\XuanyuPreview-" + digest
            admission = kernel.CreateMutexW(None, False, name + "-admission")
            checked(admission)
            lifetime = kernel.CreateMutexW(None, False, name + "-lifetime")
            checked(lifetime)
            stop_event = kernel.CreateEventW(None, True, False, name + "-stop")
            checked(stop_event)
            failed_event = kernel.CreateEventW(None, True, False, name + "-cleanup-failed")
            checked(failed_event)

            def acquire(handle):
                deadline = time.monotonic() + 15
                while time.monotonic() < deadline:
                    result = _winapi.WaitForSingleObject(handle, 200)
                    if result in (0, 0x80):
                        return result == 0x80  # distinguish a crashed owner
                    if result != _winapi.WAIT_TIMEOUT:
                        raise OSError("could not acquire preview ownership lock")
                    if parent and _winapi.WaitForSingleObject(parent, 0) == 0:
                        raise RuntimeError("the invoking process exited")
                raise RuntimeError("the previous managed preview did not exit")

            acquire(admission)
            admission_owned = True
            if keep_existing or require_new_owner:
                result = _winapi.WaitForSingleObject(lifetime, 0)
                if result == _winapi.WAIT_TIMEOUT:
                    if require_new_owner:
                        raise RuntimeError('another managed service already owns this port')
                    return 0  # The caller still checks the listener's health.
                if result not in (0, 0x80):
                    raise OSError("could not acquire service ownership lock")
                abandoned = result == 0x80
            else:
                checked(kernel.SetEvent(stop_event))
                abandoned = acquire(lifetime)
            lifetime_owned = True
            if abandoned:
                checked(kernel.SetEvent(failed_event))
                raise RuntimeError('the previous supervisor exited unexpectedly; verify its processes before retrying')
            if _winapi.WaitForSingleObject(failed_event, 0) == 0:
                raise RuntimeError('the previous supervisor could not confirm cleanup; replacement was stopped')
            if port_match:
                wait_for_port_release(int(port_match.group(1)))
            checked(kernel.ResetEvent(stop_event))
            checked(kernel.ReleaseMutex(admission))
            admission_owned = False
        limits = ExtendedLimits()
        limits.basic.flags = 0x00002000  # JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
        checked(kernel.SetInformationJobObject(job, 9, byref(limits), sizeof(limits)))
        size = SIZE_T()
        kernel.InitializeProcThreadAttributeList(None, 2, 0, byref(size))
        buffer = ctypes.create_string_buffer(size.value)
        checked(kernel.InitializeProcThreadAttributeList(buffer, 2, 0, byref(size)))
        attributes = ctypes.cast(buffer, ctypes.c_void_p)
        jobs = (HANDLE * 1)(job)
        checked(kernel.UpdateProcThreadAttribute(attributes, 0, 0x0002000D, jobs, sizeof(jobs), None, None))

        # Restrict inheritance to duplicated standard handles; in particular the
        # job handle must never be inherited by the child or its descendants.
        import msvcrt
        for index, standard in enumerate((_winapi.STD_INPUT_HANDLE, _winapi.STD_OUTPUT_HANDLE, _winapi.STD_ERROR_HANDLE)):
            original = _winapi.GetStdHandle(standard)
            fallback = None
            try:
                if (index == 0 and stop_on_stdin_close) or original in (None, 0, -1, ctypes.c_void_p(-1).value):
                    fallback = os.open(os.devnull, os.O_RDONLY if index == 0 else os.O_WRONLY)
                    original = msvcrt.get_osfhandle(fallback)
                duplicate = _winapi.DuplicateHandle(_winapi.GetCurrentProcess(), original,
                                                    _winapi.GetCurrentProcess(), 0, True,
                                                    _winapi.DUPLICATE_SAME_ACCESS)
            finally:
                if fallback is not None:
                    os.close(fallback)
            inherited.append(duplicate)
        handles = (HANDLE * len(inherited))(*inherited)
        checked(kernel.UpdateProcThreadAttribute(attributes, 0, 0x00020002, handles, sizeof(handles), None, None))
        startup = StartupInfoEx()
        startup.startup.cb = sizeof(startup)
        startup.startup.flags = 0x00000100  # STARTF_USESTDHANDLES
        startup.startup.stdin, startup.startup.stdout, startup.startup.stderr = inherited
        startup.attributes = attributes
        line = ctypes.create_unicode_buffer(subprocess.list2cmdline([executable, *command[1:]]))
        checked(kernel.CreateProcessW(executable, line, None, None, True, 0x00080000,
                                      None, None, byref(startup), byref(info)))
        kernel.CloseHandle(info.thread)
        info.thread = None
        input_closed = threading.Event()
        input_error = None
        if stop_on_stdin_close:
            def wait_for_input_close():
                nonlocal input_error
                try:
                    while os.read(0, 64):
                        pass
                except OSError as error:
                    input_error = error
                finally:
                    input_closed.set()

            threading.Thread(target=wait_for_input_close, daemon=True).start()
        # Small waits let Python process Ctrl+C. Persistent services continue
        # only after their launcher completes the explicit ownership handoff.
        while True:
            if parent and _winapi.WaitForSingleObject(parent, 0) == 0:
                return 1
            if stop_on_stdin_close and input_closed.is_set():
                if input_error:
                    raise input_error
                return 0
            if handoff_commit and _winapi.WaitForSingleObject(handoff_commit, 0) == 0:
                # The launcher signals only after writing the ledger and
                # completing readiness. Acknowledge before it may exit.
                checked(kernel.SetEvent(handoff_accepted))
                kernel.CloseHandle(parent)
                parent = None
                kernel.CloseHandle(handoff_commit)
                handoff_commit = None
                kernel.CloseHandle(handoff_accepted)
                handoff_accepted = None
            if requested_stop and _winapi.WaitForSingleObject(requested_stop, 0) == 0:
                return 0
            if stop_event and _winapi.WaitForSingleObject(stop_event, 0) == 0:
                return 0
            if _winapi.WaitForSingleObject(info.process, 200) != _winapi.WAIT_TIMEOUT:
                return _winapi.GetExitCodeProcess(info.process)
    finally:
        try:
            if info.process:
                try:
                    # Confirm the job's active count before handing the role
                    # to a concurrent replacement; port roles also probe the
                    # requested listener before the next process starts.
                    checked(kernel.TerminateJobObject(job, 1))
                    deadline = time.monotonic() + 10
                    accounting = Accounting()
                    while True:
                        checked(kernel.QueryInformationJobObject(job, 1, byref(accounting), sizeof(accounting), None))
                        if accounting.active == 0:
                            break
                        if time.monotonic() >= deadline:
                            raise RuntimeError("owned processes did not exit after termination")
                        time.sleep(0.05)
                except BaseException:
                    if failed_event and lifetime_owned:
                        kernel.SetEvent(failed_event)
                    raise
        finally:
            if attributes:
                kernel.DeleteProcThreadAttributeList(attributes)
            for handle in inherited:
                _winapi.CloseHandle(handle)
            if info.thread:
                kernel.CloseHandle(info.thread)
            if info.process:
                kernel.CloseHandle(info.process)
            if parent:
                kernel.CloseHandle(parent)
            checked(kernel.CloseHandle(job))
            if lifetime_owned:
                kernel.ReleaseMutex(lifetime)
            if admission_owned:
                kernel.ReleaseMutex(admission)
            for handle in (requested_stop, handoff_commit, handoff_accepted, failed_event, stop_event, lifetime, admission):
                if handle:
                    kernel.CloseHandle(handle)


if __name__ == "__main__":
    args = sys.argv[1:]
    watch_parent = True
    replace = None
    handoff = None
    private_stop = None
    keep_existing = bool(args and args[0] == '--ensure')
    require_new_owner = bool(args and args[0] == '--claim')
    if args and args[0] in ('--replace', '--ensure', '--claim'):
        if len(args) < 2:
            print(f'run-owned: {args[0]} requires a role key', file=sys.stderr)
            sys.exit(1)
        replace = args[1]
        args = args[2:]
    if args and args[0] == '--handoff':
        if len(args) < 5:
            print('run-owned: --handoff requires parent identity and two event names', file=sys.stderr)
            sys.exit(1)
        handoff = args[1:5]
        args = args[5:]
    if args and args[0] == '--stop-signal':
        if len(args) < 2:
            print('run-owned: --stop-signal requires an event name', file=sys.stderr)
            sys.exit(1)
        private_stop = args[1]
        args = args[2:]
    stop_on_stdin_close = bool(args and args[0] == '--stop-on-stdin-close')
    if stop_on_stdin_close:
        args = args[1:]
    if args and args[0] == "--":
        args = args[1:]
    try:
        sys.exit(run(args, watch_parent=watch_parent, replace=replace, handoff=handoff,
                     private_stop=private_stop, keep_existing=keep_existing, stop_on_stdin_close=stop_on_stdin_close,
                     require_new_owner=require_new_owner))
    except KeyboardInterrupt:
        sys.exit(130)
    except (OSError, RuntimeError, ValueError) as error:
        print(f"run-owned: {error}", file=sys.stderr)
        sys.exit(1)
