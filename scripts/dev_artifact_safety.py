"""Path, Git and Windows process checks shared by the cleanup commands."""

import ctypes
import json
import os
from pathlib import Path
import stat
import subprocess


COMPILERS = {"cargo.exe", "rustc.exe", "rustdoc.exe"}


def git(root, *args, input_data=None, allowed=(0,)):
    result = subprocess.run(
        ["git", *args], cwd=root, input=input_data, capture_output=True,
        env={**os.environ, "GIT_OPTIONAL_LOCKS": "0"}, timeout=30,
    )
    if result.returncode not in allowed:
        raise RuntimeError(f"Git {args[0]} failed: {os.fsdecode(result.stderr).strip()}")
    return result.stdout


def is_link(info):
    return stat.S_ISLNK(info.st_mode) or bool(
        getattr(info, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT
    )


def verify_unlinked_directory(root):
    for directory in (*reversed(root.parents), root):
        info = directory.lstat()
        if is_link(info) or not stat.S_ISDIR(info.st_mode):
            raise ValueError(f"Workspace has a linked or non-directory ancestor: {directory}")


def verify_workspace(root):
    verify_unlinked_directory(root)
    git_root = Path(os.fsdecode(git(root, "rev-parse", "--show-toplevel")).strip())
    if git_root != root:
        raise ValueError("The cleanup root must be the Git checkout containing this script.")


def checked_stat(root, path):
    relative = path.relative_to(root)
    if not relative.parts or ".." in relative.parts:
        raise ValueError("Artifact is outside the cleanup scope")
    current = root
    for part in relative.parts:
        current /= part
        info = current.lstat()
        if is_link(info):
            raise ValueError(f"Linked path: {current}")
        if stat.S_ISDIR(info.st_mode) and os.path.lexists(current / ".git"):
            raise ValueError(f"Nested checkout: {current}")
    return info


def ignored_paths(root, members):
    paths = {path.relative_to(root).as_posix() for path in members}
    if not paths:
        return set()
    payload = b"".join(os.fsencode(path) + b"\0" for path in sorted(paths))
    output = git(root, "check-ignore", "-z", "--stdin", input_data=payload, allowed=(0, 1))
    # check-ignore intentionally excludes tracked members, including force-added files.
    return {os.fsdecode(path) for path in output.split(b"\0") if path}


def windows_processes():
    if os.name != "nt":
        raise ValueError("This cleanup command uses Windows process and file-sharing checks.")
    powershell = Path(os.environ["SystemRoot"]) / "System32/WindowsPowerShell/v1.0/powershell.exe"
    command = (
        "$ErrorActionPreference = 'Stop'; "
        "[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false); "
        "ConvertTo-Json -Compress -InputObject @(Get-CimInstance Win32_Process | "
        "Select-Object Name,ExecutablePath,CommandLine)"
    )
    result = subprocess.run(
        [str(powershell), "-NoProfile", "-NonInteractive", "-Command", command],
        capture_output=True, timeout=20, encoding="utf-8",
        creationflags=subprocess.CREATE_NO_WINDOW,
    )
    if result.returncode:
        raise RuntimeError("Cannot verify running Windows processes.")
    processes = json.loads(result.stdout)
    if not isinstance(processes, list) or not processes:
        raise RuntimeError("Windows process inventory is empty or incomplete.")
    return processes


def process_record(process):
    name = (process.get("Name") or "").casefold()
    text = " ".join(process.get(key) or "" for key in ("ExecutablePath", "CommandLine"))
    return name, text.replace("\\", "/").casefold()


def file_accepts_exclusive_read(path):
    if os.name != "nt":
        return True
    kernel = ctypes.WinDLL("kernel32", use_last_error=True)
    create_file = kernel.CreateFileW
    create_file.argtypes = (
        ctypes.c_wchar_p, ctypes.c_ulong, ctypes.c_ulong, ctypes.c_void_p,
        ctypes.c_ulong, ctypes.c_ulong, ctypes.c_void_p,
    )
    create_file.restype = ctypes.c_void_p
    kernel.CloseHandle.argtypes = (ctypes.c_void_p,)
    # GENERIC_READ, no sharing, OPEN_EXISTING, FILE_FLAG_OPEN_REPARSE_POINT.
    handle = create_file(str(path), 0x80000000, 0, None, 3, 0x00200000, None)
    if handle == ctypes.c_void_p(-1).value:
        return False
    return bool(kernel.CloseHandle(handle))


def same_file(current, original):
    return (
        stat.S_ISREG(current.st_mode)
        and current.st_nlink == 1
        and current.st_mtime_ns == original.st_mtime_ns
        and current.st_size == original.st_size
        and current.st_ino == original.st_ino
        and current.st_dev == original.st_dev
    )
