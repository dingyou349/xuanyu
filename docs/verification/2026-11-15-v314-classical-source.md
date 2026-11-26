# 3.14 古典共享源码与存储来源验收

本批解决六个历史来源摘要偏差，并补查存储注册表及地图目录的两个相关副本。参考锁定为 `b22bf2d0310a779ed9d4d3b5c55071dc0130c43f`，直接读取 Git blob；参考工作区当前 HEAD 已前进，未用其工作文件代替 3.14 来源。

## 实际修正

- `safeStorage` 迁入参考端的注册表分级清理、配额阶梯重试、损坏用户数据留档和未留档原串写保护。普通清理保留挂载、租约、会话身份与设置；告急重试才进入第二档。
- `storageKeyRegistry` 同步恢复、留存与配额策略，保留本项目新增的十一项设置登记。其两个零依赖来源 `schemeIdentity`、`geomancyHistory` 完整迁入。
- `wholeSignRulers` 正确标注 `equalFromTransform`、`baseFromTransform`，两类结果不按整宫折叠宫主。
- `classicalParamSpec`、`chartFacts`、`astroConst`、`astroClassicalDerived` 按锁定参考更新，包括印占地心月提示、反宿命点常量、宿名及分盘名称。
- 地图旧存储副本改为明确登记的移动端转接，共用同一模块和保护状态。回归证明：古典入口发现且无法留档的原串，地图入口同样拒绝覆盖。地图 `zoomDomain` 的另一处来源偏差也迁入锁定参考。

## 来源证据

历史数值金标和历史来源记录保持原样。新记录位于 `web/tests/fixtures/astro-classical-v314-source.json`：十个参考模块逐项记录提交、Git 路径、blob ID、原始字节数、SHA-256、落盘摘要以及可逆适配。九个模块位于古典目录，一个为地图坐标辅助模块；地图存储转接另列为移动端 shim。

`scripts/audit/sync-classical-v314.py` 默认只核验，显式 `--write` 才更新声明的文件。适配限于本地导入、浏览器 ESM、额外设置登记和保留既有 CRLF。逆向后同时验证原版 SHA-256、Git blob ID 和字节数，未用当前落盘摘要充当原版期望值。默认核验结果为十个模块 `different: []`。

## 验证与边界

- 新行为测试先红：原八项中七项失败，分别复现原串被删除、清理面错误、告急写入失败、宫制标签与口径缺失；追加地图绕过保护测试也先失败。
- 最终八个相关测试文件共 71 项通过，覆盖原数值金标、来源字节、古典与地图共享保护、变换及黄道设置、主限衍生与民用输入。
- 完整 `node scripts/typecheck.mjs` 通过；新增 canonical JS 声明补齐已测试 API。
- Git 空白检查按既有 CRLF 使用 `core.whitespace=blank-at-eol,blank-at-eof,space-before-tab,cr-at-eol`，保留来源字节且检查真实行尾空白。
- 实际内置浏览器加载地图与七气候带成功，既有“生后 / 只找中心食 / 七带 / 改进”设置仍正确。参考页当前也已显示真实盘面。证据保留在 `target/.v314-ui-preview/classical-storage-map-proof.jpg`。

测试明细为 `target/.v314-ui-preview/classical-source-final.json`；早期失败记录分别保存在同目录 `classical-source-before.json`、`classical-behavior-before.json`、`classical-acg-before.json`。未在浏览器用户存储中注入损坏数据，配额与损坏场景使用隔离测试存储。

本批没有运行全仓回归或生产构建。既有提交钩子记录的 AI 模板、技能包、六爻等失败仍待任务 10 处理。全部 AI 技法覆盖、旧界面缺口、缓存与长时性能等仍按任务 08—10 继续；本报告不代表 3.14 全部完成。
