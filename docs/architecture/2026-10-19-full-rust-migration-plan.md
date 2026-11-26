# 全量 Rust 迁移执行计划（2026-10-19 用户确认）

## 用户决策
1. 允许**离线**运行原版 Python/Java（固定核心 `.runtime/core/90269b7e…` + Spring 旧 BFF）一次性批量生成多组金标并入库；服务运行时仍零 Java/Python。
2. **整个后端**迁到 Rust（技法计算 + 账号/会话/档案/订单支付/AI/管理），完成后执行阶段 C 删除 `backend/`。
3. 允许反编译 `horosa-core.jar` 作为 Java 独有部分（六壬神将、农历/月历、八字 directTime*）的移植参考，反编译产物不入库。
4. 按批自主推进，每批提交并汇报。

## 验收口径（唯一真值）
- `/api/v1/charts/calculate` 的验收目标 = **旧 Spring BFF 实际返回的 `result`**（前端消费的就是它），不是前端 JS oracle。
- 金标位置：`rust/server-rs/tests/goldens/<kind>.json.gz`，由 `scripts/generate-bff-goldens.py` 对旧栈录制；
  预测/PC 端点同目录 `predict-pd.json.gz`、`predict-native.json.gz`、`pc-operations.json.gz`。
- 比较：`rust/server-rs/tests/bff_goldens.rs`，结构与数值逐字段相等（仅 `-0.0 == 0.0`、忽略 `calculatedAt`/`coreVersion`）。
  已迁移 kind 列入 `MIGRATED`，必须 100% 通过；其余 kind 只输出进度表。
- 错误语义同样是契约：旧栈返回 4xx/5xx 的样例，Rust 必须返回同类状态。

## 批次
| 批 | 内容 |
|---|---|
| B0 | 修既有问题：server-rs 改 axum（完整读 body、CORS、限长）、未路由 kind 回 501、奇门 1990-05-18 癸未 500、交接文档 |
| B1 | 金标生成器 + 录制（39 kind × 多样例 + 预测/PC 端点） |
| B2 | Rust 金标比较测试；用金标核对已"200"的 6 个 kind，去掉全局简繁替换 |
| B3 | 占星扩展族（已有 Rust 模块，主要是接线+契约）：harmonic/draconic/relocation/secondary/solararc/planetaryarc/solarreturn/lunarreturn/profection/zodiacalrelease/analysis/germany/synastry/composite/chart3d/nongli/calendar |
| B4 | kin 系 Python：jinkou/wangji/wuzhao/taixuan/jingjue/shenyishu/geomancy |
| B5 | 数算 kinastro 系：shaozi/tieban/fendjing/beiji/nanji/chunzi/xianqin/qizhengkin |
| B6 | Java 独有：liureng-gods、八字命身/directTime*、紫微/占星/印占/太乙契约补齐 |
| B7 | `/predict/pd`、`/predict/native`、`/pc/operations` |
| B8 | 账号/会话/档案/商品订单支付/AI/管理 全部 Rust（契约以 `backend/src/test` 为规格） |
| B9 | 前端代理默认切 Rust、App 打包验证；阶段 C 删除旧运行时（删除前单独向用户确认） |
