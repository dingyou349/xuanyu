#!/usr/bin/env python3
"""Package standalone offline Xuanyu MCP + Skill distribution bundle."""

from __future__ import annotations

import argparse
import hashlib
import os
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_VERSION = "0.3.0"

INSTALL_ALL_CMD = """@echo off
setlocal
chcp 65001 >nul
echo ============================================
echo   玄语 MCP 与 Skill 一键接入工具
echo ============================================
echo.
"%~dp0xuanyu-mcp.exe" install --target all
if errorlevel 1 (
  echo.
  echo [失败] 接入过程出现错误，请查看上方提示信息。
  pause
  exit /b 1
)
echo.
echo 正在运行本地环境自检...
"%~dp0xuanyu-mcp.exe" doctor
echo.
echo [完成] 已接入本机 AI 客户端。请重启 Claude / Codex / Antigravity 后使用。
pause
"""

INSTALL_RO_CMD = """@echo off
setlocal
chcp 65001 >nul
echo ============================================
echo   玄语 MCP 与 Skill 一键接入（只读模式）
echo ============================================
echo 说明：只读模式下 AI 可查询档案，但不能向本地档案库写入新记录。
echo.
"%~dp0xuanyu-mcp.exe" install --target all --read-only
if errorlevel 1 (
  echo.
  echo [失败] 接入过程出现错误，请查看上方提示信息。
  pause
  exit /b 1
)
echo.
echo 正在运行本地环境自检...
"%~dp0xuanyu-mcp.exe" doctor
echo.
echo [完成] 已以只读模式接入本机 AI 客户端。请重启客户端后使用。
pause
"""

UNINSTALL_ALL_CMD = """@echo off
setlocal
chcp 65001 >nul
echo ============================================
echo   玄语 MCP 与 Skill 一键卸载接入
echo ============================================
echo 说明：仅移除各 AI 客户端中的 xuanyu 注册项与 Skill，不删除你的档案数据。
echo.
"%~dp0xuanyu-mcp.exe" uninstall --target all
if errorlevel 1 (
  echo.
  echo [失败] 卸载过程出现错误，请查看上方提示信息。
  pause
  exit /b 1
)
echo.
echo [完成] 已清理全部客户端接入项。
pause
"""

BUNDLE_README = """# 玄语 MCP 与 Skill 离线包（v{version}）

本目录是「玄语」完整离线版 MCP 服务器与通用 Agent Skill 分发包。解压后无需联网、无需额外安装 Python/Node 或单独下载星历与古籍库，即可直接为你的 AI 助手提供 40 种专业术数排盘、精确节气历法、186 部术数古籍全文检索、中国玄学史与 10 万+ 名人星盘查询能力。

## 快速开始（三步完成）

1. **先解压到固定文件夹**（例如 `D:\\Tools\\玄语_MCP`），不要直接在压缩包预览窗口里运行，也不要接入后再随意移动该文件夹。
2. **双击运行 `一键接入AI客户端.cmd`**（若希望禁止 AI 写入你的本地档案库，可改用 `一键接入AI客户端（只读模式）.cmd`）。
   - 该命令会自动安全合并以下客户端配置，绝不覆盖你原有的其他 MCP 服务与设置：
     - **Claude Code**：`~/.claude.json` + `~/.claude/skills/xuanyu-astrology/SKILL.md`
     - **Claude Desktop**：`%APPDATA%\\Claude\\claude_desktop_config.json`
     - **Codex**：`~/.codex/config.toml` + `~/.codex/skills/xuanyu-astrology/SKILL.md`
     - **Antigravity**：`~/.gemini/config/mcp_config.json` + `~/.gemini/config/skills/xuanyu-astrology/SKILL.md`
     - **跨客户端通用 Skill 目录**：`~/.agents/skills/xuanyu-astrology/SKILL.md`
3. **重启对应的 AI 客户端**，直接对 AI 提问即可（例如：“帮我用八字和紫微斗数合参 1990-01-01 12:00 北京出生的男命”或“查《渊海子平》中关于伤官见官的原文”）。

## 常用命令行用法

如果你只想接入其中某一个客户端，可以在当前目录打开终端执行：

```powershell
# 仅接入指定客户端（可选：claude-code / claude-desktop / codex / antigravity / all）
.\\xuanyu-mcp.exe install --target claude-code
.\\xuanyu-mcp.exe install --target codex --read-only

# 先预览将修改哪些文件，不实际写入
.\\xuanyu-mcp.exe install --target all --dry-run

# 检查星历、典籍、玄学史、名人库、档案库与各客户端接入状态
.\\xuanyu-mcp.exe doctor

# 列出全部 19 个 MCP 工具
.\\xuanyu-mcp.exe tools

# 移除所有客户端的 xuanyu 接入（不删除档案数据）
.\\xuanyu-mcp.exe uninstall --target all
```

## 其他 MCP 客户端手动接入（Cursor / Windsurf / Cline / Cherry Studio 等）

任何支持标准 Stdio MCP 的客户端，只需添加以下配置（将路径替换为你实际解压后的路径）：

```json
{{
  "mcpServers": {{
    "xuanyu": {{
      "command": "D:\\\\Tools\\\\玄语_MCP\\\\xuanyu-mcp.exe",
      "args": ["serve"]
    }}
  }}
}}
```

若该客户端支持加载 Skill，可将本目录下的 `skills/xuanyu-astrology/SKILL.md` 复制到客户端对应的 Skills 目录。

## 内置能力一览（共 19 个工具）

- **高精度排盘（4 个）**：`chart_list_techniques`、`chart_calculate`（支持 40 种技法及精简/全量视图）、`chart_calculate_batch`（多技法并行合参）、`chart_predict_native`（六爻/大六壬/奇门/塔罗/神数等专项推演）
- **历法与节气（2 个）**：`calendar_query`（干支/农历/真太阳时/月历）、`calendar_jieqi`（Swiss Ephemeris 精确到秒的二十四节气交节时刻）
- **术数典籍馆（4 个）**：`dianji_catalog`、`dianji_search`、`dianji_book`、`dianji_chapter`（186 部经典离线全文检索与分页阅读）
- **中国玄学史（3 个）**：`xuanshi_summary`、`xuanshi_search`、`xuanshi_query`（正史/野载玄学事件、3,450+ 历史人物、天象大典与关系图谱）
- **名人星盘库（2 个）**：`celebrity_search`、`celebrity_get`（Astro-Databank AA 级生辰数据库）
- **本地档案库（4 个）**：`archive_list`、`archive_get`、`archive_save`、`profile_list`（与玄语桌面客户端共享本机 SQLite 档案库）

## 卸载或移动目录

- 移动本文件夹位置后，重新双击 `一键接入AI客户端.cmd` 即可自动更新各客户端里的路径。
- 如需彻底取消接入，双击 `一键卸载接入.cmd` 即可。
"""


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def ensure_windows_medium_integrity(exe_path: Path) -> None:
    if os.name != "nt":
        return
    subprocess.run(
        ["icacls", str(exe_path), "/setintegritylevel", "Medium"],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )


def add_file_to_zip(zf: zipfile.ZipFile, src: Path, arcname: str, compress_type: int) -> None:
    zf.write(src, arcname=arcname, compress_type=compress_type)


def add_text_to_zip(zf: zipfile.ZipFile, text: str, arcname: str, crlf: bool = False) -> None:
    data = text.replace("\r\n", "\n")
    if crlf:
        data = data.replace("\n", "\r\n")
    zf.writestr(arcname, data.encode("utf-8"), compress_type=zipfile.ZIP_DEFLATED)


def update_sha256sums(artifacts_dir: Path, zip_name: str, digest: str) -> None:
    sums_path = artifacts_dir / "SHA256SUMS.txt"
    existing_lines: list[str] = []
    if sums_path.exists():
        for raw in sums_path.read_text(encoding="utf-8").splitlines():
            line = raw.strip()
            if not line:
                continue
            parts = line.split(None, 1)
            if len(parts) == 2 and parts[1].strip().lstrip("*") == zip_name:
                continue
            existing_lines.append(line)
    existing_lines.append(f"{digest}  {zip_name}")
    sums_path.write_text("\n".join(existing_lines) + "\n", encoding="utf-8", newline="\n")


def main() -> int:
    parser = argparse.ArgumentParser(description="Package Xuanyu standalone offline MCP bundle.")
    parser.add_argument("--version", default=DEFAULT_VERSION, help="Bundle version string.")
    parser.add_argument(
        "--binary",
        default=str(ROOT / "target" / "release" / "xuanyu-mcp.exe"),
        help="Path to compiled xuanyu-mcp binary.",
    )
    parser.add_argument(
        "--out-dir",
        default=str(ROOT / "artifacts" / DEFAULT_VERSION),
        help="Output artifacts directory.",
    )
    args = parser.parse_args()

    binary = Path(args.binary).resolve()
    if not binary.is_file():
        print(f"ERROR: compiled binary not found: {binary}", file=sys.stderr)
        return 1

    ephe_dir = ROOT / "web" / "src-tauri" / "resources" / "ephe"
    dianji_dir = ROOT / "rust" / "xuanyu-core" / "resources" / "dianji"
    xuanshi_dir = ROOT / "rust" / "xuanyu-core" / "resources" / "xuanshi"
    astro_gz = ROOT / "web" / "public" / "astrodata" / "astrodata-aa.sqlite.gz"
    astro_manifest = ROOT / "web" / "public" / "astrodata" / "astrodata-manifest.json"
    skill_md = ROOT / "skills" / "xuanyu-astrology" / "SKILL.md"

    for req in (ephe_dir, dianji_dir / "dianji.sqlite", xuanshi_dir / "editorial.sqlite", astro_gz, skill_md):
        if not req.exists():
            print(f"ERROR: required resource missing: {req}", file=sys.stderr)
            return 1

    ensure_windows_medium_integrity(binary)

    out_dir = Path(args.out_dir).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)
    zip_name = f"玄语_MCP_{args.version}_windows-x64.zip"
    zip_path = out_dir / zip_name
    prefix = f"玄语_MCP_{args.version}"

    tmp_zip = out_dir / f".{zip_name}.tmp"
    file_count = 0
    with zipfile.ZipFile(tmp_zip, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        add_file_to_zip(zf, binary, f"{prefix}/{binary.name}", zipfile.ZIP_DEFLATED)
        file_count += 1

        for path in sorted(ephe_dir.rglob("*")):
            if path.is_file():
                rel = path.relative_to(ephe_dir).as_posix()
                add_file_to_zip(zf, path, f"{prefix}/ephe/{rel}", zipfile.ZIP_DEFLATED)
                file_count += 1

        for path in sorted(dianji_dir.rglob("*")):
            if path.is_file():
                rel = path.relative_to(dianji_dir).as_posix()
                add_file_to_zip(zf, path, f"{prefix}/dianji/{rel}", zipfile.ZIP_DEFLATED)
                file_count += 1

        for path in sorted(xuanshi_dir.rglob("*")):
            if path.is_file():
                rel = path.relative_to(xuanshi_dir).as_posix()
                add_file_to_zip(zf, path, f"{prefix}/xuanshi/{rel}", zipfile.ZIP_DEFLATED)
                file_count += 1

        # Already gzip-compressed; store without double compression overhead
        add_file_to_zip(zf, astro_gz, f"{prefix}/astrodata/astrodata-aa.sqlite.gz", zipfile.ZIP_STORED)
        file_count += 1
        if astro_manifest.is_file():
            add_file_to_zip(zf, astro_manifest, f"{prefix}/astrodata/astrodata-manifest.json", zipfile.ZIP_DEFLATED)
            file_count += 1

        add_file_to_zip(zf, skill_md, f"{prefix}/skills/xuanyu-astrology/SKILL.md", zipfile.ZIP_DEFLATED)
        file_count += 1

        add_text_to_zip(zf, INSTALL_ALL_CMD, f"{prefix}/一键接入AI客户端.cmd", crlf=True)
        add_text_to_zip(zf, INSTALL_RO_CMD, f"{prefix}/一键接入AI客户端（只读模式）.cmd", crlf=True)
        add_text_to_zip(zf, UNINSTALL_ALL_CMD, f"{prefix}/一键卸载接入.cmd", crlf=True)
        add_text_to_zip(
            zf,
            BUNDLE_README.format(version=args.version),
            f"{prefix}/README.md",
            crlf=False,
        )
        file_count += 4

    if zip_path.exists():
        zip_path.unlink()
    shutil.move(str(tmp_zip), str(zip_path))

    digest = sha256_file(zip_path)
    update_sha256sums(out_dir, zip_name, digest)
    size_mb = zip_path.stat().st_size / (1024 * 1024)
    print(f"PACKAGED_OK {zip_path} ({size_mb:.2f} MB, {file_count} files)")
    print(f"SHA256 {digest}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
