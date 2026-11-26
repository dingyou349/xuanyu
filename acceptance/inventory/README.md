# Behavior Inventory v1

行为清单是移植验收的**覆盖分母**。一门技法只有清单中的每一项都 `verified` 或 `excepted`，才允许标记完成。

## 文件

| 文件 | 说明 |
| --- | --- |
| `schema.json` | 清单 JSON Schema（draft-07） |
| `template.csv` | 人工录入模板（列与 JSON 字段一致） |
| `techniques/bazi.json` | 八字：82 项（含 1 个 `timegan.error` 参考异常项） |
| `techniques/qimen.json` | 奇门：168 项 |
| `techniques/liuyao.json` | 六爻：188 项 |
| `tools/build-seed.mjs` | 从原版 UI 的输入/选项/页签/输出生成首批清单 |
| `tools/validate-inventory.mjs` | 结构、ID、状态、覆盖率校验 |

## 命令

```bash
node acceptance/inventory/tools/build-seed.mjs
node acceptance/inventory/tools/validate-inventory.mjs
node acceptance/inventory/tools/validate-inventory.mjs --coverage   # 列出未 verified 项
```

## 状态模型

| 状态 | 含义 | 证据要求 |
| --- | --- | --- |
| `unverified` | 尚未对照 Oracle | 可为空 |
| `in-progress` | 正在录/对拍 | 建议填 `notes` |
| `verified` | 已对照 Oracle 且通过比较规则 | 必须至少 1 个 `oracleCaseIds` + 至少 1 条 `evidence` |
| `excepted` | 批准例外 | `notes` 必须写明理由、负责人、复审日期 |
| `deprecated` | 原版已移除 | `notes` 说明版本 |
| `not-applicable` | 不适用 | 逐项说明，禁止批量豁免 |

`verified` 不能只靠单测或旧金标；必须有当前 Oracle Pack 的证据。

## 覆盖率

```
coverage = (verified + excepted) / (all - not-applicable)
```

当前状态：**161 verified / 54 in-progress / 223 unverified**，覆盖率 **36.8%**。其中八字 14 verified（默认 OUTPUT）、奇门 21 verified（4 INPUT + 9 OUTPUT + 8 分支）、六爻 126 verified（4 INPUT + 28 OUTPUT + 94 BRANCH）。`in-progress` 不等于 verified；必须通过 Oracle vs Port 差分。

## 新增技法/选项

1. 在 `tools/build-seed.mjs` 增加输入、输出、分支、错误、持久化项；或直接编辑 `techniques/<tech>.json`。
2. 分支项必须写 `notes: "option=<key>; value=<value>"`，契约构建器会据此生成 `BR.*` 分支组。
3. 运行 `build-seed.mjs` → `validate-inventory.mjs`。
4. 运行 `contracts/tools/build-contracts.mjs` → `validate-contracts.mjs`，确保清单与契约分支一一对应。
5. 为新增项录 Oracle case，填 `oracleCaseIds`/`evidence`，再改 `verified`。

## 约定

- **一值一项**：同一个选项的每个取值都是独立行为项；不要用“组”代替值。
- **负空间也要列**：未实现分支、参考侧不支持组合、平台差异、已知异常、历史兼容路径。
- **源引用**：`sourceRef` 指向星阙原版源码 file:line；`uiRef` 指向原版 UI 控件。
- **契约引用**：`contractRef` 指向 `acceptance/contracts/<tech>.contract.json` 的具体路径。
- **ID 稳定**：重命名必须保留旧 ID 映射，不能静默复用。

## 首批清单说明

- 八字：18 输入、17 输出、37 分支值、5 错误、5 持久化；82 项。
- 奇门：43 输入、14 输出、100 分支值、5 错误、6 持久化；168 项。
- 六爻：19 输入、30 输出、129 分支值、5 错误、5 持久化；188 项。

清单来自原版组件/选项定义的机械抽取；**不是**对运行行为的最终证明。所有项在 Oracle 录制前保持 `unverified`。

> `build-seed.mjs` 会保留同名 ID 已录的 `status`、`owner`、`oracleCaseIds`、`evidence`、`notes`；重跑不会丢失录制证据。但这只是保护，不代替差分验证。
