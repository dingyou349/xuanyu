import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { setSession } from "../src/api";
import { AccountAvatar } from "../src/auth/AccountAvatar";
import { ProfileIdentity } from "../src/pages/profile/ProfileIdentity";
import { getActiveProfile } from "../src/profile/profileManager";
import type { Session } from "../src/types";

const github = "https://avatars.githubusercontent.com/u/123?v=4";
const google = "https://lh3.googleusercontent.com/a/synthetic";
const discord = "https://cdn.discordapp.com/avatars/123456789012345678/0123456789abcdef0123456789abcdef.png?size=128";
const jpeg = "data:image/jpeg;base64,/9j/2Q==";
const account = (id: string, displayName = id): Session => ({
  user: { id, email: `${id}@example.test`, displayName, role: "USER", status: "ACTIVE" },
  accessToken: `access-${id}`,
  refreshToken: `refresh-${id}`,
  expiresIn: 900,
});
const identity = (session: Session | null) =>
  <ProfileIdentity session={session} activeProfile={getActiveProfile()} busy={false} onLogin={vi.fn()} onLogout={vi.fn()} />;

function avatarFetch(handler: (init: RequestInit) => Response | Promise<Response>) {
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => String(url).endsWith("/api/v1/me/avatar?discordAvatar=1&qqAvatar=1&linuxdoAvatar=1")
    ? handler(init)
    : new Response(null, { status: 404 }));
}

function openEditor() {
  const trigger = screen.getByRole("button", { name: "更改头像" });
  trigger.focus();
  fireEvent.click(trigger);
  return { trigger, dialog: within(screen.getByRole("dialog", { name: "更改头像" })) };
}

function decodedImage(width = 600, height = 400, decode = vi.fn().mockResolvedValue(undefined)) {
  const image = document.createElement("img");
  Object.defineProperties(image, {
    decode: { value: decode },
    naturalWidth: { value: width },
    naturalHeight: { value: height },
  });
  return image;
}

function mockImageEncoding(first = decodedImage(), second = first) {
  let imageCount = 0;
  vi.stubGlobal("Image", function () { return imageCount++ === 0 ? first : second; });
  vi.stubGlobal("URL", class extends URL {
    static createObjectURL = vi.fn().mockReturnValue("blob:avatar-test");
    static revokeObjectURL = vi.fn();
  });
  const drawImage = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ fillRect: vi.fn(), drawImage } as unknown as CanvasRenderingContext2D);
  const encode = vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockImplementation(function (this: HTMLCanvasElement, mime) {
    expect([this.width, this.height, mime]).toEqual([192, 192, "image/jpeg"]);
    return jpeg;
  });
  return { drawImage, encode };
}

const photo = () => new File([Uint8Array.of(0xff, 0xd8, 0xff, 0xd9)], "photo.jpg", { type: "image/jpeg" });

afterEach(() => {
  setSession(null);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("allows an account using the fallback to explicitly keep its default avatar before linking", async () => {
  const session = account("pin-default");
  setSession(session);
  const writes: unknown[] = [];
  avatarFetch((init) => {
    if (init.method === "PATCH") writes.push(JSON.parse(String(init.body)));
    return Response.json({ source: "default", url: null, provider: null });
  });
  render(identity(session));
  const { dialog } = openEditor();
  await dialog.findByText("当前头像 · 默认头像");
  fireEvent.click(dialog.getByRole("button", { name: "使用默认头像" }));
  const save = dialog.getByRole("button", { name: "保存头像" });
  expect(save).toBeEnabled();
  fireEvent.click(save);
  await screen.findByText("头像已更新");
  expect(writes).toEqual([{ source: "default" }]);
});

it.each([
  ["github", github, "GitHub"],
  ["discord", discord, "Discord"],
])("shows the %s OAuth avatar and falls back to initials when its image fails", async (provider, url, label) => {
  const session = account("OAuthUser");
  setSession(session);
  const reads: RequestInit[] = [];
  avatarFetch((init) => {
    reads.push(init);
    return Response.json({ source: provider, url, provider });
  });
  const { container } = render(<StrictMode>
    <div id="header-avatar"><AccountAvatar userId={session.user.id} name={session.user.displayName} /></div>
    {identity(session)}
  </StrictMode>);
  const { trigger, dialog } = openEditor();
  await dialog.findByText(`当前头像 · ${label}`);
  const picture = trigger.querySelector("img");
  expect(picture).toHaveAttribute("src", url);
  expect(container.querySelector("#header-avatar img")).toHaveAttribute("src", url);
  expect(picture).toHaveAttribute("referrerpolicy", "no-referrer");
  if (!picture) throw new Error("头像未加载");
  fireEvent.load(picture);
  expect(within(trigger).queryByText("O")).not.toBeInTheDocument();
  fireEvent.error(picture);
  expect(within(trigger).getByText("O")).toBeVisible();
  expect(reads).toHaveLength(1);
  expect(new Headers(reads[0].headers).get("Authorization")).toBe(`Bearer ${session.accessToken}`);
  expect(reads[0]).toMatchObject({ cache: "no-store", credentials: "omit" });
});

it.each(["modern", "legacy"])("previews and cancels a centered upload with the %s abort API", async (signalMode) => {
  if (signalMode === "legacy") {
    vi.stubGlobal("AbortController", class extends AbortController {
      constructor() {
        super();
        Object.defineProperty(this.signal, "throwIfAborted", { value: undefined });
      }
    });
  }
  const session = account("upload", "本地上传");
  setSession(session);
  const writes: unknown[] = [];
  avatarFetch((init) => {
    if (init.method === "PATCH") {
      writes.push(JSON.parse(String(init.body)));
      return Response.json({ source: "custom", url: jpeg, provider: null });
    }
    return Response.json({ source: "default", url: null, provider: null });
  });
  const image = decodedImage();
  const { drawImage } = mockImageEncoding(image);
  const { container } = render(<>
    <div id="header-avatar"><AccountAvatar userId={session.user.id} name={session.user.displayName} /></div>
    {identity(session)}
  </>);
  const { trigger, dialog } = openEditor();
  await dialog.findByText("当前头像 · 默认头像");
  const file = photo();
  fireEvent.change(dialog.getByLabelText("头像图片"), { target: { files: [file] } });
  await dialog.findByText("预览 · 自定义头像");
  expect(drawImage).toHaveBeenCalledWith(image, 100, 0, 400, 400, 0, 0, 192, 192);
  expect(writes).toEqual([]);
  expect(trigger.querySelector("img")).toBeNull();
  expect(container.querySelector("#header-avatar img")).toBeNull();
  fireEvent.click(dialog.getByRole("button", { name: "取消" }));
  expect(trigger).toHaveFocus();

  const reopened = openEditor().dialog;
  await reopened.findByText("当前头像 · 默认头像");
  expect(reopened.queryByRole("button", { name: /恢复.*头像/ })).not.toBeInTheDocument();
  fireEvent.change(reopened.getByLabelText("头像图片"), { target: { files: [file] } });
  await reopened.findByText("预览 · 自定义头像");
  fireEvent.click(reopened.getByRole("button", { name: "保存头像" }));
  await waitFor(() => expect(trigger.querySelector("img")).toHaveAttribute("src", jpeg));
  expect(writes).toEqual([{ source: "custom", image: jpeg }]);
  expect(container.querySelector("#header-avatar img")).toHaveAttribute("src", jpeg);
  expect(screen.queryByRole("dialog", { name: "更改头像" })).not.toBeInTheDocument();
  expect(trigger).toHaveFocus();
});

it("keeps the latest decoded preview and reports unsupported image files", async () => {
  const session = account("photos");
  setSession(session);
  avatarFetch(() => Response.json({ source: "default", url: null, provider: null }));
  let deliverFirst!: () => void;
  const firstDecode = vi.fn(() => new Promise<void>(resolve => { deliverFirst = resolve; }));
  const first = decodedImage(640, 480, firstDecode);
  const latest = decodedImage(480, 640);
  const { drawImage, encode } = mockImageEncoding(first, latest);
  encode.mockReturnValueOnce(`data:image/jpeg;base64,${"A".repeat(65540)}`);
  render(identity(session));
  const { dialog } = openEditor();
  await dialog.findByText("当前头像 · 默认头像");
  const choose = dialog.getByLabelText("头像图片");
  fireEvent.change(choose, { target: { files: [photo()] } });
  await waitFor(() => expect(firstDecode).toHaveBeenCalledTimes(1));
  const png = new File([Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10)], "latest.png", { type: "image/png" });
  fireEvent.change(choose, { target: { files: [png] } });
  await dialog.findByText("预览 · 自定义头像");
  await act(async () => deliverFirst());
  expect(drawImage).toHaveBeenCalledExactlyOnceWith(latest, 0, 80, 480, 480, 0, 0, 192, 192);
  expect(encode).toHaveBeenCalledTimes(2);
  expect(dialog.getByRole("button", { name: "保存头像" })).toBeEnabled();
  const unsupported = new File(["<svg />"], "invalid.jpg", { type: "image/jpeg" });
  fireEvent.change(choose, { target: { files: [unsupported] } });
  expect(await dialog.findByRole("alert")).toHaveTextContent("请选择 JPEG、PNG 或 WebP 图片");
  expect(dialog.getByText("预览 · 自定义头像")).toBeVisible();
});

it("keeps a failed save open so that the same preview can be retried", async () => {
  const session = account("retry");
  setSession(session);
  let writeCount = 0;
  avatarFetch((init) => {
    if (init.method !== "PATCH") return Response.json({ source: "github", url: github, provider: "github" });
    return ++writeCount === 1
      ? new Response(null, { status: 503 })
      : Response.json({ source: "default", url: null, provider: "github" });
  });
  render(identity(session));
  const { dialog, trigger } = openEditor();
  await dialog.findByText("当前头像 · GitHub");
  fireEvent.click(dialog.getByRole("button", { name: "使用默认头像" }));
  fireEvent.click(dialog.getByRole("button", { name: "保存头像" }));
  expect(await dialog.findByRole("alert")).toHaveTextContent("头像保存失败，请重试");
  expect(dialog.getByText("预览 · 默认头像")).toBeVisible();
  expect(trigger.querySelector("img")).toHaveAttribute("src", github);
  fireEvent.click(dialog.getByRole("button", { name: "保存头像" }));
  await waitFor(() => expect(trigger.querySelector("img")).toBeNull());
});

it("switches to the default and restores the linked provider with explicit saves", async () => {
  const session = account("avatar");
  setSession(session);
  const writes: unknown[] = [];
  avatarFetch((init) => {
    if (init.method !== "PATCH") return Response.json({ source: "google", url: google, provider: "google" });
    const body = JSON.parse(String(init.body));
    writes.push(body);
    return Response.json(body.source === "default"
      ? { source: "default", url: null, provider: "google" }
      : { source: "google", url: google, provider: "google" });
  });
  render(identity(session));
  const { dialog, trigger } = openEditor();
  await dialog.findByText("当前头像 · Google");
  fireEvent.click(dialog.getByRole("button", { name: "使用默认头像" }));
  expect(trigger.querySelector("img")).toHaveAttribute("src", google);
  expect(writes).toEqual([]);
  fireEvent.click(dialog.getByRole("button", { name: "保存头像" }));
  await waitFor(() => expect(trigger.querySelector("img")).toBeNull());
  const reopened = openEditor().dialog;
  fireEvent.click(reopened.getByRole("button", { name: "恢复 Google 头像" }));
  expect(reopened.getByText(/保存后显示 Google 头像/)).toBeVisible();
  fireEvent.click(reopened.getByRole("button", { name: "保存头像" }));
  await waitFor(() => expect(trigger.querySelector("img")).toHaveAttribute("src", google));
  expect(writes).toEqual([{ source: "default" }, { source: "provider" }]);
});

it.each([404, 503])("shows a guest fallback without a request and keeps the default when avatar storage returns %i", async (status) => {
  const session = account("Legacy");
  const requests: RequestInit[] = [];
  avatarFetch((init) => {
    requests.push(init);
    return status === 503
      ? Response.json({ code: "AVATAR_STORAGE_UNAVAILABLE" }, { status })
      : new Response(null, { status });
  });
  const view = render(identity(null));
  expect(screen.queryByRole("button", { name: "更改头像" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: /登录使用云/ })).toBeEnabled();
  expect(requests).toEqual([]);
  act(() => { setSession(session); view.rerender(identity(session)); });
  const { trigger, dialog } = openEditor();
  expect(await dialog.findByRole("alert")).toHaveTextContent("当前服务暂不支持编辑头像");
  expect(dialog.getByRole("button", { name: "保存头像" })).toBeDisabled();
  expect(trigger.querySelector("img")).toBeNull();
  expect(requests).toHaveLength(1);
});

it("closes the editor on an account switch and ignores a late lookup for the old account", async () => {
  const first = account("First");
  const next = account("Next");
  setSession(first);
  let deliverFirst!: (response: Response) => void;
  let firstSignal: AbortSignal | null | undefined;
  avatarFetch((init) => {
    if (new Headers(init.headers).get("Authorization") === `Bearer ${first.accessToken}`) {
      firstSignal = init.signal;
      return new Promise(resolve => { deliverFirst = resolve; });
    }
    return Response.json({ source: "google", url: google, provider: "google" });
  });
  const view = render(identity(first));
  openEditor();
  await waitFor(() => expect(firstSignal?.aborted).toBe(false));
  await act(async () => { setSession(next); view.rerender(identity(next)); });
  await act(async () => deliverFirst(Response.json({ source: "github", url: github, provider: "github" })));
  expect(firstSignal?.aborted).toBe(true);
  expect(screen.queryByRole("dialog", { name: "更改头像" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "更改头像" }).querySelector("img")).toHaveAttribute("src", google);
});

it("aborts a pending save at logout and never shows its picture in the next session", async () => {
  const first = account("saving-from");
  const next = account("signing-back-in");
  setSession(first);
  let deliverSave!: (response: Response) => void;
  let saveSignal: AbortSignal | null | undefined;
  avatarFetch((init) => {
    if (init.method === "PATCH") {
      saveSignal = init.signal;
      return new Promise<Response>(resolve => { deliverSave = resolve; });
    }
    return new Headers(init.headers).get("Authorization") === `Bearer ${first.accessToken}`
      ? Response.json({ source: "default", url: null, provider: "github" })
      : Response.json({ source: "default", url: null, provider: null });
  });
  const view = render(identity(first));
  const { dialog } = openEditor();
  fireEvent.click(await dialog.findByRole("button", { name: "恢复 GitHub 头像" }));
  fireEvent.click(dialog.getByRole("button", { name: "保存头像" }));
  expect(dialog.getByRole("button", { name: "正在保存…" })).toBeDisabled();
  await act(async () => { setSession(null); view.rerender(identity(null)); });
  expect(saveSignal?.aborted).toBe(true);
  expect(screen.queryByRole("dialog", { name: "更改头像" })).not.toBeInTheDocument();

  await act(async () => { setSession(next); view.rerender(identity(next)); });
  await act(async () => deliverSave(Response.json({ source: "github", url: github, provider: "github" })));
  expect(screen.getByRole("button", { name: "更改头像" }).querySelector("img")).toBeNull();
});
