import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MOBILE_PAGE_LABELS } from "../src/app/appRouteHelpers";
import { AppToastProvider, useAppToast } from "../src/components/shared/ToastHost";
import { Dialog, DialogContent } from "../src/components/ui/dialog";
import {
  armSharedMorphOrigin,
  consumePendingPopDirection,
  consumeSkipNextPopViewTransition,
  markPendingPopDirection,
  markSkipNextPopViewTransition,
  prepareMorphBeforeTransition,
} from "../src/design/sharedElementMorph";
import { AppUnifiedSettingsHost } from "../src/settings/AppUnifiedSettingsHost";
import {
  clearLiveSettingsHubBridge,
  getLastSettingsTab,
  openUnifiedSettings,
  rememberSettingsTab,
  setLiveSettingsHubBridge,
} from "../src/settings/settingsEvents";
import { MobileHeaderBar } from "../src/shell/MobileHeaderBar";
import { subscribeActiveVerticalScroll } from "../src/shell/shellScroll";

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  delete document.documentElement.dataset.vtMorph;
  delete document.documentElement.dataset.overlayStackCount;
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("iOS 27 Fluid Transitions, Dynamic Pill Toast, Stacked Overlays & Unified Mental Models", () => {
  it("arms, activates destination, and cleans up shared-element morph without resting view-transition-name leaks", () => {
    const source = document.createElement("button");
    const target = document.createElement("section");
    target.className = "xy-studio-stage-col";
    document.body.append(source, target);

    vi.spyOn(source, "getBoundingClientRect").mockReturnValue({
      x: 40,
      y: 120,
      width: 240,
      height: 110,
      top: 120,
      left: 40,
      right: 280,
      bottom: 230,
      toJSON: () => ({}),
    });

    armSharedMorphOrigin(source, ".xy-studio-stage-col");
    const morph = prepareMorphBeforeTransition();
    expect(morph).not.toBeNull();
    expect(source.style.viewTransitionName).toBe("xy-morph-card");
    expect(document.documentElement.dataset.vtMorph).toBe("true");

    morph!.activateDestination();
    expect(source.style.viewTransitionName).toBe("");
    expect(target.style.viewTransitionName).toBe("xy-morph-card");

    morph!.cleanup();
    expect(target.style.viewTransitionName).toBe("");
    expect(document.documentElement.dataset.vtMorph).toBeUndefined();

    source.remove();
    target.remove();
  });

  it("coordinates edge-back skip-VT flag and pop direction handoff one-shot flags", () => {
    expect(consumeSkipNextPopViewTransition()).toBe(false);
    markSkipNextPopViewTransition();
    expect(consumeSkipNextPopViewTransition()).toBe(true);
    expect(consumeSkipNextPopViewTransition()).toBe(false);

    expect(consumePendingPopDirection()).toBe(false);
    markPendingPopDirection();
    expect(consumePendingPopDirection()).toBe(true);
    expect(consumePendingPopDirection()).toBe(false);
  });

  it("stamps data-stack-depth=1 on underlying Dialog when a nested Dialog opens and restores on close", async () => {
    function NestedDialogsHarness({ secondOpen }: { secondOpen: boolean }) {
      return (
        <>
          <Dialog open onOpenChange={() => {}}>
            <DialogContent data-testid="outer-dialog">外层弹窗</DialogContent>
          </Dialog>
          <Dialog open={secondOpen} onOpenChange={() => {}}>
            <DialogContent data-testid="inner-dialog">内层弹窗</DialogContent>
          </Dialog>
        </>
      );
    }

    const { rerender } = render(<NestedDialogsHarness secondOpen={false} />);
    const outer = await screen.findByTestId("outer-dialog");
    expect(outer.getAttribute("data-stack-depth")).toBeNull();
    expect(document.documentElement.dataset.overlayStackCount).toBe("1");

    rerender(<NestedDialogsHarness secondOpen />);
    const inner = await screen.findByTestId("inner-dialog");
    await waitFor(() => {
      expect(outer.getAttribute("data-stack-depth")).toBe("1");
      expect(inner.getAttribute("data-stack-depth")).toBeNull();
      expect(document.documentElement.dataset.overlayStackCount).toBe("2");
    });

    rerender(<NestedDialogsHarness secondOpen={false} />);
    await waitFor(() => {
      expect(outer.getAttribute("data-stack-depth")).toBeNull();
      expect(document.documentElement.dataset.overlayStackCount).toBe("1");
    });
  });

  it("renders top-center Dynamic Pill toast and dismisses it on upward swipe", async () => {
    function Trigger() {
      const toast = useAppToast();
      return (
        <button type="button" onClick={() => toast("已保存到档案", "success")}>
          触发提示
        </button>
      );
    }

    render(
      <AppToastProvider duration={60000}>
        <Trigger />
      </AppToastProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "触发提示" }));
    const pill = await screen.findByRole("status");
    expect(pill).toHaveClass("xy-toast-pill");
    expect(pill).toHaveTextContent("已保存到档案");

    fireEvent.pointerDown(pill, { clientY: 80, button: 0 });
    fireEvent.pointerMove(pill, { clientY: 44, button: 0 });
    expect(pill).toHaveAttribute("data-toast-swiping", "true");
    fireEvent.pointerUp(pill, { clientY: 44, button: 0 });

    await waitFor(() => {
      expect(screen.queryByText("已保存到档案")).toBeNull();
    });
  });

  it("propagates inner vertical container scroll via subscribeActiveVerticalScroll while ignoring dialog scrolls", () => {
    const scroller = document.createElement("div");
    Object.defineProperty(scroller, "scrollHeight", { value: 1200, configurable: true });
    Object.defineProperty(scroller, "clientHeight", { value: 400, configurable: true });
    Object.defineProperty(scroller, "scrollTop", { value: 180, writable: true, configurable: true });

    const modal = document.createElement("div");
    modal.setAttribute("role", "dialog");
    const modalScroller = document.createElement("div");
    Object.defineProperty(modalScroller, "scrollHeight", { value: 900, configurable: true });
    Object.defineProperty(modalScroller, "clientHeight", { value: 300, configurable: true });
    Object.defineProperty(modalScroller, "scrollTop", { value: 90, writable: true, configurable: true });
    modal.appendChild(modalScroller);
    document.body.append(scroller, modal);

    const seen: number[] = [];
    const unsubscribe = subscribeActiveVerticalScroll((top) => seen.push(top));

    scroller.dispatchEvent(new Event("scroll", { bubbles: false }));
    modalScroller.dispatchEvent(new Event("scroll", { bubbles: false }));

    expect(seen).toEqual([180]);

    unsubscribe();
    scroller.remove();
    modal.remove();
  });

  it("unifies cross-platform space naming and exposes 1-tap 档案 orb on mobile root headers", () => {
    expect(MOBILE_PAGE_LABELS.home).toBe("问策");
    expect(MOBILE_PAGE_LABELS.techniques).toBe("排盘");
    expect(MOBILE_PAGE_LABELS.profile).toBe("档案");

    const onOpenArchive = vi.fn();
    const { rerender } = render(
      <MobileHeaderBar
        page="techniques"
        mobileRootTitle="排盘"
        drawerOpen={false}
        hasLiveChart={false}
        sampleProfile
        hideSearchAction
        onOpenDrawer={vi.fn()}
        onOpenArchive={onOpenArchive}
        onNewChat={vi.fn()}
      />,
    );

    const archiveBtn = screen.getByRole("button", { name: "打开档案与命盘存档" });
    fireEvent.click(archiveBtn);
    expect(onOpenArchive).toHaveBeenCalledTimes(1);

    rerender(
      <MobileHeaderBar
        page="profile"
        mobileRootTitle="档案"
        drawerOpen={false}
        hasLiveChart={false}
        sampleProfile
        hideSearchAction
        onOpenDrawer={vi.fn()}
        onOpenArchive={onOpenArchive}
        onNewChat={vi.fn()}
      />,
    );
    expect(screen.queryByRole("button", { name: "打开档案与命盘存档" })).toBeNull();
  });

  it("remembers last visited tab in single AppUnifiedSettingsHost and hydrates live hub bridge", async () => {
    rememberSettingsTab("speech");
    expect(getLastSettingsTab()).toBe("speech");

    const onOpenExternal = vi.fn();
    const onCloseExternal = vi.fn();
    const owner = Symbol("test-hub");
    setLiveSettingsHubBridge(owner, {
      hubContext: {
        runtime: {} as never,
        prefs: {} as never,
        hasCoordinator: false,
        previewVariables: {} as never,
        onOpenDoctor: vi.fn(),
        onOpenTaskCenter: vi.fn(),
        onInsertIntoComposer: vi.fn(),
      },
      onOpenSubscription: vi.fn(),
      onOpenExternal,
      onCloseExternal,
    });

    try {
      render(<AppUnifiedSettingsHost appVersion="1.0.0" />);

      act(() => {
        openUnifiedSettings();
      });

      const dialog = await screen.findByRole("dialog", { name: "设置" });
      expect(dialog).toBeInTheDocument();
      expect(onOpenExternal).toHaveBeenCalledTimes(1);
      expect(screen.getByRole("tab", { name: "语音" })).toHaveAttribute("aria-selected", "true");

      fireEvent.click(screen.getByRole("tab", { name: "外观与装扮" }));
      expect(getLastSettingsTab()).toBe("appearance");
    } finally {
      clearLiveSettingsHubBridge(owner);
    }
  });
});
