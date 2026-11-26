# Horosa 用户原生应用

这是独立的 Expo / React Native 用户应用，与管理端分开，复用同一个 Horosa Node 业务服务和账号。当前代码接入账号登录与会话恢复、v2 套餐列表、创建待支付订单、订单核对、AI 权益快照、用量记录，以及按服务端模型目录分页读取的免费和权益剩余额度。模型和额度展示服务端读取快照。候选提供方披露与确认、AI 对话和分析提交仍待接入。原生支付入口显示不可用，等待支付 SDK 接入。其他 Horosa 功能仍待迁移。

## 本地运行

需要 Node 22、npm 与 Expo 支持的开发环境；依赖和锁文件只属于此目录。首次运行 `npm ci`。复制 `.env.example` 为 `.env`，将 `EXPO_PUBLIC_API_BASE_URL` 设置为业务服务的**源地址**（ASCII 域名或 IPv4，不含路径、查询、凭据；暂不支持 IPv6）；正式版本必须是 HTTPS。此变量会打包进应用，不得包含密钥。使用隔离测试服务和测试账号验证，不要在未知环境中创建真实订单。

通用主题数据来自仓库中的 `shared/design/tokens.ts`，Metro 配置将 `shared/` 加入可访问范围；构建或移动应用源码时需要连同该目录一起保留。原生控件及少量原生专属配色仍在本目录维护。

- `npm start` 启动 Expo 开发工具。
- `npm run android` 或 `npm run ios` 需要本机对应原生工具链与独立设备/模拟器；iOS 编译需要 macOS。
- `npm test` 执行 Node 下的客户端契约/恢复测试。
- `npm run typecheck` 检查 TypeScript。
- `npm run bundle:android` 只导出 Android JS/Hermes 资源，不构建 APK，也不证明设备交互通过。

Windows 上 Hermes 无法写入系统临时目录时，可在专用 PowerShell 终端内使用应用已有的临时目录和固定的导出目录。退出该终端即可恢复原环境。

```powershell
$expoTemp = (New-Item -ItemType Directory -Force '.tmp/android-bundle').FullName
$env:TEMP = $expoTemp
$env:TMP = $expoTemp
npm run bundle:android -- --max-workers 4
```

2026-11-25 在 Windows 用合成账号 API 地址完成 Android 导出。客户端用例 29 项和 TypeScript 检查通过。产物由 `dist/metadata.json` 引用，Hermes 字节码版本 99，SHA-256 为 `6c7d1296b78a577dc99ca1f7926127c49e6806dc4b8990348f0efb45f6ee3606`。

账号刷新凭据与待核对的订单请求保存在设备安全存储；访问令牌只保留在内存。保存的凭据和待核对订单绑定业务服务地址与账户。创建订单前先保存随机幂等键；请求结果不明确时不自动重试，用户可查看订单后主动使用原请求核对。订单状态与权益以服务端为准。

设备验收尚未完成。需分别核对安全区、系统键盘、屏幕阅读器、字体缩放、44 逻辑单位触控目标、会话恢复、断线恢复、支付不可用和订单状态；JS 打包或 Web 行为不能替代原生测试。
