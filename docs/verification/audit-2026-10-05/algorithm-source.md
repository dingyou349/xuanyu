# 算法同源与更新链只读审计（2026-10-05）

审计范围：移动工程的 API 核心调用、固定快照导入/启动、PC 源复制、前端本地计算，以及与当前 PC 真源的对应关系。未运行构建、未启动/停止服务、未发 POST、未修改代码/PC/Git/数据；仅读取源码、已有验证样例，并 GET 三个回环健康接口。本文件为唯一审计输出。

移动根：`C:/Users/mi/Desktop/Horosa/horosa-mobile`。
PCROOT：`C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c`。
下文 PC UI 路径均相对 `PCROOT/astrostudyui/src`。

## 结论

当前若干基础与增量模块确实经 API 调用复制自 PC 安装运行时的 Java/Python 算法；这支持“同一已固定版本的核心结果可一致”。现状不支持“PC 更新后移动端自动继续同源”：使用的是 10 月 2 日独立固定快照，既没有 PC 更新传播链，也没有远端核心版本握手/失配拒绝。当前前端还存在伪造的主限/星历/季节星盘、固定六壬/数算替代结果及独立的简化规则，不能用 39 模块核心 hash 对照证明这些显示结果同源。

## 实时只读证据

| GET | 状态与关键值 |
| --- | --- |
| `8088/api/v1/health` | 200；`coreVersion=90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30`，`UP`，`coreConfigured=true` |
| `19099/horosaIdentity` | 200；`app=horosa-backend`，`proto=2`，`nonce` 空；未提供代码 fingerprint |
| `19089/healthz` | 200；`ok=true`，`service=chart`，`warm=true`，`pdSyncRev=pd_method_sync_v15` |

`.runtime/active-core.json:2` 当前选中上述 fingerprint；对应 `manifest.json:4-8` 的导入时间是 `2026-10-01T16:04:02.192430+00:00`（北京时间 10 月 2 日 00:04），来源是安装运行时 `C:/Users/mi/AppData/Local/HorosaDesktop/embedded-runtime/728c297ea833e233dd9940945cba07001f1cb9e1`。

`pc-ui/provenance/source-manifest.json:3-8` 另钉住 PC Git HEAD `daab60ce05c8f0e78cc51b5e7974120f81aed79c`、UI fingerprint `45c104622683f9e162b023df310cd3341542dc68c8aa3ece5c52a066f092111a`、安装运行时 HEAD `728c297...` 与上述核心 fingerprint。这些身份互不等同。

本次对 PCROOT 与快照 Python 做规范化 CRLF/LF 文本对比：`astropy` 362 个共有 `.py` 中 359 一致；差异为 `astrostudy/xuanshi/db.py`、其测试、`websrv/webchartsrv.py`（SQLite 只读与启动门改进），PC 另有 4 个新测试。`flatlib-ctrad2` 56/56 一致。`perpredict.py`、`perchart.py`、`webpredictsrv.py` 原始 hash 不同只是换行不同，不能据此宣称当前排盘数学已经分叉。Java 产物与当前 PC Java 真源未做重新编译对比。

## 发现 1：P1 — 固定快照没有跟随 PC 更新的路径

- `README.md:3` 明确写“其更新不会自动替换本工程的核心、网站或 App 资源”。
- `scripts/import-core.py:22-29` 固定映射安装运行时组件；`:155-190` 建指纹目录并复制；`:206-208` 只有显式执行导入才写 active fingerprint。
- `scripts/start-local.ps1:35-55` 只读本工程 active 与本工程快照、校验其自身完整性；`:92-104` 启动该 Python/JAR，并将 active fingerprint 注入 API。
- `scripts/core-runner.py:88-110` 限定只能用本工程 `.runtime/core`，Python module roots 指向快照。
- `deploy/README.md:6` 要求固定 fingerprint，`:12` 要求人工预发布对照升级。
- PC UI 也固定复制：`scripts/copy-pc-ui.py:154-155` 禁止扩展改变身份；`:177-190` 要求既有 hash 并拒绝覆盖基线；`scripts/check-pc-ui.py:1,81-104` 只校验自有副本，不读取原 PC 路径。

真实更新链目前是：人工构建/安装新的 PC runtime → 显式 import-core → 新快照/active → 停启移动服务 → 人工更新 API 契约/前端规则/PC UI 副本与各端资源。仅编辑/升级 PC，不会触发此链。

## 发现 2：P1 — coreVersion 是环境标签，不是上游版本握手

- `backend/src/main/java/com/horosa/mobile/CoreTransport.java:39-46` configured 只检查 URL/签名键非空，version 直接读 `horosa.core.version`。
- `:48-85` 验路由、HTTP、内容类型与 ResultCode/Result，不验证上游 fingerprint、PC sourceIdentity、pdSyncRev。
- `CoreAdapter.java:24-29` 和 `PcOperationController.java:24-28` 将配置标签贴到返回结果。
- `ChartController.java:36-46` 健康检查不请求核心，只显示配置状态。
- `PcSchema.java:159,199,204` 只校验版本字符串/同一结果束里标签相等，不校验运行核心与来源 fingerprint 的一致性。

因此改指向其他兼容端点或误注入版本值可产生“结果来自 A，coreVersion 写 B”。health 的 UP 也不能证明核心可算或版本匹配。PC 操作契约目前只有 `astro.chart`、`astro.analysis`、`calendar.jdn-date` 三项。

## 发现 3：P0 — 主限结果失败回退为编排行；成功结果也混入伪坐标

- 可达路径：`App.tsx:1183` → `direction/AstroDirectBoard.tsx:154` → `AstroPrimaryDirectionTable.tsx:136`。
- `direction/primaryDirectionEngine.ts:340-365` 直接调用 `/predict/pd`/用户设备的 `127.0.0.1:19089`；失败或空列表均降为本地发生器。
- `:388-419` 按 age 每 0.14 年循环，用 age×7/11/13 取行星/相位，弧=age×factor；不取任何出生星位、纬度、经度或天体几何。`:423-429` 用行数模 7/9 添加映点/界行。
- `:263-294` 即使返回真实 API pd 行，lensCoords 与 pole 仍由弧、index 和 sin 伪造；PC 源 `components/astro/AstroPrimaryDirection.js:788,1002` 实际调用 `fetchPdPoles`/`fetchPd3D`。
- `AstroPrimaryDirectionTable.tsx:69,138` isOfflineEngine 只声明/赋值，全文无呈现，用户看不到回退标识。
- `primaryDirectionEngine.ts:317-338` 丢弃 pdSignificators/pdPromissorTypes/termsVariant/pdTimeKeyCustom 等参数；PC `utils/primaryDirectionSync.js:266-273` 实际透传并带 pdSyncRev。
- 开发代理 `web/vite.config.ts` 对 `/predict` 放通 Python；`deploy/Caddyfile:8-28` 只代理 `/api`，生产该路径落到 SPA；原生回环指用户设备，不是后台。该路径绕过统一 API、版本与超时边界。

## 发现 4：P0 — 25 技法工作台中的星历/次限使用静态或近似内容

- `direction/techniquePanels.tsx:35-43` 次限行星由年龄×固定常速+固定初始度数生成，相位与容许度为固定文本，未用传入本命 chart。
- `:399-417` 精密星历硬编码七行星位，年份/月仅为 UI state；显示宣称 Swiss Engine 高精度。
- 同文件赤纬 `:116`、界运 `:257`、返照轴 `:482` 等是固定表；`AstroDirectBoard.tsx:455-480` 达法人仅一套昼序，未按昼夜盘切换。
- 这些面板均由 `AstroDirectBoard.tsx:157-188` 等真实页签挂载，不是未使用的展示代码。

这条独立本地工作台不能因 backend 已有 secondary/profection/solararc 等模块就被计作同源实现。

## 发现 5：P0 — 节气/四季星盘没有使用 PC 精算服务

- `renderers/fenZhiEngine.ts:57-82,203-231` 2026 时间与四柱为常量；`:99-125` 其他年用固定月日近似；`:143-158` 立春/换月只按固定日期、公历月份，没有实际交节边界。
- `FenZhiJieQiBoard.tsx:91-107` 忽略 result，仅用 year 算本地表；AD、经纬度、时区、黄道/宫制不进入运算。
- `FenZhiJieQiBoard.tsx:20-78` 四季星盘用 Sun 固定0/90/180/270，其他天体固定太阳偏移或固定经度，时间统一12:00，ASC/MC/宫位同样固定公式。
- PC `components/jieqi/JieQiChartsMain.js:1398` 调 `fetchPreciseJieqiYear`；`:638-642` 按真实交节时刻请求 `/chart`。

## 发现 6：P0 — 六壬/数算缺数据时显示固定断语，数算还读错真实嵌套层

- `renderers/LiuRenDial.tsx:35-36` 无三传/四课时显示固定“丙午·癸丑·戊申”和“辛亥日 重审课”；`:47-48,84-88` 又补固定日时/旬空/旬首。
- `ModuleCatalog.java:115` 该接口本来就仅神将基础，四课三传待前端迁移。现有 `.data/verification/modules/liureng-gods-api.json` 样例确实无上述六个 aliases，keCuang=null。PC 三传算法在 `components/liureng/ChuangChart.js:190-201` 有九法判序。
- `renderers/ShuSuanBoard.tsx:105-108,115-123` 默认四柱/4165/5165/兄弟八人/大运固定文本；`:54-66,173-188` 填十二宫固定条文。
- 现有真实 tieban 样例字段位于 result.tieban.raw 和 .kunji。该板 `:93,126-134,168` 却读 tiebanData.tieban_number / palace_verses，错一层，无法提取这些真实核心值。
- 南极/蠢子等有真实 API 独立数据，但此板不按其 schema 提取指标，仍显示上述默认值；切门派也只换本地 state，不重算。

已有验证样例用于确认 schema，未声称本次重新发了计算请求。

## 发现 7：P1 — 本地八字规则副本已丢失 PC 输出项，并不能随源更新

- `renderers/BaZiAppInfoPanel.tsx:28-35` 在前端运行 `baziWuxing.ts` 和 `baziGejuYongShen.ts`。
- 五行权重、强弱阈值、调候表、定格/成败规则都在独立 TS 源里，未经 API。PC 同名 utils 是另一套文件；目前部分规则表相同，也没有更新连接。
- `baziGejuYongShen.ts:356-359` 将变格/杂格/病药/通关全部写 null；PC `utils/baziGejuYongShen.js:355-375` 实际调用 computeBingYao/computeTongGuan/computeBianGe/computeZaGe 并展示病药/通关流派。

## 发现 8：P1 — 塔罗、灵棋、风水、合盘不是 PC 同一规则实现

- `App.tsx:459-484` 五项 standalone 直接创建 `result:{}` / `coreVersion=client-interactive-1.0`；`ModuleForm.tsx:25-65` 还标为 complete-core。
- 塔罗 `TarotSpread.tsx:17-19,44-59` 初始化固定占时、地点与三张牌；`tarotData.ts:25-491` 实际只有30个牌定义；`:498-501` random sort + 0.35逆位。PC `components/tarot/engine/shuffle.js:23-49` 使用seed→SHA256→mulberry32→Fisher-Yates、默认78张/0.5逆位、可复现。
- 灵棋 `LingQiJingBoard.tsx:31-97` 仅5条样例；`:133` Math.random 掷棋；`:159-176` 其余棋形套编号和通用编写卦辞。PC `components/lingqi/core/lingqiCast.js:24-41,56-80` 有确定性种子和时间种子，另有完整 `data/lingqiJing.js`。
- 风水 `LuoPanDial.tsx:11-18` 固定八宅吉凶，`:84-86` 添加家具随机位置却恒记正南；`:596-625` 评级A+、南门旺气、厨卫断语固定，门向输入不影响这些结论。PC `components/fengshui/FengShuiMain.js:5,48-51` 调真实 fengshuiEngine/LiqiWorkspace，包含18个理气派。
- 合盘 `SynastryBoard.tsx:99-126` 缺位置时填固定两套星位；`:130-191` 本地组合中点/固定容许度交叉相位；`:193` 起始固定评分。PC `components/relative/AstroRelativeScore.js:53-65` 调 `/astroextra/relative` 获取关系量化；移动该板没有此 API 调用。
- standalone boards 的绘制/掷棋/抽牌仅保存在组件 state，未回写 chart.result，保存/备份该 chart 时不含交互后的实际结果。此处与 PC 可复现存档规则也不同。
- 另外 `LiuYaoBoard.tsx:56-63,111` 在空 result 时用固定六爻；guazhan 同属 standalone，并非真实 PC 纳甲起卦。

## 发现 9：P2 — 固定39类对照只能证明 adapter与自身快照的一致

- `scripts/verify-core.py:62-74` 对同一19099的直接结果与8088 adapter结果做hash比对；版本比较对象也是本地 private fingerprint。
- `scripts/verify-modules.py:177-186` 对同一独立Java/Python固定核心做相同对照；`:149-152` 矩阵固定39项。
- 二者都不对正在运行的PC核心或后续PC新版本发起对照，也不验证主限/星历/节气/塔罗/灵棋/风水/数算默认展示逻辑。

适合的后续修正方向是先移除替代结果，核心故障明确报错；再将PC前端规则也作为可版本化共享算法服务/API或经过同一受控发布的共同源包；版本握手应同时包含运行核心与UI规则身份并拒绝失配。更新需由统一构建/发布链推进，不能仅把环境中的coreVersion标签当作版本证明。
