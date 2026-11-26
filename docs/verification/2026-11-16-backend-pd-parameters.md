# 主限参数与参考实现对照

## 来源与范围

`scripts/audit/record-backend-pd-parameters.py` 在原参考源码中直接调用 `PerChart(...).getPredict().getPrimaryDirection()`，使用合成出生资料，记录返回行与参考归一化参数。样本和源码 SHA-256 保存在 `rust/horosa-western/test-data/backend-pd-parameters-original.json`；录制环境 Swiss Ephemeris 为 2.10.03。夹具共 80 项，覆盖追加名单、年数、小相位、顺逆和相位侧开关、无效选项回退。它不是所有出生地点、方法和入参类型的穷举。

Rust 当前能力测试位于 `astro_primary_optional_full_validation.rs` 的五个 `backend_pd_parameter_*`。对返回表逐行比较标识、类别、弧度和日期，弧度误差阈值为 1e-7；比较按标识分组，不验证不同行之间的原始排序。参考抛异常的情况验证 Rust 同样返回错误，尚未对齐异常的类型和文案。

极点输出另由 `scripts/audit/record-backend-pdpoles-parameters.py` 直接调用参考 `getPdPoles()`，保存 21 组完整回包及源码 SHA-256 至 `rust/horosa-western/test-data/backend-pdpoles-parameters-original.json`。`astro_primary_poles_original.rs` 的专项测试核对投影、全部极点名称和值，容差小于 0.000001。

## 变更与验证

原版参数允许逗号分隔名单并过滤未知项目，将年数四舍六入、遇半取偶后限制在 1–3000，按特定字符串规则解释方向开关；未知配置回落默认。显式未知或空主限类型进入 Flatlib 双类别表，而数值 2 和 3 分别进入界主限。小数相位用于实际计算、保留重复项，各分支使用参考自己的标识格式。

修改前主代理运行五组测试，五组均失败：45° 被拒、未知框架被拒、CSV 名单产生 19 行而非 30 行、字符串 `false` 产生 19 行而非 11 行、字符串年数产生 121 行而非 38 行。新增边界样本又复现负相位北交点、字符串相位侧、极点 CSV 与字符串开关差异，以及原生相位数量限制缺失。

修复后主代理执行专项测试，9 项全部通过，退出码 0，测试耗时 1.95 秒：其中包括 80 个主限来源样本的五组测试、21 个极点来源样本，以及三项数量边界与重复项测试。完整 `horosa-western` 库测试之前在历史失败处中止，不能据此宣称全套通过；独立 `/predict/td` 来源用例和相关主限回归正在排队。

世俗 Frame 将数字字符串相位转换为浮点数，黄道核心、Topocentric、界行、释放与 Legacy 则按参考报错。原生实现另外对有效数组设置 **256 项上限**，超过即返回错误，不截断、不去重；此上限是本机资源保护，并非参考功能。主表所有框架及独立 TD 均有此限制；非数组和空数组仍按参考回落默认相位。极大值和混合类型未穷举。
