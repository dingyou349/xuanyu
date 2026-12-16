import React from "react";
import { chooseSelectValue } from "./helpers/select";
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { FengshuiRemainderSchoolsPanel } from "../src/renderers/luopan/FengshuiRemainderSchoolsPanel";
import * as qiankun from "../src/platform/fengshui/qiankun.js";
import * as mingli from "../src/platform/fengshui/mingli.js";
import * as luopanTools from "../src/platform/fengshui/luopanTools.js";
import * as jinsuo from "../src/platform/fengshui/jinsuo.js";

/**
 * 风水其余流派工作台：所有结果必须来自原版源码引擎（金标见
 * fengshui-remainder-original-source-parity.test.ts）。
 */
describe("风水诸派工作台", () => {
  it("默认展示乾坤国宝的真实原版结果", async () => {
    render(<FengshuiRemainderSchoolsPanel />);
    const readings = screen.getByRole("region", { name: "乾坤国宝结果" });
    const expected = qiankun.qiankun({ zuoGua: "乾", waters: {} });
    expect(readings).toHaveTextContent(`坐卦${expected.zuoGua}`);
    expect(readings).toHaveTextContent(`先天位${expected.xianTian}`);
    expect(within(readings).queryByText(/原始输出|完整结果数据/)).not.toBeInTheDocument();
    expect(readings.querySelector("pre")).toBeNull();
  });

  it("切换流派后按原版函数重算（命理派）", async () => {
    render(<FengshuiRemainderSchoolsPanel />);
    chooseSelectValue("风水其余流派", "mingli");
    fireEvent.change(screen.getByLabelText(/风水参数.*出生年/), { target: { value: "1990" } });
    const expected = mingli.mingli({ mingYear: 1990, isMale: true, zhaiZuoGua: "坎" });
    await waitFor(() => {
      expect(document.body.textContent).toContain(`卦${expected.ming.gua}`);
      expect(document.body.textContent).toContain(expected.ming.group);
    });
  });

  it("罗盘工具按工具类型切换并输出真实结果（degToShan）", async () => {
    render(<FengshuiRemainderSchoolsPanel />);
    chooseSelectValue("风水其余流派", "luopan");
    chooseSelectValue("风水参数 工具", "degToShan");
    const expected = luopanTools.degToShan(0);
    await waitFor(() => {
      expect(document.body.textContent).toContain(`山${expected.shan}`);
      expect(document.body.textContent).toContain(`中心度数${expected.center}`);
    });
  });

  it("参数不可用时明确提示，不生成示意结果", async () => {
    render(<FengshuiRemainderSchoolsPanel />);
    chooseSelectValue("风水其余流派", "qiankun");
    const waterField = screen.getByLabelText("风水参数 九水位来去水") as HTMLTextAreaElement;
    fireEvent.change(waterField, { target: { value: "not-json" } });
    expect(await screen.findByRole("alert")).toHaveTextContent("输入格式有误：九水位来去水");
  });

  it("金锁二十四山录入使用细式原版计算", async () => {
    render(<FengshuiRemainderSchoolsPanel />);
    chooseSelectValue("风水其余流派", "jinsuo");
    fireEvent.change(screen.getByLabelText("风水参数 二十四山砂水（山→sand/water/flat）"), { target: { value: '{"子":"sand"}' } });
    const expected = jinsuo.jinsuo({ yun: 9, year: 2026, sectors: {}, shans: { 子: "sand" }, xings: {} });
    await waitFor(() => {
      expect(expected.granularity).toBe("shan24");
      expect(document.body.textContent).toContain("登记方式二十四山");
      expect(screen.queryByLabelText("未录入输入提示")).toBeNull();
    });
  });
});
