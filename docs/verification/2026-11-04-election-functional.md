# 择日功能核验（2026-11-04）

## 抽样范围

参考端为本机星阙 3.13，前端 build `7d09acb4b75bd1312a312fbee168497a3f59d70a`。以三张盘、26 类用事和 40 组流派或单项口径组合，比较择日判读中所选字段，共 3120 组，无差异。判读两侧使用同一份移植引擎，此检查验证所选输入字段和参数传播，不能作为独立引擎正确性证明。可用 `scripts/audit/aux-election-choices-v313.mjs` 重跑。

择日主限另以合成本命 `1990-01-01 12:00:00 +08:00`、`30n00/120e00`、Alcabitius 宫制、Lahiri 恒星黄道、Ptolemy 时间钥匙，对照参考 Python 排盘服务（Java `/chart` 所调用的服务）与本地 predictive 端点。双方各返回 364 行；以 `2026-11-04` 前后 240 日筛选，两侧均有以下两行，弧度、两点、方法和日期时刻一致：

| 弧度 | 发射点 | 承受点 | 方法 | 时间 |
| --- | --- | --- | --- | --- |
| 37.168573470390044 | S_Moon_90 | N_Jupiter_0 | Z | 2027-03-03 16:42:12 |
| 37.26973256013832 | D_Venus_60 | N_Neptune_0 | Z | 2027-04-09 14:51:25 |

运行 `node scripts/audit/election-pd-reference-v313.mjs` 可重现主限对照。脚本先验证参考 build，再向双方发送同一参数对象，核验窗口内两行的全部字段，并将报告写入 `.artifacts/election-pd-reference-v313/report.json`。默认参考前端、参考排盘、本地服务分别为 `127.0.0.1:8004`、`:8899`、`:8096`，可通过 `HOROSA_REFERENCE_WEB`、`HOROSA_REFERENCE_CHART`、`HOROSA_AUDIT_LOCAL` 覆盖。

## 回归

在隔离工作树运行：

```text
cd web
node node_modules/vitest/vitest.mjs run tests/election-pd-native-v313.test.tsx tests/aux-election-v313.test.tsx tests/election-panel.test.tsx tests/election-native-integration.test.tsx --reporter=dot
```

4 个文件、65 项测试通过。覆盖扫描条件变更和迟到请求、主动取消保留已完成项、本命及盘面设置变更后的主限取参、用户自定义岁差、网页和桌面主限返回格式、空结果与错误，以及界面显示。内置浏览器也以该合成本命和所列宫制、黄道验证了两条主限命中的显示。

上述主限数值对照只覆盖一张本命和一组盘面参数，判读抽样也只覆盖脚本所列字段与选项；不表示全部择日功能、全部参数或所有边界已完成验证。
