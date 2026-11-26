# 波斯向运步进边界（2026-11-02）

- 减号只允许回到参考端的出生时刻边界，不能继续退到边界前；直接编辑更早时间或从更早时间按加号前进仍可使用。比较时沿参考端 `DateTime` 默认东八区出生时刻及目标本命时区处理。按年进入 1582 年 10 月缺失日时，按参考端落在后移十日的位置；按月和按日保留各自的跳转规则。
- 隔离基线上三种时区的出生边界及一次改历年步进测试先失败；修复后隔离候选四个相关测试文件共 31 项、主工作区同组 43 项通过，两处 TypeScript 检查和隔离生产构建通过。构建使用 esbuild 标准输入回退，并提示已有的大型资源包。
- 固定 1990 年杭州本命，安装版 3.13 构建 `7d09acb4` 与隔离生产页面分别在 `+08:00`、`-05:00`、`+05:30` 时区逐一比较五种步长的正反操作、闰日、出生边界及从边界前向后前进，每时区 15 个状态；另用 1500 年本命比较改历前后 12 个年、月、日状态。共 57 个状态的目标时刻、请求行为以及有请求时的完整返回结果、两张应期表和刷新快照一致。脚本 `scripts/audit/direction-persian-steps-v313.mjs`，记录 `G:/CodexTemp/horosa-progressions-verify/persian-step-boundary-5c9eb9ec-{zone-plus8,zone-minus5,zone-plus530,historical}/report.json`。
- 320／360／390 像素 Chromium 触摸模拟分别验证减号停在出生边界、从更早时刻按加号前进、按钮可见及页面无横向溢出；加减按钮均为 44×51 像素。日期选择使用 DOM 事件模拟；脚本 `scripts/audit/direction-persian-steps-mobile-v313.mjs`，记录 `G:/CodexTemp/horosa-progressions-verify/persian-step-boundary-5c9eb9ec-mobile/report.json`。这些结果限于所列命盘、时区及浏览器操作，不代表真实手机、系统选择菜单、Tauri 壳或所有星运选项均已验证。
