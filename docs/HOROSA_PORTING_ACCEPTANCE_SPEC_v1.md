# Horosa 移植验收规范 v1

| 项 | 值 |
| --- | --- |
| 文档编号 | HOROSA-PAS-001 |
| 版本 | 1.0 |
| 日期 | 2026-10-24 |
| 状态 | 草案（待评审 / 待冻结） |
| 适用范围 | Horosa 新端（Rust / Web / Android / Harmony / 桌面）对星阙 Windows 原端的行为移植 |
| 规范性用语 | **必须**（MUST）、**应**（SHOULD）、**可**（MAY） |
| 真值来源 | 星阙 Windows 原端的**运行行为**，不是源码推断、不是既有文档、不是既有金标数量 |
| 替代关系 | 本规范不继承任何既有金标、覆盖表或“完成度”口径；既有产物只能作为参考数据，不能作为验收定义 |

---

## 0. 摘要

### 0.1 目标

本规范定义 Horosa 移植的**唯一验收口径**：

> **对星阙原端每一个用户可见行为、每一个输出字段、每一个选项分支、每一个错误与边界，新端必须给出一致结果，并且每一一致性都有可复核的证据。**

### 0.2 两个“100%”

| 目标 | 定义 | 允许的实现方式 | 是否发布门槛 |
| --- | --- | --- | --- |
| **P100 行为对齐** | 用户可见行为与星阙原端一致 | Rust 原生 / 原版引擎 WASM / TS / 旧 BFF 混合均可 | **是** |
| **N100 原生替代** | 不再依赖原版 Java/Python/JS 运行时 | 必须为新实现 | 按技法逐步达成 |

**先 P100，再 N100。** 不得用“已经用 Rust 重写”代替“行为已经对齐”。

### 0.3 三条铁律

1. **Oracle 是唯一真值**：以星阙原端在冻结环境中的实际运行结果为准。
2. **行为清单是唯一分母**：`100% = verified + 批准例外 = 全部行为项`，不是“通过了多少个样本”。
3. **精度按字段分类**：结构零容忍；数值按字段给容差；字符串逐字节；时间对齐参考精度。

### 0.4 完成度公式

```
覆盖率 = (verified + approved_exceptions) / (all_items - not_applicable)
```

- `verified`：有 Oracle 对照证据，且通过本规范第 8 节的比较规则。
- `approved_exceptions`：有 ID、理由、证据、负责人、批准人和复审日期。
- `not_applicable`：必须逐项说明为何不适用，不能批量豁免。
- **覆盖率必须为 100% 才允许标记“移植完成”。**

---

## 1. 目的与范围

### 1.1 目的

1. 统一“100% 移植”的定义，消除“金标数量”“Rust 行数”“接口数量”等替代口径。
2. 让精度对齐可计算、可复核、可回归。
3. 允许重构，但重构不得改变已验收行为。
4. 为移动端、Web、桌面端提供同一套验收证据。

### 1.2 范围

**包含：**

- 26 门主技法、60+ 子技法、所有页签、选项、预设、流派；
- 所有用户可见输出字段、顺序、格式、空值语义；
- 输入校验、错误码、错误类别、边界行为；
- 本地存档、恢复、导入、导出、备份；
- 纯前端算法、Java 原生算法、Python 引擎算法、混合链路；
- 离线模式、在线模式、不同平台的行为差异；
- 性能预算内的响应时间与内存。

**不包含（另行规范）：**

- 账号、订单、支付、权益、云端 AI 服务商计费；
- 像素级视觉还原（另见 UI 还原规范，但“字段是否被消费”属于本规范）；
- 原版自身的云服务可用性、网络故障注入；
- 与原版无关的新功能。

### 1.3 参考产品

- 参考产品：星阙 Windows 原端（含其内置 Java/Python 核心与随包星历/数据）。
- 参考版本必须固定为某一可复现的安装包 + 运行时组合。
- 参考版本升级时，必须新建 Oracle Pack，不得覆盖旧 Pack。

---

## 2. 术语与定义

| 术语 | 定义 |
| --- | --- |
| **Oracle** | 星阙原端在冻结环境中的实际运行结果，作为唯一真值 |
| **Oracle Pack** | 一次冻结录制的不可变数据集：环境清单、输入、输出、哈希 |
| **Behavior Item** | 行为清单中的最小可验收单元，例如“八字-输入-晚子时开关” |
| **Behavior Contract** | 机器可读的输入/输出/分支/错误/副作用契约 |
| **Kernel** | 纯计算层：无 UI、无 IO、无全局状态、无隐式当前时间 |
| **Adapter** | HTTP / Tauri / C ABI / WASM / 移动端桥接层 |
| **P100** | 行为对齐（允许混合实现） |
| **N100** | 原生替代（不依赖原版运行时） |
| **Verified** | 有 Oracle 对照证据并满足比较规则 |
| **Excepted** | 经批准的例外，必须有 ID、理由、负责人、复审日期 |
| **Reference Anomaly** | 参考实现自身矛盾或异常，默认复刻并登记 |
| **Structural Field** | 分类/枚举/布尔/计数/索引/键集合/数组长度等 |
| **Continuous Field** | 黄经、赤经、赤纬、高度、速度、orb 等连续数值 |
| **Oracle Drift** | Oracle 版本、环境或数据与登记不一致 |
| **Fail-closed** | 无法计算时明确拒绝，不返回近似值或演示数据 |

---

## 3. 总则（规范性）

- **P1 Oracle 唯一**：不得用“源码看起来应该如此”替代实际运行结果。
- **P2 清单分母**：任何“完成度”必须能追溯到 Behavior Item。
- **P3 禁止静默近似**：无法精确计算时必须 fail-closed；禁止硬编码样例、演示数据、近似公式。
- **P4 同库同版**：精度关键路径必须使用与 Oracle 相同版本、相同参数、相同数据的星历/历法/数学库。
- **P5 默认复刻参考行为**：包括参考侧的 bug、截断、哈希顺序、异常格式；不得擅自“修正”。
- **P6 结构零容忍**：星座、月宿、宫位、卦、干支、相位类型、分支、键集合、数组长度必须完全一致。
- **P7 一技法一生产实现**：同一技法不得同时存在两个对外生产实现；测试/Oracle 实现必须隔离。
- **P8 证据优先**：没有证据的行为视为未验证。
- **P9 例外显式**：所有例外必须有 ID、理由、证据、负责人、批准人、复审日期。
- **P10 重构不改行为**：重构前必须先有特征测试（characterization tests）。

---

## 4. 验收目标与实现模式

### 4.1 目标层级

| 层级 | 目标 | 说明 |
| --- | --- | --- |
| **P100** | 行为对齐 | 发布必须达到 |
| **N100** | 原生替代 | 按技法路线图逐步达到 |
| **U100** | UI 完整消费 | 输出字段被 UI/AI/导出完整消费 |
| **X100** | 跨平台一致 | Windows/Linux/macOS/Android/Harmony/Web 结构一致、数值有界 |

### 4.2 允许的实现模式

| 模式 | 适用 | 要求 |
| --- | --- | --- |
| Native Kernel | 热路径、结构化算法、移动端精度关键路径 | 必须通过 P100 差分 |
| 原版引擎 WASM | 长尾、数据密集、高风险算法 | 同一 Oracle 版本；接口走 Contract |
| TS Kernel | UI 派生、轻量算法、离线回退 | 必须与 Oracle 差分 |
| 旧 BFF | 尚未 N100 的技法 | 必须标注“非原生”，不得宣称 N100 |
| 混合 | 上述组合 | 每一段都必须有独立证据 |

**禁止：** 同一技法在无标注的情况下同时走两条生产路径；禁止用“近似公式”或“演示样例”填补未实现分支。

---

## 5. Oracle 冻结规范

### 5.1 Oracle 身份清单

每个 Oracle Pack 必须记录：

| 项 | 示例 | 要求 |
| --- | --- | --- |
| 产品版本 | `3.11.3` | 必须 |
| 安装包 SHA256 | `...` | 必须 |
| Java 版本 | `17.0.10` | 必须 |
| Python 版本 | `3.11.x` | 必须 |
| Node/Electron 版本 | `...` | 如适用 |
| Swiss Ephemeris 版本 | `...` | 必须 |
| 星历文件清单 | `sepl_18.se1` 等 + SHA256 | 必须 |
| sxtwl 版本 | `...` | 必须 |
| 历法/数据包版本 | `...` | 必须 |
| OS / 架构 | `Windows 11 x64` | 必须 |
| Locale | `zh-CN` | 必须 |
| 时区 | `Asia/Shanghai` | 必须 |
| 随机种子策略 | 固定 seed / 录制 seed | 必须 |
| 录制时间 | ISO-8601 | 必须 |

### 5.2 Oracle Pack 目录格式

```
oracle/<oracle-id>/
├── manifest.json
├── environment.json
├── cases/
│   ├── <behavior-id>/<case-id>.json
│   └── ...
├── ui-snapshots/            # 可选：纯前端算法
├── hashes.sha256
└── README.md
```

`manifest.json` 至少包含：

```json
{
  "oracleId": "horosa-win-3.11.3-runtime-728c297e",
  "createdAt": "2026-10-24T00:00:00+08:00",
  "productVersion": "3.11.3",
  "installerSha256": "...",
  "runtimeFingerprint": "...",
  "ephemeris": { "version": "...", "files": [{ "name": "sepl_18.se1", "sha256": "..." }] },
  "locale": "zh-CN",
  "timezone": "Asia/Shanghai",
  "cases": 0,
  "hash": "..."
}
```

### 5.3 录制协议

每一例必须记录：

- `behaviorId`：对应行为清单 ID；
- `caseId`：稳定 ID，不含时间戳；
- 请求方法/路径/头/体（或前端调用参数）；
- 完整响应：status、headers、body；
- 环境：Oracle ID、locale、时区、星历版本；
- 随机种子/固定时钟（如适用）；
- 录制时间、录制人/脚本版本；
- 输入与输出的 SHA256。

### 5.4 不可变与版本化

- Oracle Pack 一旦冻结，**不得覆盖**；修正必须新建 `oracle/<new-id>`。
- 所有金标、差分报告、DoD 必须引用 Oracle ID。
- Oracle 升级 = 新 Pack + 全量重录 + 新基线；不得“只补差异”。

### 5.5 Oracle 漂移检测

- CI 必须校验 `manifest.hash`、`hashes.sha256`、星历/数据文件 SHA256。
- 任何漂移 = 红灯；禁止用当前环境“重新生成”后继续使用旧证据。
- 漂移修复必须记录：原因、影响范围、重录案例、复审人。

### 5.6 参考异常登记

参考实现自身矛盾时（例如同一响应内 `dayOfWeek` 与 `jdn` 不一致）：

- 默认 **复刻**，不修正；
- 登记 `REF-ANOMALY-<id>`：行为项、证据、参考版本、影响、负责人、复审日期；
- 可提供 `corrected` 模式，但默认关闭，且必须单独验收；
- 参考侧修复后，异常登记必须复审并删除或更新。

---

## 6. 行为清单（Behavior Inventory）

### 6.1 作用

行为清单是**覆盖分母**。没有清单，就没有“100%”。

### 6.2 ID 规范

```
HB.<DOMAIN>.<TECHNIQUE>.<SUBTECHNIQUE>.<ASPECT>.<DETAIL>
```

示例：

```
HB.DESTINY.BAZI.INPUT.AFTER23_NEW_DAY
HB.DESTINY.BAZI.OUTPUT.PILLARS.YEAR_GANZHI
HB.DESTINY.BAZI.BRANCH.ADJUST_JIEQI
HB.DIVINATION.QIMEN.OPTION.QIJU_METHOD
HB.TOOLS.CALENDAR.ERROR.INVALID_DATE
HB.AUXILIARY.HORARY.OUTPUT.SIGNIFICATOR
```

规则：

- `DOMAIN`：`DESTINY` / `DIVINATION` / `TOOLS` / `CONTENT` / `ADMIN`。
- `ASPECT`：`INPUT` / `OUTPUT` / `BRANCH` / `ERROR` / `SIDE_EFFECT` / `PERSISTENCE` / `PERFORMANCE`。
- ID 必须稳定；重命名必须保留旧 ID 的映射。

### 6.3 行为项字段

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `id` | 是 | 行为 ID |
| `domain` | 是 | 命/卜/工具/内容/管理 |
| `technique` | 是 | 主技法 |
| `subTechnique` | 否 | 子技法/页签 |
| `tab` | 否 | UI 页签 |
| `aspect` | 是 | 输入/输出/分支/错误/副作用/持久化/性能 |
| `description` | 是 | 一句话说明 |
| `sourceRef` | 是 | 原版源码 file:line |
| `uiRef` | 否 | 原版 UI 组件 file:line |
| `contractRef` | 是 | 契约路径 |
| `oracleCaseIds` | 是 | 至少 1 个 Oracle case |
| `precisionClass` | 是 | C0–C6 |
| `status` | 是 | `unverified` / `in-progress` / `verified` / `excepted` / `deprecated` / `not-applicable` |
| `owner` | 是 | 负责人 |
| `evidence` | 是 | 差分报告/测试/DoD 链接 |
| `notes` | 否 | 备注 |

### 6.4 状态机

```
unverified → in-progress → verified
                     ↘ excepted
verified → in-progress   （回归失败）
excepted → verified      （例外关闭）
any → deprecated         （原版移除）
any → not-applicable     （需批准与理由）
```

- `verified` 必须有 Oracle 对照证据；仅有单测不算。
- `excepted` 必须有 `EXC-<id>` 记录，包含理由、证据、负责人、批准人、复审日期。
- `not-applicable` 必须逐项说明；禁止批量标记。

### 6.5 清单生成

- 必须结合：原版源码 AST 枚举 + 端点清单 + UI 控件清单 + 人工评审。
- 必须包含**负空间**：未实现分支、参考侧不支持组合、平台差异、历史兼容路径、已知异常。
- 必须覆盖：每个选项的每个取值、每个预设、每个错误分支、每个保存/恢复/导出路径。
- 清单本身必须版本化；新增技法/选项必须先加清单项，再写代码。

### 6.6 清单验收

- 每个技法必须有清单，且清单评审通过。
- 没有清单的技法，完成度视为 0%，不得发布。
- 清单覆盖不到的动态分支（如运行时生成的选项）必须登记为 `dynamic`，并给出运行时枚举证据。

---

## 7. 行为契约（Behavior Contract）

### 7.1 契约地位

契约是**机器可读的单一真值**，用于生成：

- Rust 结构体 / TS 类型 / JSON Schema；
- 输入校验；
- 测试夹具；
- 文档；
- 端点适配器。

**禁止**手写第二份字段表；禁止契约与实现各自维护。

### 7.2 输入契约

每个输入字段必须声明：

```yaml
inputs:
  date:
    type: string
    required: true
    format: "YYYY-MM-DD"
    validation: "valid_civil_date"
  time:
    type: string
    required: true
    format: "HH:mm:ss"
  zone:
    type: string
    required: true
    format: "±HH:MM | IANA"
  lat:
    type: string
    required: true
    format: "DMS | decimal"
  after23NewDay:
    type: boolean
    default: true
    branch: "day_boundary"
  lateZiHourUseNextDay:
    type: boolean
    default: true
    dependency: "after23NewDay == true"
  timeAlg:
    type: enum
    values: [real_solar, direct, mean_solar]
    default: real_solar
```

必须记录：

- 默认值、范围、单位、枚举；
- 字段依赖/互斥；
- 时间语义（时区、DST、真太阳时、晚子时、跨日、闰月、历法切换）；
- 地点语义（经纬度格式、海拔、南半球、极地）；
- 非法输入边界；
- 流流派/预设对应的算法分支。

### 7.3 输出契约

```yaml
outputs:
  Result:
    type: object
    required: [pillars, luck, shensha]
    fields:
      pillars:
        type: array
        length: 4
        items:
          year: { type: string, format: "ganzhi", precision: C3 }
          month: { type: string, format: "ganzhi", precision: C3 }
          day: { type: string, format: "ganzhi", precision: C3 }
          time: { type: string, format: "ganzhi", precision: C3 }
      luck:
        type: array
        order: "reference"
        items:
          startAge: { type: number, precision: C1 }
          ganzhi: { type: string, precision: C3 }
```

必须记录：

- 字段名、类型、必填/可选；
- 数组顺序与长度；
- 数值格式（小数位、舍入、负零）；
- 字符串格式（分隔符、补零、繁简、DMS、空值）；
- `null` 与缺键的语义；
- 错误信封（status/code/message 类别）。

### 7.4 分支契约

每个选项/预设/流派必须是一个 `branch`：

```yaml
branches:
  - id: BR.BAZI.GENDER.MALE
    option: gender
    value: male
    oracleCases: [bazi-b01, bazi-b07]
  - id: BR.BAZI.GENDER.FEMALE
    option: gender
    value: female
    oracleCases: [bazi-b04, bazi-b12]
```

要求：

- 每个分支至少 1 个 Oracle case；
- 分支组合（选项 × 选项）必须按风险抽样，关键组合全覆盖；
- 未实现分支必须 `fail-closed` 并在契约中标注 `unsupported: true`。

### 7.5 副作用契约

必须声明：

- 写入的本地存储键/文件路径；
- 网络调用（是否允许、目标、超时）；
- 缓存键与失效条件；
- 随机种子/时钟依赖；
- 导出/导入格式；
- 对存档/版本历史的影响。

### 7.6 契约变更

- 契约版本化（`contractVersion`）；
- 破坏性变更必须新增大版本，并重录受影响 Oracle；
- 任何契约变更必须同步更新行为清单与测试。

---

## 8. 精度标准

### 8.1 字段分类

| 级别 | 类型 | 比较规则 | 示例 |
| --- | --- | --- | --- |
| **C0** | 结构/分类 | 完全相等 | 星座、月宿、宫位、卦、干支、相位类型、布尔、枚举 |
| **C1** | 离散数值 | 完全相等 | 局数、序号、计数、年月日、条文号、索引 |
| **C2** | 连续数值 | 同库同版逐位或 ≤1 ULP；跨平台按字段容差 | 黄经、赤经、赤纬、高度、速度、orb |
| **C3** | 格式化字符串 | 逐字节相等 | 时间串、DMS、方向串、断语 |
| **C4** | 顺序 | 用户可见则完全相等；否则按登记规则规范化 | 关系项数组、神煞列表、关系数组 |
| **C5** | 随机 | 固定种子可重放；记录种子与算法 | 摇卦、抽牌、骰子 |
| **C6** | 错误 | status + code + 类别完全相等；message 可归类 | 非法日期、缺参数、超范围 |

### 8.2 结构不变量（硬红）

以下任一不一致，直接判失败，不允许用数值容差解释：

- 星座、月宿、宫位、宫界、卦、干支、局数、分支；
- 相位类型、相位是否存在、是否入相位/出相位；
- 数组长度、对象键集合、枚举值；
- 布尔标志；
- 字符串类别（如“有/无”“阴/阳”）。

### 8.3 连续数值容差

- **Native（同库同版）**：必须逐位相等或 ≤1 ULP；不得使用宽松 epsilon。
- **Wasm / 跨平台**：结构必须完全一致；数值按字段给容差，例如：
  - 黄经/赤经：`abs ≤ 1e-7` 度；
  - 时间：`abs ≤ 1e-5` 秒；
  - orb：`abs ≤ 1e-7` 度；
  - 速度：按字段单独定义。
- 容差必须来自“参考精度 + 库的 ULP + 平台差异测量”，不得拍脑袋。
- 每个字段的容差必须写入契约，并在报告中显示最大观测差。

### 8.4 时间与历法

必须明确并测试：

- Gregorian / Julian 切换（1582-10-04/15）；
- 时区偏移、夏令时、历史时区；
- 闰秒/ΔT；
- 真太阳时、平太阳时、直接时间；
- 晚子时/早子时/日界；
- 闰月、月序、农历月首；
- 节气秒级边界（交节前后 1 秒/1 分钟）；
- 1900 年前、9999 年后、负年份；
- 极地/高纬度的日出日落与宫位。

**原则：对齐参考精度，不擅自提高或降低。**

### 8.5 星历与双历法

- 星历必须使用与 Oracle 相同版本、相同 `.se1` 文件、相同 flag。
- 若参考实现同时使用 Swiss 与 sxtwl（例如显示时刻 vs 边界判定），必须**按技法复刻两条链路**；不得统一成一条。
- 禁止用“更准”的 Swiss 替换参考的 sxtwl 边界判定；结构翻转是用户可见错误。
- 所有星历/数据文件必须版本化 + SHA256；CI 校验。

### 8.6 随机性

- 每个随机算法必须支持显式种子；
- Oracle 录制必须记录种子；
- 无种子时使用系统熵，但测试必须能重放；
- 禁止在纯计算 Kernel 内隐式调用随机数。

### 8.7 浮点与格式化

- 舍入模式必须显式：Python `round`（banker's）vs half-up vs truncate；
- 负零、科学计数法、尾零、`null` vs 缺键必须定义；
- 字符串格式化必须逐字节对齐参考（含繁简、分隔符、空格）；
- 跨平台 libm 差异必须测量并登记，不得假设一致。

### 8.8 比较器规则

比较器必须：

- 递归比较对象键集合（双向）；
- 数组长度 + 逐元素顺序；
- 字符串逐字节；
- 数字按契约的 precisionClass；
- `null` 与缺键区分；
- 错误按 status + code + 类别；
- 输出结构化 diff：`path / expected / actual / class / severity`。

比较器必须有**负例自检**：故意篡改一个字段，测试必须变红。

---

## 9. 架构与重构要求

### 9.1 四层架构

```
UI / Adapters
  └─ Contract（Schema + Validation + Types）
       └─ Kernel（纯计算）
            └─ Oracle / Data（星历、历法表、条文库、种子、版本）
```

### 9.2 Kernel 规则

- 纯函数；无 DOM、无 `window`、无 `localStorage`、无网络、无全局状态；
- 当前时间、随机种子、locale、时区必须由参数传入；
- 输入/输出为普通结构体；
- 一个算法族一个模块；
- 失败必须返回明确错误，不得返回近似值；
- 每个 Kernel 必须有直接单测。

### 9.3 Contract 规则

- 一份 Schema，生成 Rust/TS/移动端类型；
- 校验在边界层完成，Kernel 不再重复校验；
- 契约版本与实现版本绑定；
- 禁止手写第二份字段表。

### 9.4 一技法一生产实现

- 同一技法只能有一个对外生产实现；
- 其他实现只能作为 Oracle/测试/回退，且不得对外暴露；
- 若必须保留旧 BFF，必须在能力表中标注 `non-native`，并进入 N100 路线图；
- 禁止“双写”导致两个结果都可能被用户看到。

### 9.5 长尾算法策略

- 数据密集/低频/高风险算法（塔罗、风水 16 派、数算条文、玄史、名人库）优先：
  1. 原版引擎 WASM / 嵌入式运行时；
  2. 原版 TS/JS 逐字随包；
  3. 最后才考虑 Rust 重写。
- 无论哪种方式，都必须走同一 Contract 和同一 Oracle 差分。

### 9.6 数据与版本

- 星历、sxtwl 表、条文库、牌义库、名数据库必须：
  - 从原版机械提取，不手抄；
  - 记录 SHA256；
  - 有生成脚本和版本号；
  - CI 校验哈希。
- 数据变更必须重跑受影响行为项。

### 9.7 平台适配

- HTTP / Tauri / C ABI / WASM 只做协议适配，不做算法；
- 精度关键路径（星历、宫界、节气）优先 native C ABI；
- WASM 仅用于 Web/PWA 或长尾回退；
- 所有适配层共享同一 Contract 和同一比较器。

### 9.8 重构规则

- 重构前先写特征测试（characterization tests），锁定当前行为；
- 重构不得改变已验收行为；
- 采用绞杀者模式（strangler）：新实现并行跑，差分通过后再切流；
- 每次重构必须更新行为清单证据，不得丢失。

### 9.9 禁止事项

- 静默回退到近似值；
- 用演示数据/硬编码常量填补未实现；
- 能力表与实际实现不一致；
- 同一技法两套对外结果；
- 用“样本通过数”替代行为覆盖率；
- 未经批准修改 Oracle 或金标。

---

## 10. 测试体系

### 10.1 测试层级

| 层 | 名称 | 内容 | 门禁 |
| --- | --- | --- | --- |
| L0 | 单元 | Kernel 纯函数、边界、属性测试 | 每次提交 |
| L1 | 行为金标 | 每个 Behavior Item ≥1 例 | 每次提交（受影响项） |
| L2 | 边界矩阵 | 节气/闰月/DST/极地/时区/1900/负年/1582 | 每次提交（抽样）+ nightly 全量 |
| L3 | 差分模糊 | Oracle vs Port 随机输入 | nightly |
| L4 | 契约/端点 | 所有端点/ABI/Tauri/WASM 响应 | 每次提交 |
| L5 | UI 行为 | 页签/选项/保存/恢复/导入导出 | 每次提交（关键路径）+ 发布前全量 |
| L6 | 跨平台/性能 | Windows/Linux/macOS/Android/Harmony/Web | nightly + 发布前 |

### 10.2 固定金标

- 每个行为项至少 1 例；
- 每个分支至少 1 例；
- 每个错误分支至少 1 例；
- 每个持久化/导出路径至少 1 例；
- 每例必须引用 Oracle ID 和 case ID。

### 10.3 边界矩阵（最低要求）

必须覆盖：

- 交节前后：前 1 秒、交节秒、后 1 秒、跨分钟、跨日；
- 闰月：闰月前/中/后、闰月大小月；
- 夏令时：进入/退出、重复小时、跳过小时；
- 时区：±14:00、±00:00、+05:45、-04:30、历史偏移；
- 纬度：极地、极昼/极夜、南半球；
- 年份：1900 前、1582 前后、9999 后、负年；
- 农历：月首、月末、闰月、大小月；
- 随机：固定种子、边界种子、重复种子；
- 非法输入：缺字段、类型错、超范围、空值、非法日期。

### 10.4 差分模糊测试

输入生成器必须覆盖：

- 合法随机输入；
- 合法性边界；
- 非法输入；
- 选项组合；
- 时区/地点/日期极端值；
- 参考侧已知异常区间。

执行：

- 同一输入 → Oracle vs Port；
- 按 C0–C6 比较；
- 生成结构化 diff；
- 自动分类：结构差异 / 数值超界 / 字符串差异 / 顺序差异 / 错误差异；
- 失败案例自动最小化（可选）；
- 新失败必须进入行为清单或异常登记。

### 10.5 端点/契约测试

- 每个端点/ABI 方法必须有：
  - 正常响应；
  - 缺参数；
  - 非法参数；
  - 边界参数；
  - 错误信封；
  - 默认值/回显字段；
  - 顺序/格式。
- 不能只测 3 组端点或只测默认参数。

### 10.6 UI 行为测试

- 每个页签/选项/预设至少 1 条交互路径；
- 保存/恢复/导入/导出/备份必须真实往返；
- 空态/错误态/加载态必须覆盖；
- 字段被 UI 消费的数量必须纳入覆盖（不是“后端有字段”就算完成）。

### 10.7 跨平台测试

- 同一输入在 Windows native / wasm / Android / Harmony / Web 上：
  - C0 结构完全一致；
  - C1/C3 完全一致；
  - C2 在字段容差内；
  - C6 完全一致。
- 任何结构翻转 = 红灯。

### 10.8 性能测试

每个技法定义预算：

- P50/P95 延迟；
- 冷启动/热启动；
- 内存峰值；
- 离线可用性；
- 大批量扫描（择日等）超时行为。

### 10.9 负例与变异测试

- 比较器必须能捕获故意篡改；
- 关键规则（顺序、格式、错误码）必须有负例；
- 禁止“比较器失效导致全绿”。

---

## 11. 每技法 Definition of Done

一门技法只有同时满足以下 12 条，才允许标记 `P100 verified`：

- [ ] 1. Behavior Inventory 完整，且评审通过。
- [ ] 2. 输入契约完整（默认值/范围/依赖/校验/时间/地点语义）。
- [ ] 3. 输出契约完整（字段/顺序/格式/null/错误信封）。
- [ ] 4. 所有选项/预设/流派分支至少各 1 例。
- [ ] 5. 所有错误分支与非法输入边界已覆盖。
- [ ] 6. 结构字段（C0/C1）完全一致。
- [ ] 7. 连续字段（C2）在字段容差内，且报告最大观测差。
- [ ] 8. 字符串/时间/顺序（C3/C4）逐字节一致。
- [ ] 9. 随机/时钟依赖可重放（C5）。
- [ ] 10. 端点/ABI/UI 契约测试通过。
- [ ] 11. 跨平台结构一致、数值有界。
- [ ] 12. 性能预算内；例外已登记并有负责人/复审日期。

**N100 额外要求：**

- [ ] 生产路径不再调用原版 Java/Python/JS 运行时；
- [ ] 原版引擎仅作为测试 Oracle 存在；
- [ ] 能力表中标注为 `native`；
- [ ] 离线/在线行为一致。

---

## 12. 发布门禁与 CI

### 12.1 PR 门禁

- 受影响行为项必须全部 `verified` 或 `excepted`；
- 不得回归已 `verified` 的行为；
- 契约 Schema 校验通过；
- Oracle 哈希未漂移；
- 新增行为项必须同时新增测试/证据；
- 禁止跳过门禁（`--no-verify`、白名单临时放行）。

### 12.2 Nightly

- 全量 L2 边界矩阵；
- 全量 L3 差分模糊；
- L6 跨平台；
- Oracle 漂移检测；
- 性能趋势。

### 12.3 发布门禁

- P100 覆盖率 = 100%（verified + approved exceptions）；
- 无未批准例外；
- 无 Oracle 漂移；
- 性能预算达标；
- UI 字段消费率达标；
- 发布报告包含：覆盖率、例外清单、最大数值差、跨平台结果、未实现项。

### 12.4 看板

必须按以下维度展示：

- 技法 × 层（Kernel / 端点 / UI / 跨平台）；
- 状态（unverified / in-progress / verified / excepted）；
- 证据链接；
- 数值最大差；
- 例外清单；
- Oracle 版本。

**禁止**只展示“金标通过数”作为完成度。

---

## 13. 例外与豁免

### 13.1 例外类型

| 类型 | 说明 | 示例 |
| --- | --- | --- |
| Reference Anomaly | 参考自身矛盾/异常 | `dayOfWeek` 与 `jdn` 冲突 |
| Platform Limitation | 某平台无法实现 | 某平台无文件系统 |
| Out of Scope | 明确不在本次范围 | 云端支付 |
| Accepted Risk | 已知风险，暂不修 | 极端年份无 Oracle 覆盖 |

### 13.2 例外记录

```yaml
id: EXC-0001
behaviorId: HB.TOOLS.CALENDAR.OUTPUT.DAY_OF_WEEK
type: reference_anomaly
reason: "参考响应内部 dayOfWeek 与 jdn 自相矛盾"
evidence: "oracle case calendar-b21; probe report ..."
owner: "..."
approver: "..."
reviewDate: "2027-01-31"
userVisible: false
correctedMode: false
```

要求：

- 每个例外必须有 ID、理由、证据、负责人、批准人、复审日期；
- 例外不得永久静默存在；
- 到期必须复审：修复、续期或删除；
- 用户可见的例外必须在 UI/文档中明确说明。

### 13.3 修正模式

- 默认复刻参考行为；
- 可提供 `corrected` 模式，但：
  - 默认关闭；
  - 单独验收；
  - 不得影响默认输出；
  - 必须登记为独立行为项。

---

## 14. 报告与度量

### 14.1 核心指标

| 指标 | 定义 |
| --- | --- |
| P100 覆盖率 | `(verified + approved_exceptions) / (all - N/A)` |
| N100 覆盖率 | 无原版运行时依赖的技法占比 |
| 结构差异数 | C0/C1/C4 不一致数，必须为 0 |
| 数值最大差 | C2 每字段最大观测差 |
| 字符串差异数 | C3 不一致数，必须为 0 |
| 错误差异数 | C6 不一致数，必须为 0 |
| 例外数 | 按类型/负责人/到期日 |
| Oracle 漂移 | 0 |
| UI 字段消费率 | 被 UI/AI/导出消费的契约字段占比 |
| 跨平台通过率 | 各平台结构/数值/错误通过率 |

### 14.2 报告格式

每次发布必须生成：

- 覆盖率总表；
- 技法明细；
- 例外清单；
- 数值差 Top N；
- 未实现分支清单；
- 跨平台结果；
- Oracle ID/哈希；
- 复跑命令与产物路径。

### 14.3 完成声明

只有覆盖率为 100% 且无未批准例外时，才允许写：

> “Horosa vX 对星阙 vY 的移植验收覆盖率为 100%（P100）；N100 覆盖率为 Z%。”

不得使用“基本完成”“差不多”“金标全绿”等模糊表述。

---

## 15. 实施路线图

| 阶段 | 目标 | 退出条件 |
| --- | --- | --- |
| **P0 冻结与规范** | Oracle 冻结、精度分级、Inventory/Contract 模板 | 规范评审通过；Oracle Pack 可复现 |
| **P1 样板技法** | 选 Java/Python/JS 各一门打通全流程 | 3 门技法 P100；差分报告可复现 |
| **P2 核心技法** | 命/卜/工具核心技法批量迁移 | 每技法 DoD 12 条；覆盖率看板上线 |
| **P3 长尾补齐** | WASM/原版包装补齐长尾 | P100 覆盖率 100% |
| **P4 原生替代** | 逐技法 N100 | N100 覆盖率达到路线图目标 |
| **持续** | nightly 差分、Oracle 升级、例外复审 | 漂移 0；例外有主 |

---

## 16. 模板

### 16.1 Oracle Manifest

```json
{
  "oracleId": "horosa-win-<version>-<runtime>",
  "createdAt": "2026-10-24T00:00:00+08:00",
  "productVersion": "x.y.z",
  "installerSha256": "...",
  "runtimeFingerprint": "...",
  "ephemeris": {
    "version": "...",
    "files": [{ "name": "sepl_18.se1", "sha256": "..." }]
  },
  "locale": "zh-CN",
  "timezone": "Asia/Shanghai",
  "cases": 0,
  "hash": "..."
}
```

### 16.2 Behavior Inventory Row

```json
{
  "id": "HB.DESTINY.BAZI.INPUT.AFTER23_NEW_DAY",
  "domain": "DESTINY",
  "technique": "bazi",
  "subTechnique": null,
  "tab": "input",
  "aspect": "INPUT",
  "description": "晚子时是否换日",
  "sourceRef": "astrostudyui/src/components/cntradition/BaZi.js:...",
  "uiRef": "astrostudyui/src/components/cntradition/BaZi.js:...",
  "contractRef": "contracts/bazi.yaml#inputs.after23NewDay",
  "oracleCaseIds": ["bazi-b01", "bazi-b07"],
  "precisionClass": "C0",
  "status": "verified",
  "owner": "bazi-owner",
  "evidence": ["reports/bazi-diff-2026-10-24.json"],
  "notes": ""
}
```

### 16.3 Behavior Contract

```yaml
contractVersion: 1
technique: bazi
oracle: horosa-win-<version>-<runtime>

inputs:
  date:
    type: string
    required: true
    format: "YYYY-MM-DD"
  time:
    type: string
    required: true
    format: "HH:mm:ss"
  zone:
    type: string
    required: true
  lat:
    type: string
    required: true
  lon:
    type: string
    required: true
  gender:
    type: enum
    values: [male, female]
    default: male
  after23NewDay:
    type: boolean
    default: true

outputs:
  Result:
    type: object
    required: [pillars, luck, shensha]

branches:
  - id: BR.BAZI.GENDER.MALE
    option: gender
    value: male
    oracleCases: [bazi-b01]
  - id: BR.BAZI.GENDER.FEMALE
    option: gender
    value: female
    oracleCases: [bazi-b04]

errors:
  - code: INVALID_DATE
    when: "date/time 无法解析"
    oracleCases: [bazi-e01]

sideEffects:
  storage: []
  network: []
  random: false
```

### 16.4 Differential Report

```json
{
  "oracleId": "horosa-win-...",
  "behaviorId": "HB.DESTINY.BAZI.OUTPUT.PILLARS.YEAR_GANZHI",
  "caseId": "bazi-b01",
  "status": "pass",
  "diffs": [],
  "maxNumericDelta": null,
  "ranAt": "2026-10-24T00:00:00+08:00",
  "command": "cargo xtask verify ..."
}
```

### 16.5 DoD Sign-off

```yaml
technique: bazi
oracle: horosa-win-...
p100:
  inventory: verified
  inputContract: verified
  outputContract: verified
  branches: verified
  errors: verified
  structural: pass
  numeric: pass (max 0.0)
  strings: pass
  random: n/a
  endpoints: pass
  ui: pass
  crossPlatform: pass
  performance: pass
n100:
  native: false
  reason: "仍依赖旧 BFF"
exceptions: []
signoff:
  owner: "..."
  reviewer: "..."
  date: "2026-10-24"
```

---

## 17. 附录

### 17.1 必测边界清单

- 交节前 1 秒 / 交节秒 / 交节后 1 秒；
- 晚子时 23:00 / 23:59:59 / 00:00；
- 闰月前后 / 闰月大小月；
- 1582-10-04 / 1582-10-15；
- 1900-01-01 / 9999-12-31 / 负年份；
- 极地纬度 ±66.5° 以上；
- 时区 ±14:00、+05:45、-04:30；
- DST 进入/退出重复小时；
- 固定随机种子的边界值；
- 空值/缺字段/类型错/超范围。

### 17.2 精度示例

| 场景 | 判定 |
| --- | --- |
| 黄经差 1e-9 度，星座相同 | 通过（C2） |
| 黄经差 1e-9 度，星座翻转 | 失败（C0） |
| 时间差 1 秒，跨日 | 失败（C1/C3） |
| 时间差 0.5 秒，参考截断 | 失败（C3） |
| 关系项数组顺序不同 | 失败（C4），除非参考使用哈希且有登记规则 |
| 错误 message 文案不同但 code/类别相同 | 通过（C6），需登记 |
| 参考自身 dayOfWeek 矛盾 | 复刻；异常登记 |

### 17.3 参考异常处理原则

1. 默认复刻；
2. 登记 `REF-ANOMALY`；
3. 不因“看起来不对”而修正；
4. 修正模式必须独立、默认关闭、单独验收；
5. 参考侧修复后，复审并删除/更新异常。

### 17.4 变更管理

- 本规范变更必须版本化；
- 破坏性变更必须重录 Oracle、重跑全量差分；
- 任何“降低门槛”的变更必须由负责人批准并记录理由；
- 禁止在发布前临时放宽比较器。

---

## 18. 生效与评审

- 本规范自评审通过之日起生效。
- 首次落地必须完成：
  1. Oracle Pack 冻结；
  2. 3 门样板技法的 Behavior Inventory + Contract；
  3. 差分报告与 DoD 样板；
  4. CI 门禁接入；
  5. 覆盖看板上线。
- 未完成上述 5 项前，不得宣称任何“100% 移植完成”。

---

**文档结束**
