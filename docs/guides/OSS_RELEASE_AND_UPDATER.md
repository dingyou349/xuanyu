# 玄语完全开源离线版发布与自动增量更新指南

本文档记录**单向洁净导出**发布开源社区版（`github.com/dingyou349/xuanyu`）及 **Windows / Android 双端同构增量更新** 的完整流程。私有研发主干（`origin/master`）保持原样，不破坏现有云端或商业化模块。

---

## 一、首次发布前的一次性密钥与资产准备

### 1. 生成 Minisign 更新签名密钥对（Windows 与 Android 共用同一把公钥验真）

在**源码目录之外**的安全目录执行（例如 `C:\Users\mi\.xuanyu-keys\`）：

```powershell
mkdir "$HOME\.xuanyu-keys" -Force
node web/node_modules/@tauri-apps/cli/tauri.js signer generate --write-keys "$HOME\.xuanyu-keys\xuanyu-oss-update.key"
```

产出两份文件：
- `xuanyu-oss-update.key`（私钥，**绝不提交到仓库**，仅写入 GitHub Actions Secret）
- `xuanyu-oss-update.key.pub`（公钥，内置到开源发布的客户端中作为防篡改信任根）

### 2. 生成 Android 长期签名 Keystore（用于 APK 无缝覆盖升级）

```powershell
keytool -genkeypair -v -keystore "$HOME\.xuanyu-keys\xuanyu-android.jks" `
  -alias xuanyu-release -keyalg RSA -keysize 4096 -validity 10000
```

> 同一把 Keystore 签出的后续新版 APK，Android 增量更新合成后才能直接覆盖安装、保留本地命盘数据。

### 3. 在 GitHub 仓库配置 Secrets 与 Variables

进入 `https://github.com/dingyou349/xuanyu/settings/secrets/actions` 配置：

| 类型 | 名称 | 说明 |
| --- | --- | --- |
| Secret | `XUANYU_UPDATE_PUBLIC_KEY` | `xuanyu-oss-update.key.pub` 完整内容 |
| Secret | `XUANYU_UPDATE_PRIVATE_KEY` | `xuanyu-oss-update.key` 完整内容 |
| Secret | `XUANYU_UPDATE_PRIVATE_KEY_PASSWORD` | 若生成密钥时设置了口令则填写，否则留空 |
| Secret | `XUANYU_ANDROID_KEYSTORE_BASE64` | `xuanyu-android.jks` 的 Base64 编码 |
| Secret | `XUANYU_ANDROID_STORE_PASSWORD` | Keystore 密码 |
| Secret | `XUANYU_ANDROID_KEY_ALIAS` | 例如 `xuanyu-release` |
| Secret | `XUANYU_ANDROID_KEY_PASSWORD` | Key 密码 |
| Variable（可选） | `XUANYU_WINDOWS_UPDATE_MIRRORS` | 国内备用镜像清单 URL，如 `https://xuanyu.app/downloads/windows/x64/latest.json` |
| Variable（可选） | `XUANYU_ANDROID_UPDATE_MIRRORS` | Android 备用镜像清单 URL，如 `https://xuanyu.app/downloads/android/android-latest.json` |

### 4. 上传超大离线数据资产包（`assets-data` Release）

玄学史（~98 MB）与名人星盘库（~48 MB）不进入 Git 历史，统一托管在 GitHub Release `assets-data` 标签中供源码构建按 SHA-256 自动拉取：

```powershell
node scripts/oss/fetch-offline-assets.mjs --pack --out .artifacts/assets-data
gh release create assets-data .artifacts/assets-data/* `
  --repo dingyou349/xuanyu `
  --title "Offline Data Assets (XuanShi & AstroData)" `
  --notes "SHA-256 verified offline SQLite datasets for full offline builds."
```

开源开发者克隆仓库后只需运行一条命令即可拉齐离线数据：

```bash
node scripts/oss/fetch-offline-assets.mjs
```

---

## 二、日常开源发版流程

### 1. 先本地试导出并预览（不推送 GitHub）

```powershell
# 预览最新已提交的 HEAD（默认 dry-run，不碰远端）
node scripts/oss/publish-github-oss.mjs

# 如需预览当前工作区尚未提交的改动
node scripts/oss/export-community.mjs --working-tree --out .artifacts/oss-preview
```

该步骤会自动：
1. 剔除全部商业化/支付/云运维/内部对照数据与私密测试；
2. 自动剥离 Android 壳中的微信与支付宝 SDK 及支付类，保留纯离线 APK 壳与增量更新器；
3. 保留 `shared/cosmetics/` 与 `web/src/cosmetics/`，并通过 `VITE_XUANYU_EDITION=oss` 自动免费解锁全部典藏外观与盘面皮肤；
4. 逐文件扫描防泄露规则（服务器 IP、本地绝对路径、私有仓库地址、支付网关与私钥 PEM）。

### 2. 确认无误后推送开源仓库并触发自动构建与增量发版

```powershell
node scripts/oss/publish-github-oss.mjs --push --version 0.6.0 --tag
```

推送 `v0.6.0` 标签后，`.github/workflows/release-oss.yml` 自动完成：
- 构建内置 `xuanyu-mcp.exe` 与全量离线资产的 Windows NSIS 安装包；
- 构建内置全量离线资产的纯离线 Android APK；
- 自动拉取上一版本 Release 安装包，使用 `scripts/release/prepare-oss-update.py` 生成 Windows 与 Android 的 Zstandard `--patch-from` 差量补丁（`.delta`）、Minisign 签名清单（`windows-x64-latest.json` 与 `android-latest.json`）及 `SHA256SUMS.txt`；
- 发布到 GitHub Releases，所有已安装旧版的 Windows 与 Android 客户端将在后台或点击「设置 → 通用 → 检查更新」时自动拉取几 MB 的增量补丁、本地合成校验后一键升级。
