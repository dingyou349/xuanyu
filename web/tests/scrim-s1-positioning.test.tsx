import fs from "node:fs";
import path from "node:path";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ResponsiveDialog } from "../src/components/ui/responsive-dialog";
import { OverlayDialog } from "../src/components/ui/adaptive-dialog";
import { AppModal, BottomSheet } from "../src/components/shared";

afterEach(() => {
  document.documentElement.style.removeProperty("--xy-scrim-top");
  document.body.style.overflow = "";
  vi.unstubAllGlobals();
});

const webSrc = path.resolve(import.meta.dirname, "../src");

describe("S1 scrim positioning & click dismissal", () => {
  it("mounts shared dialog/sheet scrim outside fixed .xy-overlay wrapper and syncs --xy-scrim-top", () => {
    const scrollYDescriptor = Object.getOwnPropertyDescriptor(window, "scrollY");
    Object.defineProperty(window, "scrollY", { value: 240, configurable: true });
    const onClose = vi.fn();
    try {
      render(
        <AppModal open title="S1 对话框" onClose={onClose}>
          <div>内容</div>
        </AppModal>,
      );
      const backdrop = screen.getByTestId("xy-sheet-backdrop");
      const dialog = screen.getByRole("dialog", { name: "S1 对话框" });
      const overlay = dialog.closest(".xy-overlay");

      expect(overlay).not.toBeNull();
      expect(overlay!.contains(backdrop)).toBe(false);
      expect(backdrop.parentElement?.getAttribute("data-slot")).toBe("dialog-portal");
      expect(backdrop.parentElement?.parentElement).toBe(document.body);
      expect(document.documentElement.style.getPropertyValue("--xy-scrim-top")).toBe("240px");

      fireEvent.click(backdrop);
      expect(onClose).toHaveBeenCalledTimes(1);
    } finally {
      if (scrollYDescriptor) Object.defineProperty(window, "scrollY", scrollYDescriptor);
    }
  });

  it("mounts XQSheet, ResponsiveDialog, and TechniqueGlassDialog scrims as body siblings", () => {
    const closeSheet = vi.fn();
    const sheetView = render(
      <BottomSheet open title="底部抽屉" onClose={closeSheet}>
        <div>内容</div>
      </BottomSheet>,
    );
    const sheetBackdrop = screen.getByTestId("xy-sheet-backdrop");
    expect(sheetBackdrop.closest(".xy-overlay")).toBeNull();
    fireEvent.click(sheetBackdrop);
    expect(closeSheet).toHaveBeenCalledTimes(1);
    sheetView.unmount();

    const closeTech = vi.fn();
    const techView = render(
      <OverlayDialog
        open
        label="技法弹窗"
        className="qizheng-modal-content"
        backdropClassName="qizheng-modal-backdrop"
        onClose={closeTech}
      >
        <div>内容</div>
      </OverlayDialog>,
    );
    const techBackdrop = screen.getByTestId("technique-glass-backdrop");
    expect(techBackdrop.closest(".technique-glass-backdrop")).toBeNull();
    fireEvent.click(techBackdrop);
    expect(closeTech).toHaveBeenCalledTimes(1);
    techView.unmount();

    const closeResp = vi.fn();
    render(
      <ResponsiveDialog open label="响应式弹窗" onClose={closeResp}>
        <div>内容</div>
      </ResponsiveDialog>,
    );
    const respBackdrop = document.querySelector(".xy-responsive-dialog-backdrop");
    expect(respBackdrop).not.toBeNull();
    expect(respBackdrop!.closest(".xy-responsive-dialog-overlay")).toBeNull();
  });

  it("moves scrims to page-coordinate absolute without backdrop-filter blur in CSS", () => {
    const componentsCss = fs.readFileSync(path.join(webSrc, "styles/v2/components.css"), "utf8");
    const responsiveCss = fs.readFileSync(path.join(webSrc, "components/ui/responsive-dialog.css"), "utf8");
    const xuanshiCss = fs.readFileSync(path.join(webSrc, "styles/modules/xuanshi/xuanshi.css"), "utf8");
    const modalsCss = fs.readFileSync(path.join(webSrc, "styles/v2/legacy-controls-compat.css"), "utf8");
    const planetariumCss = fs.readFileSync(path.join(webSrc, "planetarium/planetarium.css"), "utf8");

    expect(componentsCss).toMatch(/\.xy-overlay-backdrop[\s\S]*?position:\s*absolute[\s\S]*?top:\s*var\(--xy-scrim-top,\s*0px\)[\s\S]*?backdrop-filter:\s*none/);
    expect(responsiveCss).not.toMatch(/\.xy-responsive-dialog-backdrop\s*\{[^}]*position:\s*fixed/);
    expect(xuanshiCss).not.toMatch(/\.xuanshi-modal-backdrop\s*\{[^}]*(position:\s*fixed|backdrop-filter:\s*blur)/);
    expect(modalsCss).not.toMatch(/\.modal-backdrop\s*\{[^}]*backdrop-filter:\s*blur/);
    expect(planetariumCss).not.toMatch(/\.planetarium-modal-overlay\s*\{[^}]*backdrop-filter:\s*blur/);
  });
});
