import { describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { SynastryBoard } from "../src/renderers/relative/SynastryBoard";

describe("SynastryBoard · 真实双盘与未金标技法保护", () => {  const sampleChart = {
    result: {
      inner: {
        positions: [
          { id: "Sun", lon: 45.2, sign: "Taurus" },
          { id: "Moon", lon: 120.5, sign: "Leo" },
          { id: "Venus", lon: 60.1, sign: "Gemini" },
        ],
      },
      outer: {
        positions: [
          { id: "Sun", lon: 48.0, sign: "Taurus" },
          { id: "Mars", lon: 122.0, sign: "Leo" },
          { id: "Jupiter", lon: 240.5, sign: "Sagittarius" },
        ],
      },
    },
  };

  it("有星位但缺出生资料时比较盘可见，组合盘明确拒绝重算",()=>{
    render(<SynastryBoard chart={sampleChart}/>);
    expect(screen.getByText("双盘合轴外环对照 (内:A / 外:B)")).toBeVisible();
    expect(screen.getByRole("tab",{name:"比较盘"})).toBeEnabled();
    expect(screen.getByRole("tab",{name:"组合盘"})).toBeEnabled();
    fireEvent.click(screen.getByRole("tab",{name:"组合盘"}));
    expect(screen.getByRole("alert")).toHaveTextContent("暂无数据：请先补充两张完整出生档案");
    expect(screen.getByRole("tab",{name:"比较盘"})).toBeEnabled();
  });
  it("影响盘/时空中点/马克斯/关系量化已接原版算法：可切换且缺数据时不补造分数",()=>{
    render(<SynastryBoard chart={sampleChart}/>);
    for(const name of ["影响盘","时空中点盘","马克斯盘","关系量化"]){
      expect(screen.getByRole("tab",{name})).not.toBeDisabled();
    }
    // 旧启发式（70/65/45 分权重）已删除：缺原生结果时显式未取数，不虚构契合度
    fireEvent.click(screen.getByRole("tab",{name:"关系量化"}));
    expect(screen.queryByText(/契合度总分/)).toBeNull();
    expect(screen.getAllByText(/暂无数据|等待评分结果|缺/).length).toBeGreaterThan(0);
  });
  it("无真实星位不能恢复固定演示行星",()=>{
    render(<SynastryBoard chart={{result:{inner:{positions:[]},outer:{positions:[]}}}}/>);
    expect(screen.getByRole("status").textContent).toContain("不能用固定行星");
    expect(screen.queryByRole("img",{name:"合盘星图轮盘"})).toBeNull();
  });
  it("外部工作台控制 variant 时不重复显示旧式模式导航",()=>{
    const view=render(<SynastryBoard chart={sampleChart} variant="synastry"/>);
    for(const variant of ["synastry","composite","davison","midpoint","marks","scoring"]){
      view.rerender(<SynastryBoard chart={sampleChart} variant={variant}/>);
      expect(screen.queryByRole("tab",{name:"比较盘"})).toBeNull();
      expect(screen.queryByRole("tab",{name:"组合盘"})).toBeNull();
    }
  });
});
