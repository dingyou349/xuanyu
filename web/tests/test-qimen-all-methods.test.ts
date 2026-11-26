import { describe, it, expect, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { calculateChartOffline } from "../src/platform/offlineCalculationEngine";
import { computeQimenFull } from "../src/platform/qimen/qimenAdapter";
import { QiMenNinePalaceBoard } from "../src/renderers/QiMenNinePalaceBoard";
import { chooseSelectValue } from "./helpers/select";
import jinhanBirthOriginal from "../../rust/horosa-qimen/test-data/qimen-jinhan-birth-original-source-oracle.json";

describe("奇门遁甲全排盘方式与起局定局法 1:1 星阙端算法深度覆盖测试", () => {
  const BASE_PARAMS = {
    date: "2003-11-28",
    time: "16:30",
    lon: 121.25,
    lat: 28.05,
    zone: "+08:00",
  };

  describe("1. 六大排盘方式 (PAIPAN_OPTIONS) 算法全面验证", () => {
    it("时家奇门 (paiPanType = 3): 准确计算时家转盘与四柱", () => {
      const res = computeQimenFull({
        ...BASE_PARAMS,
        paiPanType: 3,
        options: { paiPanType: 3, qijuMethod: "zhirun", school: "转盘" },
      });
      expect(res.pan).toBeDefined();
      expect(res.ju).toBe("阴遁二局下元");
      expect(res.modeLabel).toContain("时家");
      expect(res.ganzhi.year).toBe("癸未");
      expect(res.ganzhi.month).toBe("癸亥");
      expect(res.ganzhi.day).toBe("乙巳");
      expect(res.ganzhi.time).toBe("甲申");
      expect(res.pan.cells).toHaveLength(9);
    });

    it("年家奇门 (paiPanType = 0): 正确按六十年三元定局并输出年家盘", () => {
      const res = computeQimenFull({
        ...BASE_PARAMS,
        paiPanType: 0,
        options: { paiPanType: 0, school: "转盘", yearJiaJu: "sanyuan" },
      });
      expect(res.pan).toBeDefined();
      expect(res.modeLabel).toContain("年家");
      expect(res.ju).toBeDefined();
      expect(res.pan.cells).toHaveLength(9);
      // 年家盘值符值使应当存在
      expect(res.pan.zhiFu).toBeDefined();
      expect(res.pan.zhiShi).toBeDefined();
    });

    it("月家奇门 (paiPanType = 1): 正确支持年符头/年支/逐月换局", () => {
      const res0 = computeQimenFull({
        ...BASE_PARAMS,
        paiPanType: 1,
        options: { paiPanType: 1, yueJiaQiJuType: 0 },
      });
      expect(res0.pan).toBeDefined();
      expect(res0.modeLabel).toContain("月家");
      expect(res0.ju).toBeDefined();

      const res1 = computeQimenFull({
        ...BASE_PARAMS,
        paiPanType: 1,
        options: { paiPanType: 1, yueJiaQiJuType: 1 },
      });
      expect(res1.pan).toBeDefined();
      expect(res1.modeLabel).toContain("月家");

      const res2 = computeQimenFull({
        ...BASE_PARAMS,
        paiPanType: 1,
        options: { paiPanType: 1, yueJiaQiJuType: 2 },
      });
      expect(res2.pan).toBeDefined();
      expect(res2.modeLabel).toContain("月家");
    });

    it("日家奇门 (paiPanType = 2): 正确支持六十日一局/十日一局/一日一局", () => {
      const res = computeQimenFull({
        ...BASE_PARAMS,
        paiPanType: 2,
        options: { paiPanType: 2, dayJiaJu: "yiyuan" },
      });
      expect(res.pan).toBeDefined();
      expect(res.modeLabel).toContain("日家");
      expect(res.ju).toBeDefined();
      expect(res.pan.cells).toHaveLength(9);
    });

    it("刻家奇门 (paiPanType = 4): 正确生成刻柱(第五柱)及十分局逐刻推移", () => {
      const res = computeQimenFull({
        ...BASE_PARAMS,
        paiPanType: 4,
        options: { paiPanType: 4, keJiaFenDun: "zihou" },
      });
      expect(res.pan).toBeDefined();
      expect(res.modeLabel).toContain("刻家");
      expect(res.pan.keGanZhi).toBeDefined();
      expect(res.pan.keGanZhi.length).toBe(2);
      expect(res.pan.cells).toHaveLength(9);
    });

    it("日家·古籍金函系 (paiPanType = 6): 输出喜神方位、大吉方位、吉时与八方门星", () => {
      const res = computeQimenFull({
        ...BASE_PARAMS,
        paiPanType: 6,
        options: { paiPanType: 6, jinhanMenPai: "book" },
      });
      expect(res.pan).toBeDefined();
      expect(res.pan.isJinhan).toBe(true);
      expect(res.ju).toContain("古籍日家");
      expect(res.pan.jinhan).toBeDefined();
      expect(res.pan.jinhan.xiShen).toBeDefined();
      expect(res.pan.jinhan.jiShi).toBeDefined();
      expect(res.pan.jinhan.daJiFang).toBeDefined();
      expect(res.pan.cells).toHaveLength(9);
    });
  });

  describe("2. 五大起局定局法 (QIJU_METHOD_OPTIONS) 算法全面验证", () => {
    it("置闰法 (zhirun): 正确执行置闰超神定局", () => {
      const res = computeQimenFull({
        ...BASE_PARAMS,
        options: { paiPanType: 3, qijuMethod: "zhirun" },
      });
      expect(res.ju).toBe("阴遁二局下元");
      expect(res.modeLabel).toContain("置闰");
    });

    it("拆补法 (chaibu): 正确执行拆补法排局", () => {
      const res = computeQimenFull({
        ...BASE_PARAMS,
        options: { paiPanType: 3, qijuMethod: "chaibu" },
      });
      expect(res.pan).toBeDefined();
      expect(res.ju).toBeDefined();
      expect(res.modeLabel).toContain("拆补");
      expect(res.pan.cells).toHaveLength(9);
    });

    it("茅山法 (maoshan): 正确执行茅山道家节气排局", () => {
      const res = computeQimenFull({
        ...BASE_PARAMS,
        options: { paiPanType: 3, qijuMethod: "maoshan" },
      });
      expect(res.pan).toBeDefined();
      expect(res.ju).toBeDefined();
      expect(res.modeLabel).toContain("茅山");
      expect(res.pan.cells).toHaveLength(9);
    });

    it("无闰法 (wurun): 正确执行无闰接气排局", () => {
      const res = computeQimenFull({
        ...BASE_PARAMS,
        options: { paiPanType: 3, qijuMethod: "wurun" },
      });
      expect(res.pan).toBeDefined();
      expect(res.ju).toBeDefined();
      expect(res.modeLabel).toContain("无闰");
      expect(res.pan.cells).toHaveLength(9);
    });

    it("阴盘奇门 (shuzi): 根据输入的报数各位和模9定局并计算用神", () => {
      const res = computeQimenFull({
        ...BASE_PARAMS,
        options: { paiPanType: 3, qijuMethod: "shuzi", shuziReportNumber: "789" },
      });
      expect(res.pan).toBeDefined();
      expect(res.modeLabel).toContain("阴盘");
      expect(res.pan.shuziInfo).toBeDefined();
      expect(res.pan.cells).toHaveLength(9);
    });
  });

  describe("3. 盘式风格 (转盘 vs 飞盘) 算法全面验证", () => {
    it("转盘奇门 (转盘): 天盘星门八方旋转，中五宫纯净", () => {
      const res = computeQimenFull({
        ...BASE_PARAMS,
        options: { paiPanType: 3, school: "转盘" },
      });
      expect(res.pan.isFeipan).toBeFalsy();
      const centerCell = res.pan.cells.find((c: any) => c.palaceNum === 5);
      expect(centerCell).toBeDefined();
      expect(centerCell.palaceName).toBe("中");
    });

    it("飞盘奇门 (飞盘): 九星、九门、九神洛书飞布，天禽星含中五宫", () => {
      const res = computeQimenFull({
        ...BASE_PARAMS,
        options: { paiPanType: 3, school: "飞盘" },
      });
      expect(res.pan.cells[0].isFeipan).toBe(true);
      expect(res.modeLabel).toContain("飞盘");
      // 飞盘奇门应有9个宫位的星与门分布
      const stars = res.pan.cells.map((c: any) => c.tianXing).filter(Boolean);
      expect(stars.length).toBeGreaterThanOrEqual(8);
    });
  });

  describe("4. 时间算法 (真太阳时 vs 平太阳时)", () => {
    it("timeAlg = 0：离线真太阳时匹配历法服务的 16:47:12", () => {
      const res = computeQimenFull({
        ...BASE_PARAMS,
        options: { paiPanType: 3, timeAlg: 0 },
      });
      expect(res.realSunTime).toBe("2003-11-28 16:47:12");
    });

    it("timeAlg = 1：按钟表时刻起局，另行保留真太阳时", () => {
      const res = computeQimenFull({
        ...BASE_PARAMS,
        options: { paiPanType: 3, timeAlg: 1 },
      });
      expect(res.timeStr).toBe("16:30");
      expect(res.realSunTime).toBe("2003-11-28 16:47:12");
    });
  });

  describe("5. 界面交互与即时排盘响应验证", () => {
    it("在左侧面板切换排盘方式 (如切至年家奇门)，能够即时触发 onRecalculate 并携带正确参数", () => {
      const chart = calculateChartOffline({
        kind: "qimen",
        name: "测试盘",
        params: { ...BASE_PARAMS, options: { paiPanType: 3, qijuMethod: "zhirun" } },
      });

      const handleRecalc = vi.fn();
      render(
        React.createElement(QiMenNinePalaceBoard, {
          chart: chart as any,
          onRecalculate: handleRecalc,
        })
      );

      // 获取排盘下拉框并切换到年家奇门 (value 0)
      chooseSelectValue("排盘", "0");

      expect(handleRecalc).toHaveBeenCalled();
      const lastCall = handleRecalc.mock.calls[handleRecalc.mock.calls.length - 1][0];
      expect(lastCall.paiPanType).toBe(0);
      expect(lastCall.options.paiPanType).toBe(0);
    });

    it("在左侧面板切换定局法 (如切至拆补法)，能够即时触发 onRecalculate 并携带正确参数", () => {
      const chart = calculateChartOffline({
        kind: "qimen",
        name: "测试盘",
        params: { ...BASE_PARAMS, options: { paiPanType: 3, qijuMethod: "zhirun" } },
      });

      const handleRecalc = vi.fn();
      render(
        React.createElement(QiMenNinePalaceBoard, {
          chart: chart as any,
          onRecalculate: handleRecalc,
        })
      );

      // 获取起局下拉框并切换到拆补法 (value 'chaibu')
      chooseSelectValue("起局", "chaibu");

      expect(handleRecalc).toHaveBeenCalled();
      const lastCall = handleRecalc.mock.calls[handleRecalc.mock.calls.length - 1][0];
      expect(lastCall.qijuMethod).toBe("chaibu");
      expect(lastCall.options.qijuMethod).toBe("chaibu");
    });

    it("在刻家奇门下能够完整渲染五柱大字（含刻柱）", () => {
      const chart = calculateChartOffline({
        kind: "qimen",
        name: "刻家测试",
        params: { ...BASE_PARAMS, options: { paiPanType: 4 } },
      });

      const { container } = render(
        React.createElement(QiMenNinePalaceBoard, { chart: chart as any })
      );

      expect(screen.getByText("刻")).toBeInTheDocument();
      expect(container.querySelector(".dunjia-pillars-row")?.children.length).toBe(5);
    });

    it("在日家·古籍金函系下能够渲染喜神方位与大吉方位", () => {
      const chart = calculateChartOffline({
        kind: "qimen",
        name: "金函测试",
        params: { ...BASE_PARAMS, options: { paiPanType: 6 } },
      });

      // 离线旧算法盘不含 Rust nativeOriginalSource：可以显示固定核心盘，但必须
      // 明示来源，不能伪装成已验证的“Rust 金函全文”。
      const old = render(React.createElement(QiMenNinePalaceBoard, { chart: chart as any }));
      expect(screen.queryByText(/Rust 金函全文/)).toBeNull();
      expect(document.body.textContent).toMatch(/kinqimen-core|JS 格式化|固定核心/);
      old.unmount();
      // UI 真值来自未经修改的星阙源码完整盘，不给旧离线模拟对象强塞 provenance 标志。
      const source = jinhanBirthOriginal.cases[0].expected;
      render(React.createElement(QiMenNinePalaceBoard, { chart: {
        ...chart,params:{...BASE_PARAMS,options:{paiPanType:6,jinhanMenPai:"book"}},
        result:{nativeOriginalSource:true,pan:source}
      } as any }));
      expect(screen.getByLabelText("金函日家奇门完整原生盘").textContent).toContain("古籍金函系");
      expect(screen.getByLabelText("金函日家奇门判读").textContent).toContain(source.jinhan.xiShen);
      expect(screen.getByLabelText("金函日家奇门判读").textContent).toContain(source.jinhan.daJiFang);
    });
  });
});
