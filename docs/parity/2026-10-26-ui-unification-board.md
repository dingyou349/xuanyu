# 前端 UI 统一化棘轮看板

本文由 `node scripts/audit/ui-unification.mjs --write` 生成，数字来自脚本对 `web/src` 的实测；手改无效（`--check` 判 FAIL）。

## 0. 口径

1. **共享基础层**：shadcn 组件 = `web/src/components/ui/`，兼容 API = `web/src/components/xq-ui/`；样式词汇 = `.xy-*`（`web/src/styles/v2/components.css`）；令牌 = `--xy-*`；运行时主题仅 `ink / paper`。
2. **原生交互元素**：`<button>` / `<input>` / `<select>` / `<textarea>` 在 `web/src/**/*.{tsx,jsx}` 的实际 JSX 逐文件计数，兼容层同样纳入；只豁免基础组件直属文件（`components/ui/*.{ts,tsx}`）和已由 Base UI 控件拥有的 render 元素。
3. **退役组件库**：`design/components`、`components/ui/apple`；新代码禁止 import。
4. **退役 CSS 类**：`.btn-pill`、`.btn-icon`、`.btn-row-dual` 的定义数，以及 `styles/components/*.css` 里的通用类 `.primary`/`.quiet`/`.wide`/`.danger`。
5. **不可达主题分支**：CSS 中 `[data-theme=...]` 取值不在 {ink,paper} 的出现数（运行时不可达）。
6. **棘轮**：任何计数 > 基线即 FAIL；基线里没有的文件视为新文件，其原生交互元素必须为 0。基线只降不升。

## 1. 现状 vs 基线

| 指标 | 现状 | 基线 | 方向 |
|---|---|---|---|
| 原生 <button> | 0 | 0 | = 持平 |
| 原生 <input> | 0 | 0 | = 持平 |
| 原生 <select> | 0 | 0 | = 持平 |
| 原生 <textarea> | 0 | 0 | = 持平 |
| 含原生元素的文件数 | 0 | 0 | — |
| 退役库 import 文件数 | {"design/components":0,"components/ui/apple":0} | {"design/components":0,"components/ui/apple":0} | — |
| 退役 CSS 类定义数 | {"btn-pill":0,"btn-icon":0,"btn-row-dual":0} | {"btn-pill":0,"btn-icon":0,"btn-row-dual":0} | — |
| components/*.css 通用类 | 7 | 7 | = 持平 |
| 不可达 data-theme 分支 | 0 | 0 | = 持平 |

不可达主题取值分布：（无）

## 2. 棘轮门

| 门 | 断言 | 结果 | 实测 |
|---|---|---|---|
| G1 | 棘轮基线存在（docs/parity/ui-unification-baseline.json） | PASS | baseline loaded |
| G2 | 原生交互元素逐文件棘轮（新文件必须为 0） | PASS | over=0 newFiles=0 |
| G3 | 退役组件库 import 文件数 ≤ 基线 | PASS | {"design/components":0,"components/ui/apple":0} vs {"design/components":0,"components/ui/apple":0} |
| G4 | 退役 CSS 类定义数 ≤ 基线 | PASS | {"btn-pill":0,"btn-icon":0,"btn-row-dual":0} generic=7 vs {"btn-pill":0,"btn-icon":0,"btn-row-dual":0} generic=7 |
| G5 | 不可达 data-theme 分支 ≤ 基线（目标 0） | PASS | dead=0 vs 0 values={} |

## 3. 原生元素最多的文件（Top 15）

| 文件 | 原生元素数 |
|---|---|

## 4. 复跑与产物

```
node scripts/audit/ui-unification.mjs                  # 打印 + 写 .artifacts/ui-unification.json
node scripts/audit/ui-unification.mjs --write-baseline # 重写基线 docs/parity/ui-unification-baseline.json
node scripts/audit/ui-unification.mjs --write          # 另生成本文
node scripts/audit/ui-unification.mjs --check          # 5 门 + 看板一致性，不一致 exit 1
```

产物：`.artifacts/ui-unification.json`（schema `horosa.ui-unification/1`）、`docs/parity/ui-unification-baseline.json`（棘轮基线）、`docs/parity/2026-10-26-ui-unification-board.md`（本文）。
