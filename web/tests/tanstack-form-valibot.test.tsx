import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createRef, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { DisplayNameDialog } from "../src/auth/DisplayNameDialog";
import { SmsLoginForm } from "../src/auth/SmsLoginForm";
import {
  birthProfileSchema,
  civilDateSchema,
  cnPhoneSchema,
  communityPostSchema,
  directionRadixSchema,
  displayNameSchema,
  emailOtpCodeSchema,
  emailSchema,
  newPasswordSchema,
  usernameSchema,
} from "../src/components/shared/form/schemas";
import { validateWithSchema } from "../src/components/shared/form/xuanyuForm";
import { DirectionRadixModal } from "../src/direction/DirectionRadixModal";
import { CommunityComposerDialog } from "../src/pages/community/CommunityComposerDialog";
import * as accountSessionsApi from "../src/auth/accountSessionsApi";
import * as communityApi from "../src/pages/community/communityApi";

function withQueryClient(ui: ReactNode) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return <QueryClientProvider client={client}>{ui}</QueryClientProvider>;
}

describe("Valibot Standard Schemas", () => {
  it("validates Gregorian, Julian BCE dates and rejects 1582 Gregorian gap dates", () => {
    expect(validateWithSchema(civilDateSchema, "1990-01-01").ok).toBe(true);
    expect(validateWithSchema(civilDateSchema, "-0044-03-15").ok).toBe(true);
    expect(validateWithSchema(civilDateSchema, "1582-10-04").ok).toBe(true);
    expect(validateWithSchema(civilDateSchema, "1582-10-15").ok).toBe(true);
    // 1582-10-05..14 never existed in Gregorian civil calendar
    expect(validateWithSchema(civilDateSchema, "1582-10-10").ok).toBe(false);
    expect(validateWithSchema(civilDateSchema, "2023-02-29").ok).toBe(false);
  });

  it("validates auth, password strength, phone, username, and display name rules", () => {
    expect(validateWithSchema(emailSchema, "  User@Example.COM ").ok).toBe(true);
    expect(validateWithSchema(emailSchema, "not-an-email").ok).toBe(false);
    expect(validateWithSchema(cnPhoneSchema, "13800138000").ok).toBe(true);
    expect(validateWithSchema(cnPhoneSchema, "12345").ok).toBe(false);
    expect(validateWithSchema(emailOtpCodeSchema, "654321").ok).toBe(true);
    expect(validateWithSchema(emailOtpCodeSchema, "12a456").ok).toBe(false);
    expect(validateWithSchema(usernameSchema, "xuanyu_01").ok).toBe(true);
    expect(validateWithSchema(usernameSchema, "_bad").ok).toBe(false);
    expect(validateWithSchema(displayNameSchema, "观星者").ok).toBe(true);
    expect(validateWithSchema(displayNameSchema, "bad\u0007name").ok).toBe(false);
    expect(validateWithSchema(newPasswordSchema, "Abc12345").ok).toBe(true);
    expect(validateWithSchema(newPasswordSchema, "12345678").ok).toBe(false);
    expect(validateWithSchema(newPasswordSchema, "short1").ok).toBe(false);
  });

  it("validates birth profiles, DMS direction coordinates, and conditional blind-test answers", () => {
    expect(
      validateWithSchema(birthProfileSchema, {
        date: "1995-03-15",
        time: "14:20:00",
        zone: "+08:00",
        longitude: 116.41,
        latitude: 39.92,
      }).ok,
    ).toBe(true);

    expect(
      validateWithSchema(directionRadixSchema, {
        date: "-0044-03-15",
        time: "12:00:00",
        zone: "+01:00",
        lon: "12e30",
        lat: "41n54",
        zodiacal: "1",
        ayanamsa: "user",
        ayanT0: "",
        ayanDeg: "23.85",
      }).ok,
    ).toBe(false);

    expect(
      validateWithSchema(communityPostSchema, {
        postType: "blind_test",
        technique: "astrology",
        title: "土星回归盲测",
        body: "请根据星盘判断这一年的核心变动方向。",
        highlightsInput: "",
        blindAnswer: "",
        privacyMasked: true,
        inviteAi: true,
      }).ok,
    ).toBe(false);
  });
});

describe("TanStack Form v1 + Valibot UI Forms", () => {
  it("validates DisplayNameDialog via Valibot, marks aria-invalid, and saves on valid input", async () => {
    const updateSpy = vi.spyOn(accountSessionsApi, "updateAccountDisplayName").mockResolvedValue({
      id: "u-1",
      email: "star@xuanyu.app",
      role: "USER",
      status: "ACTIVE",
      displayName: "北辰星客",
    });
    const onCompleted = vi.fn();

    render(withQueryClient(<DisplayNameDialog currentName="旧昵称" onClose={vi.fn()} onCompleted={onCompleted} />));

    const input = screen.getByPlaceholderText("请输入显示昵称") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "   " } });
    fireEvent.click(screen.getByRole("button", { name: "保存昵称" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("昵称长度需在 1 至 40 个字符之间");
    });
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(updateSpy).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: "北辰星客" } });
    fireEvent.click(screen.getByRole("button", { name: "保存昵称" }));

    await waitFor(() => {
      expect(onCompleted).toHaveBeenCalledWith("北辰星客");
    });
    updateSpy.mockRestore();
  });

  it("enforces conditional blind-test answer in CommunityComposerDialog and creates post", async () => {
    const createSpy = vi.spyOn(communityApi, "createCommunityPost").mockResolvedValue({
      id: "post-new-1",
      authorName: "玄语研习者",
      isOfficialSeed: false,
      postType: "blind_test",
      techniqueKind: "astrology",
      title: "土星回归盲测案例",
      body: "上升白羊，十宫群星摩羯，欢迎分析流年转折。",
      privacyMode: "masked",
      hasBlindAnswer: true,
      outcomeStatus: "open",
      createdAt: "2026-12-18T00:00:00Z",
      updatedAt: "2026-12-18T00:00:00Z",
      resonanceCount: 0,
      replyCount: 0,
      viewerReacted: false,
      viewerBookmarked: false,
    });
    const onCreated = vi.fn();

    render(
      withQueryClient(
        <CommunityComposerDialog
          open
          session={null}
          defaultPostType="blind_test"
          onClose={vi.fn()}
          onCreated={onCreated}
        />,
      ),
    );

    const titleInput = screen.getByPlaceholderText(/土星回归当年/) as HTMLInputElement;
    const bodyInput = screen.getByPlaceholderText(/介绍盘面核心格局/) as HTMLTextAreaElement;
    fireEvent.change(titleInput, { target: { value: "土星回归盲测案例" } });
    fireEvent.change(bodyInput, { target: { value: "上升白羊，十宫群星摩羯，欢迎分析流年转折。" } });
    fireEvent.click(screen.getByRole("button", { name: "确认发布" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("盲测挑战需要填写隐藏答案");
    });
    expect(createSpy).not.toHaveBeenCalled();

    const blindInput = screen.getByPlaceholderText(/填写盲测隐藏答案/);
    fireEvent.change(blindInput, { target: { value: "当年完成跨城转行并组建新团队" } });
    fireEvent.click(screen.getByRole("button", { name: "确认发布" }));

    await waitFor(() => {
      expect(onCreated).toHaveBeenCalledWith(expect.objectContaining({ id: "post-new-1" }));
    });
    createSpy.mockRestore();
  });

  it("blocks invalid 1582 jump date in DirectionRadixModal before calling onSave", () => {
    const onSave = vi.fn();
    const dialogRef = createRef<HTMLDivElement>();
    const { rerender } = render(
      <DirectionRadixModal
        open
        compactViewport={false}
        rebuildingRadix={false}
        radixDialogRef={dialogRef}
        radixDate="1582-10-10"
        setRadixDate={vi.fn()}
        manualRadixDate
        setManualRadixDate={vi.fn()}
        radixNativeDateSupported={() => true}
        radixTime="12:00:00"
        setRadixTime={vi.fn()}
        radixZone="+08:00"
        setRadixZone={vi.fn()}
        radixLat="39n54"
        setRadixLat={vi.fn()}
        radixLon="116e24"
        setRadixLon={vi.fn()}
        radixCityName="北京"
        setRadixCityName={vi.fn()}
        radixHsys="1"
        setRadixHsys={vi.fn()}
        radixZodiacal="0"
        setRadixZodiacal={vi.fn()}
        radixAyanamsa="lahiri"
        setRadixAyanamsa={vi.fn()}
        radixAyanT0=""
        setRadixAyanT0={vi.fn()}
        radixAyanDeg=""
        setRadixAyanDeg={vi.fn()}
        errorText=""
        onClose={vi.fn()}
        onSave={onSave}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "重排并保存基准盘" }));
    expect(screen.getByRole("alert")).toHaveTextContent("1582");
    expect(onSave).not.toHaveBeenCalled();

    rerender(
      <DirectionRadixModal
        open
        compactViewport={false}
        rebuildingRadix={false}
        radixDialogRef={dialogRef}
        radixDate="-0044-03-15"
        setRadixDate={vi.fn()}
        manualRadixDate
        setManualRadixDate={vi.fn()}
        radixNativeDateSupported={() => true}
        radixTime="12:00:00"
        setRadixTime={vi.fn()}
        radixZone="+01:00"
        setRadixZone={vi.fn()}
        radixLat="41n54"
        setRadixLat={vi.fn()}
        radixLon="12e30"
        setRadixLon={vi.fn()}
        radixCityName="罗马"
        setRadixCityName={vi.fn()}
        radixHsys="1"
        setRadixHsys={vi.fn()}
        radixZodiacal="0"
        setRadixZodiacal={vi.fn()}
        radixAyanamsa="lahiri"
        setRadixAyanamsa={vi.fn()}
        radixAyanT0=""
        setRadixAyanT0={vi.fn()}
        radixAyanDeg=""
        setRadixAyanDeg={vi.fn()}
        errorText=""
        onClose={vi.fn()}
        onSave={onSave}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "重排并保存基准盘" }));
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it("validates Chinese mobile number via Valibot in SmsLoginForm", async () => {
    render(
      <SmsLoginForm
        generation={1}
        disabled={false}
        rememberDevice
        onToggleRememberDevice={vi.fn()}
        onAuthenticated={vi.fn()}
      />,
    );

    const phoneInput = screen.getByPlaceholderText("请输入 11 位中国大陆手机号");
    fireEvent.change(phoneInput, { target: { value: "12345" } });
    fireEvent.click(screen.getByRole("button", { name: "获取验证码" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("请输入有效的 11 位中国大陆手机号");
    });
    expect(phoneInput).toHaveAttribute("aria-invalid", "true");
  });
});
