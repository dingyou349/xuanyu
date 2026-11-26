# 地占真实盘极区中天对照

原套件 `geomancy_real_v3132` 在北纬 89° 的整宫制样本中失败：旧参考 `realChart.mc_lon=99.61108780028457`，本机返回 `279.61108780028457`，相差 180°。主代理在全契约测试中实际观察到该失败（该套件 1 项通过、1 项失败），未将失败归因于旧测试。

当前 Python `geomancy.ephem.real_erection` 对同一时地直接调用 `swe.houses_ex2(..., b'R', 0)` 并读取原始 `ascmc[1]`。Rust 调用 `EphemerisSession::houses`，后者针对极区西占将角度里的中天调整到上中天，但保留 Swiss 原始宫头。Swiss 源码的 Regiomontanus 分支将原始中天与第十宫头同时转动；因此地占在任何整宫制重写之前读取原始第十宫头作为中天，保留原始列宫制语义。共享星历和西占上中天行为保持不变。

为核对参考是否发生漂移，`scripts/audit/record-geomancy-real-current-source.py` 使用旧夹具的全部 24 组输入和原收集器的度分坐标、纪年与固定 manual 种子，直接运行当前 Python `GeomancySrv.reading`；仅替换 CherryPy 传输对象。主代理实际录制退出 0，24 组全部成功，保留完整回包、输入、Python 与 Swiss 版本、源码和星历资源摘要。新录制的完整文件为 `rust/horosa-contract/test-data/backend-geomancy-real-current-source.json.gz`，SHA-256 `4cf5710ffd4fe3c36c5c1bed160fe0e5dd3006607969e7ad5bb9e963d10dfe1e`。旧 `geomancy-real-v3132.json` 保持原样，SHA-256 `5f0f1ec7af4976d77a52e653f2b0f073c8542a963e374940f9bb82e8f2418ab5`。

只读解析比较结果：24 组当前源回包在旧套件覆盖的设置、宫位、上升、星体落宫、真实盘、行星盘与图形字段上，均与旧金标按原 `1e-7` 数值容差一致；北纬 89° 当前源同样返回 `99.61108780028457`。现有套件保留旧断言与比较器，并校验原夹具摘要、全部输入身份及当前源相同字段。主代理随后实际运行 `cargo test --offline -p horosa-contract --test geomancy_real_v3132 --test guolao_v3132 --no-fail-fast -- --nocapture --test-threads=1`，退出 0；地占 **2/2 通过**，含 24 组来源字段守卫。日志为 `.scratch/backend-technique-completion/guolao-geomancy-current-green.log`。共享西占极区的完整回归另行记录。

此证据覆盖指定 24 组输入及其旧断言字段，不证明所有纬度、宫制、输入边界或服务入口。完整源回包可供后续独立核查；录制器需要已安装的参考源码和 bundled Python，并只允许创建新的输出路径。
