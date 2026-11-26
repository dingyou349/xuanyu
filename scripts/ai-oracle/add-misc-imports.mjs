/** task-18 收尾：给 mundane / fengshui / 节气盘面板补 save 侧 import（幂等）。 */
import { readFileSync, writeFileSync } from "node:fs";

const root = new URL("../../web/src/", import.meta.url);

const edits = [
  [
    "renderers/FengshuiEngineWorkspacePanel.tsx",
    'import { loadModuleAISnapshot, subscribeModuleAISnapshot } from "../platform/fengshui/moduleAiSnapshot.js";',
    'import { loadModuleAISnapshot, subscribeModuleAISnapshot } from "../platform/fengshui/moduleAiSnapshot.js";\nimport { saveMiscSnapshot } from "../ai/original/misc/save";',
  ],
  [
    "renderers/mundane/MundanePanel.tsx",
    'import { registerAiSnapshot } from "../../ai/snapshotRegistry";',
    'import { registerAiSnapshot } from "../../ai/snapshotRegistry";\nimport { saveMiscSnapshot } from "../../ai/original/misc/save";',
  ],
  [
    "renderers/FenZhiJieQiBoard.tsx",
    'import { registerAiSnapshot } from "../ai/snapshotRegistry";',
    'import { registerAiSnapshot } from "../ai/snapshotRegistry";\nimport { buildJieqiBoardSnapshot } from "../ai/original/misc/jieqiSnapshot";\nimport { saveJieqiSnapshot, saveJieqiYearSnapshot } from "../ai/original/misc/save";',
  ],
];

for (const [file, from, to] of edits) {
  const url = new URL(file, root);
  const text = readFileSync(url, "utf8");
  if (text.includes(to)) {
    console.log(`[skip] ${file}: already patched`);
    continue;
  }
  if (!text.includes(from)) {
    console.error(`[miss] ${file}: anchor not found → ${from.slice(0, 60)}`);
    continue;
  }
  writeFileSync(url, text.replace(from, to));
  console.log(`[ok] ${file}`);
}
