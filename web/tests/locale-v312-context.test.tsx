import { render } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { QiMenPalaceMatrix } from "../src/renderers/qimen/QiMenPalaceMatrix";
import { PALACES_LUOSHU } from "../src/renderers/qimen/qimenConstants";
import type { PalaceEvaluation } from "../src/renderers/qimen/qimenEvaluator";
import { applyScriptMode } from "../src/locale/scriptMode.js";

afterEach(async () => { await applyScriptMode("hans"); });

it("uses full star names when converting the Qimen one-character abbreviations", async () => {
  const evaluation: PalaceEvaluation = {
    pm: PALACES_LUOSHU.find((p) => p.key === "震")!, pKey: "震",
    tian: "庚", di: "乙", men: "伤门", xing: "天冲", shen: "太阴",
    isZF: false, isZS: false, isKong: false, isMa: false, jiXing: false, ruMu: false, menPo: false, interaction: null,
  };
  const view = render(
    <QiMenPalaceMatrix
      palaceEvaluations={[evaluation]}
      selectedPalace="震"
      onSelectPalace={() => {}}
      viewMode="pro"
      glyphMode="short"
      wuxingTint={false}
      showChangSheng={false}
      topicFocus={{
        active: false,
        topic: "all",
        selfPalaceKey: null,
        targetPalaceKey: null,
        auxPalaceKeys: [],
        rolesByPalace: {},
        relation: null,
        numberReport: null,
      }}
      globalAlerts={[]}
      juText="阳遁一局"
    />,
  );
  await applyScriptMode("hant");
  const star = view.container.querySelector(".qimen-cell-star")!;
  expect(star).toHaveTextContent("衝");
  expect(star).toHaveAttribute("title", "九星：天衝");
  await applyScriptMode("hans");
  expect(star).toHaveTextContent("冲");
  expect(evaluation.xing).toBe("天冲");
});
