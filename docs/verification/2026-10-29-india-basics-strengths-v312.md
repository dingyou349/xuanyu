# 3.12 印占基础与力量模块验证

来源为官方 v3.12.0 的完整 Python 源码、随包 Flatlib 和 Swiss Ephemeris 2.10.03。两个 oracle generator 直接调用该版本的真实方法，记录所有参与源码（含拆分后的 `jyotish_parts`）的 SHA-256；生产 Rust 不读取 oracle 或调用 Python。

本次计算迁移：

- 五支历以 D1 出生前最近日出确定星期，补 `basis` 和民用星期字段；极地日出不可得时按源实现回退民用星期。统一段界容差、望/朔名称及 Abhijit「牛」名称。
- 杰米尼卡拉卡、星战和复合友敌矩阵恒用 D1，回显 `basis: d1`；八分点采用新版同主双宫削减规则，Sodhya Pinda 随削减值更新。
- 六力采用连续 Dig、D1 的视日出/日没窗口、最近视午夜的实际时长、日出星期主及年/月主。极地 Nathonnatha 使用经度和 Swiss 均时差求视太阳时。
- Viṃśopaka 使用 20/18/15/10/7/5 分制；补星战加减、反退判断和近似口径元数据。燃烧按 D1 真经度，Jagradādi/Dīptādi 使用 D1 临时友敌，支持两种 `deeptadiKhala` 口径。
- 新版 `compute_india_strengths` 返回 `shadbalaBphs`、`strengths`、`bhavaBala` 三块；旧估计型 `shadbala` 不再混入该聚合结果。

独立源样本：

| 模块 | 完整分析 | 边界/单方法 | 纯函数 | 尊贵边界 | 实际 Rust 内核盘 |
| --- | ---: | ---: | ---: | ---: | ---: |
| basics | 112 | 330 | 12,506 | 6,336 | 102 |
| strengths | 782 | — | 19,330 | 含于完整分析 | 176 |

全部源样本生成成功，`expectedError` 为 0；纯函数数据仍保留源实现对无效输入的预期错误。覆盖公元前、1582 改历、历史儒略日期、日出前、日出/日没及分段临界、极昼/极夜、分盘及其变体、不同岁差/分宫、缺失行星、状态及速度边界。新增纯函数样本覆盖连续 Dig、连续两次星战和 Khala 两种流派。逐键检查结构及文本，数值容差为 `1e-10`。

已执行验证：

- `cargo test -p horosa-india --lib india_basics`：6 通过，0 失败；日志 `.data/v312-basics-green.log`。
- `cargo test -p horosa-india --lib india_strengths`：3 通过，0 失败；日志 `.data/v312-strengths-green.log`。
- 修改前，上述新版 oracle 分别复现了 5 个基础测试失败和 3 个力量测试失败；记录为 `.data/v312-basics-red.log` 与 `.data/v312-strengths-red.log`。
- `rustfmt --edition 2021` 与所改 Rust / generator 文件的 `git diff --check`：通过。

Windows Rust 验证沿用 `CC=clang-cl`、`CXX=clang-cl`、`AR=llvm-lib`、`CC_PREFER_CLANG_CL_OVER_MSVC=1`，并将 VS LLVM x64 bin 加入 PATH。

本记录只确认上述基础与力量模块。服务实际回包、整盘其他子块和浏览器界面由集成验收另行记录；未据此宣称印占全套或全产品完全一致。
