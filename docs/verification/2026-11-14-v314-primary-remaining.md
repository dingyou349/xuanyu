# 3.14 主限剩余分支复核

本阶段继续处理此前完整运行的 758 项主限回归中 102 项失败。旧版期望仍保留在原有 `*-v312.json`、`*-v313.json`，不会把 Rust 实算结果写回参考文件。

## 参考与输入

`scripts/audit/record-v314-primary-remaining.py` 直接执行参考 v3.14.0 `b22bf2d0` 的 `PerChart → PerPredict`。使用参考端内置 Python／Swiss 运行时，源码来自本机参考仓库；保存 `perpredict.py`、`primarydirections.py` 和 Swiss 包装层的 SHA-256，必须与此前两批主限参考一致。

`primary-remaining-v314.json` 包含 24 组、833 个输入：

- 世俗 Alcabitius、Porphyry／Equal、Meridian／Equal Hour、Placidus、Regiomontanus／Campanus、站心与新圆；Neo、黄道半弧、极下法及它们的前序精确请求。
- 121 个时间钥表输入、16 个年长输入，以及旧三维分发、恒星黄道与相位选择。
- B01 默认／完整附加点、直接黄道／赤经、南半球与 Fagan 恒星黄道的诸点角色矩阵。

保留输入原来的 `latitude/longitude` 别名；仅向参考 Python 传入它要求的 `lat/lon`，并额外记录 `referenceParams`。三维端点自行按 `pdtype` 分发，与独立 bounds／release 表的分发不同；录制时保持原测试所用端点。

## 测试约束

- 每个新版样本必须与旧样本的输入完全相同；缺少新版样本直接失败。
- 事件按标识、复现次数、弧度（`1e-7` 度）与完整日期比较；原有顺序测试继续逐行比较。
- 三维点集、类型、赤经赤纬及黄道坐标仍逐点核对；位置圈类型和采样逐项比较。
- 删除旧三维测试里跳过轴点、特定圈型和部分时间钥日期的兼容分支，以完整 3.14 录制替代。
- 之前硬编码的旧投影／诸点指纹仍留作历史说明，当前比较改用独立参考完整五字段表。

## 当前验证

833 组独立参考已录制完成。首次串行重跑原来 102 项失败，101 项通过；唯一剩余为旧方法 `AscendantArc` 的事件日期相差一秒，弧度与标识完全相同。

追踪到 `pd_engine._sun_lon` 的默认 `swisseph.calc_ut` 包含 `SPEED`，Rust 的黄经取数少了该标志；两种标志使太阳黄经差最后一位浮点，动态求根后年数分别为 `43.870142345256106` 与 `43.870142345256212`，恰好跨过最终 UTC 秒取整边界。新增底层回归先观察 `49.000003337860` 秒失败，再按参考标志修正，要求同一事件返回 48 秒；没有给日期添加人为偏移，也没有放宽一秒容差。平交角太阳取数同步使用参考默认标志，显式赤经取数保持参考的 `EQUATORIAL` 参数。

完整底层 `cargo test -p horosa-ephe --lib -- --nocapture --test-threads=1` 共11项通过。全部主限 `cargo test -p horosa-western --lib astro_primary -- --test-threads=1` **1285项通过、0失败**，908.37秒；覆盖此前通过与失败的全部主限分支。契约层 `cargo test -p horosa-contract --lib primary -- --test-threads=1` 1项通过。

这个批次不代表整个 3.14 更新已经完成。诸方／东亚、印度新增表、世俗与巴比伦新增表、地图图层及统一 AI／导出／性能审计仍在全量清单中。

`cargo build -p horosa-service` 通过。核对旧PID65516／托管器68276和端口所有权后，使用配对stop脚本停止并确认18091与两个进程释放，再由start脚本恢复专用合成预览（PID30508／托管器78204，复用`target/.v314-ui-preview`）。未重启共享8090。

真实Rust HTTP与网关共8次请求，分别核对1011条旧方法上升弧事件、414条南半球Morinus、5146条Placidus扩展事件及518条Koch三维数据。完整标识／日期、弧和三维点／位置圈／frame均与独立参考一致；秒边界事件现在为`2033-11-14 08:41:48`。运行报告为`target/.v314-ui-preview/primary-remaining-http-report.json`。

该批的1285项全量主限通过不表示前端历史失败、其他领域模块和整体3.14已完成。编译仍有既有未使用导入／函数提示，未改警告阈值或删测试绕过。
