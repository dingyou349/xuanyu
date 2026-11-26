import { useState } from "react";
import { createRoot } from "react-dom/client";
import { ModuleSelector } from "../../src/components/moduleForm/ModuleSelector";
import { COMPLETE_MODULE_DIRECTORY } from "../../src/components/moduleForm/completeModuleDirectory";
import { applyThemeCssVariables } from "../../src/theme";
import "../../src/styles/entry";

// The fixture is isolated: it never reads or writes saved shortcuts.
Storage.prototype.getItem = () => null;
Storage.prototype.setItem = () => {};
document.documentElement.dataset.theme = "ink";
document.documentElement.dataset.horosaAppearance = "dark";
document.body.dataset.horosaAppearance = "dark";
applyThemeCssVariables("ink");

function Fixture() {
  const [kind, setKind] = useState("astrology");
  return <main style={{ padding: 24 }}>
    <h1>技法选择焦点验证</h1>
    <ModuleSelector modules={COMPLETE_MODULE_DIRECTORY} kind={kind} onChange={setKind}
      customShortcuts={["astrology", "bazi"]} onSaveCustomShortcuts={() => {}} />
  </main>;
}

createRoot(document.getElementById("root")!).render(<Fixture />);
