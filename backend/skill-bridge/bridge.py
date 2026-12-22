"""Limited HTTP adapter for Horosa Skill. This module contains no algorithms.

Run with the paired scripts, or import the pure contract functions in tests.
The authoritative skill source is pinned by upstream-lock.json.
"""
from __future__ import annotations

import argparse
import copy
from datetime import datetime, timezone, date
import hashlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import math
from pathlib import Path
import re
import threading


DIRECTORY = Path(__file__).resolve().parent
ROOT = DIRECTORY.parents[1]
PILOT = json.loads((ROOT / "shared/techniques/pilot.v1.json").read_text(encoding="utf-8"))
TECHNIQUES = {row["id"]: row for row in PILOT["techniques"]}
MAX_BODY = 2 * 1024 * 1024
MAX_INFLIGHT_REQUESTS = 8
MAX_STRING_VALUE_LEN = 256
MAX_INPUT_KEYS = 32

_ASTRO_BASE_KEYS = frozenset({
    "date", "time", "zone", "lat", "lon", "gpsLat", "gpsLon", "gender", "ad", "isDst",
    "tradition", "southchart", "hsys", "zodiacal", "siderealAyanamsa", "asporb",
    "strongRecption", "predictive", "after23NewDay", "lateZiHourUseNextDay",
    "doubing", "nodeType", "virtualPnt", "star", "stars", "orb", "aspectOrbs", "houseSystem",
})
ALLOWED_INPUT_KEYS = {
    "astrochart": _ASTRO_BASE_KEYS,
    "solarreturn": _ASTRO_BASE_KEYS | frozenset({
        "datetime", "dirZone", "dirLat", "dirLon", "dirGpsLat", "dirGpsLon", "returnYear", "precessed",
    }),
    "bazi": frozenset({
        "date", "time", "zone", "lat", "lon", "gpsLat", "gpsLon", "gender", "ad", "isDst",
        "timeAlg", "phaseType", "godKeyPos", "after23NewDay", "lateZiHourUseNextDay",
        "minggongMethod", "adjustJieqi", "fenyeVersion", "southMonth", "cangVersion",
        "dayunPrecision", "tianyiSchool", "trueSolarTime", "sect", "school",
    }),
    "rizi": frozenset({
        "event", "year", "topN", "persons", "after23NewDay", "lateZiHourUseNextDay", "selectedYmd",
    }),
}
ALLOWED_RIZI_PERSON_KEYS = frozenset({
    "id", "role", "name", "gender", "date", "time", "zone", "isDst",
    "cityName", "lat", "lon", "latitude", "longitude",
})


def _validate_scalar_bounds(obj, depth=0):
    _require(depth <= 4, "技法输入嵌套层数超限")
    if isinstance(obj, str):
        _require(len(obj) <= MAX_STRING_VALUE_LEN, "技法输入文本长度超限")
    elif isinstance(obj, list):
        _require(len(obj) <= 64, "技法输入列表长度超限")
        for item in obj:
            _validate_scalar_bounds(item, depth + 1)
    elif isinstance(obj, dict):
        _require(len(obj) <= MAX_INPUT_KEYS, "技法输入字段数量超限")
        for k, v in obj.items():
            _require(isinstance(k, str) and len(k) <= 64, "技法输入字段名无效")
            _validate_scalar_bounds(v, depth + 1)


class BridgeError(Exception):
    def __init__(self, code, message, status=400, details=None):
        super().__init__(message)
        self.code, self.status, self.details = code, status, details or {}


def _require(condition, message):
    if not condition:
        raise BridgeError("INVALID_TECHNIQUE_INPUT", message)


def _not_blank(value):
    return value is not None and str(value).strip() != ""


def validate_request(value):
    _require(isinstance(value, dict) and set(value) == {"schema", "requestId", "technique", "input"}, "技法请求字段不正确")
    _require(value["schema"] == PILOT["schema"], "不支持的技法合同版本")
    _require(isinstance(value["requestId"], str) and re.fullmatch(r"[A-Za-z0-9_-]{1,128}", value["requestId"]), "请求标识无效")
    _require(isinstance(value["technique"], str) and value["technique"] in TECHNIQUES, "此技法尚未接入试点")
    payload = value["input"]
    _require(isinstance(payload, dict), "技法输入须为对象")
    allowed_keys = ALLOWED_INPUT_KEYS[value["technique"]]
    extra_keys = set(payload) - allowed_keys
    _require(not extra_keys, "技法输入包含未授权字段")
    _validate_scalar_bounds(payload)
    # Non-finite JSON numbers must not enter either the engine or its identity.
    try:
        json.dumps(payload, allow_nan=False)
    except (ValueError, TypeError):
        raise BridgeError("INVALID_TECHNIQUE_INPUT", "输入含无效数字或数据") from None
    if value["technique"] == "rizi":
        year = payload.get("year")
        _require(type(year) is int and 1 <= year <= 9999, "日子馆年份须为公元1–9999年")
        _require(type(payload.get("topN")) is int and 1 <= payload["topN"] <= 366, "榜长须为1–366")
        _require(isinstance(payload.get("event"), str) and bool(payload["event"].strip()), "请选择择日事项")
        persons = payload.get("persons")
        _require(isinstance(persons, list) and 1 <= len(persons) <= 20, "须提供1–20位当事人")
        ids = set()
        for person in persons:
            _require(isinstance(person, dict) and set(person).issubset(ALLOWED_RIZI_PERSON_KEYS), "当事人信息包含未授权字段")
            _require(all(_not_blank(person.get(key)) for key in ("date", "time", "zone")), "每位当事人须提供出生日期、时刻与时区")
            _require(person.get("role") in ("self", "spouse", "family") and type(person.get("gender")) is int and person["gender"] in (0, 1), "当事人角色或性别无效")
            person_id = person.get("id")
            _require(isinstance(person_id, str) and bool(person_id.strip()) and person_id not in ids, "当事人标识须非空且唯一")
            ids.add(person_id)
            try:
                date.fromisoformat(person["date"])
            except (TypeError, ValueError):
                raise BridgeError("INVALID_TECHNIQUE_INPUT", "当事人出生日期无效") from None
            _require(isinstance(person["time"], str) and re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?", person["time"]), "当事人出生时刻无效")
            zone = re.fullmatch(r"[+-](\d{2}):([0-5]\d)", str(person["zone"]))
            _require(zone is not None and (int(zone[1]) < 14 or int(zone[1]) == 14 and int(zone[2]) == 0), "当事人出生时区无效")
        for field in ("after23NewDay", "lateZiHourUseNextDay"):
            _require(type(payload.get(field)) is int and payload[field] in (0, 1), "请明确日界和晚子时口径")
        selected = payload.get("selectedYmd")
        if selected is not None:
            try:
                parsed = date.fromisoformat(selected)
            except (TypeError, ValueError):
                raise BridgeError("INVALID_TECHNIQUE_INPUT", "所选日期无效") from None
            _require(parsed.year == year, "所选日期与择日年份不一致")
    else:
        _require(all(_not_blank(payload.get(key)) for key in ("date", "time", "zone", "lat", "lon")), "请提供出生日期、时刻、时区和经纬度")
        if value["technique"] == "bazi":
            _require(payload.get("gender") in (0, 1, True, False), "八字须提供性别")
        if value["technique"] == "solarreturn":
            _require(all(_not_blank(payload.get(key)) for key in ("datetime", "dirZone", "dirLat", "dirLon")), "太阳返照须提供目标时刻、时区与地点")
    return copy.deepcopy(value)


def verify_source(root, lock):
    root = Path(root).resolve()
    for relative, expected in lock["files"].items():
        path = (root / relative).resolve()
        if not path.is_relative_to(root) or not path.is_file() or hashlib.sha256(path.read_bytes()).hexdigest() != expected:
            raise BridgeError("SKILL_SOURCE_DRIFT", "horosa-skill 来源已变化，请验证新版本后更新固定清单", 503, {"file": relative})
    for name, expected in lock.get("nodeDependencies", {}).items():
        package = root / "horosa-skill/horosa-core-js/node_modules" / name / "package.json"
        if not package.is_file() or json.loads(package.read_text(encoding="utf-8")).get("version") != expected:
            raise BridgeError("SKILL_DEPENDENCY_DRIFT", "skill Node依赖与已验证版本不匹配", 503, {"package": name})
    return True


def normalize_result(request, envelope, engine):
    if not isinstance(envelope, dict) or envelope.get("ok") is not True:
        error = envelope.get("error") or envelope if isinstance(envelope, dict) else {}
        raise BridgeError(str(error.get("code") or "SKILL_FAILED"), str(error.get("message") or "技法计算未完成"), 502, error.get("details"))
    data = envelope.get("data")
    if not isinstance(data, dict) or data.get("response_view") or envelope.get("response_view"):
        raise BridgeError("SKILL_INCOMPLETE_DATA", "技法未返回完整计算数据", 502)
    kind = request["technique"]
    objects = data.get("chart", {}).get("objects") if isinstance(data.get("chart"), dict) else None
    if kind == "astrochart" and not (isinstance(objects, list) and objects):
        raise BridgeError("SKILL_INCOMPLETE_DATA", "本命盘未返回真实星体", 502)
    columns = (data.get("bazi") or {}).get("fourColumns", {}) if isinstance(data.get("bazi"), dict) else {}
    if kind == "bazi" and not all(isinstance(columns.get(key), dict) and columns[key].get("ganzi") for key in ("year", "month", "day", "time")):
        raise BridgeError("SKILL_INCOMPLETE_DATA", "八字未返回真实结果", 502)
    if kind == "bazi":
        directions = data["bazi"].get("direction")
        data = {**data, "coreOnly": not isinstance(directions, list) or not directions}
    directed = (data.get("dirChart") or {}).get("chart", {}) if isinstance(data.get("dirChart"), dict) else {}
    if kind == "solarreturn" and not (data.get("date") and objects and isinstance(directed, dict) and directed.get("objects")):
        raise BridgeError("SKILL_INCOMPLETE_DATA", "返照未返回真实结果", 502)
    if kind == "rizi":
        result, persons, selected = data.get("result"), data.get("persons"), data.get("selectedYmd")
        valid = isinstance(result, dict) and isinstance(result.get("list"), list) and isinstance(persons, list) and bool(persons)
        valid = valid and all(isinstance(person, dict) and isinstance(person.get("bazi"), dict) for person in persons)
        valid = valid and (not request["input"].get("selectedYmd") or request["input"]["selectedYmd"] == selected)
        valid = valid and (not result["list"] and selected is None or any(isinstance(row, dict) and row.get("ymd") == selected for row in result["list"]) and isinstance(data.get("day"), dict))
        if not valid:
            raise BridgeError("SKILL_INCOMPLETE_DATA", "日子馆未返回当事人、榜单和所选日课的完整结果", 502)
    snapshot = data.get("export_snapshot")
    if not isinstance(snapshot, dict) or not isinstance(snapshot.get("sections"), list) or not isinstance(snapshot.get("export_text"), str):
        raise BridgeError("SKILL_INCOMPLETE_EXPORT", "技法未返回完整导出合同", 502)
    sections = [{"id": f"section-{index + 1}", "title": item["title"], "body": item["body"]}
                for index, item in enumerate(snapshot["sections"])
                if isinstance(item, dict) and item.get("included", True) and isinstance(item.get("title"), str) and isinstance(item.get("body"), str)]
    if not sections or not snapshot["export_text"].strip():
        raise BridgeError("SKILL_INCOMPLETE_EXPORT", "技法导出正文为空", 502)
    missing = list(snapshot.get("missing_selected_sections") or [])
    card = data.get("technique_card") or {}
    mismatch = (card.get("compute") or {}).get("matches_declaration") is False
    return {"schema": PILOT["schema"], "requestId": request["requestId"], "technique": kind,
            "input": copy.deepcopy(request["input"]), "inputNormalized": envelope.get("input_normalized") or {},
            "data": copy.deepcopy(data), "export": {"sections": sections, "text": snapshot["export_text"], "missingSections": missing},
            "engine": {**engine, "compute": copy.deepcopy(card.get("compute") or data.get("compute_sources") or {})},
            "complete": not missing and not mismatch, "warnings": list(envelope.get("warnings") or []),
            "calculatedAt": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")}


def create_server(runtime, port):
    running = threading.Lock()
    inflight_slots = threading.BoundedSemaphore(MAX_INFLIGHT_REQUESTS)

    class BoundedThreadingHTTPServer(ThreadingHTTPServer):
        daemon_threads = True
        allow_reuse_address = True

        def process_request(self, request, client_address):
            if not inflight_slots.acquire(blocking=False):
                try:
                    body = b'{"code":"SKILL_BUSY","message":"service busy"}'
                    resp = (
                        b"HTTP/1.1 503 Service Unavailable\r\n"
                        b"Content-Type: application/json; charset=utf-8\r\n"
                        b"Cache-Control: no-store\r\n"
                        b"Connection: close\r\n"
                        + f"Content-Length: {len(body)}\r\n\r\n".encode("ascii")
                        + body
                    )
                    request.sendall(resp)
                except OSError:
                    pass
                finally:
                    self.shutdown_request(request)
                return
            try:
                super().process_request(request, client_address)
            except Exception:
                inflight_slots.release()
                raise

        def process_request_thread(self, request, client_address):
            try:
                super().process_request_thread(request, client_address)
            finally:
                inflight_slots.release()

    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, *_):
            pass  # Request payloads and private chart facts are never access-logged.

        def reply(self, status, body):
            encoded = json.dumps(body, ensure_ascii=False, allow_nan=False, separators=(",", ":")).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(encoded)))
            self.send_header("Connection", "close")
            self.end_headers()
            self.close_connection = True
            try:
                self.wfile.write(encoded)
            except (BrokenPipeError, ConnectionResetError):
                pass

        def boundary(self):
            if not re.fullmatch(r"(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?", self.headers.get("Host", ""), re.I):
                raise BridgeError("HOST_FORBIDDEN", "仅允许本机访问", 403)
            # Browsers use the existing gateway and its allowlist; no direct CORS surface.
            if self.headers.get("Origin"):
                raise BridgeError("ORIGIN_FORBIDDEN", "请通过应用网关访问", 403)

        def do_GET(self):
            try:
                self.boundary()
                if self.path == "/health/ready":
                    return self.reply(200, {"status": "UP", "engine": runtime.identity})
                if self.path == "/api/v1/techniques/catalog":
                    return self.reply(200, {**PILOT, "engine": runtime.identity})
                raise BridgeError("NOT_FOUND", "接口不存在", 404)
            except BridgeError as error:
                self.reply(error.status, {"code": error.code, "message": str(error), "details": error.details})

        def do_POST(self):
            acquired = False
            try:
                self.boundary()
                if self.path != "/api/v1/techniques/run":
                    raise BridgeError("NOT_FOUND", "接口不存在", 404)
                if self.headers.get_content_type() != "application/json" or self.headers.get("Transfer-Encoding"):
                    raise BridgeError("INVALID_CONTENT_TYPE", "须发送定长JSON请求", 415)
                lengths = self.headers.get_all("Content-Length") or []
                if len(lengths) != 1:
                    raise BridgeError("INVALID_CONTENT_LENGTH", "请求长度头无效", 400)
                length_raw = lengths[0].strip()
                if not re.fullmatch(r"[0-9]{1,9}", length_raw):
                    raise BridgeError("INVALID_CONTENT_LENGTH", "请求长度头无效", 400)
                content_length = int(length_raw)
                if not 1 <= content_length <= MAX_BODY:
                    raise BridgeError("BODY_LIMIT", "技法请求体积无效", 413)
                self.connection.settimeout(10)
                raw_body = self.rfile.read(content_length)
                if len(raw_body) != content_length:
                    raise BridgeError("INVALID_JSON", "请求体不完整", 400)
                try:
                    value = json.loads(raw_body)
                except (ValueError, UnicodeError):
                    raise BridgeError("INVALID_JSON", "JSON请求无效") from None
                request = validate_request(value)
                # Automatic AI mounts issue parallel requests. Queue bounded
                # work while protecting the Skill service's mutable state.
                acquired = running.acquire(timeout=30)
                if not acquired:
                    raise BridgeError("SKILL_BUSY", "上一项技法仍在计算，请稍后重试", 503)
                self.reply(200, runtime.run(request))
            except BridgeError as error:
                self.reply(error.status, {"code": error.code, "message": str(error), "details": error.details})
            except Exception:
                self.reply(500, {"code": "SKILL_BRIDGE_ERROR", "message": "技法服务未能完成计算"})
            finally:
                if acquired:
                    running.release()

    return BoundedThreadingHTTPServer(("127.0.0.1", port), Handler)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--skill-root", required=True)
    parser.add_argument("--port", type=int, default=8766)
    parser.add_argument("--java-origin", default="http://127.0.0.1:9999")
    parser.add_argument("--chart-origin", default="http://127.0.0.1:8899")
    parser.add_argument("--state-dir", default=str(DIRECTORY / ".state"))
    args = parser.parse_args()
    from skill_runtime import SkillRuntime
    runtime = SkillRuntime(Path(args.skill_root), Path(args.state_dir), args.java_origin, args.chart_origin)
    server = create_server(runtime, args.port)
    print(f"Horosa Skill pilot ready at http://127.0.0.1:{args.port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    import sys
    sys.modules["bridge"] = sys.modules[__name__]
    main()
