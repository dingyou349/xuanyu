/**
 * task-18 收尾 3：落库接入后，两处既有快照测试的「合并视图」断言改为语义正确的口径
 * （挂载注册表 / 按 id 取快照 / 每例先清持久化仓库）。不放宽任何断言强度。
 */
import { readFileSync, writeFileSync } from "node:fs";

const root = new URL("../../web/tests/", import.meta.url);

function patch(file, pairs) {
  const url = new URL(file, root);
  let text = readFileSync(url, "utf8");
  let changed = 0;
  for (const [from, to] of pairs) {
    if (!text.includes(from)) {
      console.error(`[miss] ${file} → ${from.slice(0, 60).replace(/\n/g, "\\n")}`);
      continue;
    }
    text = text.split(from).join(to);
    changed += 1;
  }
  writeFileSync(url, text);
  console.log(`[ok] ${file}: ${changed}`);
}

patch("fengshui-liqi-workspace-ui.test.tsx", [
  [
    'import { collectAiSnapshots, __resetAiSnapshots } from "../src/ai/snapshotRegistry";',
    'import { collectAiSnapshots, collectMountedAiSnapshots, __resetAiSnapshots } from "../src/ai/snapshotRegistry";\nimport { __resetTechniqueSnapshots, loadTechniqueSnapshot } from "../src/ai/techniqueSnapshots";\nimport { clearModuleAISnapshot } from "../src/platform/fengshui/moduleAiSnapshot.js";',
  ],
  [
    "  __resetAiSnapshots();",
    "  __resetAiSnapshots();\n  __resetTechniqueSnapshots();\n  clearModuleAISnapshot(\"fengshui\");",
  ],
  [
    "    expect(collectAiSnapshots()).toEqual([]);",
    "    // 无真实结果时：挂载注册表为空，且持久化仓库也不得出现 fengshui 快照（不写假数据）。\n    expect(collectMountedAiSnapshots()).toEqual([]);\n    expect(loadTechniqueSnapshot(\"fengshui\")).toBeNull();",
  ],
]);

patch("ai-snapshot-qizheng-fenzhi.test.tsx", [
  [
    'import {collectAiSnapshots,__resetAiSnapshots} from "../src/ai/snapshotRegistry";',
    'import {collectAiSnapshots,collectMountedAiSnapshots,__resetAiSnapshots} from "../src/ai/snapshotRegistry";\nimport {__resetTechniqueSnapshots} from "../src/ai/techniqueSnapshots";',
  ],
  [
    "beforeEach(()=>{__resetAiSnapshots();localStorage.clear();vi.resetAllMocks();});",
    "beforeEach(()=>{__resetAiSnapshots();__resetTechniqueSnapshots();localStorage.clear();vi.resetAllMocks();});",
  ],
  [
    "    await waitFor(()=>expect(collectAiSnapshots().length).toBe(1));\n    let snap=collectAiSnapshots()[0];",
    "    // 本面板自身的挂载快照（fenzhi.jieqi）；持久化 jieqi 快照为另一条路径，按 id 精确取用。\n    await waitFor(()=>expect(collectMountedAiSnapshots().filter((s)=>s.id===\"fenzhi.jieqi\").length).toBe(1));\n    let snap=collectAiSnapshots().find((s)=>s.id===\"fenzhi.jieqi\")!;",
  ],
  [
    "    await waitFor(()=>expect(collectAiSnapshots()[0].text).toContain(\"180.50\"));\n    snap=collectAiSnapshots()[0];",
    "    await waitFor(()=>expect(collectAiSnapshots().find((s)=>s.id===\"fenzhi.jieqi\")!.text).toContain(\"180.50\"));\n    snap=collectAiSnapshots().find((s)=>s.id===\"fenzhi.jieqi\")!;",
  ],
  [
    "    view.unmount();\n    expect(collectAiSnapshots()).toEqual([]);\n  });\n\n  it(\"网页预览（非原生宿主）没有真实节气/星盘结果时不注册\"",
    "    view.unmount();\n    // 卸载只注销挂载注册表；持久化 jieqi 快照（原版 saveModuleAISnapshot 语义）按设计留存。\n    expect(collectMountedAiSnapshots()).toEqual([]);\n  });\n\n  it(\"网页预览（非原生宿主）没有真实节气/星盘结果时不注册\"",
  ],
  [
    "    expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();\n    expect(collectAiSnapshots()).toEqual([]);",
    "    expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();\n    expect(collectMountedAiSnapshots()).toEqual([]);",
  ],
]);
