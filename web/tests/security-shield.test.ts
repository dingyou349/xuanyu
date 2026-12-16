import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  evaluateFrameGuard,
  initSecurityShield,
  decodeObfuscated,
  isAutomationEnvironment,
  protectGlobalPrototypes,
} from "../src/security/securityShield";

describe("Security Shield & Anti-Reverse Engineering Suite", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("decodes obfuscated string constants correctly", () => {
    // Test mask and decode
    const original = "xuanyu-secure-token-2026";
    const salt = 0x5a;
    const masked = btoa(
      original
        .split("")
        .map((c) => String.fromCharCode(c.charCodeAt(0) ^ salt))
        .join("")
    );
    expect(decodeObfuscated(masked, salt)).toBe(original);
  });

  it("handles empty or malformed strings gracefully", () => {
    expect(decodeObfuscated("")).toBe("");
    expect(decodeObfuscated("not-valid-base64???")).toBe("not-valid-base64???");
  });

  it("intercepts inspection shortcuts (F12, Ctrl+Shift+I, Ctrl+U) under forceActive", () => {
    const onDevTools = vi.fn();
    initSecurityShield({
      forceActive: true,
      blockInspectShortcuts: true,
      onDevToolsDetected: onDevTools,
    });

    // 1. F12 event
    const f12Event = new KeyboardEvent("keydown", {
      key: "F12",
      bubbles: true,
      cancelable: true,
    });
    const f12PreventDefault = vi.spyOn(f12Event, "preventDefault");
    window.dispatchEvent(f12Event);
    expect(f12PreventDefault).toHaveBeenCalled();
    expect(onDevTools).toHaveBeenCalled();

    // 2. Ctrl + Shift + I
    const inspectEvent = new KeyboardEvent("keydown", {
      key: "I",
      ctrlKey: true,
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    const inspectPreventDefault = vi.spyOn(inspectEvent, "preventDefault");
    window.dispatchEvent(inspectEvent);
    expect(inspectPreventDefault).toHaveBeenCalled();

    // 3. Ctrl + U (View Source)
    const viewSourceEvent = new KeyboardEvent("keydown", {
      key: "u",
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    });
    const viewSourcePreventDefault = vi.spyOn(viewSourceEvent, "preventDefault");
    window.dispatchEvent(viewSourceEvent);
    expect(viewSourcePreventDefault).toHaveBeenCalled();
  });

  it("permits standard clipboard actions inside input/textarea fields", () => {
    initSecurityShield({
      forceActive: true,
      blockInspectShortcuts: true,
    });

    const input = document.createElement("input");
    document.body.appendChild(input);

    // Normal Ctrl + C in input
    const copyEvent = new KeyboardEvent("keydown", {
      key: "c",
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    });
    const copyPreventDefault = vi.spyOn(copyEvent, "preventDefault");
    input.dispatchEvent(copyEvent);
    expect(copyPreventDefault).not.toHaveBeenCalled();

    // Normal Ctrl + V in input
    const pasteEvent = new KeyboardEvent("keydown", {
      key: "v",
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    });
    const pastePreventDefault = vi.spyOn(pasteEvent, "preventDefault");
    input.dispatchEvent(pasteEvent);
    expect(pastePreventDefault).not.toHaveBeenCalled();

    document.body.removeChild(input);
  });

  it("blocks context menu on background but allows inside input elements", () => {
    initSecurityShield({
      forceActive: true,
      blockContextMenu: true,
    });

    // Right click on div background
    const bgDiv = document.createElement("div");
    document.body.appendChild(bgDiv);
    const bgContextEvent = new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
    });
    const bgPreventDefault = vi.spyOn(bgContextEvent, "preventDefault");
    bgDiv.dispatchEvent(bgContextEvent);
    expect(bgPreventDefault).toHaveBeenCalled();

    // Right click on input
    const input = document.createElement("input");
    document.body.appendChild(input);
    const inputContextEvent = new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
    });
    const inputPreventDefault = vi.spyOn(inputContextEvent, "preventDefault");
    input.dispatchEvent(inputContextEvent);
    expect(inputPreventDefault).not.toHaveBeenCalled();

    document.body.removeChild(bgDiv);
    document.body.removeChild(input);
  });

  it("detects automation environment correctly", () => {
    // Normal environment
    expect(typeof isAutomationEnvironment()).toBe("boolean");
  });

  it("applies prototype tampering protection without runtime error", () => {
    expect(() => protectGlobalPrototypes()).not.toThrow();
  });

  it("permits same-origin framing while blocking cross-origin clickjacking", () => {
    const selfWin = {};
    const sameOriginTop = { location: { origin: "https://xuanyu.app" } };
    expect(
      evaluateFrameGuard({
        self: selfWin,
        top: sameOriginTop,
        location: { origin: "https://xuanyu.app" },
      }),
    ).toBe("allow");

    const crossOriginTop = { location: { origin: "https://evil.example" } };
    expect(
      evaluateFrameGuard({
        self: selfWin,
        top: crossOriginTop,
        location: { origin: "https://xuanyu.app" },
      }),
    ).toBe("redirect");

    const throwingTop = {
      get location(): { origin: string } {
        throw new DOMException("Blocked a frame", "SecurityError");
      },
    };
    expect(
      evaluateFrameGuard({
        self: selfWin,
        top: throwingTop,
        location: { origin: "https://xuanyu.app" },
      }),
    ).toBe("hide");
  });
});
