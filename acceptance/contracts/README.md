# Behavior Contract v1 (draft)

契约是输入/输出/分支/错误/副作用的**机器可读单一真值**。它用于生成类型、校验、测试夹具和文档；禁止在实现里手写第二份字段表。

## 文件

| 文件 | 说明 |
| --- | --- |
| `schema/behavior-contract.schema.json` | 契约元 Schema |
| `bazi.contract.json` | 八字契约（draft v1） |
| `qimen.contract.json` | 奇门契约（draft v1） |
| `liuyao.contract.json` | 六爻契约（draft v1） |
| `TYPE-DIFF.md` | 与现有 Rust/TS 类型的差异（程序生成） |
| `type-diff.json` | 同上，机器可读 |
| `tools/build-contracts.mjs` | 从清单自动归并分支组，生成契约 |
| `tools/validate-contracts.mjs` | 结构校验 + 清单交叉校验 |
| `tools/compare-types.mjs` | 与 golden / Rust / TS 类型对比 |

## 命令

```bash
node acceptance/contracts/tools/build-contracts.mjs
node acceptance/contracts/tools/validate-contracts.mjs
node acceptance/contracts/tools/compare-types.mjs
node acceptance/contracts/tools/compare-types.mjs --strict   # 契约字段在所有实现面都缺席时退出 1
```

## 契约结构

```json
{
  "contractVersion": 1,
  "technique": "bazi",
  "status": "draft",
  "oracleTarget": { "product": "Horosa Windows", "version": "...", "oraclePackId": null },
  "inputs": {
    "date": { "type": "string", "precision": "C3", "required": true },
    "after23NewDay": { "type": "boolean", "precision": "C0", "default": true }
  },
  "outputs": {
    "Result": {
      "type": "object",
      "precision": "C0",
      "fields": { "bazi": { "type": "object", "precision": "C0", "fields": { "...": {} } } }
    }
  },
  "branches": [
    { "id": "BR.BAZI.SCHOOL", "option": "school", "values": ["zonghe", "..."], "precision": "C0", "oracleCases": [] }
  ],
  "errors": [
    { "code": "INVALID_DATE", "when": "...", "precision": "C6", "oracleCases": [] }
  ],
  "sideEffects": { "storage": [], "network": [], "random": false }
}
```

### 分支组由清单生成

`build-contracts.mjs` 读取 `acceptance/inventory/techniques/<tech>.json`，把所有 `aspect=BRANCH` 项的 `notes: "option=...; value=..."` 归并成 `BR.<TECH>.<OPTION>` 组。这样：

- 清单新增一个选项值 → 契约自动出现；
- 契约新增一个分支组 → 清单必须已有对应项，否则 `validate-contracts.mjs` 报错；
- 两边不会各写一份分支表。

## 当前类型差异（首批）

生成结果见 [TYPE-DIFF.md](./TYPE-DIFF.md)。要点：

1. **八字**：契约 17 个 `Result.bazi` 字段，golden 17/17 全部存在；Rust 侧没有 typed wire struct（返回 `Value`），TS 侧没有对应类型。建议补一个 typed wire struct 或从 golden 生成。
2. **奇门**：契约 16 个 `Result` 字段，golden 16/16 全部存在；Rust 侧没有 typed wire struct。`QimenCorePan` 是**派生渲染视图**（22 个字段），不是 wire 响应，不能当作契约比对对象。建议把“wire 契约”和“渲染视图”分成两份 schema。
3. **六爻**：契约 `analysis` 30 个字段；Rust `LiuYaoResult` 只有 7 个字段（`gua_name/palace/palace_element/generation/yaos/bian_gua_name/moving_lines`）；TS `LiuyaoComputeResult.analysis` 是 `any`，静态上无法列出字段。29 个字段标记为“静态类型面缺失”，但 TS 运行时 `analyzeLiuyao()` 会产出它们。建议：
   - 把 Rust `liuyao/pan` 明确标为 `subset`，不要冒充完整分析；
   - 或把完整 `analysis` 提升为 Rust 契约；
   - 或把 `LiuyaoComputeResult.analysis` 从 `any` 改为显式 interface。

## 契约变更规则

- `contractVersion` 升级必须说明破坏性；
- 字段改名/删除 → 新增大版本 + 重录受影响 Oracle；
- 新增字段 → 必须同时新增清单项（如适用）与测试；
- 禁止在实现中静默忽略契约字段；
- 禁止在契约中写“近似”“视情况”等不可判定描述。

## 状态

当前三份契约均为 `draft`，`oracleTarget.oraclePackId` 为空。冻结 Oracle 后必须：

1. 填入 `oraclePackId`；
2. 用真实响应补全/校正 `outputs`；
3. 为每个分支组填 `oracleCases`；
4. 将 `status` 升为 `active`。
