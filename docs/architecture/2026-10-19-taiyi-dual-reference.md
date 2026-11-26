# 太乙实现归属补充（round 136）

发现太乙存在**两套参考**：

1. **前端 JS**：`web/src/platform/**/TaiYiCalc.js`、`TaiYiCore.js`、`taiyiSchool.js`、`sanshiUnitedCore.js`
   —— 金标 `taiyi-original-source-oracle.json` 的 `fn` 名（`findCal`/`calcTaiyiPan`/`applyTaiyiSchool`…，camelCase）正是这些 JS 函数导出，说明金标来自**前端实现**。
2. **Python 后端**：`vendor/kintaiyi` + `webtaiyisrv.py`（snake_case，提供 `/taiyi/...` 端点）。

→ 结论：太乙与六爻类似，原版**前端已有一份完整算法**；后端 Python 是另一份实现。二者字段命名/结构可能不同（`taiji-oracle` 金标按 JS 函数组织）。

## 对移植决策的影响
- 若前端 JS 版已是原版逐字移植（与六爻同例），则"结果一致"目标**可由前端保证**，后端不需要重复实现；
- 若产品要求后端出数（当前 UI 走 `/api`），则需按 **JS 版**（与金标同源）移植到 Rust，而不是按 Python kintaiyi（两版可能不同值，需先比对）。

## 下一轮
1. 抽样比对：同一时间/参数下 JS 版输出 vs Python `webtaiyisrv` 输出是否一致；
2. 若一致 → 以 JS 为参考移植 Rust（金标可直接复用）；
3. 若不一致 → 以金标（JS）为准，Python 版仅作算法参考；
4. 同时确认前端 TaiYiCalc 是否仍在调用后端端点（决定是否必须后端实现）。
