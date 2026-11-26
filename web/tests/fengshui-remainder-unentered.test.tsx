import React from "react";
import { chooseSelectValue } from "./helpers/select";
import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { FengshuiRemainderSchoolsPanel } from "../src/renderers/FengshuiRemainderSchoolsPanel";

/**
 * P4 输入真实性：JSON 默认空对象时不得把原版通用输出当吉凶结论。
 *  - 未录入项显式标「未录入」；
 *  - 依赖该项的判读在主视图标「未判/未取数」；
 *  - 用户真实录入后才展示原版计算结论。
 */

beforeEach(() => {
  localStorage.clear();
});

describe("风水诸派 · 未录入输入不得冒充吉凶", () => {
  it("乾坤国宝默认 waters={}：九水位断/合局标未判，不展示通用吉凶断语", async () => {
    render(<FengshuiRemainderSchoolsPanel />);
    expect(screen.getByLabelText("未录入输入提示").textContent).toContain("四方水法");
    expect(screen.getAllByText("未录入").length).toBeGreaterThan(0);
    const main = screen.getByRole("region", { name: "乾坤国宝结果" });
    expect(main).toHaveTextContent("结果未判（未录来去水）");
    expect(main).toHaveTextContent("合局未判（未录来去水）");
    expect(screen.queryByText(/显示原始输出/)).not.toBeInTheDocument();
    expect(document.body.textContent).not.toContain("宜见来水");
  });

  it("形势峦头默认 sel={}：总评未判；录入后才显示原版计算", async () => {
    render(<FengshuiRemainderSchoolsPanel />);
    chooseSelectValue("风水其余流派", "xingshi");
    await waitFor(() => expect(document.body.textContent).toContain("未判（未勾选任何形势条目）"));
    expect(document.body.textContent).not.toContain("上吉之地");
    expect(document.body.textContent).not.toContain("平结吉地");

    const sel = screen.getByLabelText("风水参数 形势选项（龙/星/水城/穴法/证穴/砂等）") as HTMLTextAreaElement;
    fireEvent.change(sel, { target: { value: '{"longSheng":true}' } });
    await waitFor(() => {
      expect(screen.queryByText("未判（未勾选任何形势条目）")).toBeNull();
      expect(screen.getAllByText("已录入").length).toBeGreaterThan(0);
    });
  });

  it("水龙默认 opts={}：不得用默认缠护层数出「小结可用」总评", async () => {
    render(<FengshuiRemainderSchoolsPanel />);
    chooseSelectValue("风水其余流派", "shuilong");
    await waitFor(() => expect(document.body.textContent).toContain("未判（未录水龙实况）"));
    expect(document.body.textContent).not.toContain("小结可用");
  });

  it("金锁未录砂水时不展示默认零分作为评判", async () => {
    render(<FengshuiRemainderSchoolsPanel />);
    chooseSelectValue("风水其余流派", "jinsuo");
    const main = screen.getByLabelText(/金锁玉关.*结果/);
    expect(main).toHaveTextContent("是否已判否");
    expect(main).toHaveTextContent("评分—");
    expect(main).toHaveTextContent("得位数—");
  });
});
