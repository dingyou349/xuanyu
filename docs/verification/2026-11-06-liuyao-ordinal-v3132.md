# 六爻周易卦序核验（3.13.2）

本卦 `Gua64.index` 是八宫数组的内部位置，不能直接加一作为周易卦序。随包原版卦库 `public/data/auxiliary/gua/<六爻串>.json` 的 `ord` 是对应卦序；参考端 `GuaDesc.js`、`GuaZhanMain.js` 也使用该字段。

本批依据由初爻到上爻的六个 0/1 线值读取周易序号，在本变卦盘、概览、TXT 和 AI 文本使用同一编号。结构化快照保留内部 `index`，另提供 `zhouyiOrdinal`；缺失或无效线值不推断编号。

- `tests/liuyao-ordinal-v3132.test.tsx` 逐项对照随包 64 卦的线值和卦序，覆盖地天泰页面、TXT、文本与结构化结果，以及错误线值。
- 内置浏览器以隔离合成盘核验：桌面盘面和概览、390×844 手机盘面均显示地天泰第 11 卦；测试页及临时代理已关闭。
- 六爻候选回归、候选类型检查和不写盘生产构建记录于 `web/.artifacts/liuyao-ordinal-candidate-{tests,types,build}.log`。

此批只修正卦序及输出，未修改起卦或八宫计算；六爻其他设置和全项目同步仍待核验。
