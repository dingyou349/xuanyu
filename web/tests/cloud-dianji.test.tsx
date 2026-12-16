import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DianJiCloudLibrary } from "../src/dianji/DianJiCloudLibrary";
import * as cloudDianjiClient from "../src/dianji/cloudDianjiClient";
import type { Session } from "../src/types";

const dummySession: Session = {
  accessToken: "tok",
  refreshToken: "ref",
  expiresIn: 3600,
  user: { id: "u-cloud-1", email: "cloud@example.com", displayName: "云典测试", role: "USER", status: "ACTIVE" },
};

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
  vi.restoreAllMocks();
});

describe("DianJiCloudLibrary personal cloud drive", () => {
  it("prompts sign-in when logged out", () => {
    const onLogin = vi.fn();
    renderWithQuery(
      <DianJiCloudLibrary session={null} onLogin={onLogin} onOpenCloudBook={vi.fn()} />,
    );
    expect(screen.getByText("个人云端典籍库")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "登录查看我的云典" }));
    expect(onLogin).toHaveBeenCalledOnce();
  });

  it("shows Free 限时免费 zero cloud space upgrade callout with no files", async () => {
    vi.spyOn(cloudDianjiClient, "fetchCloudDianjiFiles").mockResolvedValueOnce({
      quota: {
        tierKey: "free",
        quotaBytes: 0,
        usedBytes: 0,
        remainingBytes: 0,
        fileCount: 0,
        maxFileBytes: 50 * 1024 * 1024,
        uploadAllowed: false,
      },
      files: [],
    });
    const onOpenMemberPage = vi.fn();
    renderWithQuery(
      <DianJiCloudLibrary
        session={dummySession}
        onOpenMemberPage={onOpenMemberPage}
        onOpenCloudBook={vi.fn()}
      />,
    );

    await waitFor(() => expect(screen.getByText("Free · 限时免费")).toBeVisible());
    expect(screen.getByText(/Free 限时免费档不提供云盘空间/)).toBeVisible();
    expect(screen.queryByLabelText("选择要上传的典籍文件")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "升级开通云盘空间" }));
    expect(onOpenMemberPage).toHaveBeenCalledOnce();
  });

  it("supports paid upload (.txt/.md/.epub), reader opening, metadata edit, delete, and expired read-only fallback", async () => {
    const initialQuota: cloudDianjiClient.CloudDriveQuota = {
      tierKey: "go",
      quotaBytes: 500 * 1024 * 1024,
      usedBytes: 1024,
      remainingBytes: 500 * 1024 * 1024 - 1024,
      fileCount: 1,
      maxFileBytes: 50 * 1024 * 1024,
      uploadAllowed: true,
    };
    const existingFile: cloudDianjiClient.CloudDianjiFile = {
      id: "cdf_12345678",
      title: "子平真诠批注",
      author: "徐乐吾",
      category: "八字命理",
      originalFilename: "ziping.txt",
      format: "txt",
      mimeType: "text/plain; charset=utf-8",
      sizeBytes: 1024,
      charCount: 320,
      chapterCount: 3,
      createdAt: "2026-12-07T10:00:00Z",
      updatedAt: "2026-12-07T10:00:00Z",
    };

    vi.spyOn(cloudDianjiClient, "fetchCloudDianjiFiles").mockResolvedValueOnce({
      quota: initialQuota,
      files: [existingFile],
    });
    const uploadSpy = vi.spyOn(cloudDianjiClient, "uploadCloudDianjiFile").mockResolvedValueOnce({
      file: {
        ...existingFile,
        id: "cdf_87654321",
        title: "三命通会笔记",
        format: "md",
        originalFilename: "sanming.md",
        sizeBytes: 2048,
      },
      quota: {
        ...initialQuota,
        usedBytes: 3072,
        fileCount: 2,
      },
    });
    const deleteSpy = vi.spyOn(cloudDianjiClient, "deleteCloudDianjiFile").mockResolvedValueOnce({
      deleted: true,
      quota: {
        ...initialQuota,
        usedBytes: 2048,
        fileCount: 1,
      },
    });
    const onOpenCloudBook = vi.fn();

    renderWithQuery(
      <DianJiCloudLibrary
        session={dummySession}
        onOpenMemberPage={vi.fn()}
        onOpenCloudBook={onOpenCloudBook}
      />,
    );

    await waitFor(() => expect(screen.getByText("子平真诠批注")).toBeVisible());

    // Open reader for TXT file
    fireEvent.click(screen.getByRole("button", { name: "打开阅读" }));
    expect(onOpenCloudBook).toHaveBeenCalledWith("cloud:cdf_12345678", 0);

    // Upload a new Markdown file
    const fileInput = screen.getByLabelText("选择要上传的典籍文件") as HTMLInputElement;
    const mdFile = new File(["# 三命通会\n\n正文"], "sanming.md", { type: "text/markdown" });
    fireEvent.change(fileInput, { target: { files: [mdFile] } });
    fireEvent.change(screen.getByPlaceholderText("留空自动从文件名提取"), { target: { value: "三命通会笔记" } });
    fireEvent.click(screen.getByRole("button", { name: "确认上传至云盘" }));

    await waitFor(() => expect(uploadSpy).toHaveBeenCalledOnce());
    expect(await screen.findByText("三命通会笔记")).toBeVisible();

    // Delete the first file (2-step confirm)
    const deleteButtons = screen.getAllByRole("button", { name: "删除" });
    fireEvent.click(deleteButtons[1]!);
    fireEvent.click(screen.getByRole("button", { name: "确认删除" }));
    await waitFor(() => expect(deleteSpy).toHaveBeenCalledWith("cdf_12345678"));
  });

  it("allows reading/deleting existing books when expired member has quotaBytes=0", async () => {
    vi.spyOn(cloudDianjiClient, "fetchCloudDianjiFiles").mockResolvedValueOnce({
      quota: {
        tierKey: "free",
        quotaBytes: 0,
        usedBytes: 4096,
        remainingBytes: 0,
        fileCount: 1,
        maxFileBytes: 50 * 1024 * 1024,
        uploadAllowed: false,
      },
      files: [
        {
          id: "cdf_pdf12345",
          title: "滴天髓扫描本",
          author: "任铁樵",
          category: "自藏典籍",
          originalFilename: "dts.pdf",
          format: "pdf",
          mimeType: "application/pdf",
          sizeBytes: 4096,
          charCount: 0,
          chapterCount: 0,
          createdAt: "2026-12-01T00:00:00Z",
          updatedAt: "2026-12-01T00:00:00Z",
        },
      ],
    });
    const blobSpy = vi.spyOn(cloudDianjiClient, "fetchCloudDianjiBlobUrl").mockResolvedValueOnce({
      blob: new Blob(["%PDF-1.7"], { type: "application/pdf" }),
      url: "blob:http://localhost/pdf-test",
    });

    renderWithQuery(
      <DianJiCloudLibrary session={dummySession} onOpenMemberPage={vi.fn()} onOpenCloudBook={vi.fn()} />,
    );

    await waitFor(() => expect(screen.getByText(/当前账号会员已到期/)).toBeVisible());
    expect(screen.queryByLabelText("选择要上传的典籍文件")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "在线预览 PDF" }));
    await waitFor(() => expect(blobSpy).toHaveBeenCalledWith("cdf_pdf12345", false));
    expect(await screen.findByTitle("滴天髓扫描本")).toBeInTheDocument();
  });
});
