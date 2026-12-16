import { afterEach, describe, expect, it, vi } from "vitest";
import { invokeUniversalBackendRpc } from "../src/platform/tauriBridge";

const nativeInvoke = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({ invoke: nativeInvoke }));

/**
 * 网页预测代理的请求形状回归：
 *  - {method, params} 保持 method 顶层 + 内层 params（astro_predictive_native）；
 *  - {method, ...扁平参数} 必须整包合并进 params（western/classical、qizheng/guolao 等），
 *    否则 service 只收到空 params，会把真实请求误判为缺参。
 */
function lastBody(): any {
  const fetchMock = vi.mocked(fetch);
  const call = fetchMock.mock.calls[fetchMock.mock.calls.length - 1];
  return JSON.parse(String(call[1]?.body ?? "{}"));
}

afterEach(() => {
  vi.unstubAllGlobals();
  delete window.XUANYU_API_BASE_URL;
  delete window.__TAURI_INTERNALS__;
  nativeInvoke.mockReset();
});

describe("网页 /predict/native 请求形状", () => {
  it("嵌套 method/params 端点：method 单独下发，params 原样保留", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ ResultCode: 0, Result: {} })));
    await invokeUniversalBackendRpc("astro_predictive_native", {
      method: "solar_arc",
      params: { date: "2026-10-22", time: "12:00:00" },
    });
    expect(lastBody()).toEqual({
      endpoint: "astro_predictive_native",
      method: "solar_arc",
      params: { date: "2026-10-22", time: "12:00:00" },
    });
  });

  it("扁平 method 参数端点：method 与全部同级参数都并入 params", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ ResultCode: 0, Result: true })));
    await invokeUniversalBackendRpc("qizheng/election/snapshot", {
      method: "body_in_gong",
      params: { body: "日", values: ["戌"] },
      snapshot: { asc: 123.4 },
    });
    expect(lastBody()).toEqual({
      endpoint: "qizheng/election/snapshot",
      method: "body_in_gong",
      params: {
        method: "body_in_gong",
        params: { body: "日", values: ["戌"] },
        snapshot: { asc: 123.4 },
      },
      // 注意：嵌套 params 保持原样，不把 body/values 提升到顶层；service 端读取的是
      // params.params 与 params.snapshot，提升反而会制造第二套参数形状。
    });
  });

  it("新增白名单端点不再落到 Tauri 兜底错误", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ ResultCode: 0, Result: {} })));
    await invokeUniversalBackendRpc("western/classical/compute", {
      method: "all",
      lon: 123.4,
      sign: "Leo",
      signlon: 3.4,
    });
    const body = lastBody();
    expect(body.endpoint).toBe("western/classical/compute");
    expect(body.method).toBe("all");
    expect(body.params).toMatchObject({ method: "all", lon: 123.4, sign: "Leo", signlon: 3.4 });
  });

  it("西占时限/派生的两个端点同样走网页代理，不回落到 Tauri 兜底错误", async () => {
    const fetchMock = vi.fn(async () => Response.json({ ResultCode: 0, Result: {} }));
    vi.stubGlobal("fetch", fetchMock);
    await invokeUniversalBackendRpc("western/timing/compute", {
      method: "zr-level",
      sign: "Aries",
      levelIdx: 0,
      stopLevelIdx: 1,
      jd: 2451545.5,
      zone: "+08:00",
    });
    const timing = lastBody();
    expect(timing.endpoint).toBe("western/timing/compute");
    expect(timing.method).toBe("zr-level");
    expect(timing.params).toMatchObject({ method: "zr-level", sign: "Aries", jd: 2451545.5 });

    await invokeUniversalBackendRpc("western/derived/compute", {
      method: "agepoint",
      jd: 2451545.5,
      lat: 31.23,
      geoLon: 121.47,
    });
    const derived = lastBody();
    expect(derived.endpoint).toBe("western/derived/compute");
    expect(derived.params).toMatchObject({ method: "agepoint", lat: 31.23, geoLon: 121.47 });
    // 两个端点都必须真的发出 HTTP 请求（而非抛出“非 Tauri 环境”）。
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

// Independent list of canonical dispatch names and the reference service's
// explicit aliases. Every call runs the actual browser bridge; the HTTP
// boundary is replaced because the real service is an external dependency.
const astroExtraReferenceEndpoints = ["java", "python"].flatMap(language => [
  "analysis", "ashtakoota", "babylontables", "barbault", "bezzafigure",
  "chartdetails", "draconic", "eclipsedetail", "ephemeris", "greatconj",
  "harmonic", "jaynesprog", "jayprofection", "michon", "mundanecycles",
  "neroman", "planetcycles", "planetreturn", "prenatal_syzygy", "progressions",
  "relative", "relocation", "returns", "timelords", "transformchart",
  "transitevents", "zhufang", "zodiacsystems",
].map(action => `astroextra/${language}/${action}`));
const skyReferenceEndpoints = ["java", "python"].flatMap(language => [
  "jdn/date", "jdn/num", "germany/midpoint", "modern/relative", "chart3d/state", "planetarium/state",
].map(action => `reference/${language}/${action}`));
const easternReferenceEndpoints = [
  ...["beiji/pan", "chunzi/pan", "fendjing/pan", "geomancy/reading", "jingjue/pan",
    "jinkou/pan", "nanji/pan", "shaozi/pan", "shenyishu/pan", "taixuan/pan",
    "taiyi/pan", "tieban/pan", "wangji/pan", "wuzhao/pan", "xianqin/pan",
    "qizhengkin/pan", "qimen/pan", "cetian/pan", "cetian/texts",
    "qizhengelection/pan", "qizhengelection/eclipses", "qizhengelection/azimuthsearch",
  ].map(action => `reference/python/${action}`),
  ...["common/inversebazi", "common/gong12", "common/gong12gods", "bazi/birth",
    "bazi/direct", "ziwei/birth", "ziwei/luck", "ziwei/rules", "liureng/gods",
    "liureng/runyear", "qizheng/moira",
  ].map(action => `reference/java/${action}`),
];
const indiaReferenceEndpoints = ["java", "python"].flatMap(language =>
  ["chart", "rectify"].map(method => `reference/${language}/india/${method}`));
const acgReferenceEndpoints = ["java", "python"].flatMap(language =>
  ["acg", "acgpoint", "acgevent"].map(method => `reference/${language}/location/${method}`));
const chartPredictReferenceEndpoints = [
  ...["java", "python"].flatMap(language => ["chart", "chart13", "chart12"].map(method => `reference/${language}/${method}`)),
  ...["java", "python"].flatMap(language =>
    ["solarreturn", "lunarreturn", "givenyear", "profection", "solararc", "planetaryarc", "persianchart",
      "pd", "pdchart", "pd3d", "pdpoles", "zr", "dice", "dist", "agepoint"]
      .map(method => `reference/${language}/predict/${method}`)),
  "reference/python/predict/td",
];
const newReferenceEndpoints = [
  ...chartPredictReferenceEndpoints,
  ...acgReferenceEndpoints,
  ...indiaReferenceEndpoints,
  "jdn/date", "jdn/python/date", "jdn/num",
  "predict/profection", "predict/solararc", "predict/java/pd", "predict/python/pd", "predict/python/zr",
  "calc/python/azimuth", "calc/python/cotrans", "planetarium/python/state",
  "germany/midpoint", "germany/python/midpoint", "cetian/pan",
  "predict/python/profection", "predict/python/solararc", "predict/python/planetaryarc",
  "modern/relative", "modern/python/relative", "liureng/gods",
  "predict/zr", "predict/pd", "qimen/pan", "liureng/runyear", "qizheng/moira",
  "chart3d/state", "chart3d/python/state",
  ...astroExtraReferenceEndpoints,
  ...skyReferenceEndpoints,
  ...easternReferenceEndpoints,
  ...["electionscan", "indiaelectionscan", "qizhengelectionscan"].flatMap(family =>
    ["scan", "explain", "conditiontypes"].flatMap(method => [`reference/python/${family}/${method}`, `${family}/${method}`])),
];
const referenceEndpoints = [
  "calc/azimuth", "calc/cotrans", "ziwei/luck", "ziwei/rules", "bazi/birth",
  "common/inversebazi", "common/pithy", "common/naying", "gua/desc", "gua/meiyi",
  "wangji/classic", "wangji/xinyi", "geomancy/catalog", "jieqi/year", "jieqi/python/year",
  "jieqi/birth", "jieqi/python/birth", "jieqi/nongli", "jieqi/python/nongli", "nongli/time",
  "calendar/month", "astroextra/ashtakoota", "predict/td", "planetarium/state", "cetian/texts",
  "qizhengelection/pan", "qizhengelection/eclipses", "qizhengelection/azimuthsearch",
  "qizheng/election/pan", "qizheng/election/eclipses", "qizheng/election/azimuth-search",
  "qizheng/election/scan", "qizheng/election/explain", "qizheng/election/conditiontypes",
  ...newReferenceEndpoints,
];

describe("参考技法公共桥", () => {
  it.each(referenceEndpoints)("浏览器端将 %s 路由到配置的本地 Rust 服务并原样发送参数", async (endpoint) => {
    const fetchMock = vi.fn(async () => Response.json({ ResultCode: 0, Result: { source: "service" } }));
    vi.stubGlobal("fetch", fetchMock);
    window.XUANYU_API_BASE_URL = "http://127.0.0.1:8092/";
    const payload = { sample: { date: "2000-01-01", lat: 39.9 }, count: 2 };

    await expect(invokeUniversalBackendRpc(endpoint, payload)).resolves.toEqual({
      ResultCode: 0, Result: { source: "service" },
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith("http://127.0.0.1:8092/api/v1/predict/native", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint, params: payload }),
    });
  });

  it.each(newReferenceEndpoints)("新增参考端点 %s 保留完整 method/params 业务参数", async (endpoint) => {
    const fetchMock = vi.fn(async () => Response.json({ ResultCode: 0, Result: "ok" }));
    vi.stubGlobal("fetch", fetchMock);
    const payload = { method: "datetime", params: { date: "2000-01-01", lat: 39.9 } };

    await expect(invokeUniversalBackendRpc(endpoint, payload)).resolves.toEqual({ ResultCode: 0, Result: "ok" });
    expect(lastBody()).toEqual({ endpoint, method: "datetime", params: payload });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each(["/calc/azimuth", "//qizheng/election/scan", "/electionscan/scan", "/indiaelectionscan/scan"])("浏览器端保留带前导斜线的参考端点 %s", async (endpoint) => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ ResultCode: 0, Result: "ok" })));
    await expect(invokeUniversalBackendRpc(endpoint, { ping: true })).resolves.toEqual({ ResultCode: 0, Result: "ok" });
    expect(lastBody()).toEqual({ endpoint, params: { ping: true } });
  });

  it.each([
    { method: "datetime" },
    { method: "datetime", params: { date: "2000-01-01", time: "12:00:00" } },
  ])("浏览器参考端点保留 method 和 params 原字段 %j", async (payload) => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ ResultCode: 0, Result: "datetime" })));
    await expect(invokeUniversalBackendRpc("wangji/xinyi", payload)).resolves.toEqual({ ResultCode: 0, Result: "datetime" });
    expect(lastBody()).toEqual({ endpoint: "wangji/xinyi", method: "datetime", params: payload });
  });

  it.each([null, 42, [], "invalid"])("浏览器参考端点原样转发无效参数 %j 并报告服务拒绝", async (payload) => {
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const request = JSON.parse(String(init?.body));
      if (request.params && typeof request.params === "object" && !Array.isArray(request.params)) {
        return Response.json({ ResultCode: 0, Result: "unexpected success" });
      }
      return Response.json({ code: "INVALID_INPUT", message: "payload must be an object" }, { status: 400 });
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(invokeUniversalBackendRpc("calc/azimuth", payload)).rejects.toThrow(/payload must be an object/);
    expect(lastBody()).toEqual({ endpoint: "calc/azimuth", params: payload });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("服务返回参考约定的 ResultCode -1 时保留完整信封", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ ResultCode: -1, Result: { err: "invalid scan" } })));
    await expect(invokeUniversalBackendRpc("qizheng/election/scan", { su28Mode: 1 }))
      .resolves.toEqual({ ResultCode: -1, Result: { err: "invalid scan" } });
  });

  it("未登记参考端点保持 fail-closed，不发送网络请求", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(invokeUniversalBackendRpc("qizheng/election/not-a-real-action", {}))
      .rejects.toThrow(/暂不支持桌面端本地直连/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("Tauri 下参考端点仍通过原生命令并原样发送 payload", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    window.__TAURI_INTERNALS__ = {};
    nativeInvoke.mockResolvedValue({ ResultCode: 0, Result: "native" });
    const payload = { method: "datetime", params: { date: "2000-01-01" } };

    await expect(invokeUniversalBackendRpc("wangji/xinyi", payload)).resolves.toEqual({ ResultCode: 0, Result: "native" });
    expect(nativeInvoke).toHaveBeenCalledWith("universal_backend_rpc", { endpoint: "wangji/xinyi", payload });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([...astroExtraReferenceEndpoints, ...skyReferenceEndpoints, ...easternReferenceEndpoints, ...indiaReferenceEndpoints, ...acgReferenceEndpoints, ...chartPredictReferenceEndpoints])("Tauri 下 %s 保留来源协议和完整业务参数", async (endpoint) => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    window.__TAURI_INTERNALS__ = {};
    nativeInvoke.mockResolvedValue({ ResultCode: 0, Result: { source: endpoint } });
    const payload = { method: "all", params: { orb: 0 }, targetDate: "2026/11/17", include: null };

    await expect(invokeUniversalBackendRpc(endpoint, payload)).resolves.toEqual({ ResultCode: 0, Result: { source: endpoint } });
    expect(nativeInvoke).toHaveBeenCalledWith("universal_backend_rpc", { endpoint, payload });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
