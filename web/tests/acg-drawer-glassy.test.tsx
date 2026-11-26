import React, { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { XQDrawer } from "../src/platform/acg/xq-ui.jsx";

afterEach(cleanup);
function Demo({maskClosable=true}: {maskClosable?:boolean}) {
  const [open,setOpen]=useState(false), [draft,setDraft]=useState("初始设置");
  return <><button onClick={()=>setOpen(true)}>打开地图设置</button>
    <XQDrawer open={open} onClose={()=>setOpen(false)} title="地图设置" width={420} placement="right" maskClosable={maskClosable}>
      <label>设置草稿<input value={draft} onChange={event=>setDraft(event.target.value)}/></label>
    </XQDrawer></>;
}
describe("地图抽屉的焦点与关闭方式",()=>{
  it("打开后锁定背景，Escape 关闭并返回入口，草稿不丢失",async()=>{
    render(<Demo/>);const trigger=screen.getByRole("button",{name:"打开地图设置"});trigger.focus();fireEvent.click(trigger);
    const dialog=await screen.findByRole("dialog",{name:"地图设置"});
    await waitFor(()=>expect(dialog.contains(document.activeElement)).toBe(true));
    expect(dialog).toHaveAttribute("data-glassy-float");expect(document.body.style.overflow).toBe("hidden");
    fireEvent.change(within(dialog).getByLabelText("设置草稿"),{target:{value:"尚未保存"}});
    fireEvent.keyDown(document.activeElement!,{key:"Escape"});
    await waitFor(()=>expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();expect(document.body.style.overflow).not.toBe("hidden");
    fireEvent.click(trigger);expect(await screen.findByLabelText("设置草稿")).toHaveValue("尚未保存");
  });
  it("遮罩关闭遵循 maskClosable 设置",async()=>{
    const view=render(<Demo maskClosable={false}/>);fireEvent.click(screen.getByRole("button",{name:"打开地图设置"}));
    const dialog=await screen.findByRole("dialog",{name:"地图设置"});
    fireEvent.click(document.querySelector(".acg-ui-drawer-backdrop-layer")!);
    expect(screen.getByRole("dialog",{name:"地图设置"})).toBe(dialog);
    fireEvent.click(within(dialog).getByRole("button",{name:"关闭"}));
    await waitFor(()=>expect(screen.queryByRole("dialog")).not.toBeInTheDocument());view.unmount();
    render(<Demo maskClosable/>);fireEvent.click(screen.getByRole("button",{name:"打开地图设置"}));
    await screen.findByRole("dialog",{name:"地图设置"});fireEvent.click(document.querySelector(".acg-ui-drawer-backdrop-layer")!);
    await waitFor(()=>expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
});
