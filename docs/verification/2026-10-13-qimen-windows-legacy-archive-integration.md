# 2026-10-13 奇门遁甲一级模块：Windows历史案例格式与重算闭环

用户约束：先完整移植再集中 Rust 编译；不执行跨端实机；docs 文档和测试生成 JSON 本地保留、不纳 Git。

## 源码核查
Windows 原版（未修改）DunJiaMain.js 的事盘 caseadd/localCases:
record 中 caseType/sourceModule/divTime/zone/lon/lat/pos/gender；payload 内 module/options/pan/fieldSnapshot/faRelatedPeople。
命盘 chartadd/localCharts：birth/zone/lon/lat/pos/gender，payload.qimen.options / faRelatedPeople。
utils/kentangCaseSave.js 的 caseFieldSnapshot 记录 after23NewDay、lateZiHourUseNextDay、guaAfter23NewDay、timeAlg 四项。
原版历史 school=阴盘对应报数起局，不是第四盘式。

## 本轮实施
- web/src/platform/qimen/qimenArchiveCodec.ts：纯函数转换 Windows 命盘、事盘、旧金函专用库及玄语统一记录；保留全部原始排盘 options、UTC-offset zone、地理经纬、四项时间边界口径、相关人员设置，迁移阴盘到 school=转盘+qijuMethod=shuzi；防止导入未公开家5、其他技法、非法坐标/日期和无时空/无options记录。
- 导入旧 Windows 记录的 result 置空，旧全文和九宫缓存不作为实时计算；开启案例仅通过 onRecalculate(params) 正式重新起盘。整个批次有一项不合法即无修改。
- web/src/renderers/qimen/QiMenSettingsSidebar.tsx：新增 JSON 导入、可重导入的 JSON 导出和“迁入旧版金函案例库”按钮；旧 Jinhan 专用 localStorage 原样保留，统一库导入幂等；本地JSON导入 5 MB上限，本机案例最大保留 100 件。
- 新增 web/tests/qimen-windows-archive-codec.test.ts 和 qimen-windows-archive-ui.test.tsx，覆盖事盘、命盘、金函、四项时间口径、完整旧阴盘参数、重开恢复、拒绝异常记录及跨技法串库、旧库幂等迁移等。

## 实际验证
- tsc --noEmit 成功。
- 新增和既有六个相关前端测试文件：33/33 通过。
- Vite 生产构建：1584模块，成功（历史大chunk警告，不影响编译）。
- 342条Windows原典词表静态匹配通过；31吉格/31凶格静态名称完整，Windows源1,650个案例的16章节完整性静态检查通过。
- python scripts/audit-technique-parity-coverage.py --check + git diff --check 成功。
- **未运行 Cargo Rust build/check/test；上一轮八宫候选、完整 Rust 判词的源逐字正确性仍待最终统一编译与Golden验证。**
- 所提供的旧档测试依据源代码构造具有代表性的原版格式记录；不是从用户实际Windows历史库抽取的穷尽存档样本，不能宣称全部历史库格式100%已验收。
- docs 和新测试 JSON 不加入 Git；保留无关 Android、数算未提交文件。
