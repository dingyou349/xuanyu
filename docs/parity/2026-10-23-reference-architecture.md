# 参考工程架构与技法实现梳理（2026-10-23）

> 上游真值地图。本文只读勘察 `C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows`（1.3 GB，v3.11.3），回答三个问题：①目录结构长什么样 ②每个技法到底在哪一层算出来的 ③"是不是一个技法一个独立文件夹"。
>
> 结论直接影响对齐策略：**只有 A/B/C 三类技法可以走 legacy BFF 金标；D 类（纯前端 JS）永远不可能被 BFF 金标覆盖，只能走"参考源码 sha256 钉死 + 逐例输出对拍"。**

## 1. 外层目录（发行/交付壳）

```
Horosa-Web-App-comprehensively-improved-Windows/
├── README.md              # 自述「26 门主技法 · 60+ 子技法流派」（实测口径见 §6，有漂移）
├── CITATION.cff  START_HERE.bat  assets/  docs/
├── local/                 # Windows 启动器 + 真正应用
│   ├── Horosa_Local_Windows.bat / .ps1   # 纯 ASCII，硬校验三目录存在
│   └── workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/   # ★ 应用本体
├── prepareruntime/        # 嵌入式 Python 运行时准备
└── windows-adaptations/   # 交付层护栏
    ├── golden/{baseline.json,matrix.py,verify_golden.py,soak_qimen.py}
    ├── patches/  files/  CONTRACT_EXEMPTIONS.md  HARNESS_MANIFEST.md（含 sha256 清单）
```

本仓的「固定核心」`.runtime/core/90269b7e…/{java/horosa-core.jar, python/}` 就是这套栈的打包产物——**我们的金标本质上是这套四进程栈的输出快照**。

## 2. 应用本体四棵树

| 树 | 技术栈 | 规模（实测） |
| --- | --- | --- |
| `astrostudyui/` | React + umi/dva | src **2,363** 文件（`__tests__` **977**）；`components/` **82** 个技法目录 |
| `astrostudysrv/` | Maven 14 模块（Spring Boot） | **811** java（**62** 测试）；`astrostudy` 94 / `astrostudycn` 51 / 框架层 `boundless` 547；controller **39**、helper 23 |
| `astropy/` | CherryPy | **366** py（pytest **204**）；`websrv/` 下 **35** 个 `web*srv.py` |
| `vendor/` | 第三方占算引擎 | **547** py、**10** 引擎 |
| `flatlib-ctrad2/` | 西洋占星基础库（flatlib 改造版） | 被 astropy 直接 import |

vendor 十引擎：`jingjue`、`kinastro`（593 文件，内含 shaozi/tieban/fendjing/beiji/nanji/chunzi/xianqin/qizheng）、`kinjinkou`、`kinqimen`、`kintaiyi`、`kinwangji`、`kinwuzhao`、`shenyishu`、`taixuanshifa`。

## 3. 运行时拓扑（四进程，靠端口缝合）

```
浏览器 / Electron
      │ HTTP
      ▼
Java Spring Boot :9999          astrostudysrv/astrostudyboot
      │  ├ /chart /chart13 /chart12 /chart3d/state     astrostudycn.ChartController:57/:136/:159
      │  ├ /bazi/birth  /bazi/pattern                  BaZiBirthController:21,25 / BaZiPatternController
      │  ├ /liureng/*                                  LiuRengController:25
      │  ├ /jieqi/year /calendar/month /gua/{desc,meiyi}
      │  └ /predict/* /india/*                         PredictiveController 等
      │  astrosrv=http://127.0.0.1:8899
      │      AstroHelper.java:48；params.properties:2（astrosrv=http://astropy.host:8899）
      ▼
Python CherryPy :8899           astropy/websrv/webchartsrv.py:1061  mount(WebChartSrv(), '/')
      │  ├ '/'            WebChartSrv（西洋主盘，flatlib-ctrad2 + swisseph）
      │  ├ 16 个 CORE 挂载   webchartsrv.py:64-85  CORE_SERVICE_SPECS
      │  └ 18 个 KENTANG 挂载 websrv/kentang/registry.py:12-133  KENTANG_SERVICE_SPECS
      ▼
vendor/ 十引擎（kinqimen / kintaiyi / kinwangji / kinwuzhao / kinjinkou / kinastro / jingjue / shenyishu / taixuanshifa）
```

**CORE 16 挂载**（webchartsrv.py:64-85）：`/predict` `/india` `/modern` `/germany` `/jieqi` `/chart3d` `/jdn` `/calc` `/qizhengelection` `/location`(acg) `/cetian` `/astroextra` `/planetarium` `/electionscan` `/qizhengelectionscan` `/indiaelectionscan`。

**KENTANG 18 挂载**（kentang/registry.py:12-133）：`/taiyi` `/jinkou` `/qimen` `/wangji` `/wuzhao` `/taixuan` `/jingjue` `/shenyishu` `/geomancy` `/shaozi` `/tieban` `/fendjing` `/beiji` `/nanji` `/chunzi` `/xianqin` `/qizhengkin` `/xuanshi`。

两个工程细节：

- **惰性挂载 + 预热门**：`_LazyMountedService`（webchartsrv.py:117-123、registry.py:287-289）；重服务（electionscan / qizhengelectionscan / indiaelectionscan）挂在 `POST_GATE_CORE_PREWARM_KEYS`（webchartsrv.py:102）门后装载，避免拖慢启动就绪；启动打印 `HOROSA_READY chart_port=`，端口由 `HOROSA_CHART_PORT` 控制（默认 8899）。
- **Java 侧是"参数白名单代理 + 哈希缓存"**：`ChartController.chart()` 走 `ParamHashCacheHelper.get("/chart", keyparams, …)`（ChartController.java:57-80），`_calRev` 只参与缓存键、不发给引擎；白名单缺键会**静默丢参**（ChartController.java:592 有注释警告）。

## 4. 技法实现归属：四种类型

| 类型 | 计算位置 | 代表技法 | 证据 |
| --- | --- | --- | --- |
| **A. Java 原生** | `astrostudysrv` | 八字、紫微、六壬、农历/黄历、分至 | bazi 家族 **42** java（BaZiHelper / BaZiComposeHelper / PaiBaZiController / BaZiBirthController）；ziwei 12；liureng = LiuRengController + LiuRengHelper；nongli 31。**无 python、无 vendor** |
| **B. Python 厂商引擎** | `websrv/web*srv.py` + `vendor/kin*` | 奇门、太乙、金口诀、望气、五兆、太玄、灵觉、神易数、邵子、铁板、分定、北极、南极、蠢子、演禽、七政、玄学史 | `webqimensrv.py:13-21` 把 `vendor/kinqimen` 插 `sys.path` 后 `import kinqimen`；qimen 跨栈 = UI 9 文件 + java 7 + py 1 + vendor 16 |
| **C. Python 核心包** | `websrv/web*srv.py` + `astropy/astrostudy/**` | 星运/预测（`perpredict.py` `pd_engine.py` `solararc.py` `symbolicdir.py` `termdirection.py` `yearsystem129.py` `agepoint.py` `firdaria.py` `zreleasing.py` `perchart.py` `classical_tables.py`）、印占 `india/`、德国 `germany/`、分至 `jieqi/`、ACG、chart3d | `/predict` `/india` `/germany` `/jieqi` `/location` `/chart3d` 挂载点 |
| **D. 纯前端 JS** | 浏览器，不起后端 | 六爻（guazhan）、择日（zeri）、三式合一（sanshi）、灵棋经（lingqi）、一掌经（yizhangjing）、宿盘（suzhan）、风水（fengshui） | `components/dunjia/DunJiaCalc.js` 2,900+ 行；`components/calendar/riziEngine.js`；`src/utils/` 顶层 187 个 JS 算法文件 |

前端每个技法目录的骨架是统一的：`components/<family>/` 下 `XxxMain.js`（入口）+ 面板 + `XxxCalc.js` / `XxxBoard.js` / `XxxRules.js` + `__tests__/`，并在 `pages/index.js:97-124` 用 `lazyPreloadable(() => import(...), { order, navKey })` 注册，**按技法分 chunk**。

## 5. "是不是一个技法一个独立文件夹"

分层回答：

1. **前端：是。** `astrostudyui/src/components/` **82 个技法目录**，一个技法一个文件夹，目录内自带 Main/面板/算法/测试，按 `navKey` 懒加载。
2. **Python：基本是。** 一个技法 = 一个 `websrv/web<srv>.py` 适配器 + 一行 registry 注册 + 一个引擎（`vendor/kin*` 独立目录 或 `astrostudy/<子包>`）。注册项形如 `{ key, engine, mount, module, class_name }`。
3. **Java：不是。** 按**层**切而不是按技法切：`controller`(39) / `helper`(23) / `model` / `service` / `constants`。一个技法 = 1–2 个 controller + 1 个 helper，散落各层。
4. **端到端：不是。** 同一技法横跨 2–3 棵树，没有"一个目录装完"的边界；真正的边界是 **HTTP 路由 mount**（`/qimen`、`/predict`、`/bazi`）与前端 **navKey**。

一句话：**前端按技法切文件夹，后端按计算归属切引擎/服务，Java 按技术层切，三者靠挂载点与 navKey 对齐。**

## 6. 规模与口径校正

- 技法面：参考 `pages/index.js` 有 34 个 label 条目，其中 nav 27 + 内容 tab 3 = **30 个主页入口**（A1 审计口径，见 `docs/parity/2026-10-23-technique-map.md`）；`constants/SubTabRegistry.js:17-35` 43 条 + 星运 26 个推运法展开 = **87 个子技法**。
- README 自述「26 门 / 60+ 子技法」与实测 30 / 87 有漂移，**以实测为准**。
- 本仓对照面：40 kind / 30 菜单 / 59 子页签 / 1,168 例 kind 级金标。

## 7. 对本仓对齐工作的含义

1. **取证必须按计算归属分四路**：A/B/C 类走 legacy BFF kind 级金标（现有 1,168 例即此路）；**D 类任何 BFF 金标都不可能覆盖**，只能"参考 JS 源码 sha256 钉死 + 逐例输出对拍"——`scripts/parity/lingqi-ref.mjs` 已是该范式（钉死 cast/jing 两个参考源 sha256，漂移即 exit 1）。
2. **预测层（C 类）是最大空白**：`astropy/astrostudy/{perpredict,pd_engine,solararc,symbolicdir,termdirection,yearsystem129,agepoint,firdaria,zreleasing}.py` 对应参考 `/predict/*`，本仓至今无端点级金标 → 由 `task-49`（D5a 端点级金标）补。
3. **A 类（八字/紫微/六壬/黄历）在 Java 里**，其日界/节气边界语义由 Java 实现定义；本轮 54 例边界红（`docs/parity/2026-10-23-golden-expansion-execution.md`）恰好全落在这类边界上，是最高价值的真缺陷。
4. **D 类前端自算技法不得作为"对齐证据"**（见 `docs/architecture/2026-10-22-rust-node-program.md` §8.3）：本仓自算输出与原版 JS 的一致性只能靠源码级对拍证明。

## 8. 与既有文档的关系

- `docs/architecture/2026-10-22-rust-node-program.md`：执行纲领；本文是它的"上游真值地图"。
- `docs/parity/2026-10-23-technique-map.md`：技法↔kind 逐条映射（30 主页 / 87 子技法 / 40 kind 三张表）。
- `docs/parity/2026-10-23-golden-expansion-{plan,execution}.md`：金标从 779 扩到 1,168 的方案与执行记录。
- `scripts/parity/lingqi-ref.mjs`：D 类对拍范式的唯一实现。

## 9. 未核实项

1. `astrostudy` / `astrostudycn` / `boundless` 的文件数取自本轮勘察的目录计数（94 / 51 / 547），未做逐包依赖图。
2. 30 个主页入口中 4 个 label 的归属（子页 vs tab 标签）未逐条复核。
3. `windows-adaptations/golden/` 的 baseline 与 matrix.py 只读到文件名，未核对其比对口径是否与本仓 `bff_goldens.rs` 一致。
4. Java 侧缓存（ParamHashCacheHelper）的失效策略未展开——它决定"同一命盘二次请求是否可能命中旧值"，对录制金标有影响。
