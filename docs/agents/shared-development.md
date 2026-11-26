# 共享层开发约定

通用行为在实际所有者处维护一次。新增入口优先组合现有组件、适配器或契约。改动触及同一能力的重复实现时，将行为已经对齐的入口接回公共实现。

## 按能力查找所有者

| 改动类型 | 优先查阅 |
| --- | --- |
| 配色、响应式、动效、尺寸 | `shared/design/` 的令牌与断点，Web 和官网读取同一主题源。生成的 CSS 由令牌生成器维护。 |
| 控件、工作台、判读、时地输入 | `web/src/components/` 下的 `ui`、`shared`、`workbench`、`time` 与 `xq-ui`。组件用法见 [UI 共享层与迁移边界](../architecture/ui-sharing.md)。 |
| 请求、校验与跨端协议 | `docs/contract/`、`web/src/platform/apiTransport.ts`、`rust/horosa-contract/`。四项 Skill 试点从 `shared/techniques/pilot.v1.json` 和 `web/src/techniques/` 接入。 |
| 排盘、推运及输入归一化 | 按技法查找现有本地算源。Rust 计算由领域 crate 实现，`rust/horosa-service/` 与 `web/src-tauri/` 通过现有契约调用。Skill 试点按 [算源版本与验收](../../backend/skill-bridge/README.md) 升级。 |
| AI、快照与导出 | `web/src/ai/prepareTechniqueSnapshot.ts`、`web/src/ai/snapshotRegistry.ts` 及技法快照适配器，`web/src/platform/aiExport.ts` 负责导出。画面、AI 和导出按同一份已确认的计算结果和来源生成。读写遵循现有的本地保存及云档案设置。 |
| 回归与测试工具 | 现有能力套件、公共夹具、`scripts/test-maintenance/` 和 `scripts/reference-test-workflow/`。按 [测试管理与维护](testing.md) 更新断言和参考证据。 |

## 每次变更

1. 先搜索同类入口、公共组件和现有测试，确认它们共享的行为。公共能力沿现有入口扩展，确有通用职责缺口时再提取。属于当前技法的算法、流程、盘面几何、星曜等领域语义和来源说明由技法持有。
2. 共享层从下层协议、配置、类型和令牌取用能力，具体页面调用共享层。需要共用的逻辑当前藏在页面里时，提取能独立描述的部分，让原入口和新入口一起调用。对同名但算法、提交时机或边界不同的行为，分别保留领域口径。
3. 在相应能力套件验证公共行为和受影响的调用方。UI 核对适用的桌面、手机、主题和键盘交互。改计算源或协议时，用相同输入比较参考结果、展示、AI 快照和导出，并覆盖错误与旧数据。
4. 提交说明写清公共入口、受影响的调用方和实际验证范围。确需保留专用实现时，在相关架构说明或验收记录写明位置、适用范围、无法共用的行为和验证。历史候选随相关改动逐项收敛。

## 自动检查

| 入口 | 检查范围 |
| --- | --- |
| `pnpm check:sharing --staged` | 从 Git 索引读取暂存的 Web/共享源码、公共断点与审计基线，对新增候选输出文件和行号。工作区安装的测试维护钩子会自动调用，候选供本次提交复核。 |
| `pnpm check:sharing` | 全量核对 Web 与 `shared/` 代码中的候选。检查裸控件样式、通用外观字面量、断点、浮层、共享 UI 对页面/技法/应用外壳的反向依赖，以及 `shared/` 对各端内部源码的静态依赖。 |
| `pnpm verify --only=ui-sharing`、`scripts/ci/m0.sh` | 复用同一个全量检查。维护共享入口、断点或基线时执行全量；候选超出历史基线时检查返回非零。 |
| `pnpm check:contract`、`cargo xtask check-layers` | 接口变更沿用契约与生成客户端检查，Rust 依赖变更沿用工作区分层检查。领域结果由对应套件与参考回放核对。 |

新克隆使用 `pnpm test:maintain -- install-hook` 接入提示型检查。当前工作区沿用已安装的钩子。暂存检查发现候选时，先复核本次改动的归属，再运行所需的回归。

新增候选应回到正确的共享所有者，确有业务差异时逐项核对后登记例外。以下历史依赖已登记，后续触及时优先整理所有权。

- `components/time/` 的民用时刻与日期字段仍复用已实现的时区和时历适配。
- `ResponsiveWorkbench` 复用当前视口判断与技法可见性上下文。
- `XQDrawer` 复用现有桌面布局判断。

自动检查覆盖可静态识别的依赖与样式。功能是否真正同口径由对应能力的回归与参考结果确认。
