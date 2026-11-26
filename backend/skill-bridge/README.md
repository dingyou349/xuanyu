# Horosa Skill 四技法试点

本命星盘、八字、太阳返照、日子馆复用真实 `horosa-skill`。这里只维护协议、输入别名、进程与结果投影，不维护算法副本。默认来源仍为本机计算；在「全局设置 → 技法计算来源」显式选择 Skill 后，这四项失败不会退回另一算法。已有存档保留实际计算版本。

## 准备和启动

需要 Windows、uv、Python 3.12+、Node 20.10+，以及与 [固定清单](upstream-lock.json) 一致的 Skill 源码。当前为 sibling `horosa-skill` 的 Git `8984fe8805a5451f112aeacaecaf17f22d2ef18a`、包 0.51.0、上游 `e55c3a669bd1222c036a0b1a68b6b473e14ed63e`。安装脚本仅安装锁定 Python 依赖和 Skill 的忽略目录 `node_modules`，不下载/启动 Horosa runtime，不改 Skill 算法源码。

从本项目根目录运行（路径按实际机器调整）：

```powershell
python scripts/install-skill-pilot.py --skill-root C:/Users/mi/Desktop/Horosa/horosa-skill
powershell -NoProfile -File scripts/start-skill-pilot.ps1 -SkillRoot C:/Users/mi/Desktop/Horosa/horosa-skill
```

先用算源自己的启动器准备 Java 9999 / chart 8899，也可以通过启动参数 `-JavaOrigin` / `-ChartOrigin` 指定其他 HTTP 回环源。bridge 不接管这些服务。Python 环境复用 `backend/skill-bridge/.venv/`，Skill 工作目录为 `.state/`；禁用自动记忆、结果落盘与 trace。不得用 `.data/` 当缓存清理目标。

网关需配置 `HOROSA_GATEWAY_SKILL_ORIGIN=http://127.0.0.1:8766`，或在其配对脚本启动时传入：

```powershell
powershell -NoProfile -File scripts/start-backend-gateway.ps1 -SkillOrigin http://127.0.0.1:8766
```

此操作会按网关既有规则替换其受管实例。先核对当前实例归属和其他任务使用情况；试验时可用独立端口启动。前端设置的「技法服务地址」填写网关地址，留空沿用应用网关。HTTP 仅接受回环地址；其他设备 HTTPS 需要后续部署，不由本机试点提供。

停止使用各自配对脚本，只停止匹配进程身份的本项目实例：

```powershell
powershell -NoProfile -File scripts/stop-skill-pilot.ps1
powershell -NoProfile -File scripts/stop-backend-gateway.ps1
```

## 合同与边界

目录为 `GET /api/v1/techniques/catalog`，运行是 `POST /api/v1/techniques/run`，共享定义见 [pilot.v1.json](../../shared/techniques/pilot.v1.json)。请求必须包含 `schema`、唯一 `requestId`、白名单 `technique` 和完整 `input`。返照目标时间、地点与出生资料分开；日子馆携带人物、日界、晚子时及所选日期。

响应含原始完整 `data`、相同一次计算的 `export.text/sections`、输入回显、规范化输入、版本和源码摘要、缺段与实际计算声明。本命/八字/返照调用 `HorosaSkillService.run_tool` 的完整结果；日子馆编排 Skill 已有模块 API，不把它标成现成 MCP 工具。原始树用于绘盘，正文用于 AI 与 TXT/Word/PDF，禁止以裁剪回包绘盘或本地重算补缺。

服务监听 127.0.0.1，限制 Host、方法、输入体积和技法白名单，通过网关访问；不提供任意代码、文件、档案或工具执行入口。共享 Skill 串行计算，并发 AI 请求最多等待 90 秒，客户端整次调用上限 120 秒，日子馆子进程 90 秒。取消会阻止晚到结果发布；已进入 Skill 的计算可能继续完成。太阳返照缺段直接失败并允许重试，不进入页面或 AI 成功缓存。

来源或服务设置改变后旧快照失效。前端还核对 [client-pin.json](client-pin.json)，服务升级而客户端未验收时会显式拒绝。`runtimeBuildProvenanceVerified:false` 表示外部 Java/Python 运行包与源码的构建关系尚未证明，不能将源码摘要当成运行包构建证明。

## 验证与升级

```powershell
python -m unittest discover -s scripts/tests -p test_skill_bridge.py
node --test backend/gateway/gateway.test.mjs
cd web
node node_modules/vitest/vitest.mjs run tests/technique-service.test.ts tests/rizi-panel.test.tsx tests/ai-export.test.ts tests/ai-automatic-timed-predictive-reference.test.ts tests/direction-solar-lunar-return-original.test.tsx
node scripts/typecheck.mjs
```

升级不再改 mobile 的算法实现。先审阅 Skill 和依赖差异，用 `backend/skill-bridge/.venv/Scripts/python.exe scripts/skill-pilot-lock.py --skill-root <源码根目录> --write` 更新服务端清单和前端版本针，准备相同输入的独立原版期望，再运行真实 HTTP 对照与导出验收；完成后随客户端重新构建、一起发布。只改 pin、安装成功或协议用例通过，都不足以认定算法升级通过。

实际对照工具：`scripts/audit/record-skill-pilot-bazi.mjs` 从指定只读原版 UI 源码独立录制八字；`scripts/audit/verify-skill-pilot.py --output <证据目录> --bazi-reference <录制.json.gz>` 调用运行中的网关和原版 chart HTTP，全树精确比较并保存完整请求/回包和散列。导出集成测试需显式设置 `HOROSA_SKILL_PILOT_RECORDINGS=<证据目录>` 后执行 `web/tests/technique-service-live.integration.test.ts`，会实际生成 TXT/DOCX/PDF 并校验正文或解析结构。

本次验证的范围、旧金标差异与环境限制见 [验收记录](../../docs/verification/2026-11-18-horosa-skill-pilot.md)。四项试点不意味着其他技法、真实 WebView IPC、手机离线、公共多用户服务或全仓 full 验证通过。对应行为迁移验收完之前保留原算法。
