"""Interactive hidden-input configurator for local `.env.local` real email & OAuth providers.

Writes ONLY to gitignored `<repoRoot>/.env.local` so real API keys and OAuth secrets
never appear in shell history, chat transcripts, or git commits.
"""
from __future__ import annotations

import argparse
import getpass
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ENV_LOCAL = ROOT / ".env.local"

RESEND_RE = re.compile(r"^re_[A-Za-z0-9_-]{1,2045}$")
BREVO_RE = re.compile(r"^xkeysib-[A-Za-z0-9_-]{16,512}$")
SECRET_RE = re.compile(r"^[\x21-\x7e]{1,256}$")
OAUTH_PROVIDERS = ("github", "google", "discord", "linuxdo", "qq")


def read_env_lines(path: Path) -> tuple[list[str], dict[str, int]]:
    if not path.exists():
        return [], {}
    lines = path.read_text(encoding="utf-8").splitlines()
    index: dict[str, int] = {}
    for idx, raw in enumerate(lines):
        stripped = raw.strip()
        if not stripped or stripped.startswith("#") or "=" not in stripped:
            continue
        key = stripped.split("=", 1)[0].strip()
        if key:
            index[key] = idx
    return lines, index


def upsert_env(path: Path, updates: dict[str, str | None]) -> None:
    lines, index = read_env_lines(path)
    if not lines:
        lines.append("# Local development overrides (gitignored; managed by pnpm ai:dev:auth-setup)")
    for key, value in updates.items():
        if value is None:
            if key in index:
                lines[index[key]] = f"# {key}="
            continue
        entry = f"{key}={value}"
        if key in index:
            lines[index[key]] = entry
        else:
            index[key] = len(lines)
            lines.append(entry)
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def configure_email() -> dict[str, str | None]:
    print("\n=== 配置本地真实邮件发信商 ===")
    print("  1) Resend 主通道 + Brevo 备选降级（推荐）")
    print("  2) 仅 Resend")
    print("  3) 仅 Brevo")
    print("  4) 恢复本地 Mailpit（127.0.0.1:1025）")
    print("  0) 跳过邮件配置")
    choice = input("请选择 [0-4]: ").strip()
    if choice == "0" or not choice:
        return {}
    if choice == "4":
        return {
            "XUANYU_EMAIL_OTP_ENABLED": "1",
            "XUANYU_EMAIL_PROVIDER": "smtp",
            "XUANYU_EMAIL_FALLBACK_PROVIDER": None,
            "XUANYU_EMAIL_SENDER": "no-reply@xuanyu.local",
            "XUANYU_EMAIL_SMTP_HOST": "127.0.0.1",
            "XUANYU_EMAIL_SMTP_PORT": "1025",
            "XUANYU_EMAIL_SMTP_SECURE": "false",
        }
    sender = input("发件人邮箱（默认 verification@auth.xuanyu.app）: ").strip() or "verification@auth.xuanyu.app"
    updates: dict[str, str | None] = {
        "XUANYU_EMAIL_OTP_ENABLED": "1",
        "XUANYU_EMAIL_SENDER": sender,
    }
    if choice in ("1", "2"):
        token = getpass.getpass("Resend API Key (re_..., 隐藏输入): ").strip()
        if not RESEND_RE.fullmatch(token):
            raise SystemExit("无效的 Resend API Key（应以 re_ 开头）。")
        updates["XUANYU_EMAIL_PROVIDER"] = "resend"
        updates["XUANYU_EMAIL_RESEND_TOKEN"] = token
        updates["XUANYU_EMAIL_FALLBACK_PROVIDER"] = None
    if choice in ("1", "3"):
        brevo_key = getpass.getpass("Brevo API Key (xkeysib-..., 隐藏输入): ").strip()
        if not BREVO_RE.fullmatch(brevo_key):
            raise SystemExit("无效的 Brevo API Key（应以 xkeysib- 开头）。")
        if choice == "1":
            updates["XUANYU_EMAIL_FALLBACK_PROVIDER"] = "brevo"
        else:
            updates["XUANYU_EMAIL_PROVIDER"] = "brevo"
            updates["XUANYU_EMAIL_FALLBACK_PROVIDER"] = None
        updates["XUANYU_EMAIL_BREVO_API_KEY"] = brevo_key
    return updates


def configure_oauth(providers: list[str]) -> dict[str, str | None]:
    updates: dict[str, str | None] = {}
    any_enabled = False
    for provider in providers:
        prefix = f"XUANYU_{provider.upper()}_OAUTH_"
        callback = f"http://127.0.0.1:5173/api/v1/auth/oauth/{provider}/callback"
        print(f"\n=== 配置本地 {provider.upper()} OAuth ===")
        print(f"  请在 {provider.upper()} 开发者后台登记本地回调：{callback}")
        cid = getpass.getpass(f"{provider.upper()} Client ID（留空跳过，隐藏输入）: ").strip()
        if not cid:
            continue
        csec = getpass.getpass(f"{provider.upper()} Client Secret（隐藏输入）: ").strip()
        if not SECRET_RE.fullmatch(csec):
            raise SystemExit(f"无效的 {provider.upper()} Client Secret。")
        updates[prefix + "ENABLED"] = "1"
        updates[prefix + "CLIENT_ID"] = cid
        updates[prefix + "CLIENT_SECRET"] = csec
        updates[prefix + "CALLBACK_URL"] = callback
        any_enabled = True
    if any_enabled:
        updates["XUANYU_OAUTH_WEB_ORIGIN"] = "http://127.0.0.1:5173"
    return updates


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--email-only", action="store_true", help="Only configure email delivery")
    parser.add_argument("--oauth", nargs="*", choices=OAUTH_PROVIDERS, help="OAuth providers to configure")
    args = parser.parse_args()
    if not sys.stdin.isatty():
        raise SystemExit("请在交互式终端运行 `pnpm ai:dev:auth-setup` 以使用隐藏输入。")
    updates: dict[str, str | None] = {}
    if args.oauth is None:
        updates.update(configure_email())
    if not args.email_only:
        chosen = args.oauth if args.oauth else list(OAUTH_PROVIDERS)
        updates.update(configure_oauth(list(chosen)))
    if not updates:
        print("未做任何修改。")
        return
    upsert_env(ENV_LOCAL, updates)
    print(f"\n[ai:dev:auth-setup] 已安全写入 {ENV_LOCAL}（共更新 {len(updates)} 项，密钥未回显）。")
    print("下一步：在运行中的 start-dev.cmd 窗口输入 r 回车热重载后端（或重启 start-dev.cmd），然后刷新 http://127.0.0.1:5173/ 即可看到第三方登录/注册按钮。")


if __name__ == "__main__":
    main()
