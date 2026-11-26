import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Button } from "../../src/components/ui/button";
import { RadioGroup, RadioGroupItem } from "../../src/components/ui/radio-group";
import { Checkbox } from "../../src/components/ui/checkbox";
import { Switch } from "../../src/components/ui/switch";
import { XQSelect } from "../../src/components/xq-ui";
import { ProfileModal } from "../../src/profile/ProfileModal";
import { applyThemeCssVariables, type ThemeId } from "../../src/theme";
import "../../src/styles/entry";

function Fixture() {
  const [theme, setTheme] = useState<ThemeId>("ink");
  const [open, setOpen] = useState(false);
  const [checked, setChecked] = useState(false);
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.horosaAppearance = theme === "ink" ? "dark" : "light";
    document.body.dataset.horosaAppearance = theme === "ink" ? "dark" : "light";
    applyThemeCssVariables(theme);
  }, [theme]);
  return <main style={{ padding: 24, display: "grid", gap: 20, maxWidth: 560, margin: "0 auto" }}>
    <h1>档案与共享控件验证</h1>
    <RadioGroup aria-label="验证主题" value={theme} onValueChange={(value) => setTheme(value as ThemeId)}
      style={{ display: "flex", gap: 20 }}>
      <label><RadioGroupItem value="ink" /> 墨夜</label>
      <label><RadioGroupItem value="paper" /> 宣纸</label>
    </RadioGroup>
    <label><Checkbox checked={checked} onCheckedChange={setChecked} /> 显示相位</label>
    <label style={{ display: "flex", alignItems: "center", gap: 12 }}>
      <Switch checked={enabled} onCheckedChange={setEnabled} /> 即时排盘
    </label>
    <XQSelect label="演示规则" options={[{ value: "a", label: "规则甲" }, { value: "b", label: "规则乙" }]}
      error="请选择有效规则" />
    <Button onClick={() => setOpen(true)}>打开档案管理</Button>
    <output>相位：{checked ? "显示" : "隐藏"}；即时排盘：{enabled ? "开启" : "关闭"}</output>
    <ProfileModal isOpen={open} onClose={() => setOpen(false)} />
  </main>;
}

createRoot(document.getElementById("root")!).render(<Fixture />);
