import { realpathSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { findChromiumHeadlessShell, startChromiumFixture, type ChromiumFixtureHandle } from "./helpers/chromiumFixture";

const browser = findChromiumHeadlessShell();
let fixture: ChromiumFixtureHandle | undefined;
let desktop:Record<string,any>,mobile:Record<string,any>,narrow:Record<string,any>,forced:Record<string,any>;

describe.skipIf(!browser)("BaZi settings drawer in Chromium",()=>{
  beforeAll(async () => {
    fixture = await startChromiumFixture(browser!, {
      cachePrefix: ".glassy-bazi-settings-vite-",
      entry: "tests/fixtures/glassyui-bazi-settings-browser.jsx",
      route: "/__bazi_settings_glass",
      doneRoute: "/__bazi_settings_done",
      timeoutMs: 75000
    });
    desktop=await fixture.capture(["--window-size=1280,800"]);mobile=await fixture.capture(["--window-size=390,844"]);
    narrow=await fixture.capture(["--window-size=320,720"]);forced=await fixture.capture(["--window-size=390,844","--force-high-contrast"]);
    if(process.env.XUANYU_BAZI_SETTINGS_QA_DIR){
      const dir=realpathSync(process.env.XUANYU_BAZI_SETTINGS_QA_DIR),suffix=process.env.XUANYU_BAZI_QA_SUFFIX??"baseline";
      if(!/^[a-z0-9-]+$/.test(suffix))throw new Error("Invalid screenshot suffix");
      for(const [name,size,theme] of [[`bazi-settings-mobile-paper-${suffix}.png`,"390,844","paper"],[`bazi-settings-mobile-ink-${suffix}.png`,"320,720","ink"]]){
        await fixture.screenshot(join(dir, name), size, `?visual=1&theme=${theme}`);
      }
    }
  }, 300000);
  afterAll(async () => {
    await fixture?.close();
  });

  it("keeps named controls, selection and keyboard focus in both themes",()=>{
    for(const sample of [desktop,mobile,narrow])for(const theme of [sample.ink,sample.paper]){
      expect(theme.focusInside).toBe(true);expect(theme.closeControls).toBe(1);expect(theme.dateName).toBe("出生日期与时间");
      for(const choice of theme.longChoices){expect(choice).not.toBeNull();expect(choice.scrollWidth).toBeLessThanOrEqual(choice.clientWidth+1);}
      expect(theme.god.width).toBeGreaterThan(theme.gender.width*1.5);
      expect(theme.pane).toBe(true);
      expect(theme.material).not.toBe("rgba(0, 0, 0, 0)");expect(theme.backdrop).toBe("none");
      expect(theme.stepNames).toEqual(["后退一个时间步长","前进一个时间步长"]);
      expect(theme.selectName).toBe("时间步长");expect(theme.editName).toBe("选择地点");
      expect(theme.timeEditorClosed).toBe(true);expect(theme.locationClosed).toBe(true);
      expect(theme.location.zoneName).toBe("地点时区");
      expect(theme.location.labels).toEqual(["手输经度", "手输纬度"]);expect(theme.switchToggled).toBe(true);
      expect(theme.popupAccessible).toBe(true);expect(theme.popup).not.toBeNull();
      expect(theme.popup.left).toBeGreaterThanOrEqual(-1);expect(theme.popup.right).toBeLessThanOrEqual(sample.width+1);
      expect(theme.popup.top).toBeGreaterThanOrEqual(-1);expect(theme.popup.bottom).toBeLessThanOrEqual(sample.height+1);
      expect(theme.selected).toBe("一小时");expect(theme.drawerAfterSelect).toBe(true);expect(theme.popupClosed).toBe(true);
      expect(theme.drawerAfterEscape).toBe(true);expect(theme.selectFocus).toBe(true);expect(theme.closed).toBe(true);expect(theme.focusRestored).toBe(true);
      expect(theme.closedByButton).toBe(true);expect(theme.buttonFocusRestored).toBe(true);
    }
  });
  it("makes the open trigger and selected row distinct in both themes",()=>{
    for(const sample of [desktop,mobile,narrow])for(const theme of [sample.ink,sample.paper]){
      const material=theme.selectMaterial;
      expect(material.openFill).not.toBe(material.closedFill);
      expect(material.selectedFill).not.toBe(material.popupFill);
      expect(material.selectedContrast).toBeGreaterThanOrEqual(4.5);
      expect(material.gutter).toBeGreaterThan(0);
      if(sample.width<768)expect(material.rowHeight).toBeGreaterThanOrEqual(44);
    }
    for(const theme of [forced.ink,forced.paper])expect(theme.selectMaterial.selectedOutline).toBe("solid");
  });
  it("offers readable, unclipped mobile controls and preserves the switch geometry",()=>{
    for(const sample of [mobile,narrow,forced])for(const theme of [sample.ink,sample.paper]){
      for(const control of [theme.stepBack,theme.stepForward,theme.select,theme.now,theme.confirm,theme.edit,theme.gender,
        theme.section,theme.pill,theme.switch,theme.location.save]){
        expect(control.width).toBeGreaterThanOrEqual(44);expect(control.height).toBeGreaterThanOrEqual(44);
        expect(control.left).toBeGreaterThanOrEqual(-1);expect(control.right).toBeLessThanOrEqual(sample.width+1);
      }
      for(const input of [theme.date,theme.dateEditor.year,...theme.location.inputs])expect(input.height).toBeGreaterThanOrEqual(44);
      expect(parseFloat(theme.dateEditor.yearFont)).toBeGreaterThanOrEqual(16);
      for(const size of theme.location.fontSizes)expect(parseFloat(size)).toBeGreaterThanOrEqual(16);
      expect(theme.knob.left).toBeGreaterThanOrEqual(theme.switch.left);expect(theme.knob.right).toBeLessThanOrEqual(theme.switch.right);
      expect(theme.knob.top).toBeGreaterThanOrEqual(theme.switch.top);expect(theme.knob.bottom).toBeLessThanOrEqual(theme.switch.bottom);
      if(sample.width<=360){
        expect(Math.abs(theme.now.top-theme.confirm.top)).toBeLessThan(1);
        if(theme.now.top>theme.stepBack.top+1)expect(Math.abs(theme.now.width-theme.confirm.width)).toBeLessThan(1);
        else expect(theme.now.left).toBeGreaterThanOrEqual(theme.stepForward.right);
      }
      if(!sample.forced){for(const ratio of [theme.dateContrast,theme.placeContrast,theme.confirmContrast,theme.location.inputContrast])expect(ratio).toBeGreaterThanOrEqual(4.5);}
    }
    expect(forced.forced).toBe(true);
    for(const theme of [forced.ink,forced.paper]){expect(theme.pane).toBe(true);expect(theme.backdrop).toBe("none");expect(theme.material).not.toBe("rgba(0, 0, 0, 0)");}
  });

  it("uses the same theme on real single-select fields and keeps the system fallback", () => {
    for (const sample of [desktop, mobile, narrow]) for (const theme of [sample.ink, sample.paper]) {
      const native = theme.nativeSelect;
      expect(native.appearance).toBe(native.supportsPicker ? "base-select" : "auto");
      expect(native.fill).toBe(theme.selectMaterial.closedFill);
      expect(native.radius).toBe(theme.selectRadius);
      expect(native.value).toBe("zi");
      if (native.supportsPicker) expect(native.pickerFill).toBe(theme.selectMaterial.popupFill);
      if (sample.width < 768) expect(native.height).toBeGreaterThanOrEqual(44);
    }
    for (const theme of [forced.ink, forced.paper]) expect(theme.nativeSelect.appearance).toBe("auto");
  });
});
