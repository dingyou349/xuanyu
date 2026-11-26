# 玄学史天象后端对照记录

本批将参考端 `celestial`、`celestial_event`、`microchronology`、`decade_omens` 和 `celestial_term_profile` 的查询移植到 Rust。查询使用只读 SQLite 完整数据，缺库、所需列缺失或查询失败时返回错误。年份按年号、已存年份、公历日期依次确定；朝代和征兆按参考端规则归一，负年份十年期向下取整。微年表的汇总覆盖全部命中记录，`limit` 只限制事件列表；长文本按唯一 SQLite `rowid` 在截断后加载，以保留重复事件编号下不同的原文。

## 来源和复现

- 参考源为 `astropy/astrostudy/xuanshi/{celestial,omen,fmt,period,textquery}.py` 及 `astropy/websrv/webxuanshisrv.py`；这些文件及数据库的 SHA-256 均记录在 `rust/horosa-core/tests/fixtures/xuanshi-celestial-oracle.json`。
- 完整参考 `public_data.sqlite` 为 36,012,032 字节，SHA-256 `decc8d5a84cbc65481146092f68ccc72b06cf8cb0578382e59598548cf30d36d`，参考天象表共 27,196 行。工作区资源库的哈希已核对一致。
- 录制：`python scripts/generate-backend-xuanshi-celestial-oracle.py --reference-root <参考工程根目录>`。脚本调用参考 Python 的查询函数及其只读 SQLite 连接，输出完整响应，不使用浏览器截断数据。
- 对照：`cargo test -p horosa-core --test xuanshi_celestial_oracle -- --test-threads=1`。默认读取 `rust/horosa-core/resources/xuanshi`；可用 `HOROSA_XUANSHI_DATA_DIR` 指定包含原版两库的目录。输出夹具 SHA-256 `e7e0f941138b4b519ed0cd8d148afacc3e6e7aedf99882766f1f9e2d4ab034de`。

16 组金标覆盖首页与分页、朝代/征兆/史书/年份/交叉对照筛选、`q_any` 搜索写法、空命中、年号纠偏、缺失日期显示的格式化、缺失事件、规范征兆及自由文本微年表、负年代、零和非零限制、重复编号对应不同长文、十年期序列、画像与空画像。另有 SQLite 切换、同路径修改和损坏替换的安全回归，使用测试专属临时数据库。

## 验证结果和边界

主代理记录：修改前首次参考对照的 14 组均因 action 未接入而失败；随后 `cargo test -p horosa-core --no-fail-fast` 首轮退出码 0，核心单元测试及天象 16 组参考对照通过。该轮天象对照测试总耗时 44.63 秒，包含 16 个样本，不能视为单次请求耗时。数据库安全回归在首轮后加入，空标题处理调整发生在首轮编译前后，最终专项结果以主代理随后实际运行结果为准。

当前列表、详情、画像和序列请求会重复读取并归一完整天象表，尚无参考 Python 的进程内缓存；这会增加连续请求的延迟。微年表已避免为被截断的记录读取长文本。引入缓存需另行处理数据库替换、损坏及路径变化，不能以旧结果掩盖数据错误。上述 Rust 库测试不单独证明 HTTP/Tauri 打包路径或客户端集成，入口验证由共享接线批次负责。
