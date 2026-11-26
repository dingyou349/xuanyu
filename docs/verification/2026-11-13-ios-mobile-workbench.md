# 手机工作台首批实施与验证

## 范围

按已认可的手机方案，首批接入四项底部导航、首页、技法目录、排盘输入和占星结果的盘面／数据切换。原「更多」入口从「我的」进入；最近工作使用当前会话中的真实结果，空状态不生成演示数据。输入页区分档案副本与临时草稿，日期、地点、坐标和时区的展示、选择器与提交使用同一份有效参数；手动时空参数提供字段级校验。网页计算结果补回所选地点名称。

占星结果沿用现有盘面和数据组件，参数及判读面板沿用现有工作台；八字、紫微等已有工作台未在本批全面重设计。AI 页补充短屏输入布局：发送准备信息可独立滚动，输入框和发送操作保留空间，预览详情可滚动并通过 Escape 关闭。

## 自动检查

- `pnpm typecheck` 通过。
- `pnpm build` 通过，产物写入现有 `web/dist/`；Vite 仍报告部分资源块较大及部分模块同时被静态和动态导入。
- `pnpm exec vitest run tests/technique-form-controls.test.tsx tests/workbench-reload-session.test.tsx tests/astro-mobile-workbench.test.tsx tests/design-routes.test.ts tests/design-shell.test.tsx --reporter=dot`：5 个文件、52 个测试通过。
- `pnpm exec vitest run tests/vedic-mobile-workbench.test.tsx tests/tarot-mobile-workbench.test.tsx tests/qizheng-mobile-workbench.test.tsx tests/qimen-mobile-workbench.test.tsx tests/astro-settings-mobile-controls.test.tsx tests/mobile-wheel-picker.test.tsx tests/ai-profile-mount.test.tsx --reporter=dot`：7 个文件、34 个测试通过。
- `pnpm exec vitest run tests/ai-send-context-preview.test.tsx tests/ai-profile-mount.test.tsx tests/ai-shell-misc-accessibility.test.tsx --reporter=dot`：3 个文件、18 个测试通过；其中档案挂载测试与上一组重复。

## 浏览器检查

- 在桌面浏览器模拟 320、390、430px 手机视口，以及横屏、宣纸和墨夜主题，检查首页、技法搜索、输入、导航和结果。搜索条件在离开技法库后返回时保留；「我的」中更多面板关闭后焦点回到触发按钮。
- 使用虚构的日期、地点和零经纬度／零时区完成实际本地排盘，检查参数提交、结果地点显示、参数修改与返回；无效坐标及时区在字段旁提示并可修正。占星盘面／数据切换和参数面板可打开；八字参数面板及紫微放大操作做了抽查。
- AI 在 320×568、390×844、430×932 视口下检查长提示时的输入、发送按钮和准备信息滚动；320px 下发送按钮为 44×44px，位于底部导航上方。窄屏顶栏文本不再与操作重叠，操作区可横向滚动。667×375 横屏下准备信息可滚动，聚焦输入后滚动至发送按钮完整可见。预览详情和全文浮层可显示，详情可通过键盘滚动、Escape 收起并返回按钮。没有发送 AI 消息。
- 本次复用已有本地服务进行验证，没有启动或终止其他实例。开发预览使用 `http://127.0.0.1:5173/?live=1#home`，以避免当前浏览器旧离线缓存影响对新代码的查看。

## 尚需验证

- 分批适配其余领域模块，特别是复杂、多层页签和多人资料流程；以上抽查不代表所有技法完成手机改造。
- 在 iOS Safari / WebView 真机或合适模拟环境验证安全区、软键盘、缩放、触摸手感和 VoiceOver。桌面浏览器的手机视口不能替代真机验证。
- 进一步覆盖文字放大、所有错误／加载状态和复杂数据，以及保存、历史和 AI 附带资料的完整端到端流程。
