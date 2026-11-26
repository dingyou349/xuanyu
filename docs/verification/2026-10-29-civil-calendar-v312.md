# 3.12 历法迁移验证

来源：官方 v3.12.0 `e31e684315804409818fcc9a89f7e7d714b03b19` 的 `civil_calendar.py`、前端 `civilCalendar.js` 与共享 fixture；主限、周期、埃及历的预期由该版本 Python + 随包 Flatlib + pyswisseph 独立生成，保留于 `rust/horosa-western/test-data/civil-calendar-v312-*-oracle.json`。

已迁移历史纪年（前 1 年为 -1、没有零年）、1582-10-04 的次日为 10-15、改历前儒略闰日、四位及更长有符号日期、秒进位跨日。共享 Rust 入口校验与前端微调/月历/世俗时间使用同一规则。西占衍生日期同步主限连续周年轴、返照/太阳弧、事件、择日、行星时、周期、埃及历天狼升年和 ACG 时空中点；给派生日期重新赋值后同步继承的 `ad`。

验证记录：

- `pnpm --filter horosa-web exec vitest run tests/civil-calendar-v312.test.ts tests/time-stepper-civil-v312.test.ts tests/calendar-month-local.test.ts tests/astro-civil-time-step-source.test.ts`：64 通过。
- `cargo test -p horosa-ephe --test civil_calendar_v312`：4 通过。
- `cargo test -p horosa-western --test civil_calendar_v312`：5 通过。
- `cargo test -p horosa-western --lib v312_`：4 通过。
- `cargo test -p horosa-western --lib historical_validation`：2 通过；前 44 年 legacy/Ptolemy 及改历前后共四组主限事件全五列指纹对齐上游。
- `cargo test -p horosa-western --lib`：203 通过；此后新增 ACG 儒略闰日回归并通过专项。
- `cargo test -p horosa-contract --lib v312_`：2 通过。
- 首轮 `cargo test -p horosa-contract --lib`：86 通过、5 失败、2 忽略，日志 `.data/calendar-v312-contract-test.log`；vendor 日界口径 / 快照字段差异随后在集成阶段按 3.12 源迁移、重录真实源金标并修复。完整复验已为 91 通过、0 失败、2 忽略，日志 `.data/v312-contract-final-green.log`，原失败日志保留。
- 历法相关 `git diff --check`：通过。

Windows Rust 验证使用 `CC=clang-cl`、`CXX=clang-cl`、`AR=llvm-lib`、`CC_PREFER_CLANG_CL_OVER_MSVC=1`，并将 VS LLVM x64 bin 放入 PATH。

范围说明：此记录确认上述计算与回归；界面浏览器验收、印占独立算法变化和全产品一致性由集成对照报告记录。

## 前端历史日期请求链收尾

已先以回归复现再修复 `-0044-03-15 → /0044/03/15`：所有目标目录中的全局连字符替换均改用共享 `civilInputDateToSlash`；`parseCivilInputDate` 与 `civilInputDateKey` 将 PC 的 `-44/3/15` 和移动端的 `-0044-03-15` 视为同一天，保留 BCE/CE 区别。现代斜杠转换结果保持原格式。

本轮修改范围：

- `platform/calendar/civilCalendar.js/.d.ts`：共享有符号输入解析、斜杠转换、身份键与民用墙钟时刻转换。
- `renderers/astroOriginalRadixParams.ts` 与 `direction` 的本命/派生请求入口：BCE 出生日期不丢负号；`primaryEventSelection.ts` 与 `AstroDirectBoard.tsx` 的日期身份比较识别历史纪年。太阳弧、瑞士次限、波斯盘的出生年提取和周年目标不再截断负年或生成零年。
- `platform/relative/relativeMobile.ts` 保留合盘/马克斯入参负号；`relativeMath.ts::middleDate` 按 v3.12 使用历史纪年与民用历，分钟舍入、时区折算和现代数据保持源口径。
- `platform/election/electionNative.ts`、`adapters/momentCompat.js`、`returnCharts.js`：择日盘 BCE 日期和 `ad` 一致，候选推进跨过改历缺日/公元纪元；主限行日期不再被 `slice(0,10)` 截成 `-0044-03-1` 而偏差 14 天。
- `platform/mundane/nativeRequest.ts`、`solunar.js`、`vedicMundane.js`：日期请求、事件求根和日期跨度改经同一民用时间轴。vendored 源变更逐项登记，反向还原 SHA 与原现代用例仍通过。
- `direction/astroClassicalTimeLordsOriginal.ts`、`astroClassicalDerivedOriginal.ts`、`persianSymbolicOriginal.ts`：古典时主、周年/小限、波斯应期完整解析 BCE 出生日并按民用历回写日期。
- `platform/taiyi/compute.ts`：不再用分隔符 split 吞掉年份符号；保持既有离线正年支持域，BCE/零年/不存在的民用日期明确返回无可用回退，不向 `lunar-javascript` 伪送正年。

新增 `web/tests/civil-derived-input-v312.test.ts` 的 10 项回归，覆盖入参负号、PC/移动等价日期、合盘、择日 `ad`、BCE 主限完整日号、太乙支持边界、世俗星期/间隔、无零年推进、古典时主与波斯应期。修复前实测出现 `/0044/03/15`、日期身份误拒、错误 `ad=1`、缺日异常、BCE 主限差 14 天、古典时主无法读取出生日期等失败。

独立上游预期：`scripts/audit/record-relative-middle-v312.py` 从官方 v3.12 `helper.py::getMiddleDate` 的原函数体生成 `web/tests/fixtures/relative-middle-v312.json`（27 组，源文件 SHA 记在 fixture）；含跨 BCE/CE、1582 缺日、早期儒略闰日、时区和分钟舍入。可用随包 pyswisseph Python 运行该脚本重新记录；缺运行依赖会直接失败，不生成跳过错误的金标。

最终验证：

- `.data/calendar-v312-derived-all-tests.log`：19 个测试文件、221 项全部通过。覆盖新 BCE 回归、上游中点金标、原始本命参数、古典时主、波斯、择日编排与源 SHA、世俗编排与源 SHA、合盘面板、太乙原版、太阳弧/流年/次限/周期、共享历法和时间微调。
- `node node_modules/typescript/bin/tsc --noEmit`（`web` 工作目录）：退出码 0；日志 `.data/calendar-v312-derived-typecheck-final.log`。
- `git -c core.whitespace=cr-at-eol diff --check`（本轮文件）：通过。vendored 源保持 CRLF，按其源 SHA 校验要求保留字节。
- `rg -n 'replace\(/-/g' web/src/direction web/src/platform/election web/src/platform/mundane web/src/platform/relative`：无剩余全局连字符替换。

## 最终日期弹窗入口

`components/DateTimePickerModal.tsx` 保留现代五列滚轮，新增始终可见的民用日期与含秒时刻输入；历史日期默认专业输入。初始/重开日期经共享民用历解析，月份可选日号来自 `civilMonthDays`，快捷微调复用 `shiftAstroCivilTime`。确认前校验有符号4/5位年份、无零年、儒略闰日、1582改历缺日及合法分秒；错误文本留在框中供修正。超出本地1900-01-31至2050年预览表时不展示农历/干支或本地校时结果。

新增 `date-time-picker-civil-v312.test.tsx` 的17项回归先全部失败，再全部通过；加上原有 `profile-roller-picker.test.tsx` 的12项滚轮/档案交互，共29项通过。日志 `.data/calendar-v312-picker-red.log`、`.data/calendar-v312-picker-green.log`；`pnpm --filter horosa-web typecheck` 退出0（`.data/calendar-v312-picker-typecheck.log`），相关文件 `git diff --check` 通过。本次生产代码只改该弹窗，没有改共享历法或后端。

真实 Chrome 通过 `TechniqueInput` 的出生时间“修改”按钮，分别填写 `1500-02-29`、`-0044-03-15`、`10001-03-15` 及 `12:34:56`；确认后重开仍保留日期符号和秒，再请求公共奇门计算。1440/360两个宽度共6次请求全部HTTP200，结果可见且无警报，弹窗及页面无横向溢出，运行异常0；另在两宽度实测非法 `1582-10-10` 不提交、保留输入并提示。报告 `.artifacts/v312-picker-qimen-browser/report.json` 含真实请求与状态、边界尺寸，目录包含12张弹窗/结果截图；已人工查看桌面和360宽BCE弹窗。

太乙结果页的旧显示条件另外以本地预览 `computed.ok` 为前提，导致后端已成功返回的 BCE 历史盘仍显示本地年份错误。现改为对真正选中的盘面判断，后端有效盘可以直接显示；请求按当前参数关联，换盘等待时不沿用上一盘，后端失败且无可用本地盘时显示真实错误。本地可选农历预览对五位年份直接返回不可用，避免第三方库在该范围抛错。

`taiyi-historical-backend-v312.test.tsx` 新增3个实际历史盘显示、换盘等待隔离和失败提示共5项回归，与弹窗及现有太乙交互共6文件53项通过（`.data/v312-final-modal-taiyi-tests.log`）。失败提示测试的 `beforeEach` 明确不返回 mock 函数，避免测试框架误当清理钩子再调用；实际异步错误路径保持原样验证。

最终生产预览 `http://127.0.0.1:5174` 重跑相同弹窗路径，太乙与奇门各6组全部通过，报告 `.artifacts/v312-final-picker-taiyi-production/report.json` 与 `.artifacts/v312-final-picker-qimen-production/report.json`。生产构建含类型检查，`.data/v312-production-build-final6.log` 退出0；两类结果无运行异常。该组另确认太乙 BCE / 五位年份后端真盘可以显示。
