import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ModuleSelector } from "../src/components/moduleForm/ModuleSelector";
import { COMPLETE_MODULE_DIRECTORY } from "../src/components/moduleForm/completeModuleDirectory";
import { METAPHYSICAL_REALMS, TECHNIQUE_METADATA } from "../src/domainRegistry";
import { DEFAULT_SHORTCUT_KINDS } from "../src/components/moduleForm/moduleConstants";

describe("数算栏独立归集测试 · 1:1 对齐星阙端分类规范", () => {
  it("1. METAPHYSICAL_REALMS 具备独立的'数算'主栏目，且九大技法全部归于数算栏", () => {
    const shusuanRealm = METAPHYSICAL_REALMS.find((r) => r.id === "shusuan");
    expect(shusuanRealm).toBeDefined();
    expect(shusuanRealm?.badge).toBe("数");
    expect(shusuanRealm?.shortName).toBe("数算");

    const nineTechniques = [
      "shaozi",
      "tieban",
      "fendjing",
      "beiji",
      "nanji",
      "chunzi",
      "canping",
      "heluo",
      "zhengchuan",
    ];

    // 九大技法均属于 shusuan realm
    nineTechniques.forEach((k) => {
      expect(TECHNIQUE_METADATA[k]?.realm).toBe("shusuan");
    });

    // 命理推运栏 (fate) 不再包含这九门数算技法
    const fateRealm = METAPHYSICAL_REALMS.find((r) => r.id === "fate");
    expect(fateRealm).toBeDefined();
    const fateKinds = fateRealm!.clusters.flatMap((c) => c.kinds);
    nineTechniques.forEach((k) => {
      expect(fateKinds).not.toContain(k);
    });
  });

  it("2. ModuleSelector 全部技法面板清晰呈现四大主境界，数算栏完整容纳九大技法", () => {
    const handleChange = vi.fn();
    render(
      <ModuleSelector
        modules={COMPLETE_MODULE_DIRECTORY}
        kind="shaozi"
        onChange={handleChange}
      />
    );

    // 常用快捷栏包含数算
    expect(DEFAULT_SHORTCUT_KINDS).toContain("shusuan");
    expect(screen.getByTitle("快速切换至 数算")).toBeInTheDocument();

    // 技法面板中出现独立的四大境界标题
    expect(screen.getByText("命理推运")).toBeInTheDocument();
    expect(screen.getAllByText("数算").length).toBeGreaterThan(0);
    expect(screen.getByText("三式易卜")).toBeInTheDocument();
    expect(screen.getByText("时空历象")).toBeInTheDocument();

    // 验证九大技法全量在 DOM 中可点击
    const nineNames = [
      "邵子神数",
      "铁板神数",
      "鬼谷分定经",
      "北极神数",
      "南极神数",
      "蠢子数",
      "邵子参评数",
      "河洛理数",
      "神数正传",
    ];

    nineNames.forEach((name) => {
      const btns = screen.getAllByRole("button", { name: new RegExp(name) });
      expect(btns.length).toBeGreaterThan(0);
    });

    // 点击铁板神数可即刻切换
    const tiebanBtn = screen.getByRole("button", { name: /铁板神数/ });
    fireEvent.click(tiebanBtn);
    expect(handleChange).toHaveBeenCalledWith("tieban");
  });
});
