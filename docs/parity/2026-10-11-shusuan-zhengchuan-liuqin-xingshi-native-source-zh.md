# 玄语全技法本地对齐：神数正传·六亲范围秘音断妻姓氏 Rust 源精确移植（2026-10-11）

## 本轮任务边界与排他

- 对齐星阙 Windows 原版源码的全部本地技法，用户暂不进行 AI 挂载、全局报告链、移动端真机测试。
- 开始前核验 `master` = `origin/master` = `4fac703796a067d413221c398463f72097d9ee29`；工作区存在并发开发者（参评数、塔罗、玄视、Android 等）的未提交文件，必须原样保留。
- 以 Windows `FileMode.CreateNew` 原子方式取得 `.git/horosa-local-parity-exclusive.lock`，owner `wc_sess_POTuTWdj8C8lmLBx`；提交推送后只由本 session 清理自己的锁。下一轮仍需重新获取，不能仅凭此文档视为拥有锁。

## 星阙未修改原始计算源码

- `.data/pc-build-spike/src/utils/zhengchuanLiuqinLocal.js::calcQiziXingshi` 及 `radicalElement`。
- `.data/pc-build-spike/src/utils/zhengchuanShaoziLocal.js::najiaOf` 六爻内外八卦纳甲。
- `.data/pc-build-spike/src/utils/data/zhengchuanLiuqinTables.json`：先天数、后天数、连山卦映射、遁甲先后天盘、五行、六张姓氏谱、后天支对数、天干五行。
- `.data/pc-build-spike/src/utils/baziLunarLocal.js::buildLocalBaziResult`：由真正生辰及设置生成四柱。

原版的 `najiaOf` 可在纯数算环境真实执行；它所在的邵子模块还间接导入不属于本法计算的浏览器展示组件。源金标脚本仅对**未被此计算使用的展示 facade** 做“若意外调用就直接抛错”的隔离，未修改、替换或模拟六亲、纳甲和八字原计算函数。

## 本轮移植的 Rust 核心与完整分支

扩展 `web/src-tauri/src/shusuan_zhengchuan_liuqin.rs`：
1. `xingshi`：严格接收合法六十甲子四柱，按原版时柱×100、日柱×10、月柱先天数＋四干支后天数计算合数，按千百、十个位置求上下连山卦，四位相加求动爻；保持每一步原版文本的乘号、千百、十个、余数。
2. **真实内外卦六爻纳甲**：下三爻使用下卦原版纳甲，第四至六爻使用上卦原版纳甲，按实际动爻取干支。
3. 动爻落阴支：原版明确 **阴支无「甲X」对应遁仪规则**。Rust 必须立即返回原版完整 `missing` 中文说明与已经推算的六步骤，绝不虚造妻姓。
4. 阳支：按原版六甲旬仪取遁甲先后天盘与五行，并以甲先天数+支后天同组两数算入姓氏谱表号；按先天五行筛干行、后天五行从源原字形偏旁映射筛选十二支姓氏。
5. 一名候选写入 `xingshi` 与 `xingshiZhi`；无候选或多名候选**不得冒充唯一姓氏**；保留原版 `candidates`、`tableNo`、`ganRow`、两盘五行及所有步骤文字。
6. **古籍未载「姓氏入卦」六十四卦谱**：原版仅给出 `chengShuNote`。Rust 必须保留该 `chengShuNote`，不能自行编造条文序数或所谓完成的妻姓决断。
7. `operation="xingshiFromBirth"`：从原生 Rust 八字 `compute_ui_calendar` 获取真四柱并调用上面原生公式，不信任外部填写的假四柱。经已有 `shusuan/zhengchuan-liuqin` Tauri RPC 直接可调用，仍返回 `completeLiuqinAvailable:false`。

### 原版独立金标，绝不用 Rust 输出反推 golden

生成器 `scripts/import-shusuan-zhengchuan-liuqin-xingshi-source.cjs` 实际执行上述未修改 StarQue JS 原版计算，提取原始源常量为 `web/src-tauri/test-data/shusuan-zhengchuan-liuqin-xingshi-original-static.json`（不修改含义），从真实 JS 函数执行生成：
- `shusuan-zhengchuan-liuqin-xingshi-original-oracle.json`：**3,601 组**真实四柱组合×完整原始返回值，其中 **2,237 组阴支缺失分支**、**1,364 组可继续姓氏谱推算**、**671 组唯一候选**；原始古籍演算注释中的 `庚戌 庚辰 己未 丁卯` 精确为 **林**。Rust 逐字段 JSON 强一致（包含缺失文本、全部 steps、候选集、最终姓氏），不只对终值。
- `shusuan-zhengchuan-liuqin-xingshi-birth-source-oracle.json`：12 组实测 Bazi 真出生数据×原版 `calcQiziXingshi`，每组核对 Rust 计算实际四柱及完整秘音输出。
- 原版静态映射表的 SHA-256：`F9C51575E0509BAC7675E7C942032149E6C3EF9B6A6265BFD32B64BD9893CD60`。
- 3,601 组原版 oracle SHA-256：`D7468DAC7C515F86FAEFA772C89EA9E7DF210CD97F87D3EA61E7DF4BAC0590C8`。
- 12 组真正生辰联动 oracle SHA-256：`694E33A339BBFD7902EA435DBCEF6C41A4D0D38E3CE31F76307BAA19A8E6C10A`。源文件第二次独立生成 SHA 全一致。

### 页面与本地交互

在现有 `web/src/renderers/shusuan/LiuqinNativePanel.tsx` 下嵌入独立 `LiuqinXingshiSection.tsx`：从原数算页面取出生日期、时间、时区、性别、真太阳时、晚子时换日、经纬度参数。点击“使用 Rust 原生推算妻姓秘音”才实际调用 `shusuan/zhengchuan-liuqin` 的 `xingshiFromBirth`，渲染完整连山、纳甲、先后天、姓氏谱及原版步骤。缺少 Tauri、本命无效或伪造回包，拒绝显示。独立 Vitest 使用实际源出生 golden 作为**测试 stub 输出**，生产不加载任何 oracle。

## 尚未完成的真实缺口

- 神数正传·六亲**玄机的环境／问事时辰全部 UI 交互**仍未与 Rust 原生计算路径联通，虽然玄机所有计算分支在上一阶段已源对验。
- 原版自己未载的阴支遁仪、姓氏入卦谱及条文号，原版本身没有完整资料，必须保留“古籍未载”而不能假造源一致。
- 神数正传铁板、心易，以及独立数算其他技法、紫微斗数、八字、西洋占星、七政四余所有原版参数完整功能仍需分阶段逐项对验；不能从一个分支对验成功宣称整个项目完工。
- 传统术数推算只是规则复刻，不等于已被科学验证或可靠地预测真实婚姻、配偶姓氏。

## 最终真实测试与提交信息

仅填写实际已完成的命令结果并在回归结束后补充；本阶段不得提交其他并行开发者的 dirty 文件。Rust 全库已启动，源码及 UI 专项、TypeScript、Vite、原金标 SHA 按真实日志验收。

## 本阶段全部实际验证结果

- 星阙原版 `calcQiziXingshi`：**3,601/3,601 组 Rust 全部 JSON 逐字段一致**，包括连山卦数、纳甲爻支、旬首遁仪、两盘五行、姓氏谱表号、候选和完整 `missing` 原版中文文本。2,237 组为原版没有阴支遁仪定义的不可推分支；1,364 组有完整姓氏谱筛选；其中671组单一候选。
- 12份原版真正生日计算经 `baziLunarLocal.js + calcQiziXingshi` 实际执行生成：**12/12** 与本地 Rust 四柱及全部妻姓推算结果一致。
- Rust 六亲专项 `cargo test --lib shusuan_zhengchuan_liuqin`：**6/6 测试通过**（含以前已有的六亲生肖/玄机真实原版金标、非法输入拒绝、真实 chart_rpc 入口、3601妻姓金标、12出生源联动）。
- Rust 全库 `cargo test --lib -- --test-threads=4`：**259/259 通过、零失败**，310.72 秒，包含所有其他已有技法的回归。
- React / Vitest 五个相关测试文件：**36/36 通过、零失败**；其中新增四项覆盖原版真实生日唯一候选、阴支源缺失、伪造候选拒绝、原生后端未连接不得冒充计算成功。
- TypeScript `tsc --noEmit`：**通过**；Vite 生产构建 **通过**（1558 modules，约59.00 秒），仍有源项目原有大 chunk / 混合模块导入告警。
- 三份原版金标二次重生的 SHA-256 **完全不变**：3601个源完整输出 `D7468DAC7C515F86FAEFA772C89EA9E7DF210CD97F87D3EA61E7DF4BAC0590C8`，原始静态表 `F9C51575E0509BAC7675E7C942032149E6C3EF9B6A6265BFD32B64BD9893CD60`，12生日源联动 `694E33A339BBFD7902EA435DBCEF6C41A4D0D38E3CE31F76307BAA19A8E6C10A`。4.4MB 完整源金标继续通过 Git LFS 存储。
- 选择性暂存本阶段**10个**代码、测试、源数据和中文文档相关文件；其他开发者对 `lib.rs`、数算主面板、参评数、塔罗、Android 等并行未提交修改**全部不暂存、不清理、不改写**。
- 本阶段只移植原版本身有规则的地方。古籍原版未定义的阴支遁法与姓氏入卦谱仍为明示限制，不会将其填成虚假完成项；六亲玄机全参数 UI 仍是下一优先缺口，九项数算及其他技法全功能验收亦未完成。
