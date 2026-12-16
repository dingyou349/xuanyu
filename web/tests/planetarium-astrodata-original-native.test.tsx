import React from "react";
import {describe,it,expect,beforeEach,vi} from "vitest";
import {render,screen,waitFor} from "@testing-library/react";
import oracle from "../../rust/xuanyu-secondary/resources/test-data/planetarium-astrodata-original-js-oracle.json";
import * as projection from "../src/planetarium/planetariumProjection";
import {AstrodataView} from "../src/database/AstrodataView";
import {frameCounterZoom,frameMinHeight,readFrameHostZoom,needsCounterZoom}
 from "../src/database/astrodataOriginalFrame";
import {saveProfile,setActiveProfileId} from "../src/profile/profileManager";
import {openExternalUrl} from "../src/platform/tauriBridge";
vi.mock("../src/profile/profileManager",()=>({
  getStoredProfiles:()=>[],saveProfile:vi.fn(async()=>true),setActiveProfileId:vi.fn()
}));
vi.mock("../src/platform/tauriBridge",()=>({
  triggerHaptic:vi.fn(),openExternalUrl:vi.fn()
}));
describe("原版 Astrodata 独立源码/嵌入页面完整资源合同",()=>{
  beforeEach(()=>{
    vi.resetAllMocks();
    document.documentElement.style.zoom="";
  });
  it("完整22个天文馆投影导出函数在现有前端实时JS与原版逐字段一致",()=>{
    const original=oracle.cases.filter(c=>c.family==="planetarium");
    expect(original.length).toBe(3568);
    const same=(a:unknown,b:unknown):boolean=>{
      if(typeof a==="number"&&typeof b==="number")return Math.abs(a-b)<=2e-8||Math.abs(a-b)<=1e-10*Math.max(Math.abs(a),Math.abs(b));
      if(Array.isArray(a)&&Array.isArray(b))return a.length===b.length&&a.every((x,i)=>same(x,b[i]));
      if(a&&b&&typeof a==="object"&&typeof b==="object"){
        const av=a as Record<string,unknown>,bv=b as Record<string,unknown>;
        return Object.keys(av).length===Object.keys(bv).length&&Object.keys(av).every(k=>same(av[k],bv[k]));
      }
      return a===b;
    };
    for(const [i,c] of original.entries()){
      const f=(projection as Record<string,(...a:unknown[])=>unknown>)[c.method];
      expect(typeof f).toBe("function");
      const got=JSON.parse(JSON.stringify(f(...c.args))) as unknown;
      expect(same(got,c.expected),`原版天文投影第${i}项 ${c.method}`).toBe(true);
    }
  });
  it("每条原版缩放与静态最低高度结果逐字匹配，极端值不猜测",()=>{
    const source=oracle.cases.filter(c=>c.family==="astrodata");
    expect(source.length).toBe(51);
    for(const c of source){
      // Each oracle case starts from a fresh host style; invalid CSS zoom values
      // are rejected by the browser instead of replacing the previous value.
      document.documentElement.style.zoom="";
      const got=c.method==="frameMinHeight"?frameMinHeight():
        c.method==="frameCounterZoom"?frameCounterZoom(c.args[0] as number):
        c.declaredZoom==null?1:(()=>{document.documentElement.style.zoom=String(c.declaredZoom);return readFrameHostZoom()})();
      expect(got).toEqual(c.expected);
    }
    expect(frameCounterZoom(0.8)).toEqual("1.25");
    expect(frameMinHeight()).toEqual("300px");
  });
  it("数据库 iframe 只安装一次数据页；切换主题通过消息同步不反复下载50MB",async()=>{
    const view=render(<AstrodataView theme="obsidian"/>);
    const frame=screen.getByTitle("Astrodata 名人星盘数据库") as HTMLIFrameElement;
    const src=frame.getAttribute("src");
    expect(src).toContain("astrodata/index.html?theme=obsidian");
    view.rerender(<AstrodataView theme="moonlit"/>);
    expect(frame.getAttribute("src")).toBe(src);
    expect(screen.getByRole("region",{name:"名人星盘数据库"}).getAttribute("data-theme")).toBe("moonlit");
  });
  it("只接受数据库 iframe 自己发送的档案导入，拒绝任意全局窗口伪造事件",async()=>{
    render(<AstrodataView theme="obsidian"/>);
    window.dispatchEvent(new MessageEvent("message",{data:{type:"astrodata:importChart",chart:{
      cid:"fake123",birth:"2024-01-02 12:00:00",name:"伪造"
    }}}));
    expect(saveProfile).not.toHaveBeenCalled();
    const frame=screen.getByTitle("Astrodata 名人星盘数据库") as HTMLIFrameElement;
    window.dispatchEvent(new MessageEvent("message",{source:frame.contentWindow,
      data:{type:"astrodata:importChart",chart:{
      cid:"original123",name:"正版数据库人物",gender:"female",
      birth:"1984-02-03 06:07:08",zone:"+08:00",lat:"39.9",lon:"116.4"
    }}}));
    expect(saveProfile).toHaveBeenCalledTimes(1);
    expect(saveProfile).toHaveBeenCalledWith(expect.objectContaining({
      id:"astrodata-original123",name:"正版数据库人物",date:"1984-02-03",
      time:"06:07:08",gender:"female"
    }),null);
    await waitFor(()=>expect(setActiveProfileId).toHaveBeenCalledWith("astrodata-original123"));
  });
  it("外链仍须来自真实iframe且仅支持http或https，不执行javascript协议",()=>{
    render(<AstrodataView theme="obsidian"/>);
    const frame=screen.getByTitle("Astrodata 名人星盘数据库") as HTMLIFrameElement;
    const dispatch=(source:MessageEventSource|null,url:string)=>{
      window.dispatchEvent(new MessageEvent("message",{source,data:{type:"astrodata:openExternal",url}}));
    };
    dispatch(null,"https://example.com/wiki");dispatch(frame.contentWindow,"javascript:alert(1)");
    expect(openExternalUrl).not.toHaveBeenCalled();
    dispatch(frame.contentWindow,"https://www.astro.com/astro-databank/");
    expect(openExternalUrl).toHaveBeenCalledOnce();
  });
  it("缩放测量仅在标准引擎相符时应用，不猜测跨域 iframe",()=>{
    const el=document.createElement("iframe");
    Object.defineProperty(el,"clientWidth",{value:1000,configurable:true});
    Object.defineProperty(el,"contentDocument",{value:{documentElement:{clientWidth:800}},configurable:true});
    expect(needsCounterZoom(el,0.8)).toBe(true);
    expect(needsCounterZoom(el,1)).toBe(false);
    expect(frameCounterZoom(0.8)).toBe("1.25");
  });
});
