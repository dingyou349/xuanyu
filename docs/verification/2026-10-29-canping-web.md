# 参评网页计算入口修复验证

日期：2026-10-29，分支 `codex/upstream-3-12-sync`。

生产子菜单验收发现「数算 → 参评」提交 `/charts/calculate` 返回 400：原生算法和 Tauri 路由已经存在，但旧计算契约目录没有参评。修复增加独立 `shusuan/canping` Chart RPC，直接复用 `horosa-shusuan::shusuan_canping::calculate_chart`；网页 `publicApi` 和 `calculateChartNative` 通过该 RPC 消费真实 `ResultCode/Result`，校验结果后包装为现有 Chart。未修改旧计算目录及冻结的 Node 接口。

计算请求保留出生日期、秒级时间、时区、经纬度、性别与原始 options，并展开已存的 `canpingMethod/dayunRule` 供原生算法读取。参评面板的设置重算继续使用现有强制重算路径。失败信封和缺少本命/四柱/大运的响应会报错，不包装为成功命盘。

验证证据：

- 修复前真实 HTTP：`/api/v1/chart-rpc` 对 `shusuan/canping` 返回 400 `未知 chart_rpc action`；记录 `.data/v312-canping-http-before.json`。
- 原生新增路由测试先失败，再通过；参评专项共 **6 项通过**，包含原始 100 个本命案例、14 个逐岁案例，以及实际出生数据/性别/取法变更。日志 `.data/v312-canping-rpc-green.log`。
- 网页真实信封包装、两个计算入口、设置再起盘和出生参数保留、失败响应拒绝，以及现有桥接/契约回归：**3 个文件、10 项通过**。日志 `.data/v312-canping-web-green.log`。
- 类型检查通过；本范围 `git diff --check` 通过。
- 更新原生服务后实际 HTTP 返回 **200**；1990-03-15 14:23:00 女命、古法、八字大运的结果为 `method=gu`、`dayunRule=baziStyle`、`baziSourced=true`，四柱为庚午/己卯/己卯/辛未。记录 `.data/v312-canping-http-after.json`。

运行 `node scripts/audit/canping-v312-browser.mjs`（本次使用 5173 最新前端、8090 原生服务；可通过 `HOROSA_AUDIT_URL` 指定验收地址）：

1. 通过实际主菜单进入「数算 → 参评」，表单提交 1990 女命，读取 React 结果中的实际原生本命和四柱，确认该次出生数据已返回。
2. 修改取法为古法、大运为八字大运后起盘，确认 `gu/baziStyle/baziSourced=true`，同一出生数据及原生四柱保持一致。
3. 在 390 × 844 视口打开参评输入深链，以 2001-02-03 08:09:10 起盘，确认结果使用新的生日与四柱。
4. 共记录 4 次实际参评 RPC；运行时异常 0；手机页面横向溢出为 false。桌面和手机截图已打开目视检查。

证据：[浏览器报告](../../.artifacts/v312-canping-browser/report.json)、[桌面截图](../../.artifacts/v312-canping-browser/desktop-canping.png)、[手机截图](../../.artifacts/v312-canping-browser/mobile-canping.png)。

集成收尾已向 ResultShell 工具条传入实际 `chart` 与 `onRecalc`，移除错误的未接入提示，重算与导出沿用现有真实入口。数算工具条及既有面板测试通过；最终生产浏览器截图以总报告所列版本为准。
