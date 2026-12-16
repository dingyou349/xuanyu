import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { LingQiJingBoard } from "../src/renderers/lingqi/LingQiJingBoard";
import { invokeUniversalBackendRpc, isTauri } from "../src/platform/tauriBridge";
import { fromNativeLingqi, toSimplifiedLingqi } from "../src/renderers/lingqi/lingqiConstants";
import sourceCorpus from "../../rust/xuanyu-qimen/src/lingqi_gua_source.json";

vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: vi.fn(() => false), invokeUniversalBackendRpc: vi.fn(),
}));
const native = vi.mocked(invokeUniversalBackendRpc);
const nativeEnv = vi.mocked(isTauri);
const original = {
  source: "Original StarQue Lingqi Jing public-domain 125-reading corpus",
  counts: [1,1,1],
  faces: [[true,false,false,false],[true,false,false,false],[true,false,false,false]],
  index: 1, name: "大通", pattern: "上1中1下1",
  xiang: "昇騰", yaoci: "從小至大無有顛沛自下升髙遂至富豪宜出逺行不利伏韜",
  yanzhu: "以小慕大可致富豪", hezhu: "仕宦髙遷",
  chenjie: "一氣之始", liuzhu: "從小至大陽始生也",
  keduan: "三位俱陽少陽方長", duanshi: "變豹成文彩",
};
beforeEach(() => {
  vi.clearAllMocks(); nativeEnv.mockReturnValue(false);
  localStorage.removeItem("horosa.lingqi.settings.v1");
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
});

describe("Lingqi genuine Rust 125 gua end-to-end", () => {
  it("十二枚棋子先抛落，落定后才展示真实后端结果和保存入口", async () => {
    vi.useFakeTimers();
    native.mockResolvedValueOnce({ ResultCode: 0, Result: original } as any);
    const update = vi.fn();
    const view = render(<LingQiJingBoard onSave={vi.fn()} onWorkspaceChange={update} />);
    try {
      const cast = screen.getByRole("button", { name: "掷 棋 起 卦" });
      await act(async () => { fireEvent.click(cast); });
      const board = screen.getByRole("main", { name: "灵棋盘" });
      expect(board).toHaveAttribute("aria-busy", "true");
      expect(within(board).getAllByRole("button", { name: /抛掷中/ })).toHaveLength(12);
      expect(cast).toBeDisabled();
      expect(update).toHaveBeenLastCalledWith(null);
      expect(screen.queryByText(/第 1 卦 · 大通/)).toBeNull();
      await act(async () => { await vi.runAllTimersAsync(); });
      expect(native).toHaveBeenCalledTimes(1);
      expect(within(board).getAllByRole("button", { name: /字面朝上/ })).toHaveLength(3);
      expect(within(board).getByRole("group", { name: "上位 · 君 · 天" })).toHaveTextContent("1 枚");
      expect(screen.getByRole("complementary", { name: "灵棋经卦辞" })).toContainElement(screen.getByRole("toolbar", { name: "结果工具条" }));
      expect(cast).toBeEnabled();
      expect(update).toHaveBeenLastCalledWith(expect.objectContaining({ result: expect.objectContaining(original) }));
    } finally { view.unmount(); vi.useRealTimers(); }
  });

  it("减少动态效果时，掷棋直接显示后端结果", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)", addEventListener: vi.fn(), removeEventListener: vi.fn(),
    }));
    vi.useFakeTimers();
    native.mockResolvedValueOnce({ ResultCode: 0, Result: original } as any);
    const view = render(<LingQiJingBoard />);
    try {
      await act(async () => { fireEvent.click(screen.getByRole("button", { name: "掷 棋 起 卦" })); });
      expect(screen.getAllByText(/第 1 卦 · 大通/)[0]).toBeVisible();
    } finally { view.unmount(); vi.useRealTimers(); vi.unstubAllGlobals(); }
  });

  it("网页服务不可达时如实报错，不伪造卦辞", async () => {
    native.mockRejectedValueOnce(new Error("本地计算服务不可达"));
    render(<LingQiJingBoard />);
    expect(screen.getByText("灵棋盘 · 十二棋")).toBeVisible();
    expect(screen.queryByRole("toolbar", { name: "结果工具条" })).toBeNull();
    expect(screen.getByText("掷 棋 起 卦")).toBeVisible();
    expect(screen.getByRole("status")).toHaveTextContent("尚未起卦，请先掷棋或手动摆棋。");
    expect(screen.queryByText(/大成卦/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("掷 棋 起 卦"));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("本地计算服务不可达"));
    expect(native).toHaveBeenCalledWith("lingqijing/pan", expect.anything());
    expect(screen.queryByText(/大成卦/)).not.toBeInTheDocument();
  });

  it("opens a real blank uncast chart, then casts only after explicit user interaction", async () => {
    nativeEnv.mockReturnValue(true);
    native.mockResolvedValueOnce({ ResultCode: 0, Result: original } as any);
    const blank={available:false,waitingForCast:true,
      source:"Original StarQue Lingqi Jing public-domain 125-reading corpus"};
    render(<LingQiJingBoard chart={{kind:"lingqijing",result:blank,
      params:{date:"2026-10-10",time:"18:43:00"}}}/>);
    expect(screen.getByRole("status")).toHaveTextContent("尚未起卦，请先掷棋或手动摆棋。");
    expect(screen.queryByText(/第 1 卦 · 大通/)).not.toBeInTheDocument();
    expect(native).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("掷 棋 起 卦"));
    await waitFor(()=>expect(screen.getAllByText(/第 1 卦 · 大通/)[0]).toBeVisible());
    expect(native).toHaveBeenCalledExactlyOnceWith("lingqijing/pan", expect.objectContaining({
      date:"2026-10-10",time:"18:43:00",seed:expect.any(String),
    }));
  });

  it("displays actual StarQue original texts, comments and ritual tabs", () => {
    render(<LingQiJingBoard result={original} />);
    fireEvent.click(screen.getByRole("radio", { name: "四库原文" }));
    expect(screen.getAllByText(/第 1 卦 · 大通/)[0]).toBeVisible();
    fireEvent.click(screen.getByRole("tab",{name:"繇辞"}));
    expect(screen.getByText(original.yaoci)).toBeVisible();
    fireEvent.click(screen.getByRole("tab",{name:"注解"}));
    expect(screen.getByText(original.yanzhu)).toBeVisible();
    expect(screen.getByText(original.hezhu)).toBeVisible();
    fireEvent.click(screen.getByRole("tab",{name:"课断"}));
    expect(screen.getByText(original.keduan)).toBeVisible();
    fireEvent.click(screen.getByRole("tab",{name:"仪轨"}));
    expect(screen.getByText("造靈棋法")).toBeVisible();
  });

  it("uses the exact original specialist T2S map; preserves 乾 and 炁", () => {
    const source = fromNativeLingqi(original)!;
    const simplified = toSimplifiedLingqi(source);
    expect(simplified.yaoci).toContain("从小至大");
    expect(toSimplifiedLingqi({ ...source, yaoci: "乾炁㐫" }).yaoci).toBe("乾炁凶");
    render(<LingQiJingBoard result={original} />);
    fireEvent.click(screen.getByRole("tab",{name:"繇辞"}));
    expect(screen.getByText(/从小至大/)).toBeVisible();
  });

  it("shows original source marginal note and second poem when present", () => {
    const toNative = (id: number) => {
      const gua=sourceCorpus.find((v) => v.id===id)!;
      const faces=gua.counts.map((n:number)=>[0,1,2,3].map(i=>i<n));
      return {
        source:original.source,counts:gua.counts,faces,
        index:gua.id,name:gua.name,xiang:gua.xiang,attr:gua.attr,note:gua.note,
        yaoci:gua.yao,pattern:"上"+gua.counts[0]+"中"+gua.counts[1]+"下"+gua.counts[2],
        yanzhu:gua.zhu.yan,hezhu:gua.zhu.he,chenjie:gua.zhu.chen,
        liuzhu:gua.zhu.liu,keduan:gua.ke,duanshi:gua.shi,shiEx:gua.shiEx,
      };
    };
    const withNote=toNative(26);
    const {unmount}=render(<LingQiJingBoard result={withNote}/>);
    fireEvent.click(screen.getByRole("radio", { name: "四库原文" }));
    expect(screen.getByText("原书小注："+withNote.note)).toBeInTheDocument();
    unmount();
    const withAlt=toNative(15);
    expect(withAlt.shiEx.length).toBeGreaterThan(5);
    render(<LingQiJingBoard result={withAlt}/>);
    fireEvent.click(screen.getByRole("radio", { name: "四库原文" }));
    fireEvent.click(screen.getByRole("tab",{name:"繇辞"}));
    expect(screen.getByText("又曰")).toBeVisible();
    expect(screen.getByRole("tabpanel", { name: "繇辞" })).toHaveTextContent(withAlt.shiEx.replace(/[\n　]/g, ""));
  });

  it("sends one random SEED to Rust, not 12 separate UI random coins", async () => {
    nativeEnv.mockReturnValue(true);
    native.mockResolvedValueOnce({ ResultCode: 0, Result: original } as any);
    render(<LingQiJingBoard />);
    fireEvent.click(screen.getByRole("radio", { name: "专业研盘" }));
    fireEvent.click(screen.getByText("掷 棋 起 卦"));
    await waitFor(()=>expect(screen.getAllByText(/第 1 卦 · 大通/)[0]).toBeVisible());
    expect(native).toHaveBeenCalledTimes(1);
    expect(native.mock.calls[0][1]).toMatchObject({
      seed:expect.stringMatching(/^tr1-[0-9a-f]{4}$/)
    });
  });

  it("sends source time_seed with original date and time", async () => {
    nativeEnv.mockReturnValue(true);
    native.mockResolvedValueOnce({ ResultCode: 0, Result: original } as any);
    render(<LingQiJingBoard chart={{
      kind:"lingqijing",params:{date:"2026-08-10",time:"15:29:11"}
    }}/>);
    fireEvent.click(screen.getByRole("radio",{name:"时间"}));
    fireEvent.click(screen.getByText("掷 棋 起 卦"));
    await waitFor(()=>expect(native).toHaveBeenCalledTimes(1));
    expect(native).toHaveBeenCalledWith("lingqijing/pan",
      expect.objectContaining({seedMode:"time_seed",date:"2026-08-10",time:"15:29:11"}));
  });

  it("sends actual twelve manual coin faces, preserving which coin was flipped", async () => {
    nativeEnv.mockReturnValue(true);
    const blank = sourceCorpus.find((value) => value.id === 125)!;
    native.mockResolvedValueOnce({ ResultCode: 0, Result: { ...original, index: blank.id, name: blank.name,
      counts: [0,0,0], faces: Array.from({ length: 3 }, () => [false,false,false,false]) } } as any);
    native.mockRejectedValueOnce(new Error("test stop"));
    render(<LingQiJingBoard />);
    fireEvent.click(screen.getByRole("radio", { name: "专业研盘" }));
    fireEvent.click(screen.getByRole("switch",{name:"手动摆棋"}));
    await waitFor(() => expect(screen.getByRole("button", { name: "上位第2枚 · 覆" })).toBeEnabled());
    fireEvent.click(screen.getAllByTitle("背面：空")[1]);
    await waitFor(()=>expect(native).toHaveBeenCalledTimes(2));
    expect(native.mock.calls[1][1]).toMatchObject({
      counts:[1,0,0],
      faces:[
        [false,true,false,false],
        [false,false,false,false],
        [false,false,false,false]
      ]
    });
  });

  it("rejects non-source fixtures and preserves native error", async () => {
    expect(fromNativeLingqi({...original,source:"sample fixture"})).toBeNull();
    nativeEnv.mockReturnValue(true);
    native.mockRejectedValueOnce(new Error("source date rejected"));
    render(<LingQiJingBoard />);
    fireEvent.click(screen.getByRole("radio", { name: "专业研盘" }));
    fireEvent.click(screen.getByText("掷 棋 起 卦"));
    await waitFor(()=>expect(screen.getByRole("alert")).toHaveTextContent("source date rejected"));
    expect(screen.queryByText(/大通/)).not.toBeInTheDocument();
  });
});
