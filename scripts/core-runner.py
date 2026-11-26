"""Launch only the imported engine with independent module roots and caches."""

import argparse
import ast
import json
import os
import socket
import sys
from pathlib import Path


def require_chart_port_available(host, port):
    """Probe exclusively, refusing every listener without PID queries or kills.

    Another process can bind after this probe; CherryPy then fails its bind.
    No retry in this wrapper ever reclaims an occupied port.
    """
    if host != "127.0.0.1" or not isinstance(port, int) or not 1024 <= port <= 65535:
        raise RuntimeError("unsupported chart startup address")
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
        if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
            probe.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        try:
            probe.bind((host, port))
        except OSError as exc:
            raise RuntimeError(f"Chart port {port} is already in use; refusing process reclamation") from exc
    return True


def guarded_entrypoint_code(entrypoint):
    """Adapt only the pinned startup guard in memory; calculation code is intact.

    This is deliberately specific to the imported entrypoint contract. Refuse
    an unknown shape before executing any source instead of falling back to
    the upstream heuristic that can terminate an unrelated Horosa runtime.
    """
    try:
        tree = ast.parse(entrypoint.read_bytes(), filename=str(entrypoint))
    except (SyntaxError, UnicodeError) as exc:
        raise RuntimeError("unsupported chart startup entrypoint") from exc
    name = "ensure_chart_port_free"
    alias = "_horosa_launcher_port_guard"
    functions = [node for node in tree.body if isinstance(node, ast.FunctionDef) and node.name == name]
    if len(functions) != 1:
        raise RuntimeError("unsupported chart startup guard")
    guard = functions[0]
    args = guard.args
    if (guard.decorator_list or args.posonlyargs or args.kwonlyargs or args.vararg or args.kwarg
            or [arg.arg for arg in args.args] != ["host", "port", "attempts", "wait"]
            or [ast.dump(value) for value in args.defaults] != [ast.dump(ast.Constant(12)), ast.dump(ast.Constant(0.5))]):
        raise RuntimeError("unsupported chart startup guard signature")
    main_blocks = [node for node in tree.body if isinstance(node, ast.If)
                   and ast.dump(node.test) == ast.dump(ast.parse("__name__ == '__main__'", mode="eval").body)]
    calls = [node for node in ast.walk(tree) if isinstance(node, ast.Name) and node.id == name]
    expected_call = ast.parse("ensure_chart_port_free('127.0.0.1', chart_port)").body[0]
    if (len(main_blocks) != 1 or len(calls) != 1
            or sum(ast.dump(node) == ast.dump(expected_call) for node in main_blocks[0].body) != 1
            or any(isinstance(node, ast.Name) and node.id == alias for node in ast.walk(tree))):
        raise RuntimeError("unsupported chart startup guard invocation")
    # In this entrypoint the reclamation helpers must be reachable only from
    # the guard we replace, with no separate kill path at startup or in handlers.
    guard_nodes = set(ast.walk(guard))
    for helper in ("_pids_listening_on", "_is_stale_chart_python", "_kill_pid"):
        definitions = [node for node in tree.body if isinstance(node, ast.FunctionDef) and node.name == helper]
        references = [node for node in ast.walk(tree) if isinstance(node, ast.Name) and node.id == helper]
        if len(definitions) != 1 or not references or any(node not in guard_nodes for node in references):
            raise RuntimeError("unsupported chart startup reclamation helper")
    guard.body = ast.parse(f"return {alias}(host, port)").body
    ast.fix_missing_locations(tree)
    return compile(tree, str(entrypoint), "exec"), alias


def run_guarded_entrypoint(entrypoint):
    code, alias = guarded_entrypoint_code(entrypoint)
    namespace = {"__name__": "__main__", "__file__": str(entrypoint),
                 "__package__": "", "__cached__": None, alias: require_chart_port_available}
    exec(code, namespace)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--snapshot", type=Path, required=True)
    parser.add_argument("--workspace", type=Path, required=True)
    parser.add_argument("--port", type=int, default=19089)
    args = parser.parse_args()
    workspace = args.workspace.resolve()
    snapshot = args.snapshot.resolve()
    if not snapshot.is_relative_to(workspace / ".runtime/core"):
        parser.error("snapshot must be in this workspace")
    manifest = json.loads((snapshot / "manifest.json").read_text(encoding="utf-8"))
    if manifest["fingerprint"] != snapshot.name:
        parser.error("invalid snapshot identity")
    if not 1024 <= args.port <= 65535:
        parser.error("port out of range")
    work = workspace / ".data/core-python"
    work.mkdir(parents=True, exist_ok=True)
    os.chdir(work)
    os.environ["HOROSA_CHART_PORT"] = str(args.port)
    os.environ["HOROSA_LOG_ROOT"] = str(workspace / ".data/logs")
    os.environ["HOROSA_DIAG_DIR"] = str(workspace / ".data/diagnostics")
    os.environ["HOROSA_PYTHON_OWNER"] = "horosa-mobile"
    os.environ["PYTHONDONTWRITEBYTECODE"] = "1"
    os.environ["HOROSA_CHERRYPY_ACCESS_LOG"] = "0"
    # This pinned Windows Swiss Ephemeris build keeps file paths per thread.
    # Its process-wide fast-path cache skips initialization in HTTP workers.
    # Use the existing upstream switch; leave snapshot bytes unchanged.
    os.environ["HOROSA_EPHE_PATH_FASTPATH"] = "0"
    sys.dont_write_bytecode = True
    sys.path[:0] = [str(snapshot / "project" / name) for name in ("astropy", "flatlib-ctrad2", "vendor")]
    run_guarded_entrypoint(snapshot / "project/astropy/websrv/webchartsrv.py")


if __name__ == "__main__":
    main()
