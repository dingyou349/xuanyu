import { readFileSync } from "node:fs";
import path from "node:path";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ArchiveListView } from "../src/archive/panel/ArchiveListView";
import { BrandQrDialog } from "../src/components/BrandQrDialog";
import { AppToastProvider } from "../src/components/shared/ToastHost";
import { ShareExportStudioModal } from "../src/components/ShareExportStudioModal";
import { ProfileBirthProfiles } from "../src/pages/profile/ProfileBirthProfiles";
import { toUserFriendlyError } from "../src/utils/userFriendlyError";
import type { UserProfile } from "../src/profile/profileManager";

const WEB_DIR = path.resolve(import.meta.dirname, "..");

const SAMPLE_PROFILES: UserProfile[] = [
  {
    id: "p1", name: "甲命盘", gender: "male", category: "个人",
    date: "1994-03-21", time: "08:30:00", zone: "+08:00",
    latitude: 31.23, longitude: 121.47, cityName: "上海", isDst: false,
    createdAt: 1, updatedAt: 1,
  },
  {
    id: "p2", name: "乙命盘", gender: "female", category: "朋友",
    date: "1996-06-15", time: "14:20:00", zone: "+08:00",
    latitude: 39.9, longitude: 116.4, cityName: "北京", isDst: false,
    createdAt: 2, updatedAt: 2,
  },
];

describe("Wave 1 Apple HIG stabilization contracts", () => {
  it("keeps astrodata-frame.css @source directives outside @layer and matches the 4-layer cascade order", () => {
    const frameCss = readFileSync(path.join(WEB_DIR, "src/styles/modules/astrodata/astrodata-frame.css"), "utf8");
    expect(frameCss).toContain("@layer theme, tokens, base, components, utilities;");
    expect(frameCss.indexOf("@source")).toBeLessThan(frameCss.indexOf("@layer components {"));
  });

  it("restores 16px root rem foundation and defines sticky/raised z-index tokens", () => {
    const vars = readFileSync(path.join(WEB_DIR, "src/styles/base/variables.css"), "utf8");
    const uiContract = readFileSync(path.join(WEB_DIR, "src/styles/v2/ui-contract.css"), "utf8");
    expect(vars).not.toMatch(/font-size:\s*14px\s*;/);
    expect(uiContract).toContain("--xy-z-raised: 1;");
    expect(uiContract).toContain("--xy-z-sticky: 20;");
  });

  it("maps raw technical errors into natural Chinese user-facing messages", () => {
    expect(toUserFriendlyError(new Error("HTTP 501 NOT_MIGRATED"))).toContain("暂未就绪");
    expect(toUserFriendlyError(new Error("Failed to fetch (CORS)"))).toContain("网络连接受限");
    expect(toUserFriendlyError("接口地址配置失败")).toBe("服务地址配置失败");
  });

  it("requires confirmation dialog before deleting a profile in table view", () => {
    const onDelete = vi.fn();
    render(
      <ProfileBirthProfiles
        profiles={SAMPLE_PROFILES}
        activeId="p1"
        onSelect={vi.fn()}
        onEdit={vi.fn()}
        onDelete={onDelete}
        onUseForChart={vi.fn()}
        onAdd={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "紧凑表格视图" }));
    fireEvent.click(screen.getByRole("button", { name: "删除 乙命盘" }));
    expect(onDelete).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "删除生辰档案" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "确认删除" }));
    expect(onDelete).toHaveBeenCalledWith(SAMPLE_PROFILES[1]);
  });

  it("requires confirmation for table-view archive delete and batch purge", () => {
    const onSetDeleting = vi.fn();
    const onBatchPurge = vi.fn();
    const rows = [{
      id: "a1", name: "测试命盘", kind: "astrology", recordType: "chart" as const,
      formatVersion: 1 as const, notes: "", settings: {},
      tags: [], notesPreview: "", createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z",
    }];
    const baseProps = {
      tab: "local" as const, view: "active" as const, session: null, cloudListing: null, cloudPhase: "ready" as const,
      viewMode: "table" as const, busy: false, batchMode: false, rows, renderedRows: rows, selectedIds: ["a1"],
      deleting: null, purging: null, batchTagInput: "", batchGroupInput: "", legacy: null, hasAskCase: false,
      editOpener: { current: null }, onLogin: vi.fn(), onRetryCloud: vi.fn(), onLoadMoreLocal: vi.fn(),
      onLoadMoreCloud: vi.fn(), onToggleSelected: vi.fn(), onClearSelected: vi.fn(), onQuickTogglePin: vi.fn(),
      onOpen: vi.fn(), onOpenVerdict: vi.fn(), onBeginEdit: vi.fn(), onTransfer: vi.fn(),
      onSetDeleting, onRemove: vi.fn(), onSetPurging: vi.fn(), onRestore: vi.fn(), onPurge: vi.fn(),
      onChangeBatchTagInput: vi.fn(), onChangeBatchGroupInput: vi.fn(), onBatchAddTag: vi.fn(),
      onBatchSetGroup: vi.fn(), onExportRecordsAs: vi.fn(), onBatchDeleteOrRestore: vi.fn(),
      onBatchPurge, onCloseLegacy: vi.fn(),
    };
    const { rerender } = render(<ArchiveListView {...baseProps} />);
    fireEvent.click(screen.getByRole("button", { name: "删除" }));
    expect(onSetDeleting).toHaveBeenCalledWith("a1");
    expect(baseProps.onRemove).not.toHaveBeenCalled();

    rerender(<ArchiveListView {...baseProps} view="trash" />);
    fireEvent.click(screen.getByRole("button", { name: "批量彻底删除" }));
    expect(onBatchPurge).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "确认彻底删除" }));
    expect(onBatchPurge).toHaveBeenCalledTimes(1);
  });

  it("binds xy-codex-folio edition styling and hides single-tab switcher in ShareExportStudioModal", () => {
    const { rerender } = render(
      <AppToastProvider>
        <ShareExportStudioModal
          open
          onClose={vi.fn()}
          kind="astrology"
          profileName="测试"
        />
      </AppToastProvider>,
    );
    const preview = screen.getByTestId("share-studio-poster-preview");
    expect(preview.className).toContain("xy-codex-folio");
    expect(preview).toHaveAttribute("data-edition", "obsidian");
    fireEvent.click(screen.getByRole("button", { name: "朱砂印谱" }));
    expect(preview).toHaveAttribute("data-edition", "vermilion");

    rerender(
      <AppToastProvider>
        <ShareExportStudioModal open onClose={vi.fn()} kind="" />
      </AppToastProvider>,
    );
    expect(screen.queryByRole("group", { name: "分享与导出模式切换" })).toBeNull();
  });

  it("surfaces clipboard copy failure status in BrandQrDialog", async () => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: vi.fn().mockRejectedValue(new Error("denied")) },
      configurable: true,
    });
    render(
      <AppToastProvider>
        <BrandQrDialog open url="https://xuanyu.example/#home" onClose={vi.fn()} />
      </AppToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "复制分享链接" }));
    expect(await screen.findByText(/复制失败/)).toBeVisible();
  });
});
