import { afterEach, describe, expect, it, vi } from "vitest";
import { initAccessibleFormValidation } from "../src/platform/accessibleFormValidation";

describe("initAccessibleFormValidation", () => {
  let cleanup: (() => void) | null = null;

  afterEach(() => {
    cleanup?.();
    cleanup = null;
    document.body.innerHTML = "";
    vi.useRealTimers();
  });

  it("initializes aria-invalid=false and syncs aria-invalid + aria-describedby on invalid/reset", () => {
    vi.useFakeTimers();
    document.body.innerHTML = `
      <form id="f">
        <label for="email">邮箱</label>
        <span id="email-hint">例如 name@example.com</span>
        <input id="email" type="email" required aria-describedby="email-hint" data-error="email-err" />
        <div id="email-err">请输入有效邮箱</div>
      </form>
    `;

    cleanup = initAccessibleFormValidation(document);
    const input = document.getElementById("email") as HTMLInputElement;
    const form = document.getElementById("f") as HTMLFormElement;

    expect(input.getAttribute("aria-invalid")).toBe("false");
    expect(input.getAttribute("aria-describedby")).toBe("email-hint");

    // Failed submit fires non-bubbling `invalid` event
    input.dispatchEvent(new Event("invalid", { bubbles: false }));
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.getAttribute("aria-describedby")).toBe("email-hint email-err");

    // Reset restores clean ARIA state
    form.dispatchEvent(new Event("reset", { bubbles: true }));
    vi.runAllTimers();
    expect(input.getAttribute("aria-invalid")).toBe("false");
    expect(input.getAttribute("aria-describedby")).toBe("email-hint");
  });

  it("preserves externally managed aria-invalid=true when not flagged by native validation", () => {
    document.body.innerHTML = `<input id="server" aria-invalid="true" />`;
    cleanup = initAccessibleFormValidation(document);
    const input = document.getElementById("server") as HTMLInputElement;

    input.dispatchEvent(new Event("blur", { bubbles: false }));
    expect(input.getAttribute("aria-invalid")).toBe("true");
  });

  it("installs a single polite live-region announcer and removes it on cleanup", () => {
    cleanup = initAccessibleFormValidation(document);
    const second = initAccessibleFormValidation(document);
    expect(second).toBe(cleanup);
    expect(document.querySelectorAll("[data-xy-validation-announcer]").length).toBe(1);

    cleanup();
    cleanup = null;
    expect(document.querySelectorAll("[data-xy-validation-announcer]").length).toBe(0);
  });
});
