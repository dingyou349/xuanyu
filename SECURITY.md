# 安全策略 · Security Policy

## 支持的版本

我们为最新的 `main` 分支及最新发布的开源社区版本提供安全修复。

## 如何报告安全漏洞

如果你发现了安全漏洞（例如 XSS、路径穿越、WASM/本地计算安全边界、或依赖供应链风险），**请不要在公开 Issue 中直接披露利用细节**。

请通过以下方式私密反馈：

1. 在 GitHub 仓库页面使用 **Security → Advisories → Report a vulnerability**（GitHub Private Vulnerability Reporting）提交详细复现步骤与影响范围；
2. 我们会在收到报告后的 **72 小时内** 确认受理，并在修复完成后与你协调披露时间。

## 本地优先安全原则

- 开源版默认采用 **Local-First（纯本机优先）** 运行模式：生辰档案、排盘结果、对话记录与你自行填写的第三方模型 API Key 仅保存在你的浏览器本地存储（IndexedDB / LocalStorage）或本机 SQLite 中，**不会上传至任何第三方统计或追踪服务器**。
- 在自托管部署（Docker / Nginx）中启用 HTTPS 时，建议开启标准安全响应头（仓库内置 [`deploy/oss/nginx.conf`](deploy/oss/nginx.conf) 已包含基础加固配置）。
