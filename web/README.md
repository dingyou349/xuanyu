# 玄语 Web 与 Tauri 客户端

本目录维护 React 19 / TypeScript 前端工作台、随包资源与 Tauri 2 桌面/移动原生入口。环境准备与全栈启动见 [项目 README](../README.md#四快速启动与日常校验)。

## 目录速览

- `src/app/`：顶层应用组合 Hooks（`useAppThemeAndTasks.ts`）与全局浮层（`AppOverlays.tsx`）
- `src/shell/`：空间壳层（`AppShell`、`PrecisionTopRail`、`FloatingInstrumentDock`、`LingShuCommandPalette`、`appearance.ts`）
- `src/pages/observatory/`：双核观象台（`DualCoreObservatory`）与 60fps 活体浑天仪（`LiveArmillaryDial`）
- `src/ai/`：AI 问策工作台（`AIPanel.tsx`、`oracle/`、`oracleBridge.ts`、`celestialCitations.ts`、`piAgentRuntime.ts`）
- `src/components/`：共享基础控件（`ui/`）、工作台通用仪器（`workbench/`）、天文馆 HUD（`observatory/`）与时地控件（`time/`）
- `src/renderers/`：30+ 术数与占星专业盘面渲染器
- `src/platform/`：跨端传输层、WASM 计算 Worker、Tauri 桥接与 OpenAPI 生成客户端

详细前端分层与数据流见 [前端空间壳层与共享架构](../docs/architecture/frontend-architecture.md)。

## 常用开发与验证命令

在仓库根目录执行：

```powershell
pnpm dev:web                  # Vite 开发服务器（127.0.0.1:5173，代理至网关 8092）
pnpm typecheck                # TypeScript 严格类型检查
pnpm check:sharing            # UI 共享层静态门禁
pnpm --dir web test:unit      # 逻辑与契约单测
pnpm --dir web test:ui        # 组件与交互单测
pnpm build                    # 生产构建至 web/dist
```

- 界面规范以 [Web 设计规范](DESIGN.md) 与 [共享层开发约定](../docs/agents/shared-development.md) 为准。
- 本机代理与服务分工见 [前后端协作说明](../docs/architecture/2026-11-08-frontend-backend-handoff.md)，接口变更须同步 [API 契约](../docs/contract/README.md)。
- 桌面日常编译校验使用 `pnpm --filter horosa-web tauri:build --no-bundle`，移动端调试使用 `pnpm tauri:android` / `pnpm tauri:ios`。
- 早期 Web 阶段记录见 [FOUNDATION-ARCHIVE.md](FOUNDATION-ARCHIVE.md)。
