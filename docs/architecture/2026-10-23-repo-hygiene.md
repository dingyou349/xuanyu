# 2026-10-23 仓库卫生：两处大产物处置

本文件记录 2026-10-23 task-30 的两处仓库卫生处置：151MB 的 astrodata 审查库与 50MB 的 PC 对等矩阵。结论先行：**两处都未被版本控制跟踪**（前者从未入库，后者已用 `git rm --cached` 移出索引并保留本地文件），`.gitignore` 只追加了 6 行显式规则，未改动既有规则。

## 一、151MB astrodata 审查库（未跟踪，无需移出）

现状证据（2026-10-23 实测）：

| 项 | 值 |
| --- | --- |
| 路径 | `.artifacts/astrodata-real-sqlite-review.sqlite` |
| 大小 / 时间 | 150,937,600 字节（约 144 MiB），mtime 2026-10-13 02:42 |
| git 状态 | 未跟踪；`git ls-files '*.sqlite' '*.db'` 为空（仓库无跟踪的 sqlite/db） |
| 忽略命中 | `git check-ignore -v` → `.gitignore:34:/.artifacts/` |

处置：该文件本来就落在 `.artifacts/` 整目录忽略规则内，**不需要 `git rm`**。为防忽略规则日后被改写后误入库，在 `.gitignore:57` 追加显式规则 `/.artifacts/*.sqlite` 与两行注释（:55-56）。本地文件保留未删；它只是本地审查产物，从未入库，删除与否不影响构建与测试，144MB 属于本机磁盘占用。旧文档 `docs/architecture/2026-10-22-rust-node-program.md:91` 曾写「未 ignore」，已在原文处加「更新（2026-10-23）」纠正。

## 二、50MB PC 对等矩阵（原已入库，已移出索引，保留本地）

现状证据（2026-10-23 实测）：

| 项 | 值 |
| --- | --- |
| 路径 | `docs/parity/pc-parity-matrix.json` |
| 大小 | 50,064,851 字节（约 47.7 MiB），本地文件仍在 |
| 内容口径 | `schemaVersion` 1、`status` = `static pending inventory; not a functional completeness claim`、47,059 条 entry（entry 本身不带 status，按 `entryDefaults` 一律 pending） |
| git 历史 | 3 次提交：`f0b016f`（2026-10-19，最近一次实质变更）、`7caa3e8`、`16566f9` |
| 处置后状态 | `git ls-files` 0 行；`git check-ignore -v` → `.gitignore:60` |

处置：`git rm --cached docs/parity/pc-parity-matrix.json`（保留工作区文件），删除已随 `d85b3b4` 入库；`.gitignore:58-60` 加规则 `/docs/parity/pc-parity-matrix.json` 并写明「静态待办台账、按本机源树生成」。该矩阵是迁移规划索引而非完成度证据（`docs/parity/README.md:3` 亦如此声明），入库只会让每次 clone 多付 50MB。

消费者（移出后需要本地文件存在才能跑）：`scripts/audit-technique-parity-coverage.py:288`、`scripts/copy-pc-ui.py:209`。`scripts/ci` 与 `web/package.json` 均无引用，**不进 CI 门禁**；新 clone 由使用者按需本地生成。

## 三、如何重建被移出的产物

前置：Python 3.11+、Node、`web/node_modules/@babel/parser`（当前锁 7.29.9，`npm --prefix web ci` 安装），以及本机只读 PC 源树（脚本硬编码 `C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows`，见 `scripts/pc-parity-inventory.py:13-14`）。

```powershell
python -m unittest scripts.test_pc_parity_inventory -v
python scripts/pc-parity-inventory.py --generate   # 写回 docs/parity/pc-parity-matrix.json
python scripts/pc-parity-inventory.py --check      # 校验与当前源树一致
```

`--generate` 会拒绝写到仓库外或 PC/provenance 根内（`scripts/pc-parity-inventory.py:423-424`）；想先比对可加 `--inventory .artifacts/tmp.json`，避免覆盖本地文件。

本次实测（重建一次并比对，临时产物已删除）：

- `--generate --inventory .artifacts/tmp-pc-matrix.json`：exit 0，耗时约 62.6 秒，产物 50,246,668 字节。
- 与入库快照差异：entries 47,259 vs 47,059（+200）；sourceRoots 文件数 2608+1+1 vs 2604+1+1；14,479 条 entry 内容不同（含 evidence 哈希），id 顺序亦不同；`status` 与顶层键一致。差异键集中在 `sourceRoots`/`analysis`/`imports`。
- `--check` 对入库快照**失败**：stderr `PC inventory error: sourceRoots manifest/extraction differs from exact live source; regenerate or restore evidence`（约 36 秒）。

结论：工具链可用（exit 0），但入库快照**无法从当前 PC 源树逐字复原**——生成物随本机源树状态漂移。因此该文件只作本地台账：重建得到的是「当前源树的新索引」，不是旧快照的复刻；若需保留某个历史索引，应另行快照（例如压缩后放版本库外或发布物），不要指望重新生成。

## 四、边界与未做

- 未删除任何本地大文件（两个产物都仍在磁盘）；未改 `web/`、`rust/`、`backend/` 代码。
- `.gitignore` 仅在末尾追加 6 行（:55-60），未动既有规则。
- 矩阵移出索引的提交由 Lead 统一完成（`d85b3b4`）；本次工作树的 `.gitignore` 改动仍留给 Lead 复核提交。
- 同期其他成员的未提交改动（`web/src`、`backend/cloud-node`、`scripts/shadow-parity` 等）与本任务无关，未触碰。
