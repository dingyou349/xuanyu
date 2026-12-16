import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {invokeChartRpc} from "../src/platform/tauriBridge";

/**
 * 生产信封网页路径：浏览器（非 Tauri）下 invokeChartRpc 必须 POST
 * 同源 `/api/v1/chart-rpc`，请求 `{action,payload}`，回包原样作为 Tauri
 * `chart_rpc` 同形信封返回；HTTP 错误必须带后端真实 message 上抛。
 */
const fetchMock=vi.fn();
const reply=(body:unknown,status=200)=>Promise.resolve({
  ok:status>=200&&status<300,status,json:async()=>body,
} as Response);

beforeEach(()=>{
  vi.stubGlobal("fetch",fetchMock);
  if(typeof window!=="undefined"){
    delete (window as any).__TAURI_INTERNALS__;
    delete (window as any).__TAURI__;
  }
});
afterEach(()=>{
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("invokeChartRpc · 网页生产通道",()=>{
  it("POST /api/v1/chart-rpc 并原样返回生产信封",async()=>{
    const envelope={ResultCode:0,Result:{index:1,guaci:"元亨利貞"}};
    fetchMock.mockImplementation(async()=>reply(envelope));
    const result=await invokeChartRpc("shusuan/heluo-gua-text",{name:"乾為天"});
    expect(result).toEqual(envelope);
    const [url,init]=fetchMock.mock.calls[0] as [string,RequestInit];
    expect(url).toBe("/api/v1/chart-rpc");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({
      action:"shusuan/heluo-gua-text",payload:{name:"乾為天"},
    });
  });

  it("HTTP 400 透传后端 INVALID_INPUT message",async()=>{
    fetchMock.mockImplementation(async()=>reply(
      {code:"INVALID_INPUT",message:"河洛卦辞查询必须提供原版卦名 name"},400));
    await expect(invokeChartRpc("shusuan/heluo-gua-text",{}))
      .rejects.toThrow("河洛卦辞查询必须提供原版卦名 name");
  });

  it("服务不可达不伪装成功",async()=>{
    fetchMock.mockRejectedValue(new Error("connect ECONNREFUSED"));
    await expect(invokeChartRpc("bazi/flow-gods",{}))
      .rejects.toThrow("本机排盘引擎暂未响应");
  });
});
