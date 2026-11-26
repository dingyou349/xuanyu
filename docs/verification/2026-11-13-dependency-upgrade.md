# 依赖升级验证（2026-11-13）

## 已更新

- 本机 nvm 当前版本和项目 `.nvmrc`：Node.js 26.13.1 LTS；pnpm 12.18.0。pnpm 工作区已更新依赖及锁文件，冻结安装通过。
- Web、官网、cloud-node 和 Expo 使用 TypeScript 7.0.2 编译；Web 和 cloud-node 中仍依赖旧编译器 API 的工具或测试使用官方 `@typescript/typescript6` 兼容包。PDF.js 升级后移除已不存在的 `isEvalSupported` 参数。
- Rust 工作区锁文件已更新，直接依赖 `sqlx` 升至 0.9、`sha2` 升至 0.11；最低 Rust 版本声明升至 1.94。档案查询的动态 SQL 仅由固定片段和占位符生成，请求值仍通过参数绑定。
- Android 原生工程升级到 AGP 9.5.1、Gradle 9.9.1、Kotlin 2.4.21、AndroidX WebKit 1.18.0 和微信 SDK 6.8.40，迁移到 AGP 内置 Kotlin；Gradle 分发包校验和来自官方发布端。
- Expo 项目更新 SDK 58 范围内的依赖锁文件；Java 后端升级至 Spring Boot 3.5.16 和支付宝 SDK 4.40.1067.ALL。

## 本次验证

- `pnpm install --frozen-lockfile`、Web 完整类型检查、Web 生产构建、官网构建和 cloud-node 构建通过。前端重点回归 10 文件、50 项通过；PDF.js 对仓库实际 PDF 夹具成功提取文字。Web ESLint 通过，有 140 条警告。
- cloud-node 非数据库抽样 7 文件、59 项通过、1 项 todo；涵盖协议、加密和支付通知。切换旧 API 兼容包后，外部账本测试 23 项通过，cloud-node 构建再次通过。
- `cargo check --workspace --locked` 通过；八字、奇门和塔罗库测试分别通过 39、56、59 项。
- Android `testDebugUnitTest` 通过 18 项，`assembleDebug` 通过。微信 SDK 6.8.40 在 D8 阶段产生 stack map 警告，未验证真机支付。
- Expo 使用 TypeScript 7.0.2 后，类型检查和 29 项测试通过；Android bundle 在单次将临时目录设为工作区后导出成功。默认 Windows 临时目录下 Hermes 写入被拒绝；`expo install --check` 提示 TypeScript 版本超出推荐范围。
- Java 后端编译及 80 项非数据库测试通过。

## 未完成及限制

- Spring Boot 4.1.2 的 Jackson、Web 和持久化迁移需要单独验证；当前先保留 3.5.16，未执行数据库集成测试。SQLx 0.9 的档案存储运行行为同样尚未做数据库回归。
- Expo SDK 58 官方检查要求 React 19.3.0 和 TypeScript ~6.0.3；应用户要求，当前保留 TypeScript 7.0.2，类型检查和 Android bundle 已通过，但不属于 Expo 推荐的组合。React 保持 19.3.0。
- Android 新版工具链已通过上述本机测试；Kotlin 2.4.21 官方列出的完全支持范围最高为 Gradle 9.7.0 / AGP 9.3.1，当前更高组合尚需发布构建、真机和支付回归。
- 两项前端检查失败：`module-results-dependency-boundary` 发现 `ResultPanel.tsx` 引用 `ModuleResults`，`ui-copy-no-engineering-selfreport` 检出三维结果提示中的“可核对”。涉及源码及断言未在本次升级中修改；尚未确认与升级的关系。cloud-node 测试类型检查在 `ai-user-models-pg.integration.test.ts:87` 因模型类型缺少 `available` 失败：该测试预期返回不可用模型和暂停状态，当前实现没有 `available` 字段且在暂停时拒绝目录请求，需要结合数据库回归单独处理，未为通过类型检查改写断言。
- 用户此前要求删除的 `pc-ui` 目录仍因自动审批以 `blocked by policy` 拒绝删除而保留，本次未继续升级其独立旧依赖；其中 `vendor/source/ui/package.json` 仍声明 TypeScript `^4.1.2`，当前 PC 构建入口使用 Web 构建而不是此旧清单。
- 未运行完整前端、后端、Rust 全量测试、远端数据库测试或生产发布。

## 上游说明

- TypeScript 7 并行兼容方案：https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/
- Android 内置 Kotlin 与升级： https://developer.android.com/build/migrate-to-built-in-kotlin
- Kotlin/Gradle/AGP 兼容范围：https://kotlinlang.org/docs/gradle-configure-project.html
- Spring Boot 4 迁移：https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Migration-Guide
