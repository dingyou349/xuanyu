import React from "react";
import { createRoot } from "react-dom/client";
import "../../src/styles/entry";
import "../../src/renderers/SuZhanPanel.css";
import { archiveRepository } from "../../src/archive/repository";
import { SuZhanCaseArchive } from "../../src/renderers/suzhan/SuZhanCaseArchive";
import { applyThemeCssVariables } from "../../src/theme/themeConfig";
import { applyPaperTone } from "../../src/shell/appearance";

// Isolated UI fixture: the list never touches the user's archive database.
archiveRepository.listLocal = async () => [
  { id: "fixture-1", name: "测试宿盘一" },
  { id: "fixture-2", name: "测试宿盘二：较长名称用于检查窄屏中的选择菜单" },
] as Awaited<ReturnType<typeof archiveRepository.listLocal>>;

applyThemeCssVariables("paper");
applyPaperTone("paper", "xuan");
createRoot(document.getElementById("fixture")!).render(
  <SuZhanCaseArchive source={null} sourceKey="fixture" onLoad={() => {}} />,
);
