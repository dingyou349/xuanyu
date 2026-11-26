import { afterEach, describe, expect, it, vi } from "vitest";
import * as transport from "../src/api";

/**
 * 真实后端 `/charts/calculate` 契约（backend ModuleInput.validate）：
 * params 只接受 date/time/zone/latitude/longitude/gender/hsys/zodiacal/options，
 * 且 options 只允许该 kind 的 optionFields。
 *
 * 2026-10-18 实测：网页模式把前端内部字段（lat/lon/cityName/place 等）原样发给真实后端，
 * 被 400「请求参数不正确」拒绝 —— 只有内置离线引擎能跑。这里锁死 HTTP 出口的收敛行为。
 */

const chartResponse = {
  kind: "bazi",
  name: "验收",
  params: {},
  result: {},
  coreVersion: "x",
  calculatedAt: "2026-10-18T00:00:00Z",
};

function stubFetch() {
  const bodies: any[] = [];
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    bodies.push(JSON.parse(String(init.body)));
    return Response.json(chartResponse);
  });
  return bodies;
}

afterEach(() => {
  transport.setSession(null);
  vi.unstubAllGlobals();
});

describe("publicApi · /charts/calculate 后端契约", () => {
  it("只发送后端白名单字段，丢弃 lat/lon/cityName/place 等本地字段", async () => {
    const bodies = stubFetch();
    await transport.publicApi("/charts/calculate", "POST", {
      kind: "astrology",
      name: "我的命盘",
      params: {
        date: "1990-01-01",
        time: "12:00:00",
        zone: "+08:00",
        latitude: 30,
        longitude: 120,
        lat: 30,
        lon: 120,
        cityName: "杭州",
        place: "杭州",
        gender: "male",
        hsys: 1,
        zodiacal: 0,
      },
    });
    expect(bodies).toHaveLength(1);
    expect(Object.keys(bodies[0].params).sort()).toEqual(
      ["date", "gender", "hsys", "latitude", "longitude", "time", "zodiacal", "zone"].sort(),
    );
    expect(bodies[0].params).not.toHaveProperty("lat");
    expect(bodies[0].params).not.toHaveProperty("cityName");
    expect(bodies[0].params.cityName).toBeUndefined();
    expect(bodies[0].kind).toBe("astrology");
    expect(bodies[0].name).toBe("我的命盘");
  });

  it("options 只保留该 kind 声明的 optionFields；未声明选项的技法（bazi）不下发 options", async () => {
    const bodies = stubFetch();
    // 八字在目录里 optionFields 为空：后端 module.fields() 为空，任何 options 键都会被判未知字段。
    await transport.publicApi("/charts/calculate", "POST", {
      kind: "bazi",
      name: "八字",
      params: {
        date: "1990-01-01",
        time: "12:00:00",
        zone: "+08:00",
        latitude: 30,
        longitude: 120,
        gender: "female",
        options: { gender: 0, qimenMode: "hour" },
      },
    });
    expect(bodies[0].params).not.toHaveProperty("options");
    expect(bodies[0].params.gender).toBe("female");

    // 奇门有真实 optionFields：保留已声明键、丢弃其他技法残留键与未知键。
    await transport.publicApi("/charts/calculate", "POST", {
      kind: "qimen",
      name: "奇门",
      params: {
        date: "1990-01-01",
        time: "12:00:00",
        zone: "+08:00",
        latitude: 30,
        longitude: 120,
        gender: "male",
        options: { qimenMode: "hour", qijuMethod: "zhirun", school: "转盘", gender: 1, unknownKey: "x" },
      },
    });
    // 奇门声明的 optionFields 现为 qijuMethod/school —— qimenMode 已撤除（起盘方式收敛为
    // 盘家一处，见 docs/verification/2026-10-27-qimen-reference-parity.md §7.4.1）。
    // 未声明键（qimenMode / gender / unknownKey）一律剥掉，这正是本用例要守的契约。
    expect(bodies.at(-1).params.options).toEqual({
      qijuMethod: "zhirun",
      school: "转盘",
    });
  });

  it("性别值归一为后端接受的 male/female", async () => {
    const bodies = stubFetch();
    for (const [input, expected] of [
      ["女", "female"],
      ["male", "male"],
      ["坤造", "female"],
    ] as const) {
      await transport.publicApi("/charts/calculate", "POST", {
        kind: "bazi",
        name: "x",
        params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: input },
      });
      expect(bodies.at(-1).params.gender).toBe(expected);
    }
  });

  it("Web 八字使用当前工作台算法，完整传递该算法使用的排盘选项", async () => {
    const requests: Array<{ path: string; options: unknown }> = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      requests.push({ path: new URL(url, window.location.href).pathname, options: JSON.parse(String(init.body)).params.options });
      return Response.json({ ...chartResponse, result: { local: true } });
    });
    const result = await transport.publicApi<typeof chartResponse>("/charts/calculate", "POST", {
      kind: "bazi",
      name: "北京夏令时",
      params: {
        date: "1990-05-18", time: "16:30:25", zone: "+09:00",
        latitude: 39.9, longitude: 116.4, gender: "male",
        options: { timeAlg: 0, after23NewDay: 1, dayunPrecision: "integer", cangVersion: "fenye", phaseType: 2, onlyDisplay: true },
        dayunPrecision: "precise", southMonth: "chong",
      },
    });
    expect(result.result).toEqual({ local: true });
    expect(requests).toEqual([{
      path: "/api/v1/charts/calculate/bazi",
      options: { timeAlg: 0, after23NewDay: true, dayunPrecision: "precise", cangVersion: "fenye", phaseType: 2, southMonth: "chong" },
    }]);
  });

  it("旧服务缺少八字工作台入口时才重试旧计算接口", async () => {
    const paths: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      paths.push(new URL(url, window.location.href).pathname);
      return paths.length === 1
        ? Response.json({ code: "NOT_FOUND" }, { status: 404 })
        : Response.json(chartResponse);
    });
    await transport.publicApi("/charts/calculate", "POST", {
      kind: "bazi",
      name: "旧服务",
      params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "male" },
    });
    expect(paths).toEqual(["/api/v1/charts/calculate/bazi", "/api/v1/charts/calculate"]);
  });
});
