import React, { useRef, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { TarotCardDetailDrawer } from "../src/renderers/tarot/TarotCardDetailDrawer";
import { sourceDeck } from "../src/renderers/tarot/starqueNativeContract";

const card = { id: 68, sid: "p06", name_cn: "钱币六", name_en: "Six of Pentacles", arcana: "minor", suit: "pentacles", number: 6, element: "earth", symbol: "●", astro: "taurus", path: 26, sephira: 6, decanTitle: "Success", decanPlanet: "moon", decanSign: "taurus", meaningsManual: { up: "公平分享", rev: "不公" } };
const draws = [{ position: { label: "过去" } }, { position: { label: "现在" } }];

describe("塔罗单卡详情玻璃抽屉", () => {
  it("点触牌位后保留抽屉的返回目标，即使浏览器没有聚焦该按钮", async () => {
    function Fixture() {
      const opener = useRef<HTMLButtonElement>(null);
      const [open, setOpen] = useState(false);
      return <><button ref={opener} onClick={() => setOpen(true)}>查看牌位</button>
        <TarotCardDetailDrawer card={open ? card : null} deck={sourceDeck("rws")} visible={open}
          opener={opener} onClose={() => setOpen(false)} /></>;
    }
    render(<Fixture />);
    const trigger = screen.getByRole("button", { name: "查看牌位" });
    fireEvent.click(trigger);
    const drawer = await screen.findByRole("dialog", { name: "单卡全景详情" });
    fireEvent.click(within(drawer).getByRole("button", { name: "关闭详情面板" }));
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it("打开后锁定背景；翻牌保留抽屉，Escape 关闭并恢复焦点", async () => {
    const select = vi.fn();
    function Fixture() {
      const [open, setOpen] = useState(false);
      return <><button onClick={() => setOpen(true)}>打开单卡详情</button><TarotCardDetailDrawer card={card} deck={sourceDeck("rws")} visible={open} onClose={() => setOpen(false)} draws={draws} onSelectDraw={select}/></>;
    }
    render(<Fixture/>);
    const trigger = screen.getByRole("button", {name:"打开单卡详情"}); trigger.focus(); fireEvent.click(trigger);
    const drawer = await screen.findByRole("dialog", {name:"单卡全景详情"});
    await waitFor(() => expect(drawer.contains(document.activeElement)).toBe(true));
    expect(document.body.style.overflow).toBe("hidden");
    fireEvent.click(within(drawer).getByRole("button", {name:"下一牌位"}));
    expect(select).toHaveBeenCalledWith(1);
    expect(screen.getByRole("dialog", {name:"单卡全景详情"})).toBeInTheDocument();
    fireEvent.keyDown(document.activeElement!, {key:"Escape"});
    await waitFor(() => expect(screen.queryByRole("dialog", {name:"单卡全景详情"})).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();
    expect(document.body.style.overflow).not.toBe("hidden");
  });
});
