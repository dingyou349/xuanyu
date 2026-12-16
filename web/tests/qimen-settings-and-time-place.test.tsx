import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { chooseOpenOption, chooseSelectOption, openSelect } from "./helpers/select";

vi.mock("../src/components/CityPickerModal", () => ({
  CityPickerModal: ({ onConfirm }: any) => (
    <button
      onClick={() =>
        onConfirm({
          city: "悉尼",
          fullName: "悉尼",
          latitude: -33.86,
          longitude: 151.21,
          zone: "+10:00",
        })
      }
    >
      使用测试地点
    </button>
  ),
}));

import { QiMenSettingsSidebar } from "../src/renderers/qimen/QiMenSettingsSidebar";
import { QiMenMasthead } from "../src/renderers/qimen/QiMenMasthead";
import { CivilTimeStepper, NumericTimeBasisSelect } from "../src/components/time/CivilTimeControls";
import { shiftAstroCivilTime, type AstroCivilStep } from "../src/renderers/astroSettings/astroCivilStep";

const params = {
  date: "1990-01-01",
  time: "23:58:15",
  zone: "+08:00",
  latitude: 26.0667,
  longitude: 119.3167,
  cityName: "福州",
  gender: "male",
  options: { paiPanType: 3, qijuMethod: "zhirun" },
};

describe("共享民用时间控制", () => {
  it("连续步进保留最新草稿和秒数，仅点确定才应用", () => {
    const apply = vi.fn();
    function Draft() {
      const [moment, setMoment] = React.useState({ date: params.date, time: params.time });
      const [step, setStep] = React.useState<AstroCivilStep>("4m");
      return (
        <>
          <output>{moment.date} {moment.time}</output>
          <CivilTimeStepper
            label="测试"
            step={step}
            onStepChange={setStep}
            onShift={(direction) => setMoment((current) => shiftAstroCivilTime(current.date, current.time, step, direction))}
            onApply={() => apply(moment)}
          />
        </>
      );
    }
    render(<Draft />);
    chooseSelectOption("测试时间步长", "一小时");
    fireEvent.click(screen.getByRole("button", { name: "测试时间向后" }));
    fireEvent.click(screen.getByRole("button", { name: "测试时间向后" }));
    expect(screen.getByRole("status")).toHaveTextContent("1990-01-02 01:58:15");
    expect(apply).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "确定" }));
    expect(apply).toHaveBeenCalledWith({ date: "1990-01-02", time: "01:58:15" });
  });

  it("缺经度时太阳时不可选，仍可从旧太阳时记录切回直接时间", () => {
    const change = vi.fn();
    render(<NumericTimeBasisSelect label="时间算法" value={0} onChange={change} hasLongitude={false} />);
    expect(screen.getByRole("combobox", { name: "时间算法" })).not.toBeDisabled();
    fireEvent.click(screen.getByRole("combobox", { name: "时间算法" }));
    expect(screen.getByRole("option", { name: "真太阳时" })).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("option", { name: "平太阳时" })).toHaveAttribute("aria-disabled", "true");
    chooseOpenOption("直接时间");
    expect(change).toHaveBeenCalledWith(1);
  });
});

describe("遁甲参考时间地点控件", () => {
  it("在年份输入仍有焦点时按确定，只按新日期重排一次", () => {
    const recalculate = vi.fn();
    render(<QiMenSettingsSidebar chartParams={params} onRecalculate={recalculate} />);
    fireEvent.click(screen.getByRole("button", { name: "遁甲时间" }));
    const year = screen.getByRole("spinbutton", { name: "年份" });
    const confirm = within(screen.getByRole("dialog", { name: "遁甲时间编辑器" })).getByRole("button", { name: "确定" });
    fireEvent.focus(year);
    fireEvent.change(year, { target: { value: "2001" } });
    fireEvent.blur(year, { relatedTarget: confirm });
    fireEvent.click(confirm);
    expect(recalculate).toHaveBeenCalledTimes(1);
    expect(recalculate).toHaveBeenCalledWith(expect.objectContaining({ date: "2001-01-01", time: "23:58:15" }));
  });

  it("按选择的步长立即重排，跨日时保留秒数与地点", () => {
    const recalculate = vi.fn();
    render(<QiMenSettingsSidebar chartParams={params} onRecalculate={recalculate} />);
    expect(screen.getByRole("button", { name: "遁甲时间" })).toHaveTextContent("1990-01-01 23:58:15");
    chooseSelectOption("遁甲时间步长", "一小时");
    fireEvent.click(screen.getByRole("button", { name: "遁甲时间向后" }));
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({
      date: "1990-01-02",
      time: "00:58:15",
      zone: "+08:00",
      latitude: 26.0667,
      longitude: 119.3167,
      cityName: "福州",
    }));
  });

  it("地点确认后以新经纬度和时区重排，性别也即时更新", () => {
    const recalculate = vi.fn();
    render(<QiMenSettingsSidebar chartParams={params} onRecalculate={recalculate} />);
    fireEvent.click(screen.getByRole("button", { name: "遁甲选择地点" }));
    fireEvent.click(screen.getByRole("button", { name: "使用测试地点" }));
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({
      latitude: -33.86,
      longitude: 151.21,
      zone: "+10:00",
      cityName: "悉尼",
      date: "1990-01-01",
      time: "23:58:15",
    }));
    chooseSelectOption("性别", "女");
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({ gender: "female", options: expect.objectContaining({ sex: 0 }) }));
  });

  it("真太阳时缺失时不把当地时间冒充为真太阳时", () => {
    const common = { selected: {}, zhiFuStarGong: [], zhiShiMenGong: [], xunKong: {}, maXing: {} };
    const view = render(<QiMenMasthead {...common} chartParams={params} chartResult={{}} />);
    expect(screen.getByLabelText("奇门核心指标与表头")).toHaveTextContent(/直接时间:\s*23:58\s*·\s*真太阳时:\s*—/);
    view.rerender(<QiMenMasthead {...common} chartParams={params} chartResult={{ pan: { realSunTime: "1990-01-01 23:51" } }} />);
    expect(screen.getByLabelText("奇门核心指标与表头")).toHaveTextContent("真太阳时: 23:51");
  });

  it("切换命盘后同步性别，而不主动发起重排", () => {
    const recalculate = vi.fn();
    const view = render(<QiMenSettingsSidebar chartParams={params} onRecalculate={recalculate} />);
    view.rerender(<QiMenSettingsSidebar chartParams={{ ...params, gender: "female" }} onRecalculate={recalculate} />);
    expect(screen.getByRole("combobox", { name: "性别" })).toHaveAttribute("data-value", "0");
    expect(recalculate).not.toHaveBeenCalled();
  });
});

describe("奇门一级模块 7 家全部定局与盘式高级选项联动及保存", () => {
  function setup(options: Record<string, unknown> = {}, chartResult: Record<string, unknown> = {}) {
    const onRecalculate = vi.fn(), onSave = vi.fn();
    const sidebarParams = {
      date: "2026-06-21",
      time: "23:30",
      zone: "+08:00",
      longitude: 116.4,
      latitude: 39.9,
      gender: "male",
      options: { paiPanType: 3, school: "转盘", ...options },
    };
    const r = render(<QiMenSettingsSidebar chartParams={sidebarParams} chartResult={chartResult} onRecalculate={onRecalculate} onSave={onSave} />);
    fireEvent.click(screen.getByRole("tab", { name: "全部" }));
    const switchValue = (label: string, option: string) => chooseSelectOption(label, option);
    const assertOptions = (p: Record<string, unknown>) => expect(onRecalculate.mock.lastCall?.[0]?.options).toMatchObject(p);
    return { ...r, onRecalculate, onSave, switchValue, assertOptions };
  }

  it("年家/月家/日家/刻家/金函所有专属模式都显式可选并向主排盘回传", () => {
    const v = setup();
    v.switchValue("排盘", "年家奇门");
    v.switchValue("年家定局法", "逐年换局");
    v.assertOptions({ paiPanType: 0, yearJiaJu: "yinian" });
    v.switchValue("排盘", "月家奇门");
    v.switchValue("月家", "逐月换局（一月一局）");
    v.assertOptions({ paiPanType: 1, yueJiaQiJuType: 2 });
    v.switchValue("排盘", "日家奇门");
    v.switchValue("日家定局法", "十日一局");
    v.assertOptions({ paiPanType: 2, dayJiaJu: "shitian" });
    v.switchValue("排盘", "刻家奇门");
    v.switchValue("刻家分遁法", "按节气分阴阳遁");
    v.switchValue("刻家子正换时", "子正换时");
    v.assertOptions({ paiPanType: 4, keJiaFenDun: "jieqi", keZiZhengHuanShi: true });
    v.switchValue("排盘", "日家·古籍金函系");
    v.switchValue("八门排法", "全顺变体（休门北起顺布）");
    v.assertOptions({ paiPanType: 6, jinhanMenPai: "shun" });
    v.switchValue("排盘", "时家奇门");
    v.assertOptions({ paiPanType: 3 });
    openSelect("排盘");
    const paiPanLabels = screen.getAllByRole("option").map((x) => x.textContent);
    expect(paiPanLabels).toEqual(["年家奇门", "月家奇门", "日家奇门", "时家奇门", "刻家奇门", "日家·古籍金函系"]);
    expect(paiPanLabels).not.toContain("综合盘");
  });

  it("飞盘／混合层独立开关全部进入计算参数与保存链，不互相覆盖", () => {
    const v = setup();
    v.switchValue("盘式", "飞转（混合）");
    v.switchValue("混合天盘", "飞盘");
    v.switchValue("混合九星", "飞盘");
    v.switchValue("混合八门", "转盘");
    v.switchValue("混合八神", "转盘");
    v.assertOptions({ school: "混合", mixTian: "fei", mixXing: "fei", mixMen: "zhuan", mixShen: "zhuan" });
    v.switchValue("飞星顺飞", "开启");
    v.switchValue("飞门顺飞", "开启");
    v.switchValue("飞神顺飞", "开启");
    v.switchValue("飞门中宫参与", "关闭");
    v.switchValue("中门标示", "开启");
    v.assertOptions({ feiXingShun: true, feiMenShun: true, feiShenShun: true, feiMenZhongCan: false, feiMenZhongShow: true });
    v.switchValue("晚子时使用次日时柱", "今日干起子时");
    v.assertOptions({ lateZiHourUseNextDay: 0 });
    fireEvent.click(screen.getByRole("button", { name: "保存" }));
    expect(v.onSave).toHaveBeenCalledTimes(1);
  });
});
