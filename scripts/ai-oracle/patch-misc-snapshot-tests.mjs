/**
 * task-18 一次性补丁脚本：把「持久化模块快照」加入后受影响的既有断言改成语义正确的口径。
 *
 * 背景：`saveTechniqueSnapshot` 落库后，`collectAiSnapshots()` = 组件挂载注册表 + 持久化模块快照；
 * 「卸载即注销」应断言 `collectMountedAiSnapshots()`（挂载注册表），而非合并视图。
 * 本脚本只做机械替换，不改变任何断言语义强度。
 */
import { readFileSync, writeFileSync } from "node:fs";

const root = new URL("../../web/tests/", import.meta.url);

function patch(file, pairs) {
  const url = new URL(file, root);
  let text = readFileSync(url, "utf8");
  let changed = 0;
  for (const [from, to] of pairs) {
    if (!text.includes(from)) {
      console.error(`[skip] ${file}: not found → ${from.slice(0, 60).replace(/\n/g, "\\n")}`);
      continue;
    }
    text = text.split(from).join(to);
    changed += 1;
  }
  writeFileSync(url, text);
  console.log(`[ok] ${file}: ${changed} patch(es)`);
}

// 骰子面板（本任务作者文件）：持久化 otherbu 快照 + 挂载注册表分离断言
patch("dice-panel.test.tsx", [
  [
    'import { collectAiSnapshots, __resetAiSnapshots } from "../src/ai/snapshotRegistry";',
    'import { collectAiSnapshots, collectMountedAiSnapshots, __resetAiSnapshots } from "../src/ai/snapshotRegistry";\nimport { __resetTechniqueSnapshots } from "../src/ai/techniqueSnapshots";',
  ],
  [
    "beforeEach(() => {\n  __resetAiSnapshots();",
    "beforeEach(() => {\n  __resetAiSnapshots();\n  __resetTechniqueSnapshots();",
  ],
  [
    "afterEach(() => {\n  cleanup();",
    "afterEach(() => {\n  cleanup();\n  __resetTechniqueSnapshots();",
  ],
  [
    "    const snaps = collectAiSnapshots();\n    expect(snaps).toHaveLength(1);\n    expect(snaps[0].id).toBe(\"dice.cast\");\n    expect(snaps[0].title).toContain(\"骰子\");",
    "    const snaps = collectAiSnapshots();\n    const mounted = snaps.filter((s) => s.id === \"dice.cast\");\n    expect(mounted).toHaveLength(1);\n    expect(mounted[0].title).toContain(\"骰子\");",
  ],
  ["expect(snaps[0].text", "expect(mounted[0].text"],
  [
    "    expect(collectAiSnapshots()).toHaveLength(1);\n    view.unmount();\n    expect(collectAiSnapshots()).toHaveLength(0);",
    "    expect(collectMountedAiSnapshots()).toHaveLength(1);\n    view.unmount();\n    expect(collectMountedAiSnapshots()).toHaveLength(0);",
  ],
  [
    "await waitFor(() => expect(collectAiSnapshots()).toHaveLength(1));\n    const text = collectAiSnapshots()[0].text;",
    "await waitFor(() => expect(collectMountedAiSnapshots()).toHaveLength(1));\n    const text = collectAiSnapshots().find((s) => s.id === \"dice.cast\")!.text;",
  ],
]);

// 卜卦面板：「卸载后快照注销」→ 只断挂载注册表（持久化快照按原版语义留存）
patch("horary-panel.test.tsx", [
  [
    'import { collectAiSnapshots } from "../src/ai/snapshotRegistry";',
    'import { collectAiSnapshots, collectMountedAiSnapshots } from "../src/ai/snapshotRegistry";',
  ],
  [
    "    expect(collectAiSnapshots()).toHaveLength(1);\n    view.unmount();\n    expect(collectAiSnapshots()).toHaveLength(0);",
    "    expect(collectMountedAiSnapshots()).toHaveLength(1);\n    view.unmount();\n    // 卸载只注销「组件挂载注册表」；持久化模块快照（原版 saveModuleAISnapshot 语义）按设计留存旧值。\n    expect(collectMountedAiSnapshots()).toHaveLength(0);",
  ],
]);

// 黄历/塔罗快照文件：①先清持久化仓库（跨用例串味）②按 id 取黄历快照而非 [0]
patch("ai-snapshot-calendar-tarot.test.tsx", [
  [
    'import {collectAiSnapshots,__resetAiSnapshots} from "../src/ai/snapshotRegistry";',
    'import {collectAiSnapshots,collectMountedAiSnapshots,__resetAiSnapshots} from "../src/ai/snapshotRegistry";\nimport {__resetTechniqueSnapshots} from "../src/ai/techniqueSnapshots";',
  ],
  [
    "beforeEach(()=>{\n  __resetAiSnapshots();",
    "beforeEach(()=>{\n  __resetAiSnapshots();\n  __resetTechniqueSnapshots();",
  ],
  [
    "    const snaps=collectAiSnapshots();\n    expect(snaps).toHaveLength(1);\n    const snap=snaps[0];",
    "    const snaps=collectAiSnapshots();\n    // 组件挂载注册表：黄历一块；持久化仓库：huangli/calendar-huangli（同文，AI 上下文按正文去重）。\n    expect(collectMountedAiSnapshots()).toHaveLength(1);\n    const snap=snaps.find((s)=>s.id===\"calendar.huangli\")!;",
  ],
  [
    "    await waitFor(()=>expect(collectAiSnapshots()).toHaveLength(1));",
    "    await waitFor(()=>expect(collectMountedAiSnapshots()).toHaveLength(1));",
  ],
]);
