# 契约基础能力：当前参考来源与回归维护

## 来源和范围

当前来源根提交 `1f86099610876ae7a4ba6d8c36840a483d57c916`、Swiss Ephemeris `2.10.03`。原版 Python handler 的独立录制以 CherryPy 传输替身调用实际源码，保留原 BFF 输入、重建的 Java/Python 输入、完整响应和源码、星历散列；它本身不是 Java 或 BFF 的完整实录。参考 Java `AstroExtraController` 的 analysis 和 `PredictiveController` 的返回值直接透传该 Python 结果。Java chart 控制器额外添加农历、主限元数据和 GPS，故其回包不能整体使用 Python 录制作替代。

原记录 `.scratch/backend-technique-completion/contract-base-source-full.json.gz`（SHA-256 `9b297d5d98235423bb1fec30307856c8ae42c2bdcf7cda58153b12c7b9489e6a`）含 270 条来源响应。其中 India 14 条的录制脚本冻结了服务 datetime，但遗漏冻结 `dashas.py` 提前导入的 `now_at_zone`；虽然各项录制未报错，其动态大运时间不能作为回放日的证据。修订的 `scripts/audit/record-contract-base-current-source.py` 同时冻结两个时钟，并写入录制器本身散列。主代理单独重录全部 14 个 India 输入，记录 `.scratch/backend-technique-completion/contract-base-current-india-frozen.json.gz` SHA-256 `0118476857b1c2adab51aebd114361c3c009e79d75b5afea816de5ae25c388eb`，14/14 来源调用成功；原 270 条文件保留。其余组不依赖该 India 时钟。

## 对照发现与处理

- 显式旧 `pdSyncRev` 在 Java chart 和 Python relationship 中均被当前计算版本覆盖。当前实现固定回显 `pd_method_sync_v28`；Java chart 对 10 个 PD 设置按请求 JSON 原样覆盖（包括 null 和非标量），缺省使用来源默认。非标量预期来自 Java 控制器代码投影，不冒称 Java 服务实录。
- 当前太阳返照先将所选目标时刻后退两天再前向搜索，月亮返照维持原种子。22 个旧 BFF 请求的当前原版对照中，旧实现的 b04 跨到下一年，b01-t1 和 b01-t2 分别差 8 秒和 1 秒。现按 flatlib 本地时区重建退后种子。
- analysis 31 个旧 BFF 请求逐字段比较，只有 Eros 的经度、星座、星座内度数各变一项。测试在核对旧输入与旧值之后仅覆盖这 93 个来源值；其余旧值继续精确比较。来源 overlay SHA-256 `9d11d876a6511ee61a190c61b79af1bf600ea34c31ed885b5cf2047fc0914ad8`。
- planetaryarc 31、profection 28、solararc 25 个旧请求的来源差异仅为经核对的物理坐标、宫头赤经赤纬、Asc 东点新增字段和 Eros 定位；提取器核对所有新旧天体/宫位身份和 Eros 身份，拒绝未列入白名单的差异、数组长度变化或输入变化。原测试只叠加这些变化，并保留其余全部旧值的精确比较。overlay SHA-256 `0530d47bf3e24ca606364a0a2f4dd38772badc0f394a525c1e5c88c47a594a43`。
- givenyear 的旧 3+21 个输入及 Persian 的旧 12 个输入，在对应既有能力测试中与当前来源完整响应逐字段比较，原参数、旧夹具与额外专项断言保留，数值阈值维持 `1e-8`。抽取器核对原录制 SHA、旧输入文件 SHA、输入值与成功状态。夹具 SHA-256 `8d6bcce5bcd0dacb4059953b5142a93602154f77a978c84baef47530acda0370`。
- India 14 组原请求与修正时钟录制经逐字段对比，变更限于盘面物理坐标、lots、bhavaBala、shadbalaBphs、tajaka 及新增的 yogaTable/extraTables；控制器回显的 GPS 对这 14 个请求均为 null。`scripts/audit/extract-backend-india-current-source.py` 保留每条旧值和源值、核对所有请求、天体和宫位顺序、lots 身份集合，拒绝数组长度变化或未审阅字段。`india_golden` 和非 chart 阶段测试在运行时对原始金标只叠加这些字段，所有未变旧字段仍作严格比较。overlay SHA-256 `d8d5ef4241f853d988208a219a53d4ad2385939682f76e84c9229bd69c95507f`。
- astrology、composite、synastry、solarreturn、lunarreturn 共 105 个原请求的来源差异，经 `scripts/audit/extract-backend-base-current-source.py` 按请求、对象身份和字段白名单提取。普通案例仅叠加已记录的变更；三个返照时刻改变的案例核对对象身份后按变化的顶层子树比较完整来源响应。Java 自行追加的农历、命主度、GPS 和预测元数据仍保留旧 BFF 断言，不视为当前 Java 回包实录。overlay SHA-256 `e7f5567be4035693ce46648df8c4ab811a6abcb13cd02c81df9527d1fb302849`；主代理已接入测试，**接入后的相关旧测试仍待复跑**。

## 本轮实际验证

主代理串行执行 `horosa-contract` 的五个专项套件（测试线程数为 1）；本记录涉及的默认元数据 6/6、显式元数据 5/5 和 22 例太阳返照测试 1/1 通过。完整日志 `.scratch/backend-technique-completion/contract-resume-green-2.log` 同时记录其他套件；这些专项结果不代表整个契约 crate 或项目通过。

主代理随后串行运行契约全套：analysis 31/31、planetaryarc 31/31、profection 28/28、solararc 25/25、India 完整回包 14/14、India 非 chart 段及 Persian 旧矩阵测试通过（日志 `.scratch/backend-technique-completion/contract-ephe-india-kin-full-current.log`）。该次运行中 givenyear 的两项测试均在 Asc 对象缺失 `eastPointLon` 时失败；主代理已保留引擎输出的该字段，**修复后的两项测试尚待复跑**。此次契约库整体为 134 通过、16 失败、2 忽略，不能把单项通过说成全套通过。

其余 BFF 旧测试仍须按 Java 装配边界与独立来源逐项处理，不能据静态差异或部分样本宣称通过。
