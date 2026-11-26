import React, { useRef } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { QiZhengClassicWheel } from "../src/renderers/qizheng/QiZhengClassicWheel";
import { QiZhengMoiraWheel } from "../src/renderers/qizheng/QiZhengMoiraWheel";
import { QiZhengPickWheel } from "../src/renderers/qizheng/QiZhengPickWheel";
import { QiZhengVerticalWheel } from "../src/renderers/qizheng/QiZhengVerticalWheel";
import { boundedFloatingPosition, useBoundedFloating } from "../src/components/shared/floatingPosition";

afterEach(cleanup);
const chart = { objects: [{ id: "Sun", lon: 12, su28: "角", name: "日" }] };

describe("四种七政盘的悬浮释义", () => {
  it("坐标与元素锚点在小视口和软键盘可见区内翻转、夹取", () => {
    expect(boundedFloatingPosition({ left: 780, right: 780, top: 580, bottom: 580 }, { width: 300, height: 250 },
      { width: 800, height: 600 }, { margin: 14, gapX: 16, gapY: 16, flipX: true, flipY: true })).toEqual({ left: 464, top: 314 });
    expect(boundedFloatingPosition({ left: 720, right: 740, top: 560, bottom: 580 }, { width: 300, height: 250 },
      { width: 390, height: 300, top: 40 }, { margin: 14, gapY: 8, flipY: true })).toEqual({ left: 76, top: 76 });
  });
  it.each([
    ["原盘", () => <QiZhengClassicWheel rootValue={{chart}} />, ".classic-su28-grid > g"],
    ["果老", () => <QiZhengMoiraWheel rootValue={{chart}} chart={chart} />, ".moira-hover-zone"],
    ["拣星", () => <QiZhengPickWheel rootValue={{chart}} />, ".moira-hover-zone"],
    ["竖盘", () => <QiZhengVerticalWheel pan={{}} rootValue={{chart}} />, ".qz-wheel-mansion-ring > g"],
  ])("%s保留打开、内容和离开关闭", (_name, renderWheel, selector) => {
    const { container } = render(renderWheel());
    const target = container.querySelector(selector);
    expect(target).not.toBeNull();
    fireEvent.mouseOver(target!, { clientX: 100, clientY: 100 });
    expect(screen.getByRole("tooltip").textContent?.length).toBeGreaterThan(2);
    fireEvent.mouseOut(target!, { relatedTarget: document.body });
    expect(screen.queryByRole("tooltip")).toBeNull();
  });
});


it("side anchors measure their right edge and flip back around the element", () => {
  expect(boundedFloatingPosition({left:100,right:200,top:80,bottom:110}, {width:160,height:100},
    {width:600,height:400}, {side:"right",gapX:12,margin:12,flipX:true})).toEqual({left:212,top:80});
  expect(boundedFloatingPosition({left:440,right:540,top:80,bottom:110}, {width:160,height:100},
    {width:600,height:400}, {side:"right",gapX:12,margin:12,flipX:true})).toEqual({left:268,top:80});
});

it("container points stay inside both the real wheel and a resized viewport", () => {
  const width=window.innerWidth,height=window.innerHeight;
  Object.defineProperty(window,"innerWidth",{value:800,configurable:true});
  Object.defineProperty(window,"innerHeight",{value:600,configurable:true});
  const measure=vi.spyOn(HTMLElement.prototype,"getBoundingClientRect").mockImplementation(function(this: HTMLElement){
    return this.dataset.testid === "floating-host"
      ? {left:100,top:50,right:600,bottom:450,width:500,height:400,x:100,y:50,toJSON(){}} as DOMRect
      : {left:0,top:0,right:230,bottom:210,width:230,height:210,x:0,y:0,toJSON(){}} as DOMRect;
  });
  function Wheel(){
    const host=useRef<HTMLDivElement>(null),tip=useRef<HTMLDivElement>(null);
    const position=useBoundedFloating(tip,{x:470,y:200},{margin:12,gapX:18,gapY:-30,flipX:true,flipY:true},"content",host);
    return <div ref={host} data-testid="floating-host"><div ref={tip} data-testid="floating-tip" style={{position:"absolute",...position}}/></div>;
  }
  try {
    render(<Wheel/>);
    expect(screen.getByTestId("floating-tip")).toHaveStyle({left:"222px",top:"170px"});
    Object.defineProperty(window,"innerWidth",{value:390,configurable:true});
    Object.defineProperty(window,"innerHeight",{value:300,configurable:true});
    act(()=>window.dispatchEvent(new Event("resize")));
    expect(screen.getByTestId("floating-tip")).toHaveStyle({left:"48px",top:"20px"});
  } finally {
    measure.mockRestore();
    Object.defineProperty(window,"innerWidth",{value:width,configurable:true});
    Object.defineProperty(window,"innerHeight",{value:height,configurable:true});
  }
});
