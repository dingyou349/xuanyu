import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { findChromiumHeadlessShell, startChromiumFixture, type ChromiumFixtureHandle } from "./helpers/chromiumFixture";

const browser = findChromiumHeadlessShell();
let fixture: ChromiumFixtureHandle | undefined;
// Mount the actual XQ components in Chromium so the tests observe the DOM
// produced by Base UI, including its hidden form controls and dialog portals.
let desktop: Record<string, any>;
let mobile: Record<string, any>;
let highContrast: Record<string, any>;
// Remove only the one-level optimizer output created in this test's
// unique directory. Unexpected entries are left untouched and reported.

describe.skipIf(!browser)("glass foundation with real XQ controls", () => {
  beforeAll(async () => {
    fixture = await startChromiumFixture(browser!, {
      cachePrefix: ".xq-glass-vite-",
      entry: "tests/fixtures/glass-xq-controls-browser.jsx",
      route: "/__xq_glass",
      doneRoute: "/__xq_glass_done",
      maxBuffer: 2_000_000
    });
    desktop = await fixture.capture(["--window-size=1440,900"]);
    mobile = await fixture.capture(["--window-size=390,844"]);
    highContrast = await fixture.capture(["--window-size=390,844", "--force-high-contrast"]);
  }, 240000);
  afterAll(async () => {
    await fixture?.close();
  });

  it("renders the real topbar material without clipping its menus or dialogs", () => {
    for (const sample of [desktop, mobile]) {
      for (const theme of [sample.ink, sample.paper]) {
        expect(theme.topbar.blur).toContain("blur(");
      }
      expect(sample.ink.topbar.bg).not.toBe(sample.paper.topbar.bg);
      expect(sample.menu.portaled).toBe(true);
      expect(sample.menu.closed).toBe(true);
      expect(sample.menu.popup.rect.left).toBeGreaterThanOrEqual(0);
      expect(sample.menu.popup.rect.right).toBeLessThanOrEqual(sample === mobile ? 390 : 1440);
      if (sample === desktop) expect(sample.menu.popup.rect.top).toBeGreaterThanOrEqual(sample.menu.trigger.rect.bottom - 1);
      else expect(sample.menu.popup.role).toBe("dialog");
      expect(sample.qr.portaled).toBe(true);
      expect(sample.qr.popup.role).toBe("dialog");
      expect(sample.qr.popup.rect.left).toBeGreaterThanOrEqual(0);
      expect(sample.qr.popup.rect.right).toBeLessThanOrEqual(sample === mobile ? 390 : 1440);
      expect(sample.qr.closed, JSON.stringify(sample.qr)).toBe(true);
      expect(sample.reduced.topbar.blur).toBe("none");
      expect(sample.reduced.topbar.bg).toMatch(/^rgb\(\d+, \d+, \d+\)$/);
    }
    expect(highContrast.ink.topbar.blur).toBe("none");
  });

  it("keeps the real profile form readable and its radio controls keyboard-focusable", () => {
    for (const sample of [desktop, mobile]) {
      for (const profile of [sample.profileInk, sample.profilePaper, sample.profileFocused]) {
        for (const key of ["name", "notes", "gender", "category", "date", "city"]) {
          expect(profile.ratios[key], key).toBeGreaterThanOrEqual(4.5);
        }
        if (sample === desktop) {
          for (const key of ["search", "wheel"]) expect(profile.ratios[key], key).toBeGreaterThanOrEqual(4.5);
        }
      }
      expect(sample.profileGenderFocus.control.display).not.toBe("none");
      expect(sample.profileGenderFocus.focused).toBe(true);
      expect(sample.profileGenderFocus.control.outline).not.toBe("0px");
    }
  });

  it("keeps real idle input, textarea and chip surfaces themed without blur", () => {
    for (const sample of [desktop, mobile]) {
      for (const theme of [sample.ink, sample.paper]) {
        expect(theme.wrapper.shadow).not.toBe("none");
        expect(theme.numberWrapper.shadow).not.toBe("none");
        expect(theme.textarea.blur).toBe("none");
        expect(theme.chip.blur).toBe("none");
        expect(theme.pill.blur).toBe("none");
        expect(theme.checkbox.blur).toBe("none");
        expect(theme.switch.blur).toBe("none");
        expect(theme.segmented.blur).toBe("none");
        expect(theme.tabsList.blur).toBe("none");
        expect(theme.input.blur).toBe("none");
        expect(theme.input.bg).toBe("rgba(0, 0, 0, 0)");
      }
      expect(sample.ink.wrapper.bg).not.toBe(sample.paper.wrapper.bg);
      expect(sample.paperFocused.input.bg).toBe("rgba(0, 0, 0, 0)");
      expect(sample.focused.wrapper.border).not.toBe(sample.ink.wrapper.border);
    }
  });

  it("shares paper action, input and selection colors on desktop and mobile", () => {
    for (const sample of [desktop, mobile]) {
      const paper = sample.paper;
      expect(paper.primaryAction.bg).toBe(paper.fillSample.bg);
      expect(paper.primaryAction.color).toBe(paper.fillSample.color);
      for (const control of [paper.wrapper, paper.numberWrapper, paper.textarea, paper.selectTrigger, paper.narrowSearch, paper.nativeSelect]) {
        expect(control.bg).toBe(paper.outlineAction.bg);
        expect(control.border).toBe(paper.outlineAction.border);
      }
      expect(paper.segmentSelected.bg).toBe(paper.selectionSample.bg);
      expect(paper.tabIndicator.bg).toBe(paper.selectionSample.bg);
      expect(paper.checkedCheckbox.bg).toBe(paper.primaryAction.bg);
      expect(paper.checkedSwitch.bg).toBe(paper.primaryAction.bg);
      expect(sample.paperFocused.wrapper.border).toBe(paper.accentSample.color);
      expect(paper.invalidWrapper.border).toBe(paper.dangerSample.color);
    }
  });

  it("tints panel tones and collapsible side sections without moving fixed descendants", () => {
    for (const sample of [desktop, mobile]) {
      for (const theme of [sample.ink, sample.paper]) {
        for (const panel of [theme.panel, theme.raised, theme.sunken, theme.translucent, theme.side]) {
          expect(panel.shadow).not.toBe("none");
          expect(panel.blur).toBe("none");
        }
        expect(new Set([theme.panel.bg, theme.raised.bg, theme.sunken.bg]).size).toBe(3);
        expect(theme.sideHeader.bg).toBe(theme.side.bg);
        for (const probe of [theme.panelFixed, theme.translucentFixed, theme.sideFixed]) {
          expect(probe.rect.left).toBe(23);
          expect(probe.rect.top).toBe(17);
        }
      }
      expect(sample.sideCollapsed).toEqual({expanded:"false", hidden:"true", inert:true});
      expect(sample.sideExpanded).toEqual({expanded:"true", hidden:null, inert:false});
      expect(sample.reduced.panel.image).toBe("none");
      expect(sample.reduced.side.image).toBe("none");
    }
  });

  it("keeps composite input contents within the control and aligns labels", () => {
    for (const sample of [desktop, mobile]) {
      for (const s of [sample.ink, sample.paper]) {
        for (const [content, container] of [[s.input, s.wrapper], [s.number, s.numberWrapper], [s.numberUp, s.numberWrapper], [s.numberDown, s.numberWrapper]]) {
          expect(content.rect.top).toBeGreaterThanOrEqual(container.rect.top - 1);
          expect(content.rect.bottom).toBeLessThanOrEqual(container.rect.bottom + 1);
        }
        expect(s.input.borderWidth).toBe("0px");
        expect(s.number.borderWidth).toBe("0px");
        expect(s.checkboxLabel.display).toBe("flex");
        expect(s.switchLabel.display).toBe("flex");
        expect(s.selectTrigger.justify).toBe("space-between");
      }
    }
    expect(parseFloat(mobile.ink.wrapper.height)).toBeGreaterThanOrEqual(44);
    expect(parseFloat(mobile.ink.input.fontSize)).toBeGreaterThanOrEqual(16);
    expect(parseFloat(mobile.ink.textarea.fontSize)).toBeGreaterThanOrEqual(16);
  });

  it("uses themed native range controls without the text-input surface", () => {
    for (const sample of [desktop, mobile]) {
      for (const theme of [sample.ink, sample.paper]) {
        for (const slider of [theme.range, theme.rangeClass, theme.rangeDisabled]) {
          expect(slider.accent).toBe(theme.accentSample.color);
          expect(slider.appearance).toBe("auto");
          expect(slider.bg).toBe("rgba(0, 0, 0, 0)");
          expect(slider.blur).toBe("none");
          expect(slider.borderWidth).toBe("0px");
          expect(slider.padding).toBe("0px");
          expect(parseFloat(slider.height)).toBeGreaterThanOrEqual(sample === mobile ? 44 : 32);
        }
        expect(theme.rangeDisabled.disabled).toBe(true);
      }
      expect(sample.rangeFocused.bg).toBe("rgba(0, 0, 0, 0)");
      expect(sample.rangeFocused.outline).not.toBe("0px");
      expect(sample.reduced.range.blur).toBe("none");
    }
    expect(highContrast.ink.range.blur).toBe("none");
    expect(highContrast.rangeFocused.outline).not.toBe("0px");
  });

  it("keeps cards and panels free of decorative hover light", () => {
    for (const sample of [desktop, mobile]) {
      for (const group of [sample.inkPanelGlow, sample.paperPanelGlow]) {
        for (const surface of group) expect(surface.image).not.toContain("radial-gradient");
      }
      expect(sample.ink.panelFixed.rect.left).toBe(23);
      expect(sample.ink.panelFixed.rect.top).toBe(17);
      expect(sample.ink.cell.bg).toBe("rgb(55, 66, 77)");
      expect(sample.profileRowGlow.image).not.toContain("radial-gradient");
    }
    for (const surface of highContrast.inkPanelGlow) expect(surface.image).not.toContain("radial-gradient");
  });

  it("does not add a lens or hover overlay to content surfaces", () => {
    for (const sample of [desktop, mobile]) {
      for (const overlay of [...sample.inkLensGlow, ...sample.paperLensGlow]) {
        expect(overlay.image).not.toContain("radial-gradient");
      }
    }
    for (const overlay of highContrast.inkLensGlow) expect(overlay.image).not.toContain("radial-gradient");
  });

  it("uses the theme focus color and native high-contrast appearance for standalone selects", () => {
    for (const sample of [desktop, mobile]) {
      for (const focused of [sample.inkSelectFocused, sample.paperSelectFocused]) {
        expect(focused.nativeSelect.focused, JSON.stringify(focused.nativeSelect)).toBe(true);
        expect(focused.nativeSelect.border, JSON.stringify(focused.nativeSelect)).toBe(focused.focusSample.color);
        expect(focused.nativeSelect.outline).not.toBe("0px");
        expect(focused.disabledSelect.disabled).toBe(true);
        expect(focused.hiddenSelect.display).toBe("none");
      }
    }
    expect(highContrast.ink.nativeSelect.appearance).toBe("auto");
    expect(highContrast.inkSelectFocused.nativeSelect.outline).not.toBe("0px");
  });

  it("keeps standalone checkboxes themed and keyboard visible", () => {
    for (const sample of [desktop, mobile]) {
      for (const theme of [sample.ink, sample.paper]) {
        expect(theme.nativeCheck.bg).toBe(theme.fillSample.bg);
        expect(theme.nativeMark).toBe(theme.fillSample.color);
        expect(theme.nativeUnchecked.borderWidth).toBe("1px");
        expect(theme.nativeDisabled.disabled).toBe(true);
        expect(theme.nativeDisabled.cursor).toBe("not-allowed");
        expect(theme.nativeHidden.opacity).toBe("0");
        expect(theme.nativeHiddenAttr.display).toBe("none");
      }
      expect(sample.nativeCheckFocused.outline).not.toBe("0px");
    }
    expect(highContrast.ink.nativeCheck.appearance).toBe("auto");
    expect(highContrast.nativeCheckFocused.outline).not.toBe("0px");
  });

  it("keeps both people and their birth times readable on a narrow screen", () => {
    for (const theme of [mobile.ink, mobile.paper]) {
      for (const person of [theme.pairA, theme.pairB]) {
        expect(person.scrollWidth).toBeLessThanOrEqual(person.clientWidth);
        expect(person.scrollHeight).toBeLessThanOrEqual(person.clientHeight);
      }
    }
  });

  it("keeps the longest pagination option visible in a narrow bar", () => {
    for (const theme of [mobile.ink, mobile.paper]) {
      const {control, bar, label, text} = theme.pagination;
      expect(text).toBe("200 条/页");
      expect(label.scrollWidth).toBeLessThanOrEqual(label.clientWidth);
      expect(bar.scrollWidth).toBeLessThanOrEqual(bar.clientWidth);
      expect(control.rect.right).toBeLessThanOrEqual(bar.rect.right);
    }
  });

  it("keeps long select and searchable select triggers inside narrow grid cells", () => {
    for (const sample of [desktop, mobile]) {
      for (const theme of [sample.ink, sample.paper]) {
        for (const [trigger, cell] of [[theme.narrowSelect, theme.narrowSelectCell], [theme.narrowSearch, theme.narrowSearchCell]]) {
          expect(trigger.rect.left).toBeGreaterThanOrEqual(cell.rect.left - 1);
          expect(trigger.rect.right).toBeLessThanOrEqual(cell.rect.right + 1);
        }
      }
    }
  });

  it("keeps selection, disabled, invalid, danger and native hidden controls distinct", () => {
    const s = desktop.ink;
    expect(s.selectedChip.pressed).toBe("true");
    expect(s.selectedChip.blur).toBe("none");
    expect(s.checkedPill.checked).toBe("true");
    expect(s.checkedPill.blur).toBe("none");
    expect(s.segmentSelected.checked).toBe("true");
    expect(s.checkedCheckbox.checked).toBe("true");
    expect(s.checkedCheckbox.blur).toBe("none");
    expect(s.checkedSwitch.checked).toBe("true");
    expect(s.checkedSwitch.blur).toBe("none");
    expect(Number(s.disabledCheckbox.opacity)).toBeLessThan(1);
    expect(Number(s.disabledSwitch.opacity)).toBeLessThan(1);
    expect(Number(s.segmentDisabled.opacity)).toBeLessThan(1);
    expect(Number(s.disabledWrapper.opacity)).toBeLessThan(1);
    expect(s.invalidWrapper.image).toBe("none");
    expect(s.invalidWrapper.border).toBe(s.dangerSample.color);
    expect(s.invalidWrapper.border).not.toBe(s.wrapper.border);
    expect(s.hiddenWrapper.image).toBe("none");
    expect(s.hiddenInput.display).toBe("none");
    expect(s.ariaHiddenWrapper.image).toBe("none");
    expect(s.ariaHiddenInput.blur).toBe("none");
    expect(s.fixedProbe.rect.left).toBe(23);
    for (const native of [s.checkboxNative, s.switchNative]) {
      expect(native.clipPath).toBe("inset(50%)");
      expect(native.blur).toBe("none");
    }
    expect(s.danger.blur).toBe("none");
    expect(s.hidden.clipPath).toBe("inset(50%)");
    expect(s.hidden.blur).toBe("none");
    expect(s.svg.blur).toBe("none");
    expect(s.cell.bg).toBe("rgb(55, 66, 77)");
    expect(s.cell.blur).toBe("none");
    expect(s.toast.role).toBe("alert");
    expect(s.toast.blur).toBe("none");
  });

  it("styles the actual desktop and mobile drawer surfaces without altering dialog semantics", () => {
    for (const sample of [desktop, mobile]) {
      expect(sample.drawer.role).toBe("dialog");
      expect(sample.drawer.label).toBe("命盘设置抽屉");
      expect(sample.drawer.shadow).not.toBe("none");
      expect(sample.drawer.blur).toBe("none");
      expect(sample.drawer.rect.left).toBeGreaterThanOrEqual(0);
    }
    expect(mobile.drawer.rect.right).toBeLessThanOrEqual(390);
    expect(desktop.drawerFixed.rect.left).toBe(23);
    expect(desktop.drawerFixed.rect.top).toBe(17);
  });

  it("uses solid controls under reduced transparency and forced colors", () => {
    expect(highContrast.force).toBe(true);
    for (const s of [desktop.reduced, mobile.reduced, highContrast.ink, highContrast.paper]) {
      expect(s.wrapper.blur).toBe("none");
      expect(s.textarea.blur).toBe("none");
      expect(s.chip.blur).toBe("none");
      expect(s.checkbox.blur).toBe("none");
      expect(s.switch.blur).toBe("none");
      expect(s.segmented.blur).toBe("none");
      expect(s.toast.blur).toBe("none");
      expect(s.hidden.clipPath).toBe("inset(50%)");
      expect(s.cell.blur).toBe("none");
    }
    expect(highContrast.drawer.blur).toBe("none");
    for (const control of [highContrast.checkboxFocused, highContrast.switchFocused, highContrast.selectFocused]) {
      expect(control.outline).not.toBe("0px");
    }
    for (const s of [desktop.reduced, mobile.reduced]) {
      expect(s.wrapper.image).toBe("none");
      for (const control of [s.wrapper, s.textarea, s.chip, s.toast]) expect(control.bg).toMatch(/^rgb\(\d+, \d+, \d+\)$/);
    }
  });
});
