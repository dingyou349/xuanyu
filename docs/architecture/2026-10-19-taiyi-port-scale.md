# 太乙移植规模与金标结构（round 134）

## 参考库规模（vendored kintaiyi）
| 文件 | 大小 |
|---|---|
| historytext.py | 557 KB（史料文本，非算法） |
| kinliuren.py | 145 KB（六壬，附带） |
| taiyi_life_dict.py | 127 KB（用神/命法数据） |
| kintaiyi.py | 96 KB（核心排盘） |
| taiyimishu.py | 72 KB（秘数/格局） |
| config.py | 50 KB（常量表） |

→ 算法相关约 **350KB Python**；移植到 Rust 属**大型工程**，需分阶段（先核心排盘，后格局/命法/文本）。

## 金标结构（taiyi-original-source-oracle.json，432KB）
```
{ "schema": …, "meta": …, "cases": [ … ] }
```
`cases` 为若干「输入 + 期望输出」用例，可直接驱动逐字段断言。

## 建议分阶段
1. **阶段 1（核心）**：年/月/日/时计、太乙/文昌/始击/主客算、十六神、九宫落位；
2. **阶段 2**：格局（掩/迫/囚/击/关）、主客胜负、数算细节；
3. **阶段 3**：命法/秘数/文本（可保留为数据表）；
每阶段用 oracle cases 断言，通过后再推进。
