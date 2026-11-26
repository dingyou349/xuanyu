# 星运 3.12.0 专项对齐（进行中）

固定本命：1990-01-01 12:00:00，+08:00，30N/120E；参考端为 v3.12.0，桌面 Chromium 1440px。完成 28 个技法默认页面控件初步清点，原始文件 `.artifacts/direction-inventory/inventory.json`；清点只记录可见项，不等于对每个选项完成数据核验。许多原版控件使用 Ant Select，必须逐一展开才能枚举完整选项。

## 2026-10-29 太阳弧阶段

- 星运太阳弧入口改为真实目标时刻、本命内圈及太阳弧外圈，提供五种步长、交点逆移和八档相位容许度；有效时间更改自动重算，提交应用待选交点／容许度，失败后可重试。交点设置与星运族共享，旧请求及换盘不会把旧盘存为新参数的快照。旧太阳弧面板仍由其他原有入口使用。
- 参考接口实测发现网页服务太阳弧旧路由对方向格式经纬度未正确归一，桌面命令走旧引擎。两端改走同一契约原生入口；固定杭州本命太阳应在第 10 宫，网页回归修复前落第 2 宫，修复后网页及桌面命令均通过 `.data/solararc-service-red.log`、`.data/solararc-service-green.log`、`.data/solararc-tauri-test.log`。桌面命令是测试函数调用，尚非运行桌面壳页面。
- 17 组请求与参考完整响应逐字段相同：全部八档容许度、额外 -1、交点、时区、三个目标日期、宫制、Lahiri 及另一闰日出生盘；见 `.artifacts/direction-solararc/backend-matrix.json`。这些是直接接口的有限样本，未覆盖全部设置交叉组合或历史日期。
- 固定 2024-01-31 12:00:37 下，五种步长在双端的显示时间一致，参考端通过组件方法、本端通过控件操作：`.artifacts/direction-solararc/step-ui.json`。固定杭州盘和 2026-10-29 12:34 +08:00，两端逐选八档容许度并提交，相位每行行运星、本命星、角度及原始误差经同一参考接口中介比对一致：`.artifacts/direction-solararc/orb-ui.json`、`reference-orb-clicks.json`；参考目标时间通过组件方法设定，页面绘图对返回对象附加的布局字段未纳入相位比较。
- 相位区改按行运星两列分组，并显示星体与相位符号；相关组件回归 `.data/solararc-aspect-red.log`、`.data/solararc-aspect-green.log`。开发页面 1440/360px 加载双盘与相位，无页面横向溢出：`.artifacts/direction-solararc/layout.json`、`desktop.png`、`mobile.png`。盘面细节、相位的完整视觉与宫位标注、移动可读性、参考日期控件和所有显示设置尚未完整移植或验证。
- 组件测试覆盖控件、重试、请求竞态和月底步进：`.data/solararc-more-tests.log`；关联四文件 24 项通过 `.data/solararc-regression.log`，独立类型检查通过 `.data/solararc-typecheck.log`。完整双端控件操作、其他命盘、日期边界、快照内容与桌面壳运行仍待验证，不能视为太阳弧或整个模块完成。
- 最终四文件 28 项通过 `.data/solararc-regression-final2.log`，生产构建含类型检查通过 `.data/solararc-final-build.log`，有大资源包提示。生产预览 1440/360px 加载双盘及 39 条相位、页面无横向溢出：`.artifacts/direction-solararc/production-layout.json`；不证明全部视觉细节或移动端可读性。
- 固定杭州本命、2050-12-31 23:59，双端实际切换交点逆移开／关并提交，参考页面相位与参考接口一致，本端内外圈各 12 个默认星体黄经与参考响应一致：`.artifacts/direction-solararc/node-ui.json`。北交点从 20.291624° 变至 256.613648°，验证覆盖明显逆移；参考目标时刻由组件方法设定，盘面坐标与视觉尚未逐一核验。
- 固定公元后出生盘，对公元前 44 年、公元前 1 年末、公元 1 年初、1500 年闰日与 1582 年改历前后共六个目标时刻，太阳弧双端完整接口响应逐字段相同：`.artifacts/direction-solararc/historical.json`。这是直接请求对照，不等于历史日期 UI 全部通过。
- 新增组件回归验证快照含实际目标时间、时区、相位及换盘时隐藏旧盘，太阳弧 7 项通过：`.data/solararc-snapshot-test.log`。
- 太阳弧和小限相位接入参考格式的后天宫标注：行运和本命分别取各自对象的 house 与 ruleHouses；切换不重新请求，保存偏好。开关移至占星「显示与样式」设置抽屉，两个技法共用；小限相位由平铺表改为按行运星分组。17 项组件回归通过 `.data/house-info-final.log`，占星侧栏相关 13 项回归通过 `.data/house-info-sidebar-regression.log`，类型检查通过；开发页以 1990 杭州本命盘实际从占星设置开启后，太阳弧、小限分别出现标注，完成后恢复开关。后续共享设置入口的扩展及剩余缺口见本文末节。
- 测试中 5175 开发页面指向较旧 8090 服务时小限返回目标参数错误；源码路由与较新 8093 服务对相同输入可成功取数。5176 开发服务临时代理 8093 后小限页面成功显示，部署时需更新实际运行的后端程序；这不是旧服务与新源码一致性的验证。

## 2026-10-29 小限法阶段

- 小限页面接入真实后端推进盘、相位与双盘，提供目标日期、时间、时区、五种步长、交点、容许度、年／月／日及五个起点。年/月/日起点仅影响本地摘要；请求失败和换盘时不以旧盘或模拟盘冒充结果，设置持久化并支持重试。
- 修正原生接口恒星黄道本命数据，17 组直接请求的完整响应与参考逐字段一致，包括全部 8 个界面容许度、额外 5°、交点、时区、三种目标日期、宫制、Lahiri 和另一闰日出生盘：`.artifacts/direction-profection/backend-matrix.json`。并非全部设置组合或界面点击的对照。
- 固定杭州盘、2026-10-29 12:34、+08:00，双端实际切换 3 种粒度和 5 个起点，15 组摘要星座、宫位、主星及年龄一致：`.artifacts/direction-profection/summary-ui.json`。参考目标时刻通过组件状态设定；文本与布局仍有差异，未覆盖其他目标时间和命盘。
- 开发页面在 1440/360px 加载真实双盘与 50 行相位，无页面横向溢出：`.artifacts/direction-profection/layout.json`、`desktop.png`、`mobile.png`。移动盘面文字密集，不能据此证明可读性；两端完整盘面几何、日期控件及所有显示设置尚未逐项对照。
- 参考源码中手动提交及步进携带秒数，首次请求按分钟格式化；修复本端步进丢秒，初始控件保留当前秒数。新增回归先失败后通过，三文件 29 项通过：`.data/profection-seconds-red.log`、`.data/profection-seconds-green.log`；此项尚未做双端实际控件对照。
- 同一参考日期组件的月底步进采用溢出到下一月第一日的规则；本端小限修正后，2024-01-31 月步进为 2024-03-01，秒数保持不变。固定此日期 12:00:37，双端年、月、日、小时、四分钟各步进一次后显示时刻一致：`.artifacts/direction-profection/step-ui.json`；参考通过组件方法操作，本端通过页面控件操作，未比较盘面或其他日期边界。关联三文件 30 项通过：`.data/profection-month-red.log`、`.data/profection-month-green.log`。
- 对照参考日期组件和表单，日期、时间、时区更改会立即发起请求；本端改为有效输入即重算，无效的编辑草稿不请求，提交仍可重试。相关回归先失败后通过，三文件 31 项通过：`.data/profection-auto-red.log`、`.data/profection-auto-green.log`。此项依据源码及本端组件测试，尚未逐项做双端界面操作。
- 按参考构造函数补齐出生日期恰为当前日期时初始目标跳到次日的边界；组件回归 `.data/profection-birth-day-red.log`、`.data/profection-birth-day-final.log`。此场景尚未实测双端页面。
- 最终五文件 57 项回归通过 `.data/profection-final-regression.log`；生产构建含类型检查通过 `.data/profection-birth-day-build.log`，仍提示大资源包。生产预览 1440/360px 加载真实双盘和 50 行相位且无页面横向溢出：`.artifacts/direction-profection/production-layout.json`。该烟测不证明移动文字可读或盘面与参考完整一致。
- 小限组件和关联回归通过：`.data/profection-ui-green.log`、`.data/profection-regression-fix.log`，另外三个关联文件 29 项通过 `.data/profection-regression.log`；类型检查与契约来源测试通过 `.data/profection-typecheck2.log`、`.data/profection-contract-test.log`。桌面壳实际运行、历史日期、全部选项的双端实际交互以及整个星运其他技法仍需验证，不能视为模块完成。

## 已完成与已发现

## 2026-10-29 行星弧接口阶段

- 网页与 Tauri 行星弧统一使用契约入口，保留方向格式的出生经纬度、目标时区、古典参数和自定义岁差。恒星黄道日盘按参考实现使用默认 Lahiri，恒星本命盘使用所选岁差并返回宿信息；修复前非默认岁差的旋转角与宿数据均有差异。
- 固定出生资料的真实参考服务与本端完整 JSON 对照 20 组零差异：七个弧源、八个容许度、交点逆移、古典设置、异地及时区、Lahiri、Raman 和一组自定义岁差。脚本及结果 `.data/planetary-arc-options-audit.mjs`、`.data/planetary-arc-options-audit.log`。其中并非所有参数组合或日期边界，不能作为穷举证明。
- Rust 行星弧适配器 3 项、太阳弧金标 1 项、Tauri 命令 1 项及前端两文件 29 项通过。参考端页面实际查看确认双盘在左、选项表单在右；本端仍为纵向布局，目标日期／交点／容许度的提交交互及完整可视对照尚未移植或逐值核验，故行星弧仍为部分完成。
- 生产构建含类型检查通过，日志 `.data/direction-planetary-arc-build.log`；仍有大型资源包提示。

## 2026-10-29 行星弧界面与状态阶段

- 桌面改为本命内圈、行星弧外圈及右侧表单；使用共享星体、希腊点、度数和相位显示设置。默认目标为命盘时区的明天此刻，默认容许度取全局行运设置，交点逆移与其他向运页面共享。日期、时间、时区及步进触发重算，容许度和交点修改可通过提交或其他触发重算的操作生效。旧请求不能覆盖新结果，也不能把旧盘保存成新参数的 AI 快照。
- 对照参考 `AstroPlanetaryArc` 的 `submit`、`changeArcSource`、`componentDidUpdate` 和 `requestData`：时间选择和步进保留秒数；切换弧源或换盘时请求按分钟截断。换盘时目标时区改为新本命时区，目标日期与弧源保留，当前表单选项参与重算。实际参考页面选 14:37:56 后切换月亮至水星，结果时间为 14:37、秒数回到 0；开发页面输入 12:34:56 后相同切换，目标时间显示 12:34。两端当时本命资料和目标时刻不同，这只验证交互规律；其他上述状态由组件回归覆盖，不代表已逐值完成双端 UI 验证。
- 工作台原本在换盘时重建整个面板，导致上述表单保留行为无法发生；现仅行星弧保留面板并在内部失效旧结果，其他技法继续按原方式重建。工作台换盘与本命重排回归均通过，相关三文件共 40 项通过：`.data/direction-planetary-arc-board-green.log`。界面仍有参考壳、日期控件、双盘细节与移动端差异；七弧源、八容许度、交点及所有时间步长尚未全部通过真实双端 UI 操作和显示结果比较，其他出生资料与边界亦未完成。接口阶段的 20 组比较范围不变。
- 固定 1990 年出生盘，以出生时刻、闰日末秒、含秒目标、跨年及 2050 年末五个时刻分别请求月亮、火星、太阳弧；15 组真实双端完整 JSON 逐字段一致，脚本与结果 `.data/planetary-arc-dates-audit.mjs`、`.artifacts/direction-pdchart/planetary-arc-dates.json`。该比较不覆盖历史日期、公元前、其他命盘或全部弧源的日期交叉组合。
- 最新生产构建及类型检查通过：`.data/direction-planetary-arc-board-build.log`；仍有大资源包提示。

## 2026-10-29 行星弧历史日期阶段

- 目标日期改用民用历输入与校验，可输入公元前的负年份、儒略历闰日和五位年份；禁止公元零年及 1582 年 10 月 5–14 日。跨公元前后和历法切换的日步进用共享民用历实现。真实开发页面输入 `-0044-03-15` 后计算出盘，输入 `1582-10-10` 时显示错误并禁用提交。另有公元 1582 年 10 月 15 日至 9999 年的原生日期日历；文本输入和日历尚未还原参考端纪元／年月日分列选择器。
- 固定公元后出生盘，对目标公元前 44 年、公元前 1 年末、公元 1 年初、1500 年闰日及 1582 年切换前后六个时刻，月亮弧真实双端完整响应逐字段一致：`.data/planetary-arc-historical-audit.mjs`、`.artifacts/direction-pdchart/planetary-arc-historical.json`。请求固定出生纪元为 AD，覆盖范围仅限这些直接接口请求。
- 当时发现参考 UI 的公元前目标切换有行为差异：`AstroPlanetaryArc.submit` 把目标纪元写入 `params.ad`，参考 `PerChart` 同时把它当出生纪元。参考实际页面将 2026 年出生盘的目标从 AD 切换 BC 后，双盘内圈太阳从天蝎约 5° 变为天秤约 19°，出生信息文字仍显示 2026 年。以 1990 年出生资料对参考接口的独立探针改变 `ad` 从 1 到 -1，本命太阳从 280.474432° 变为 265.070428°：`.data/planetary-arc-ad-probe.mjs`。本端当时保留出生盘纪元；该差异后续已按参考行为修正，2026-11-01 的实际页面复核见文末「行星弧目标纪元」。

## 2026-10-29 行星弧双端选项阶段

- 固定 2026-10-29 15:16:19、+08:00、119e19/26n04、Alcabitius 本命盘和 2026-10-30 15:16 目标，两端页面逐一选择七种弧源；双圈各 12 个默认星体的实际显示星座、度和分全部一致。木星弧交点接近分界时，用两端实际显示值比较，不能简单对原始黄经截分；同盘真实接口原始交点黄经也完全一致（`.data/planetary-arc-ui-match-probe.mjs`）。这不证明所有显示开关、盘面几何或其他出生盘一致。
- 同盘太阳弧、交点逆移关闭，逐选八档容许度并提交；参考页面发起请求，本端实际相位表行数依次 49、71、87、110、135、161、195、229，与参考接口逐档返回条数一致，接口原始行见 `.artifacts/direction-pdchart/planetary-arc-orb-ui-oracle.json`。参考页面不显示该相位表，故未完成双端表格逐行比较；参考请求正文加密，不能据此声称已直接核验其明文参数。选 0.5 度的提交请求在独立捕获中确认，其余七档在逐项操作中捕获。
- 同盘太阳弧、5° 容许度开启交点逆移后，两端双圈南北交显示度分一致；该目标与出生时间相近，不足以覆盖显著逆移及关闭状态的完整参数组合。
- 日期／时间编辑与提交现在按参考发送含秒的时间，切换弧源仍按分钟发送；接口返回的日期字符串因此也跟随触发方式。四文件 51 项测试通过：`.data/direction-planetary-arc-final-regression.log`。
- 对齐同盘过程中发现工作台重排的 HTTP 请求将经纬度以字符串传入要求数字的严格契约，实际 400；契约入口现将有效十进制字符串转换为数字，非法文本仍交给契约拒绝。开发页面同一组出生资料与经纬度实际重排成功。此修复仅覆盖十进制字符串，方向字母格式未转换。
- 行星弧辅助明细此前从本命星体目录查找阿拉伯点，明明本命盘有该点也显示“—”；改为从本命阿拉伯点目录取黄经，推运黄经仍使用响应数据。新增回归先复现空值再通过，四个关联测试文件共 52 项通过：`.data/direction-arc-lot-red.log`、`.data/direction-arc-lot-regression.log`。该明细是本端附加表，并非参考页面逐行对照。
- 1990 年杭州本命到 2050 年末、2000 年闰日纽约本命到 1980 年初，七种弧源与交点逆移开／关共 28 组，参考与本端完整接口响应逐字段一致；两组均包含明显交点差异。结果 `.artifacts/direction-pdchart/planetary-arc-node-matrix.json`，脚本 `.data/planetary-arc-node-matrix.mjs`。这是直接接口对照，不代表远期目标的双端实际界面交互已覆盖。
- 此阶段生产构建和类型检查通过：`.data/direction-planetary-arc-final-build.log`，存在大资源包提示；上述辅助点明细修复在构建后加入。

## 2026-10-29 波斯向运日期与接口阶段

- 波斯向运增加按本命时区初始化为明天此刻的目标日期和分钟输入、年／月／日／小时／四分钟步进，以及“此刻”；保留原有年龄快捷输入。速率、方向及应期年数保存并在重新进入时恢复；终生应期由最多 200 条改为参考的 800 条并提示截断。请求变化时旧派生盘不能用于新参数的 AI 快照；快照传递目标时刻。组件回归先失败后通过：`.data/direction-persian-date-red.log`、`direction-persian-cap-red.log`、`direction-persian-settings-red.log`、`direction-persian-stale-red.log`、`direction-persian-final-regression.log`。
- 修复后端对方向格式坐标回落到零度、四角被错误旋转，以及本命盘字段不完整的问题。向运星按参考保留本命四角不动、用五度律和宫制重挂宫位；本命对象／相位及希腊点从共享真实本命计算。原问题先由来源金标测试复现（`.data/direction-persian-backend-red.log`），固定盘完整响应以 1e-8 数值容差回归通过（`.data/direction-persian-matrix-rust.log`）。
- 新服务与参考端实际 HTTP 比较：1990 年杭州与 2000 年闰日纽约两张本命，各三种速率和两种方向，12 组完整响应逐字段一致：`.data/persian-direction-matrix-final.log`、`.artifacts/direction-pdchart/persian-direction-matrix.json`。历史目标校验回归通过 `.data/direction-persian-bce-rust.log`。这不是全部时刻、参数或真实界面操作的证明。
- 本端仍有显著 UI 差异：波斯向运仍用通用双盘与纵向工具栏，日期控件与参考不同；邻近应期列、滚动定位、所有星体显示设置和五档应期年数的实际双端结果尚未核验。年龄快捷输入只按整数年份修改日期；不能将其当作参考日期控件的等价替代。初始 12 组接口差异记录 `.data/persian-direction-matrix.log`，修复后才完成上述对照。
- 1440px 开发页面实际输入 2030-02-28 14:42、Naibod、反向，请求正文和成功响应均确认，页面 578 条应期、无横向溢出：`.artifacts/direction-pdchart/persian-ui.json`、`persian-local.png`。截图发现反向象征弧显示漏负号，已加回并先失败后通过测试；最终三文件 21 项通过 `.data/direction-persian-final-regression2.log`。生产构建及类型检查此前通过 `.data/direction-persian-build.log`，负号修正发生在构建之后，仍需最终重建。
- 固定杭州盘、2050 年目标，四档宫头前移、三个容许度、交点逆移、另一宫制、Lahiri／Raman／自定义岁差及一组古典选项共 13 组参考和本端完整 HTTP 响应逐字段一致：`.data/persian-options-matrix.log`、`.artifacts/direction-pdchart/persian-options-matrix.json`。均为单参数或单组设置，不是组合穷举，也不是参考端 UI 点击证据。
- 增加“确定”重试同一时刻，先复现请求失败后没有重试入口，再通过测试；最终三文件 22 项通过 `.data/direction-persian-final-regression3.log`。
- 桌面壳的 `persianchart` 原先落入不支持的方法分支，现路由至网页服务所用共享契约；真实命令函数测试先报 unsupported 再通过，`.data/direction-persian-tauri-red.log`、`.data/direction-persian-tauri-green.log`。未启动 Tauri 壳做页面验证。
- “确定”按钮加入后的最终生产构建及类型检查通过 `.data/direction-persian-retry-build.log`；有大资源包提示。

- 主限桌面技法轨位置改为右侧；结果表位于生命时间轴之前，原时间轴及手机布局保留。`.artifacts/direction-layout-production/report.json` 为生产构建 1440/360 浏览器测量；仍未达到桌面整体布局完全一致。
- 主限年龄采用原版一位小数，同时保留未舍入数值；年龄与影响期采用同源民用历墙钟轴，覆盖 1582 改历与跨纪元。回归 `.data/direction-current-regression.log`。
- 同盘六个流派切换，原始完整五字段比较 `.artifacts/direction-pd-preset-compare/report.json`：默认及希腊化逐字段精确；其余四项数量、事件顺序及日期一致，弧度浮点差最大 1.1368683772161603e-13 度。
- 同盘 11 种弧算法切换，`.artifacts/direction-pd-projection-compare/report.json`：Ptolemy、Edmund Jones 逐字段精确；其余浮点存在微差。Along Ecliptic 与 Horosa 原方法分别有同秒事件的顺序差异；按迫星、应星、类别、日期和弧度 1e-10 容差匹配时全体事件相同。此容差仅用于诊断同值事件，不掩盖上述原始精度及排序差异。
- 25 个内置时间钥匙及 User 默认值逐项真实切换，每项 680 条原始五字段均逐位一致；结果 `.artifacts/direction-pd-timekey-compare/report.json` 与 `.artifacts/direction-pd-customkey-compare/report.json`。自定义的其他输入值仍未覆盖。
- 法达 / 129 年体系统一星运入口自动取数，换盘不允许旧异步结果覆盖新盘；同一本命的完整源周期响应逐字段相同（`.artifacts/direction-timelords-compare/data-report.json`），实际浏览器逐项日期分别 51、49 个一致（`report.json`）。只覆盖该盘默认设置。
- 普通推运默认按命盘时区的今日 12:00 计算，保留按年龄的切换；有回归。同一出生盘及目标时间下，朔望月、恒星月、旧引擎三种月长实际后端返回（含二次、三次、小推运）全 JSON 精确一致，`.artifacts/direction-progressions-data/report.json`；该项是直接请求比较，尚未完成三种切换的双端 UI 操作验证。
- 自定义时钥每年度数 2.5 的双端实际切换及 680 条五字段结果精确一致，`.artifacts/direction-pd-customkey-25-compare/report.json`。已核对原版界系标签，星运界推运与主限扩展将原本的“莉莉界”显示名修正为“托勒密界·经典传本”；数值映射保持原样。
- 映点、界和平行分别通过真实桌面勾选与重算，结果依次 849、1098、849 条，完整五字段精确相同（`.artifacts/direction-pd-extensions-compare/report.json`，仅这三项通过）。应星、迫星选择暂未通过：参考端点击“下降 DSC”实际抛出 `TypeError: Cannot read properties of undefined (reading 'setState')`，并未勾选，CDP 日志 `.data/direction-ext-trace-exceptions.log`。源码 `AstroPrimaryDirection.js` 将未绑定的类方法传作回调；不把源端异常计为本端通过。

本阶段回归 7 个测试文件 50 项通过（`.data/direction-latest-regression.log`）；新增时区测试和时限自动加载测试等 21 项通过（`.data/direction-current-regression.log`）。生产构建包含类型检查，`.data/direction-partial-production-build.log` 退出 0；生产预览 1440/360 布局烟测以及法达、129 年结果日期核对通过，报告分别为 `.artifacts/direction-layout-production/report.json`、`.artifacts/direction-timelords-production/report.json`。

未完成：全部技法各选项的切换和数据、主限自定义取值与扩展/列/方向/宫制组合、上面列出的极小数值和排序差异，以及桌面界面整体逐项还原。参考截图与本端初期截图的出生资料不同，不可据此比较事件条数。所有以上结果仅覆盖明确记录的本命资料，不能证明其他资料或组合全部一致。

## 2026-10-29 普通推运桌面阶段

- 桌面推运入口改用双盘、三方法页签和位置／相位表，手机端保留原工作台；双盘宫制名称改用真实宫制枚举。修正英文星座名称、推运盘未就绪时不显示本命盘冒充推运盘、以及旧请求覆盖新结果的问题。
- 3 种月长 × 3 种方法共 9 组，在固定命盘、目标 2026-10-29 12:00:00 下，真实双端 UI 切换后比较推进时间、九行位置和完整相位表，星体符号映射后均一致；原始页面表格和比较结果为 `.artifacts/direction-progression-ui-options/report.json`、`comparison.json`。生产服务三种月长的完整后端 JSON 与 3.12 精确一致：`.artifacts/direction-progressions-production/report.json`。
- 上述九组只验证固定命盘和目标时刻，尚未覆盖日期时间代表值和边界、设置持久化、完整双盘绘制差异与其他技法，不能视为整个模块完成。对照仍有页面外壳和细节差异；桌面入口保留本项目全局布局。
- 3 文件 27 个相关测试通过（`.data/direction-progressions-desktop-regression.log`）；生产构建含类型检查通过（`.data/direction-progression-desktop-build.log`）。生产 1440px 页面真实双盘、正确宫制与位置表可见且无页面横向溢出；360px 保留手机工作台且无页面横向溢出，证据 `.artifacts/direction-progression-desktop-production/report.json` 和 `.artifacts/direction-progression-mobile-production/report.json`。

后续普通推运需补核：桌面新面板的 AI 技法快照、持久化月长选项、换盘时派生盘状态、失败后的重试及完整双盘绘制；这些尚未纳入九组表格比较。

## 2026-10-29 推运设置与赤纬推运阶段

- 普通推运、赤纬推运、恒星推运共用并持久化月长设置；在浏览器切换页面、重开后核对为恒星月，普通推运 AI 快照含相同选项。换盘时隐藏旧派生盘，计算失败后允许重新尝试；对应回归覆盖这些状态。证据 `.artifacts/direction-progression-settings/report.json`、`.data/direction-refresh-regression.log`。
- 普通推运按五个日期时间（包括本命时刻、跨日、闰日及秒数）和三种月长，共 15 组请求，与参考端完整 JSON 逐字段相同：`.artifacts/direction-progression-dates/report.json`。
- 赤纬推运切换目标时刻和月长时自动重算，旧请求不得覆盖新状态；修正原生接口的目标和推运时间字段为原版的含秒 `time`，移除额外的 `timeFull`。同样 15 组直接请求的完整 JSON 逐字段相同：`.artifacts/direction-declination-dates/report.json`。修复前差异及回归见 `.data/direction-declination-stamp-red.log`、`.data/direction-declination-stamp-green.log`。
- 赤纬推运三种月长 × 三种方法共 9 组，固定目标 2026-10-29 12:00:00 在真实双端切换，星体符号和正数前缀归一后，十星赤纬、完整平行表及推进时刻一致：`.artifacts/direction-declination-ui-options/report.json`、`comparison.json`。界面文字、排版和赤纬图仍未完成逐像素对照；日期边界的 UI 切换、其他命盘及全部技法仍需继续验证。

## 2026-10-29 恒星推运桌面阶段

- 桌面恒星推运接入双盘与右侧位置／相位表，移动端保留原工作台。恒星本命盘和推运盘均由服务重算；恒星本命盘未完成、取失败或换盘期间，不得混用回归盘或上一命主，失败后可重试。回归证据 `.data/direction-sidereal-wheel-red.log`、`.data/direction-sidereal-route-green.log`、`.data/direction-sidereal-retry.log`。
- 三种月长 × 三种方法共 9 组，固定命盘与目标 2026-10-29 12:00:00 的双端真实切换，星体符号映射后九行位置、完整相位表及推进时间一致：`.artifacts/direction-sidereal-ui-options/report.json`、`comparison.json`。五个日期时间 × 三种月长的完整后端响应一致：`.artifacts/direction-sidereal-dates/report.json`；均为 Lahiri 岁差及固定出生资料。
- 移动端 360px 冒烟保留三种月长和 48 项岁差设置、无页面横向溢出：`.artifacts/direction-sidereal-mobile/report.json`。其他岁差、日期切换实际界面、双盘绘制和布局细节仍待核对，不能据此认定整个恒星推运完成。
- 生产构建含类型检查完成（`.data/direction-sidereal-build.log`）；1440px 生产预览确认双盘 SVG、两张表和三项基本输入可见，页面无横向溢出：`.artifacts/direction-sidereal-desktop-production/report.json`。构建提示存在大资源包。

## 2026-10-29 界推运阶段

- 原版完整响应与当前本命比较发现若干日期差 1 秒；根因是原版 `Datetime.fromJD` 重建后调用 Swiss UT1→UTC、截断小数秒，本端采用四舍五入。现按源流程换算，同时保留超出 Swiss 日期范围时的回退；新增来自真实参考服务的 60 行回归数据 `rust/horosa-western/test-data/distributions-v312-fixed-chart.json`。界推运 4 项及共享日期函数的主限界向运 4 项 Rust 测试通过。
- 同一出生日期的昼盘 12:00 与夜盘 23:00 下，四种内置界系及一组不同昼夜自定义表的每一行字段与参考服务一致；昼盘另验证自定义夜表省略。分别见 `.artifacts/direction-distributions/variants.json`、`custom.json`、`night.json`。本端浏览器实际切换五种选项后，60 行响应及页面日期与参考响应一致，见 `local-ui.json`；原版界系通过全局设置选择，尚未完成参考端逐选项 UI 操作。
- 修正外部全局界系及昼夜自定义表覆盖旧本命设置，禁止以不同出生资料发送旧盘上升点，并补全紫气、暗月名称。桌面表显示参考端五列并扩大可视区域，手机仍保留弧段和五项选项；1440/360 浏览器测量及截图见 `layout-1440.json`、`layout-360.json`。界面外壳和控件仍与参考端有差异，未计为完整 UI 移植。
- 关联 5 个前端测试文件 97 项通过，日志 `.data/direction-distributions-final-regression.log`。上述结果只覆盖两张同地点、同日期的昼夜命盘及所列自定义表，其他出生资料、极端历法和全部技法仍待核验。
- 全局狮子界优先和双子界序开关各以关／开实际请求比较：参考端界推运的托勒密两套固定公表不随这两个开关变化，原版 `TermDirection._buildTerms` 证实只在迦勒底和自定义界系使用请求级表；原生界推运与主限界向运现按此行为处理，不改变其他使用请求级界表的功能。修复前差异与修复后结果见 `.data/direction-distributions-suboptions.log`、`.artifacts/direction-distributions/variants-suboptions.json`；这不是参考端界面开关操作证据。
- 生产构建含类型检查通过（`.data/direction-distributions-web-build.log`，有大资源包提示），生产预览 1440/360 检查见 `production-1440.json`、`production-360.json`。最终服务重新验证四项内置界系及夜盘五种设置均 60 行精确一致。

## 2026-10-29 年龄推进点阶段

- 固定本命（1990-01-01 12:00，+08:00，30N/120E）完整年龄点接口和参考服务逐字段相同，含 73 行、宫头及七个穿越结果：`.artifacts/direction-agepoint/data.json`。桌面真实双端页面逐行比较四列，星体和星座符号映射、空格归一后 73 行一致：`.artifacts/direction-agepoint/ui-comparison.json`。参考端该页面没有选项，固定 72 年。
- 夜盘（1990-01-01 23:00，杭州）及另一张闰日本命（2000-02-29 06:34:56，北京）完整接口也逐字段一致：`.artifacts/direction-agepoint/charts.json`。恒星黄道测试尝试因本命排盘输入被拒而未取得结果，不计通过。
- 桌面视图改为原版标题、关键岁数及四列表格，手机保留年龄输入和扫描选项；1440/360 无页面横向溢出。手机实际切换 36、72、108、144 年，对照 72 年参考结果的共同区间及穿越结果一致；72 年以外的额外区间未与参考服务比较。`.artifacts/direction-agepoint/ui.json`。这不证明页面外壳、颜色、全部命盘或恒星黄道均一致。
- 禁止出生参数变化时用旧本命七星发起计算；桌面视图及换盘保护回归先失败后通过。相关 3 个测试文件共 45 项通过，`.data/direction-agepoint-regression.log`，类型检查 `.data/direction-agepoint-typecheck.log` 通过。原版和本端桌面截图 `.artifacts/direction-agepoint/reference.png`、`local.png`，仍有全局外壳与表格配色差异。
- 生产构建与类型检查通过（`.data/direction-agepoint-build.log`，有大资源包提示），1440/360 生产预览再次检查上述 72 年结果及四个手机扫描选项：`.artifacts/direction-agepoint/production-ui.json`。

## 2026-10-29 回归轴阶段

- 与参考端比较发现原实现对部分 1 月 1 日出生盘将太阳返照算到前一年，另有秒和上升差异；参考源 `build_return_timeline` 使用本命时刻而非午夜作为年度搜索种子，并按四舍五入的当地秒重排盘。已在共享契约层实现此计算，网页服务及 Tauri 命令均接入；保留独立太阳／月亮返照原有语义。来源金标 Rust 回归 `.data/direction-return-rust-final.log` 通过。
- 固定本命从 2026 年起 12 年的完整响应与参考服务逐字段相同：`.artifacts/direction-return/baseline.json`。另核对夜盘、闰日出生、1 年和 4 年区间、Lahiri 恒星黄道及含角秒坐标共五组，完整响应一致：`.artifacts/direction-return/cases.json`。含角秒坐标验证中修复了显式 lat/lon 被旧 latitude/longitude 覆盖的问题。这仅覆盖所列数据，不证明全部年份、岁差或地点。
- 桌面改为原版日月时间轴入口，自动加载、随参数重算，以命盘时区确定默认年份；旧请求晚回不得覆盖新结果，变更参数时不使用旧结果生成快照。输入两端实际切换到 2024 年起 2 年，默认 12 行和该 2 行的五列比较一致（原版传统星座名按等价名称归一）：`.artifacts/direction-return/ui-comparison.json`。移动端原有行星返照保留，Tauri 通道尚未实际启动核验；桌面外壳和表格配色仍不同。
- 相关 3 个前端测试文件 8 项通过，`.data/direction-return-regression-final.log`；Tauri 命令路由的来源金标测试通过（`.data/direction-return-tauri-final.log`），未实际启动桌面壳。接口使用出生时刻种子的修复前证据见 `.artifacts/direction-return/seed.json` 和 `.data/direction-return-capture.log`。
- 生产构建含类型检查通过（`.data/direction-return-build-final.log`，有大资源包提示）；1440/360 生产预览的 12 行日期与参考一致、页面无横向溢出，手机仍有行星返照面板：`.artifacts/direction-return/production.json`。

## 2026-10-29 星历桌面阶段

- 桌面星历改为日期区间、行运触发本命、刷新及事件／行运触发／每日位置／升落现象四页，使用同一次 `astroextra/ephemeris` 完整响应；按本命时区默认从今日起 90 天，保存行运开关，并监听全局食时口径。换参时隐藏旧结果，迟到请求不能覆盖新结果；手机保留原月表及扩展面板。
- 固定本命 1990-01-01 12:00、杭州，2026-10-29 至 2026-11-08 真实双端页面四个页签逐表逐格相同：事件四表为 5/0/1/0 行，行运触发 38 行，每日位置 11 行，升落现象三表为 10/10/5 行。`.artifacts/direction-ephemeris/ui.json`。本端实际关闭行运并切页返回仍关闭，见 `option.json`；参考端开关关闭的实际 UI 操作尚未对照。
- 上述日期下行运开启与关闭，以及 2024-04-01 至 04-15 的朔望食时口径，三组完整后端响应与参考服务逐字段相同：`.artifacts/direction-ephemeris/data.json`。仅涵盖所列单盘和区间；其他地点、长区间截断、食甚口径实际设置和边界未覆盖。
- 前端三项测试通过，覆盖四页渲染、选项持久化、旧请求隔离、经纬度别名及全局食时变化；日志 `.data/direction-ephemeris-regression.log`。独立类型检查通过 `.data/direction-ephemeris-typecheck.log`。页面外壳和颜色仍有差异；Tauri 桌面壳、星历 AI 快照、更多输入与设置组合需继续验证。
- 生产构建含类型检查通过（`.data/direction-ephemeris-build.log`，有大资源包提示）；生产预览 1440px 为四页桌面入口、360px 保留月表，均无页面横向溢出，见 `.artifacts/direction-ephemeris/production.json`。关联三文件 24 项回归通过，`.data/direction-ephemeris-full-regression.log`。

## 2026-10-29 主限法盘日期推演阶段

- 补齐日期到主限弧的 26 种参考时间钥匙、12 种宫制映射，网页服务和 Tauri 日期请求均接入同一契约；事件弧请求保留原事件盘路由。固定 1990-01-01 杭州盘、2026-10-29 的 26 钥匙、12 宫制、角秒坐标、Lahiri 恒星黄道共 40 组完整响应逐字段一致，见 `.artifacts/direction-pdchart/matrix.json` 和 `.data/direction-pdchart-matrix-final.log`。
- 另比较出生当时、出生前、跨时区闰日、逆向、闰日出生纽约、未来出生、Raman 恒星黄道、高纬 Placidus 和 Along Ecliptic 共 9 组。未来盘 ΔT 校准后仍有 26 个浮点末位差，最大 4.2633e-14 度；其他 8 组完整响应逐字段一致。见 `.artifacts/direction-pdchart/boundaries.json`、`.data/direction-pdchart-boundaries-final.log`。Rust 来源响应回归含未来及 Raman 样本，数值容差 1e-8，`.data/direction-pdchart-boundary-rust.log` 通过。样本并非全参数空间。
- 主限法盘页面改接真实日期盘与本命内圈、推运外圈，提供日期、时间、时区、步长、13 种方法、26 钥匙及自定义率、顺逆；首事件缺省取主限表首条可显示事件，无行时退到出生次日；旧请求、换盘及手动改时刻与自动首事件竞态受到保护。界环及当前 ASC 界显示按本命界系计算。截图 `.artifacts/direction-pdchart/reference-date.png`、`local-date.png`。
- 同一固定盘参考和本端默认首事件均为 1990-03-21 22:20:48、四分钟步长、白羊水星界 12–20 度；后端回包日期存在参考同样的 1 秒截断。Placidus 在本端实际重新计算后切换到主限表，投影与宫制均为 placidus，`.artifacts/direction-pdchart/sync-ui.json`。会话设置仅在本浏览器会话和同一命盘下共享，不证明随盘持久保存、新盘种子与原版一致。
- 相关前端 4 文件 47 项通过 `.data/direction-pdchart-regression-last.log`；360px 页面宽度检查无横向溢出 `.artifacts/direction-pdchart/mobile-ui.json`，但该检查时双盘仍在加载，不能证明移动画盘完成。参考 UI 的日期控件与盘面绘制、显示设置仍不同；方法和钥匙的全量真实双端 UI 交互、界系与特殊命盘、AI 快照、桌面壳实际运行及换盘／失败恢复仍需逐项验证。其他星运技法和主限天球的工作仍未完成。
- 最后一次生产构建（含类型检查）通过，`.data/direction-pdchart-build-last.log`；存在既有大包提示。后端追加 ΔT/岁差修正后重跑上述 40 组均无差异：`.data/direction-pdchart-matrix-last.log`。
- 时间控件新增参考版年／月／天／小时／四分钟步长及按当前时区取“此刻”；“确定”可重新请求当前时间并从失败恢复。主限表为空、缺同步版本或参数时允许计算，空结果不标为已同步；状态区显示所选方法、钥匙、方向和度分。参考版固定盘的当前状态与首事件对照见 `reference-date-ui.json`、`local-date-ui.json`。
- 开发服务真实页面固定盘四分钟步进由 1990-03-21 22:20:48 变为 22:24:48；360px 下双盘加载完成，18 个外圈对象、页面无横向溢出：`.artifacts/direction-pdchart/controls-ui.json`、`mobile-controls-loaded.png`。四个相关测试文件 53 项通过：`.data/direction-pdchart-controls-regression2.log`。时区“此刻”、失败重试、空表同步判定通过组件测试；尚未对全部步长、时区和设置进行真实双端交互逐项对照。日期输入外观、盘面星曜和显示设置仍未完全对齐；会话级同步不等于参考盘持久化。
- 本阶段生产构建（含类型检查）通过：`.data/direction-pdchart-controls-build.log`，仍有大资源包提示。

## 2026-10-29 主限法双盘显示阶段

- 对照参考 `AstroChartCircle.drawDoubleChart` 修正共享双盘黄经方向（上升点居左、黄经递增逆时针），并同步修正当前界高亮弧方向；主限盘接入参考默认 12 个星曜、原版星盘字体和星体所在星座的度分及逆行／留驻标。用户保存的星曜选择作用于两圈；空选择保留宫位与本命上升定位。已修复占星星曜选择保存为空后下次读取又全选的问题。
- 主限盘中心绘制真实本命 `normalAsp` 中所选星曜和相位，未返回相位时不推断；星曜筛选会同步过滤相位；默认不绘制三王／凯龙之间的相位。相位类型读取参考同名 `aspects` 本地设置，空数组不显示相位。
- 固定 1990 杭州盘：按参考页面 `.artifacts/direction-pdchart/reference-date-ui.json` 中星曜文本逐项记录的两圈各 12 项度分，与本端实际 DOM 一致；本端真实页面绘出 6 条本命相位，选择日月后仅显示两圈日月，清空后保留 12 宫、无相位。360px 加载完整后无横向溢出，见 `.artifacts/direction-pdchart/wheel-oracle.json` 和 `mobile-wheel.png`。这些相位只验证存在及筛选，没有对每条线的坐标、颜色或所有相位设置进行双端核验。
- 四文件 61 项通过：`.data/direction-pdchart-wheel-verified-tests.log`。参考端与本端的画盘布局、文字避让、宫头标注、主题及全部全局显示选项仍有差异；移动截图的密集文字较小，不能视为完整 UI 移植。尚未覆盖全部星曜/阿拉伯点、所有设置组合或其他技法的双盘回归。
- 本阶段生产构建及类型检查通过：`.data/direction-pdchart-wheel-build.log`；构建仍提示大资源包。

## 2026-10-29 主限双盘星体与希腊点选择

- 主限盘增加行星及希腊点两个独立选择页，按参考目录提供 40 个行星项（其中 9 个参考端不适用项禁用）与 33 个希腊点，并分别保存选择；选择作用于本命与推运两圈。双盘从两份实际响应读取各自的希腊点，未返回的数据不推算。
- 固定 1990 杭州盘，真实本端页面依次勾选全部可用项，推运外圈 31 个星体与 33 个希腊点的黄经逐项与参考服务 `/predict/pdchart` 响应一致，无额外或缺失项：`.artifacts/direction-pdchart/points-lots-ui.json`。这是本端实际选择与参考后端数据的对照，尚非参考端每项选择的 UI 交互对照；本命圈、所有输入组合、视觉符号与拥挤状态仍需进一步核验。
- 四个关联文件共 63 项测试通过 `.data/direction-pdchart-lots-full-tests.log`，类型检查通过 `.data/direction-pdchart-lots-typecheck.log`。主限盘其余显示设置、参考视觉布局、星运其他技法及各选项的全量双端验证尚未完成。
- 全选 64 项的桌面截图 `.artifacts/direction-pdchart/all-points.png` 中两圈文字严重拥挤；当前避让不能视为参考端 UI 一致，也不能作为全选可读性的验收证据。
- 本阶段生产构建（含类型检查）通过：`.data/direction-pdchart-lots-build.log`，仍有大资源包提示。

## 2026-10-29 主限双盘部分盘面显示选项

- 主限法盘新增“行星度数”“符号盘(隐度数)”“相位线”“三王星间相位线”四项，默认值按参考盘面标志；分别保存并在重进后恢复，符号盘优先于行星度数。隐藏度数时继续用原版字体符号、保持盘宽；相位线仍仅使用真实本命相位，三王星范围含天王、海王、冥王、凯龙。
- 固定 1990 杭州盘：参考端通过 app 状态更新盘面标志，本端通过实际控件切换。参考双盘关闭度数或开启符号盘时文本数量均从 255 降到 135，本端两圈 24 项度数均隐藏、24 个星体仍在；两端关闭相位线均消失。加入四颗现代星后，开启三王相位使参考端新增两个相位（120°、180°），本端也新增这两种角度（凯龙–冥王和凯龙–海王）。证据 `.artifacts/direction-pdchart/display-ref.json`、`display-ui.json`。参考初始盘相位 SVG 有 9 条，包含 3 对完全重叠的反向重复线；本端画 6 条去重线。尚未验证各线坐标、配色及其他命盘，也未逐一比较所有相位类型。
- 上述四项目前由主限盘自身的存储项管理，尚未与参考的全局设置页和其他技法统一；“行星”、宫头度数、四角线、界环、颜色与其他盘面设置仍未完整移植。本端控制布局不是参考全局设置抽屉。全选星体的重叠及其它技法仍需处理。
- 四个关联测试文件共 64 项通过 `.data/direction-pdchart-display-regression.log`，其中覆盖设置组合、持久化与符号盘宽度；参考端设置使用状态派发，非逐次人工点击。
- 本端真实页面关闭度数及相位后刷新，所选 32 个双圈星体仍在，度数与相位保持关闭；见 `display-ui.json` 的 `afterReload`。参考端跨页和重启设置同步尚未逐项验证。
- 最终生产构建及类型检查通过 `.data/direction-pdchart-display-build.log`，仍提示资源包较大。

## 2026-10-29 本命与主限盘显示同步

- 将上一阶段的盘面标志抽成共享存储。本命占星页的“度数”和“相位线”开关与主限盘对应设置双向同步并跨页面恢复；主限盘启用符号盘时本命的度数开关显示关闭，从本命重新开启度数会解除符号盘。修复本命经典圆盘未响应星体度数开关，以及本命工具栏相位开关在受控设置下不生效；主限盘选择星体的事件也会刷新已挂载的本命设置。
- 本端真实页面：主限盘关闭度数与相位，返回本命并排盘后两个开关均关闭，星体度数为 0；本命重新开启后显示 15 个星体度数，返回主限盘两圈显示 24 个度数及 6 条相位：`.artifacts/direction-pdchart/global-display-ui.json`。这是本端跨页行为，参考端全局设置已经在前阶段通过状态派发验证标志含义，本次未复验参考全局设置的实际点击和跨页持久化。
- 五个相关测试文件共 42 项通过 `.data/direction-global-display-regression-final.log`；覆盖同时挂载、工具栏切换、重新挂载和符号盘优先级。类型检查通过 `.data/direction-global-display-typecheck.log`。这只覆盖本命经典圆盘和主限盘：本命其他盘面美术、三王开关和其他星运技法尚未接入完整共享设置，所有盘面开关、真实端到端组合与密集文字视觉仍未完成。
- 最终生产构建含类型检查通过 `.data/direction-global-display-build.log`，仍有大资源包提示。

## 2026-10-29 波斯向运阶段

- 波斯向运双盘内圈改用向运接口返回的本命盘及相位，外圈使用该接口的向运星体；参考布局补充宫头、角线与共享盘面显示标志。时间控件支持纪元、年、月、日、时、分和五种步长；从 2024-01-31 向后一个月按参考端溢出到 2024-03-01，直接编辑月份则截到月末。换出生资料而旧本命尚未重排时，隐藏旧应期和旧向运结果。
- 固定 1990 杭州盘下，三种速率、两个方向和五种年限共 30 组，参考端通过下拉菜单、本端通过控件切换，确认参考端请求结束及三个最终选项后，终生和邻近应期表逐格比较无差异，超过 800 条按参考上限截断：`.artifacts/direction-pdchart/persian-click-matrix.json`。快速连续切换时参考端旧异步请求会覆盖新年限，复现 `.data/direction-persian-click-matrix2.log`；本端防止旧请求覆盖新状态，未复刻该竞态。
- 同盘与 2000-02-29 纽约盘的三种速率、两个方向共 12 组向运接口响应逐字段一致：`persian-direction-matrix.json`；另有 13 组宫头提前量、容许度、交点、宫制、恒星黄道及古典设置请求逐字段一致：`persian-options-matrix.json`。这些是直接请求的有限样本，不代表全部设置组合。
- 固定盘 2024-01-31 12:00 起分别按年、月、天、小时和四分钟步进，双端目标时间一致；向运太阳黄经显示精度内一致：`persian-time-compare.json`。参考端以组件方法驱动，未穷举时区、历法与逆向步进边界。
- 固定盘默认页面表格比较无差异，1440px 布局无页面横向溢出：`persian-full-ui-compare.json`；双端截图为 `persian-reference-layout.png`、`persian-local-layout.png`。双盘的完整坐标、字体避让、颜色和所有共享设置仍需逐项核验，页面外壳也有差异。
- 开发页面 360px 下双盘加载完成、页面宽度 360px 无横向溢出，见 `persian-mobile.json`、`persian-mobile.png`；盘面文字很小且密集，不能据此认定移动端可读性合格。
- 两个关联测试文件 18 项通过：`.data/direction-persian-final-regression.log`；换盘保护的失败复现见 `.data/direction-persian-stale-red.log`。独立类型检查和生产构建通过：`.data/direction-persian-final-typecheck.log`、`.data/direction-persian-final-build.log`，构建仍提示大资源包。仍需验证日期与显示设置的参考控件交互、更多命盘与边界、移动端可读性和桌面壳、AI 快照及整个星运其余技法；本阶段不能视为模块完成。

## 2026-10-29 返照相位显示

- 对照 v3.12.0 的太阳、月亮返照源码，相位按行运星分组、显示参考符号与误差，并读取共享的后天宫开关；行运信息取首次返照响应，本命信息取本命盘。切换月返照第二盘时，相位仍使用首次返照，符合参考代码。行星弧参考页面目前只展示相位标题，未将本端已有列表当作参考行为验证。
- 先增加太阳／月亮返照的宫位来源及开关回归，修改前两项失败（`.data/return-aspect-group-red.log`）；修改后关联四个测试文件 41 项通过（`.data/return-aspect-group-final.log`）。`pnpm --dir web build` 完成，含类型检查，但仍有大资源包提示（`.data/return-aspect-build.log`）。本次未重新实测返照页面双端视觉、窄屏可读性或全部容许度与命盘组合，不能据此认定返照或整个星运模块完成。

## 2026-10-29 返照布局

- 对照 v3.12.0 页面，太阳／月亮返照桌面改为左侧盘面及底部页签、右侧控制与相位，双盘内外圈选择始终可见。手机将盘面置于控制与相位之前，相位单列；附加的星体和阿拉伯点表保留在下方。参考端日期、地点控件及提交语义尚未移植，本次布局并非完整 UI 对齐。
- 固定 1990-01-01 杭州盘及 2026 年太阳返照，两端得到 2027-01-01 11:37:37；参考端返回的 48 条相位与本端 DOM 数据按顺序逐项比较相同。开发页面 1440 与 360 像素均无页面横向溢出，桌面左右并列、移动相位列宽 304 像素；证据 `.artifacts/return-aspect-layout/report-final.json` 及截图。参考端通过状态注入本命盘，本端使用启动盘；只核验此一盘、默认太阳返照，未比较每个布局坐标、其他选项或月返照视觉，移动密集盘面仍需进一步检查。
- 四个返照测试文件 46 项通过 `.data/return-layout-regression.log`。生产构建结果见 `.data/return-layout-build.log`。

## 2026-10-29 返照目标时刻与步进

- 此阶段曾提供可编辑目标日期与时间及五种步长，完整时刻传入契约层；初始时刻依参考端由本命月日时构建，月返照契约层仍按所选月份月初求根。后来实测发现参考端的返照步长只提供年／月，已按文末 2026-10-30 的记录修正本端可见选项。
- 固定杭州盘，参考端通过组件方法设置 2024-01-31 12:00:37 并步进，当时本端通过控件操作；五种内部步进方法的选择时间和返回时刻一致，月末进入 3 月 1 日。证据 `.artifacts/return-aspect-layout/solar-step-comparison.json`、`lunar-step-comparison.json`。该结果不证明五种步长均为参考页面可选项；实际页面可选项及往返按钮比较见文末。
- 新增测试先失败再通过：`.data/return-time-red.log`、`.data/return-time-green.log`；四个返照测试文件 48 项通过 `.data/return-time-regression-final.log`，独立类型检查 `.data/return-time-typecheck.log`。1440/360px 实测无页面横向溢出，仍未证明密集盘面文字可读。构建日志 `.data/return-time-build.log`。日期选择器的纪元与范围、参考时区下拉、地理坐标控件、提交与暂存语义，以及全部选项仍未对齐。

## 2026-10-29 返照提交行为

- 太阳／月亮返照的容许度和异地坐标先编辑，提交后共同生效；目标时间或时区更改也会应用当前设置。同一设置可再次提交以重试，旧请求不能覆盖新响应。控件仍使用本端自有输入形式，参考端的经纬度分项和地图选择尚未移植。
- 固定杭州太阳返照，两端通过实际下拉选择 3 度，选择后均无请求、点击提交后均有一次请求，参考端组件状态和本端请求均为 3 度：`.artifacts/return-aspect-layout/submit-comparison.json`。此项只实测了太阳返照和一个容许度；地点编辑、月返照、日期更改与重试通过组件测试，尚未全部在参考页面逐项比较。
- 新增回归先失败后通过，四个返照文件 52 项通过：`.data/return-submit-red.log`、`.data/return-submit-final2.log`。1440/360px 开发页面无页面横向溢出、固定默认太阳返照相位仍与参考逐项相同：`.artifacts/return-aspect-layout/report-final.json`。生产构建日志 `.data/return-submit-build.log`。

## 2026-10-29 返照地点分项及换盘保护

- 太阳／月亮返照增加方向、度、分控件与地点选择器，修改作为草稿，提交后生效；城市选择沿用本端地点库并保留独立返照时区。文本经纬度入口仍保留，地图和参考端选择器的外观与全部交互未逐项对齐。
- 固定 1990 杭州本命的太阳返照，上海 31n14、121e28：本端页面提交后显示 2027-01-01 11:37:37 和 31.2333°, 121.4667°；页面 59 条相位按行运星、目标星、角度和原始误差按序计算的 FNV-1a 值 1910584643，与 `.artifacts/return-aspect-layout/location-comparison.json` 中参考响应相同。该文件的 local 字段是较早旧结果，不作为本次通过证据。地点选择器实际搜索并选择北京东城区后，提交前页面仍显示上海，提交后显示 39.9167°, 116.4000°；此项未与参考地点选择器逐步对照，城市库精度和四舍五入仍需核验。
- 真实后端对纽约 40n43、74w00、UTC-05:00 的精密／希腊式及计黄纬三组太阳返照完整响应与参考逐字段一致（运行 `.data/return-options-audit.mjs`）；仅覆盖这三组请求，不等于所有选项或 UI 交互已验证。
- 当时按“换出生地点应清除异地返照坐标”的假设实现保护；2026-10-30 双端实测推翻该假设，已修正为保留返照坐标并使用新本命重新计算，详情见文末“返照重排本命”。
- 最终四个返照测试文件共 56 项通过，独立 `tsc --noEmit` 和生产 Vite 构建通过；构建仍有大资源包提示。因 C 盘空间不足，构建输出写入 G 盘临时目录，未覆盖原生产目录。星运其他技法、所有选项和双端视觉验收仍未完成。

## 2026-10-29 返照时区选项

- 按参考版 DateTimeSelector 加入 29 个时区选项，保留自定义时区输入；选择时立即应用地点和容许度草稿并重新计算。初始目标年份改为按本命时区的当前年份，修正跨年时系统时区与本命时区不同时可能选错年份的问题。
- 固定 1990-01-01 杭州命盘和 2026-01-01 目标种子，29 个时区分别用于太阳和月亮返照，共 58 组完整后端响应与参考端逐字段一致：`.artifacts/return-aspect-layout/zone-matrix.json`。本端真实页面分别切换到西 5.5 区，太阳返照显示 2026-12-31 22:07:37、月亮返照显示 2026-01-20 23:04:57，均与该矩阵参考结果一致。参考 UI 未逐项点击，其他命盘、日期及自定义时区未在本次矩阵覆盖。
- 初始年份跨年及两种返照的全部下拉选项、选中后请求参数先失败后通过；四个返照测试文件 59 项通过，独立类型检查通过。日期选择器的纪元、参考控件布局、所有双端选项交互和其他技法仍待核验。
- “此刻”按所选返照时区计算钟面时间，并同时应用待提交设置。固定 2027-01-01 03:15:10 UTC 的组件测试覆盖西 5.5 区跨年；真实页面选择该时区后，“此刻”显示 2026-10-29 05:58:35，对应操作时 UTC 11:28:35。参考端“此刻”的同一时刻实际交互尚未双端对照。
- 加入“此刻”后的最终返照关联回归为 4 文件 61 项通过，独立类型检查和生产 Vite 构建通过；构建仍有大资源包提示，输出位于 G 盘临时目录。

## 2026-10-29 返照历史日期

- 太阳／月亮返照允许输入有效历史民用日期，保留公元前负号，支持显示公元前返照时刻；共同历法轴跳过 1582-10-05 至 10-14 和公元 0 年。移除此前 1600–2399 年的人为界限；引擎不支持的年份仍由服务返回错误。该阶段曾有日步进，后因参考端不提供此选项而从返照控件移除。
- 修复后端月返照对公元前种子的截取、日月返照日期不足四位及返照盘纪元沿用本命盘的问题。固定 1990 杭州盘，目标日期 1000-01-01、1582-10-04、1582-10-15、2400-01-01 和公元前 44 年 3 月 15 日，日月各一次，共 10 组新服务完整响应与参考逐字段一致：`.artifacts/return-aspect-layout/historical-matrix.json`。公元前样例真实页面显示太阳返照 -0043-01-02 23:11:50、月返照 -0044-03-18 05:44:42；这是单个本命及目标样本，不证明全部历史范围、月返照第二次或参考端控件视觉。
- 后端返照契约 7 项通过；前端四文件 65 项通过，含 1582 年日历切换、跨公元前后日步进、无效日期拒绝与历史结果显示；独立类型检查和生产 Vite 构建通过（构建仍提示大资源包）。历史盘其他目标年、纪元选择、参考页面的逐项交互及其他技法仍未完成。

## 2026-10-29 返照分项日期时间

- 日、月返照增加 BC／AD、正数年份、月份、日期和时分秒分项控件。年份草稿在失焦或回车时生效，空值、零及超出对应参考控件范围的值不会提交；切换纪元或年份时闰日按参考 DateTime.setYear／setAd 夹到当月末。原有文本与快捷输入收在“直接输入日期和时间”中。分项日期屏蔽无效民用日，参考控件对历史历法缺失日的逐项交互尚未对照。
- 固定 1990 杭州本命，本端真实日月返照页面分别经分项控件输入公元前 44 年 3 月 15 日 05:06:07，最后发出的请求分别包含相应类型、`-0044/03/15` 和 `05:06:07`；见 `.artifacts/return-aspect-layout/segmented-mobile-ui.json`。此项是本端操作及请求证据，并非参考页面逐项交互对照。1440 与 360 像素日期控件本身位于可视区域；移动整页测到 370 像素滚动宽度，溢出来自底部主导航，未证明页面无横向溢出。
- 四个返照测试文件 68 项通过，覆盖两种返照的分项纪元、草稿、时分秒、非法年和 1582 年缺失日期，另覆盖闰日变更。参考日期控件视觉、年份编辑以外的边界、直接输入与分项行为的一致性、所有命盘与其余星运技法仍未完成。
- 本阶段独立类型检查和最终 Vite 生产构建通过；构建日志 `.data/return-segmented-build.log`，仍提示资源包较大。构建输出位于 G 盘临时目录。

## 2026-10-29 返照更新过程与默认步长

- 日、月返照重新计算时保留已显示的盘、相位和所选页签；失败时保留最后成功结果，成功后整体替换。旧请求仍不能覆盖新请求，切换本命盘或技法立即隐藏旧结果，AI 快照不组合旧返照与新本命。第二次月返照消失时从第二盘页签回到返照盘。旧结果的容许度、流派提示和兜底时区绑定产生该结果的请求，避免在新请求失败或加载时错误标示。
- 真实双端固定 1990 杭州盘，限制网络延迟后操作默认步进：参考和本端太阳返照从 2027-01-01 11:37:37 到 2028-01-01 17:21:14，月返照从 2026-01-21 12:34:57 到 2026-02-17 19:56:44；请求中均保留原盘和对比页签，见 `.artifacts/return-aspect-layout/keep-stale-comparison.json`。参考通过组件方法步进，本端点击控件，属于单盘样本而非所有边界。对照过程中发现本端月返照默认步长为年，已修正为参考的月；太阳默认年。
- 四个返照测试文件共 73 项通过 `.data/return-keep-stale-regression-final.log`，覆盖两种技法加载、失败、换盘保护和页签、第二返照消失、结果参数标签、默认步长。仍需完整参考视觉对照、更多换盘异步场景和其他星运技法逐项验证。
- 最终独立类型检查及 Vite 生产构建通过，构建日志 `.data/return-keep-stale-build-final.log`，仍有大资源包提示，输出位于 G 盘临时目录。

## 2026-10-29 返照坐标输入及容许度档位

- 日、月返照经纬度度数清空时保留当前值，与参考 LatInput／LonInput 一致；90°纬度和 180°经度继续强制零分。常规容许度下拉移除参考表单没有的 5°选项，但参考全局行运设置可指定 5°初始值，因此仍保留并发送该全局值；改选其他档位后不再提供 5°。
- 固定 1990 杭州盘，分别在双端的太阳和月亮返照测试清空度数，再设置南纬 12°34′、西经 74°02′ 并提交，两端显示地点与返照时间一致：太阳为 2027-01-01 11:37:37，月亮为 2026-01-21 12:34:57。太阳证据取 `.artifacts/return-aspect-layout/coordinates-controls-comparison.json` 的太阳记录，月亮取独立页面 `.artifacts/return-aspect-layout/coordinates-lunar-comparison.json`；前者月亮记录因参考旧页残留无效，不能用于验收。参考侧通过组件方法设置坐标，本端实际操作控件；只比较此一地点和时间，非完整盘及地图选择器逐项验收。
- 四个返照测试文件 76 项通过 `.data/return-coordinates-regression-final.log`，覆盖清空、南西方向、经纬极限、参考容许度列表和全局 5°；其他地点、其他命盘、真实地图交互和星运其他功能仍需验证。
- 独立类型检查及生产 Vite 构建通过；构建日志 `.data/return-coordinates-build.log`，仍有大资源包提示，构建输出位于 G 盘临时目录。

## 2026-10-29 返照地点选择确认

- 对返照专用地点弹窗增加暂存：城市搜索结果先留在弹窗，点击确定才写入返照坐标；取消丢弃修改。打开后不做选择直接确定保留原坐标，避免附近城市或默认北京覆盖当前位置。选择后仍需点击返照表单的提交才重新计算，返照时区保持原值。其他档案地点弹窗保留原有搜索即时选择方式。
- 固定 1990 杭州本命，本端太阳与月亮返照真实页面均验证搜索东京、取消、直接确认原地点，再选东京并确认、提交；最终请求均带 35n41、139e41，见 `.artifacts/return-aspect-layout/picker-staging-ui.json`。参考确认流程依据 `GeoCoordModal` 与 `AstroDirectionForm` 源码，尚未完成参考页的逐步点击对照。
- 四个返照测试文件加档案地点选择测试共 90 项通过；最后调整摘要后的相关两文件 55 项通过 `.data/return-picker-final.log`。本端仍没有参考高德地图点选、地图地址搜索和参考完整城市库，本阶段不构成地点选择完整移植；其他星运功能也尚需逐项验证。
- 最终类型检查及 Vite 生产构建通过；构建日志 `.data/return-picker-build.log`，仍提示资源包较大，输出位于 G 盘临时目录。

## 2026-10-29 返照城市检索库

- 返照地点选择采用参考小库、49,981 条完整库、繁简字映射和原检索排序，支持简繁、拼音、首字母、英文及地区。大库仅在返照地点弹窗打开时按需加载；保留原始 GPS 精度，按参考规则转换度分，避免中间四位小数使整分边界偏移。其他档案城市选择仍用原有数据和即时选择方式。参考映射未覆盖的繁体字同样不会被额外折叠。
- 固定 1990 杭州盘，参考与本端真实页面搜索灵山县并选择、确认、提交，参考返照地点为 22.4166667°, 109.2833333°，本端请求 22n25、109e17、显示 22.4167°, 109.2833°，两端太阳返照时间均为 2027-01-01 11:37:37：`.artifacts/return-aspect-layout/full-city-comparison.json`。此为单地点、单盘；并非全部城市与所有技法的验收。
- 返照与档案关联五文件 93 项通过，按需数据格式调整后两文件 58 项再次通过 `.data/return-city-corpus-final.log`；测试覆盖繁体台北、拼音和瓦杜兹、灵山县整分边界、两种返照。首次把完整 JSON 直接交给 TypeScript 推断导致堆内存不足，改为按需原文读取后重做类型检查。地图点选、地图地名搜索、弹窗完整参考布局及星运其他功能仍未完成。
- 改成按需原文读取后的独立类型检查与最终 Vite 构建通过；日志 `.data/return-city-corpus-typecheck.log`、`.data/return-city-corpus-build-final.log`。构建仍提示大资源包，城市数据按需加载块约 3.9 MB（gzip 约 1.14 MB）。

## 2026-10-29 返照地图选点

- 返照地点弹窗接入高德地图，首次使用需同意加载；地图点选及地名搜索坐标按参考 GCJ-02 转 GPS 规则转换，先暂存，确认后回填，仍需提交返照表单。城市选择和自定义输入仍可使用。搜索候选列表层级已调整，关闭地图时清理高德 SDK 放在页面 body 的候选列表，防止残留；再次打开可重新加载。
- 本端 360px 真实浏览器验证：同意前未观察到高德请求；实际地图点击显示 120.0336°, 30.0031°；搜索“陆家嘴”后实际点击候选，显示 121.4981°, 31.2390°，确认及提交太阳返照请求包含 31n14、121e29：`.artifacts/return-aspect-layout/map-click-search-live.json`。月亮返照打开搜索并取消时坐标保持 30n00、120e00，候选列表消失且地图可重开；关闭前列表残留问题的真实复现与修复见 `.data/return-map-cancel-probe.mjs`。这些是本端交互验证，未与参考端相同点击坐标做双端响应比较；不同地点、失败网络与桌面壳尚需验证。
- 返照地图与关联六个前端测试文件共 96 项通过 `.data/return-map-cleanup-regression.log`；清理测试修改前失败 `.data/return-map-cleanup-red.log`。地图弹窗整体布局仍与参考端不同；星运其他技法、所有选项及双端视觉仍未完成逐项验收。
- 最终独立类型检查与 Vite 生产构建通过：`.data/return-map-cleanup-typecheck.log`、`.data/return-map-cleanup-build.log`；构建仍提示资源包较大，输出位于 G 盘临时目录。

## 2026-10-29 返照地点选择器布局与手输

- 返照独立选择器按参考结构提供常用城市与检索列表、GPS 十进制输入及应用、地图和地点时区预览；桌面并排，窄屏纵向。选城市同步手输草稿，未点应用的手输不改变已选地点，确认才回填返照表单。摘要采用参考度分秒格式。地点时区可手选或恢复自动；参考 AstroDirectionForm 的 changeGeo 只使用坐标，返照时区因此不随地点弹窗改变。出生档案仍使用原滚轮界面。
- 本端真实浏览器在 1440px 与 360px 打开，桌面弹窗宽 800px，360px 页面宽与滚动宽均为 360px，截图和测量 `.artifacts/return-aspect-layout/location-new-1440.png`、`location-new-360.png`、`location-new-layout.json`。手输 -74.02、-12.34，应用并确认后太阳返照请求包含 74w01、12s20，时区保持 +08:00；地图实际点击、搜索陆家嘴并提交再次通过 `.artifacts/return-aspect-layout/map-click-search-new-layout.json`。这是本端实测，未对照参考端完整截图或逐项人工交互；不同窗口、地图加载失败和桌面壳仍需核验。
- 时区预览使用参考离线时区查询与规则，测试覆盖杭州、东京、手选和恢复自动；7 个关联文件共 99 项通过 `.data/return-location-layout-final-regression.log`。独立类型检查及最终 Vite 生产构建通过 `.data/return-location-layout-final-typecheck2.log`、`.data/return-location-layout-final-build.log`；大资源包提示仍存在。参考端坐标摘要、城市列表与手输的完整视觉及地图逆地理名称等细节仍未逐项验收，星运整体仍未完成。

## 2026-10-29 返照地图加载与城市搜索

- 修复地图异步加载期间选择城市后仍按旧地点初始化的问题。地图加载完成时读取最新暂存坐标；延迟加载回归先失败（`.data/return-map-pending-red.log`），修复后通过。此覆盖模拟 SDK 延迟及选择东京，尚未在真实高德服务中控制网络延迟复验。
- 城市搜索采用参考端 180ms 防抖，并加入清除搜索按钮；输入即时显示，清除后恢复常用城市。月亮返照本端 360px 真实浏览器搜索东京、清除并恢复北京，页面宽与滚动宽均 360px，记录 `.artifacts/return-aspect-layout/location-clear-ui.json`；本次未双端点击测量防抖时长。
- 七个相关测试文件 102 项通过 `.data/return-city-map-final-regression2.log`，类型检查 `.data/return-city-map-typecheck.log` 和 Vite 生产构建 `.data/return-city-map-build.log` 均通过；构建仍有大资源包提示。星运各功能及选项的完整双端验收仍未完成。

## 2026-10-29 返照地图断网恢复与真实延迟

- 阻断真实高德地图脚本后，发现 SDK 保留失败状态，旧重试只得到空错误且不会再次请求。现仅在加载失败且没有已加载的全局地图时重置加载器；错误显示“网络连接失败”，城市检索仍可用。先失败的组件回归 `.data/return-map-retry-red.log`，修复后真实浏览器解除网络阻断并点重试，重新发起请求并显示地图：`.artifacts/return-aspect-layout/map-retry-before.json`、`map-retry-after.json`。该测试覆盖一次脚本网络失败；其他 SDK 内部错误和桌面壳未覆盖。
- 真实浏览器暂停高德脚本请求，在地图加载期间选东京后放行；加载完成地图中心为 35.676404, 139.654395，对应所选东京 GPS 坐标转换后的高德坐标，见 `.artifacts/return-aspect-layout/map-delay-tokyo.json`、`map-delay-tokyo.png`。这是单次受控网络延迟，不代表所有地点及连续操作均已验收。
- 七个关联测试文件 103 项通过 `.data/return-map-retry-regression.log`。星运全部功能和选项的对照仍未完成。
- 独立类型检查和生产 Vite 构建通过 `.data/return-map-retry-typecheck.log`、`.data/return-map-retry-build.log`；构建仍提示大资源包。

## 2026-10-29 返照地点重新打开精度

- 分开保存地点弹窗所选 GPS 十进制坐标与返照请求的度分值，重新打开仍使用原始精度；在表单手动修改某个坐标时，仅更新对应弹窗坐标。请求继续使用参考度分规则。日、月返照均覆盖重开、重复确认与手动修改，回归先失败 `.data/return-reopen-precision-red.log` 后通过。
- 真实浏览器在日、月返照选择灵山县并提交后重开，弹窗均保留 22.41654、109.29101，请求仍为 22n25、109e17：`.artifacts/return-aspect-layout/precision-reopen-local.json`。参考太阳返照同一操作提交结果正确，但重开显示原出生地 30、120，见 `.artifacts/return-aspect-layout/precision-reopen-reference.json`；这是参考端状态差异，本端有意保留已选地点，不能称为该交互逐字对齐。只验证单一城市和固定本命；地图、手输、换盘及其它参考边界未全部双端验证。
- 七个关联测试文件 105 项通过 `.data/return-reopen-precision-regression.log`，增加重复确认断言后关联文件 48 项通过 `.data/return-reopen-repeat-regression.log`；独立类型检查与 Vite 生产构建通过 `.data/return-reopen-precision-typecheck.log`、`.data/return-reopen-precision-build.log`，仍有大资源包提示。星运模块完整验收仍未完成。

## 2026-10-29 日月返照双盘显示选项

- 返照对比盘启用已有参考式双圈绘制并传入共享显示标志，宫头度数、四角线、星体配色、行星度数及相位显示可随设置变更；日返、月返两种对比盘及第二次月返双盘均接入。单盘尚未完成参考显示选项移植。
- 固定 1990 杭州盘太阳返照，通过参考端状态派发及本端存储事件，逐次关闭宫头度数、四角线、行星度数和相位线：参考端分别减少 36 个文本、4 条线、120 个文本和 12 条相位路径；本端相应宫头标签 12→0、角线 4→0、两圈 24 个位置文本→0、内圈相位 9→0，见 `.artifacts/return-aspect-layout/wheel-flags-comparison.json`。参考与本端截图 `wheel-reference-1440.png`、`wheel-local-1440.png`；相位颜色、各元素坐标和整体外壳仍有差异，参考相位路径 12、本端去重为 9，未证明完整视觉或几何对齐。360px 双盘无页面横向溢出，文字仍较密，未认定可读性合格。
- 桌面窄侧栏经纬度数字被输入框内置箭头遮住；调整字段网格及数字输入内边距后，真实页面 30 和 120 均可见，1440/360px 行宽无溢出，见 `.artifacts/return-aspect-layout/coordinate-fields-1440.png`、`coordinate-fields-layout.json`。此为布局修复，截图使用无本命数据的页面状态，不证明盘面计算。
- 日、月双盘宫头显示组件回归先失败 `.data/return-wheel-flags-red.log`；9 个返照、波斯向运和小限相关测试文件 132 项通过 `.data/return-wheel-flags-regression.log`。独立类型检查通过 `.data/return-wheel-flags-typecheck.log`；星运其他功能和全部设置仍未完成逐项验收。
- 最终 CSS 修改后的 Vite 生产构建通过 `.data/return-wheel-flags-final-build.log`；仍有大资源包提示。

## 2026-10-29 返照双盘相位绘制对照

- 参考 `AstroChartCircle.desposeAspects` 对每个后端相位条目逐一绘制，不去掉反向条目；参考布局改为保留这些条目并采用深色原版相位颜色、字号和线宽。其他布局保留既有去重和配色。
- 固定 1990 杭州太阳返照双端样本，相位由本端 9 条增为与参考相同的 12 条，逐条相位色值一致；端点角度按参考盘旋转变换后与本端一致（小数点后两位），数据见 `.artifacts/return-aspect-layout/wheel-geometry-detail.json`。两端中心相位圈半径和其余几何尚不同，未证明完整视觉对齐，也未完成所有设置组合验收。
- 双向相位与颜色回归先失败 `.data/return-aspect-parity-red.log`，4 个返照测试文件 86 项通过 `.data/return-aspect-parity-tests.log`，独立类型检查通过 `.data/return-aspect-parity-typecheck.log`。
- Vite 生产构建通过 `.data/return-aspect-parity-build.log`，仍有大资源包提示。

## 2026-10-29 返照双盘中心几何

- 参考双盘将外层黄道与外圈行星带扣除后，内盘按尺寸计算行星带与宫位带；桌面固定样本的半径为黄道 383、内盘 245、宫位带外缘 108、相位圈 81。此前本端的相位圈/黄道半径 68/224 偏大，现按该样本归一化到 81/383；关闭内圈行星时宫位带移到内盘外缘，角线及相位圈随之移动。相位字体和线宽也按样本半径归一化。
- 覆盖宫位带、相位圈及内圈行星隐藏的回归先失败 `.data/return-geometry-red.log`；4 个返照文件 87 项通过 `.data/return-geometry-final-tests.log`，类型检查通过 `.data/return-geometry-typecheck.log`。固定太阳返照桌面截图及 360px 截图见 `.artifacts/return-aspect-layout/wheel-local-1440.png`、`wheel-local-360.png`；360px 无页面水平溢出但文字拥挤。
- 当前比例针对固定桌面样本，参考端会按容器尺寸以像素重算圈层，其他尺寸、其他盘面选项和完整视觉布局尚未证明对齐。截图在最后调整相位字形大小之前生成。
- 最终 Vite 构建通过 `.data/return-geometry-build.log`，仍有大资源包提示。

## 2026-10-29 返照双盘自适应中心几何

- 参考端以画布短边计算黄道半径，扣除黄道带、外盘行星带，再计算内盘行星带和宫位带。固定杭州样本在 656、856、936、1029 像素有效画布下的相位半径分别为 63、81、121、149.5 像素，隐藏内盘行星时分别为 118、218、258、304.5，见 `.artifacts/return-aspect-layout/reference-sizes.json`。本端使用相同计算并归一化至 SVG，容器变化由 ResizeObserver 驱动；小于 600px 时按 600px 虚拟画布缩放，避免参考端的固定像素带在极小尺寸退化。界限带开关计入内盘半径，但界限带整体视觉尚需单独验证。
- 页面在 1440、1200、360px 视口中实测 SVG 宽度分别为 665.8、456、304px，宫位内缘与相位线端点半径均一致，且无页面横向溢出，见 `.artifacts/return-aspect-layout/local-responsive-geometry.json`。较小容器使用虚拟画布，不能声称与参考端同尺寸像素完全一致；移动端文字密集仍需处理。
- 参考四种尺寸及隐藏行星的计算回归先失败 `.data/return-responsive-geometry-red.log`；5 个返照和小限相关测试文件 98 项通过 `.data/return-responsive-geometry-tests.log`，类型检查通过 `.data/return-responsive-geometry-typecheck.log`。
- Vite 构建通过 `.data/return-responsive-geometry-build.log`，仍有大资源包提示。

## 2026-10-29 双盘界限带

- 参考 `drawDoubleChart` 调用 `drawOuterSigns(null,...)`，该路径界表采用埃及默认表。双盘开启 `CHART_TERM` 时，本端绘制 12 星座各 5 段界限、界主符号与界线，随行星/星座配色标志变化，并将两圈星体向内移动以给界限带留位。关闭时界限带隐藏。
- 固定杭州太阳返照双端实测，开启时两端 60 段的星座、界主、符号顺序逐条一致；关闭时两端均为 0，见 `.artifacts/return-aspect-layout/term-band-comparison.json` 及 `terms-ref.png`、`terms-local.png`。仅验证该参考绘图路径的埃及界行为，不代表单盘界系选项已验证。截图显示本端内圈星体文字仍有重叠，视觉布局未完全对齐。
- 开关及界段回归先失败 `.data/return-term-band-red.log`；5 个返照及小限测试文件 99 项通过 `.data/return-term-band-tests.log`，类型检查 `.data/return-term-band-typecheck.log`。
- Vite 构建通过 `.data/return-term-band-build.log`，仍有大资源包提示。

## 2026-10-29 双盘星体文字

- 参考双盘的星体符号、度数、星座、分钟及逆行标记分别使用 0、35、58、80、96 像素的径向偏移，使用显示经度避让；本端参考布局改为同样的排布、字号、文字方向和符号盘运动标记。非参考布局保留已有样式。
- 初次采用 600px 虚拟画布时，固定像素文字列跨入相位圈；为保留可读空间，参考布局在画布较小时使用 856px 虚拟尺寸再缩放。此为移动端适配，与参考端在小尺寸下逐像素行为不同，覆盖此前“600px 虚拟画布”的记录。
- 固定太阳返照开启界限带的双端截图 `.artifacts/return-aspect-layout/terms-ref.png`、`terms-local.png` 显示文字已回到星体带内；本端仍比参考端小，密集区域仍有交叠，未认定移动端完全可读或整体视觉对齐。界限带两端 60 段仍一致。
- 径向偏移与符号盘逆行标回归先失败 `.data/return-point-layout-red.log`；最终回归 `.data/return-point-layout-final-tests.log`，类型检查 `.data/return-point-layout-final-typecheck.log`。
- 最终 5 个测试文件 100 项、类型检查及 Vite 构建均通过；构建日志 `.data/return-point-layout-build.log` 仍提示大资源包。

## 2026-10-29 返照单盘行星与阿拉伯点选择

- 返照盘、原命盘和第二次月返盘的行星显示受共享 `CHART_PLANETS` 标志控制；轮盘接收独立阿拉伯点白名单并绘制真实返回的点及其原版符号，避免与行星白名单混淆或重复。
- 月返三种单盘视图的组件回归覆盖选择、取消选择、关闭行星及恢复；先失败 `.data/return-single-selection-red.log`，最终测试 `.data/return-single-selection-final-tests.log`。固定杭州太阳返照真实页面：选择精神点后本端显示该点与太阳，取消后只隐藏精神点；关闭行星后两者均隐藏。参考端对应单盘文本数量 154→147→60，见 `.artifacts/return-aspect-layout/single-selection-comparison.json`；该计数不能证明全部单盘显示选项或视觉一致。
- 此次没有完成宫头度数、角线、界限带、其他选项及单盘整体视觉对齐；类型检查 `.data/return-single-selection-final-typecheck.log`。
- 最终 5 个测试文件 101 项、类型检查和 Vite 构建均通过；构建日志 `.data/return-single-selection-build.log` 仍提示大资源包。

## 2026-10-29 返照单盘宫头度数与角线

- 单盘连接 `CHART_HOUSEDEGREE` 与 `CHART_ANGLELINE`：宫头标签和虚线可独立隐藏；角线只在行星及角线两开关启用时按真实四角对象绘制。关闭角线保留宫位带分界，其他调用 AstroWheel 的页面沿用原设置。
- 固定杭州太阳返照单盘，宫头关闭时本端 12→0、角线保持 4；角线关闭时本端 4→0、宫头保持 12；各状态宫位分隔均为 12。参考端宫头关闭时文本 147→111，角线关闭时线数 4→0。参考端在切换过程中宫头虚线计数有不稳定现象，此次未认定逐元素几何或完整视觉一致，见 `.artifacts/return-aspect-layout/single-cusp-angle-comparison.json`。
- 新增单盘独立开关回归先失败 `.data/return-single-cusp-angle-red.log`，最终测试 `.data/return-single-cusp-angle-final-tests.log`，类型检查 `.data/return-single-cusp-angle-final-typecheck.log`。
- 最终 5 个测试文件 102 项、类型检查及 Vite 构建均通过；构建日志 `.data/return-single-cusp-angle-build.log` 仍提示大资源包。

## 2026-10-29 返照单盘界限带

- 契约层返照 `dirChart.params` 现随轮盘数据保留；单盘 `CHART_TERM` 开关显示界限带，按当前盘的界系、昼夜和可选变体计算，支持合法自定义昼夜表。无合法自定义表时回退默认界表。原命盘与返照盘分别使用各自参数。
- 固定杭州太阳返照实测：开启时双端 60 段的星座、界主与符号序列一致，关闭时均为 0，见 `.artifacts/return-aspect-layout/single-terms-comparison.json` 及单盘截图。截图显示轮盘大小、星座带和整体版式仍有差异，该样本未证明所有界系的双端视觉对齐。
- 组件测试覆盖埃及/托勒密切换、盘间参数隔离、显示开关和自定义夜表；先失败 `.data/return-single-terms-red.log` 与 `.data/return-single-custom-terms-red.log`，最终 5 个文件 104 项通过 `.data/return-single-terms-final-tests.log`，类型检查 `.data/return-single-terms-final-typecheck.log`。
- 首次类型检查发现测试夹具类型错误，修正后类型检查通过；该测试文件重新通过 54 项 `.data/return-single-terms-test-typefix.log`。Vite 构建通过 `.data/return-single-terms-build.log`，仍提示大资源包。

## 2026-10-29 返照单盘相位过滤

- 单盘参考模式按后端 Exact、Separative、Applicative 条目逐条绘制；按 `aspects` 选择、三王星间相位开关及可见星体过滤，四角参与位置避让与相位计算。保留方向相反的条目；不改变其他 AstroWheel 调用的默认去重行为。
- 固定杭州太阳返照真实双端：默认两端 12 个相位符号顺序一致，仅选 90° 时两端均为 4 个，清空选择时均为 0，见 `.artifacts/return-aspect-layout/single-aspect-comparison.json`。参考端强制切换角线开关以触发重绘；该验证不证明全部相位组合或单盘视觉几何完全一致。
- 双向相位、四角、相位种类和三王星开关测试先失败 `.data/return-single-aspects-red.log`，最终回归 `.data/return-single-aspects-final-tests.log`，类型检查 `.data/return-single-aspects-final-typecheck.log`。
- 最终 5 个测试文件 105 项、类型检查和 Vite 构建通过；构建日志 `.data/return-single-aspects-build.log` 仍提示大资源包。

## 2026-10-29 返照单盘星体着色与文字方向

- 单盘参考模式响应 `CHART_PLANETCOLORWITHSIGN` 和 `CHART_TXTPLANETFORWARD`：关闭前者使用星体本色，关闭后者使星体、度数、星座、分钟和运动标记沿显示经度旋转。符号盘不再隐藏真实逆行及 S/D 留驻标记；留驻状态优先于负速度逆行标记。
- 固定杭州太阳返照实测太阳符号：按星座色两端均为 `#d5b052`，按星体色均为 `#ffd071`；关闭文字朝向后，参考子级旋转叠加父级旋转与本端旋转数值一致，见 `.artifacts/return-aspect-layout/single-point-style-comparison.json`。这仅验证该星体样本与显示开关，不代表所有盘面颜色主题、几何及星体已逐项验证。
- 选项和留驻回归先失败 `.data/return-single-point-style-red.log`，最终测试 `.data/return-single-point-style-final-tests.log`，类型检查 `.data/return-single-point-style-final-typecheck.log`。
- 最终 5 个测试文件 106 项、类型检查和 Vite 构建通过；构建日志 `.data/return-single-point-style-build.log` 仍提示大资源包。

## 2026-10-29 返照单盘与双盘度数刻线

- 内、外度数刻线分别接入 `CHART_INNERDEG`、`CHART_OUTERDEG`；每圈 360 条，按每度、5 度、10 度使用三种线长。隐藏内盘行星时内刻线隐藏，外刻线保留。
- 固定杭州太阳返照单盘和双盘双端实测：分别开启内、外刻线均各增加一组 360 条；关闭行星同时开启两项时均只保留外圈 360 条，见 `.artifacts/return-aspect-layout/single-degree-ticks-comparison.json`、`double-degree-ticks-comparison.json`。已验证数量和开关语义，单盘刻线半径及整体视觉未认定逐像素对齐。
- 单盘与双盘状态回归先失败 `.data/return-degree-ticks-red.log`；5 个测试文件 107 项通过 `.data/return-degree-ticks-tests.log`，类型检查 `.data/return-degree-ticks-typecheck.log`。
- 类型检查与 Vite 构建通过；构建日志 `.data/return-degree-ticks-build.log` 仍提示大资源包。

## 2026-10-29 返照单盘星体带宫位边界

- 参考端在行星显示时按 12 宫绘制星体带分界；本端参考模式增加对应边界，开启界限带时边界外端缩进 20 个盘面单位，关闭行星时隐藏。宫头文字与角线开关不影响这些边界。
- 界限带开关下外端半径变化、隐藏行星、宫头和角线独立切换由组件回归检查；单文件 57 项通过 `.data/return-single-sector-geometry-tests.log`。此前相关 4 文件 99 项通过 `.data/return-single-sector-tests.log`，类型检查通过 `.data/return-single-sector-typecheck.log`。
- Vite 构建通过 `.data/return-single-sector-build.log`，仍提示大资源包。固定杭州太阳返照两端界限段均为 60、关闭后均为 0 `.data/return-single-sector-ui.log`；此项仅核对界限段，不证明新边界或单盘整体视觉逐像素一致。参考端单盘圈层半径随盘面尺寸和界限带变化，本端仍使用固定圈层，需进一步对齐。

## 2026-10-29 返照单盘隐藏行星状态

- 隐藏行星时参考端将宫位带移到宫头带或界限带内缘、隐藏四角标签并继续绘制已选相位。本端现实现这组行为；相位位置与圆心半径联动，且界限带开启时宫位带进一步内移。
- 固定杭州太阳返照双端实测：隐藏行星时默认相位符号序列均为 12 个，仅选 90° 均为 4 个，清空均为 0；详见 `.artifacts/return-aspect-layout/no-planets-aspect-comparison.json`。参考端和本端截图为 `.artifacts/return-aspect-layout/no-planets-ref.png` 和 `no-planets-local.png`。本次不证明其余盘面或所有相位组合一致。
- 390×844 本端页面无横向溢出，轮盘宽 308 像素，保留 12 个相位符号并隐藏四角标签，详见 `.artifacts/return-aspect-layout/no-planets-mobile.json` 及截图。当前圈层尺寸依然按固定 SVG 坐标，参考端随窗口动态计算，比例仅作近似，仍需完整移植动态几何和复核其他显示状态。
- 回归先失败 `.data/return-no-planets-red.log`，修复后相关 4 文件 100 项通过 `.data/return-no-planets-tests.log`；添加四角标签断言后单文件 58 项通过 `.data/return-no-planets-final-tests.log`。类型检查最初发现上一节新测试中 DOM 元素类型错误，修复后通过 `.data/return-no-planets-final-typecheck.log`；Vite 构建通过 `.data/return-no-planets-build.log`，仍提示大资源包。

## 2026-10-29 返照单盘桌面圈层尺寸

- 参考模式在绘图区宽高均已测量且短边至少 480 像素时，按参考端实际像素公式计算外圈、宫头带、界限带、星体带、宫位带和相位半径，转换到 800 单位 SVG；容器变化时重新测量。星体文字径向位置与字号、刻线长度随该比例换算。较窄绘图区保留等比缩放布局，便于手机阅读；这不是参考端小尺寸算法。
- 相同 584×584 绘图区实测四种状态：外圈均为 247 像素、宫头内缘均为 209；显示行星时宫位外缘/相位半径均为 90/63，隐藏行星时为 209/182，隐藏行星且开启界限带为 189/162，两端均相同，见 `.artifacts/return-aspect-layout/single-radii-equal-size.json`。界限带的 60 段序列及关闭状态再对照通过 `.data/return-single-geometry-terms.log`。
- 修正参考单盘宫头带：显示宫头文字时不绘制虚线；隐藏文字时绘制 12 条宫头分界。此行为按参考源码及本端回归验证，未将其扩大为全部样式一致的结论。
- 1440、1400 和 390 像素视口实测页面无横向溢出；390 像素轮盘宽 308、隐藏行星时保留 12 个相位并隐藏四角，见 `.artifacts/return-aspect-layout/single-radii-desktop-resize.json` 和 `.data/return-single-geometry-mobile.log`。星体文字、四角标识、画布大小及页面整体版式仍有可见差异；应继续双端逐项比对。
- 新几何测试和宫头分界测试分别先失败 `.data/return-single-geometry-red.log`、`.data/return-single-cusp-sector-red.log`；最终 5 个文件 103 项通过 `.data/return-single-geometry-final-tests.log`，类型检查 `.data/return-single-geometry-final-typecheck.log` 与 Vite 构建 `.data/return-single-geometry-build.log` 通过；构建仍提示大资源包。

## 2026-10-30 返照单盘四角与度分

- 参考单盘将真实 Asc、Desc、MC、IC 与普通星体一起过滤、排布和避让；本端参考模式采用同一数据通道，缺失的四角不再由宫位推测画出。关闭行星时所有对象列隐藏；其他 AstroWheel 调用保留原有四角标签。参考单盘按第一宫宫头旋转，避免整宫制等情况下误按上升点旋转。
- 参考度数取整为秒四舍五入后取度分，并使用 `º`；单盘星体列和宫头标签现使用这一规则。固定杭州样本中此前上升与下降分数 13′/14′ 的差异随之消失。
- 同一 584×584 绘图区真实双端对照四角与太阳，全部选择、仅选天底和太阳、符号盘、星体本色四组状态：每组符号、文本和颜色相同，位置误差不超过 0.000016 像素，见 `.artifacts/return-aspect-layout/single-axes-comparison.json`。这一证据仅覆盖该样本与这些选项，未证明所有盘面和主题一致。第一宫宫头与上升点不同时的旋转以组件测试覆盖，尚未完成双端实盘比较。
- 390 像素页面无横向溢出，所选五个真实对象显示，见 `.artifacts/return-aspect-layout/axes-mobile.json`；盘中文字在该尺寸仍偏小，手机可读性需要进一步改善。
- 四角列、旋转与度分回归先失败 `.data/return-single-axis-column-red.log`、`.data/return-single-house1-rotation-red.log`、`.data/return-single-degree-minutes-red.log`；最终 6 个文件 110 项通过 `.data/return-single-axis-final-tests.log`，类型检查 `.data/return-single-axis-final-typecheck.log` 及 Vite 构建 `.data/return-single-axis-build.log` 通过；构建仍提示大资源包。

## 2026-10-30 返照盘手机星体位置

- 手机端新增可展开的星体位置清单，以可读文字显示当前选择对象的星座、度分和运动状态；单盘、原命盘、第二次月返照以及对比盘内外圈随当前视图和显示开关变化。符号盘不展示度分；对比盘隐藏内盘行星时保留参考盘仍显示的外圈对象。数据直接来自实际盘与已有双盘数据过滤，不生成缺失对象。桌面端隐藏该辅助清单。
- 390×844 页面实际展开：字体 14px，单盘 12 行，对比盘 24 行且内外圈标注正确，页面无横向溢出；桌面清单隐藏。记录 `.artifacts/return-aspect-layout/mobile-positions.json`、`mobile-positions-single.png`、`mobile-positions-double.png`。轮盘自身缩小后的文字仍偏小，该清单是阅读辅助，不代表轮盘字号已解决。
- 显示开关、单盘/对比盘、第二次月返照和内外圈切换组件回归先失败 `.data/return-mobile-positions-red.log`；相关 6 个文件 111 项通过 `.data/return-mobile-positions-tests.log`，增加第二月返照及换圈覆盖后单文件 61 项通过 `.data/return-mobile-positions-final-tests.log`。Vite 构建通过 `.data/return-mobile-positions-build.log`，仍提示大资源包。
- 最终类型检查通过 `.data/return-mobile-positions-final-typecheck.log`。

## 2026-10-30 返照对比盘方向与桌面尺寸

- 参考布局以当前内盘第一宫宫头为整盘旋转基准；内外圈交换后使用新内盘宫头。参考端整宫制真实样本中宫头在圆心正左，而上升点偏离水平，见 `.artifacts/return-aspect-layout/double-whole-sign-reference.json`。本端使用上下两种内盘的组件样本验证；尚未完成该整宫制样本的本端真实页面对照。
- 参考对比盘绘图区短边至少 480 像素时按实测大小计算圈层，SVG 坐标范围也匹配参考端 45 像素外边距；较窄绘图区保留原有等比缩放布局。两端都使用 666×666 绘图区时，行星及界限带的四组开关状态下，外圈、宫头带、宫位带及相位圈半径误差小于 0.1 像素，见 `.artifacts/return-aspect-layout/double-radii-equal-size.json`。该检查仅覆盖所述圈层和尺寸，不代表完整视觉一致。
- 390 像素页面实测无横向溢出，手机清单仍能在单盘和对比盘显示，`.data/return-double-resize-mobile.log`。圈上文字的手机可读性和其他视口仍需继续验证。
- 旋转和尺寸回归先失败 `.data/return-double-house1-rotation-red.log`、`.data/return-double-resize-red.log`；最终相关 4 文件 99 项通过 `.data/return-double-resize-tests.log`，类型检查 `.data/return-double-resize-typecheck.log` 与 Vite 构建 `.data/return-double-resize-build.log` 通过；构建仍提示大资源包。

## 2026-10-30 返照对比盘黄道带与宫头

- 对比盘黄道带按参考绘制 12 个星座扇区；星座入垣擢升星和三分主星随各自显示选项出现，三分主星随内盘昼夜换序，关闭「行星与落座同色」时使用各自颜色。宫头采用三段文字及原版 70 单位虚线，位置、旋转、字号和度分取整随盘面尺寸缩放。
- 固定杭州本命与太阳返照，在两端各 666×666 绘图区对照基础、入垣擢升、三分、两项同时启用且按星体着色、符号盘和隐藏宫头六种状态；全部 12 座文字及宫头文字的内容、颜色、字号、位置和旋转均匹配，见 `.artifacts/return-aspect-layout/double-zodiac-comparison.json` 和 `.data/return-double-zodiac-comparison.log`。昼夜交换另由组件测试覆盖；实际双端对照的返照样本是昼盘，尚不能据此证明夜盘及其他样本一致。
- 320、390、768 像素页面实测均无横向溢出，黄道与宫头各 12 组，手机辅助位置清单可见，见 `.artifacts/return-aspect-layout/double-zodiac-mobile.json`。390 像素截图 `.artifacts/return-aspect-layout/double-zodiac-mobile.png` 中盘上文字仍偏小，不能作为可读性已完成的证明。
- 新增选项与宫头回归先失败 `.data/return-double-zodiac-red.log`，相关 8 文件 111 项通过 `.data/return-double-zodiac-tests.log`；类型检查 `.data/return-double-zodiac-typecheck.log` 与 Vite 构建 `.data/return-double-zodiac-build.log` 通过，构建仍提示大资源包。此次验证未覆盖全部主题、返照选项、双盘其余图层或其他星运功能。

## 2026-10-30 返照对比盘星体文字

- 对比盘使用参考端的度分字符、默认深色盘分字和逆行／留驻配色；星体无独立调色时回落到参考盘描边色。内圈半径低于 100 像素时改用参考端较小字号、径向间距及 11 度避让；较大盘维持 7.5 度。留驻标沿用参考端不同于逆行标的径向位置，真实星体黄经不变。
- 固定杭州太阳返照，在两端相同的 666 和 504 像素绘图区对照：基础、星体本色、文字沿径向、符号盘，以及窄盘基础和符号盘共六组；每组内外各 12 个选中星体的非空文本、颜色、字号、位置和旋转一致，位置误差小于 0.00006 像素。见 `.artifacts/return-aspect-layout/double-stars-comparison-before.json`、`double-stars-comparison-after.json` 和 `.data/return-double-stars-after.log`。其中留驻标的色值和槽位依据参考源码及组件测试，尚未以真实留驻盘双端对照。
- 新增测试先失败 `.data/return-double-stars-red.log`；相关 8 文件 113 项通过 `.data/return-double-stars-tests.log`，类型检查 `.data/return-double-stars-typecheck.log` 和 Vite 构建 `.data/return-double-stars-build.log` 通过；构建仍提示大资源包。此对照仅覆盖所列尺寸、选项与一个昼盘，不证明全部星体、主题、其他命盘或双盘其余图层一致。

## 2026-10-30 返照对比盘宫位分界与界限带

- 按内盘真实宫头与宫幅绘制内外星体带分界、宫位扇区和宫号；隐藏内盘行星后只保留外带，界限带开启时外带相应收缩。固定杭州太阳返照，666 像素下行星开／关与界限开／关四种组合及 504 像素行星开启状态，两端各 12 宫及星体带扇区的端点、颜色、线宽、宫号位置和字号匹配，最大端点误差小于 0.001 像素：`.artifacts/return-aspect-layout/double-sectors-comparison.json`、`.data/return-double-sectors-comparison.log`。
- 同一本命和太阳返照，666 像素普通／界限带、504 像素普通三种状态的四角线端点、颜色与线宽匹配，最大端点误差小于 0.00001 像素；关闭角线或关闭行星时两端均为 0：`.artifacts/return-aspect-layout/double-axes-comparison.json`、`.data/return-double-axes-comparison.log`。
- 参考对比盘绘制界限带时未传入盘参数，使用埃及界；本端保留这一行为并修正界限段边框颜色和透明填充。666 像素按星座色、按界主色、隐藏内盘星体，以及 504 像素按星座色四组，两端 60 段的界主、文字、端点、颜色、字号和旋转一致，最大位置误差小于 0.001 像素；关闭界限时两端均为 0：`.artifacts/return-aspect-layout/double-terms-comparison.json`、`.data/return-double-terms-final.log`。该验证不代表所有主题或盘面图层一致。
- 同一杭州本命以 2028-10-30 为目标，两端返回的太阳返照时刻均为 2028-12-31 23:05:49，参考端判断为夜盘；基础、入垣擢升、三分、两项同时启用且按星体着色、符号盘、隐藏宫头六组黄道和宫头文字均匹配：`.artifacts/return-aspect-layout/double-zodiac-night-comparison.json`、`.data/return-double-zodiac-night-final.log`。该样本与先前昼盘对照均为有限实例。
- 宫位分界及界限边框回归先失败 `.data/return-double-sectors-red.log`、`.data/return-double-terms-red.log`，修正后相关 8 文件 114 项通过 `.data/return-double-terms-tests.log`；构建及类型检查见 `.data/return-double-terms-build.log`。仍需继续验证其他功能、设置组合、视觉层及移动端可读性。

## 2026-10-30 返照对比盘资料与第二次月返

- 对比盘显示真实本命的姓名、地点、经纬度、出生时刻、时区、昼夜、黄道与宫制，以及当前返照的地点、时刻和内外盘标记；缺失字段不编造。第二次月返双盘使用第二次返照的时刻和地点。桌面盘心上移 10 像素以匹配参考定位；小屏将资料移到盘面外，以 14px 文字显示。
- 固定杭州本命太阳返照，两端 666 像素画布在返照／原命分别为内圈时，资料文字、坐标、颜色、字号、字重及盘心位置一致：`.artifacts/return-aspect-layout/double-info-comparison.json`。该实测本命没有姓名和地点名称；姓名、地点名称、第二返照和负经纬度另由组件测试覆盖。
- 月返第二双盘页签名称改为参考的「第二返照对比盘」。固定杭州本命、2026-07-01 种子，参考实际返回 7 月 4 日 12:09:38 和 7 月 31 日 17:54:28 的两次月返；第二对比盘两种内圈选择下两端资料与盘心位置一致：`.artifacts/return-aspect-layout/second-double-info-comparison.json`、`.data/return-second-double-info-comparison.log`。参考日期经组件方法设定，本端经日期输入设定，非所有月份和命盘的证明。
- 320、390、768 像素页面无横向溢出；前两种将资料移出轮盘，768 像素在盘内显示：`.artifacts/return-aspect-layout/double-info-mobile.json`。手机盘上其他星体文字仍偏小，尚不表示完整可读性或所有布局已对齐。
- 新增资料与页签测试先失败 `.data/return-double-info-red.log`、`.data/return-second-tab-red.log`。较大回归曾出现一次后天宫信息同步失败；独立重跑通过，但另以挂载期间切换设置复现了会漏掉设置事件的时序问题（不能断定它就是该次失败的原因），现用外部状态订阅避免漏更新，先失败后通过 `.data/return-house-mount-race-red.log`、`.data/return-house-mount-race-green.log`。最终 11 文件 156 项通过 `.data/return-double-info-regression-final.log`；最新构建与类型检查见 `.data/return-double-house-final-build.log`，构建仍提示大资源包。

## 星运共享显示设置入口（2026-10-30）

- 星运工作台新增“显示与样式”入口，与本命设置共用一份面板及持久化标志。已提供 19 个参考项：行星、二十七宿、行星二十八宿度数、相位线、三王星间相位线、宫头度数、行星度数、内外刻度、四角连线、落座同色、文本正向、角宫三元组、盘心行星时／日主星、盘心 RAMC、符号盘、三分主星、入垣擢升星和界限环，以及既有后天宫信息。符号盘与行星度数保留参考端两个独立标志；本命快捷“度数”开启时会解除符号盘。
- 修复原快捷入口中行星、四角和界限没有写入星运共享仓的问题；本命侧快捷按钮和显示偏好均从该仓同步。返照及主限法盘改用挂载安全的共享订阅，避免渲染与 effect 订阅之间丢失设置更新。单盘与双盘的显示能力仍不完全相同：参考双盘本身不绘 27 宿及盘心增强；其他星运技法仍需逐一联动核验。
- 同一杭州本命的太阳返照，浏览器在两端逐项实际点击 19 个选项并恢复，选中状态及标志相同；本端还记录了对比盘对象、度数、宫头、角线、界限、刻度及星座文字的变化。`.artifacts/return-aspect-layout/display-settings-ui-comparison.json`、`.data/direction-display-settings-su27-ui.log`；这只证明所列标志及该样本的部分图元，不代表每个选项跨所有技法视觉一致。320/390/768/1440 像素抽屉无横向溢出且可滚动，截图同目录。
- 新增工作台入口、单盘显示响应、双盘尊贵环、独立符号盘和挂载竞态回归；先失败记录 `.data/direction-display-settings-red.log`、`.data/direction-display-entry-red.log`、`.data/direction-display-settings-mount-red.log`、`.data/direction-pd-display-mount-red.log`。10 文件 145 项通过 `.data/direction-display-settings-regression-final2.log`，补充的本命快捷双向同步 3 项通过 `.data/direction-natal-shortcuts-regression.log`；生产构建含类型检查通过 `.data/direction-display-settings-build.log`，仍有大型资源包提示。
- 尚未移植参考设置中的行星列表密度、其他解释项及完整古典计算选项；这些尚未作为已完成入口提供。全模块各技法与设置交叉行为仍未完成验收。

### 返照单盘盘心信息

- 接入参考端的行星时／日主星、RAMC 两个显示标志：分别读取当前返照、原命或第二月返单盘的数据；缺少行星时数据不造值，缺少宫头赤经时以真实 MC 黄经按参考公式回退，恒星黄道不显示 RAMC。参考双盘不调用盘心增强，本端双盘亦不绘制。
- 固定 1990 杭州命盘、同一年太阳返照，原命与返照单盘分别在两组窗口尺寸下比较单开行星时、单开 RAMC、同时开启和关闭：文本、相对盘心位置、字号、颜色、透明度匹配，见 `.artifacts/return-aspect-layout/single-center-options-comparison.json` 与 `.data/return-center-options-comparison.log`。两端 SVG 的外框及绝对盘心位置仍不同，此次只验证相对盘心布局；恒星制和缺少数据以组件测试覆盖，尚未真实双端实盘验证。

### 返照单盘角宫三元组

- 接入共享角宫三元组开关，依据当前单盘 1／10／7／4 宫的真实宫头、昼夜和三分体系，调用已移植的参考三分主星解析器；不足 12 个宫头、无相应宫头星座或黄经时不补造徽记。绘图区短边减去 90 像素所得外圈直径小于 480 像素时不绘制；对比盘按参考端不绘制。
- 固定杭州本命及同年昼盘太阳返照，在两端 569、570、584、600 像素绘图区逐一开关：570 及以上显示四组，569 不显示；徽记内容、相对盘心位置、旋转、字号、颜色和形状一致，见 `.artifacts/return-aspect-layout/single-angular-triad-comparison.json`。另一组 2028-12-31 夜盘返照在 584、600 像素下同样一致，见 `.artifacts/return-aspect-layout/single-angular-triad-night-comparison.json`。两端页面的绝对盘框位置不同；此对照不证明其他命盘或主题一致。
- 夜盘发现水平轴翻转边界上的浮点误差会颠倒符号排列；按参考端先在局部坐标计算并判断旋转后修复，回归先失败再通过 `.data/return-angular-triad-rotation-red.log`、`.data/return-angular-triad-rotation-green.log`。多罗特、托勒密及水象变体的昼夜换序、原命与两次月返分别取各自参数、缺失资料和尺寸变化由组件测试覆盖，尚未对每套体系做真实双端实盘比较。
- 320、390、768、1440 像素本端页面无横向溢出，前两种小盘隐藏徽记，后两种显示四组；记录 `.artifacts/return-aspect-layout/angular-triad-mobile.json` 及同目录截图。手机上的原轮盘文字仍偏小，不视作完整可读性验收。
- 相关 10 个文件共 154 项回归通过 `.data/return-angular-triad-regression-final.log`；生产构建与类型检查通过 `.data/return-angular-triad-build-final.log`，仍有大资源包提示。

### 返照单盘行星二十八宿度数

- 共享设置新增对应开关；单盘按当前盘返回的星体赤经和对应距星赤经求宿内度分，并按参考端开关、逆行和符号盘状态定位文字。开启后需要时扩展星体带并调整宫位及相位半径；双盘与参考端一样不绘此文字。缺少星体／距星赤经时不生成宿度。本命、返照和第二次月返各自取所属盘数据。
- 固定杭州本命及同年太阳返照，两端 584、624 像素绘图区对照普通、按行星着色、径向文字、符号盘、关闭宿度和关闭行星六组状态；在启用状态下各七颗行星的宿度文字、位置、字号、方向、颜色及宫位／相位圈半径匹配。结果见 `.artifacts/return-aspect-layout/single-su28-comparison.json` 与 `.data/return-su28-comparison3.log`。这仅覆盖该样本和所述状态，不证明所有盘面、主题或留驻状态一致。
- 320、390 像素实测无横向溢出，手机星体位置清单以 14px 显示实际宿度，见 `.artifacts/return-aspect-layout/su28-mobile.json` 及截图；轮盘本身在手机尺寸仍有文字偏小的问题。缺少数据、赤经跨 0°、秒数取整和第二次月返以组件测试覆盖。

### 返照单盘二十七宿环

- 共享设置加入二十七宿，返照单盘按当前 `guoStarSect` 绘制宿性／六宫、宿名、命宿关系三层，并将相位区按参考公式内移；外刻度开启时同时绘制宿环刻线。原命、返照、第二次月返各用自身数据，资料不足 27 宿时提示且不编造关系；对比盘不绘宿环。本命页也能随共享开关显示宿环，但其整体轮盘样式尚未做同等双端验收。
- 固定杭州本命与太阳返照，两端在 584、856 像素画布比较普通、隐藏行星、外刻度、二十八宿度数、界限带五组状态；三层各 27 段的路径采样、颜色、文字、字号、旋转和位置匹配，见 `.artifacts/return-aspect-layout/single-su27-comparison.json` 与 `.data/return-su27-comparison2.log`。该比较只覆盖此命盘、两种尺寸及所列状态，不证明全部主题或技法。
- 584 像素且显示行星时，参考端三层环会挤到盘心并令相位半径为负；本端按同样几何绘制。手机增加可展开滚动的 14px 宿位清单，320、390 像素无横向溢出，27 项可读，桌面隐藏，见 `.artifacts/return-aspect-layout/su27-mobile.json` 和截图。轮盘自身小字仍未完全解决。
- 资料按盘切换、缺失、双盘、宫位线／相位端点和额外刻线以组件测试覆盖，先失败再通过 `.data/return-su27-red.log`、`.data/return-su27-color-red.log`、`.data/return-su27-natal-mobile-red2.log`、`.data/return-su27-final-tests.log`。相关 9 个 UI 文件 140 项通过 `.data/return-su27-regression.log`；单盘尺寸 4 项通过 `.data/return-su27-geometry-tests.log`。生产构建含类型检查通过 `.data/return-su27-build.log`，仍有大资源包提示。

### 行星弧、太阳弧与小限双盘

- 行星弧、太阳弧及小限盘接入共享显示标志、出生和目标资料，并提供手机星体位置清单。行星弧、太阳弧的内圈使用结果返回的 `natalChart`，外圈宫头框架使用原始本命盘；小限结果未提供 `natalChart`，使用本命盘。缺失返回本命时回落原盘。
- 固定杭州本命，行星弧及太阳弧在 666／504 像素画布的七组显示状态下，星座、宫头及内外各 12 个默认星体的文字、颜色、位置、字号和旋转匹配参考，最大位置误差小于 0.000064 像素，见 `.artifacts/direction-pdchart/planetary-arc-display-comparison.json`、`solararc-display-comparison.json`。选中精神点时两端均为外圈 13、内圈 12，见 `.data/planetary-arc-lots-green.log`、`.data/solararc-lots-comparison-final.log`。太阳弧参考请求手动设为本端实际结果时间，此对照不证明参考端时间输入交互。
- 三种盘在 320、390、768、1440 像素测试均无横向溢出，手机资料和每圈 12 项位置清单为 14px，见 `.data/planetary-arc-display-mobile-after-source.log`、`.data/solararc-display-mobile.log`、`.data/profection-display-mobile.log`。这些样本不证明所有星体、主题或技法显示一致。
- 小限复核最初遇到旧的本地服务二进制不接受当前参数；按现有源码重建服务后真实页面恢复。小限与参考的显示选项对照因参考页面未生成命盘而超时，尚未完成。相关 9 文件 149 项通过 `.data/profection-solararc-planetary-regression.log`。
- 排查发现参考 Java 服务启动时未设置其本地 Mongo 回退选项，线程在等待不存在的数据库；按参考启动脚本设置本地回退后另起服务，参考页面恢复。固定 1990 年杭州盘及本端实际显示的 2026-10-30 04:51 目标，两端 666／504 像素画布的七组显示状态中，星座、宫头和两圈各 12 个默认星体的文字、颜色、位置、字号及旋转匹配，最大位置误差小于 0.000064 像素：`.artifacts/direction-pdchart/profection-display-comparison.json`、`.data/profection-optional-display-comparison.log`。选中精神点时两圈各为 13 个且匹配：`.artifacts/direction-pdchart/profection-display-lot-comparison.json`。参考目标时间通过组件请求设置；本端尝试输入 12:00 未生效，比较使用了本端实际显示时间，故不证明该日期输入交互或其他命盘、主题一致。

### 移除星运顶部横幅

- 按用户要求从所有技法共用的工作台布局移除顶部标题、命盘资料胶囊及操作横幅；原本的显示设置、命盘基准、档案切换与返回入口收进技法导航中的「工具」。该入口在桌面侧栏和移动端技法栏均可打开。
- 实际浏览器切换主限、推运、太阳返照和小限时均未出现横幅；320、390、768、1440 像素无横向溢出，工具菜单及显示设置能打开，见 `.artifacts/direction-header-removal.json` 与两张截图。共用布局移除适用于其他技法；上述浏览器检查未逐一验收所有技法的内容。
- 命盘重排、档案切换和共享显示设置相关 4 文件 29 项通过 `.data/direction-header-removal-regression.log`；工作台交互 9 项通过 `.data/direction-header-removal-main-tests2.log`；类型检查通过 `.data/direction-header-removal-typecheck.log`。完整星运对齐目标仍未完成，推运及其他技法的显示设置与后端选项仍须逐项核验。

### 本命重排、岁差传递与推运双盘

- 网页和桌面壳的星运本命、推运盘与产前朔望重排使用完整占星契约通道，保留黄道、岁差及自定义历元；返回黄道或岁差与请求不符时拒绝使用。网页真实请求选 Raman 后，本命太阳从默认 Lahiri 的 256.753730° 变为 258.200031°，本命和推运盘请求均携带 Raman：`.data/direction-sidereal-rebuild-green.log`。桌面 `pc_operation` 在进程内调用测试通过 `.data/direction-full-astrology-tauri.log`；这不是桌面应用的实机运行验证。
- 防止自动本命加载期间打开编辑器，失败后仍可进入编辑重试；换档案时立即隔离旧盘及迟到请求，并以出生日期、完整时间、时区、经纬度和性别核对传入盘，避免相同时刻不同地点误认成同一盘。先失败 `.data/direction-profile-loading-red.log`、`.data/direction-profile-match-red.log`；相关回归 6 文件 50 项通过 `.data/direction-profile-info-final-tests2.log`。
- 固定 1990 年杭州本命、2026-10-30 12:00 目标，普通推运的 Raman 本命及推运两圈，在 666／504 像素与七组显示标志下，所选 12 星体、星座和宫头的文字、颜色、位置、字号及旋转与参考相同，最大位置误差小于 0.000091 像素：`.artifacts/direction-pdchart/progression-sidereal-natal-display-comparison.json`、`.data/progression-sidereal-natal-equal-input.log`。该比较没有核对界限带等其他图层，也不证明所有日期、星体与选项组合一致。
- 恒星推运重新取本命时，参考端不携带记录的姓名和地点；本端双盘信息遵循该行为。相同样本的 Lahiri 恒星推运同样比较七组显示状态，最大位置误差小于 0.000052 像素，见 `.artifacts/direction-pdchart/sidereal-progression-display-comparison.json`、`.data/sidereal-progression-info-final.log`。此次仅覆盖一个命盘、所列星体及文字图层；当时移动端仍采用单推运盘，后续处理见下文。
- 最终生产构建含类型检查通过 `.data/direction-profile-info-final-build.log`，仍有大型资源包提示。

### 恒星推运手机双盘

- 手机端按当前岁差分别重排本命和选中流派的推运盘，显示本命内圈、推运外圈，并联动共享盘面设置；保留三种月长、48 种岁差、自定义岁差与相位选项。星体位置可展开为 14px 文字；两圈资料须完整返回后才绘制。出生资料、岁差、目标或流派变化时按请求身份隔离旧数据，失败或空结果可重试。
- 真实网页及服务在 360、390 像素下检查两圈各 12 个默认星体、位置清单和无横向溢出；Lahiri 到 Raman 后本命太阳从 256.753730° 变为 258.200031°，推运太阳从 294.217742° 变为 295.664044°；再切换三次推运，外圈太阳变为 25.095143°。共享行星度数开关能即时隐藏盘上度数。记录 `.artifacts/direction-sidereal-dual-mobile/report.json`、同目录截图及 `.data/direction-sidereal-dual-mobile.log`；盘上细字依然较小，辅助清单提供可读文本。这是单个命盘的有限网页验证，不代表所有选项及桌面壳实机已对齐。
- 默认目标日期按本命时区计算；空缺流派的推运结果显示错误并可重试。新回归先失败 `.data/direction-mobile-dual-red.log`、`.data/direction-mobile-date-incomplete-red.log`，相关 6 文件 68 项通过 `.data/direction-mobile-dual-regression.log`。
- 生产构建含类型检查通过 `.data/direction-mobile-dual-build.log`，仍提示大型资源包。

### 普通推运手机双盘

- 原手机页面仅提供表格，现保留按年龄／日期、三种方法、三种月长和相位选项，并补上本命内圈、真实推运外圈及手机星体位置清单。推运完整盘继承本命的黄道与岁差；参数变化时立即隔离旧表和旧盘，迟到结果不能覆盖新资料，失败或不完整响应可重试，快照只使用当前请求的数据。
- 360、390 像素真实网页及服务下，两圈各 12 项、清单 14px 且无横向溢出；固定杭州盘从二次、三次、小推运到恒星月小推运，外圈太阳依次为 317.940242°、47.389156°、272.133386°、190.387761°，本命太阳保持 280.474432°。共享度数开关即时生效；记录 `.artifacts/direction-progression-dual-mobile/report.json`、同目录截图和 `.data/direction-progression-dual-mobile.log`。此网页样本为回归黄道，恒星 Raman 传参由组件测试覆盖；尚未覆盖全部方法、输入与桌面壳。
- 双盘、流派及换人竞态、失败重试和显示开关的新回归先失败 `.data/direction-mobile-progression-wheel-red.log`，最终相关 6 文件 75 项通过 `.data/direction-mobile-progressions-regression2.log`；类型检查通过 `.data/direction-mobile-progressions-typecheck.log`。另在手机页面实际重排 Raman 本命，内外太阳分别为 258.200031°、295.664044°，两次完整星盘请求均携带 Raman：`.artifacts/direction-progression-dual-mobile/raman.json`。

### 手机星历和控件可见性

- 手机星历增加参考端的事件、行运触发、每日位置和升落现象四种视图，保留原月表与扩展面板；两组切换不丢已选页签或月表设置。手机仅在首次打开月表时加载其原有扩展，避免初始同时发起两套计算。
- 实机视口测试发现先前只检查 DOM，窄屏全局样式实际隐藏了恒星推运、普通推运及星历的工具栏和表格。已针对这三处恢复控件和表格，表格可横向滚动；320／360／390 像素重新检查 DOM 的实际可见性、无页面横向溢出，星历四视图与七日期抽样月表均可见，记录 `.artifacts/direction-mobile-ephemeris/report.json`、`.data/direction-mobile-ephemeris2.log`、`.data/direction-sidereal-dual-mobile2.log`、`.data/direction-progression-dual-mobile2.log`。这提示其他技法也需逐项检查，先前仅根据 DOM 或页面宽度得出的移动端结论不等于控件可用。
- 手机入口及两组状态保持回归先失败 `.data/direction-mobile-ephemeris-red.log`，相关 6 文件 70 项通过 `.data/direction-mobile-ephemeris-regression.log`；此处仅覆盖指定视图与有限数据。

### 主限手机参数及计算状态

- 主限在手机上有独立参数抽屉，桌面工具栏和默认隐藏的数据表属于有意切换。此前抽屉遗漏计算框架、顺逆界限向运、扩展与列设置入口；现补齐，并允许在抽屉内编辑自定义时钥。参数变动标记需重算，切换不兼容框架时恢复普通黄道方向；编辑期间隐藏旧年表，撤销旧的事件选择并丢弃迟到的计算响应。
- 320／390 像素真实网页和本地服务验证：参数及扩展弹层可滚动，界行＋映点的请求返回 38 条卡片；切回相位框架并选顺界、自定义 2.5 度时钥后，请求携带对应参数并返回事件。390 像素切换数据表后 50 行可在容器内横向滚动，页面无横向溢出。记录 `.artifacts/direction-primary-mobile-parameters/report.json`、同目录截图与 `.data/direction-primary-mobile-parameters-browser2.log`。这些是单一本命盘及有限设置的网页实测，不证明其他组合或桌面壳运行。
- 新增覆盖选项联动、设置入口、旧结果隐藏和异步竞态的组件回归，先失败 `.data/direction-primary-mobile-parameters-red.log`，相关 6 文件 76 项通过 `.data/direction-primary-mobile-parameters-regression.log`；类型检查通过 `.data/direction-primary-mobile-parameters-typecheck.log`。
- 全部技法的窄屏工具条与表格初步扫描见 `.artifacts/direction-mobile-hidden-inventory-320.json` 和 `.artifacts/direction-mobile-hidden-inventory-after-390.json`。每页仅等待约 1.2 秒且未操作所有动态子视图；该扫描不能代替逐项验证，主限桌面工具条和默认表格隐藏由手机卡片／抽屉设计解释。

### 盘面星／宫／座／相释义

- 共享「显示与样式」加入参考端的释义开关，写入 `globalSetup.showAstroMeaning` 并保留其他全局字段。共享单盘和双盘接入原版释义数据：盘上有释义的星体、宫位、星座和已显示相位支持悬浮、键盘聚焦和触摸；关闭后恢复原有提示。长说明限制在视口内并可滚动；盘面数据更换时关闭旧提示，避免沿用旧黄经。
- 真实网页固定 1990 年杭州本命与太阳返照的对比盘：开关在两端实际点击，太阳、白羊座及一组太阳—火星拱相的说明逐行一致，见 `.artifacts/direction-meaning/report.json`、`.data/direction-meaning-browser-scroll-probe3.log`。本端 320／390 像素触摸可打开并关闭太阳释义，320×400 像素的白羊说明可通过真实触摸拖动滚动；说明仍在视口内且无页面横向溢出。此为有限命盘与有限图元的网页验证，不代表所有技法、全部天体或桌面壳已验收。
- 新增关闭开关、星／座／相内容、重算关闭旧说明和触摸固定的组件回归；先失败记录 `.data/direction-meaning-red.log`、`.data/direction-meaning-recalc-red.log`、`.data/direction-meaning-touch-red.log`，修正后见 `.data/direction-meaning-touch-green2.log`。同组回归曾有一次后天宫信息更新断言失败；完整组重跑通过，定向重跑六次通过，原因尚未确定。需保留该不稳定性记录，不能据此断言根因已修复。
- 该开关目前接入共享圆盘；各技法自己的表格、符号和非圆形图表仍需继续移植与逐项验证，不能视为整个释义选项已完成。

### 法达星限周期表及解释选项

- 法达星限由合并表改为各主限独立的主题和子限表，使用参考端主题数据；主限和子限符号均可随共享设置显示真实本命盘的落宫／守护宫信息及星体释义。释义支持鼠标、键盘和触摸；换盘重算时关闭旧弹层。其他传统时限的既有入口保留。
- 固定 1990 年杭州昼盘，实际网页与参考端的九组共 51 行，星体、日期及默认符号逐项相同；同时在两端实际打开后天宫与释义开关，51 行带宫位信息的文字仍一致，太阳释义内容逐行一致。记录 `.artifacts/direction-firdaria-display/report.json`、`settings-report.json` 及 `.data/direction-firdaria-settings-mobile-final.log`。此实测只涵盖一个命盘及太阳释义，不代表所有昼夜盘、星体释义、主题或桌面壳已完成对照。
- 320／390／768 像素网页无横向溢出，手机改为单列及较大字体；320／390 像素真实触摸打开、关闭释义，弹层处于视口内。截图在同一产物目录。手机外壳和参考端仍有差异，不能作为全模块移动 UI 验收。
- 新增周期分组、设置联动和换盘关闭旧说明回归；初始失败见 `.data/direction-firdaria-display-red.log`，更新旧英文编号断言后相关 6 文件 38 项通过 `.data/direction-firdaria-regression-final.log`。类型检查通过 `.data/direction-firdaria-typecheck.log`。星运的其余表格与其他功能仍需逐项移植和验证。

### 129 年系统周期表

- 原先将七个主限合并为带英文名的大表；现按参考端分为七张表，每行显示主限、子限符号和日期，接入本命后天宫信息与星体释义。法达和 129 年系统在星运入口自动计算，不再重复显示技法选择、内部 JD 和通用工具条；资料缺失有提示，计算失败可重试，独立的传统时限入口仍保留原有控件。
- 固定 1990 年杭州昼盘，两端真实网页 7 组共 49 行的星体、日期、默认文字均一致；开启后天宫和释义后，所有行的文字与太阳释义也一致。参考与本端表格字号、行高和单元格内边距均为 14px、22.001px 和 8px；页面宽度、主题颜色及行高仍有差异。记录 `.artifacts/direction-year129-display/report.json`、`.data/direction-year129-visual-final2.log`。
- 320、390 和 768 像素网页无横向溢出，前两种为单列，320／390 像素通过真实触摸打开、关闭释义，弹层在视口内；截图位于同一产物目录。共用组件调整后，法达网页的设置和触摸对照再次通过 `.data/direction-firdaria-shared-style-final2.log`。上述网页实测均为单个昼盘，不能证明全部命盘、主题或桌面壳。
- 自动入口的缺项、失败重试、分表、共享设置和换盘回归先失败于 `.data/direction-year129-display-red.log`、`.data/direction-year129-auto-layout-red.log`；相关 6 文件 28 项通过 `.data/direction-year129-regression-final.log`。原版 Python 源生成的 76 组时限金标测试通过 `.data/direction-year129-source-oracle-clang.log`，其中 129 年与法达各 8 组覆盖昼夜及日期／时区边界；最初直接以 MSVC 编译失败，改用项目既有 clang-cl 脚本后通过。最终生产构建含类型检查通过 `.data/direction-year129-build-final.log`，仍提示大资源包。两项网页复核与构建并行时加载参考端超时，构建完成后顺序重试通过。

### 行星年龄与行星年四档

- 七阶段页改为本命盘与参考端的七阶列表，显示真实落座、整度和当前阶段；补齐小年／中年／大年／极大年表及选档高亮，保存到共享星运设置且保留其他字段。接入共享星体释义和盘面显示设置，支持触摸；无出生日期仍展示固定列表和年数，但不推定年龄。无完整真实盘面时不绘制伪造本命盘。
- 修正原 AI 快照辅助计算中日期时分秒被月差锚点丢弃的问题；对照参考 v3.12.0 的 `planetaryAges.js`、`civilMoment.js` 及实际 moment，固定输入的 255 组日期分别在 UTC、上海和纽约时区共比较 765 次，年龄小数及各阶段一致，含生日临界、闰日、月底、公元前、低年份、改历及无效输入。记录 `.data/direction-planetary-ages-source-oracle.mjs`、`.data/direction-planetary-ages-source-oracle.log`；这不是对所有历史日期及设备时区的穷举。
- 固定 1990 年杭州昼盘，两端真实网页的七阶段、当前年龄、四档数值和每一档选中列一致，切换后本端重新打开保留极大年；太阳释义文本相同。320／390／768 像素页面及完整年数表无横向溢出，手机触摸释义可打开关闭且弹层在视口内。见 `.artifacts/direction-planetary-ages/report.json`、同目录截图及 `.data/direction-planetary-ages-browser-final.log`。该实测只覆盖一个命盘、太阳释义及网页端；外壳、配色和盘面细节未逐像素对齐。
- 新增七阶段、所有年数档、持久化、缺资料、日期边界、换盘快照和共享显示／释义回归，起初五项失败；相关 4 文件 56 项通过 `.data/direction-planetary-ages-regression-final.log`。其他技法及整个星运模块仍待逐项对齐与验证。

### Balbillus 主／子限期法

- 将此前合并表替换为参考端的五级懒展开树，支持七颗起运星、两种年制和两种距离口径；三项设置在重新进入后保留并不覆盖其他技法设置。支持共享星体释义、换盘收起旧分支和即时刷新 AI 快照。仅有部分真实星位时使用已有星位，缺日期不虚构日期；黄经无效但有有效落座度数时使用后者。
- 比较 v3.12 原始 `balbillus.js` 和真实 moment，三个系统时区、五个出生时间、七颗起运星、两种年制及两种距离口径，每组递进到第五层共 2,100 次层级比较，日期、时长和主星等字段一致：`.data/direction-balbillus-source-oracle.log`。覆盖公元前、儒略历闰日和改历边界，但仅检查每组的首条展开路径，不是全树或全部历史日期穷举。
- 固定 1990 年杭州昼盘，两端网页实际切换 28 个组合，一级周期星体、日期及显示时长一致；默认设置沿首条分支逐层展开后，五层共 37 行字段一致，重新进入本端保留选项。320／390／768 像素检查五层节点及日期时长可见、无页面横向溢出；320／390 像素通过真实触摸展开及打开／关闭释义，见 `.data/direction-balbillus-browser-after-mobile2.log`。加强文字测量后发现 768 像素的最长年制名称仍会截断；改为自适应列数及 14px 字号后，320／390／768／1000 像素全部候选文本宽度与最长名称截图通过 `.data/direction-balbillus-mobile-labels.log`、`.artifacts/direction-balbillus/mobile-labels.json`。此为单一本命盘的网页实测，尚未覆盖所有分支与桌面壳。
- 旧快照金标使用向下取整的日期模拟；现以 v3.12 原版算法、真实 moment 和原版快照助手生成该技法金标，固定样本文本及 SHA-256 一致：`.data/direction-balbillus-snapshot-oracle.log`、`web/tests/fixtures/ai-balbillus-v312-oracle.json`。相关 5 文件 69 项通过 `.data/direction-balbillus-regression-final.log`；本项之外的技法和其他命盘仍需验证。

### 三分主星人生阶段

- 用与 AI 共用的原版计算器生成阶段卡，显示主星、年龄、日期、落宫强弱、尊贵、逆行与行星期，补齐十二宫象征；提供多罗特、托勒密及水象变体和三分／两分法。划分及 30–120 岁的寿命基准可保存小数并保留其他技法设置；体系初值随本命或流派，用户临时切换不会持久化。缺出生日期仍可展示阶段，缺昼夜判定或区间光体不编造结果；换盘、共享释义及 AI 快照刷新均有覆盖。
- 以 v3.12 原始 `triplicityRulers.js`、实际 moment 和参考民用历工具为对照，覆盖十二星座、三种体系、两种划分、昼夜、四档寿命、六个出生日期和三个系统时区，共 10,368 组输出一致：`.data/direction-triplicity-source-oracle.mjs` 与 `.data/direction-triplicity-source-oracle-green.log`。共享月差助手改动后行星年龄另有 765 组对照通过 `.data/direction-planetary-ages-shared-oracle.log`。这些样本不是所有日期的穷举。
- 固定 1990 年杭州昼盘，真实网页对照六组体系／划分，以及 75.5 岁寿命的阶段字段和十二宫说明；本端重新进入后保留划分与寿命且重置体系。320／390／768 像素无横向溢出，320／390 像素可触摸切换体系及打开释义，弹层位于视口内；修正窄屏下拉文字截断后复测，证据 `.artifacts/direction-triplicity/report.json`、同目录截图及 `.data/direction-triplicity-browser-final.log`。该网页对照只覆盖一个昼盘，未覆盖所有出生盘、主题及桌面壳。
- 原 AI 日期金标使用的模拟器不能复制日期对象；现用原版源码及真实 moment 重新生成，固定样本文本和 SHA-256 一致：`.data/direction-triplicity-snapshot-oracle.log`、`web/tests/fixtures/ai-triplicity-v312-oracle.json`。相关三文件 45 项通过 `.data/direction-triplicity-panel-tests.log`；新增流派优先级与无效寿命检查后本项 8 项通过 `.data/direction-triplicity-v312-final.log`。星运其他技法及其选项仍须逐项核验。
- 数字相位后续修改前，生产构建及类型检查通过 `.data/direction-triplicity-build.log`；构建仍提示大资源包。

### 数字相位 120 年关键点

- 页面改为参考端的固定 120 年结果，补齐七星位置数与小年挂钩、因数、位置激活、小年激活和当前年龄高亮；身（月亮）／命（上升）起点跨会话保存并保留其他技法设置。原生盘上升点位于角度或一宫宫头时映射真实原值；无生日仍可显示结果，缺释放点则不计算，无效黄经不会被当作零度。共享释义和 AI 快照刷新已接入。
- 对照 v3.12 原始 `keypoints120.js` 的 1,536 组输入，覆盖两起点、十二释放座、四组星位排列、完整／稀疏星体、座内度数与宫头回退，以及四种算法年限，结果一致：`.data/direction-keypoints-source-oracle.log`。网页自身按原版固定 120 年，上述其他年限仅为计算器验证。
- 固定 1990 年杭州盘，真实网页两种起点的七个星位、120／83 条有激活的行、因数、激活内容和当前年龄高亮逐项一致；重新进入保留命起点，太阳释义与参考文本一致。320／390／768 像素结果无横向溢出及单元格截断，320／390 像素触摸释义在视口内：`.data/direction-keypoints-browser.log`、`.artifacts/direction-keypoints/report.json` 及截图。这只是单一本命盘的网页对照，未覆盖全部命盘和桌面壳。
- 相关四文件 63 项通过 `.data/direction-keypoints-tests-final.log`；新增无效黄经回归后本项 6 项通过 `.data/direction-keypoints-v312-final.log`。后续月相修改之前的结果不可替代最终整体构建。

### 月相推运

- 页面与 AI 共用参考版月相计算，固定展示 90 年的本命月相、当前阶段、八相循环和推运时间轴，并按当前年龄高亮对应区间；去掉参考端没有的年限选择。支持仅有日月真实星位或座内度数时计算、出生日期缺失时保留无日期时间轴、换盘与快照刷新；无效黄经不会当成零度。
- 用 v3.12 原始 `lunationPhase.js`、参考民用历和实际 moment 对照 6,480 次结果，覆盖八相界线前后、本命相、多个年龄／年限、六组出生日期及 UTC、上海、纽约时区，日期与相位无差异：`.data/direction-lunation-source-oracle.log`。旧 AI 日期快照依赖不能复制日期的模拟器；现由原版源码和实际 moment 生成金标，文本及 SHA-256 一致，见 `.data/direction-lunation-snapshot-oracle.log` 和 `web/tests/fixtures/ai-lunation-v312-oracle.json`。
- 固定 1990 年杭州盘，两端网页的本命／当前月相、八相、25 条时间轴及高亮一致；320／390／768 像素无横向溢出或单元格截断：`.data/direction-lunation-browser.log`、`.artifacts/direction-lunation/report.json` 及截图。这是一个命盘的网页对照，不证明其他命盘、主题或桌面壳。
- 新增历史日期、缺失／无效数据、换盘及快照刷新回归，初始失败见 `.data/direction-lunation-red.log`，相关三文件 26 项通过 `.data/direction-lunation-tests.log`；更大范围回归和最终构建另行记录。

### 十年大运四级树与设置（2026-10-30）

- 四张分离表改为参考端的四级可展开树，默认展开一级；同时接入真实本命盘、共享盘面设置及星体释义。起运主星、主星顺序、日限算法和历法长度按共享设置保存；四种 AI 输出范围支持对应层级选择，并在设置变化时刷新快照。移动页面可换行显示当前长选项，真实资料不足时不生成虚构结果。
- 将原算法使用的民用历与实际 moment 对照，覆盖全部四项设置、若干儒略历闰日、1582 年改历、公元前、固定时区和无法识别时区的回退，以及 UTC、上海、纽约三个设备时区，共 200 次完整树结果一致：`.data/direction-decennials-source-oracle.mjs`、`.data/direction-decennials-source-final2.log`。这些是有限样本，不代表所有历史日期及设备时区。
- 修正共享 AI 当前年龄按出生时区计算；以 v3.12 源码和实际 moment 对照四种快照模式及三个系统时区，共 42 次无差异：`.data/direction-decennials-snapshot-oracle.mjs`、`.data/direction-decennials-snapshot-green.log`。新金标见 `web/tests/fixtures/ai-decennials-v312-oracle.json`，旧金标保留来源完整性检查。
- 固定 1990 年杭州昼盘，两端网页切换 8 个起运方式、2 种顺序、2 种日限算法与 2 种历法，共 64 个组合；比较了参考页面当前可见树行与本端对应行。默认设置另沿首条路径展开至第四级，参考端可见行数由 56 增至 63 和 70，对应文字一致；并比较四种 AI 输出范围的设置与周期段、示例层级选择和本端设置恢复。脚本采用参考可见行作前缀比较，未断言本端在每次比较时没有额外行；未覆盖所有分支与 AI 层级选择，见 `.artifacts/direction-decennials/report.json`、`.data/direction-decennials-browser-final.log`。
- 本端 320／390／768 像素检查四层节点、设置文字及页面宽度；320／390 像素真实触摸展开和打开／关闭释义，弹层在视口内。截图位于 `.artifacts/direction-decennials/`。这只覆盖一个昼盘及网页端，尚不证明所有主题、命盘、盘面细节与桌面壳一致。
- 十年大运及其快照 3 文件 57 项通过 `.data/direction-decennials-regression-final.log`；共享 AI 修正后的其他相关快照与古典面板共 13 文件 156 项通过 `.data/direction-classical-shared-snapshot-final.log`。星运其他技法仍需逐项移植与验证。
- 原系统临时目录下两次构建均在 esbuild 清理临时文件时被 Windows 拒绝，类型检查已通过；进程专用临时目录重试后，生产构建与类型检查通过 `.data/direction-decennials-build-isolated-temp.log`，仍提示大资源包。此构建先于后续产前朔望页面修改，不能代替后续最终构建。

### 产前朔望摘要与独立盘（2026-10-30）

- 页面调整为参考端的独立盘及摘要、取度两卡，分别依据真实太阳和月亮黄经显示座度；共享盘面显示设置、释义与手机星体位置可用。切换命盘时隐藏旧结果并丢弃迟到响应，失败可重试；AI 快照读取重排盘中的真实星体，并支持当前页面即时刷新。
- 修正高纬满月取度：原版 Placidus 无法计算时回退月亮，本端先前可能误取太阳。真实服务与 v3.12 的 65 组完整响应逐字段一致，覆盖新月、满月、南北高纬、经度及 1582／1500 日期样本：`.data/direction-prenatal-backend-expanded.log`、`.artifacts/direction-prenatal/backend-8091.json`。对应 7 项 Rust 测试通过 `.data/direction-prenatal-polar-green.log`；这些样本不构成所有日期与坐标的穷举。
- 1990 年杭州固定盘，两端网页摘要和产前朔望 AI 快照段一致；320／390／768 像素无页面横向溢出，窄屏可触摸释义及查看星体位置：`.data/direction-prenatal-browser-final.log`、`.artifacts/direction-prenatal/browser-report.json`。在 584×584 同尺寸及六组显示配置下，所抽查太阳、月亮、上升与天顶图元坐标最大误差小于 0.001 像素，外两圈半径一致：`.artifacts/direction-prenatal/wheel-audit.json`。元素文字数量并不完全相同，尚不能据此宣称整盘及所有设置逐项一致。
- 另比较正常日期、1582 改历及公元 1 年跨到公元前的实际重排，原版与本端星体／宫头黄经逐项相同。两个公元前样本中原版把重排日期变为斜杠开头后返回错误码 200001，本端保留负号并成功排出与朔望摘要一致的太阳黄经；这一行为差异和样本记录于 `.artifacts/direction-prenatal/calendar-audit.json`，不能视为原版结果相等。
- 相关 3 文件 30 项 UI 与快照测试通过 `.data/direction-prenatal-ui-final.log`；在专用临时目录执行含类型检查的生产构建成功 `.data/direction-prenatal-build.log`，仍提示大资源包。上述网页对照未覆盖所有命盘、暗／亮主题或桌面壳，星运其余技法及选项仍须验证。

### 黄道星释四级树与整宫盘（2026-10-30）

- 以星阙 3.12 的 `AstroZR.js`／`ZodiacalRelease.js` 为源，对齐黄道星释的 23 个基点、福点默认基点、四级懒展开树、选中运期和四种 AI 输出范围。网页端先取真实 L1，再按展开顺序串行取深层结果；命盘、基点和迟到请求均按请求身份隔离。选中运期会在独立整宫盘高亮本座及四、七、十座，切换基点会清除旧高亮和 AI 层级选择。
- 原生后端使用真实本命资料和 `zodiacal_release` 计算；固定 1990 年杭州盘及 1582／公元前样本共 18 组整棵四级树逐字段对照一致，证据为 `.data/direction-zr-backend-audit.log` 和 `.artifacts/direction-zr/backend-audit.json`。这些样本覆盖了 12 星座基点及历史日期边界，但不构成全部日期穷举。
- 先前可用的双端浏览器复核比较了 23 个基点、默认四级展开、四类高亮和 AI 快照，记录在 `.artifacts/direction-zr/browser-partial.json`；后续参考 Java 服务因线程池饱和无法稳定重现整宫盘逐像素复测，失败环境记录保留在 `.data/direction-zr-wheel-audit-final.log`，不能把该轮失败当作通过。
- 本端独立移动审计在 320／390／768 像素记录页面宽度 320／390／765、四级节点数 6／14／14／14，树容器 `clientWidth/scrollWidth` 分别为 259/259、329/329、262/262；释义弹层在 320 和 390 像素均留在视口内，裁切项为 0，证据 `.data/direction-zr-local-mobile3.log`。树节点在窄屏换行，设置单选控件保持 16px。
- 相关 UI 与 AI 回归共 12 项通过 `.data/direction-zr-focused.log`；最终组合回归另有 48 项通过 `.data/direction-zr-extra-regression-final.log`。类型检查退出码为 0，生产构建成功并仅保留 Vite 的动态导入和大资源包警告，见 `.data/direction-zr-extra-typecheck-final.log`、`.data/direction-zr-extra-build-final.log`。整宫盘全部显示开关、全部主题和桌面壳逐项双端对照仍未完成，不能据此宣称整个星运目标已完成。

### 多重回归返照三体卡片（2026-10-30）

- 参照宿主页 `AstroExtraReturns.js`，界面固定显示土星、木星和月交三体，选择器保留体选择而移除参考端没有的返回次数控件；三体按选中体优先、其余顺序串行走原生 `planetreturn`，每体固定取五回，显示逆行三过过程和本命黄经。任一请求失败时快照保留成功的体，全部失败时不覆盖旧快照；换盘、迟到响应和快照刷新事件均按请求身份隔离。
- 新卡片布局在桌面和手机 CSS 中保持日期、时刻和三过过程可读，缺少真实本命资料或服务结果时显示状态而不生成平均周期伪结果。固定返回数据、缺体快照保护、三体请求顺序、选体切换和刷新事件由 `web/tests/direction-extra-returns-v312.test.tsx`、`web/tests/direction-prenatal-extra-returns-native.test.tsx` 与 `web/tests/ai-snapshot-extrareturns-panel.test.tsx` 覆盖，共 12 项通过，记录 `.data/direction-extra-returns-focused2.log` 和 `.data/direction-zr-extra-regression-final.log`。
- 参考 Java 服务在本轮复测中出现 `RejectedExecutionException` 并长期停在加载态，未能追加新的双端返照时间逐行对照；原生计算和此前可用的产前／返照共享回归仍保留，服务恢复后需再补三体逐行和整套显示选项对照。多重回归因此仍属于已实现且有本端证据，不能标为全部参考端验收完成。

### 主限三维天球与界限推运补充（2026-10-30）

- 三维时间轴改用 `pd_sky_geometry` 返回的真实事件与点表，选中事件向球体传入原版位置圈类型和采样数据。后端按方法区分核心、四种显式数值算法及 Horosa Legacy 点表，补入界限推运的映点和特殊天体，以及自选宫始点、恒星、阿拉伯点、精神点与产前朔望；原版未提供的点仍显示缺失提示。界限／释放框架下，三维端点按原版的 `pdtype` 独立分派，而不是将另一张摘要表误当作天球事件。
- 修正共用升起时长表纬度 39° 的摩羯／双子数据，以及原版计算式和旧版角距的运算顺序；修正显式算法选中阿拉伯点时误把福点加入应星。以 v3.12 原始 Python 运行结果为对照：北京 1990 年命盘，普通、顺／逆界限、界表开关、旧版、世俗以及完整自选清单等样本，事件多重集与排序、应期、点表及位置圈在所用容差内一致。完整清单分别比较了核心 1,867 行、Regiomontanus 14,954 行、Topocentric 3,815 行；另验证 2021 年出生的界限推运样本。比较脚本与记录为 `.data/backend-parity-audit/pd3d-compare.cjs`、`.data/backend-parity-audit/pd3d-order-current.log`；数值阈值为点位和事件弧 1e-7 度、采样点 1e-5 度，日期精确到秒。上述是有限样本，未证明所有坐标、历法及开关组合。
- 本轮主限球体前端 7 文件 107 项通过 `.data/direction-sphere-direct-source-current.log`；后端相关 7 组共 47 项通过 `.data/direction-sky-final-regression.log`，包含原版完整事件金标。隔离临时目录下前端类型检查与生产构建通过 `.data/direction-sky-build-current.log`，Vite 仍提示大资源包。三维球的真实浏览器交互、更多命盘及设备、其他星运技法与选项仍需继续逐项核验，不能据此宣布整体目标完成。

### 主限天球扩展与真实浏览器操作（2026-10-30）

- 天球页补入原版的应星、迫星扩展面板及全选／清空，修改后保留其余主限参数、重新请求真实天球、撤销旧事件；连续修改时忽略迟到响应。主限法与天球页共用当前命盘的设置；请求失败可重试。面板支持关闭按钮、Escape 和点击外部收起，窄屏弹层保持在视口内。
- 固定 1990 年杭州命盘、50 年范围，真实网页逐次点击 7 个应星项、3 个迫星项及全选／清空，并把每次接口响应与 v3.12 原始 Python 实运行比较：单项及全部选中共 11 组，帧、点表、圈、事件顺序与日期均匹配；全部选中为 3,100 行、215 点。点位／弧误差阈值 1e-7 度，采样圈 1e-5 度，日期到秒，见 `.data/direction-sky-extension-options.log`、`.data/direction-sky-extension-options-oracle.log` 与 `.data/backend-parity-audit/pd3d-ui-compare.cjs`。这只覆盖一张命盘、默认算法／方向和该年限，并非所有选项组合。
- 最新独立 Rust 服务和真实 WebGL 网页实测：键盘选择首个事件后动画到达 100%，所选弧、迫星、应星与接口一致；切换三种视角、黄道／赤道／网格／地平／子午／卯酉／标注／宫位／星空及聚焦时，画布像素均发生变化；桌面鼠标拖拽与 320 像素触摸拖拽均改变球面，见 `.data/direction-sky-webgl-compare.log` 和 `.artifacts/direction-sky/webgl/`。这证明所测交互影响实际渲染，不等同逐像素匹配参考端，也未覆盖每个图层的全部状态与设备。
- 窄屏球体改为随宽度缩放并保留外视边距，缩短控制文案、修正年龄轴和缩放文字被挤成竖排；320／390／768 像素页面宽度、真实球体和时间轴检查通过，320／390 像素扩展弹层位置及触摸开关／关闭可用，见 `.data/direction-sky-zoom-green2.log`、`.data/direction-sky-extensions-hit-green.log`、`.artifacts/direction-sky/`。320 像素控制区仍较长，未证明所有移动设备或桌面壳体验。
- 主限及关联法盘前端 23 文件 215 项通过 `.data/direction-sky-full-frontend-final.log`；上述证据均为有限样本。参考网页服务此前异常，尚需恢复后补完整双端 UI 对照；其余技法及未验证选项继续保留待办。

### 参考服务恢复与多重回归复核（2026-10-30）

- 排查参考服务时，线程快照显示排盘卡在农历缓存等待未运行的 MongoDB；在独立参考进程启用原版已有的本地回退缓存并隔离缓存目录后，固定杭州盘 `/chart` 返回 200、32 个星体，见 `.data/reference-java-thread-dump-19995.txt` 和 `.data/reference-chart-probe-19994.log`。这仅是审计环境修复，不改变原版计算代码或用户桌面服务。
- 固定 1990 年杭州盘，土星、木星、月交各 5 回的参考和原生完整接口响应逐字段一致（`.data/direction-extra-return-19994-audit.log`）；双端实际切换三种星体，五回及逆行各次的日期、时间、文字逐项相同，快照正文段一致（`.data/direction-extra-return-browser-compare-final2.log`、`.artifacts/direction-extra-returns/browser-compare.json`）。参考和本端页面外壳仍不同，不能推断其他本命或所有设备一致。
- 对照发现本端切换星体只复用预加载值、失败无重试；现每次切换重取选中星体，并保留同一命盘已取到的其他体，失败提供重试，换盘或切换丢弃旧响应。实际浏览器注入一次土星请求失败、点击重试后获得五回（`.data/direction-extra-return-browser-retry.log`）。页面标题和说明改为参考端文案，去除与使用无关的实现说明。
- 原版 AI 刷新会重取三体，失败时保留成功体而全部失败不写；本端补齐并防止旧盘／旧刷新迟到覆盖。相应失败先复现 `.data/direction-extra-return-snapshot-red.log`、`.data/direction-extra-return-snapshot-race-red.log`，随后相关 3 文件 17 项通过 `.data/direction-extra-return-snapshot-green.log`；类型检查通过 `.data/direction-extra-return-typecheck3.log`。双端人为制造单体失败的浏览器对照仍在补核。
- 土返卡片在 320／390／768 像素逐项检查页面宽度、返照和三过文本未裁切，见 `.data/direction-extra-return-browser-compare-final2.log` 和截图；仅为有限网页视口。产物中的截图和文档均保留与参考桌面壳、字体和页面宽度的差异，不代表全部 UI 像素一致。最后一次生产构建发生在后续 AI 刷新修改之前，仍需重建。
- 黄道星释整宫盘补测七组显示配置；在同为 584px 的盘面，抽查四个星体及星座／守护星／三分标记，最大坐标差小于 0.000008 像素（`.data/direction-zr-wheel-audit-19994.log`、`.artifacts/direction-zr/wheel-audit-19994.json`）。两端文本和线条节点数不同，采样并非整盘或所有显示选项验收。

### 主限天球实景标注与移动阅读（2026-10-30）

- 固定杭州盘的两端网页比较 680 条时间轴事件，顺逆方向和应期多重集一致；在两端实际选择并播放同一条逆向事件，见 `.data/direction-sky-dual-browser-final.log`。参考端恢复后发现桌面画布尺寸、背景和逆向位置圈颜色不同，现调整为黑底、随可用空间放大及对应的青色圈；窄屏及高而窄的舞台保持外视边距。播放时真位图元使用星体符号和真黄赤交角；这些画面仍非逐像素等同。
- 补充天赤道、地平、子午、卯酉圈名、天顶／东点／北点及东升西落浮标；开关按参考端圈层和总标注的交集控制。参考端宫位编号属于独立宫位层，不受总标注开关影响，春分点则属于标注层；本端同步修正。9 项文字由实际画布绘制，四圈分别切换标注时画面发生变化，宫位开启而仅切换总标注时画面未变：`.data/direction-sky-frame-annotations-browser.log`、`.artifacts/direction-sky/frame-annotations/`。截图差异包含少量舞台位置移动，不能将像素差作为精准位置量化。
- 所选事件的迫星、应星、坐标和相遇圈文字绘制在真实球面；迫星卡随动画转动。长坐标纹理按实际字宽缩放以防裁切。两端实际选择 3 条事件（冥王星 90° 逆向、太阳合天顶、太阳合海王），四类文字逐项一致，无纹理裁切：`.data/direction-sky-event-annotations-mobile-card.log`、`.artifacts/direction-sky/event-annotations/report.json`。这些只是一个命盘的黄道向运样本，未覆盖全部事件类型及视觉细节。
- 320／390 像素球面中的文字较小，补充随选中事件变化的可读文字信息区；实测字号 13px、文字未裁切、页面无横向溢出；768 像素页面同样无横向溢出。静态天球不展示事件信息。相关 5 文件 49 项测试通过 `.data/direction-sky-mobile-event-card-tests.log`。
- 手机信息区修改后的 TypeScript 检查和生产构建均通过；生产构建仍有既有的大型资源包提示，见 `.data/direction-sky-mobile-card-build.log`。
- 固定同一杭州盘切换世俗向运后，参考与本端 812 条事件的顺逆方向／日期多重集一致；抽查太阳到天顶的顺向及太阳到海王的逆向事件，补齐相遇处随方向变色的发光环与中心点，环纹理的尺寸、颜色和线宽同参考；再切回黄道事件未出现此环。320／390 像素信息区可见、无横向溢出，见 `.data/direction-sky-mundo-after-tube.log` 和 `.artifacts/direction-sky/mundo/`。
- 双端实测发现位置圈原版为发光粗管，本端原为细线。现按原版为大圆及采样分段绘制管线，并在播放末尾使用发光强度脉冲；真实 WebGL 中，顺／逆两个大圆及 Placidus 53 点采样圈的绘制几何与参考端段数一致，位置圈开关可独立隐藏和恢复，320 像素无横向溢出；记录 `.data/direction-sky-position-tube-final.log`、`.artifacts/direction-sky/position-tube/`。相关 6 文件 56 项测试、TypeScript 检查和生产构建通过，见 `.data/direction-sky-position-tube-tests.log`、`.data/direction-sky-position-tube-pulse.log`、`.data/direction-sky-mundo-tube-build.log`；构建仍有大型资源包提示。
- 真实事件中补入虚点迫星与本体的直线、相位中点标记及整组随动；全显时隐藏由运动副本接管的本体，避免双影，应星恰为本体时仍优先显示应星。参考端的 `ywastrochart` 字体编码、动态画布尺寸、标记半径及球心视角缩放也已对齐；真位标记在球心档保持原尺寸。选取相位、界、映点和反映点事件，比较文字颜色、连线、归一化端点和转角，见 `.data/direction-sky-aspect-link-final-2.log`、`.data/direction-sky-virtual-color-green.log`。三种虚点事件仅取一张命盘中的三个样本，未覆盖所有事件。
- 旧偏好启用映点／反映点／界显示时，三种静态虚点按参考端绘制成半透明灰色小球；真实双端比较三点的坐标、半径、颜色、透明度，在聚焦、全显和球心／外视切换下相符，见 `scripts/audit/direction-sky-legacy-virtual.mjs` 与 `.data/direction-sky-legacy-virtual-green.log`。
- 双端分别选择三个顺／逆黄道事件，播放路径 97 点、虚线、进度线、箭头方向和尺寸在归一化坐标下相符，最大点位误差小于 8e-8；相遇核心及两条存在的应星连线同样逐项相符。三条大圆位置圈的平面、半径、管径、颜色和材质亦相符，见 `scripts/audit/direction-sky-path-geometry.mjs`、`scripts/audit/direction-sky-encounter-geometry.mjs`、`.data/direction-sky-tube-plane-final.log` 与对应 `.data/*-green.log`。这些样本只覆盖一个命盘和默认投影，尚需更多方法、世俗、界限及设备样本。
- 320／390 像素全新手机场景抽查相位字形纹理、球心视角放大及恢复，事件信息为 13px 且未裁切、页面无横向溢出，见 `scripts/audit/direction-sky-mobile-glyph.mjs`、`.data/direction-sky-mobile-glyph-final.log` 和 `.artifacts/direction-sky/mobile-glyph/`；截图中球面细小文字仍需借助下方信息区阅读。世俗环与顺逆事件回归见 `.data/direction-sky-mundo-surface-final.log`。
- 上述双端脚本依赖运行中的参考与本地服务；相关 5 文件 54 项 UI／几何测试通过 `.data/direction-sky-surface-final-tests.log`，最新 TypeScript 检查及隔离临时目录的生产构建通过 `.data/direction-sky-surface-final-typecheck.log`、`.data/direction-sky-surface-final-build.log`，构建仍有大型资源包提示。其余主限三维选项、其他技法、更多命盘和设备，以及桌面壳均需继续逐项核验，不能据本轮样本宣布整个星运模块完成。

### 主限方法跨页与位置圈（2026-10-30）

- 修复主限法盘点击计算后，旧单维 `pdMethod` 未随设置进入主限年表、天球及所选事件的问题；天球点池的黄纬会受此参数影响。盘面在用户未更改方法时保留该参数，即使显示的投影／宫制组合恰好对应另一个方法；用户主动更改后再应用新方法。同步状态也同时检查方法和组合。
- 固定杭州盘，先通过本端主限法盘选择方法并计算，再进入年表和天球；参考端通过配置回调设置相同参数。Placidus／Topocentric／Regiomontanus／Campanus 分别核对 444／443／1460／1460 条事件的对象、类别、日期、顺序和弧度（容差 1e-7°），结果一致；各抽查一个土星点，53／48 点的两种采样位置圈逐点一致，并核对所选事件保存的方法。见 `scripts/audit/direction-pdmethod-cross-tabs.mjs`、`.data/direction-pdmethod-cross-*.log` 和 `.artifacts/direction-sky/method-sync/`。参考端并非通过控件逐次操作；样本仅覆盖一张命盘和上述方法。
- 独立选择投影与宫制、两端保持旧方法 `core_alchabitius` 的实际网页对照中，Placidus／Topocentric 采样管线和 Regiomontanus／Campanus 大圆管线的坐标或平面、管径、颜色、材质与参考相符，见 `scripts/audit/direction-sky-projection-curves.mjs`、`.data/direction-sky-projection-curves-aligned3.log`。最初的偏差来自测试两端旧方法不一致，不是采样公式问题。
- 相关 7 文件 111 项通过 `.data/direction-pdmethod-regression-final.log`，TypeScript 检查及隔离目录生产构建通过 `.data/direction-pdmethod-typecheck.log`、`.data/direction-pdmethod-build.log`；构建仍提示大型资源包。其他方法、参数交叉组合、命盘、设备和桌面壳尚需继续验证，不能由这组样本推断整个星运模块完成。

### 主限其余方法与沿黄经扩展（2026-10-30）

- 将主限法盘选项扩至全部 13 个旧方法，按各自投影／分宫组合经本端法盘、年表进入天球；参考端通过配置回调设置相同参数。固定杭州盘，全部方法的事件对象、类别、日期、顺序及弧（1e-7° 容差）、选中事件方法和抽样土星坐标一致；Placidus、Topocentric、Legacy 的 53／48／53 个采样圈点也逐点一致。其余类型仅比较圈的类型与土星坐标，不代表已验证全部圈的实际绘图。记录 `scripts/audit/direction-pdmethod-cross-tabs.mjs`、`.data/direction-pdmethod-cross-*.log` 与 `.artifacts/direction-sky/method-sync/`。
- 对照发现“沿黄经”启用映点、界、平行或应／迫星扩展时，原版保持核心事件，本端此前直接报错。现在该黄道分支按原版取核心点并返回结果，不改写其他框架的设置。两张本命（1990 杭州、2024 南半球）各测四种开关、两组全选及组合，原版和本端事件集合、顺序、日期、点表及圈类型一致；源端每张分别为 642／550 行。直接源运行与新独立服务记录在 `.data/direction-along-ecliptic-extensions-red.log`、`.data/direction-along-ecliptic-geometry-final.log`，完整比较脚本为 `scripts/audit/direction-along-ecliptic-extensions.mjs`。
- 进一步修复沿黄经同秒事件错序：参考先生成相位点再按原版 `closestdistance` 应用 ΔT 位移，之前本端提前位移并对近似相等弧额外换序。两张样本中所有事件弧逐位相同且顺序一致；完整原版源结果作为 `rust/horosa-western/test-data/along-ecliptic-v312-1990-2024.json` 固定回归，红绿记录 `.data/direction-along-ecliptic-order-rust-red.log`、`.data/direction-along-ecliptic-order-rust-shift.log`。该修正限于沿黄经，其他投影中的近似等弧排序仍须逐项核查。
- 本端真实浏览器从法盘选择沿黄经，再在年表中全选两组扩展并启用映点、界、平行，年表及天球均返回与源结果同序的 642 行、无错误提示：`.data/direction-along-ecliptic-ui.log`、`.artifacts/direction-sky/along-ecliptic-extensions/ui.json`。参考端选项行为由实际 Python 源运行验证，并非双端全部控件点击；仅覆盖上述两张盘及所列组合。
- 主限相关 Rust 回归 101 项通过 `.data/direction-along-ecliptic-primary-regression.log`；验证使用新编译的独立审计服务，既有正在运行的普通服务未替换。更多命盘、参数交叉、设备与桌面壳，以及其他技法仍未验收，不能据此宣布整个星运模块完成。

### 主限世俗核扩展（2026-10-30）

- 发现原生世俗 Ptolemy 核此前只处理基本相位，忽略映点、界、平行、急动平行和扩展迫星；原版会分别产生真实事件。现按 v3.12 世俗核对每个真实迫星求世界位置，补齐映点／反映点、界、宫始点／恒星／阿拉伯点、平行镜像与两条世界轴上的普通／急动平行；应星扩展仍使用原来的真实点。顺逆均关闭时按原版回落顺向，并补齐大于 180 年的重复周期。黄道和四种独立世俗投影仍走各自原有分支。
- 固定 1990 杭州昼盘、夜盘和 2024 南半球盘，各以默认、映点、界、普通平行、急动平行、两个应星、宫始点、七项应星全选、三项迫星全选及组合共 30 组与实际 v3.12 Python 源比较。各组共 19,736 条源事件，对象、类别、顺序、日期及弧（1e-7° 容差）均一致，返回点坐标及圈类型也一致；见 `scripts/audit/direction-mundane-core-options.mjs`、`.data/direction-mundane-core-{hangzhou-day,hangzhou-night,southern-2024}.log` 和 `.artifacts/direction-sky/mundane-core-options/`。大于 180 年重复周期与两个方向均关闭的组合尚未纳入该矩阵。
- 本端真实页面选世俗方向，再启用映点、界、世界平行、急动平行、下降／天底及宫始点；年表和天球各 2484 条事件、点位及圈类型与原版源运行结果一致，无错误提示，见 `scripts/audit/direction-mundane-core-ui.mjs`、`.data/direction-mundane-core-ui.log` 和 `.artifacts/direction-sky/mundane-core-options/ui.json`。参考配置由源运行接收同一请求，非双端控件操作。
- 八组固定原版事件写入 `rust/horosa-western/test-data/mundane-core-v312-1990.json` 并用于后端回归；修复前复现缺失事件 `.data/direction-mundane-core-options-rust-red.log`，修复后主限相关 102 项通过 `.data/direction-mundane-core-primary-regression.log`。上述均为有限样本；其他世俗投影、时间钥匙、界系、更多命盘及桌面壳仍需逐项核验。

### 主限界系、相位与排序补充核验（2026-10-30）

- 修正世俗界点取表：使用请求中的界系、托勒密狮子界及古典双子界修订、自定义昼夜表和原版无效自定义回退。杭州昼／夜与南半球盘的核心世俗法，以及杭州夜盘的四种独立世俗投影，各 11 组共 77 组、39,503 条事件，对象、类别、时间、顺序、弧、点位及圈与实际 v3.12 Python 源一致；日志为 `.data/direction-mundane-*-terms-*-green.log`。固定原版结果见 `rust/horosa-western/test-data/mundane-term-options-v312.json`；修复前的失败见 `.data/direction-mundane-term-request-rust-red.log`。
- 本端真实网页逐项选择四种内置界系及一组自定义昼夜界，世俗年表和天球请求均携带对应界表；固定昼盘 5 组共 6,468 条事件、点位与圈类型与原版源运行结果一致，见 `scripts/audit/direction-mundane-terms-ui.mjs`、`.data/direction-mundane-terms-ui-final.log`。参考端由源程序接收同一请求，并非在参考网页逐项点击；界的连续自定义输入只覆盖此一组。
- 修复相位数组为空时世俗核误用默认相位，以及黄道核心未选合相仍生成映点和平行镜像的问题；界向运保留其独立语义。修正 ΔT 位移及相位点生成顺序，删除对相邻浮点弧额外换序的规则，按照原版实际弧值排序。两张 1946／2025 盘的完整原版事件与点位加入 `rust/horosa-western/test-data/mundane-aspect-selection-v312.json`；修复前分别见 `.data/direction-mundane-aspects-rust-red.log`、`.data/direction-zodiac-aspects-rust-red.log` 和 `.data/direction-corpus-source-rust-red.log`。
- 排序修复后，三张盘核心黄道／世俗、杭州昼盘四种独立投影黄道／世俗各测空相位、五个单相位及两组组合，共 112 组、100,731 条事件；事件集合、顺序、日期、弧（1e-7°）、点位与采样圈（1e-5°）均一致，见 `.data/direction-sort-*.log`。界向运顺／逆两种方向各 8 组也分别比较通过，见 `.data/direction-aspectsTerm{CW,CCW}-hangzhou-day.log`。这是接口及源程序对照，不代表参考页面已逐个切换相位。
- 修复后重跑世俗核心顺逆及 181／360／400／800 年窗口，三张盘 27 组共 63,032 条事件一致；杭州昼盘 26 种时间钥匙含自定义 2.5 的 33,254 条事件一致，日志为 `.data/direction-postsort-*-window.log` 和 `.data/direction-postsort-hangzhou-day-keys.log`。本端真实网页组合扩展后的年表及天球各 2,484 条事件与源运行同序，点位、圈类型无差异或提示：`.data/direction-mundane-core-ui-sort-final.log`。
- 主限相关 Rust 回归 105 项通过 `.data/direction-corpus-source-primary-regression.log`。上述浏览器检查使用开发页面和独立审计服务；更多命盘、参数交叉、参考网页各控件、设备、桌面壳及星运其他技法仍需核验，整个目标未完成。

### 主限旧格式与恒星黄道时间钥匙补充（2026-10-30）

- 修复旧格式隐式世俗分派及黄道／世俗原版 Flatlib 算法；两支共用原版动态太阳时间钥匙。在恒星黄道下，轴点黄纬取恒星制宫位的赤道升点，时钥计算则遵循原版的回归太阳坐标；普通、南半球、Fagan-Bradley 命盘 42 组、19,570 条完整原版事件保存于 `rust/horosa-western/test-data/legacy-timekeys-v312.json`，包含固定、自定义和动态太阳钥匙，全部通过。修复前恒星轴点及 Brahe 日期差异分别见 `.data/direction-legacy-timekeys-extended.log` 和 `.data/direction-legacy-sidereal-fix.log`。
- 修复恒星黄道世俗核心与天球点位：Asc／MC 黄纬取恒星制宫位；Vertex 则与原版一致取回归制宫位。修复前源对照计数、事件与点位不符见 `.data/direction-sidereal-core-red.log`；完整原版点位、采样圈和事件测试见 `rust/horosa-western/test-data/mundane-sidereal-v312.json`，19 组 17,811 条事件通过。Fagan-Bradley 单盘中，核心及 Placidus 世俗算法各 26 种钥匙共 45,916 条事件；核心黄道／世俗相位、扩展、界系及全部应星／迫星 41 组另 27,039 条，逐行日期／弧及点位、采样圈均与实际 v3.12 Python 运行一致，日志 `.data/direction-sidereal-{core-keys-green,placidus-keys,core-aspectsZ,core-aspectsM,core-options,core-terms,core-wide}.log`。
- 界行与释放框架也调用同一原版动态太阳钥匙；修复前恒星黄道时间差见 `.data/direction-framework-sidereal-red.log`。界行及释放黄道／世俗共 24 组、8 种钥匙的原版完整事件固定于 `rust/horosa-western/test-data/framework-sidereal-timekeys-v312.json`，通过 `.data/direction-framework-sidereal-fix.log`。本端网页重排 Fagan-Bradley 基准盘后，普通世俗年表与天球逐项切换 Ptolemy、Brahe、SymbolicSolarArc，各 758 条事件及点位、圈类型一致；界行和释放各切换四种钥匙的 200 条年表事件一致：`.data/direction-sidereal-keys-ui.log`、`.data/direction-sidereal-framework-ui.log` 与 `.artifacts/direction-sky/sidereal/`。参考值通过实际原版源运行取得，非参考网页逐项操作；参考天球对界行／释放沿用普通相位分支，不能以年表一致推断天球相同。
- 主限相关 Rust 回归 110 项通过 `.data/direction-framework-sidereal-primary-regression.log`。覆盖仍为有限命盘和组合；其他岁差、参考端逐项操作、桌面壳与星运其余未验选项仍须完成。

### 界行界表与自定义回退（2026-10-30）

- 修复界行使用托勒密／古典界表时错误带入修订开关，以及无效自定义表没有按原版回退的问题。杭州昼盘、夜盘和 Fagan-Bradley 盘分别比较四种内置表、两种修订开关、昼夜自定义和无效输入，共 33 组、1,980 行，弧、对象、类别及日期与实际 v3.12 Python 源逐项相符；见 `scripts/audit/direction-bounds-options.mjs` 和 `.data/direction-bounds-options-{day,night,sidereal}-green.log`。完整原版结果固定于 `rust/horosa-western/test-data/bounds-options-v312.json`。
- 本端真实网页逐项选择四种内置界表和一组自定义昼夜表，检查提交参数与实际源计算：5 组共 190 行无差异及错误提示，见 `scripts/audit/direction-bounds-options-ui.mjs`、`.data/direction-bounds-options-ui.log`。参考值来自源程序，尚非参考网页逐项点击；样本仅覆盖上述命盘和参数。主限相关 Rust 回归 111 项通过 `.data/direction-bounds-options-primary-regression.log`。

### 主限表筛选、坐标透镜与极点列（2026-10-30）

- 按 v3.12 表头补齐迫星／应星多选及日期筛选；同列选项取并集、不同列取交集。实际双端杭州盘浏览器比较未筛选 680 条、迫星 242 条、叠加应星 18 条、年份 1 条、空结果，以及重置和再次提交，当前页日期与总数一致。原版重置仅清空草稿，须再搜索／确定或关闭星体菜单后应用；本端同样区分。320px 视口筛选菜单未越界。脚本 `scripts/audit/direction-primary-table-v312.mjs`、结果 `.data/direction-primary-table-v312-browser5.log`。
- 表格悬停 0.35 秒后按已应用命盘与主限参数取原生 `pd_sky_geometry` 点表，按实际行 ID 展示迫星、应星及零黄纬投影；盘或设置改变时拒绝旧响应。固定杭州盘两端真实网页的首行六组黄赤坐标文本一致；换盘迟到、缺失点、失败重试有 UI 回归。见 `scripts/audit/direction-primary-lens-v312.mjs`、`.data/direction-primary-lens-v312-browser.log`。
- 极点列不再恒显示占位符：按需调用原生 `pd_poles`，按应星 ID 联接并保留原版两位格式。17 组原版 Python 请求及完整响应固定于 `rust/horosa-western/test-data/pd-poles-v312-oracle.json`，覆盖五种投影、黄道／世俗、南半球、恒星黄道、极圈、旧方法及恒星／阿拉伯点／产前朔望／宫始点扩展；逐个数值在 0.00011° 内一致，旧方法定局回退差异已修复。桌面命令和网页服务分派测试通过；实际双端网页杭州盘前 50 行应期和极点显示逐行一致，见 `scripts/audit/direction-primary-poles-v312.mjs`、`.data/direction-poles-v312-browser.log`。
- 上述变更相关 11 个前端测试文件共 101 项通过 `.data/direction-poles-regression.log`，类型检查通过 `.data/direction-poles-typecheck.log`。浏览器与原生数值对照仍是有限命盘和参数，不证明主限或整个星运模块全部组合、设备与最终打包均已完成。

### 主限表分页与手机栏（2026-10-30）

- 修复多页末尾页码重复、首页和末页不能直接到达，以及切换每页条数总是回到第一页的问题。桌面按星阙显示首尾页和前／后跳五页；更改条数时保留当前页，超过新页数时收敛至末页。
- 固定 1990 杭州盘、680 条真实结果，两端网页依次操作 20／50／100／200 条每页、首末页、前后跳五页、保留／收敛当前页及年份筛选；11 个阶段的页码、总数和当页全部日期一致，记录 `scripts/audit/direction-primary-pagination-v312.mjs`、`.data/direction-primary-pagination-browser4.log` 与 `.artifacts/direction-sky/table-pagination/report.json`。这是单盘浏览器样本，不能代表所有主限选项组合。
- 320 像素中间页的分页选择器曾被较长页码挤出栏外，调整宽度后在 320／390／768／1000 像素检查分页栏及其子控件边界；320／390 像素实际点击前后页并检查页码，见同一日志及截图。相关 5 文件 13 项通过 `.data/direction-primary-pagination-regression2.log`，TypeScript 检查通过 `.data/direction-primary-pagination-typecheck.log`。首次并行运行透镜测试有一次等待超时，单独重跑及整组重跑通过，原因未确定。

### 主限表显示列与影响期输入（2026-10-30）

- 固定杭州盘的两端真实网页逐项切换顺逆、年龄、影响期和极点列，比较列标题及前 50 行；影响期依次输入 0.25、0.5、1、2.5、7.5、10 年和越界／空值后，表中区间与失焦结果一致。真实键盘测试发现本端逐字输入 `0.5` 时会被过早重置；已改为保留输入过程，仅对有效值即时更新、失焦时按参考范围收敛。证据 `scripts/audit/direction-primary-columns-v312.mjs`、`.data/direction-primary-columns-v312-keyboard.log` 与 `.data/direction-primary-columns-v312-popover-final.log`。该比较仅覆盖一张命盘及所列数值。
- 桌面“列”设置从居中遮罩改为按钮旁的紧凑浮层，支持再次点击、点击外部与 Escape 关闭；手机保留可触摸弹窗。1440 像素双端实测浮层右缘均与按钮右缘对齐、下移约 19px，宽度 204／205px、高度约 211／206px；1000 像素下未越界，320／390 像素下实际输入并保存 0.5 年，截图和逐项结果见 `.artifacts/direction-sky/table-columns/`。整页外壳、配色及浮层细节仍有差异，并非像素完全一致。
- 包含分页、列设置、筛选、透镜、极点与手机参数的 7 个前端文件共 23 项通过 `.data/direction-primary-columns-popover-regression.log`；完整星运各技法和所有参数组合仍在核验。

### 主限参数草稿与扩展浮层（2026-10-30）

- 双端实际修改年数和顺逆后，参考网页保留上次计算的表并显示“重新计算”；还原原参数时恢复不可点击的“已同步”。本端改为比较草稿与真正应用的配置，保留表格并在未同步时禁用事件联动；重算失败不再把空表标为同步，计算期间再次编辑会丢弃迟到响应。固定杭州盘 100→120→100 年和顺逆开关往返，重算前两端均保留 680 条，重算 120 年后均为 752 条，各阶段第一页 50 个日期、按钮状态一致，见 `scripts/audit/direction-primary-draft-behavior.mjs` 与 `.data/direction-primary-draft-final.log`。320／390 像素保留卡片、显示待同步提示并禁用旧事件操作；重算失败、竞争与恢复另有组件回归，不能由此推断所有参数组合。
- 桌面扩展设置改为按钮附近的三栏浮层，手机保留弹窗。1440 像素参考／本端面板均为 504px 宽、高约 255px，与按钮间距均约 19px；1000 像素未越界，320／390 像素可实际勾选、关闭、还原且没有页面横向溢出，见 `scripts/audit/direction-primary-extension-popover.mjs`、`.data/direction-primary-extension-options-final.log` 和 `.artifacts/direction-sky/table-extension/`。整页外壳、配色和字体仍有差异。
- 真实参考网页的应星／迫星两组回调未绑定组件实例，逐个点击 10 项和两组全选均产生读取 `setState` 的异常；本端逐项勾选及全选／清空可用，保留这一可用行为，不复刻参考页的失效。原版数据结果仍以此前 Python 源实运行对照为准。参考网页可操作的映点、界、平行及急动逐项切换并还原，标签、勾选、徽标和同步状态相符；修正世俗急动切回黄道时仍被计数和下发的问题，切回世俗时恢复草稿选择。完整世俗组合经桌面新浮层重算后，年表与天球仍与原版源结果一致，见 `.data/direction-mundane-core-ui-popover.log`。这些对照只覆盖所测命盘和状态，不代表全部扩展组合已验收。
- 主限相关 12 文件共 113 项通过 `.data/direction-primary-extension-regression.log`；修改后完整 TypeScript 检查通过 `.data/direction-primary-extension-typecheck.log`。

### 黄道星释更新期间的期表（2026-10-30）

- 修复同一出生资料更换基点或盘制时清空期表的问题：新请求在途时保留上一份表并提示“正在更新”，失败后保留旧表和重试入口；出生时间或地点变化时立即隐藏上次命盘的表，过期请求不会覆盖当前结果。浅取成功后先整体替换，再取四级结果。旧表尚未属于新基点时，不会通过面板刷新事件把它重新写为新基点快照。
- 1990 杭州盘在双端真实网页阻塞基点请求：切换福点至牡羊期间两端均保留先前 6 行，释放请求后两端新 6 行日期相同，见 `scripts/audit/direction-zr-loading.mjs`、`.data/direction-zr-loading-mobile.log` 与 `.artifacts/direction-zr/loading/`。本端另在 320／390 像素实际触摸切换并检查旧表、更新提示及页面边界；组件回归覆盖同盘失败、重试、地点改变、迟到响应和快照不误标。该网页对照仅覆盖上述命盘及基点，不代表所有选项或桌面壳完成。
- 黄道星释及关联快照、命盘参数共 4 文件 63 项通过 `.data/direction-zr-loading-regression.log`。

### 黄道星释 AI 结果挂载（2026-10-30）

- 修复 AI 目录的黄道释放条目虽然生成快照却未注入的问题；按真实来源签名核对当前盘，旧版无来源记录或其他命盘快照显示未成盘。更换基点期间旧快照保留在存储中但标记失效，不参与常规快照列表和 AI 挂载，成功取得新结果后自动恢复；AI 页面监听快照变化更新就绪状态与预览。双盘时仍按来源签名区分本人和对方。
- 星运工作台自行重排的基准盘现在可在直接进入 AI 时传入上下文，换档案／重排期间不会交付旧盘；从其他页面进入 AI 时沿用该页面原有命盘，浏览器返回先前 AI 页面恢复当时的来源。修复前实际网页虽已算出期表，AI 仍显示未成盘，见 `.data/direction-zr-ai-browser.log`；修复后固定杭州盘，先选牡羊，再实际操作全部四种 AI 输出范围及 L1 第 2／L2 第 3／L3 第 4 项，逐项核对快照内容，随后从星运进入 AI，预览包含最后一份完整快照，见 `scripts/audit/direction-zr-ai-browser.mjs`、`.data/direction-zr-ai-browser-scope.log`。该实测仅为一张命盘，其他来源、设备、直接导出通道与桌面壳仍需验证。
- 本轮 AI 关联 9 文件 80 项通过 `.data/direction-zr-ai-regression.log`；工作台基准盘及换档回归 4 文件 18 项通过 `.data/direction-ai-chart-handoff-green.log`，最后补充的状态和交互测试 3 文件 8 项通过 `.data/direction-zr-ai-final-focused.log`。首次构建在系统临时目录清理 esbuild 文件时报访问拒绝（`.data/direction-zr-ai-build.log`），隔离临时目录构建结果另行记录。

### 法达星限 AI 实算周期（2026-10-30）

- AI 技法选择的法达星限过去仅注入一段方法介绍，实际九组主限及子限并未挂载。现改用法达页面保存的真实快照，必须与当前命盘来源一致；缺失时标记未成盘，不把介绍当作计算结果。切换出生地点即使儒略日和昼夜相同，也按新盘重新请求，旧结果立即隐藏，失败和迟到请求不能把旧周期写入新盘快照。
- 固定 1990 杭州盘，本端实际打开九组法达周期后进入 AI，选择法达可见“已就绪”，AI 预览包含刚算出的完整法达快照；修复前缺少该正文，见 `scripts/audit/direction-firdaria-ai-browser.mjs`、`.data/direction-firdaria-ai-red.log`、`.data/direction-firdaria-ai-green.log`。这是单盘本端网页验证，尚需更多命盘及桌面壳。换地点、失败和迟到响应等 5 文件共 20 项通过 `.data/direction-firdaria-ai-regression.log`；首次并行执行释义提示测试有一次焦点等待失败，单独及整组重跑均通过，原因未确定。

### 小限与日月返照的 AI 实算结果（2026-10-30）

- 修复小限和太阳返照在 AI 中只显示方法说明或未挂载结果的问题。小限、太阳返照和月亮返照的快照均需与当前本命来源一致；来源不明、不同命盘及新计算未完成或失败时不供 AI 使用。旧返照盘在页面可保留查看，但只有当前请求完成后才重新生成可用快照。换盘、请求迟到、失败及重试由组件回归覆盖。
- 小限的年／月／日与五个起点共 15 组均检查了生成的快照及来源；本端实际网页打开小限后进入 AI，选择年限法显示已就绪且预览包含完整快照，脚本 `scripts/audit/direction-profection-ai-browser.mjs`、结果 `.artifacts/direction-profection-ai/report.json`。相关四个测试文件 37 项通过；这是单盘验证，不代表所有星运技法的快照均已绑定来源。
- 日月返照原先快照未传入真实的返照对本命相位；现使用返照接口完整结果，并携带实际容许度。固定杭州盘的本端网页，太阳返照逐项切换两种流派与两种落宫投影，四组页面与快照相位数分别为 48／48、48／48、50／50、50／50；月返为 36／36。两者进入 AI 后预览均包含最后的完整快照，见 `scripts/audit/direction-return-ai-browser.mjs`、`.artifacts/direction-return-ai/{solar,lunar}/report.json`。这是本端单盘检查，非参考端逐项操作对照；相关四个测试文件 90 项通过。
- 黄道星释、法达、AI 交接及快照仓库关联五个测试文件共 18 项通过。小限／返照修改后的 `tsc --noEmit` 和隔离临时目录下的 Vite 生产构建均退出 0，产物位于 `.data/direction-ai-20261030-build`；构建仍提示资源包较大和静态／动态混合导入，后续星历修改需另行构建。该构建不代表桌面壳或全部星运选项已验收。

### 星历开关与技法往返状态（2026-10-30）

- 固定 1990 杭州本命、2026-10-29 至 2026-11-08，参考端和本端实际依次开启、关闭、重新开启“行运触发本命”，四个页签全部表格逐格一致；开启为事件 5／0／1／0 行、触发 38 行、每日 11 行、升落三表 10／10／5 行，关闭时触发为 0 行，其他表不变。
- 双端关闭后从星历切到回归轴再返回，发现本端日期区间被重置而参考端保留；本端现保留本次工作台的日期区间与星历子页签，并沿用已保存的行运开关。返回时两端均保留 2026-10-29 至 2026-11-08、关闭状态及“升落现象”页签。相关组件回归覆盖 1440／390 像素和切换到会重建主内容区的行星弧。
- 320／390 像素在本端实际触摸切换开关、离开并返回，区间和开关保持，页面宽度与视口相同；`scripts/audit/direction-ephemeris-toggle-v312.mjs`、`.artifacts/direction-ephemeris/toggle-v312/report.json` 及同目录截图记录了上述过程。对照仅覆盖该盘、区间和开关，不代表星历所有时间口径及其他技法完成。

### 星历食时刻口径（2026-10-30）

- 星盘设置补齐“食甚时刻／精确朔望”，使用与参考相同的全局偏好，切换触发星历重算并保存；控件采用可键盘操作的原生单选和分段样式。食相表的食分等级改为参考的独立样式及间距。
- 固定杭州本命、关闭行运触发：2026-02-15 至 19 的日环食和 2026-03-01 至 05 的月全食，分别切换两种口径；两端真实网页的事件、行运触发、每日位置、升落现象四页表格逐格一致。日食两种时刻为 20:11:53／20:01:09，月食为 19:33:41／19:37:54；四组完整后端响应逐字段相同，见 `scripts/audit/direction-ephemeris-eclipse-{v312,backend}.mjs` 与 `.artifacts/direction-ephemeris/eclipse-v312/{browser,backend}.json`。
- 本端 320／390 像素实际触摸两种口径，月食时间、存储值和页面宽度正确；23 项星历／设置组件测试通过。桌面星盘设置抽屉的整体布局、颜色和其他选项仍与参考不同；上述仅覆盖一张本命和两个食相区间，不能推断全部星运技法已完成。
- 星历 AI 快照绑定实际命盘来源，改日期、食时口径、行运开关或命盘时先失效旧快照；计算失败及迟到响应不恢复旧值。手机附加月表不再发布覆盖事件星历的快照。真实本端浏览器切换精确朔望并进入 AI，月食 19:37:54 与当前快照全文进入预览、状态为已就绪，见 `scripts/audit/direction-ephemeris-ai-browser.mjs`、`.artifacts/direction-ephemeris/eclipse-ai/report.json`；换盘、失败和刷新失效由组件测试覆盖，非双端 AI 行为对照。关联 7 文件 39 项测试通过，独立 TypeScript 检查通过。
- 生产构建首次在系统临时目录清理 esbuild 文件时遇到 Windows 拒绝访问；改用项目内独立临时目录后 Vite 构建成功，输出 `.data/direction-eph-ai-build-retry-20261030`，仍有大资源包与混合导入提示。

### 太阳返照全局设置与落宫口径（2026-10-30）

- 星盘设置补齐“太阳返照法”和“返照落宫投影”，设置抽屉与返照面板的选择同步，并触发实际重算。命盘显式保存的设置优先于全局默认；本次修改在本命设置与星运之间共享，区分同生辰的不同存档，重排本命时携带本次修改。计算中的旧 AI 快照失效，完成后更新。
- 固定 1990 杭州命盘，双端实际网页依次切换精确／希腊式与黄道度／计入黄纬四种组合并切回默认，返照时间和完整接口结果在去除参考盘面附加的惰性索引、显示碰撞偏移及统一等价黄道模式表示后逐字段一致；记录 `scripts/audit/direction-return-global-v312.mjs`、`scripts/audit/direction-return-global-diff.mjs` 与 `.artifacts/direction-return-global/`。这仅验证一张命盘和该日期，不代表所有返照输入均已验收。
- 对照时发现原版计入黄纬后，单星落宫与宫位行星列表分别使用不同口径；本端现按参考实现保留各自口径，普通本命盘不受该返照专用设置影响。边界命盘先复现再修复，返照相关后端 11 项通过 `.data/return-ra-contract-regression.log`。
- 本端 320／390 像素实际触摸两项设置，结果、保存值和 AI 快照一致，触摸目标至少 44px 且页面未横向溢出；从星运进入 AI 再返回，两个设置仍保持，见 `.artifacts/direction-return-global/mobile.json`、`.artifacts/direction-return-global/navigation.json`。桌面整体外壳仍与参考不同；上述为有限视口和单盘检查。
- 设置、返照、快照及显示关联 6 文件 93 项通过 `.data/direction-return-session-regression.log`；重排参数与设置会话 2 文件 14 项通过 `.data/direction-return-recalculate-green.log`。最新 TypeScript 检查和隔离临时目录的 Vite 生产构建均退出 0，日志 `.data/direction-return-recalculate-tsc.log`、`.data/direction-return-session-build.log`；构建仍有大型资源包提示。

### 日月返照的技法往返和日期控件（2026-10-30）

- 在同一本命下切换离开并返回太阳或月亮返照，保留各自的盘面页签、容许度、地点和步长；目标年份回到当年。固定杭州盘，两端均在设置东京坐标、3 度容许度和对比盘后切换技法再回来，数据和视图保持且年份从 2031／2032 重置为 2026；证据 `scripts/audit/direction-return-tab-persistence.mjs`、`.data/direction-return-tabs-touch-controls-final.log` 和 `.artifacts/direction-return-tabs/report.json`。320／390 像素实际触摸往返保持参数和原命盘视图，输入年份后触摸“确定”得到新结果，相关控件至少 44×44 像素且页面无横向溢出；截图同目录 `mobile-controls-320.png`、`mobile-controls-390.png`。此前的换盘隔离假设已由文末真实双端重排实测修正。
- 展开参考端步长下拉后确认太阳返照只提供“年”，月亮返照提供“年、月”；本端移除额外的日、小时和四分钟步长，月亮选“年”后切换技法返回仍保留。参考页面默认显示太阳的纪元／年份和月亮的纪元／年份／月份，不显示日期和时分秒；本端把额外精确输入收进“直接输入日期和时间”，增加参考端的“确定”按钮。参考与本端的整体桌面布局仍未完全相同。
- 固定同一杭州盘，两端均实际点击加、减按钮：太阳按年前后得到 2028-01-01 17:21:14、2027-01-01 11:37:37；月亮按年前后得到 2027-01-11 16:10:54、2026-01-21 12:34:57，按月前后得到 2026-02-17 19:56:44、2026-01-21 12:34:57。未失焦输入 2031 年并确认、应用 3 度容许度后，太阳和月亮的两端返照时刻分别一致为 2032-01-01 16:41:55、2031-01-25 06:30:46；这是固定盘有限样本，见 `scripts/audit/direction-return-step-options.mjs`、`.data/direction-return-controls-browser-final.log` 和 `.artifacts/direction-return-tabs/step-options.json`。
- 返照视图、地点、设置会话及快照关联 8 文件 104 项通过 `.data/direction-return-tabs-regression.log`；日期控件修改后的 4 文件 82 项通过 `.data/direction-return-controls-regression.log`，独立类型检查退出 0。首次生产构建因 Windows 公共临时目录的 esbuild 文件拒绝访问失败，日志 `.data/direction-return-controls-build.log`；改用独立临时目录后构建成功 `.data/direction-return-controls-build-isolated.log`，仍有大型资源包提示。双端多页面并发启动时曾在参考页面加载阶段超时；单页诊断确认参考页面可加载后改为串行复测，结果如上。

### 返照重排本命（2026-10-30）

- 参考端在本命重排后保留各自的盘面视图、相位容许度、返照地点和步长，目标日期重置到本命时区的当年出生月日时刻，返照时区重置为新本命时区；本端原先按命盘隔离并丢弃已选项目，现已修正。换盘时先使旧结果和快照失效，等新来源和目标日期一致再请求；同一面板未卸载时也遵循此规则。
- 固定杭州盘，在太阳及月亮返照分别设东京、3 度、对比盘及 2031 年，然后重排恒星黄道、更换出生年份、再同时更换出生地和时区。两端四个阶段的目标年份、视图、容许度、实际坐标、时区和返照时刻一致，见 `scripts/audit/direction-return-rebase.mjs`、`.artifacts/direction-return-rebase/{solar,lunar}.json`。此为固定命盘的有限对照，不代表全部返照选项或多命盘已完成验收。
- 本端 320／390 像素实际触摸进入工具并重排出生日期，保留东京、3 度和对比盘，结果重新计算且页面无横向溢出；工具按钮调整为至少 44 像素高，见 `.data/direction-return-rebase-{solar-mobile3,lunar-mobile}.log` 和同目录截图。脚本首次在抽屉动画结束前点击导致超时，增加可见性等待后通过；参考端加载也曾偶发超时，单页检查后复测。
- 返照页面与状态两文件 75 项通过 `.data/direction-return-rebase-green.log`；补充 AI 来源、设置和换盘关联四文件 31 项通过 `.data/direction-return-rebase-regression-final.log`，最新 `tsc --noEmit` 退出 0（`.data/direction-return-rebase-tsc-final.log`）。第一次两文件并行测试中一项无关后天宫标注断言偶发失败，完整重跑通过，原因未确定。此次 CSS 的视觉效果仅在上述两个视口验证，桌面壳尚未实测。

### 流年法及本命快照（2026-10-30）

- 新建流年面板，接入指定时间和地点的天象盘、原命盘与对比盘、相位分组、内外圈切换、年／月／日／小时／四分钟步进及时区、容许度和经纬度编辑。地点及容许度按参考行为暂存并提交；切换技法或重排本命时保留可复用的视图和设置，并避免迟到请求及失效结果冒充当前盘。
- 网页与桌面命令分派统一到原生流年契约；修复方向格式和十进制出生坐标的归一、恒星黄道与岁差设置传递。最后 21 组参考／本端直接请求的完整响应逐字段一致，包含全部界面容许度及 -1、地点、时区、日期、宫制、恒星黄道和另一张闰日南半球目标盘，见 `.data/direction-givenyear-backend-post-fractional.log`、`.artifacts/direction-givenyear/backend-matrix.json`。桌面命令函数测试通过 `.data/direction-givenyear-tauri-green.log`；这不代表已启动桌面壳验收。
- 固定杭州盘，两端实际网页依次核对初始、改地点与容许度、四分钟步进、换时区、内外圈和单盘、技法往返、重排出生资料及月底步进；日期、位置、视图、设置和完整相位数据一致。320／390 像素实际触摸四分钟步进后结果更新且页面不横向溢出，见 `scripts/audit/direction-givenyear-browser.mjs`、`.data/direction-givenyear-browser-final.log`。这是有限状态与视口的对照，桌面整体外壳及全部选项的视觉一致性仍待核验。
- AI 快照透传本命计算结果中的虚点、接纳、互容、围攻和纬照，并以实算坐标生成快照。杭州盘与南半球小数坐标盘分别在默认、改地点及容许度、五种步长共七个阶段，与参考端快照全文逐行一致；本端实际打开 AI 后挂载当前快照，见 `scripts/audit/direction-givenyear-ai-browser.mjs`、`.artifacts/direction-givenyear/{ai,ai-fractional}/report.json`。南半球坐标实算修复前出现约 0.006° 误差；验证脚本曾错误地保留南纬和非零分数后等待北纬整度、又遇到参考端分钟选择的虚拟滚动，修正预期后通过 `.data/direction-givenyear-ai-fractional-final.log`。
- 流年及返照关联 4 文件 83 项通过 `.data/direction-givenyear-regression-final.log`；小数坐标及来源相关 3 文件 13 项通过 `.data/direction-givenyear-fractional-green.log`；共用快照适配层的 8 文件 44 项通过 `.data/direction-natal-adapter-regression.log`。推运后端 18 项通过、1 项诊断测试忽略 `.data/direction-givenyear-shared-predictive-regression.log`，最新独立 TypeScript 检查退出 0 `.data/direction-givenyear-typecheck-after-fractional.log`。上述结果不证明所有命盘、选项交叉、桌面壳或整个星运模块已完成。

### Balbillus 3.13 同步（2026-10-30）

- 以实际安装的 3.13 `utils/balbillus.js` 为来源，更新序数度和日／月／火主限基数、六种年制及一轮／循环／填满三种子限铺法；四项设置持久化，页面和 AI 快照共用同一引擎。旧版独立计算入口也转至这一来源，保留来源哈希和生成脚本。
- 原版源码、真实 Moment 和本端日期适配之间的 128 组固定样本覆盖六年制、两种距离、三种铺法、七个起始星，以及闰日、历法改革前和公元前年份；比较主限、前三主限的子限及一组更深子限，快照另有完整共享助手和冻结时钟的对照。相关四文件 47 项测试通过；这些样本并非所有选项的笛卡尔积或所有命盘。
- 在 1280 × 720 浏览器、1990-01-01 12:00、+08:00、东经 120／北纬 30 的同一合成命盘上，两端默认主限和首主限七段子限日期、时长一致；循环铺法土星主限的 20 段、填满铺法水星主限的七段也逐行一致。桌面卡片和树形列表按照参考端实际位置调整；整体外壳仍存在差异，未据此认定整页像素一致。
- 本端真实页面在 320 × 800 展开至第五层、在 390 × 844 切换填满并展开，均无文档或行横向溢出；四个选择框和展开按钮均为 44 像素高，展开按钮宽 44 像素。未在真实手机或桌面应用壳内复测；其余选项的双端逐值操作及其他出生盘仍待验收。

### 129 年系统 3.13 同步（2026-10-30）

- 使用实际安装的 3.13 `utils/yearSystem129.js` 作为算法来源：页面改为本地计算的主限／子限树，支持区分昼夜光体及七颗起始星、黄道／迦勒底顺序、六种年制和三种子限铺法，四项设置持久化。页面、旧入口和 AI 快照使用同一计算来源；来源哈希及可复跑脚本保存在 `scripts/ai-oracle/{port,gen}-yearsystem129-v313.mjs` 和测试样本中。
- 原版源码和 Moment 实际运行产生 129 组参考结果：三个出生样本分别覆盖闰日、历法改革前夜盘和公元前年份；以太阳起运覆盖六种年制、两种顺序和三种铺法的组合，再分别覆盖其余起始选项。逐项比较完整主限、子限、日期和选项说明；另以固定时钟比较完整 AI 快照。上述不是所有参数与所有命盘的笛卡尔积。
- 合成 1990-01-01 12:00、+08:00、东经 120／北纬 30 命盘上，参考端与本端默认主限及首段七个子限的日期和时长一致；月亮起运、迦勒底序、360 日年制、比例法组合的主限与展开的子限也逐行一致。320 × 800 和 390 × 844 本端浏览器可展开、收起和切换铺法，文档与运期行无横向溢出；控件及展开按钮为 44 像素高。未在真实手机或桌面应用壳内验证，也未逐值在双端网页操作全部选项。
- 129 年系统和 Balbillus 快照绑定本命来源；无来源、其他命盘及失效快照不再挂载。两者在本端真实网页计算后进入 AI 均显示已就绪，发送前实际系统提示词分别包含该盘的完整运期表及当前主／子限；换盘及失效行为有组件测试。关联 12 个前端测试文件共 101 项通过，`tsc --noEmit` 退出 0；这些测试与单盘网页核验不证明整个星运模块已完成。

### 月相推运 3.13 同步（2026-10-30）

- 页面和 AI 共用新版逐日星历计算：用出生后第 N 天的真实日月黄经差，二分求各相边界；出生时刻或时区无法解析时明确显示平均速率回退。使用与 3.13 相同的 `astronomy-engine` 版本并保留民用历和出生地时区处理。
- 执行安装的 3.13 源码生成 7 组对照，包含普通日期、闰日、历法改革前、公元前、分开日期时间、无效时区及缺出生时间，逐行检查相位、年龄、日期和 AI 快照；1990 样本的 24 个相位边界另与 Swiss Ephemeris 独立结果对照，相差均小于 0.002 年。此覆盖并非全部日期和时区。
- 同一张 1990-01-01 12:00、+08:00、东经 120／北纬 30 的合成盘在实际安装版 3.13 参考网页与本端网页的本命月相、当前日月差和全部 25 条时间轴显示一致；320 像素宽本端网页未发现横向溢出。该命盘在本端网页打开月相后进入 AI，发送前实际系统提示词包含完整时间轴和当前推运月相。来源校验使旧版无来源记录、其他命盘及失效结果不可挂载；换盘与缺数据有组件测试。关联 4 个前端测试文件共 53 项通过；未在真实手机或桌面壳复测。

### 年龄推进点 3.13 同步（2026-10-30）

- 按新版加入 Koch 宫／等速、完整相位／七星合相、回归年／恒星年及 72／100／120／144 岁，设置持久化并回显。表格显示日期与实际相位、左右侧及精确年龄；完整事件输入包含外行星、北交、福点与四轴，AI 快照按命盘来源绑定并在设置或命盘变化时失效重算。
- `scripts/ai-oracle/gen-agepoint-v313.py` 执行安装版 Python 和 Swiss Ephemeris：四张杭州、恒星黄道悉尼、历史日期及极区命盘各跑四项设置全部 32 种组合，共 128 组，逐字段比较年龄点、宫头、日期和事件。`gen-agepoint-snapshot-v313.mjs` 调用新版 JS 与真实共享助手生成四份完整快照，覆盖设置组合和历史日期，逐字比较。对照范围不代表全部命盘与历法边界。
- 独立新版 Rust 服务的真实网页：杭州盘默认 73 行；切换为等速、七星合相、恒星年、100 岁得到 101 行，回显和 AI 快照一致。与实际安装版 3.13 页面（构建 `7d09acb4`）比较默认设置的全部 73 行，日期、星座、宫位及事件逐格一致；曾误用旧目录的静态构建，已按安装版构建标识重新核验。320／390 像素本端网页文档无横向溢出，四个选择控件高 44 像素；表格在容器内横向滚动。见 `scripts/audit/direction-agepoint-v313-{browser,reference}.mjs` 和对应 `.artifacts`。未在实际手机、桌面壳或参考端网页逐一操作所有组合。
- 这批改动的 12 个前端测试文件共 98 项通过；年龄推进点的 Rust 128 组原版样本对照测试通过，`tsc --noEmit` 退出 0，隔离临时目录的 Vite 生产构建成功（仍有大资源包及混合导入提示）。测试和上述网页样本均不代表整个星运模块已完成。

### 多重回归 3.13 同步（2026-10-30）

- 以安装版 `astroextra_parts/cycles.py` 为来源，更新本命黄经、经度展开、留点及各次回归的精算；交点按本盘取平／真，恒星黄道随本盘岁差，未找到的回次明确标记而不编造日期。页面提供 11 个星体和 1、2、3、4、5、6、8、10、12 九档次数；AI 按参考端固定汇总土星、木星和月交各五回，并在换盘时使旧来源失效。嵌套设置会传给计算与快照，附加参数若改变已排盘的交点或黄道则阻止计算；刷新中等值命盘重新渲染不会中断刷新。界面沿用参考端“范围内未找到（星历范围外）”，算法本身并不区分扫描截止与星历报错，不能据该文案确认具体原因。
- `scripts/ai-oracle/gen-extrareturns-v313.py` 实际执行安装版 Python 和 Swiss Ephemeris，27 组逐字段对照包括 11 星体、全部九档次数、土星和水星逆行、平／真交点、恒星黄道、历史日期及冥王星远期 12 回；原生金标测试通过。`gen-extrareturns-snapshot-v313.mjs` 使用安装版组件和共享助手生成快照，普通、真交点及未找到回次的文字逐字比对通过。结果仅覆盖这些样本，未穷举全部命盘、黄道与星体组合。
- 1990-05-18 10:00、+08:00、东经 120°10′／北纬 30°15′ 同盘，安装版网页和新编译本端服务实际切换土星五回、月交五回／一回、太阳一回／十二回、水星十二回，显示的日期、时刻及逆行各次经过一致；三体快照正文也逐行一致。本端实际打开 AI 并挂载该命盘快照。320／390 像素浏览器检查包含水星逆行三过，文档与结果行无横向溢出，两个选择框高度 44 像素；未在真实手机或桌面壳检查。脚本与记录为 `scripts/audit/direction-extrareturns-v313-browser.mjs`、`.artifacts/direction-extrareturns-v313/report.json`。
- 初次参考网页加载卡在启动页，诊断发现静态服务连接队列满时部分脚本被拒绝；使用 `scripts/audit/serve-installed-reference.py` 扩大独立服务队列后完成比较。相关前端 13 文件共 161 项通过，原生推运回归 11 项及新版 27 样本金标通过；完整类型检查和隔离临时目录生产构建通过，构建仍提示大资源包。旧公共临时目录构建因 esbuild 文件拒绝访问失败，未计入成功结果。
- 后续复核发现等价岁差别名在多重回归中被误判为更换本命口径；现按原生别名映射比较，保留不同岁差的冲突拦截。该问题先由组件回归复现，修复后的多重回归与界推运 4 文件共 44 项通过，日志 `.data/extrareturns-alias-{red,green}.log`。

### 界推运 3.13 同步（2026-10-30）

- 同步新版 19 个发放点、3 种时间算法、3 种年长和 5 档年限；按真实本命星体计算分配星期及伙伴星期，支持昼夜界表，显示当前时期并持久化设置。AI 快照保存完整两表和当前时期，换盘、设置变更或计算失败时失效，成功后按来源重新绑定。特殊发放点宿命点、精神点和产前朔望点从本命资料独立推导，不直接采用可能口径不同的虚拟点。
- `scripts/ai-oracle/gen-distributions-v313.py` 从安装版 Python 冻结 157 组结果：两个命盘覆盖时间算法、年长与年限的全部组合，杭州、恒星黄道悉尼及历史命盘覆盖全部发放点，另有昼夜和自定义界表。原生结果对数值字段按 1e-8 容差、其他字段逐项对照；额外验证特殊发放点不受输入虚拟点替换影响。`gen-distributions-snapshot-v313.mjs` 基于安装版源码生成快照样本并逐字对照；前端 3 个测试文件 54 项、Rust 界推运回归 8 项通过。
- 同一 1990 杭州命盘在安装版网页（构建 `7d09acb4`）和新编译本端服务比较默认设置及月亮／斜升差／儒略年／60 年组合，两张表的行数、时长、日期及伙伴相位字段一致；当前时期突出显示，本端 AI 实际挂载该设置的完整快照。320／390 像素浏览器无页面横向溢出，四个选择框高度 44 像素，两表在各自容器内滚动；脚本和记录见 `scripts/audit/direction-distributions-v313-browser.mjs`、`.artifacts/direction-distributions-v313/report.json`。网页对照仅覆盖一盘及上述两组设置，未在实际手机或桌面壳复测。
- 本端实际网页依次选用 19 个发放点，每项均生成结果并更新 AI 快照；这不是 19 项的双端逐行比对。本命资料与返回盘日期、时间、坐标、宫制或恒星黄道冲突时拒绝混合计算，等值的坐标、时区和岁差别名可通过；冲突、默认设置及别名在组件回归中覆盖。共享本命核验按原生岁差别名映射比较，保留不同岁差的冲突检测。
- 加入来源核验及别名处理后的 4 个前端测试文件共 85 项通过，`.data/distributions-v313-alias-green.log`；对应新版 157 组后端样本和特殊发放点回归通过 `.data/distributions-v313-native-final.log`。完整类型检查和隔离临时目录的 Vite 生产构建通过，日志 `.data/distributions-v313-typecheck-final3.log`、`.data/distributions-v313-build3.log`，构建仍有大资源包提示。这些检查不能代替所有命盘及组合的验收。

### 主限法日期年长 3.13 同步（2026-10-30）

- 加入「实际天数」与「365 / 366」两档日期年长。主限表的扩展设置应用后，实际计算、同盘法盘、主限天球、所选事件及 AI 快照使用同一设置；旧数据缺省为实际天数。两档只改变年龄转日期的口径，周年日分别按参考端的出生当地日和世界时取值。
- 执行安装版 `SignAscTime` 生成普通时区跨日、闰日、历史日期及公元前四盘的正反转换样本；16 组完整事件表覆盖两盘、两档年长和相位、界行、释放、旧法四类，16 组法盘结果覆盖顺逆及两个目标日期。原生结果与这些参考样本一致，主限原生回归 114 项通过；这不是全部方法、时间钥匙及命盘组合的验收。
- 同一 1990-01-01 02:15、+08:00、东经 120／北纬 30 命盘，在安装版 3.13 网页（构建 `7d09acb4`）与新编译本端网页分别切换两档，首屏各 50 条日期逐项一致且切换后结果发生变化。本端法盘、天球请求及法盘 AI 快照均携带已应用选项；320／390 像素网页检查控件尺寸及页面无横向溢出。脚本与记录见 `scripts/audit/direction-primary-year-days-v313.mjs`、`.artifacts/direction-primary-year-days-v313/report.json`。未在实际手机或桌面壳复测。
- 主限设置、法盘、天球和 AI 相关 7 个前端文件共 80 项通过，TypeScript 检查退出 0，隔离输出目录的生产构建通过（仍有大资源包提示）。样本生成及核验见 `scripts/ai-oracle/gen-primary-year-days{,-integration}-v313.py`、`.data/primary-year-days-*-v313-first.log`、`.data/primary-year-days-native-regression.log`、`.data/primary-year-days-ui-regression.log`、`.data/primary-year-days-browser-third.log` 和 `.data/primary-year-days-build.log`。

### 主限法时间钥匙 3.13 同步（2026-10-30）

- 按安装版 3.13 更新 38 档时间钥匙，并保留本端旧存档的 Placidus 别名；主限表与日期法盘共用换算器。加入「逆向弧用出生前太阳」开关，适用真太阳弧、经典平黄赤交角太阳弧与 Van Dam；应用后的设置同步到表格、法盘、天球、事件及 AI 快照。旧持久化结果的同步版本更新，避免把旧结果当作新结果。
- 实际运行安装版生成三盘、39 个键与两档开关共 234 组正反换算样本，涵盖公元前、闰日、正负弧及自定义键；172 组日期法盘和 107 组完整主限表样本分别与原版对照。恒星黄道天球的日期另用 16 组、每组 25 条正弧与 25 条负弧，由安装版转换器处理既有事件弧后比对；此项仅验证日期换算，不验证新版世俗事件集合。样本及来源生成脚本见 `scripts/ai-oracle/gen-primary-timekeys{,-integration,-sky-dates}-v313.py` 和对应 Rust test-data。
- 同一杭州盘在安装版网页（构建 `7d09acb4`）与本端分别切换太阳逆向开关，首屏各 50 条日期一致；本端法盘、天球请求及法盘 AI 快照使用已应用设置，320／390 像素网页的开关可操作且无横向页面溢出。记录见 `scripts/audit/direction-primary-timekeys-v313.mjs`、`.artifacts/direction-primary-timekeys-v313/report.json`；未在真实手机或桌面壳复测。
- 时间钥匙对照本身不能证明世俗事件集合已对齐；该项中发现的核心方法差异随后按下节修复。Placidus 等其他世俗算法仍须独立移植和验证。
- 本阶段主限原生回归 116 项、时间钥匙独立测试 3 项、法盘对照 3 项和前端 35 项通过；TypeScript 检查退出 0，隔离临时目录的生产构建通过（仍提示大资源包）。首次使用系统临时目录构建因 esbuild 临时文件拒绝访问失败，未计入通过；日志为 `.data/primary-timekeys-{western-recheck,ephe-final,chart-final,ui-recheck,build-isolated}-v313.log`。

### 主限世俗 Ptolemy / Alcabitius 3.13 同步（2026-10-30）

- 按实际安装版 3.13 的世俗位置、相位和逆向规则补齐专用原生计算，表格与主限天球使用同一事件源，并同步天球点位和圈线。原版核心方法的表格白名单及映点、界、扩展显示规则也已补入；独立界行、释放框架与界限向运保留自己的事件集。
- 增加新版恒星迫星的合冲及左右相位编号解析，使表格、移动卡片、相位和方向筛选、时间轴及 AI 快照都能显示星名与相位；旧版两段式恒星快照仍可读取。已实现的世俗 Ptolemy / Alcabitius 不再在 AI 文案中误标为回退。
- 以安装版生成的 30 组完整主限表和 49 组回归样本进行对照，覆盖杭州、悉尼、恒星黄道、公元前、极区、坐标秒数、昼夜边界、顺逆、经典／改进、相位、时间钥匙、界、映点、平行、恒星与阿拉伯点等。按事件身份与重复次数核对弧度（误差小于 1e-7 度）和日期；天球样本另核对点位及有记录的采样圈线。主限相关 Rust 回归 123 项通过，样本与生成脚本见 `rust/horosa-western/test-data/primary-mundane-alcabitius*-v313.json` 和 `scripts/ai-oracle/gen-primary-mundane-alcabitius*-v313.py`。
- 同一张杭州盘在安装版网页（构建 `7d09acb4`）与本端网页逐页比较全部 616 条；在转换参考端专用字体后，顺逆、弧、年龄、迫星、应星和日期均一致。主限天球实际请求采用世俗参数；320／390 像素网页卡片与表格结果一致，页面无横向溢出，表格可独立横向滚动。复验见 `scripts/audit/direction-mundane-alcabitius-v313.mjs` 和 `.artifacts/direction-mundane-alcabitius-v313/report.json`；未在真实手机或桌面壳复测。
- 前端相关回归 59 项通过，TypeScript 检查退出 0；隔离输出目录的生产构建通过，仍提示大资源包。日志分别为 `.data/primary-mundane-star-final-v313.log`、`.data/primary-mundane-tsc-verified-v313.log` 和 `.data/primary-mundane-build-final-v313.log`。
- 以上仅证明所列样本和组合，不能推及所有出生时刻、扩展组合或其余世俗投影；Placidus 等新版世俗算法仍待核验。

### 主限世俗 Topocentric 3.13 同步（2026-10-31）

- 对齐新版世俗 Topocentric 的默认 12 点、平均交点、真位置、月球视差、忽略纬度、相位侧、顺逆及扩展点编号和虚点位置圈；主限天球使用同一事件及点位来源，选中事件法盘复用天球点池和位置圈，避免事件表与三维图采用不同坐标。
- 运行安装版生成 23 组完整事件样本，覆盖杭州、悉尼、恒星黄道、公元前、未来、顺逆、经典／改进、相位、时间钥匙、界、映点、平行、恒星和阿拉伯点等；6 组另逐点逐圈核对天球，3 组核对选中事件法盘使用的参考天球点位及圈线。逐项比较事件身份、次数、弧度（误差小于 1e-7 度）和日期；点坐标误差小于 1e-7 度，圈线采样小于 1e-5 度。两个旧版世俗回归样本依照原请求从 3.13 重新采集。主限相关 Rust 回归 148 项通过，见 `.data/primary-topocentric-full-final-v313.log`；生成脚本和样本分别为 `scripts/ai-oracle/gen-primary-mundane-topocentric-v313.py`、`gen-primary-topocentric-prior-cases-v313.py` 及对应 `rust/horosa-western/test-data/primary-*topocentric*-v313.json`。
- 同一张杭州盘在安装版网页（构建 `7d09acb4`）和本端逐页比较全部 736 条，在转换参考端专用字体后，顺逆、弧、年龄、迫星、应星及日期一致。本端选中真实事件后，事件法盘与天球请求均携带 Topocentric 世俗设置；AI 实际挂载包含 736 条事件的当前快照。320／390 像素网页卡片和表格首屏一致，无页面横向溢出，表格可独立滚动。脚本与结果见 `scripts/audit/direction-mundane-topocentric-v313.mjs` 和 `.artifacts/direction-mundane-topocentric-v313/report.json`；未在真实手机或桌面壳复测。
- 这些检查仅覆盖所列命盘与选项组合，其他世俗算法及全部组合仍需继续移植和核验。

### 主限世俗 Placidus 3.13 同步（2026-10-31）

- 按安装版的世俗半弧比例实现 Placidus 事件弧、经典与改进几何、相位和逆向，并接入原版追加的世俗／急动平行事件。表格、主限天球和选中事件法盘使用对应的新版点位与位置圈；平行事件没有独立天球点时明确标记，按真实点池核验行星、恒星和宫始点，不把未知星体或普通本命点伪装成平行事件。
- 安装版 Python 和 Swiss Ephemeris 生成 33 组完整事件表，覆盖杭州、悉尼、恒星黄道、公元前与未来、顺逆、经典／改进、左右相位、纬度选项、真位置、月球视差、时间钥匙、映点、界、恒星、阿拉伯点、宫始点及平行事件等；9 组还检查完整天球点位和采样圈线，3 组选中事件另核对法盘来源。新增恒星和宫始点平行事件的选中及不存在星体的拒绝测试。按事件身份和重复次数比较弧度（误差小于 1e-7 度）与日期，点位小于 1e-7 度、圈线采样小于 1e-5 度。
- 旧版回归的 18 个原请求由安装版 3.13 重新采集，涵盖北京、南半球及恒星黄道不同时间钥匙；其 15 组天球样本逐行检查新版事件与日期，其中 1 组还检查点位和圈线。原有 16 组各 50 条旧弧的 3.13 日期转换测试保留为独立换算检查，不再将旧几何事件集误作新版结果。样本及生成脚本见 `rust/horosa-western/test-data/primary-{mundane-placidus,placidus-prior-cases}-v313.json` 和 `scripts/ai-oracle/gen-primary-{mundane-placidus,placidus-prior-cases}-v313.py`。
- 同一张杭州盘在安装版网页（构建 `7d09acb4`）与本端最新 Rust 服务逐页比较全部 564 条，转换参考端专用字体后，顺逆、弧、年龄、迫星、应星和日期一致；本端选中事件后的法盘及天球请求携带同一投影、宫制和世俗设置，AI 实际挂载包含 564 条事件的当前快照。320／390 像素网页卡片与表格首屏一致且页面无横向溢出，表格可独立滚动。复验脚本与记录为 `scripts/audit/direction-mundane-placidus-v313.mjs` 和 `.artifacts/direction-mundane-placidus-v313/report.json`；未在真实手机或桌面壳复测。
- 主限相关 Rust 全回归 184 项通过；增加宫始点平行样本后，Placidus 相关 36 项通过。日志为 `.data/primary-placidus-full-second-v313.log`、`.data/primary-placidus-cusps-final-v313.log` 和 `.data/primary-placidus-browser-final-v313.log`。这些结果仅覆盖上述样本和组合；其他世俗投影及全部命盘组合仍需继续移植和核验。

### 主限世俗 Regiomontanus / Campanus 3.13 同步（2026-10-31）

- 按安装版 3.13 的位置圈实现两种世俗事件弧、经典／改进、顺逆、子午／地平平行和急动平行，复用源端的星体、映点、界、恒星、阿拉伯点和宫始点名册及时间钥匙。主限表、天球和选中事件使用对应点池；旧方法与投影混用时沿参考天球的固定黄赤交角和采样圈，平行条件没有独立点时不伪造标记。同步版本升级，旧主限表需重新计算。
- 执行安装版 Python 和 Swiss Ephemeris 生成 66 组完整事件表，共 13,431 条；覆盖杭州、悉尼、恒星黄道、公元前、未来、坐标秒数、经典／改进、相位侧、顺逆、纬度与真位置、月球视差、平行、恒星、界、阿拉伯点、宫始点、长年限、时间钥匙和旧方法混用。按事件身份、重复次数比较弧度（误差小于 1e-7 度）和日期，24 组逐点核对天球坐标及圈类型，含采样圈的混用样本逐点比较（1e-5 度容差）；8 组选中事件核对标记及相应采样圈。恒星平行条件及伪造体拒绝另有检查。
- 旧版三个回归分支的北京、南半球和世俗平行等共六个原请求由安装版 3.13 重新采集并逐行比较。主限相关完整 Rust 回归 253 项通过；随后补充旧方法混用采样圈、恒星平行和所选点坐标校验后，两种位置圈专项 69 项及事件盘 15 项通过。生成脚本与数据见 `scripts/ai-oracle/gen-primary-{mundane-position-circle,position-circle-prior-cases}-v313.py` 和对应 `rust/horosa-western/test-data/primary-*position-circle*-v313.json`。
- 同一张杭州盘在安装版网页（构建 `7d09acb4`）与本端网页逐页比较 Regiomontanus 551 条、Campanus 555 条；转换参考端专用字体后，顺逆、弧、年龄、迫星、应星和日期一致。本端选择事件后法盘与天球请求携带同一投影和盘面宫制，AI 实际挂载对应全部事件。320／390 像素网页卡片与表格首屏一致、页面无横向溢出，表格可独立滚动。脚本及记录 `scripts/audit/direction-mundane-position-circle-v313.mjs`、`.artifacts/direction-mundane-{regiomontanus,campanus}-v313/report.json`；未在真实手机或桌面壳复测。
- 旧缓存回收先复现再修复，主限法盘日期组件 21 项通过，TypeScript 检查通过。结果仅覆盖所列命盘与选项，并不证明所有输入或其他世俗投影已完成。

### 主限世俗 Meridian / Equal 时圈 3.13 同步（2026-10-31）

- 按安装版 3.13 增加子午和等时圈的世俗事件弧、顺逆及新旧口径，并让年表、天球和选中事件使用同一真实点池。AI 快照现正确标注这两种已实现方法，不再误写为核内回退。
- 安装版生成 62 组完整事件表，共 10,233 条，涵盖杭州、悉尼、恒星黄道、公元前、未来、坐标秒数、顺逆、左右相位、经典／改进、纬度选项、真位置、月球视差、映点、界、平行、恒星、阿拉伯点、宫始点、时间钥匙和长年限。18 组另核对天球点位及圈类型，六组选中事件核对点位；专门的 64 项 Rust 测试顺序运行通过。样本及生成脚本为 `rust/horosa-western/test-data/primary-mundane-hour-v313.json`、`scripts/ai-oracle/gen-primary-mundane-hour-v313.py`。
- 同一张杭州盘在安装版 3.13 网页（构建 `7d09acb4`）与新编译本端服务逐页比较 Meridian 611 条、Equal 时圈 616 条；转换参考端专用字体后，顺逆、弧、年龄、迫星、应星及日期一致。事件法盘及天球请求携带同一方向和宫制，AI 实际挂载完整表且方法标签正确。320／390 像素网页无横向溢出，表格可独立滚动。复验脚本为 `scripts/audit/direction-mundane-position-circle-v313.mjs`，记录在 `.artifacts/direction-mundane-{meridian,equal_hour_circle}-v313/report.json`；未在真实手机或桌面壳复测。
- 测试仅覆盖上述样本与组合。此前完整西洋库并行运行出现大量星历资源错误，未通过；不能以本专项通过代替全库通过，其他世俗投影及全部选项仍待继续核验。

### 主限世俗 Porphyry / Equal 等宫 3.13 同步（2026-10-31）

- Ptolemy 投影下的 Porphyry、黄道等宫现按安装版 3.13 分别计算世俗事件弧，支持顺逆及经典／改进；事件盘和天球使用相同来源点池。AI 快照不再将这两种已实现方法误写为核内回退。
- 安装版生成 62 组事件表，共 9,699 条，覆盖杭州、悉尼、恒星黄道、公元前、未来、坐标秒数、方向、相位侧、经典／改进、纬度及真位置、月球视差、映点、界、平行、恒星、阿拉伯点、宫始点、时钥与长年限。按事件身份和重复次数核对弧度（误差小于 1e-7 度）及日期；18 组核对天球点和圈类型，六组选中事件核对点位。样本与生成器为 `rust/horosa-western/test-data/primary-mundane-ecliptic-v313.json`、`scripts/ai-oracle/gen-primary-mundane-ecliptic-v313.py`。
- 同一杭州盘在安装版 3.13 网页（构建 `7d09acb4`）与新编译本端服务逐页比较 Porphyry 564 条、Equal 等宫 562 条，转换参考端专用字体后，顺逆、弧、年龄、迫星、应星和日期一致。事件法盘与天球请求使用选定方向和宫制，AI 挂载完整表；320／390 像素页面无横向溢出，表格可独立滚动。复验脚本 `scripts/audit/direction-mundane-position-circle-v313.mjs`，记录 `.artifacts/direction-mundane-{porphyry,equal}-v313/report.json`；未在真实手机或桌面壳复测。
- 主限世俗相关 Rust 回归在资源修复后顺序运行 277 项通过（`.data/primary-mundane-ecliptic-regression-after-close.log`）。之前同命令 252 项通过后 25 项因星历文件无法打开失败：Swiss 使用线程局部状态，短生命周期线程结束前未关闭文件。会话销毁时现在线程内持锁关闭资源，Windows 600 线程回归修复前在第 256 次失败、修复后通过；星历库 10 项单元测试通过。该验证不等于全库已通过。
- 这些比较只覆盖列出的有限样本。实测 3.13 参考端弧算法还包含 Morinus、Horizontal、Koch 及经典／改进选项，本端界面尚未补齐，仍需继续对齐。

### 主限与太阳弧等 AI 快照来源和失效（2026-10-31）

- 主限表、日期法盘、事件法盘、太阳弧、行星年龄和产前朔望的快照绑定完整本命来源，年龄推进点在读取时也校验来源；来源不明或不同本命的旧记录不会挂到当前盘。主限快照正文从实际 `result.chart` 读取本命星位和宫头。主限表、日期法盘、事件法盘及太阳弧改设置或重新计算时，旧记录保留但标记失效，失败和迟到响应不会把它当作新结果；清除选中事件时也会失效该事件法盘，而未选事件时不会清除独立日期法盘。
- 按原版保留主限法与法盘的别名回退，但逐个先校验命盘来源；主限、黄道星释和十年大运的旧别名同样不能用无来源或其他命盘的记录绕过校验。组件回归覆盖参数草稿还原、时间轴重算失败、换盘、事件切换与迟到响应；并非所有技法和参数的全量验收。
- 备用太阳弧面板的请求中途输入超范围容许度时，现在立即结束等待状态并显示错误；被取消请求的迟到结果不会恢复旧快照。该分支由组件测试验证。
- 固定 1990 杭州盘，本端网页通过真实服务获得 680 行主限表，选中首条事件后，AI 主限法盘显示已就绪且预览包含真实法盘快照；修改扩展选项后，表及事件法盘快照均失效，AI 显示未成盘并不包含旧事件法盘。复验脚本 `scripts/audit/direction-primary-ai-source-browser.mjs`、记录 `.artifacts/direction-primary-ai-source/report.json`。这是本端单盘网页检查，未对照参考端 AI、真实手机或桌面壳。
- 本批关联的 17 个前端测试文件共 149 项通过，TypeScript 检查和隔离输出目录的 Vite 生产构建通过；构建仍提示混合导入及大型资源包。

### 主限世俗经典／改进口径的界面与传参（2026-10-31）

- 将已验证的世俗经典／改进口径接入桌面弧算法、手机参数抽屉和参数简报；同盘会话、事件选择、法盘和天球请求以及 AI 快照均带上实际口径。Ptolemy 在 Meridian、等宫或等时圈启用世界平行时才显示两档，与安装版的条件一致。手机摘要也显示经典／改进；字符串形式的平行开关可正确标注快照。
- 安装版 3.13 构建 `7d09acb4` 与本端同一杭州盘逐页比较经典口径：Alcabitius 610 条、Placidus 540 条、Regiomontanus 584 条、Campanus 555 条、Porphyry 520 条；Meridian 开启世界平行后为 989 条。逐行比较顺逆、显示弧、年龄、迫星、应星和日期，参考端专用字体按语义转换。本端世界平行结果原先显示内部名 `Antivertex`，已改为参考端的“反宿命点”，先失败再通过回归。
- 每组均在本端从表格选择事件，核验事件法盘与天球请求的口径、投影及宫制；AI 挂载完整表格，320／390 像素网页检查卡片、表格滚动及手机抽屉切换口径。额外复验 Meridian 改进口径 611 条。复验脚本为 `scripts/audit/direction-mundane-position-circle-v313.mjs`，结果在 `.artifacts/direction-mundane-*-{classic,improved}*-v313/report.json`。这些是有限网页样本，不代表已在真实手机和桌面壳验证。
- 关联的七个前端测试文件 72 项通过，TypeScript 检查及隔离目录的 Vite 生产构建通过（仍提示混合导入及大资源包）；西洋 Rust 库在星历资源修复后顺序执行 509 项通过（`.data/western-all-after-ephe-close.log`）。黄道制经典／改进口径、Morinus / Horizontal / Koch 和相位侧、传统逆向、黄纬、月球视差等新版选项仍需继续移植及逐项核验。

### 主限黄道 Ptolemy 相位侧与恒星相位（2026-10-31）

- 黄道 Ptolemy 事件表按安装版 3.13 过滤左右相位：右旋排除本体合相，轴合相与冲保留；左旋包含合相和冲。世俗侧选项与已核验的 Alcabitius、Placidus、Regiomontanus、Campanus、Topocentric、Meridian、Porphyry 和等时圈／等宫路径共用界面。其他未完成的组合明确禁用选择并按两侧计算，保留原选项以便返回支持的方法。
- 桌面扩展面板与手机设置提供相位侧；应用后随同盘会话、事件选择、事件法盘、天球和 AI 快照传递实际值，备份保留该字段。短窗口会将弹窗限制在视口内，内容可滚动。
- 补齐黄道 Ptolemy 的恒星迫星合、冲及左右相位，并让天球点池及所选事件使用相同的真实恒星相位坐标。安装版 Python 捕获 21 组完整事件表，覆盖杭州、悉尼、恒星黄道、公元前、顺逆、重复年限、轴、界、映点、平行与恒星；其中三组逐点核对恒星天球六项坐标与类型及真实事件标记。数据、生成脚本和 Rust 回归分别为 `rust/horosa-western/test-data/primary-zodiacal-side-v313.json`、`scripts/ai-oracle/gen-primary-zodiacal-side-v313.py` 和 `astro_primary_zodiacal_side_v313_tests.rs`。
- 同一杭州盘在安装版网页构建 `7d09acb4` 与本端逐页比较右旋 368 条、左旋 411 条；顺逆、弧、年龄、迫星、应星和日期一致，所选事件与天球请求、AI 快照和 320 像素手机设置同步。1440×400 网页的扩展菜单也在视口内。复验脚本 `scripts/audit/direction-zodiacal-aspect-side-v313.mjs`，记录 `.artifacts/direction-zodiacal-side-{right,left}-v313/report.json`；未在真实手机或桌面壳复测。
- 关联六个前端测试文件 64 项通过，TypeScript 与隔离 Vite 生产构建通过，仍有混合导入和大资源包提示。上述结果仅覆盖所列样本：开启南半球翻盘时，本端与原版基础星体位置仍有差异；黄道其他投影、传统逆向和取点等选项仍需逐项移植核验。

### 主限南半球翻盘和取点选项（2026-10-31）

- 修正南半球翻盘时主限点表的来源：已翻盘的本命星体、轴点和福点沿安装版各自的取值路径处理，真交点与辅助轴不被简单统一旋转；未来历元、地心／地形月亮、恒星黄道及真位置／视差组合亦使用对应来源。黄道与已实现的世俗算法中，事件年表、天球点池和选中事件标记使用相同数据；恒星黄道黄道制下降／天底点按 3.13 的独立辅助轴处理。
- 安装版 Python 采集 20 组杭州、北京、悉尼及未来命盘，涵盖翻盘、恒星黄道、相位侧、扩展点、地形月亮、忽略黄纬、真位置和月亮视差；22 项 Rust 测试逐事件比较弧、身份、类别和日期，指定样本另逐点比较天球坐标及选中事件来源。样本、生成器及测试为 `rust/horosa-western/test-data/primary-southchart-v313.json`、`scripts/ai-oracle/gen-primary-southchart-v313.py` 和 `astro_primary_southchart_v313_tests.rs`。这些是有限样本，不代表所有翻盘参数组合均已核验。
- 主限扩展设置加入忽略应星／迫星黄纬、月亮视差和真位置；已核验的黄道 Ptolemy 与世俗路径将实际值传给年表、事件、天球和 AI 快照。不支持的算法暂禁用并按关闭计算，保留所选值；切回支持的算法后恢复。日期法盘读取首条事件与重算年表时也传递这些值及相位侧，重算后保留用户选择，避免切换方法造成设置丢失。
- 同一杭州盘，本端实际网页分别开启四项、再同时开启；每组 694 条，依据页面发出的实际参数交给安装版 3.13 Python 重算，按事件身份和重复次数比较弧（误差小于 1e-7 度）、类别及日期均一致。网页选中事件、天球请求与 AI 快照均携带同一设置；320／390 像素实际触摸“真位置”后正确重算，触摸目标高度 44 像素且无页面横向溢出。桌面 1440／1000／768 像素及 1440×400 窗口检查弹窗边界、横向溢出和标签换行；记录 `.artifacts/direction-primary-point-options-v313/{capture,comparison}.json`、截图，复验脚本 `scripts/audit/direction-primary-point-options-v313.mjs` 与 `scripts/ai-oracle/check-primary-ui-points-v313.py`。参考端对此批参数使用 Python 直接对照，未做双端 UI 切换比较；真实手机和桌面壳未复测。
- 取点及关联前端九文件 68 项通过 `.data/pd-point-full-ui.log`；事件法盘 15 项通过 `.data/pd-point-event-suite.log`；西洋 Rust 库全部 535 项顺序通过 `.data/pd-points-western-all.log`。上述检查不能替代黄道其他投影、传统逆向、迫星相位黄纬及其余技法的逐项验收。

### 主限传统／新式逆向（2026-10-31，持续进行）

- 黄道 Ptolemy 按安装版先生成并记录应期，再对非轴应星弧执行新式逆向变号，最后过滤顺／逆；轴弧保持原口径。19 组安装版样本覆盖两半球、恒星黄道、公元前、未来、长年限、相位侧、扩展、取点及太阳钥匙；20 项 Rust 对照（含天球事件与点位）通过，主限相关回归 390 项通过。样本和生成器为 `primary-neo-v313.json` 与 `gen-primary-neo-v313.py`。
- 桌面与手机扩展设置加入默认开启的“传统逆向”，请求、同盘会话、事件、天球、AI 快照及 PC 备份传递该值；当前仅已核验的黄道 Ptolemy 和世俗路径启用，不支持的组合使用默认值并保留用户选择。扩展面板按原版分成应星、迫星、取点与方向、附加促发四组，徽标统计偏离默认的设置。
- 杭州盘在安装版网页构建 `7d09acb4` 和本端实际页面关闭传统逆向，逐页比较全部 694 条显示行；页面实际请求再由安装版 Python 重新计算，694 条的事件身份、弧和日期一致。事件法盘、天球请求和 AI 快照使用该值；320／390 像素网页触摸目标高度 44 像素，无横向溢出，桌面 1440／1000／768 及 1440×400 窗口检查面板边界。脚本和记录见 `scripts/audit/direction-primary-trad-converse-v313.mjs`、`scripts/ai-oracle/check-primary-ui-trad-converse-v313.py` 与 `.artifacts/direction-primary-trad-converse-v313/`。未在真实手机或桌面壳复测。
- 八个关联前端文件 34 项、备份测试 38 项及 TypeScript 检查通过。另行采集 Along Ecliptic 的 14 组原版样本发现旧实现不一致，后续修复和验证见下一节；不能将上述结果推广到其他黄道投影。

### 主限 Along Ecliptic（2026-10-31，持续进行）

- 对齐安装版 3.13：本体应星使用未归一化的左右相位目标和行星对显示窗，冲相取较近的原始目标；轴行使用核心核的轴几何。扩展应星、宫头、恒星、阿拉伯点、映点、界、平行点和真位置／月亮视差按原版点表构造。新式逆向在生成应期后对非轴弧变号，再筛选方向与相位侧；整圈复发保留原版口径。
- 采集 26 组安装版 Python 样本，覆盖传统／新式逆向、左右相位、顺逆、无合相、长年限、扩展、恒星与阿拉伯点、取点组合、南半球、恒星黄道、未来、公元前及太阳钥匙。事件身份、弧、类别和日期逐项比较；七组还对照天球点名及六项坐标、类型、圆种类与框架，五组对照所选事件点位。样本、生成器和 Rust 测试分别为 `rust/horosa-western/test-data/primary-along-neo-v313.json`、`scripts/ai-oracle/gen-primary-along-neo-v313.py` 和 `astro_primary_along_neo_v313_tests.rs`。原有 3.12 样本中已改变的预期替换为同输入的 3.13 完整对照；主限相关回归 452 项通过 `.data/pd-along-primary-regression1.log`。
- 已核验的相位侧、传统逆向和真位置／月亮视差通过桌面、手机设置、事件、天球、日期法盘与 AI 传递。原版 Along Ecliptic 默认禁用两个未勾选的忽略黄纬，但从其他投影带来的已选项仍可取消；Ptolemy 默认禁用未勾选的忽略迫星黄纬。按原版保留此状态规则和已选择值。工具条的当前弧算法与方向标签随文字宽度显示，避免截断。
- 同一杭州盘在安装版网页构建 `7d09acb4` 和本端选择 Along Ecliptic、新式逆向、右旋、月亮视差及真位置，逐页比较全部 366 条显示行；页面实际请求交安装版 Python 重算，366 条身份、弧和日期一致。事件法盘与天球请求携带所选项，AI 快照 366 行；390 像素网页的设置状态与横向宽度检查通过。复验脚本为 `scripts/audit/direction-primary-along-v313.mjs` 与 `scripts/ai-oracle/check-primary-ui-along-v313.py`，截图和记录在 `.artifacts/direction-primary-along-v313/`；未在真实手机或桌面壳复测。
- 五个相关前端测试文件 40 项及事件、天球、AI 与备份五文件 104 项通过，TypeScript 检查通过；隔离目录 Vite 构建仍有混合导入及大资源包提示。以上只证明所列输入与组合，黄道其他投影、迫星相位黄纬和其余技法仍需逐项核验。

### 主限 Edmund Jones（2026-10-31，持续进行）

- 依照安装版 3.13 对齐 Edmund Jones 的黄道事件弧及经典／改进口径、左右相位、方向、扩展点和真位置／月亮视差；表格、天球和选中事件共用相同点位。桌面与手机提供两种口径，扩展设置按原版锁定传统逆向和忽略迫星黄纬，允许先恢复从其他投影带入的非默认值；其余已核验选项传递至日期法盘、天球和 AI 快照。
- 安装版 Python 采集 29 组完整事件表，覆盖顺逆、左右、经典／改进、只选合相／不选合相、扩展、恒星及阿拉伯点、取点、长年限、悉尼、恒星黄道、未来、公元前和太阳钥匙。七组另比较天球点名、六项坐标、类型、圈种类及框架，并核验所选事件引用的点位；事件按身份和重复次数核对弧和日期。样本、生成器及测试为 `rust/horosa-western/test-data/primary-edmund-v313.json`、`scripts/ai-oracle/gen-primary-edmund-v313.py` 和 `astro_primary_edmund_v313_tests.rs`。31 项 Edmund 测试和 483 项主限相关回归通过，日志 `.data/pd-edmund-sky-attempt3.log`、`.data/pd-edmund-primary-regression-final.log`。
- 同一杭州盘在安装版网页构建 `7d09acb4` 和本端选择经典口径、左旋及取点选项，逐页比较全部 579 条显示行；将页面实际请求交安装版 Python 重算，579 条事件身份、弧和日期一致。事件法盘、天球请求及 AI 快照使用同一设置；390 像素网页设置与页面宽度检查通过。复验脚本 `scripts/audit/direction-primary-edmund-v313.mjs`、`scripts/ai-oracle/check-primary-ui-edmund-v313.py`，记录 `.artifacts/direction-primary-edmund-v313/`；未在真实手机或桌面壳复测。
- 相位侧、Along Ecliptic、Edmund、取点和传统逆向五个前端测试文件共 18 项通过；TypeScript 检查和隔离目录 Vite 构建通过，仍有大型资源包提示。以上仅覆盖列出的样本与组合，迫星相位黄纬、其他黄道投影和其余技法仍需继续移植及核验。

### 主限迫星相位点黄纬（2026-10-31，持续进行）

- 在已对齐的黄道 Ptolemy、Along Ecliptic、Edmund Jones 路径加入「在黄道上、合冲带黄纬、余弦递减、线性递减、按宫位」五档；按宫位仅对 Ptolemy 的 Alcabitius／Meridian 采用对应的宫位度量，其余已实现路径遵照安装版留在黄道上。Ptolemy 与 Edmund 在选非默认档时解锁「忽略迫星黄纬」，Along 维持安装版的锁定规则。设置同步到同盘会话、年表、事件、天球、日期法盘和 AI 快照，恢复流派预设时也恢复默认档；未完成投影保留选择并暂按默认值计算。日期法盘在已缓存的表与当前同盘设置不一致时重新获取首条事件，并提升同步版本以识别旧表；用户已修改时间时不被异步结果覆盖。
- 安装版 3.13 Python 采集 21 组完整事件表，覆盖五档、不同定局、Along／Edmund、忽略黄纬、取点、扩展、南半球、恒星黄道、未来、公元前和世俗制；其中六组还逐点对照天球点名、六项坐标、类型和事件法盘的选中点。22 项专门 Rust 测试及 505 项主限相关回归通过，样本、生成器和测试分别为 `rust/horosa-western/test-data/primary-aspect-latitude-v313.json`、`scripts/ai-oracle/gen-primary-aspect-latitude-v313.py` 和 `astro_primary_aspect_latitude_v313_tests.rs`，回归日志 `.data/pd-aspect-lat-primary-regression.log`。
- 同一杭州盘在安装版网页构建 `7d09acb4` 与本端切换五档，逐页比较显示行分别为 695／695／695／691／694 条；本端实际请求交安装版 Python 重算，事件身份、重复次数、弧（误差小于 1e-7 度）与日期一致。事件法盘、天球和 AI 快照沿用相同选项，320／390 像素网页选项高度 44 像素且无页面横向溢出。脚本与记录为 `scripts/audit/direction-primary-aspect-latitude-v313.mjs`、`scripts/ai-oracle/check-primary-ui-aspect-latitude-v313.py`、`.artifacts/direction-primary-aspect-latitude-v313/`；未在真实手机或桌面壳复测。
- 日期法盘、黄纬、取点与 AI 四个前端测试文件共 35 项通过；新增的旧缓存／新设置场景先失败再修复通过，TypeScript 检查通过。Vite 生产构建仍有大型资源包提示。以上仅证明所列输入与组合：Regiomontanus 等其他黄道投影的 3.13 基础事件及黄纬选项仍需移植、验证，不能将此处的结果推广到全部投影。

### 主限黄道 Regiomontanus / Campanus（2026-10-31，持续进行）

- 黄道制这两种投影按安装版 3.13 位置圈求弧，区分经典／改进、新式逆向和左右相位；对齐相位点五档黄纬、应星／迫星黄纬、真位置与月亮视差、扩展点、恒星及映点。年表、天球和选中事件共用对应的真实点池，带秒经纬度使用原版对应的坐标解析；同盘缓存版本更新。桌面及手机可选经典／改进，Gouchon 预设按原版设置黄道 Regiomontanus、真太阳弧、合冲带黄纬及顺逆双开。
- 安装版 Python 和 Swiss 星历采集 31 组完整事件表，共 20,349 行，覆盖两投影的五档黄纬、经典／改进、顺逆、相位侧、扩展点、恒星、界、阿拉伯点、南半球、恒星黄道、未来、公元前、太阳钥匙、长年限和带秒坐标。按事件身份与重复次数比较弧及日期；10 组另对照天球点名、六项坐标、圈类型、框架和事件标记。32 项专项测试及 537 项主限相关 Rust 回归顺序运行通过。生成器与样本为 `scripts/ai-oracle/gen-primary-regio-zodiacal-v313.py`、`rust/horosa-western/test-data/primary-regio-zodiacal-v313.json`。
- 安装版网页构建 `7d09acb4` 与本端以同一杭州盘选择左旋、新式逆向、按宫位黄纬及取点组合，四组逐页比较显示行：Regiomontanus 改进 475、经典 383，Campanus 改进 475、经典 383。四组网页实际参数交安装版 Python 重算，同样按事件身份、重复次数、弧（误差小于 1e-7 度）和日期比较通过。事件法盘、天球请求与 AI 快照保留同一设置；320／390 像素网页设置状态正确且页面无横向溢出。复验脚本 `scripts/audit/direction-primary-regio-zodiacal-v313.mjs`、`scripts/ai-oracle/check-primary-ui-regio-zodiacal-v313.py`，结果在 `.artifacts/direction-zodiacal-*-v313/` 和 `.artifacts/direction-zodiacal-regio-v313-comparison.json`；未在真实手机或桌面壳复测。
- 相关前端五文件 38 项、界推运 26 项及 TypeScript 检查通过；隔离临时目录后的 Vite 生产构建通过，仍有混合导入及大型资源包提示。界推运复核指出的等价岁差名称，已由现有本命参数比较的公共归一化处理；相应别名回归通过。上述结论只覆盖采样组合，其他黄道投影、3.13 新增世俗算法及星运其余选项仍需继续移植与验证。

### 主限黄道 Placidus / Topocentric（2026-10-31，持续进行）

- 按安装版 3.13 对齐黄道半弧及地形极的事件弧、经典／改进口径、新式逆向、相位侧、相位点黄纬和取点设置。桌面与手机设置将选项同步到年表、天球、选中事件、日期法盘和 AI 快照；选中事件使用同一原版天球点池，并如实标明其采样圆黄纬来自该点池。
- 安装版 Python 与 Swiss 星历采集 46 组完整事件表，共 32,438 行，覆盖两种投影的五档黄纬、经典／改进、顺逆、相位侧、扩展点、南半球、恒星黄道、未来、公元前、长年限及带秒坐标。16 组另逐点比较天球坐标、类型、全部采样圆坐标与选中事件点位。样本、生成器与 Rust 测试为 `rust/horosa-western/test-data/primary-semiarc-zodiacal-v313.json`、`scripts/ai-oracle/gen-primary-semiarc-zodiacal-v313.py` 和 `astro_primary_semiarc_zodiacal_v313_tests.rs`。
- 原有 3.12 断言中与新版点表及事件不符的部分，已对相同输入重新采集安装版 3.13 的完整结果替换；对照文件及生成器为 `primary-zodiacal-position-prior-v313.json` 和 `gen-primary-zodiacal-position-prior-v313.py`。其中 Topocentric 两种方向的事件采样圆均来自源天球点位，专门测试先重现了错误标记、修正后通过，见 `.data/pd-category-mode-{red,green}.log`。
- 安装版网页构建 `7d09acb4` 与本端同一杭州盘选择左旋、新式逆向、按宫位黄纬及取点组合，逐页比较显示行：Placidus 改进 472、经典 383；Topocentric 改进 472、经典 472。四组页面实际参数交安装版 Python 重算，事件身份、重复次数、弧（误差小于 1e-7 度）与日期一致。事件法盘、天球请求与 AI 快照保留选项；320／390 像素网页设置状态及页面宽度通过。复验脚本为 `scripts/audit/direction-primary-semiarc-zodiacal-v313.mjs`、`scripts/ai-oracle/check-primary-ui-semiarc-zodiacal-v313.py`，结果在 `.artifacts/direction-zodiacal-*-v313/` 与 `.artifacts/direction-zodiacal-semiarc-v313-comparison.json`。
- 相关前端六文件 40 项通过 `.data/pd-semiarc-ui-regression-final.log`；主限 Rust 回归 584 项通过 `.data/pd-semiarc-primary-regression-final.log`，TypeScript 和生产构建通过 `.data/pd-semiarc-build-final.log`（仍有大资源包提示）。以上仅覆盖列出的样本与组合，未在真实手机或桌面壳复测；极下法、新增投影、Field Plane 与星运其他功能仍需移植及逐项验收。

### 主限黄道 Placidus under-pole 极下法（2026-10-31）

- 依据安装版 3.13 对齐黄道极下法事件弧、相位点黄纬、取点选项、方向与相位侧，并将设置同步到主限表、天球、选中事件及 AI 快照。选中事件的天球采样圆使用该事件的相位点，工具条与方法说明使用原版标签。
- 安装版 Python 与 Swiss 星历采集 27 组完整事件表，共 17,717 行；覆盖五档黄纬、新旧口径、顺逆及左右相位、扩展点、南北半球、高纬、恒星黄道、公元前、未来、长年限、带秒坐标与已有回归请求。按事件身份和重复次数逐条比较弧（小于 1e-7 度）与日期，10 组另比较天球点位、框架、完整采样圆和选中事件点位。相关样本、生成器及测试为 `rust/horosa-western/test-data/primary-under-pole-zodiacal-v313.json`、`scripts/ai-oracle/gen-primary-under-pole-zodiacal-v313.py`、`rust/horosa-western/src/astro_primary_under_pole_zodiacal_v313_tests.rs`。
- 安装版网页构建 `7d09acb4` 和本端以同一杭州盘逐页比较 472 条显示结果；页面实际请求另交安装版重算，事件身份、重复次数、弧和日期一致。选中事件、天球及 AI 请求携带相同选项；320／390 像素网页设置状态和页面宽度通过。记录见 `.artifacts/direction-zodiacal-placidus_under_pole-improved-v313/` 和 `.artifacts/direction-zodiacal-semiarc-v313-comparison.json`，未在真实手机或桌面壳复测。
- 主限相关 Rust 回归 610 项通过 `.data/pd-under-pole-primary-final.log`；相关前端七文件 41 项、TypeScript 检查和生产构建通过，构建仍提示大型资源包。结果仅证明所列样本与组合，Field Plane、其他新增投影及星运其他功能仍需移植与逐项验收。

### 主限场平面 Field Plane（2026-10-31）

- 接入安装版的 Field Plane 方向类型及对应弧算法、取点、相位侧和经典／改进口径；桌面和手机可选择，年表、事件法盘、天球、日期法盘和 AI 快照沿用实际参数。场平面相位点黄纬按原版借用行星到达目标黄经时的黄纬，包含逆行转向处的首次到达；不适用的相位点黄纬设置保持用户选择但不参与计算。
- 安装版 3.13 与 Swiss 星历采集 34 组完整事件表，共 21,648 行，覆盖 13 种投影、经典／改进、左右相位、取点、扩展点、顺逆、南北高纬、恒星黄道、未来及公元前。逐条比较事件身份、次数、弧和日期；其中 11 组额外比较完整天球点位、采样圆和选中事件点位。样本、生成器和测试分别为 `rust/horosa-western/test-data/primary-field-plane-v313.json`、`scripts/ai-oracle/gen-primary-field-plane-v313.py` 和 `rust/horosa-western/src/astro_primary_field_plane_v313_tests.rs`。
- 另采集 11 组交叉配置、8,191 行，并对其中 8 组比较天球点位、完整圆采样及选中事件点。先发现场平面下 Topocentric／极下法错误沿用 Swiss 采样、Horizontal／Koch 缺少采样圆，及 Along Ecliptic 天球点未使用取点设置；修复后 19 项对照通过，记录 `.data/pd-field-plane-extra-red.log` 与 `.data/pd-field-plane-extra-second.log`，样本及测试为 `primary-field-plane-extra-v313.json` 与 `astro_primary_field_plane_extra_v313_tests.rs`。
- 安装版网页构建 `7d09acb4` 与本端杭州盘分别在 Ptolemy 改进／经典、Horizontal 经典和 Koch 经典口径下逐页比较各 473 条；页面实际请求再交安装版计算器重算，四组事件身份、弧和日期一致。事件、天球、AI 传参及 320／390 像素设置状态通过；复验脚本为 `scripts/audit/direction-primary-field-plane-v313.mjs` 与 `scripts/ai-oracle/check-primary-ui-field-plane-v313.py`，记录见 `.artifacts/direction-field-plane-*-v313/` 和 `.artifacts/direction-field-plane-v313-comparison.json`。以上为有限样本，未在真实手机和桌面壳复测。
- 相关前端十文件 68 项、TypeScript 检查及生产构建通过，构建仍提示大型资源包。首次构建因 Windows 临时文件被占用失败，隔离临时目录后通过 `.data/pd-field-plane-build-retry.log`。原有数条测试把已完成的 Placidus 当作未支持方法，已改用未完成投影继续检查切换和设置恢复；初次失败与重跑结果分别在 `.data/pd-field-plane-ui-final.log`、`.data/pd-field-plane-ui-final2.log`。
- 补充天球修复前的主限 Rust 全回归 655 项通过 `.data/pd-field-plane-primary-final.log`；修复后场平面原始样本 45 项、交叉样本 19 项及受影响的天球 22 项、事件 15 项分别通过。其他投影及星运其他功能仍需继续移植和逐项验证。

### 主限黄道 Morinus / Horizontal / Koch（2026-10-31）

- 按安装版 3.13 实现三种黄道位置圈的事件弧，并对齐适用的经典／改进几何、新式逆向、相位侧、相位点黄纬、取点和天球采样圈。桌面与手机设置、事件法盘和 AI 快照沿用当前参数；旧盘只保存 `pdMethod=morinus` 时按原版独立推导投影与盘面宫制，显式设置优先。
- 安装版 Python 和 Swiss 星历采集 78 组完整事件表，共 54,408 行；覆盖五档黄纬、经典／改进、左右相位、顺逆、真位置、月球视差、扩展点、南北高纬、恒星黄道、未来、公元前、长年限和带秒坐标。其中 27 组比较天球点位、完整采样圈及选中事件点位。专项原始 99 项通过；补充的三个旧盘表、三个旧盘天球和法盘元数据测试分别通过。样本、生成器和测试为 `rust/horosa-western/test-data/primary-new-circles-zodiacal-v313.json`、`scripts/ai-oracle/gen-primary-new-circles-zodiacal-v313.py` 和 `rust/horosa-western/src/astro_primary_new_circles_zodiacal_v313_tests.rs`。
- 安装版网页构建 `7d09acb4` 与本端同一杭州盘选择左旋、新式逆向、按宫位黄纬及取点组合，逐页比较显示行：Morinus 461、Horizontal 改进／经典各 509、Koch 改进／经典各 489。五组页面实际参数交安装版计算器复算，事件身份、次数、弧（小于 1e-7 度）和日期一致；事件、天球及 AI 快照保留选项，320／390 像素网页设置状态及页面宽度通过。复验脚本为 `scripts/audit/direction-primary-new-circles-zodiacal-v313.mjs` 与 `scripts/ai-oracle/check-primary-ui-new-circles-zodiacal-v313.py`，记录见 `.artifacts/direction-zodiacal-*-v313/` 和 `.artifacts/direction-zodiacal-new-circles-v313-comparison.json`。首次经典 Horizontal 对照因监听器安装晚于已缓存请求而超时；脚本强制重新计算后通过。
- 前端相关八文件 62 项通过，补充旧盘兼容后相关三文件 32 项通过；TypeScript 检查及生产构建通过，构建仍提示大型资源包。当时主限 Rust 全回归 779 项通过、1 项失败：旧版测试把未显式指定的世俗 Morinus 当作 3.12 旧内核，安装版 3.13 已改用 Morinus 世俗核；下述世俗阶段以相同输入重新采集源结果并修正测试。未在真实手机或桌面壳复测；结果仅覆盖列出的样本和选项组合。

### 主限世俗 Morinus / Horizontal / Koch（2026-10-31）

- 按安装版 3.13 实现世俗三种位置圈的事件弧、适用的经典／改进口径、平行及急动、相位侧、逆向和取点选项，联动天球、事件法盘、日期法盘及 AI。Morinus 在世界平行开启时才有两种口径，Horizontal 始终有两种，Koch 显示一种。世俗 Morinus 的无效“忽略应星黄纬”及这些核重复的下降／天底扩展按参考置灰，已选旧值仍可撤销；主限表和天球的全选会跳过未选的无效项。
- 安装版 Python 与 Swiss 星历采集 70 组完整事件表，共 46,663 行；覆盖经典／改进、相位侧、顺逆、取点、扩展、平行、南北高纬、恒星黄道、未来、公元前、长年限和带秒坐标。25 组另比较天球点、采样圆和事件点，专项 95 项通过；旧盘隐式 Morinus 的原测试输入另采集 3.13 全部 292 行和天球结果并通过，旧方法中其余三例继续验证 3.12。样本、生成器、测试见 `rust/horosa-western/test-data/primary-new-circles-mundane-v313.json`、`primary-new-circles-mundane-prior-v313.json`、`scripts/ai-oracle/gen-primary-new-circles-mundane-v313.py`、`gen-primary-new-circles-mundane-prior-v313.py` 和 `rust/horosa-western/src/astro_primary_new_circles_mundane_v313_tests.rs`。
- 安装版网页构建 `7d09acb4` 与本端同一杭州盘选择左旋、新式逆向及可用取点组合，逐页比较显示行：Morinus 改进 730、经典 752，Horizontal 两种各 402，Koch 349。五组页面的实际请求交安装版源码重算，完整后端分别为 755、777、427、427、374 行，事件身份、重复次数、弧（小于 1e-7 度）和日期一致；事件、天球和 AI 快照保留参数，320／390 像素网页设置状态及页面宽度通过。差异为参考网页过滤不可显示的行；复验脚本 `scripts/audit/direction-primary-new-circles-mundane-v313.mjs`、`scripts/ai-oracle/check-primary-ui-new-circles-mundane-v313.py`，记录 `.artifacts/direction-mundane-new-*-v313/` 和 `.artifacts/direction-mundane-new-circles-v313-comparison.json`。
- 主限相关 Rust 全回归 876 项通过 `.data/pd-new-circles-mundane-primary-regression.log`；前端相关十文件 61 项，以及置灰与天球联动相关五文件 38 项通过，TypeScript 检查和最终生产构建通过 `.data/pd-new-circles-mundane-inert-build-c.log`，构建仍提示大型资源包。首次网页对照发现 Morinus 置灰差异，修正后重跑；两次最终构建因 Windows 临时文件拒绝访问失败，改用项目内独立临时目录和 G 盘独立输出后通过。以上均为有限样本，未在真实手机或桌面壳复测。其他世俗核内基线的相位侧、逆向和取点开关已发现仍有差异，星运其他功能也需继续逐项核验。

### 主限世俗内核基线及旧方法（2026-10-31）

- 按安装版 3.13 的计算顺序对齐世俗核内基线的相位侧、传统／新式逆向、应星与迫星黄纬、月亮视差、真位置、扩展恒星和坐标秒数；事件法盘与天球使用同一来源点池。Horosa 原方法的列名和度分显示沿原版格式，应用设置同步到年表、事件、天球和 AI 快照。
- 安装版 Python 与 Swiss 星历采集 159 组完整事件表共 74,364 行，包含六种核内投影及 Ptolemy 的七种盘面宫制，覆盖左右相位、顺逆、取点、扩展、平行、南北高纬、恒星黄道、未来、公元前、长年限和带秒坐标；其中 51 组检查天球点、采样圈和选中事件点。旧式 `pdMethod` 另采集五组共 5,336 行及五组天球结果。专项 220 项通过 `.data/pd-mundane-baseline-expanded-green.log`。
- 旧版投影回归的九个原始请求又由 3.13 重新采集，共 10,626 行及九组完整天球；九项通过 `.data/pd-mundane-baseline-prior-all-test.log`。其中极下法及 Horosa 原方法的部分圈类型或采样在 3.13 改变，旧版测试保留其余检查，变化的圈线由同输入新版样本覆盖；天球 22 项、事件法盘 16 项分别通过 `.data/pd-mundane-baseline-sky-regression-final2.log`、`.data/pd-mundane-baseline-event-regression-final.log`。
- 安装版网页构建 `7d09acb4` 与本端同一杭州盘，分别选择六种投影和七种盘面宫制，各逐页比较 418 条显示行。十三组页面实际请求交安装版计算器复算，完整事件身份、次数、弧和日期一致；事件、天球及 AI 保留参数，320／390 像素设置状态和页面宽度通过。复验脚本及结果为 `scripts/audit/direction-primary-mundane-baseline{,-frames}-v313.mjs`、`scripts/ai-oracle/check-primary-ui-mundane-baseline-v313.py` 与 `.artifacts/direction-mundane-baseline-v313-comparison.json`。
- 相关前端十文件 80 项、TypeScript 检查和隔离生产构建通过 `.data/pd-mundane-baseline-ui-final.log`、`.data/pd-mundane-baseline-tsc-final.log`、`.data/pd-mundane-baseline-build-retry.log`；构建仍提示大型资源包。初次构建因系统临时文件拒绝访问失败，独立临时目录重跑通过。修正旧版圈线断言前的主限全回归为 1064 通过、1 项旧断言失败；修正后完整回归仍在运行。上述是有限样本，未在真实手机或桌面壳复测。

### 星历 3.13 开关、食时及日期区间复核（2026-10-31）

- 固定杭州本命和 2026-10-29 至 11-08，安装版与本端实际开启、关闭、重新开启行运触发，四页表格逐格一致；切换技法后日期、开关和页签保持。320／390 像素实际触摸开关后页面无横向溢出。结果 `scripts/audit/direction-ephemeris-toggle-v313.mjs`、`.artifacts/direction-ephemeris/toggle-v313/report.json`。
- 日环食及月全食分别切换食甚和精确朔望，两端网页四页表格逐格一致；两种口径与行运开关共八组完整接口响应逐字段相同。脚本为 `scripts/audit/direction-ephemeris-eclipse-v313.mjs`、`scripts/audit/direction-ephemeris-eclipse-backend-v313.mjs`，结果在 `.artifacts/direction-ephemeris/eclipse-v313/`；本端手机网页两种口径的实际触摸切换也通过。
- 另以闰日、单日、反向区间、悉尼盘、逐日上限与长区间六组完整接口对照，全部逐字段相同；长区间同时触发 732 天区间、370 天逐日和 600 条行运截断。该长区间的双端网页四页逐格一致，事件四表 428／36／99／8 行、行运 600 行、逐日 370 行、升落三表 10／10／5 行，三种截断说明文字相同。记录 `scripts/audit/direction-ephemeris-{ranges,limit}-v313.mjs` 与 `.artifacts/direction-ephemeris/{ranges,limit}-v313/report.json`。这些是指定输入的核对，并非所有命盘或整个星运模块的完成证明。

### 三分主星 3.13 复核（2026-10-31）

- 使用新版源代码及其实际日期依赖，覆盖十二星座、昼夜、三种体系、两种划分、四档寿命、六个出生日期和三个系统时区，共 10,368 组阶段输出一致；另用新版快照共享助手比较 432 组快照正文，逐字一致。脚本为 `scripts/ai-oracle/check-triplicity{,-snapshot}-v313.mjs`，记录 `.data/direction-triplicity-source-oracle-v313.log` 和 `.artifacts/direction-triplicity-v313/snapshot.json`。
- 安装版网页构建 `7d09acb4` 与本端分别对照杭州默认昼盘、巨蟹太阳昼盘及双鱼月亮夜盘；每盘实际切换三种体系和两种划分，共 18 组阶段卡、十二宫说明和 AI 快照一致。水象盘下标准托勒密为一主，水象变体为两主；75.5 岁及保存的设置数值一致，本端重新进入后保留划分及寿命并重置体系。320／390 像素实际触摸选择及释义、768 像素布局通过，记录 `scripts/audit/direction-triplicity-v313.mjs` 与 `.artifacts/direction-triplicity-v313*/report.json`。
- 相关三文件 22 项前端回归通过 `.data/direction-triplicity-v313-regression.log`。上述网页对照仅覆盖三张命盘与网页视口，未在真实手机或桌面壳复测；星运其他技法仍需逐项核验。

### 行星年龄 3.13 复核（2026-10-31）

- 使用新版计算器与民用历依赖，对 255 组生日及目标时间分别在 UTC、上海和纽约系统时区比较，共 765 次年龄及七阶段一致；包含生日临界、闰日、月底、公元前、改历和无效输入。按七阶段及历史出生日期另比较 36 组新版 AI 快照，正文逐字一致。脚本为 `scripts/ai-oracle/check-planetary-ages{,-snapshot}-v313.mjs`，记录 `.data/direction-planetary-ages-{source-oracle,snapshot}-v313.log`。
- 同一杭州盘的安装版 3.13 网页和本端实际切换小年、中年、大年、极大年四档，七阶段、当前年龄、全部年数、选中列和四次 AI 快照一致；本端重新进入保留极大年，太阳释义两端一致。320／390 像素实际触摸释义及 768 像素布局通过，记录 `scripts/audit/direction-planetary-ages-v313.mjs` 与 `.artifacts/direction-planetary-ages-v313/report.json`。
- 相关四文件 55 项前端回归通过 `.data/direction-planetary-ages-v313-regression.log`。网页对照只覆盖一张盘和所列选项，未在真实手机或桌面壳复测；其他技法仍需逐项核验。

### 数字相位 3.13 复核（2026-10-31）

- 以新版计算器比较两种释放点、十二个起始星座、四组星位排列、完整／稀疏星体、座内度数和宫头回退及四档计算年限，共 1,536 组结果一致。另使用新版实际快照助手，在三个系统时区、三种出生日期、两种释放点、十二个起始星座、四类星体数据和两种年限下比较 1,728 组快照，正文逐字一致。脚本为 `scripts/ai-oracle/check-keypoints{,-snapshot}-v313.mjs`，记录 `.data/direction-keypoints-{source-oracle,snapshot}-v313.log` 和 `.artifacts/direction-keypoints-v313/snapshot.json`；网页固定显示 120 年，其他年限仅供计算器核对。
- 安装版网页构建 `7d09acb4` 与本端同一杭州盘实际切换身／命两种释放点，七星位置、120／83 条激活行、因数、激活内容、当前年龄高亮与两次 AI 快照一致；两端均保存命起点，本端重新进入后保留。太阳释义一致，320／390 像素实际触摸释义及 768 像素表格无横向溢出或单元格截断。记录 `scripts/audit/direction-keypoints-v313.mjs` 与 `.artifacts/direction-keypoints-v313/report.json`。
- 相关四文件 74 项前端回归通过 `.data/direction-keypoints-v313-regression.log`。网页对照只覆盖一张盘和所列选项，未在真实手机或桌面壳复测；其他技法仍需逐项核验。

### 小限日期与双盘 3.13 复核（2026-10-31）

- 桌面双盘取消原有尺寸上限，并按实际画布长宽计算视区。以杭州本命盘在 904 像素画布比较默认、界限、尊贵、辐射、字形及关闭宫头六种显示状态；星座、宫头、两圈各 12 个星体及资料文字的内容、颜色、字号和旋转一致，最大位置误差约 0.087 像素。脚本为 `scripts/audit/direction-profection-wheel-v313.mjs`，结果为 `.artifacts/direction-profection-v313/wheel-comparison.json`。
- 日期控件对齐纪元、年月日、时区、时分秒、步长和即时计算，手机窄屏改为两列并保留选项文字。双端网页实际操作 2024 闰日月底截取、公元前纪元和月份步进溢出，三组页面请求分别送到参考与本端后端，完整结果逐字段一致。额外以公元前出生盘比较首次请求、切换时区和修改秒数三种情况，纪元参数及完整结果一致；修正了负号出生日期未携带初始纪元的问题。脚本为 `scripts/audit/direction-profection-{date,bc}-v313.mjs`，结果为 `.artifacts/direction-profection-v313/{date-controls,bc-natal}.json`。
- 浏览器 320／390 像素下检查日期与步进控件的可视范围、选项文字宽度及页面宽度，并查看截图 `.artifacts/direction-profection-v313/date-controls-{320,390}.png`。这些是指定样本与模拟视口，未在真实手机或桌面壳复测，也不代表所有小限选项或其他星运技法已完整验收。
- 小限及双盘相关四文件 64 项通过 `.data/profection-v313-regression-final2.log`；太阳弧、行星弧和日月返照共用双盘的另外四文件 109 项通过 `.data/profection-shared-wheel-regression.log`。生产构建通过 `.data/profection-v313-build-final.log`，仍有大资源包提示。

### 太阳弧日期与双盘 3.13 复核（2026-10-31）

- 太阳弧复用小限的年月日、时区、时分秒、纪元及步进控件，桌面双盘随可用区域放大。在 904 像素画布比较默认、界限、尊贵、辐射、字形及关闭宫头六种状态，星体、宫位与文字内容一致，最大位置误差约 0.087 像素。记录 `scripts/audit/direction-solararc-wheel-v313.mjs`、`.artifacts/direction-solararc-v313/wheel-comparison.json`。
- 两端网页实际操作闰日截取、公元前纪元及月份步进溢出，三组请求的后端完整结果逐字段一致。320／390 像素浏览器视口检查日期控件宽度和页面无横向溢出，截图与数据在 `.artifacts/direction-solararc-v313/`；未在真实手机或桌面壳复测。
- 公元前出生盘首次、切换时区、修改秒数三组请求发现本命宫位守护及擢升属性按宫头星座计算。现按参考端的上升星座和宫序计算；修复后太阳弧三组以及使用月亮、水星、火星弧源的行星弧九组后端完整结果均逐字段一致，小限相同三组也通过。复验脚本 `scripts/audit/direction-solararc-{date,bc}-v313.mjs`、`scripts/audit/direction-arc-bc-house-v313.mjs`；记录分别为 `.artifacts/direction-solararc-v313/{date-controls,bc-natal,planetary-house-comparison}.json` 和 `.data/solararc-house-profection-regression.log`。
- 太阳弧、小限及双盘相关五文件 49 项、另外两文件 35 项和行星弧显示 17 项前端回归通过；Rust 星运接口回归 22 项通过、1 项忽略，本命盘相关 3 项通过，TypeScript 检查通过。上述为列出的样本和视口，不代表所有行星弧界面或其他星运选项已完整验收。

### 小限页面快照 3.13 复核（2026-10-31）

- 同一命盘下，参考页和本端小限快照原有的时间秒数、经纬度格式和时间轴标记存在差异；与太阳弧共用参考页的参数适配后，默认 266 行正文逐行一致。两端实际切换年／月／日与上升、区分光、福点、月亮、天顶，15 组快照全文均相同，证据为 `scripts/audit/direction-profection-snapshot-v313.mjs` 和 `.artifacts/direction-profection-v313/snapshot-options.json`。这是固定命盘和时刻的双端网页验证，其他出生资料、时间和环境仍需验证。
- 两端实际切换全部八档容许度（含双星容许度平均）与两种交点方向，确认需提交后生效；十次完整接口响应及对应快照均逐字段／逐字一致。脚本 `scripts/audit/direction-profection-options-v313.mjs`，证据 `.artifacts/direction-profection-v313/options.json`。

### 行星弧日期、设置和双盘 3.13 复核（2026-10-31）

- 行星弧复用参考式日期控件，日期、时间、时区、纪元即时计算；弧源选项显示与参考端一致。盘面取消桌面尺寸上限；以 904 像素画布比较默认、界限、尊贵、辐射、字形和关闭宫头六种状态，内容、颜色、字号及旋转一致，最大位置误差约 0.087 像素。记录 `scripts/audit/direction-planetaryarc-wheel-v313.mjs` 和 `.artifacts/direction-planetaryarc-v313/wheel-comparison.json`。
- 真实双端操作七种弧源、八档容许度与两种交点方向，确认选择后生效时机和实际传参，17 次完整结果逐字段一致。另比较闰日截取、公元前纪元、月份步进溢出，以及公元前出生盘初始、时区、秒数三种情况，完整结果均一致。脚本 `scripts/audit/direction-planetaryarc-{options,date,bc}-v313.mjs`，报告在 `.artifacts/direction-planetaryarc-v313/`。320／390 像素浏览器视口的日期控件可见、选项文字宽度与页面宽度检查通过，并保存截图；未在真实手机或桌面壳复测。
- 页面快照使用参考端页面说明；重算时旧快照失效，失败或迟到响应不作为新结果。真实双端完整文本比对发现本命及向运虚点缺失、向运盘多出本命宫头；修正适配后，固定命盘默认月亮弧的 241 行实时样本及 243 行固定时钟样本分别逐行一致，见 `scripts/audit/direction-planetaryarc-snapshot-v313.mjs` 和 `.artifacts/direction-planetaryarc-v313/snapshot-diff.json`。太阳弧页面快照对照发现时间秒数、经纬度文本及时间轴标记差异，修正后 250 行逐行一致，见 `scripts/audit/direction-solararc-snapshot-v313.mjs` 和 `.artifacts/direction-solararc-v313/snapshot-diff.json`。时间轴标记 `y` 是参考页数据状态；独立的加减步长控件默认四分钟。行星弧的 17 次选项切换及太阳弧的八档容许度、两种交点方向，每次提交后的完整响应与页面快照在两端均一致；脚本 `scripts/audit/direction-{planetaryarc,solararc}-options-v313.mjs`，记录在各自 `.artifacts/direction-*-v313/options.json`。相关五文件 84 项回归通过 `.data/arc-profection-snapshot-green.log`。这些证据覆盖所列命盘、选项和视口，其他星运技法仍需继续逐项验证。
- Windows 的 esbuild 在处理超过 1 MiB 的 CSS 输入时删除临时文件被拒绝；独立探针亦复现。将该次构建的 esbuild 临时写入请求回退为标准输入管道后，保留 CSS 压缩和原有 Vite 构建配置，最终构建成功 `.data/profection-arc-final-build.log`；这是环境回退构建，未证明不带回退的默认命令可用。实际打开构建产物并接入本地 Rust 服务，小限、太阳弧和行星弧桌面双盘及快照可用、390 像素日期控件可见且无横向溢出，见 `scripts/audit/direction-arc-build-smoke.mjs` 和 `.artifacts/direction-arc-build/report.json`。最终 TypeScript 检查通过 `.data/profection-arc-final-tsc.log`。

### Balbillus、129 年系统与法达 3.13 复核（2026-10-31）

- 以安装版 `7d09acb4` 和杭州固定昼盘逐项操作 Balbillus 七起运星、六年制、两距离口径、三铺法的笛卡尔积，共 252 组；每组主限星、起始日和时长以及包含全部二级子限的页面快照逐字一致。默认首主限展开的七个子限实际行也一致。参考端在展开后变更选项，旧的已加载节点键可能保留，导致再次展开为空；本端会清空展开状态并正常计算子限，此行为差异保留，不将参考端缺失子限视为本端缺陷。记录 `scripts/audit/direction-balbillus-options-v313.mjs`、`.artifacts/direction-balbillus-v313/options.json` 及 `expand-failure.json`。快照刷新事件现返回未裁剪的原始文本，持久化仍按参考端裁剪首尾空白。
- 同一昼盘实际操作 129 年系统八种起点、两种顺序、六年制与三种铺法全部 288 组；每组主限、首主限展开的七条子限和完整快照一致。杭州夜盘另将“区分光体”与两顺序、六年制、三铺法交叉比较 36 组，确认月亮起运及主／子限、快照一致；刷新事件同样返回原始文本。记录 `scripts/audit/direction-year129-options-v313.mjs`、`.artifacts/direction-year129-v313/options.json` 和 `.artifacts/direction-year129-v313-night/options.sample.json`。这些是两张盘的页面对照，不代表所有分支、出生资料或真实设备均已核验。
- 两种时限的长选项原先在窄屏截断；根据实际控件宽度显示完整当前选项文本。浏览器在 320、360、381、390、768、851、1000、1100、1200、1279 像素逐项测量超长文本、说明的可见范围与横向溢出，报告在各自 `.artifacts/direction-*-v313/mobile-control-measurements.json`，截图同目录。未在真实手机和桌面壳复测；参考端桌面选择框本身也可能截断长文本。
- 法达星限快照改用真实排盘响应的参数；修复前坐标显示为数字而参考端使用度分格式。杭州昼夜盘及悉尼夜盘真实网页的昼夜、后端儒略日请求、九组共 51 行周期与 AI 快照一致，见 `scripts/audit/direction-firdaria-v313.mjs`、`.artifacts/direction-firdaria-v313/report.json`；各盘差异与空位未据此穷举。
- Balbillus、129 年系统和法达相关 10 个测试文件共 39 项通过 `.data/period-firdaria-final-regression.log`，TypeScript 检查通过 `.data/period-firdaria-final-tsc.log`。法达修改后的生产构建沿用 esbuild 临时文件拒绝时的标准输入回退，并保留 CSS 压缩，结果见 `.data/period-firdaria-final-build.log`。构建产物接入本地 Rust 服务，桌面实际运期、原始快照、法达九组 51 行与度分格式坐标，以及 320／390 像素完整长选项通过 `.data/period-firdaria-final-build-smoke.log`、`.artifacts/direction-period-build/report.json`；默认不带回退的构建仍未证明可用。

### 十年大运与黄道星释 3.13 复核（2026-10-31）

- 十年大运的安装版计算与面板源码忽略换行差异后与此前参考版相同；实际运行新版源码及日期依赖，200 组完整树和 42 组 AI 快照分别一致，覆盖日期、时区及设置样本，见 `scripts/ai-oracle/check-decennials{,-snapshot}-v313.mjs`、`.data/decennials-{source,snapshot}-v313.log`。
- 同一杭州昼盘，两端实际切换八起点、两顺序、两种主限算法与两种历法，共 64 组可见树及完整快照一致；默认设置逐级展开到第四级时依次比较 56／63／70 行，四种 AI 输出范围及各级选择共 466 次快照一致。杭州夜盘将区分昼夜光体与其余三个设置交叉比较八组，主限起点及可见树、快照一致。脚本 `scripts/audit/direction-decennials-v313.mjs`，结果 `.artifacts/direction-decennials-v313/options.json`、`.artifacts/direction-decennials-v313-night/options.json`。320 至 1440 像素的 13 个浏览器视口检查了长选项与文字说明，未发现截断或页面横向溢出，记录 `scripts/audit/direction-decennials-mobile-v313.mjs` 和 `.artifacts/direction-decennials-v313/mobile-control-measurements.json`。
- 黄道星释的参考与本端后端比较 18 组完整四级运期树，涵盖出生时区、闰日、1582 改历及公元前年份，逐字段一致，见 `scripts/audit/direction-zr-backend-v313.mjs`、`.artifacts/direction-zr-v313/backend-audit.json`。修复页面 AI 快照使用数字输入坐标而非实算度分坐标的问题；固定杭州盘的 23 个基点实际切换、四级树展开与点选高亮，以及四种输出模式的快照一致。另比较全部 6 个一级选择、75 个二级选择及首末一级下 300 个三级选择对应的快照；记录 `scripts/audit/direction-zr-v313-browser.mjs`、`.artifacts/direction-zr-v313/{browser-report,browser-ai}.json`。其余三级选择组合及更多命盘仍待核验。
- 黄道星释桌面按参考页恢复三栏比例、运期树高度、宽屏画布和单选项间距；同时修正 1024 像素盘面被平板样式顶到上方的问题。两端在 1024、1200、1440、1600、1920 像素测量栏宽、盘面居中与单选项间距，结果见 `scripts/audit/direction-zr-layout-v313.mjs`、`.artifacts/direction-zr-v313/layout.json`；全局页面外壳、控件风格及部分窄栏文字排布仍有差异，并非像素完全一致。320／390 像素实际触摸树和释义、768 像素检查布局与完整文字，见 `.data/direction-zr-post-layout-mobile.log` 和同目录截图。
- 两项技法相关七个测试文件共 114 项通过 `.data/zr-decennials-v313-regression.log`，TypeScript 检查通过 `.data/zr-decennials-v313-final-typecheck.log`。最终样式修改后的生产构建沿用 esbuild 临时文件拒绝时的标准输入回退并保留 CSS 压缩，结果 `.data/zr-decennials-v313-layout-build.log`；构建产物接入本地 Rust 服务后，1024／1440 像素三栏、盘面居中和基点间距，以及 320／390 像素选择文字、十年大运树、黄道星释四级树和快照通过 `.data/zr-decennials-v313-layout-build-smoke.log`、`.artifacts/direction-zr-decennials-build/report.json`。默认不带回退的构建仍未证明可用；未在真实手机或桌面壳复测。

### 流年法与日月返照 3.13 界面和选项复核（2026-10-31）

- 以安装版构建 `7d09acb4` 为参照，流年法 21 组及日月返照 8 组完整接口响应逐字段一致；覆盖容许度、时区、异地、不同黄道和历史／闰日等所列样本。新生成的天象／返照盘 `pdSyncRev` 更新为参考端 v26；本地已存主限结果仍由其独立版本检查，不因这个标记而认为旧主限数据可用。21 组流年参考响应压缩为回归样本，Rust 金标 1 项通过，相关原生推运测试 10 项通过、1 项忽略。脚本与记录为 `scripts/audit/direction-{givenyear,return}-backend-v313.mjs`、`.artifacts/direction-givenyear-v313/backend-matrix.json`、`.artifacts/direction-return-v313/backend.json`、`.data/givenyear-v313-{rust-green,predictive-regression}.log`。
- 固定杭州盘实际操作流年法全部 9 档相位容许度及年／月／日／小时／四分钟各向前、向后一步，19 次页面计算的响应逐字段及相位显示逐行一致；参考图形布局过程中添加的 `poslon`／映射字段从比较中剔除。另核对地点、时区、盘面、内外圈、切换技法、换本命和月底步进，并用两个命盘比较各七次 AI 快照正文。记录 `scripts/audit/direction-givenyear-{options,ai}-v313.mjs`、`direction-givenyear-v313-browser.mjs` 及 `.artifacts/direction-givenyear-v313/{options,browser}.json`、`.data/givenyear-ai{,-fractional}-v313-updated.log`。
- 太阳和月亮返照各自操作 9 档容许度并提交，18 次响应与相位显示一致；太阳返照两种流派与两种落宫投影的四组合，以及恢复默认的响应一致。2026 年 7 月的两次月返照分别为 7 月 4 日 12:09:38 和 7 月 31 日 17:54:28，完整响应与第二返照两种视图经过双端核对。修复面板先于本命盘载入时坐标控件误显示零的问题；其他地点与时区设置仍保留各自状态。记录 `scripts/audit/direction-return-orbs-v313.mjs`、`direction-return-global-v313.mjs`、`direction-return-global-v313-diff.mjs`、`direction-lunar-second-v313.mjs` 及 `.artifacts/direction-return-v313/`。
- 流年法、太阳与月亮返照的桌面盘面和常用控件按参考页重排；流年法三种视图与返照的单盘／双盘分别在 1024、1200、1440、1600、1920 像素测量，盘面直径和中心在脚本设定容差内。1024 像素流年控件按参考换行；320／390 像素浏览器实际触摸盘面切换、步进及返照扩展设置，检查控件尺寸和页面宽度，320 像素流年步长文字完整。证据 `scripts/audit/direction-givenyear-layout-v313.mjs`、`direction-return-{views,mobile-ui}-v313.mjs`、各自 `.artifacts/direction-*-v313/`。页面外壳、控件样式和部分星盘细节仍有差异，此结果不是像素级完全一致；未在真实手机或桌面壳复测。
- 流年及返照 14 个前端测试文件共 163 项通过，TypeScript 检查通过。最终 Vite 生产构建在系统 esbuild 临时文件清理被拒的环境下使用标准输入回退完成，保留原 CSS 压缩；默认无回退的构建仍未证明可用。产物接入本地 Rust 服务后，三技法桌面盘面、相位及快照和 320／390 像素对比盘、控件实际加载通过，记录 `.data/givenyear-return-v313-{regression-final,typecheck-final,build-wrap,build-smoke}.log`。上述为限定命盘、操作和模拟视口的证据，不代表全部命盘、所有组合或整个星运模块完成。

### 年龄推进点选项与界面复核（2026-10-31）

- 同一杭州盘在安装版网页构建 `7d09acb4` 和本端实际切换两种推进方式、两种事件、两种年长及四档年限的全部 32 组；每组完整原生响应按 1e-8 数值容差比较，73／101／121／145 行逐格及固定时钟的 AI 刷新文本均一致。刷新事件原先返回了存储时裁剪后的文本，现返回未裁剪文本，持久化仍保持规范化；复验脚本 `scripts/audit/direction-agepoint-options-v313.mjs`，记录 `.artifacts/direction-agepoint-v313-options/report.json`。这补充了前述四盘 128 组后端样本，不能推广为所有命盘组合均已核验。
- 桌面按参考页调整卡片、滚动容器、表格与字形；1024、1200、1440、1600、1920 像素的默认 73 行逐行测量高度一致，检查表格列位置、实际滚轮滚动和所有选项文字宽度。1024 像素推进方式列适当加宽，避免长选项被截断。320、360、390 像素逐项检查所有下拉选项文字和触摸目标；在必要时显示完整 Koch 选项，实际触摸输入目标年龄并横向滑动表格。脚本 `scripts/audit/direction-agepoint-{layout,mobile}-v313.mjs`，记录 `.artifacts/direction-agepoint-v313-{layout,mobile}/report.json`。页面外壳、部分颜色和控件样式仍有差异；未在真实手机或桌面壳复测。
- 最终年龄推进点两个前端测试文件 7 项通过，相关七文件回归 55 项通过，TypeScript 检查通过。最终 Vite 生产构建在 esbuild 临时文件清理被拒的环境中使用标准输入回退，保留 CSS 压缩；默认无回退构建未验证。产物连接本地 Rust 服务后，1024／1440 像素表格与参考页、320／360／390 像素选项、年龄输入和触摸滚动再次通过，见 `.data/agepoint-v313-{regression-final,typecheck-final,build-final,build-layout-final,build-mobile-final}.log`。以上均为有限网页样本，并不表示整个星运模块已完成。

### 界推运选项、快照和界面复核（2026-10-31）

- 固定杭州盘，在安装版构建 `7d09acb4` 与本端网页实际切换 19 个发放点、3 种时间算法、3 种年长和 5 档年限的全部 855 组合；逐项比较完整后端响应（数值容差 1e-8）、两表每格内容和固定时钟的 AI 刷新文本，均一致。结果分四批保存在 `.artifacts/direction-distributions-v313-all-options-{0-5,5-10,10-15,15-19}/report.json`，脚本 `scripts/audit/direction-distributions-options-v313.mjs`。修复刷新事件返回存储版裁剪文本的问题，事件返回原始正文，存储仍规范化；布局改动后再对 64 个选项样本比较数据、表格和快照通过。以上只覆盖该命盘及所列四项组合，界系和其他命盘另见前述样本，不能推广到所有出生资料。
- 桌面表格按参考页使用自动列宽、字形、卡片与滚动容器，界系选择保留可展开入口；在 1024、1200、1440、1600、1920 像素对照默认两表的行高、位置、列位、完整下拉文字和滚轮滚动。又以 150 年、回归年检查 19 发放点与 3 算法的 57 组，在 1024 和 1920 像素比较全部行高及列位，见 `scripts/audit/direction-distributions-{layout,options}-v313.mjs` 和 `.artifacts/direction-distributions-v313-{layout,variant-layout}/report.json`。页面外壳、部分配色和控件样式仍有差异，不能称为像素完全一致。
- 320、360、390 像素浏览器视口逐项检查下拉文字和触控尺寸，实际触摸切换五个界系入口并检查自定义输入，触摸横向滚动两张表；报告 `scripts/audit/direction-distributions-mobile-v313.mjs`、`.artifacts/direction-distributions-v313-mobile/report.json`。未在真实手机或桌面壳复测。
- 界推运及关联测试三文件 66 项和 TypeScript 检查通过。最终 Vite 生产构建沿用 esbuild 临时文件拒绝时的标准输入回退并保留 CSS 压缩；默认无回退构建未验证。产物连接本地 Rust 服务后，1024／1440／1920 像素桌面表格与 320／360／390 像素选项、界系切换及触摸滚动通过，记录 `.data/distributions-v313-{regression-final2,tsc,build-final,build-layout,build-mobile}.log`。其他星运技法和上述未覆盖的配置仍需继续核验。

### 多重回归选项、快照和界面复核（2026-10-31）

- 固定杭州命盘，在安装版网页构建 `7d09acb4` 和本端网页实际切换 11 星体与 9 档次数，共 99 组；完整后端结果按 1e-8 容差、全部返照日期、经过次数与逆行、时刻和页脚逐项比较均一致。脚本 `scripts/audit/direction-extrareturns-options-v313.mjs`，记录 `.artifacts/direction-extrareturns-v313-options-0-11/report.json`。这些比较只覆盖该命盘，无法推广到所有出生资料。
- AI 快照改用实算本命盘的度分坐标，刷新事件返回原始文本（含末尾换行），存储仍规范化；保持本命来源、刷新失败及迟到请求的隔离。固定时钟下双端对照土星五回、水星十二回、月交一回、冥王星十二回，三体快照的全文及存储内容一致，见 `scripts/audit/direction-extrareturns-snapshot-v313.mjs`、`.artifacts/direction-extrareturns-v313-snapshot/report.json`。
- 桌面重排标题、选择框、星体符号、回次及经过行、滚动容器；在 1024／1200／1440／1600／1920 像素对照默认五回的尺寸及行位置，并在 1024／1920 像素逐个比较 11 星体的十二回列表各行高度、列位、经过行和滚轮滚动，见 `scripts/audit/direction-extrareturns-layout-v313.mjs`、`.artifacts/direction-extrareturns-v313-layout-final/report.json`。未找到行保留参考文案和样式，实际双端样本尚未触发该分支。全局外壳、部分颜色和原生选择框外观仍不同，不能称为像素完全一致。
- 320／360 像素选择框改为纵向排列，避免长星体名称截断；320／360／390 像素逐一测量全部选择文字和 44 像素触摸目标，并用水星十二回核验逆行过程、列表无溢出及触摸滚动。记录 `scripts/audit/direction-extrareturns-mobile-v313.mjs`、`.artifacts/direction-extrareturns-v313-mobile-after/report.json`；未在真实手机或桌面壳复测。
- 关联 8 个前端测试文件共 83 项及 TypeScript 检查通过。最终 Vite 生产构建沿用 esbuild 临时文件拒绝时的标准输入回退并保留 CSS 压缩，默认无回退构建未验证；产物接入本地 Rust 服务后，1024／1440／1920 像素默认布局、320／360／390 像素选项及触摸滚动、四组完整快照再次通过。日志 `.data/extrareturns-v313-{regression,tsc,build,build-layout,build-mobile,build-snapshot}.log`。其他星运技法和上述未覆盖场景仍须继续核验。

### 回归轴选项、快照与界面复核（2026-10-31）

- 固定杭州命盘，从 2024 年起分别操作 1 至 40 年，安装版网页构建 `7d09acb4` 与本端完整后端响应（数值容差 1e-8）、逐格年表、AI 刷新全文及存储正文一致。另以公元前 2 年、公元前 1 年、公元 1 年、1582、1900、2000 和 2400 年起各三年比较，最大浮点差 2.8e-9；包括跨公元前年份且没有零年的序列。见 `scripts/audit/direction-returntimeline-options-v313.mjs` 和 `.artifacts/direction-returntimeline-v313-options-1-40/report.json`、`.artifacts/direction-returntimeline-v313-years/report.json`。这些是单张命盘和列出的起始年，不覆盖全部出生资料与日期。
- 修正 AI 快照从展示行取数造成返照时刻和上升点为空的问题；刷新事件重新请求，返回原始正文并按原版规范化存储。换盘、改区间、刷新失败和迟到请求不允许旧快照参与 AI；同一命盘改年数时，在加载遮罩下保留上次表格，换盘立即隐藏。真实双端挂起请求比较和组件回归分别见 `scripts/audit/direction-returntimeline-loading-v313.mjs`、`.artifacts/direction-returntimeline-v313-loading-green/report.json`、`.data/returntimeline-v313-final-regression.log`。
- 桌面 1024／1200／1440／1600／1920 像素对照默认表格，40 年长表另核对 1024／1920 像素每行及滚轮滚动；卡片位置、行高与宽度误差不超过 2 像素，列位置误差小于 7 像素。320／360／390 像素实际输入年数、触摸重算并横向滑动表格，触摸控件不小于 44 像素，页面无横向溢出。见 `scripts/audit/direction-returntimeline-{layout,mobile}-v313.mjs`、`.artifacts/direction-returntimeline-v313-layout-scrollbar2/report.json`、`.artifacts/direction-returntimeline-v313-mobile-verified/report.json`。全局外壳、按钮和部分配色仍有差异，未在真实手机或桌面壳复测。
- 关联五文件 40 项测试和 TypeScript 检查通过。生产构建沿用 esbuild 临时文件拒绝访问时的标准输入回退并保留 CSS 压缩；默认无回退构建未验证。最终产物连接本地 Rust 服务后，桌面默认和 40 年长表、滚轮及手机视口布局通过 `.data/returntimeline-v313-production-final.log`；前一产物的手机实际操作及完整快照也通过。其他星运技法和未覆盖场景仍须继续核验。

### 产前朔望数据、快照和界面复核（2026-10-31）

- 对照安装版 3.13 服务的 65 组朔望完整响应，包括日期、时区、南北纬及高纬样本，结果逐字段一致，见 `scripts/audit/direction-prenatal-backend-v313.mjs` 和 `.artifacts/direction-prenatal-v313/backend.json`。这些是有限输入样本，不代表全部出生资料。
- 对杭州固定命盘，双端页面显示的朔望摘要、衍生盘完整数据和 AI 刷新全文逐项一致；本端刷新重新请求朔望和衍生盘，参考端该次命中缓存。衍生盘不再被本命盘默认命度选项覆盖；换盘、刷新失败及迟到响应不允许旧来源快照作为新结果。对照脚本 `scripts/audit/direction-prenatal-snapshot-v313.mjs`，记录 `.artifacts/direction-prenatal-v313/snapshot-wheel-final/report.json`。
- 调整桌面分栏、摘要表、滚动及单盘宫头文字：1024／1200／1440／1600／1920 像素下，摘要卡和表格位置、行列尺寸及 36 个宫头文字和 12 个宫位数字的内容、字号轮廓、位置、字重与描边检查通过，见 `scripts/audit/direction-prenatal-layout-v313.mjs` 和 `.artifacts/direction-prenatal-v313/layout-labels-final/report.json`。全局外壳、部分配色和相位符号仍有差异，不能称为整体像素一致。
- 320／360／390 像素浏览器视口实际触摸展开星位列表并检查页面宽度及 44 像素触摸目标；见 `scripts/audit/direction-prenatal-mobile-v313.mjs` 和 `.artifacts/direction-prenatal-v313/mobile-wheel-final/report.json`。未在真实手机或桌面壳复测。
- 产前朔望与共用单盘显示相关 8 个前端测试文件共 122 项通过，记录 `.data/prenatal-v313-wheel-final-regression.log`；TypeScript 检查通过 `.data/prenatal-v313-wheel-final-tsc.log`。生产构建沿用 esbuild 临时文件拒绝访问时的标准输入回退并保留 CSS 压缩，默认无回退构建未验证；构建产物连接本地 Rust 服务后，五种桌面视口、摘要与完整快照、三种手机视口触摸再次通过，日志 `.data/prenatal-v313-{wheel-final-build,production-layout,production-snapshot,production-mobile}.log`。以上证据只覆盖指定样本与视口，其他星运技法和设置仍需继续核验。

### 月相推运页面与主题复核（2026-10-31）

- 与安装版 3.13 网页构建 `7d09acb4` 使用同一杭州命盘和固定时钟，核对标题说明、本命与当前月相、八相和 25 行时间轴文字、当前高亮，以及完整 AI 刷新正文与存储内容。页面数据由本命盘派生，没有独立的月相选项或专用后端请求；其他输入的计算与快照样本另见上文“月相推运 3.13 同步”。
- 重排桌面卡片和表格，修复末尾 12 像素多余间距并对齐缺数据说明；1024／1200／1440／1600／1920 像素逐项比较卡片、全部行列的坐标、尺寸、文字与滚动距离，最大几何偏差小于 0.5 像素。通过页面按钮实际切换深浅主题，在 1440 像素比较面板文字、字号、字重、透明度、颜色及边框。脚本与记录为 `scripts/audit/direction-lunation-layout-v313.mjs`、`.artifacts/direction-lunation-v313/layout-theme-ui2/report.json`。全局顶栏、技法轨、背景和滚动条仍不同，不能称为整页像素一致。
- 320／360／390 像素浏览器视口检查全部八相、25 行和文字无截断，实际触摸向上滑动并确认末行可见；记录 `scripts/audit/direction-lunation-mobile-v313.mjs` 和 `.artifacts/direction-lunation-v313/mobile-touch1/report.json`。未在真实手机或桌面壳复测。
- 相关三个前端测试文件 26 项及 TypeScript 检查通过；生产构建采用 esbuild 临时文件拒绝访问时的标准输入回退并保留 CSS 压缩，默认无回退构建未验证，仍有大型资源包提示。产物连接本地 Rust 服务后，上述桌面视口、两种主题、快照与手机触摸再次通过，记录 `.data/lunation-v313-{regression-colors-final,tsc-colors-final,colors-build,production-colors-layout,production-colors-mobile}.log`。上述证据仅限指定样本和视口，星运其他功能及未覆盖组合仍需核验。

### 星运技法栏 3.13 复核（2026-10-31）

- 桌面技法栏按参考端调整至 28 项相同顺序、栏宽、行高和深浅主题样式；工具入口移至顶栏，短窗口保留更多技法入口。以杭州固定命盘在 1024／1200／1440／1920 像素宽及 600／768／1000 像素高的所列组合中，比较技法栏、各项及滚动起止位置、文字和样式；真实点击末项及更多入口并切换桌面／390 像素视口，结果通过。脚本 `scripts/audit/direction-technique-rail-v313.mjs`，记录 `.artifacts/direction-technique-rail-v313-interactions1/report.json`；更多入口使用本端现有技法抽屉，未声明其与参考端菜单完全相同。
- 月相、界推运、回归轴和多重回归桌面布局复验通过；六个关联前端测试文件共 56 项和 TypeScript 检查通过。生产构建沿用 esbuild 临时文件拒绝访问时的标准输入回退并保留 CSS 压缩，默认无回退构建未验证；产物连接本地 Rust 服务后，技法栏上述双端几何、主题及交互检查再次通过，日志 `.data/direction-rail-{regression-final2,tsc-final,build-final,production}.log`。这些检查仅覆盖列出的视口、状态与命盘；其他功能、真实手机和桌面壳仍需继续验证。

### 赤纬推运选项、快照与界面复核（2026-10-31）

- 固定杭州命盘与固定时钟，在安装版 3.13 网页构建 `7d09acb4` 和本端网页切换三种月长及二次、三次、小推运，完整后端响应、两张表的逐格内容与 AI 刷新文本一致；三种月长下的快照存储正文也一致。另用 2030-06-15、2000-02-29 和出生前的 1980-01-01 三个目标时刻，以历史月长比较完整响应、三个方法的表格和快照一致，且两端均可手动重算。脚本 `scripts/audit/direction-declination-v313.mjs`，记录 `.artifacts/direction-declination-v313/options-dates-final/report.json`。
- 闰日样本暴露海王星与本命土星平行相位误差本端为 0.874、参考端为 0.873 的舍入差异；赤纬和误差采用与参考端一致的 Python 舍入。参考端允许出生前的目标时间，本端现允许该请求；AI 刷新重新请求并使过期快照失效。相关 Rust 赤纬测试 9 项通过 `.data/declination-v313-rounding-green.log`；前端关联 7 文件 82 项与 TypeScript 检查通过 `.data/declination-v313-{regression-final,tsc-final}.log`。
- 在 1024／1200／1440／1600／1920 像素及深浅主题下，比较默认图形元素、标签、表格逐行逐列位置、文字和卡片样式，几何容差为 2 像素；全局外壳及部分原生控件外观不在该比较范围。见 `scripts/audit/direction-declination-layout-v313.mjs`、`.artifacts/direction-declination-v313/layout-matrix-final/report.json`。320／360／390 像素浏览器视口检查选项文字、结果表和至少 44 像素控件，并实际触摸切换方法、滚动图表和页面、切换越界筛选；月长通过 DOM 事件切换，未验证手机系统原生选择菜单。记录 `scripts/audit/direction-declination-mobile-v313.mjs`、`.artifacts/direction-declination-v313/mobile-final/report.json`；未在真实手机或桌面壳复测。
- 独立 Rust 服务及 Vite 生产构建成功；生产构建仍使用 esbuild 临时文件拒绝访问时的标准输入回退，默认无回退构建未验证。连接该服务的生产产物再次通过上述选项、日期、桌面和手机视口脚本，记录 `.data/declination-v313-production-{options,layout,mobile}.log`。以上为列出的有限输入和页面状态，不能推断赤纬所有出生资料、未覆盖组合或整个星运模块已经完全对齐。

### 波斯向运选项、快照和界面复核（2026-10-31）

- 应期日期按 3.13 民用历舍入到整日，表格和 AI 快照共用同一口径；参数变更时旧快照失效，刷新返回当前文本。使用安装版源码及民用历助手生成的金标，核对现代日期、1582 改历日和跨纪元日期下三种速率与顺逆共 18 组应期及年龄，并核对固定样本完整快照。旧版固定行号移植脚本遇到 3.13 民用历源码会在写入前拒绝运行，避免覆盖新版适配；金标生成器为 `scripts/ai-oracle/gen-persian-v313.mjs`。
- 以固定杭州命盘与固定时钟，在安装版网页构建 `7d09acb4` 和本端实际切换三种速率、两种方向和五档年限，共 30 组；六种速率／方向的完整后端响应、两张应期表和 AI 刷新及存储正文一致。记录 `scripts/audit/direction-persian-options-v313.mjs` 和 `.artifacts/direction-persian-v313/production-options/report.json`。
- 双盘使用参考端的本命框架，并调整桌面分栏、表格符号和释义。固定命盘在六种盘面显示状态下比较星座、宫头、两圈星体、相位和文字的内容、颜色、字号、位置和旋转，最大位置偏差约 0.141 像素。1024／1200／1440／1600／1920 像素下，双盘、侧栏主要区域、两张表的表头和前 12 行位置与内容检查通过，几何容差为 2 像素。脚本和记录为 `scripts/audit/direction-persian-{wheel,layout}-v313.mjs`、`.artifacts/direction-persian-v313/production-{wheel,layout}/`；页面外壳、原生控件外观及未列出的图层并未逐像素验收。
- 320／360／390 像素浏览器视口下检查选项文字、控件尺寸和页面宽度，实际触摸展开内外圈星位、步进和滚动应期表；速率与方向通过 DOM 事件选择，未验证手机系统原生选择菜单。记录 `scripts/audit/direction-persian-mobile-v313.mjs`、`.artifacts/direction-persian-v313/production-mobile/report.json`；未在真实手机或桌面壳复测。
- 关联八个前端文件 121 项通过，清理未使用函数后再次运行四文件 65 项及 TypeScript 检查通过。生产构建使用 esbuild 临时文件拒绝访问时的标准输入回退并保留 CSS 压缩，默认无回退构建未验证，仍有大型资源包提示；连接本地 Rust 服务的生产产物重新通过上述四组页面脚本，记录 `.data/persian-v313-{final-regression2,after-cleanup-tests,after-cleanup-tsc,prod-build,production-options,production-wheel,production-layout,production-mobile}.log`。这些结果仅覆盖列出的命盘、日期和状态，其他输入及星运技法仍需继续核验。

### 普通推运桌面与手机快照复核（2026-10-31）

- 固定杭州命盘和目标时刻，以安装版 3.13 网页构建 `7d09acb4` 对照本端生产页面。实际切换三种月长和二次、三次、小推运，三组完整后端响应、九组位置与相位表及三次 AI 刷新和存储正文一致。记录 `scripts/audit/direction-progressions-v313.mjs` 和 `.artifacts/direction-progressions-v313/production-data/report.json`；其他命盘和日期不能由此推断。
- 桌面调整表格、盘面尺寸及释义；在 1024／1200／1440／1600／1920 像素和深浅主题下检查工具栏、双盘、侧栏、表格文字及几何位置，容差 2 像素。六种盘面显示状态下比较星座、宫头、两圈星体及文字，最大位置偏差小于 0.001 像素。对应 `scripts/audit/direction-progressions-{layout,wheel}-v313.mjs` 和 `.artifacts/direction-progressions-v313/production-{layout,wheel}/`。这些比较不包括完整外壳或所有盘面图层。
- 手机普通和恒星推运接入 AI 快照刷新及过期结果保护；速度显示读取实际接口 `lonspeed`，并正确标记逆行。320／360／390 像素浏览器视口实际触摸相位选项、星位展开和表格滚动，切换小推运与月长后核对星位、速度和刷新快照；部分选择通过 DOM 事件完成，没有验证手机系统原生选择菜单。记录 `scripts/audit/direction-{progressions,sidereal}-mobile-v313.mjs` 和 `.artifacts/direction-progressions-v313/production-{mobile,sidereal-mobile}-snapshot/report.json`；未在真实手机或桌面壳复测。
- 相关五个前端测试文件 74 项及 TypeScript 检查通过；生产构建使用 esbuild 临时文件拒绝访问时的标准输入回退并保留 CSS 压缩，默认无回退构建未验证，仍有大型资源包提示。生产产物连接本地 Rust 服务后重新通过上述桌面、盘面与手机检查，日志 `.data/progressions-v313-{regression5,tsc4,build1,production-data,production-layout,production-wheel,production-mobile-snapshot,production-sidereal-mobile-snapshot}.log`。恒星推运桌面与其余设置仍需继续核验。

### 恒星推运、岁差和目标日期复核（2026-11-01）

- 固定杭州命盘对照安装版构建 `7d09acb4`：三种月长和三种推运方法的完整接口结果、桌面位置与相位表及快照一致。实际页面切换 Fagan/Bradley、Raman 和一组自定义岁差，各自三种方法的表格、双盘星位和快照一致；另用接口比较 47 种内置岁差和两组自定义值，共 49 组完整结果逐字段一致。记录 `scripts/audit/direction-sidereal-{v313,options-ui-v313,ayanamsa-v313}.mjs` 及 `.artifacts/direction-sidereal-v313/{data1,options-ui3,ayanamsa}/report.json`。其余岁差是接口对照，不等于逐项实点页面。
- 恒星推运快照的「本命盘配置」沿用参考页传入的原始本命盘，其推运结果按恒星黄道计算；如果原盘使用回归黄道，两部分黄道可能不同。此处保留了参考端快照口径，不能将其视为全部按恒星黄道重排的本命数据。
- 1024／1200／1440／1600／1920 像素及深浅主题下，桌面工具栏、双盘、侧栏和表格的主要区域通过 2 像素容差检查；六种盘面显示状态的文字、星体、宫头与相关图层无差异，最大位置偏差小于 0.001 像素。记录 `scripts/audit/direction-sidereal-{layout,wheel}-v313.mjs` 和 `.artifacts/direction-sidereal-v313/{layout1,wheel-lahiri}/`；不代表完整外壳逐像素一致。
- 参考端允许目标日期早于出生日期；原生推运及赤纬推运此前默认拒绝，现计算负年龄天数。新 Rust 回归覆盖普通／恒星黄道两条接口，相关原生测试 57 项通过。出生前、出生时刻、闰日和未来各一组日期时间，桌面及 390 像素手机视口的普通／恒星推运三种方法结果和快照均一致，桌面结果表也一致。手机恒星时间输入增加秒级步长；生产页面复测完整秒数。记录 `scripts/audit/direction-progressions-dates-v313.mjs`、`.artifacts/direction-progressions-v313/dates-{tropical,sidereal}-{desktop1,mobile-final}/report.json` 和 `.data/progressions-v313-{backward-green,rust-regression,dates-sidereal-mobile-final,dates-tropical-mobile-final}.log`。日期通过 DOM 事件输入，未检验手机系统原生时间选择器。
- 最终五个前端测试文件 74 项、TypeScript 检查、Rust 57 项及生产构建通过；生产构建继续使用 esbuild 标准输入回退，原本的临时文件问题和大资源包提示仍在。日志 `.data/progressions-v313-{final-regression,final-tsc,rust-regression,seconds-build}.log`。这些结果限于所列命盘、选项和视口，未在真实手机或 Tauri 桌面壳复测。
- 对不完整响应增加结构校验：桌面普通／恒星推运显示可重试错误，AI 刷新不会发布部分结果或沿用旧快照。修复前的三项回归分别复现面板异常和部分结果被保存；修复后五个文件 77 项通过 `.data/progressions-v313-complete-regression2.log`，TypeScript 检查和生产构建通过 `.data/progressions-v313-incomplete-tsc.log`、`.data/progressions-v313-complete-build.log`。新构建连接隔离 Rust 服务后，手机恒星推运四组日期复验通过 `.data/progressions-v313-dates-sidereal-mobile-validated.log`，桌面普通推运四组复验结果在 `G:/CodexTemp/horosa-progressions-verify/dates-tropical-desktop/report.json`。C 盘空间耗尽曾使一次报告写入失败，最终报告改写至 G 盘；以上均为浏览器视口验证。

### 星历快照与页面复核（2026-11-01）

- AI 刷新使用当前日期、行运开关和食时口径重新请求完整星历，返回正文并持久化；对缺失结果数组、请求失败、换盘和迟到响应使旧快照失效。额外回归复现 AI 请求与随后手动刷新竞争时旧结果覆盖或新结果未保存，现以后启动的计算为准，并检查成功的两种返回顺序与手动刷新失败后的迟到响应。
- 固定杭州命盘，三组日期区间和行运开关下，本端与安装版 `7d09acb4` 的 AI 刷新全文及存储正文一致；脚本 `scripts/audit/direction-ephemeris-snapshot-v313.mjs`，生产页面记录 `G:/CodexTemp/horosa-progressions-verify/ephemeris-production-race-snapshot/report.json`。
- 桌面调整四视图的工具栏、页签、卡片和表格。1024／1200／1440／1600／1920 像素和深浅主题下，逐格比较指定日期的文字与几何，主要区域容差 2 像素、表格单元容差 4 像素；1440 像素另实测滚轮滚动。脚本 `scripts/audit/direction-ephemeris-layout-v313.mjs`，生产页面记录 `G:/CodexTemp/horosa-progressions-verify/ephemeris-production-race-layout/report.json`。此检查不包含全局外壳的像素或颜色一致性。
- 320／360／390 像素浏览器视口实际触摸四个视图与月表入口，并横向滑动每日位置表，检查页面宽度及视图页签不小于 44 像素。日期通过 DOM 事件输入，未验证手机系统原生日期选择器或真实手机；脚本和记录为 `scripts/audit/direction-ephemeris-mobile-v313.mjs`、`G:/CodexTemp/horosa-progressions-verify/ephemeris-production-race-mobile-final/report.json`。
- 相关七个前端测试文件 38 项通过，追加失败时竞态后该测试文件 9 项通过；TypeScript 检查与生产构建通过，日志 `.data/ephemeris-v313-race-{regression,failure-regression,tsc,build}.log`。构建继续使用 esbuild 临时文件拒绝访问时的标准输入回退，默认无回退构建及 Tauri 桌面壳未验证，仍有大型资源包提示。以上仅覆盖列出的命盘、选项和视口，星运其余功能仍需继续核验。

### 日期主限法盘复核（2026-11-01）

- 日期法盘按安装版 3.13 拆分弧算法、几何口径与盘面宫制，采用纪元、日期和时分秒控件；日期、宫制、时间钥匙和方向变化时重算外圈，弧算法和自定义速率编辑本身保留当前外圈，下一次确认或其他触发重算时发送最新设置。可将设置应用到主限表。快照包含本命及主限盘各自的星体与希腊点，刷新返回当前正文；计算中、无完整弧或日期时不发布旧结果。防止旧版源码生成器覆盖新版快照适配。
- 固定杭州命盘和参考端初始时刻，在安装版网页构建 `7d09acb4` 与本端生产页面逐项切换 21 种可用弧算法、12 种宫制、38 种参考端时间钥匙和两个方向，共 73 个状态。每次比较 176 行 AI 刷新文本及本端存储正文，均一致。脚本 `scripts/audit/direction-pdchart-options-v313.mjs`，最终构建记录 `G:/CodexTemp/horosa-progressions-verify/pdchart-production-options-final/report.json`。本端额外保留旧盘使用的 `Placidus_Key`，参考端选择器没有该项；不计入双端界面比较。
- 日期法盘双盘改用参考布局与显示设置，界限环标出上升点和对应界段。实测参考端即使本命盘选择托勒密界，日期法盘接口仍无界系参数，当前界与盘面均显示埃及界；本端按接口返回参数选择界系，未返回时同样回退埃及界。局部回归覆盖缺省及显式返回界系。生产页面 1024／1200／1440／1600／1920 像素的盘面、侧栏及主要控件位置通过脚本容差检查；六种显示状态下比较星座、宫头、两圈星体、相位和文字，最大位置偏差约 0.141 像素。脚本 `scripts/audit/direction-pdchart-{v313,wheel-v313}.mjs`，记录 `G:/CodexTemp/horosa-progressions-verify/pdchart-production/` 和 `pdchart-production-wheel/`。这些检查未覆盖所有盘面图层或全局外壳。
- 320／360／390 像素浏览器视口检查盘面、星位清单、控件尺寸、页面宽度及长选项的完整文字；通过 DOM 事件切换选项，未验证手机原生选择菜单或真实手机。脚本及记录为 `scripts/audit/direction-pdchart-mobile-v313.mjs`、`G:/CodexTemp/horosa-progressions-verify/pdchart-production-mobile/report.json`。
- 相关 14 个前端测试文件 112 项、TypeScript 检查和生产构建通过，日志 `.data/pdchart-v313-{source-regression,source-tsc,source-build}.log`。构建使用 esbuild 临时文件拒绝访问时的标准输入回退，默认无回退构建和 Tauri 桌面壳未验证，仍有大型资源包提示。以上仅覆盖所列命盘、设置与视口；其他日期、交叉组合及星运其余功能仍需核验。

### 日期主限法盘自定义速率与步进补充（2026-11-01）

- 固定杭州命盘，自定义每年度数为 0.001、1.25 和 30 时，参考端编辑后不请求新盘，点击「确定」才以新值计算；本端原先即时重算，现按同样时机处理。四个状态各 176 行 AI 快照逐行一致，生产页面记录 `G:/CodexTemp/horosa-progressions-verify/pdchart-production-timing-final/report.json`，脚本 `scripts/audit/direction-pdchart-custom-v313.mjs`。
- 双端实测以 2024-01-31 23:59:37 为起点，五档步长各向前、向后一步；以 2024-02-29 为起点对年步长各操作一次。发现月底和闰日步进的溢出规则不同，现与参考端一致进入目标月之后的第一天。以 +00:00、+05:30、-05:00 为目标时区，各从出生瞬间之后四分钟退到出生瞬间，再次后退时两端均保留原值；直接修改日期不受此步进限制。脚本 `scripts/audit/direction-pdchart-steps-v313.mjs`，生产页面记录 `G:/CodexTemp/horosa-progressions-verify/pdchart-production-steps-final/report.json`。
- 出生于 1500 年的命盘从 1583-10-10 向前／后按年步进，参考与本端分别落在 1582-10-20 和 1584-10-10，快照一致，生产页面记录 `G:/CodexTemp/horosa-progressions-verify/pdchart-production-steps-historical-final/report.json`。这覆盖改历边界的上述两次操作，不能推广到全部历史日期。
- 自定义速率输入 0、-1、0.0001、31 和空值后失焦，参考端分别调整为 0.001、0.001、0.001、30 和 1；本端改为一致的显示、请求和确认行为。五组确认后的 176 行快照逐行一致，生产页面记录 `G:/CodexTemp/horosa-progressions-verify/pdchart-production-invalid-final/report.json`，脚本 `scripts/audit/direction-pdchart-custom-invalid-v313.mjs`。
- 法盘应用 Placidus（经典）、Koch 和 Naibod 后切换到主限表，再返回法盘；两端 754 条原始结果五字段及表格前 50 行日期一致，均显示「已同步」。此前本端返回时丢失同步状态，现按同一出生盘、成功返回的结果数、计算参数和版本恢复；空结果、旧版本、设置变化或换盘不会误标为同步。生产页面脚本和记录为 `scripts/audit/direction-pdchart-apply-v313.mjs`、`G:/CodexTemp/horosa-progressions-verify/pdchart-production-apply-corrected/report.json`。关联 14 个前端测试文件 123 项通过 `.data/pdchart-v313-apply-regression.log`；这些均为有限样本。
- 上述生产复测使用隔离的 Rust 验证服务 18752。首次预览误连旧的 8090 服务，该服务对同一主限表请求返回 444 条而参考端为 754 条；修正代理后复测通过。部署时必须重新构建并启动对应的现行后端，不能把旧进程当作当前源码。最终 TypeScript 检查和隔离 Vite 构建通过，日志 `.data/pdchart-v313-apply-tsc-final.log`、`.data/pdchart-v313-apply-build.log`；构建继续使用临时文件失败时的标准输入回退并提示大资源包。

### 主限表极点与极地宫始点复核（2026-11-01）

- 对照安装版 `7d09acb4`，修正极点数据缺少天王、海王、冥王、交点和福点，以及部分投影、附加应星、黄纬／真位置和昼夜规则。精神点在日出附近采用原版几何地平昼夜，福点仍沿用自身昼夜缓冲规则。采集 124 组不同投影、类型、时刻、南北半球、极地、恒星黄道及扩展设置的参考接口结果；重新编译的本地服务通过 `/api/v1/predict/native` 对照全部点名、投影和四位数值，见 `scripts/ai-oracle/collect-pd-poles-v313.mjs`、`scripts/audit/direction-primary-poles-native-v313.mjs`、`.data/pd-poles-v313-native-final.log`。样本不是所有输入组合的穷举。
- 极圈内 Swiss 宫制失败时，参考端改用整宫制；本端此前把库的 Porphyry 回退当作成功。修正主限行、释放选星、天球和事件标记共用的宫始点来源，同时按参考端截断上升点在拱极情况下的斜升差。四组极地宫制／黄道与世俗方向的事件行、六项天球坐标和所选事件标记，以及四个释放时刻均通过独立参考样本比较；生成器和测试为 `scripts/ai-oracle/collect-pd-polar-cusps-v313.mjs`、`astro_primary_polar_cusps_v313_tests.rs`，日志 `.data/pd-polar-cusps-v313-green2.log`。本项仅覆盖该极地命盘和所列设置。
- 固定杭州昼盘，双端打开极点列并遍历 14 页，共 680 条的日期、应星与极点显示逐行一致，脚本 `scripts/audit/direction-primary-poles-v313.mjs`，最终记录 `G:/CodexTemp/horosa-progressions-verify/primary-poles-v313-final/report.json`。列开关、影响期输入及持久化也做了双端检查；320／390 像素输入不溢出，1000 像素列浮层与按钮对齐；`scripts/audit/direction-primary-columns-v313.mjs`、`.data/pd-poles-v313-ui-stable.log`。极点请求只在列启用时发出，换盘后旧请求不覆盖新盘，相关组件测试 2 项通过 `.data/pd-poles-v313-vitest-green.log`。
- 同一命盘，两端逐项选择迫星筛选 28 项、应星筛选 15 项，检查菜单内容、结果总数及全部分页中的日期顺序，均一致；组合筛选、年份、清空和分页改变也通过双端操作。脚本 `scripts/audit/direction-primary-{filter-options,table,pagination}-v313.mjs`，记录分别为 `G:/CodexTemp/horosa-progressions-verify/primary-filter-options-v313/report.json`、`primary-table-v313-after-env/report.json`、`primary-pagination-v313-first/report.json`。默认盘没有映点、平行、界、宫始点、恒星或阿拉伯点迫星事件；这些类型筛选的非空结果尚需另行验证。
- 以上桌面页面使用已构建前端和新编译的隔离原生服务；浏览器窄屏检查不等于真实手机或 Tauri 桌面壳验证，也不证明其他命盘及主限设置的全部组合。

### 主限表扩展筛选非空结果与界文字（2026-11-01）

- 启用迫星宫始点、恒星、阿拉伯点及映点、界、平行，并把时间范围设为 20 年后，固定杭州命盘的黄道方向下，双端实际操作 13 个相位、方向及扩展类型筛选。六类扩展均有非空结果：映点／反映点 47、平行／反平行 47、界 89、宫始点 9、恒星 191、阿拉伯点 30。每个筛选的全部分页比较原始事件弧（容差 0.0001 度）、迫星、应星、类别、日期和表格显示，结果一致；恒星本体、冲、左右相位都进入相应筛选。原版字体私有编码按语义转换后比较。
- 对同盘改为世俗方向并启用世界平行与急动，平行族筛选 182 条逐项一致，包含世界平行 48、急动 82、赤纬平行 29、反平行 23。原版平行轴的表格文本与本端在这些结果中一致；此结论只覆盖该盘及所选 Ptolemy／Alcabitius 设置。
- 非空界事件显示对照发现本端使用英文星座名而参考端使用星座符号；现复用项目现有十二星座 Unicode 映射，表格、悬浮信息和手机卡片使用一致的符号。390 像素浏览器视口下，89 条界事件的表格与卡片均显示星座符号且页面无横向溢出；未验证真实手机。生产构建前端连接独立新编译服务 18752 的双端对照脚本 `scripts/audit/direction-primary-extended-filters-v313.mjs`；结果分别为 `G:/CodexTemp/horosa-progressions-verify/primary-extended-filters-v313-production/report.json` 和 `primary-mundane-filters-v313-production/report.json`，手机卡片截图位于前者目录。两组数据仅覆盖上述固定命盘、时间范围和设置。
- 十二星座显示回归及相关测试 4 文件 35 项通过 `.data/primary-term-symbols-v313-green.log`，TypeScript 检查和生产构建通过 `.data/primary-term-symbols-v313-{tsc,build}.log`；构建仍使用 esbuild 临时文件失败时的标准输入回退并提示大资源包。前一轮原生 Western 库完整回归 1239 项通过 `.data/pd-poles-v313-full-western-final.log`。

### 恒星推运岁差逐项界面复核（2026-11-01）

- 固定杭州命盘，使用生产构建和本地 18752 服务，从本端本命设置逐项选择 47 个内置岁差，参考端用同一出生参数切换。每项都核对完整推运接口结果、二次／三次／小推运的两张数据表、双盘内外圈太阳位置及 AI 快照，均一致；位置比较容差为 0.000001 度。这补足先前仅接口对照的岁差选项，仍只覆盖该命盘和目标时刻。脚本 `scripts/audit/direction-sidereal-all-options-ui-v313.mjs`，记录 `G:/CodexTemp/horosa-progressions-verify/sidereal-all-options-ui-v313/report.json`。
- 连续把自定义值从 JD 2451545、23.85° 改为 JD 2433282.5、22.5° 时，参考端原有缓存键未纳入这两个参数：本命参数已改变，但推运及三个双盘仍显示上一次结果；本端自动重新请求。实际观测到二次推运太阳分别为旧值 68.0845042113° 和本端新值 68.7361370208°。为验证新结果，脚本显式重载参考端推运组件及三个方法盘后比较，两组自定义值的完整接口、三种方法表格、双盘太阳位置和快照一致；这不能算参考端自动刷新行为一致。可复现记录为 `G:/CodexTemp/horosa-progressions-verify/sidereal-custom-transition-v313/report.json`，手动介入前的独立记录为 `sidereal-all-options-ui-v313/second-custom-before-reload.json`。本端保留修改自定义参数后及时更新的行为。

### 主限天球时间轴扩展事件与触摸复核（2026-11-01）

- 固定杭州盘、20 年及 4000 像素／年缩放，与安装版 `7d09acb4` 比较真实时间轴：世俗方向启用世界平行和急动的 289 条，以及黄道方向启用界、映点、平行、恒星、阿拉伯点和宫始点的 541 条，逐条比较事件身份、日期、弧、章／点、简写、提示文本与章的位置尺寸，均一致。轴名为 MER／HOR 的平行章按参考端省略轴名，完整提示与无障碍名称保留轴名；修复扩展点缺少参考字体槽位及提示信息不完整的问题。
- 实际滚动并点选十类扩展事件各一例，所选事件和迫星的六项天球坐标及种类与参考一致。世界平行、急动各选一例时，两端天球接口均未提供对应迫星点；本端明确提示缺点，没有绘制该点的推进轨迹。此处核对的是选中事件与点数据，不代表所有轨迹动画或其他命盘全部验证。
- 修复全局 SVG 最大宽度导致放大时间轴被压缩、无法横向滚到远处的问题。参考端的触摸轨道禁止原生滑动；本端支持横向浏览和纵向页面滚动，取消手势时恢复滑动前年龄，不改变选择。320／390 像素 Chromium 触摸模拟分别从轨道和事件章上纵向滑动，页面移动且年龄、选择不变；横向滑动后可点选章，点击空白轨道可定位最近真实事件。保留鼠标拖动与年龄滑杆，并在页面说明触屏操作；未在真实手机或 Tauri 桌面壳验证。
- 生产构建连接新编译的独立 Rust 服务 18752，脚本 `scripts/audit/direction-primary-timeline-parallels-v313.mjs`，记录 `G:/CodexTemp/horosa-progressions-verify/primary-timeline-v313-final-production/report.json` 与 `primary-timeline-extended-v313-final-production/report.json`。关联 6 个前端测试文件 54 项与 TypeScript 检查通过，日志 `.data/primary-timeline-v313-final-{tests,tsc}.log`；生产构建通过 `.data/primary-timeline-v313-final-build.log`，仍使用 esbuild 临时文件失败时的标准输入回退并提示大型资源包。以上是所列设置、样本及浏览器视口的结果。

### 行运容许度及推运页面状态复核（2026-11-01）

- 显示设置补上原版的行运相位容许度 1／2／3／5°；新打开的波斯向运读取此初值，小限法补上 5°。固定杭州盘，以安装版构建 `7d09acb4` 和生产页面逐项设置四档，再进入波斯向运、行星弧、小限、太阳弧、太阳返照、月亮返照及流年七个页面：28 组显示和请求值均一致、请求成功。前四种技法的 16 组完整响应逐字段一致；后 12 组原始响应各有一处 `dirParams.zodiacal` 回显不同（原版 `Tropical`、本端 `0`），仅统一这一等价黄道表示后其余字段一致。原始差异与归一比较均保留在 `G:/CodexTemp/horosa-progressions-verify/transit-orb-v313-complete-production/report.json`，脚本 `scripts/audit/direction-transit-orb-v313.mjs`。
- 先访问七个页面、再把全局初值从 3° 改为 5°，返回各页面均保留各自 3°；波斯向运、行星弧、小限和太阳弧还保留各自日期、步长与表单选项。真实双端操作发现返回小限或太阳弧时，原版会以已编辑的容许度重新计算，行星弧保留此前提交结果；本端分别按此处理。原版行星弧返回时不请求，本端重新请求已提交参数，结果一致，但请求次数不同。
- 手动将目标时区改为西 5 区并切页返回：行星弧保留西 5 区，小限和太阳弧恢复本命的东 8 区，双端请求和完整结果一致。把已访问页面切离、更换为西 5 区新本命并返回，行星弧和太阳弧保留未提交的 4°、采用新本命时区并得到一致的完整响应。证据为 `scripts/audit/direction-timed-revisit-v313.mjs` 及 `G:/CodexTemp/horosa-progressions-verify/timed-natal-{solar,planetary}-v313-production/report.json`。波斯向运换盘状态不在这两项证明范围内。
- 小限法实际选择并提交全部九档容许度及交点逆移开／关，另比较切页返回、提交和更换本命后的请求、完整响应与 AI 快照，共 14 组均一致。换盘回归还修复本端请求多带秒数的格式差异；证据 `scripts/audit/direction-profection-options-v313.mjs` 与 `G:/CodexTemp/horosa-progressions-verify/profection-options-v313-complete-production/options.json`。
- 当本命排盘尚未完成就进入上述四个技法时，页面等待真实命盘返回后再初始化，避免将空盘默认 UTC 时区保存为目标时刻。延迟排盘测试覆盖四技法；320／390 像素 Chromium 触摸模拟检查四档全局设置的选择、持久化、控件高度 44 像素和页面无横向溢出。没有验证手机原生选择菜单、真实手机或 Tauri 壳。
- 关联 15 个前端测试文件 188 项、TypeScript 检查和生产构建通过，日志 `.data/transit-orb-v313-complete-{regression,typecheck,build}.log`；构建继续使用 esbuild 临时文件失败时的标准输入回退，并提示大型资源包。以上是列出的命盘、设置与切换过程，不等于整个星运模块或所有参数组合完成。

### 主限释放框架与界限向运复核（2026-11-01）

- 修复释放框架的 Field Plane：安装版将该组合视为黄道向运，使用零黄纬并标记 `Z`；本端此前误用世俗黄纬和 `M`。以杭州昼盘为例，修复前 16 条事件均与参考不同，首条弧为 5.5095873422°，参考为 5.5486301020°；回归先失败再通过，记录 `.data/release-field-plane-v313-{red,green}.log`。内部响应同时保留所选方向编号。
- 修复释放框架 Topocentric 在应星位于西侧时未使用 3.13 的有符号位置圈极点。Fagan-Bradley 样本修复前参考 15 条、本端 18 条；黄道、世俗及 Field Plane 三种方向分别用安装版完整事件列作回归。其他旧版 Topocentric 样本的六组事件由安装版 3.13 重新采集，其他原有 3.12 选项及定星元数据金标仍保留；采集脚本 `scripts/ai-oracle/collect-release-topocentric-v313.mjs`，失败与通过日志 `.data/release-topocentric-v313-red.log`、`.data/release-framework-v313-regression.log`。
- 固定杭州昼夜、北京恒星黄道及南半球四张命盘，对照安装版 `7d09acb4` 的实际 `/predict/pd` 与新编译的隔离 Rust 服务：释放框架 12 种弧算法与三种方向、界限顺逆各四种内置界表、独立界行四种界表，共 192 组、22,046 条事件，弧按 1e-7 度容差比较，其余字段逐项一致。脚本 `scripts/audit/direction-primary-framework-v313.mjs`，记录 `G:/CodexTemp/horosa-progressions-verify/primary-framework-v313-final/report.json`。这些结果限于所列命盘、选项与默认年限／时间钥匙。
- 生产页面连接新编译服务后，实际选择释放框架的三种方向，分别以回归黄道 Ptolemy 和恒星黄道 Topocentric 比较完整接口事件及表格日期，六组均一致；320／390 像素浏览器触摸模拟下切换方向并提交，卡片正常、页面无横向溢出，控件及提交按钮高度为 44 像素。方向选择通过 DOM 事件完成，未检验手机系统原生选择菜单、真实手机或 Tauri 壳。脚本 `scripts/audit/direction-primary-release-ui-v313.mjs`，记录 `G:/CodexTemp/horosa-progressions-verify/primary-release-ui-v313/report.json`。
- 释放框架相关 Rust 测试 11 项、黄道半弧专项 47 项通过，日志 `.data/release-framework-v313-{regression,semiarc-regression}.log`。普通服务可执行文件当时被另一运行实例占用，普通 `cargo build -p horosa-service` 因无法替换该文件失败；随后通过独立服务示例成功编译并用于以上接口和生产页面复核，日志 `.data/release-framework-v313-example-build.log`。不能由有限样本推断全部主限设置或星运模块已完成。

### 释放与界行所选事件盘（2026-11-01）

- 修复释放事件在相位天球点池没有该行时无法选中、应星位置圈未使用原版点池黄纬，以及纯黄道／赤经直推时迫星方向错误；界行事件不依赖普通相位表的“界”开关，也能按实际界行表解析界点。所选行必须属于当前框架真实事件表，不接受伪造弧；相位天球公共接口的原版行表未被改写。
- 固定 1990-01-04 夜盘，释放三种方向与 12 种弧算法、界行三种方向与四种内置界表（各用 Topocentric／赤经直推）共 60 组，逐组取安装版实际首行送本端事件盘，均返回对应事件弧和两个角色点；安装版天球可用的 65 个本命点坐标、12 组位置圈共 735 个采样点逐项一致。脚本 `scripts/audit/direction-primary-framework-selected-v313.mjs`，记录 `G:/CodexTemp/horosa-progressions-verify/framework-selected-v313-final/report.json`。参考天球对部分界点不提供独立点，不能据此声称全部事件点均与参考直接比较。
- 自定义昼夜界表另对杭州昼夜盘和北京恒星黄道盘，三种方向、两种弧算法共 18 组首行验证：事件弧与可用参考点一致，18 个界点黄经独立按所选界表宽度累加验证；记录同脚本与 `G:/CodexTemp/horosa-progressions-verify/framework-custom-selected-v313-final/report.json`。生产网页实际输入昼夜 JSON，夜盘全部 3 行与安装版一致，选中处女座火星界点为 176°，原生事件盘与页面实际显示一致：`scripts/audit/direction-primary-custom-bounds-event-v313.mjs`、`G:/CodexTemp/horosa-progressions-verify/custom-bounds-event-v313-final4/report.json`。
- 生产页面对释放和界行各三种方向点选实际首行，核验请求的弧、编号、类别、日期、显示点坐标和 WebGL 画布；320／390 像素触摸选择卡片事件，日期和按钮单行、按钮高 44 像素且无页面横向溢出。修正窄屏按钮挤压日期的问题。天球接口在释放／界行设置下仍按原版返回相位事件，页面现明确说明来源，界行切页实测和两框架组件测试通过；未在真实手机或 Tauri 壳复测。脚本 `scripts/audit/direction-primary-framework-event-ui-v313.mjs`，记录 `G:/CodexTemp/horosa-progressions-verify/framework-event-ui-v313-final4/report.json`。
- 主限本命身份加入影响界点或虚点的狮子首界、双子界序、昼夜反转及父亲点燃烧替代设置，变更时拒绝旧选择；新增回归先失败后通过。事件盘相关 Rust 18 项、前端 5 个文件 75 项、TypeScript 检查通过，日志 `.data/framework-selected-v313-regression-final-rust.log`、`.data/framework-event-ui-v313-final3-{vitest,tsc}.log`。生产构建采用 esbuild 临时文件失败时的标准输入回退并有大型资源包提示，默认无回退构建未验证。以上覆盖有限首行、命盘和选项，不代表整个星运模块或全部交叉组合已对齐。

### 多圈主限事件盘（2026-11-01）

- 长年限事件表会返回大于 360° 的真实事件，原生事件盘此前拒绝这些行；现保留完整的有符号弧和应期日期，计算周期化的宫头和星位。前端 RAMC 校验改用正负均有效的模运算，避免大于一圈的正向事件误报不一致。
- 固定杭州 1990 年命盘、黄道 Ptolemy、800 年范围，本端与安装版完整 5,952 行按弧、编号、类别和日期逐行比较一致；同一迫星／应星的五个重复事件覆盖约 −720° 到 +720°，本端分别保留原弧和日期，推进 RAMC、宫头与星体坐标按周期一致。生产页面通过年份筛选实际选中 +720.268444° 和 −720.218533° 两行，两者与安装版事件表一致，页面显示对应完整弧并生成 WebGL 画布。证据 `scripts/audit/direction-primary-multirev-v313.mjs`、`G:/CodexTemp/horosa-progressions-verify/multirev-v313/report.json`；参考表对照不等同于对安装版事件盘的每个坐标直接比较。
- 事件盘 Rust 测试 19 项、相关三文件前端测试 59 项、TypeScript 检查和生产构建通过；新五行周期测试单独复验通过。日志 `.data/multirev-v313-{rust-tests,focused-final,vitest,tsc,web-build,audit}.log`。生产构建使用 esbuild 标准输入回退并提示大资源包；未验证默认无回退构建、真实手机或 Tauri 壳。

### 主限扩展设置与黄道直推复核（2026-11-01）

- 释放和界行框架现在保留并传递扩展设置：相位侧、传统逆向、相位点黄纬、忽略黄纬、月亮视差及真位置。固定杭州昼盘，两个框架各三种方向分别比较默认、各选项及组合，共 60 组完整事件表；每组再比较选中首行的两个角色点，其中安装版天球提供的点才直接比较六项坐标。脚本 `scripts/audit/direction-primary-framework-extra-v313.mjs`、日志 `.data/framework-extra-v313-api.log`。这不表示安装版未提供的界点已完成直接坐标对照。
- 生产页面与安装版实际设置上述组合；释放和界行分别得到 16、38 条一致的事件，并向选中事件传递设置。320／390 像素浏览器触摸模拟分别在释放／界行中设置、提交并重开扩展面板，核对保留的选项、44 像素控件及页面宽度；选择框使用 DOM 事件，未验证手机原生选择菜单。脚本 `scripts/audit/direction-primary-framework-extra-{ui,mobile}-v313.mjs`，记录 `G:/CodexTemp/horosa-progressions-verify/framework-extra-{ui,mobile}-v313/report.json`。相关前端八文件 118 项通过 `.data/framework-extra-v313-regression.log`。
- 修正纯黄道（斜升差）与赤经直推的对象范围、传统／新式逆向、相位侧筛选，以及南半球、本命点和天球坐标来源。安装版采集的 66 组完整事件表及其中 36 组天球点、位置圈和坐标作为独立样本，102 项 Rust 测试通过 `.data/legacy-options-v313-direct-regression.log`；样本包括南半球、恒星黄道、站心月亮、交点、福点和相位点黄纬。固定杭州命盘还比较两种投射各十组默认和扩展设置的事件表及天球点，均一致，记录 `G:/CodexTemp/horosa-progressions-verify/remaining-projections-after-legacy-v313/report.json`。
- 生产页面与安装版逐项检查两种算法在黄道方向下的扩展控件禁用状态，选择左旋、新式逆向、月亮视差与真位置后，全部分页分别比较纯黄道 453 行、赤经直推 467 行显示，均一致；AI 快照各有相同数量事件，选中事件盘和天球请求保留选项。320／390 像素浏览器视口检查扩展设置保留及页面宽度，选择与打开使用 DOM 事件。脚本 `scripts/audit/direction-primary-direct-zodiacal-ui-v313.mjs`，记录 `G:/CodexTemp/horosa-progressions-verify/direct-zodiacal-{zodiacal,ra_direct}-ui-v313/capture.json`；该页没有对所有事件盘坐标或真实手机作比较。
- Horosa 原方法加入相位侧筛选，并使事件盘和天球使用参考端的相应点池，保留之前设置的黄纬、视差与真位置。安装版 17 组事件与天球样本对应的 33 项 Rust 测试通过 `.data/legacy-options-v313-third.log`；固定杭州盘的十组默认及扩展设置接口对照也通过上述记录。生产页面实际保留设置并选择右旋，297 条事件及首行两个事件点的六项本命坐标与安装版一致；320／390 像素触摸清除保留的真位置和月亮视差，清除后选项变为禁用且面板无横向溢出。脚本 `scripts/audit/direction-primary-legacy-options-ui-v313.mjs`，记录 `G:/CodexTemp/horosa-progressions-verify/legacy-options-ui-v313-final2/report.json`。
- 事件盘 Rust 回归 19 项、主限相关前端两文件 55 项和 TypeScript 检查通过，日志 `.data/legacy-options-v313-{event-regression-real,ui-regression-final2,tsc-final}.log`。隔离 Vite 构建通过 `.data/legacy-options-v313-web-build-final.log`，使用 esbuild 临时文件失败时的标准输入回退并提示大型资源包。以上均为所列有限命盘、选项与视口，不代表全部主限组合、真实手机、Tauri 壳或整个星运模块已完成。

### 派生盘斗柄郭氏七十四星（2026-11-01）

- 谐波、龙首与迁移派生盘启用此前禁用的「斗柄郭氏七十四星」制式，按安装版口径计算立春、斗柄赤经、二十八宿不等宽起界、虚星及置宿；窄屏起界表可横向滚动以保留数值完整。
- 从安装版构建 `7d09acb4` 的服务采集 17 组独立金标，涵盖三种派生盘、立春前后一秒、恒星黄道、南半球、跨纪元、历史和未来日期，以及布尔和字符串制式参数。Rust 测试逐项比较 28 宿、28 虚星、两组 12 星座环和返回星体置宿，坐标容差 0.0003°；全部派生盘相关 Rust 测试 16 项通过。采集脚本和金标为 `scripts/audit/collect-direction-guo74-v313.mjs`、`rust/horosa-western/test-data/direction-guo74-v313.json`。
- 固定北京命盘，在连接隔离 Rust 服务的生产页面分别切换三种派生盘，28 宿坐标和星体置宿与安装版接口对照一致，并检查页面 28 行起界值及置宿数量。320／390 像素浏览器视口无页面横向溢出，制式选择框高 44 像素，截图复核表格数值不再断行。选择通过 DOM 事件完成；没有验证手机系统原生选择菜单、真实手机或 Tauri 壳。脚本和记录为 `scripts/audit/direction-guo74-mobile-v313.mjs`、`.data/guo74-v313-temp/mobile-final/report.json`。
- 对应前端测试文件 4 项、TypeScript 检查和生产构建通过。构建使用 esbuild 临时文件拒绝访问时的标准输入回退并有大型资源包提示，默认无回退构建未验证。以上证据限于所列样本与页面状态，不能推断所有派生盘选项或整个星运模块已完成。

### 派生盘其他二十八宿制式补充（2026-11-01）

- 修复南半球翻盘错误旋转距星赤经，保留参考端只旋转黄经的行为；荀爽年修正和古法随岁差改用出生地民用年份。所有制式补充返回原版始终生成的 `su28Adjust` 和 `su28Virtual`，开禧口径的宿界岁差与原始距星的实际恒星黄道上下文分开计算。
- 安装版 `7d09acb4` 采集 84 组独立样本，覆盖其余八种制式、三种派生盘、南北迁移、南半球出生、恒星黄道、历史日期、公元前后跨年及三种古法／两种锚定设置。逐项比较每组 28 条实际宿界、28 条调整宿界、28 条虚拟宿界的身份、坐标与属性，以及各星体置宿；坐标容差 0.0003°，跨年年修正另以 0.000001° 验证。加上斗柄独立样本，派生盘相关 Rust 回归 20 项通过。采集脚本和金标为 `scripts/audit/collect-direction-su28-v313.mjs`、`rust/horosa-western/test-data/direction-su28-v313.json`。
- 最终生产页面连接新编译的隔离服务，分别在谐波、龙首和迁移盘切换九种制式、古法三算法及随岁差开关、赤道回归两种锚定，共 57 个操作状态；每次对照安装版接口的三组宿界及星体置宿，并核对页面全部 28 行宿界文字，均一致。320／390 像素浏览器视口页面无横向溢出、制式选择框高 44 像素；选择通过 DOM 事件完成。脚本和记录为 `scripts/audit/direction-su28-mobile-v313.mjs`、`.data/guo74-v313-temp/su28-mobile/report.json`。
- 这些是所列样本和浏览器视口的验证，不等于所有出生参数、真实手机、Tauri 桌面壳或整个星运模块已对齐；生产网页沿用上一节的标准输入回退构建。

### 派生盘快照、相位和落宫（2026-11-01）

- 调波、龙盘和重置盘的 AI 快照使用当前真实盘对象，来源与本命档案关联；重算中或请求失败时旧快照不可用，迟到的旧响应不能覆盖新结果。旧版未标记来源的快照不再挂入其他命盘。
- 三种盘的标准／立即／星座相位改为原版按星体分组的结构，保留相态、顺序和未四舍五入误差；同时校正二十七宿标签、宫头前移、宫位和宫内星体顺序，以及迁移盘映点。宫头按原版黄经排序，宫主按上升星座起算。
- 安装版 `7d09acb4` 实际服务采集 26 组，涵盖三种盘、多种谐波、南半球、历史与恒星黄道、虚点、四种相位体系、简化容许度、自定义星轨、对象列表以及宫头前移 0／1／3／5 度。逐行比较三张相位表、各星体二十七宿与落宫、12 宫排序与宫主／宫内星体及映点，数值容差 0.0003°；采集脚本和金标 `scripts/ai-oracle/collect-derived-aspects-v313.mjs`、`rust/horosa-western/test-data/direction-derived-aspects-v313.json`。派生盘相关 Rust 21 项和四个相关前端测试文件 38 项通过。
- 连接新编译隔离服务的生产页面，验证三种盘快照中的星位、宫头顺序、海王星落宫、映点以及三类相位示例来自实际响应；AI 选择器三项均就绪并挂载各自正文，参数重算、失败及迟到请求检查通过。脚本与结果 `scripts/audit/direction-derived-snapshot-v313.mjs`、`.data/derived-snapshot-v313-audit/report.json`。
- 上述对照只覆盖列明字段与样本；其他星体属性和全部配置组合仍需逐项核对，不能据此认定完整派生盘或整个星运模块已对齐。页面验证为浏览器视口，未验证真实手机或 Tauri 壳。

### 本命古典设置传递与派生盘恒星映点（2026-11-01）

- 从档案自动创建星运本命基准时，按安装版新盘规则读取全局古典计算设置，并在有效时带入自定义昼夜界表；夜表无效时沿用昼表，昼表无效或缺失时回退默认界系。已有本命盘保留其随盘设置。手动重排时，顶层随盘参数优先于旧的嵌套选项，防止界系、三分和映点设置被旧值覆盖。
- 谐波、龙首和迁移盘继承本命盘中平面或 `options` 内的恒星轨档、平轨值和映点容许度；在当前盘中的修改仅作用于该盘，切盘首个请求使用新盘设置。依据安装版 `LIST_ANGLES` 修正派生恒星表角点顺序为上升、中天、下降、天底。
- 使用重新编译的隔离服务及生产网页，恢复带嵌套古典选项的真实本命盘，三种派生盘分别检查星等轨档／映点 3°和恒星平轨 2°／映点 0.5°，与安装版逐行比较恒星及映点表，六组通过；脚本 `scripts/audit/direction-derived-inherited-orbs-v313.mjs`，记录 `.data/derived-inherited-orbs-v313-final/report.json`。
- 另以自动本命验证托勒密界与自定义界（无效夜表）两组，再恢复一张顶层与嵌套值冲突的存档并实际重排。三组均核对页面发出的本命及谐波参数、恒星与映点表和七政尊贵字段，后者与安装版逐项比较；脚本 `scripts/audit/direction-auto-classical-v313.mjs`，记录 `.data/auto-classical-v313-audit/report.json`。相关四个前端测试文件 26 项、恒星角点顺序 Rust 回归及 TypeScript 检查通过，隔离生产构建完成并提示既有大资源包。
- 这些验证只覆盖上述命盘和参数组合以及浏览器页面，不代表所有星运选项、真实手机或 Tauri 桌面壳已经完成验证。

### 派生盘古典状态与关系数据补充（2026-11-01）

- 谐波、龙首及迁移盘在派生后的星位上重算尊贵、主宰、月相、日下状态和月亮空亡；接纳与互容使用该盘实际昼夜及界、三分表，修正迦勒底昼夜界反用及发光体容许度百分比解析。迁移结果不再附带参考接口未提供的包围表。
- 安装版 `7d09acb4` 采集 69 组星体尊贵及主宰字段，逐星比较分值、尊贵、宫主、宰制及月相；涵盖三种派生盘、内置界系、自定义昼夜界及无效夜表回退、三分与交点设置。另 145 组逐行比较接纳、互容和赤纬平行，以及逐星日下和月亮空亡，包含六种空亡口径、三种盘各自实际空亡与燃烧豁免例子、弱接纳、相位轨和发光体加成。采集脚本 `scripts/ai-oracle/collect-derived-{dignity,relations}-v313.mjs`，金标 `rust/horosa-western/test-data/direction-derived-{dignity,relations}-v313.json`。样本并不覆盖每种空亡口径的真假两侧或所有输入交叉组合。
- 新编译的隔离服务连接已有生产页面，三种盘及一次重算分别检查十颗行星的尊贵表每列与实际响应一致；七政古典状态、AI 挂载及重算、失败和迟到请求保护也通过。脚本 `scripts/audit/direction-derived-snapshot-v313.mjs`，记录 `.data/derived-relations-v313-final/report.json`。仅为浏览器视口和所列命盘，未验证真实手机或 Tauri 壳。

### 派生盘野逸、留驻与快照口径（2026-11-01）

- 补齐七政野逸和星体留驻状态。参考端谐波／龙首盘沿用初始化时的本命相位缓存，野逸并非按变换黄经重算；迁移盘按迁移位置初始化。留驻支持关闭、距留点一日、距留点黄经两分、绝对日速和相对均速四种算法；页面继承随盘选项，支持调整，并在单盘显示 S／D 标记。
- 安装版 `7d09acb4` 独立采集 178 组，逐星比较野逸与留驻字段的值和有无，包括三种盘、各种留驻口径、相位容许度体系和自定义对象。样本含 127 处野逸、41 处 S、4 处 D；采集脚本与金标为 `scripts/ai-oracle/collect-derived-feral-station-v313.mjs`、`rust/horosa-western/test-data/direction-derived-feral-station-v313.json`。全部派生盘金标回归 27 项通过。
- 修正派生盘 AI 快照未声明平面参数中非默认古典口径的问题，并传入本次实际计算请求，避免设置调整后仍标注旧本命设置。生产页面连接新编译隔离服务，分别用水星 S 和 D 两张命盘检查三种盘，每张另切换一种留驻算法：逐星与安装版接口比较状态，并核对盘面标记、野逸及留驻口径进入快照。320／390 像素视口控件高 44 像素、页面无横向溢出；选择以 DOM 事件完成。脚本 `scripts/audit/direction-derived-station-v313.mjs`，记录 `.data/derived-station-v313-final-{s,d}/report.json`。
- 前端相关测试 23 项、共享返照显示测试等共 85 项及 TypeScript 检查通过；生产构建完成，使用 esbuild 临时文件拒绝访问时的标准输入回退，并有既存大资源包提示。样本未涵盖所有参数交叉组合；页面测试未验证手机原生选择菜单、真实设备及 Tauri 桌面壳。

### 派生盘时间及北方恒星字段补充（2026-11-01）

- 谐波、龙首、迁移盘补上星期、日主、时主、日出和日落，复用本命盘的原版时间算法；迁移盘以实际迁移地计算。安装版 `7d09acb4` 采集 54 组，逐字段比较三种盘、行星时制、真／平／钟表时间、历史、恒星黄道、极地及迁移地点。采集和金标为 `scripts/ai-oracle/collect-derived-time-v313.mjs`、`rust/horosa-western/test-data/direction-derived-time-v313.json`。
- 派生盘接入全局盘面显示设置，包括时主／日主、星体和相位。生产网页在手机及桌面入口对照三种盘的五个字段、盘心文字与 AI 快照；关闭盘心文字不触发重算。320／390／1440 像素视口无横向溢出，记录 `scripts/audit/direction-derived-time-v313.mjs`、`.data/derived-time-v313-audit/report.json`。窄屏盘心文字与相位线可能重叠；未验证真实手机或 Tauri 壳。
- 补齐北斗、北极列表及岁差标识；修正郑氏模式下空的 `siderealAyanamsa` 未回退 `ayanamsa` 的问题。南半球显示旋转仅改变恒星黄经，保留实际方位和高度，派生盘 67 颗恒星及共享本命盘路径也按此规则修正。安装版采集 51 组，在三种盘、回归／恒星黄道、郑氏、多个岁差、南北半球、跨地点迁移与历史样本中，逐条比较北斗、北极和 67 颗恒星的完整字段（角度容差 0.0003°）。采集和金标为 `scripts/ai-oracle/collect-derived-polar-stars-v313.mjs`、`rust/horosa-western/test-data/direction-derived-polar-stars-v313.json`，Rust 对照见 `.data/derived-polar-stars-v313-final.log`；本命盘 13 项通过、1 项既有 ULP 差异测试仍忽略，见 `.data/kinperchart-south-stars-v313-final.log`。
- 上述样本不证明所有日期或参数组合一致，不能据此认定完整派生盘或整个星运模块已完成。

### 派生盘二十八宿完整恒星记录（2026-11-01）

- 九种宿制的真实距星补充星等、方位及真／视高度；虚拟宿界补充原版零值的地平坐标和速度字段。南半球旋转时，本命盘的二十八宿真实恒星也保留未旋转的实际地平坐标。
- 安装版 `7d09acb4` 采集 55 组、三种列表共 4,620 条记录，覆盖九种制式、古法算法／岁差、两种锚定、南北半球、迁移、恒星黄道及历史日期；逐字段核对，角度容差 0.0003°。金标和采集脚本为 `rust/horosa-western/test-data/direction-derived-su28-fields-v313.json`、`scripts/ai-oracle/collect-derived-su28-fields-v313.mjs`，Rust 日志 `.data/derived-su28-fields-v313-run1.log`。共享本命盘相关 14 项通过、1 项既有 ULP 差异测试忽略，见 `.data/kinperchart-south-all-stars-v313-final.log`。
- 重新编译的独立服务连接生产网页，三种派生盘共 57 个操作状态逐字段比较三组 28 条记录，并核对页面宿界文字；320／390 像素浏览器视口无横向溢出，控件高 44 像素。脚本与记录 `scripts/audit/direction-su28-mobile-v313.mjs`、`.data/derived-su28-complete-v313-production/report.json`。时间字段、盘心文字和快照也在该新服务重新通过，记录 `.data/derived-time-v313-recheck/report.json`。
- 这些证据限于所列样本和浏览器视口，未验证真实设备或 Tauri 桌面壳。其他参数交叉组合和星运余项仍需核验。

### 保存命盘黄道与小限回归边界复核（2026-11-01）

- 读取保存命盘时，将 `Tropical`／`Sidereal` 与对应的数值黄道识别为同一输入；编辑星运本命基准时恢复原黄道及岁差。太阳／月亮返照和流年请求保留参考端的黄道名称回显，避免把恒星盘误当回归盘。相关七个前端测试文件 85 项通过，`.data/radix-zodiac-name-v313-regression.log`；TypeScript 检查和生产构建通过，构建沿用 esbuild 临时文件拒绝时的标准输入回退并提示大型资源包。
- 连接新编译服务的生产页面，对杭州盘四档行运容许度及波斯向运、行星弧、小限、太阳弧、太阳返照、月亮返照和流年七个入口，28 组请求和完整响应与安装版 `7d09acb4` 逐字段一致；访问后修改全局初值，七个已访问页面均保留原值。320／390 像素浏览器触摸模拟下设置控件无页面横向溢出。另以真实排盘生成的模拟保存档案恢复恒星黄道和 Raman 岁差，七个入口请求和完整响应一致。脚本 `scripts/audit/direction-transit-orb-v313.mjs`，记录 `G:/CodexTemp/horosa-progressions-verify/transit-orb-v313-tropical-final-raw/report.json` 与 `radix-zodiac-name-v313-saved-production-final/report.json`。保存档案响应由测试注入；这不是持久化数据库或真实手机验收。
- 修正小限计算：参考端搜索太阳回归时使用已清除临时上下文后的默认 Lahiri 岁差，整年数以实际前一次太阳回归为界。此前周年附近可能相差 30°，非默认岁差也可能出现偏移。17 组出生前后、精确回归附近、平均周年与真实回归之间及 Lahiri／Raman／Fagan 样本，完整接口响应逐字段一致；另比较 47 个内置岁差和两组自定义岁差，49 组结果均一致。脚本 `scripts/audit/direction-profection-boundary-v313.mjs`，记录 `G:/CodexTemp/horosa-progressions-verify/profection-ayanamsa-v313/report.json`；Rust 回归样本 `rust/horosa-service/test-data/profection-boundary-v313.json`，新增测试和原小限金标测试均通过。
- 实际双端页面输入两个周年边界时刻，参考页太阳位置、本端盘面太阳位置及完整响应一致，脚本 `scripts/audit/direction-profection-boundary-ui-v313.mjs`，记录 `G:/CodexTemp/horosa-progressions-verify/profection-boundary-ui-v313/report.json`。这些岁差比较除 Raman 页面样本外为接口级验证，不代表所有设置组合或全部星运功能已完成。

### 主限年数输入边界（2026-11-01）

- 桌面和手机的年数统一按参考端取整并限制为 1—3000，恢复存盘时也使用同一整数规则。此前输入 12.5 时显示 12.5 但实际请求 13，输入 0 则跳到 100；现在显示和请求一致，超范围内容在编辑期间可保留，失焦后收敛。
- 安装版 `7d09acb4` 与本端生产页面实际输入 12.4、12.5、0、−1、3001 和空值，失焦后的值一致；清空时本端允许保留空白直到失焦，参考端立即显示 1。固定杭州盘分别按 1 年与 13 年计算，完整事件行与参考接口一致（弧容差 1e-7 度）。320／390 像素浏览器触摸模拟打开和提交参数，输入框与提交按钮均高 44 像素、页面无横向溢出。输入通过浏览器键盘事件完成，未验证手机系统键盘、真实设备或 Tauri 壳。脚本 `scripts/audit/direction-primary-year-input-v313.mjs`，记录 `G:/CodexTemp/horosa-progressions-verify/primary-year-input-v313-production-touch/report.json`；修复前证据 `primary-year-input-v313/report.json`。
- 前端相关三个测试文件共 26 项及 TypeScript 检查通过；生产构建成功，沿用 esbuild 临时文件受拒时的标准输入回退并提示大型资源包，日志 `.data/primary-year-input-v313-{red,green,tsc,build}.log`。这些结果限于所列输入、命盘与浏览器视口。

### 主限自定义时钥输入边界（2026-11-01）

- 主限表桌面与手机参数面板保留小数编辑，失焦时将自定义速率限制在 0.001—30；清空后显示默认 1.00，同时保留未指定速率的请求语义。主限表应用空值后进入日期法盘，默认速率仍标记为已同步。此前越界文本与实际后端速率可能不同，清空后的同步状态也会丢失。
- 安装版 `7d09acb4` 和本端生产页面实际输入 2.5、0.25、0.005、0.0001、0、−1、31 与空值，失焦后的显示一致；编辑期间清空时参考端立即显示 1，本端允许空白直至失焦。固定杭州盘提交 0.005、30 和未指定速率，三组完整事件各 680 行与参考接口一致（弧容差 1e-7 度）。320／390 像素浏览器触摸模拟提交 0.001 和 2.5，结果也一致，输入与提交控件高 44 像素、页面无横向溢出。输入通过浏览器键盘事件完成；未验证手机系统键盘、真实设备或 Tauri 壳。脚本 `scripts/audit/direction-primary-custom-key-input-v313.mjs`，记录 `G:/CodexTemp/horosa-progressions-verify/primary-custom-key-input-v313-production/report.json`。
- 相关五个前端测试文件 74 项、TypeScript 检查和生产构建通过，日志 `.data/primary-custom-key-sync-v313-{green,tsc,build}.log`。构建使用 esbuild 临时文件受拒时的标准输入回退并提示大型资源包；以上为有限输入、命盘和浏览器视口的验证。

### 行星年龄盘面及年龄边界复核（2026-11-01）

- 桌面单盘及年龄列表按安装版调整分栏、盘心、相位字形、颜色、表格和选中态；修正隐藏度数时逆行符号的径向位置与界限环字号。该盘面启用参考主题色，相关相位和文字定位修正也由共用圆盘使用。
- 固定杭州本命盘，生产页面对照安装版 `7d09acb4`：1024／1200／1440／1600／1920 像素下，检查轮心、半径、年龄栏、选档、表格及相位文字；深浅主题的轮廓、文字颜色、选中态和行星配色选项均通过脚本容差。另在 1024／1440 像素、两种主题下比较 16 个盘面状态，包括相位、星体、宫头、四角、度数、符号盘、方向、配色、界、刻度、二十七／二十八宿、角宫三元组、时主和 RAMC；每个状态比较非空 SVG 文字的内容、坐标（2 像素）、方向（1 度）、字号（1 像素）、字重、填充及描边。脚本 `scripts/audit/direction-planetary-ages-{layout,display}-v313.mjs`，记录 `G:/CodexTemp/horosa-progressions-verify/planetary-ages-layout-v313-production-final/report.json` 和 `planetary-ages-display-v313-production-final-{1024,1440}/report.json`。并未覆盖所有线条路径或其他命盘组合。
- 原页面跨生日后切换年数档会重新计算年龄，本端此前保持首次渲染的年龄，且与刷新快照不一致。现每次重新渲染按当前时钟计算。模拟时钟逐一跨过 4／14／22／41／56／68 岁交界，交界前一秒及交界时各切换一次选档；生产页面年龄、主政阶段与完整刷新快照均和参考一致。脚本及记录 `scripts/audit/direction-planetary-ages-boundary-v313.mjs`、`G:/CodexTemp/horosa-progressions-verify/planetary-ages-boundary-v313-production-final/report.json`，修复前记录 `planetary-ages-boundary-v313-production-red2/report.json`。这不表示页面在完全没有重渲染时会自动刷新。
- 深浅主题下实际触摸四档，检查持久化、高亮、释义、320／390／768 像素布局及表格；320／390 像素展开星体位置清单，12 项星座、度分和逆行与参考盘对象一致，展开控件及年数按钮均高至少 44 像素。320 像素另验证隐藏度数、隐藏星体和只选择日月的清单变化。证据 `scripts/audit/direction-planetary-ages-v313.mjs`、`G:/CodexTemp/horosa-progressions-verify/planetary-ages-options-v313-production-{light,dark}/report.json`；盘面在窄屏文字较小，可通过清单查看星体位置。只在 Chromium 模拟触摸，未验证真实设备或 Tauri 壳。
- 七个相关前端测试文件首次并行回归 135 项通过、1 项返照相位测试失败；该测试单独重跑两项及其完整文件 75 项均通过，未复现失败。类型检查和隔离生产构建通过，日志 `.data/planetary-ages-boundary-v313-{regression,return-recheck,return-full-recheck,tsc,build}.log`；构建使用 esbuild 临时文件失败时的标准输入回退并有大型资源包提示。这些是所列功能和有限样本的证据，星运其余选项仍待核验。

### 星运共享盘面美术及手机位置清单（2026-11-01）

- 盘面美术设置与本命设置共用，行星年龄、十年大运、产前朔望、太阳／月亮返照和流年法单盘随五种样式切换；月亮同月第二返照单盘也跟随设置。返照与流年对比盘保持圆盘。设置切换不重新请求计算。南印度盘按实际短边判断紧凑布局，调整星座符号尺寸；桌面返照／流年方盘的内容框按参考端区分深浅主题。
- 安装版 `7d09acb4` 与生产页面固定杭州盘对照：行星年龄在深浅主题下比较经典圆盘存在性及四种方盘的默认、隐藏星体、隐藏度数、仅选日月和灵点、空选择共 42 状态，逐项比较宫号、星座和星体内容、位置及部分颜色样式（2 像素容差）；`scripts/audit/direction-planetary-ages-wheel-art-v313.mjs`、`G:/CodexTemp/horosa-progressions-verify/planetary-ages-wheel-art-v313-production/report.json`。空选择在参考端表示不过滤，非隐藏所有星体。
- 十年大运、产前朔望、太阳／月返照及流年法的 8 个单盘视图，在 1024／1440／1920 像素及四种方盘共 96 状态，比较盘框位置尺寸（2 像素）、宫号／星座／星体内容和矩形位置（3 像素），切换未发生网络请求；最终构建改动手机清单后，对太阳返照两种方盘 12 状态重新抽测。脚本 `scripts/audit/direction-wheel-art-shared-v313.mjs`，记录 `G:/CodexTemp/horosa-progressions-verify/direction-wheel-art-shared-v313-production-final/report.json`、`direction-wheel-art-production-final3-smoke/report.json`；深浅主题外框样式另比较太阳返照实例。实测同月第二返照也加入另一组对照。
- 上述五入口在 1440 像素、深浅主题及四种方盘下比较默认和四种星体显示设置，共 360 状态（含真实 2026 年 7 月第二次月返照），逐项检查盘内文字、位置、部分颜色及不重新请求，脚本 `scripts/audit/direction-wheel-art-shared-options-v313.mjs`，记录 `G:/CodexTemp/horosa-progressions-verify/direction-wheel-art-shared-options-v313-production2/report.json`。首次浅色状态在主题过渡过程中采样，颜色出现暂态差异；等待过渡结束后完整重跑通过。对比盘对照仅检查四种设置切换前后自身圆盘内容不变和移动容器范围，不证明两端双盘所有绘图细节相同；`scripts/audit/direction-wheel-art-comparison-v313.mjs`、`direction-wheel-art-comparison-v313-production2/report.json`。
- 320／390／768 像素生产页面检查 60 个方盘的可见范围、默认 12 星体是否裁切及切换无请求；320／390 像素触摸展开位置清单，选日月时包含上升／天顶及完整度分，空选择时逐条核对盘面与清单 64 或 65 项。星体仅提供星座和度数而无黄经时，手机清单现在与方盘一致；组件测试先失败后通过。行星年龄另有 12 个方盘及触摸切换检查。证据 `scripts/audit/direction-wheel-art-shared-mobile-v313.mjs`、`G:/CodexTemp/horosa-progressions-verify/direction-wheel-art-shared-mobile-v313-final/report.json`、`planetary-ages-wheel-art-mobile-v313-final/report.json`。密集方盘可能需要查看清单；此为 Chromium 触摸模拟，未验证真实设备或 Tauri 壳。
- 相关五个前端测试文件共 48 项、TypeScript 和最终隔离生产构建通过；日志 `.data/direction-wheel-art-shared-v313-regression-final.log`、`.data/direction-wheel-art-shared-v313-tsc-final.log`、`.data/direction-wheel-art-shared-v313-build-final3.log`。构建使用 esbuild 临时文件受拒时的标准输入回退并提示大资源包。各项验证限所列命盘、显示状态及视口，尚不能认定星运其他功能或全部组合完成。
- 补充手机快捷切换实测：此前产前朔望页的切换按钮被通用样式隐藏；已恢复该页手机控制，320／390 像素触摸五个入口的南印盘切回经典圆盘，按钮高度和宽度不小于 44 像素、设置持久化且不发起请求；同时复查方盘范围及清单。修复前 `G:/CodexTemp/horosa-progressions-verify/direction-wheel-art-shared-mobile-v313-cycle-red/report.json` 两项失败，最新生产构建通过 `direction-wheel-art-shared-mobile-v313-cycle-final/report.json`，日志 `.data/direction-wheel-art-shared-v313-build-final4.log` 和 `.data/direction-wheel-art-shared-mobile-v313-cycle-final.log`。桌面参考图与真机不在此项触摸测试范围。

### 返照和流年双盘星位来源（2026-11-01）

- 参考双盘在返照／天象处于内圈时读取完整 `dirChart`，处于外圈时读取响应中的 `chart`。两者在实际太阳返照中上升点可相差约 0.008 度，跨过显示分钟边界。现在太阳返照、月亮返照、同月第二返照及流年对比盘分别按对应来源绘制；手机位置清单同步采用当前圈的来源。缺少外圈数据时保留现有完整盘回退。
- 固定杭州本命盘，生产页面与安装版 3.13 构建 `7d09acb4` 在 1440 像素比较太阳、月亮第一次及第二次返照和流年对比盘；两种内外圈顺序各测六种显示状态，共 48 项。逐项比较星座／宫头／两圈星体文字的位置、颜色、字号、旋转及盘内资料，并比较相位符号位置和样式；位置误差最大约 0.000101 像素，0 项失败。参考 SVG 在比较时调整为本端相同的绘图区大小；流年时间先同步到同一秒。这不覆盖其他命盘、全部 SVG 路径或所有开关。脚本 `scripts/audit/direction-return-double-wheel-v313.mjs`，记录 `G:/CodexTemp/horosa-progressions-verify/return-double-wheel-v313-production-final/report.json`。
- 320／390 像素 Chromium 模拟触摸及实际响应核验上述四个视图的内外圈与手机位置清单，共 16 状态，切换无额外请求。太阳返照样本的上升点内圈显示 7°13′、外圈显示 7°14′，分别与各自响应及盘面一致。脚本 `scripts/audit/direction-return-double-mobile-v313.mjs`，记录 `G:/CodexTemp/horosa-progressions-verify/return-double-mobile-v313-production/report.json`。未验证真实手机和 Tauri 壳。
- 六个相关前端测试文件 72 项通过，TypeScript 检查与隔离生产构建通过；日志 `.data/return-double-source-v313-{regression,tsc-final,build}.log`。构建使用临时文件受拒时的标准输入回退，仍有大资源包提示。这些结果不代表整个星运模块及其选项全部完成。
- 补充整宫制：修改星运本命基准并原生重排后，出生信息曾以斜杠格式显示；现在发给重排盘的 `birth` 使用参考端的连字符格式。杭州太阳返照在整宫制下比较两种内外圈及六种显示状态共 12 项，星座／宫头／星体文字、相位符号与盘内资料一致，最大位置误差约 0.000069 像素；比较脚本将 −180° 和 180° 识别为同一旋转。先失败的日期格式组件测试修复后，相关三个文件 49 项、TypeScript 和隔离生产构建通过。最终生产页面对照见 `G:/CodexTemp/horosa-progressions-verify/return-double-whole-sign-v313-production-final/report.json`，构建与回归日志 `.data/return-wholesign-v313-build.log`、`.data/direction-radix-birth-format-v313-green.log`。构建使用上述标准输入回退并提示大资源包；这只覆盖该命盘和所列图层及状态。
- 补充分宫制：在同一杭州太阳返照样本下，分宫制代码 2—23 逐一原生重排，分别比较两种内外圈与六种显示状态，共 264 项，均通过上述文字和相位符号核验，最大位置误差约 0.000166 像素。代码 24 的 12 项也通过，最大误差约 0.000085 像素；代码 0 和 1 见上述既有记录。证据 `G:/CodexTemp/horosa-progressions-verify/return-double-houses-v313/hsys-{2..23}/report.json`、`return-double-fortuna-v313-production/report.json`。这些是同一本命盘下的 SVG 部分内容比较，并非所有命盘或完整图形路径的证明。

### 星运本命历史日期及波斯向运纪元（2026-11-01）

- 星运本命编辑器保留现代日期选择器；公元前、儒略历日期可用历史日期输入，重排时同步日期和纪元。1582 年 10 月 5—14 日等不存在的日期不能提交。恢复独立保存纪元的旧本命时，负年份、带正号的年份与 `ad=-1` 按实际纪元识别；本命盘、档案与主限事件的身份校验区分公元前后，避免错误复用旧盘或旧事件。
- 波斯向运目标年龄和应期日期使用同一公元前出生时刻。旧档案只有日期、时间及独立纪元，或出生字符串未带负号时，快照的起盘信息、当前向运年龄与邻近应期也使用正确的纪元。带正号的旧日期按等价输入处理；相关旧档案路径以组件及快照测试验证。
- 生产页面连接原生服务，对照安装版 `7d09acb4` 的公元前 300 年、公元 300 年、1500 年儒略历闰日和现代本命重排，七政黄经逐项一致；同时核验改历缺失日拒绝提交及 390 像素视口编辑器范围。脚本 `scripts/audit/direction-radix-civil-v313.mjs`，记录 `G:/CodexTemp/horosa-progressions-verify/radix-civil-v313-production-final/report.json`。
- 同一生产构建下以公元前 300 年本命对照波斯向运默认选项，终生应期 604 行、邻近应期 12 行、399 行刷新快照及保存快照逐项一致；同一请求的完整后端 JSON 逐字段一致。脚本 `scripts/audit/direction-persian-bce-v313.mjs`，记录 `G:/CodexTemp/horosa-progressions-verify/persian-bce-backend-v313-production/report.json`。此项为单一本命、默认速率／方向／年限及浏览器视口，不代表所有参数交叉组合或真机已验证。
- 延续同一公元前本命，在生产页面和安装版实际切换三种速率、两种方向及五档年限，共 30 组；六种速率／方向的完整后端响应、每组两张应期表和 AI 刷新／保存正文均一致。年表按两端实际的 800 行显示上限比较。脚本 `scripts/audit/direction-persian-bce-options-v313.mjs`，记录 `G:/CodexTemp/horosa-progressions-verify/persian-bce-options-v313-production/report.json`。这仍限于该本命与固定目标时刻。
- 本命、主限事件及波斯向运相关七个前端测试文件共 99 项通过；共享民用日期的另外七个时限测试文件共 53 项通过，TypeScript 检查通过。生产构建通过并提示既有大资源包；构建使用 esbuild 临时文件受拒时的标准输入回退。日志 `.data/direction-era-v313-final-regression.log`、`.data/direction-civil-family-v313-regression.log`、`.data/direction-era-v313-final-tsc.log`、`.data/direction-era-v313-final-build.log`。

### 波斯向运步进边界与历史目标（2026-11-01）

- 修复减号步进的出生时刻边界：参考端按本命时区与默认东八区出生起点比较，允许恰好到达边界，但不能再退；直接编辑更早时刻及从更早时刻向前仍可计算。还修复按年从 1583 年进入 1582 年 10 月缺失日时的落点，例如 1583-10-10 减一年落在 1582-10-20；按月和按日步进使用各自参考规则。
- 生产网页分别以东八区、西五区、东五区半样本核验五种步长、闰日和出生边界；每时区 15 个状态，比较目标日期、请求时间、完整后端结果、两张应期表及刷新快照，全部一致。以 1500 年本命另核验改历前后 12 个年、月、日步进状态，结果同样一致。脚本 `scripts/audit/direction-persian-steps-v313.mjs`，记录 `G:/CodexTemp/horosa-progressions-verify/persian-steps-v313-production-single/report.json`、`persian-steps-zone-minus5-v313-final/report.json`、`persian-steps-zone-plus530-v313-final/report.json`、`persian-steps-historical-v313-final/report.json`。审计脚本原先在下一次种子时刻与上一步结果相同时误等重算，已修正并重跑。
- 对公元前 300 年本命，在目标公元前 290 年、公元前 1 年末、公元 1 年初和公元 300 年分别验证，发现不足四位的年份在请求和快照中被错误补零。现沿参考端格式输出有符号的自然年份，内部日期仍用于历法运算；四组生产页面请求及完整响应、12 行邻近应期、604 行终生应期和 399 行刷新快照均与参考一致。脚本 `scripts/audit/direction-persian-ancient-targets-v313.mjs`，修复前后记录 `G:/CodexTemp/horosa-progressions-verify/persian-ancient-targets-v313-first/report.json` 与 `persian-ancient-targets-v313-production/report.json`。
- 最新相关七个前端测试文件 121 项通过，TypeScript 检查及隔离生产构建通过；构建使用 esbuild 临时文件受拒时的标准输入回退并提示大资源包。日志 `.data/persian-ancient-format-v313-{red,green,regression,tsc,build}.log`。上述结果限于列出的命盘、选项和浏览器视口，未证明所有星运参数组合或真机行为。

### 波斯向运切页与换本命（2026-11-01）

- 以 1990 年东八区本命设置 Naibod、逆向、150 年和年步长，推进目标时刻后切离再返回；随后切离并换为 1985 年西五区本命。目标时刻、速率、方向、年限和步长在两端保留，切换后采用新本命及新时区。
- 在新本命下对三种速率、两种方向和五档年限共 30 组逐组切离再返回；五种步长均在返回后实际推进。38 个状态对照所选参数、出生时间及目标时刻、完整后端结果、两张应期表与刷新快照，均一致。参考请求的出生日期使用连字符，本端使用斜杠，比较时按等价日期处理并在报告保留原值；对这两张本命，完整响应逐字段相同。脚本 `scripts/audit/direction-persian-revisit-v313.mjs`，生产页面与安装版 `7d09acb4` 记录 `G:/CodexTemp/horosa-progressions-verify/persian-revisit-v313-matrix/report.json`。
- 最新历史日期修正后的生产页面，重新在 320／360／390 像素 Chromium 视口检查控件与页面范围，并触摸展开双圈位置、步进及滚动应期表；速率和方向通过 DOM 事件选择。三种视口均通过，截图与记录 `G:/CodexTemp/horosa-progressions-verify/persian-mobile-era-v313/`。未验证手机系统原生选择菜单。
- 这些检查覆盖所列现代命盘、操作和浏览器视口；并不证明所有命盘、选项交叉组合、移动真机或整个星运模块已对齐。

### 主限结果表格布局与字形复核（2026-11-01）

- 将桌面主限结果区改为固定视口内的独立滚动表格和分页，表头随表格滚动保持可见；手机保留时间轴、卡片／表格切换和事件法盘的顺序。表格及星体筛选菜单使用项目已有的星阙 `ywastro` 字体，相位符号和度数采用参考端的字体与透明度，并保留辅助技术可读取的文字。相位／星体的视觉文本与可读文本分离后，已限制隐藏文字的定位范围，避免手机横向表格把页面撑宽。
- 固定 1990-01-01 02:15、东八区、30N/120E，安装版 3.13 构建 `7d09acb4` 与最新生产网页对照深浅主题及 1024／1200／1440／1920 像素：表头高度均为 35px、首行均为 41px，表头纵坐标差不超过 1.1px；工具栏高度除 1440px 两端分别为 90／88px 外一致。布局截图及数据由 `scripts/audit/direction-primary-toolbar-layout-v313.mjs` 生成，记录 `G:/CodexTemp/horosa-progressions-verify/primary-toolbar-layout-v313-production-final/report.json`。这不是对所有控件、颜色或整个外壳的逐像素比较。
- 同盘两种主题逐条比较首屏 50 行的日期、迫星／应星可见文本、星体字形、相位符号与度数字体和透明度，0 项差异；另检查有字形时可读文本和隐藏视觉文本标记。脚本 `scripts/audit/direction-primary-glyph-v313.mjs`，记录 `G:/CodexTemp/horosa-progressions-verify/primary-glyph-rowheight-v313-production-final/report.json`。生产页面另核对 8 个桌面布局状态、表格滚动与固定表头、筛选菜单、翻页、事件法盘和时间轴；320／360／390 像素检查布局与控件切换，`scripts/audit/direction-primary-layout-v313.mjs`、`primary-rowheight-v313-production-final/report.json`。这些范围不覆盖其他命盘或真实移动设备和 Tauri 壳。
- 新编译服务连接最终生产网页，打开映点、界、平行、宫头、恒星及阿拉伯点并计算 20 年，逐类与安装版比较五种相位、左右相位及六种扩展类型的实际行身份和表格内容，共 13 类非空筛选；手机三种视口的 89 条界行在表格和卡片中一致且无页面横向溢出。结果 `G:/CodexTemp/horosa-progressions-verify/primary-filters-rowheight-v313-production-final/report.json`，脚本 `scripts/audit/direction-primary-extended-filters-v313.mjs`；选择通过 DOM 事件完成，不能证明手机系统原生菜单或真机触摸。首次误接旧 8090 服务导致缺少恒星相位；改用新编译的独立 18803 服务后上述比较通过。
- 调整依赖表格文本的审计脚本以读取可访问文字，避免同时读取视觉字形和隐藏文字造成重复；重新运行纯黄道页面对照，453 条事件及快照行一致，320／390 像素布局通过，`.data/primary-glyph-direct-zodiacal-v313-final.log`。相关五个前端测试文件 33 项、TypeScript 检查、最终隔离生产构建及相关脚本语法检查通过；构建沿用 esbuild 临时文件受拒时的标准输入回退，并有既存大资源包提示。筛选和布局证据只覆盖所列命盘、参数与浏览器视口，不能据此认定整个星运模块及所有选项已完成。

### 返照与流年地点窗口及加载时序（2026-11-01）

- 修复先进入太阳返照、月亮返照或流年法而本命尚未返回时，地点会以零坐标初始化并可被误提交的问题。现在等待真实本命盘就绪后再展示对应面板，保留此前已载入会话的行为。生产网页延迟真实本命请求，在三个入口分别验证等待提示、30N/120E 的选择框、提交参数和原生服务成功响应；脚本 `scripts/audit/direction-location-loading-v313.mjs`，记录 `G:/CodexTemp/horosa-progressions-verify/location-loading-v313-production-final4/report.json`。
- 地点窗口按安装版 `7d09acb4` 调整桌面深浅主题、城市列表、手输、地图授权与时区控件；修正时区选择框文字裁切。1440×1000 固定杭州本命及当前日期下，两种主题比较主要容器和按钮的位置、尺寸与部分颜色，容差 2.5px；记录 `G:/CodexTemp/horosa-progressions-verify/location-styles-v313-production-final2/`，脚本 `scripts/audit/direction-location-probe-v313.mjs`。这不是全部样式或命盘的逐像素比较。
- 标题栏支持左键拖动、边界保留 80 个布局像素、Esc 关闭与同一窗口重新打开时保留位置；右键不拖动。1440×1000 的 80%、100%、120% 页面缩放下，生产网页与安装版比较 120×70 像素位移、两端边界、关闭及重开，初始位置／尺寸差不超过 2px；脚本 `scripts/audit/direction-location-drag-v313.mjs`，记录 `G:/CodexTemp/horosa-progressions-verify/location-drag-v313-production{080,100-serial2,120}/report.json`。缩放使用 Chromium 的 CSS zoom，并非 Tauri 壳或其他引擎验证。
- 生产网页 320／360／390 像素浏览器视口检查弹窗范围、44px 控件及触摸选择东京；桌面拖动后缩窄到 320px，窗口仍在视口内。城市搜索输入由 DOM 事件模拟，截图与记录 `G:/CodexTemp/horosa-progressions-verify/location-mobile-v313-production-final/`；未验证手机系统输入、真实设备或在线高德地图服务。
- 本次相关六个前端测试文件 101 项及 TypeScript 检查通过；隔离生产构建通过，使用 esbuild 临时文件受拒时的标准输入回退，仍有大型资源包提示，日志 `.data/direction-location-v313-build-final2.log`。上述为有限命盘、窗口和浏览器的证据，不能证明整个星运模块及所有选项已完成。
- 补充非整点自动时区：加德满都的 `+05:45` 不在原版固定手选列表内，本端原生选择框此前无法显示自动值；现显示该自动结果，手选其他时区及恢复自动后均正确回显。固定日期和经纬度下，生产网页与安装版比较 `+05:45`、手选 `+01:00`、恢复 `+05:45`，脚本 `scripts/audit/direction-location-quarter-zone-v313.mjs`，记录 `G:/CodexTemp/horosa-progressions-verify/location-quarter-zone-v313-production/report.json`。返照／流年表单仍按参考端仅取回坐标，地点预览中的时区选择不改表单时区。
- 修改后地点、地图及加载相关三个前端测试文件 19 项、TypeScript 检查及最终隔离生产构建通过；日志 `.data/direction-location-v313-build-final3.log`。320／360／390 像素触摸布局与桌面拖动后缩窄复测通过，记录 `G:/CodexTemp/horosa-progressions-verify/location-mobile-v313-production-final3/report.json`。这仍不是其他地点／日期、真实手机和 Tauri 壳的全面验证。
- 手输地点的暂存行为与参考端对齐：弹窗确定后再次打开、提交或编辑其他表单字段时，分别沿用参考表单的 GPS 状态；仅确认但尚未提交或编辑时切换技法，恢复之前的表单值。零纬度重开显示未选地点，取消后保留临时点，空窗口直接确定取 0°N／0°E；切回技法时弹窗 GPS 恢复本命地点。原生返照接口保留 `0s00`／`0w00` 的方向，包括第二次月返照。
- 太阳返照、月亮返照及流年各比较西南半球、零坐标、分界进位和负一角分以内四组坐标，共 12 组页面坐标、请求与完整响应一致；另外逐入口比较空确认及未提交切页后重新提交的完整响应。脚本 `scripts/audit/direction-location-manual-v313.mjs`，记录 `G:/CodexTemp/horosa-progressions-verify/location-manual-v313-production-final3/report.json`。320／360／390 像素地点窗口触摸模拟、三入口本命延迟加载检查以及太阳返照时区菜单和 Esc 两次关闭复测通过，记录分别为 `location-mobile-manual-v313-production-final3/report.json`、`location-loading-manual-v313-production-final3/report.json`、`location-escape-manual-v313-production-final3-retry/report.json`。
- 相关四个前端测试文件 96 项、TypeScript 检查，以及负零坐标原生专项测试通过；最终隔离生产构建通过，使用 esbuild 标准输入回退并提示大资源包，日志 `.data/direction-location-manual-v313-build-final3.log`。上述仅覆盖所列样本、浏览器模拟与实际加载方式，不证明所有坐标、设备或星运选项已完成。

### 行星弧切页及在途结果（2026-11-01）

- 行星弧首次进入后保留面板与在途请求，返回时恢复已计算的盘和未提交选项，不再额外请求。换本命时隐藏旧盘并使旧快照失效；旧命盘请求即使在后台迟到也不能覆盖当前快照，重新进入后以新本命重算。此前本文第 1245 行的重复请求差异由此修正。
- 固定杭州本命、安装版 `7d09acb4` 和生产网页，未提交的 2.5° 容许度切页，以及改为西五区后切页，两端均无新增行星弧请求；12 个已绘制行星的内容保留，之前结果与参考完整响应一致。另切走后换为纽约本命，双方以西五区和未提交的 4° 重新计算，完整响应一致。脚本 `scripts/audit/direction-timed-revisit-v313.mjs`，记录 `G:/CodexTemp/horosa-progressions-verify/planetary-retained-v313-production-audit/report.json`。
- 同一生产构建下复测小限和太阳弧切页、时区和换本命：它们仍按参考端重新请求，所测完整响应一致，记录 `G:/CodexTemp/horosa-progressions-verify/timed-retained-v313-production-all/report.json`。320／360／390 像素以 Chromium 触摸技法滑轨切换行星弧／主限，保留 12 个行星位置、2.5° 草稿且无重复请求和横向溢出；容许度选择由 DOM 事件模拟，截图及记录 `G:/CodexTemp/horosa-progressions-verify/planetary-retained-mobile-v313-production/`。
- 相关六个前端文件 80 项及 TypeScript 检查通过；回归涵盖切走后在途请求完成和换本命后旧请求迟到。生产构建通过，使用 esbuild 临时文件受拒时的标准输入回退，并提示大型资源包，日志 `.data/planetary-retained-v313-{regression,build}.log`。这些结果限于所列命盘与浏览器视口，未验证真实手机或 Tauri 壳，也不能证明整个星运模块完成。

### 行星弧目标纪元（2026-11-01）

- 安装版网页构建 `7d09acb4` 与生产页面均操作目标纪元 AD→BC→AD，以公元 1990-01-01 和公元前 44-03-15 两张杭州出生盘各检验初始及两次切换。使用两端实际请求，六组完整返回结果逐字段一致；参考页面状态和本端实际盘面显示的本命太阳也与返回结果一致。1990 年出生盘的内圈太阳由 280.474432° 切至 265.070428°，再回到 280.474432°；公元前出生盘三次为 352.112482°。这确认此前记录的异常参考行为现在已被复现，并非目标纪元独立于本命的语义保证。
- 复核脚本 `scripts/audit/direction-planetaryarc-target-era-v313.mjs`，记录 `G:/CodexTemp/horosa-progressions-verify/planetary-target-era-v313-final/report.json`，运行日志 `.data/planetary-target-era-v313-final.log`。范围限于两张命盘和上述网页交互，未覆盖所有跨纪元日期或真实设备。

### 自动本命的历史年份与产前朔望快照（2026-11-01）

- 档案自动创建本命时，公元前或四位不足的年份此前在出生时间和实际返回盘的参数中保留补零形式，与安装版及手动重排的自然年份不同，导致产前朔望快照的出生时间不一致。现在自动本命请求的日期和出生时间统一采用自然年份；现代年份仍保持原有形式。组件回归覆盖公元前 300 年、公元 1 年和 1990 年，并核对实际返回盘参与的快照。
- 使用新生产构建和原生服务，分别以 `-0300-07-05 12:00`、`0001-01-05 12:00` 和 `1990-05-18 10:00` 杭州档案，对照安装版 `7d09acb4`：产前朔望完整摘要结果、页面表格、完整盘对象及刷新快照逐项一致，本端保存的快照与参考正文一致。盘面渲染附加的 `poslon` 不属于接口结果，比较前从两端去除。每次本端刷新成功请求朔望和完整盘，参考端使用已缓存结果；脚本 `scripts/audit/direction-prenatal-snapshot-v313.mjs`，记录 `G:/CodexTemp/horosa-progressions-verify/prenatal-{bc,cross-era,modern}-v313-production-serial/report.json`。三组并发打开参考页面时遇到本机服务短暂拒绝连接，服务仍在运行；改为串行后均通过，原始错误日志保留在 `.data/prenatal-{bc,cross-era,modern}-v313-production.log`。
- 同一构建复核非默认古典设置和自定义界表的自动本命与下游谐波盘继承，以及保存盘重排的设置优先级；三组通过，所测恒星、映点和七星尊贵度与参考服务一致（角度容差 0.0003°），记录 `G:/CodexTemp/horosa-progressions-verify/prenatal-profile-auto-classical-v313-production/report.json`。手动重排公元前 300 年、公元 300 年、1500 年儒略历闰日和 1990 年，出生时间及七星黄经与参考一致，并核查改历缺日拒绝及 390px 历史日期输入，记录 `G:/CodexTemp/horosa-progressions-verify/prenatal-profile-radix-civil-v313-production/`。
- 行星弧另在自动创建的公元前 44 年与 1990 年本命下复测目标 AD→BC→AD；六次完整响应和盘面太阳位置仍与参考一致，记录 `G:/CodexTemp/horosa-progressions-verify/prenatal-profile-planetary-era-v313-production/report.json`。
- 相关七个前端测试文件 58 项、TypeScript 检查和隔离生产构建通过；日志 `.data/prenatal-profile-v313-{regression,tsc,build}.log`。构建使用 esbuild 临时文件受拒时的标准输入回退并提示大资源包。验证限于所列命盘、浏览器及检查字段，不能据此认定其他星运选项、真实设备或桌面壳全部对齐。

### 产前朔望与行星年龄共享圆盘（2026-11-01）

- 参考单盘恢复宫位扇区底层，调整角轴、界限带及内外刻度的线宽，使其随 SVG 画布换算后对应参考端的实际像素；修正浅色主题的相位及二十七宿高亮配色。二十七宿的六宫和命／业／胎使用同一个主题色，未高亮的扇区仍为透明。
- 新生产页面与安装版 `7d09acb4` 分别在 1440 像素产前朔望、1024 像素行星年龄对照深浅主题及默认、隐藏星体、隐藏角轴、隐藏相位、界限带、内外刻度和二十七宿七种状态，共 28 组。脚本 `scripts/audit/direction-prenatal-shapes-v313.mjs` 按形状采样比较可见 SVG 的位置、线宽、颜色及填充；每组均无未匹配或超出容差的形状。记录 `G:/CodexTemp/horosa-progressions-verify/prenatal-shapes-v313-final-1440/report.json`、`G:/CodexTemp/horosa-progressions-verify/planetary-shapes-v313-final-1024/report.json`。两项分别使用脚本内的 1990 年杭州本命；此比较不等于全部绘图元素、命盘及设备的逐像素证明。
- 共享圆盘相关七个前端测试文件 135 项、拆分后的刻度缩放专项测试、TypeScript 检查及隔离生产构建通过，日志 `.data/prenatal-sectors-v313-color-ticks-{regression,tsc,build}.log`。构建使用 esbuild 临时文件受拒时的标准输入回退并提示大资源包。一次误接旧预览端口的对照失败记录在 `.data/prenatal-shapes-v313-dev-1440-color.log`；上述结果使用新生产构建。未验证真实移动设备或 Tauri 壳，也不能据此认定整个星运模块完成。

### 手机星历派生盘旧档案设置优先级（2026-11-02）

- 修复本命顶层字段明确为 null 时，旧档案嵌套选项覆盖平均交点、映点和恒星容许度／模式、留驻判定的问题。手机星历的月表与扩展原先把嵌套别名展开成顶层，现向派生盘保留本命参数层级；无顶层字段时仍继承旧选项，顶层明确的界面别名仍生效。此修正依赖工作区已有、尚未提交的派生盘功能。
- 用同一 1990 年杭州本命，分别构造嵌套后端字段和界面别名冲突的旧档案，在新生产网页及由当前工作区重新编译的原生服务上实际请求谐波、龙首、迁移盘；六组请求均采用本命交点和默认映点／恒星／留驻设置，页面设置与请求一致。安装版 3.13 构建 `7d09acb4` 的参考服务独立计算同一参数，参考返回的完整字段与本端逐字段比较无差异（数值容差 0.0003，允许本端附加字段）；刷新快照逐一检查太阳文字。脚本 `scripts/audit/direction-derived-null-options-v313.mjs`，记录 `G:/CodexTemp/horosa-derived-null-v313/{reference-green2,alias-reference-green2}/report.json`。最初误用只含已提交代码的旧服务，迁移盘缺少当前工作区已实现的附加字段；最终比较均使用新编译服务。
- 旧界面别名冲突在 320／360／390 像素浏览器视口逐一重跑三种方法、完整参考字段及快照太阳文字，并检查无横向溢出，记录 `G:/CodexTemp/horosa-derived-null-v313/alias-reference-{320,360,390}/report.json`。选择由浏览器 DOM 事件触发，未验证真实手机、系统输入或 Tauri 壳。六个前端测试文件 41 项、TypeScript 检查、脚本语法及隔离生产构建通过，日志 `.data/derived-null-provenance-{green,tsc,build}.log`；构建使用 esbuild 临时文件失败时的标准输入回退，仍提示大资源包。以上为所列命盘和设置的验证，不表示所有星运功能及选项已完成。
