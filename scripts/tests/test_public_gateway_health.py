"""Regression coverage for the cloud gateway's privacy-safe failure summary."""

import importlib.util
import io
import json
import os
import subprocess
import unittest
from pathlib import Path
from unittest.mock import patch


ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location("gateway_health", ROOT / "deploy/cloud-account/gateway-health.py")
health = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(health)


class GatewayHealthTest(unittest.TestCase):
    def test_counts_only_approved_route_groups_and_status_codes(self):
        records = [
            '{"route":"auth","status":401,"seconds":0.011,"upstream":"401"}',
            '{"route":"auth","status":401,"seconds":0.012,"upstream":"401"}',
            '{"route":"archives","status":413,"seconds":0,"upstream":""}',
            '{"route":"ai","status":429,"seconds":0,"upstream":"-"}',
            '{"route":"other","status":502,"seconds":0.01,"upstream":"504, 502"}',
            '{"status":429,"seconds":0,"upstream":"-"}',
        ]
        result = health.aggregate(records)
        self.assertEqual(result["totals"], {"rejected": 3, "rateLimited": 2, "serverErrors": 1})
        self.assertEqual(result["legacyRecords"], 1)
        self.assertIn({"route": "auth", "status": 401, "proxied": True, "count": 2}, result["groups"])
        self.assertIn({"route": "archives", "status": 413, "proxied": False, "count": 1}, result["groups"])
        self.assertEqual(result["invalidRecords"], 0)

    def test_malformed_and_over_limit_inputs_cannot_look_like_a_pass(self):
        records = [
            '{"route":"/api/v1/auth/fixture?code=sample","status":500,"seconds":0,"upstream":"-"}',
            '{"route":"auth","status":500,"seconds":0,"upstream":"-","raw":"sample"}',
            '{"route":"auth","status":200,"seconds":0,"upstream":"-"}',
        ]
        result = health.aggregate(records)
        self.assertEqual(result["invalidRecords"], 3)
        self.assertNotIn("sample", json.dumps(result))
        with patch.object(health, "MAX_RECORDS", 1):
            result = health.aggregate(iter(records))
        self.assertTrue(result["truncated"])
        self.assertEqual(result["invalidRecords"], 1)

    def test_exit_codes_distinguish_threshold_from_invalid_input(self):
        row = '{"route":"other","status":503,"seconds":0.25,"upstream":"503"}\n'
        for lines, expected in ((row, 1), ("bad fixture input\n", 2), ("", 0)):
            with self.subTest(lines=lines), patch.object(health.sys, "stdin", io.StringIO(lines)), \
                 patch.object(health.sys, "stdout", io.StringIO()) as output:
                self.assertEqual(health.main(["--server-errors", "1"]), expected)
                self.assertNotIn("bad fixture input", output.getvalue())


@unittest.skipUnless(os.environ.get("HOROSA_TEST_PUBLIC_GATEWAY") == "1", "optional private Nginx container rehearsal")
class GatewayContainerTest(unittest.TestCase):
    def test_log_counts_and_privacy_headers_for_gateway_and_upstream_failures(self):
        compose = subprocess.run([
            "docker", "compose", "-f", str(ROOT / "deploy/cloud-account/compose.yaml"), "config",
            "--no-env-resolution", "--no-interpolate", "--format", "json",
        ], check=True, capture_output=True, timeout=15)
        spec = json.loads(compose.stdout)["services"]["public-gateway"]
        self.assertRegex(spec["image"], r"^nginx:[^\s@]+@sha256:[0-9a-f]{64}$")
        gateway = ROOT / "deploy/cloud-account/public-gateway.conf"
        container = [
            "docker", "run", "--pull", "never", "--rm", "--network", "none", "--user", "1000:1000",
            "--cap-drop", "ALL", "--security-opt", "no-new-privileges", "--read-only",
            "--tmpfs", "/tmp:size=16m,mode=1777", "--mount", f"type=bind,source={gateway},target=/etc/horosa/nginx.conf,readonly",
        ]
        environment = spec.get("environment", {})
        self.assertTrue(set(environment) <= {"NGINX_ENTRYPOINT_QUIET_LOGS"})
        startup = subprocess.run([
            *container, *(argument for key, value in environment.items() for argument in ("--env", f"{key}={value}")),
            spec["image"], "nginx", "-tq", "-c", "/etc/horosa/nginx.conf",
        ], check=True, capture_output=True, timeout=15)
        self.assertEqual(startup.stdout, b"", "Gateway entrypoint writes non-request records into stdout")
        private_fixture = r"""
cat >/tmp/fixture-upstream.conf <<'CONF'
worker_processes 1;
pid /tmp/fixture-upstream.pid;
error_log /dev/null crit;
events { worker_connections 16; }
http {
  access_log off;
  client_body_temp_path /tmp/fixture-body;
  proxy_temp_path /tmp/fixture-proxy;
  fastcgi_temp_path /tmp/fixture-fastcgi;
  uwsgi_temp_path /tmp/fixture-uwsgi;
  scgi_temp_path /tmp/fixture-scgi;
  server {
    listen 127.0.0.1:18091;
    location = /api/v1/auth/oauth/github/callback { return 401; }
    location = /api/v1/ai/status { return 429; }
    location = /api/v1/charts/summaries { return 503; }
  }
}
CONF
nginx -c /tmp/fixture-upstream.conf
nginx -tq -c /etc/horosa/nginx.conf
nginx -c /etc/horosa/nginx.conf
trap 'nginx -c /etc/horosa/nginx.conf -s quit 2>/dev/null || :; nginx -c /tmp/fixture-upstream.conf -s quit 2>/dev/null || :' EXIT
for entry in '/api/v1/auth/oauth/github/callback?code=synthetic-oauth-fixture' /api/v1/ai/status /api/v1/charts/summaries /healthz; do
  case "$entry" in
    *callback*) status=401 ;;
    *status) status=429 ;;
    *summaries) status=503 ;;
    *) status=404 ;;
  esac
  # Keep the write pipe open briefly so BusyBox nc receives the proxied response.
  observed=$({ printf 'GET %s HTTP/1.1\r\nHost: fixture.invalid\r\nCF-Connecting-IP: 192.0.2.71\r\nConnection: close\r\n\r\n' "$entry"; sleep 0.2; } | nc -w 3 127.0.0.1 18094 || :)
  printf '%s\n' "$observed" | grep -q "HTTP/1.1 $status "
  printf '%s\n' "$observed" | grep -qi 'referrer-policy: no-referrer'
  printf '%s\n' "$observed" | grep -qi 'x-content-type-options: nosniff'
done
"""
        result = subprocess.run([*container, "--entrypoint", "sh", spec["image"], "-euc", private_fixture],
                                capture_output=True, text=True, encoding="utf-8", timeout=30)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertNotIn("synthetic-oauth-fixture", result.stdout)
        summary = health.aggregate(result.stdout.splitlines())
        self.assertEqual(summary["invalidRecords"], 0)
        self.assertEqual(summary["totals"], {"rejected": 2, "rateLimited": 1, "serverErrors": 1})
        self.assertEqual(summary["groups"], [
            {"route": "ai", "status": 429, "proxied": True, "count": 1},
            {"route": "archives", "status": 503, "proxied": True, "count": 1},
            {"route": "auth", "status": 401, "proxied": True, "count": 1},
            {"route": "internal", "status": 404, "proxied": False, "count": 1},
        ])
