"""Horosa Skill invocation and source pinning; no calculation implementation."""
from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
from urllib.parse import urlsplit

from bridge import BridgeError, DIRECTORY, PILOT, TECHNIQUES, normalize_result, verify_source


def _resolve_node_executable() -> str | None:
    """Resolve node from PATH while excluding the current working directory (Windows CWD hijack defense)."""
    binary = "node.exe" if os.name == "nt" else "node"
    cwd_norm = os.path.normcase(os.path.realpath(os.getcwd()))
    raw_path = os.environ.get("PATH", "")
    safe_dirs = []
    for entry in raw_path.split(os.pathsep):
        cleaned = entry.strip().strip('"')
        if not cleaned or cleaned in (".", "./", ".\\"):
            continue
        try:
            resolved = os.path.normcase(os.path.realpath(cleaned))
        except OSError:
            continue
        if resolved == cwd_norm:
            continue
        safe_dirs.append(cleaned)
    if not safe_dirs:
        return None
    found = shutil.which(binary, path=os.pathsep.join(safe_dirs))
    if not found:
        return None
    try:
        parent_norm = os.path.normcase(os.path.realpath(str(Path(found).parent)))
    except OSError:
        return None
    if parent_norm == cwd_norm:
        return None
    return found


class SkillRuntime:
    def __init__(self, root, state, java_origin, chart_origin):
        self.root = Path(root).resolve()
        self.lock = json.loads((DIRECTORY / "upstream-lock.json").read_text(encoding="utf-8"))
        verify_source(self.root, self.lock)
        for origin in (java_origin, chart_origin):
            parsed = urlsplit(origin)
            if parsed.scheme != "http" or parsed.hostname not in ("127.0.0.1", "localhost", "::1") or parsed.username or parsed.password or parsed.path not in ("", "/") or parsed.query or parsed.fragment:
                raise BridgeError("INVALID_SKILL_ORIGIN", "试点算源须为固定的HTTP回环服务", 503)
        sys.path.insert(0, str(self.root / "horosa-skill/src"))
        os.environ["HOROSA_CORE_JS_ROOT"] = str(self.root / "horosa-skill/horosa-core-js")
        from horosa_skill import __version__
        from horosa_skill.config import Settings
        from horosa_skill.service import HorosaSkillService
        if __version__ != self.lock["packageVersion"]:
            raise BridgeError("SKILL_VERSION_DRIFT", "skill包版本与已验收版本不符", 503)

        class ExistingServicesOnly:
            def start_local_services(self, **_):
                raise BridgeError("SKILL_RUNTIME_UNAVAILABLE", "skill算源尚未就绪，请先启动配置的运行时", 503)

        class PilotService(HorosaSkillService):
            def _call_remote(self, endpoint, payload, *, backend=None):
                # These are the Java operations selected by the two StarQue pages.
                # Choose them before Skill builds dependent tables and its export.
                if endpoint in ("/chart", "/predict/solarreturn"):
                    backend = "java"
                value = super()._call_remote(endpoint, payload, backend=backend)
                if endpoint in ("/chart", "/predict/solarreturn"):
                    self.pilot_java_endpoints.append(endpoint)
                return value

        state = Path(state).resolve()
        state.mkdir(parents=True, exist_ok=True)
        settings = Settings(server_root=java_origin, chart_server_root=chart_origin,
                            data_dir=state, db_path=state / "memory.db", output_dir=state / "runs",
                            trace_dir=state / "traces", runtime_root=state / "unused-runtime",
                            trace_enabled=False, mcp_result_view="full", mcp_result_max_chars=64 * 1024 * 1024,
                            mcp_result_max_tokens=64 * 1024 * 1024)
        self.service = PilotService(settings, runtime_manager=ExistingServicesOnly())
        self.identity = {"provider": "horosa-skill", "packageVersion": __version__,
                         "upstreamCommit": self.lock["upstreamCommit"], "sourceHash": self.lock["sourceHash"],
                         "adapterVersion": PILOT["adapterVersion"],
                         "runtimeIdentity": "externally-managed-services", "runtimeBuildProvenanceVerified": False}
        self._stats = self._source_stats()
        self.node = _resolve_node_executable()
        if not self.node:
            raise BridgeError("SKILL_NODE_MISSING", "skill所需Node尚未安装", 503)

    def _source_stats(self):
        return [(relative, (self.root / relative).stat().st_mtime_ns, (self.root / relative).stat().st_size)
                for relative in self.lock["files"]]

    def run(self, request):
        try:
            changed = self._source_stats() != self._stats
        except OSError:
            changed = True
        if changed:
            verify_source(self.root, self.lock)
            self._stats = self._source_stats()
        self.service.pilot_java_endpoints = []
        if request["technique"] == "rizi":
            envelope = self._rizi(request["input"])
        else:
            payload = {**request["input"], "response_view": "full"}
            # The user already chose settings in the application form; this is
            # a service adapter, not an agent fabricating a confirmation flag.
            try:
                result = self.service.run_tool(TECHNIQUES[request["technique"]]["tool"], payload, save_result=False, gate="checked")
                envelope = result.model_dump(mode="json")
            except BridgeError:
                raise
            except Exception as error:
                code = str(getattr(error, "code", "SKILL_FAILED") or "SKILL_FAILED")
                if len(code) > 64 or not code.replace("_", "").replace(".", "").replace("-", "").isalnum():
                    code = "SKILL_FAILED"
                raise BridgeError(code, "技法计算未完成", 502) from error
        engine = {**self.identity, "javaChartEndpoints": self.service.pilot_java_endpoints}
        return normalize_result(request, envelope, engine)

    def _rizi(self, payload):
        completed = subprocess.run([self.node, str(DIRECTORY / "rizi.mjs")],
                                   input=json.dumps({"root": str(self.root), "input": payload}),
                                   encoding="utf-8", capture_output=True, timeout=90,
                                   creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0)
        if completed.returncode:
            raise BridgeError("SKILL_RIZI_FAILED", "日子馆计算失败", 502)
        data = json.loads(completed.stdout)
        text = data["snapshot_text"]
        sections, current = [], None
        for line in text.splitlines():
            if line.startswith("[") and line.endswith("]"):
                current = {"title": line[1:-1], "body": "", "included": True}
                sections.append(current)
            elif current is not None:
                current["body"] += ("\n" if current["body"] else "") + line
        data["export_snapshot"] = {"export_text": text, "sections": sections, "missing_selected_sections": []}
        return {"ok": True, "input_normalized": payload, "data": data, "warnings": []}
