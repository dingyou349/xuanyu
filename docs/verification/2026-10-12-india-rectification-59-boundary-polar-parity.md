# 玄语印度占星校时扫描器扩展验收：59 组真实星阙输出与非物理纬度兼容

日期：2026-10-12。代码基线：最新 `master/origin/master` `b47deb3`；上一阶段已有完整瑞士星历校时扫描器和 **18 组**星阙 Windows 原版真实服务输出对验。本次在现有资产基础上扩展验证并修复真实发现的边界缺口，而非重写一个未经验证的新扫描器。

## 独立黄金标准

权威实现：星阙 Windows 原版 `astropy/websrv/webindiasrv.py::rectify_core`，以及原版 flatlib、Swiss Ephemeris。直接执行 `python -B scripts/generate-rust-india-rectification-full-source-oracle.py`，该生成器导入原版 `rectify_core` 真实函数 AST 并运行真实 Python / Swiss；**既不运行也不读取 Rust 输出作为 golden**。产物 `web/src-tauri/test-data/india-rectification-full-source-oracle.json`。

原版源文件 SHA-256 仍为 `94dc8857445089b7f044178d3d9414fc63b9b773edd79233a00f24992361a0f6`。经与上一提交的文件逐字节解析核对，**前 18 组 JSON 样例完全未变**；本轮新增 41 组，合计 **59 组完整原版问时扫描服务**，多出 **403 条候选采样**。在所有分支逐层对比 `available/anchorTime/windowMinutes/stepSeconds/candidates/rpSource/anchorRp/vara/resolution/criteriaActive/runs/top/samples/disclaimer`，其中无决定性的 `elapsedMs` 按上一阶段惯例剔除，数值公差沿用原来 1e-8，其余字段、null、数组顺序、中文文本严格一致。

本次新增原版原始执行覆盖：
- 赤道与多个北极圈／南极圈附近位置：北纬 64°、69°、85°、89.99°、90°、**91°**，南纬 85°、**-91°**；极端纬度在源 Swiss 返回的是 `placidus`，**不能擅自声称这些用例触发 Porphyry**。
- 纽约之外的亚洲、美洲、欧洲和南半球地点，以及 `+05:45`、`+12:45`、`-09:30` 等非常规时区；00:00、23:59 交界和 1800/1900 历史日期。
- `lahiri/krishnamurti/raman/fagan_bradley` 岁差与 `indiaHsys` 多设置；平均／真交点等实际输入。
- `rectifyWindowMinutes` 长达 **240 分钟**、参数 0 及超过源服务上限的裁剪，9 秒至 600 秒扫描步长、Top-K 1–10；原版多个长窗口诊断输出 `adequate:false`，据原版建议减小秒数。
- anchor、candidate、自定义/空或重复 RP 及真实婚姻、事业、健康、出行、多事件评分组合。

## 本轮真正代码修复

原版 `flatlib` 的输入路径允许非物理的 `lat = 91/-91`，并真实返回 Asc、候选时间、RP 与评分；Rust 通用 `india_kernel::compute_india_kernel` 正确拒绝 `-90..90` 之外输入。旧扫描器直接调用该通用内核，在原版第 58 组报 `Latitude must be within -90..90`，是确实通过源对验发现的差异。

现仅在 `india_rectification_scan.rs::rectify_scan` 做**扫描器专用**兼容：以临时安全纬度 0° 生成**与纬度无关的** JD 与地心九曜出生盘，在候选扫描及锚定时用原请求纬度真实调用 Swiss `houses` 重新求 Lagna，再使用真纬度日出和原有事件、RP、Pranapada 计算链。没有放宽通用出生盘的输入校验，也没有将安全纬度的上升值传给外部用户。

新增独立测试 `scanner_nonphysical_latitude_matches_source_and_keeps_natal_strict`：分别对 91°/-91° 用公开原生 RPC 完整对照源真值，且断言通用出生盘仍然拒绝、扫描返回真实上升值与纬度 0 的结果确有差异。新增 `full_source_boundary_matrix_has_inadequate_long_windows_and_multiple_frames` 防止后续删除极端、长窗口、岁差和事件样例，却错误宣称全覆盖。

## 验证命令与范围

- `python -B scripts/generate-rust-india-rectification-full-source-oracle.py`：原版 Python+Swiss 实际执行生成 **59 组**。
- `cargo test --manifest-path web/src-tauri/Cargo.toml india_rectification_scan::tests --lib`：原版 full service、独立 RPC 和本轮两项回归。
- `cargo test --manifest-path web/src-tauri/Cargo.toml --lib`：全 Rust 库回归。
- `pnpm --dir web typecheck`、`pnpm --dir web exec vitest run tests/vedic-rectification-scan-native.test.tsx tests/vedic-rectification-rules-native.test.tsx tests/vedic-studio.test.tsx`、`pnpm --dir web build`。

本轮保留完整原有移动端扫描器 UI；其配置参数与真值覆盖范围新增的是底层源对照和 Rust 兼容修复，不需要虚构新增 UI 控件。所有已有未提交 Android 星历大资源、`gradlew` 和其他会话神数正传代码／oracle 不修改、不混入本轮提交。

**尚未声明覆盖**：当前 59 组测试的扫描期虽真实覆盖 240 分钟，但没有触发过真实 Porphyry 极区回退；其他历史历法、时区、岁差、复杂业务事件和任意参数仍存在未验证区域。全项目其他印度占星、西占、七政四余、紫微及数算的全部技法和页面设置仍须后续持续对齐。
