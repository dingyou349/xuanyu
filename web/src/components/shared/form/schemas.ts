import * as v from "valibot";
import { parseCivilInputDate } from "../../../platform/calendar/civilCalendar";

export const MAX_DISPLAY_NAME_RUNES = 40;

const COMMON_WEAK_PASSWORDS = new Set([
  "12345678",
  "123456789",
  "1234567890",
  "87654321",
  "00000000",
  "11111111",
  "password",
  "qwertyui",
  "qwerty123",
  "abcdefgh",
]);

function hasControlChars(value: string): boolean {
  for (const ch of value) {
    const code = ch.codePointAt(0) ?? 0;
    if (code < 0x20 || (code >= 0x7f && code <= 0x9f)) return true;
  }
  return false;
}

function runeLength(value: string): number {
  return Array.from(value).length;
}

function isStrongPassword(password: string): boolean {
  const chars = [...password];
  const hasLetter = /\p{L}/u.test(password);
  const hasDigit = /\p{N}/u.test(password);
  const hasSymbol = /[^\p{L}\p{N}\s]/u.test(password);
  const classes = Number(hasLetter) + Number(hasDigit) + Number(hasSymbol);
  const repeated = chars.length > 0 && chars.every((ch) => ch === chars[0]);
  return Boolean(password.trim()) && classes >= 2 && !COMMON_WEAK_PASSWORDS.has(password.toLowerCase()) && !repeated;
}

function parseCoordinateDegrees(value: string, limit: number, allowDms: boolean, latitude: boolean): number | null {
  const text = value.trim().toLowerCase();
  if (!text) return null;
  if (allowDms) {
    const dms = /^(\d{1,3})([nsew])(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/.exec(text);
    if (dms) {
      const degree = Number(dms[1]);
      const minute = Number(dms[3]);
      const second = Number(dms[4] || 0);
      const magnitude = degree + minute / 60 + second / 3600;
      if (!(latitude ? /[ns]/ : /[ew]/).test(dms[2]) || minute >= 60 || second >= 60 || magnitude > limit) return null;
      return /[sw]/.test(dms[2]) ? -magnitude : magnitude;
    }
  }
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return null;
  const num = Number(text);
  return Number.isFinite(num) && Math.abs(num) <= limit ? num : null;
}

function isValidFlexibleUtcOffset(value: string): boolean {
  const text = value.trim();
  if (/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(text)) return Math.abs(Number(text)) < 24;
  const parts = /^[+-]?(\d{1,2}):(\d{1,2})$/.exec(text);
  return Boolean(parts && Number(parts[1]) < 24 && Number(parts[2]) < 60);
}

function isValidStrictUtcOffset(value: string): boolean {
  const parts = /^([+-])(\d{2}):(\d{2})$/.exec(value.trim());
  return Boolean(parts && Number(parts[2]) < 24 && Number(parts[3]) < 60);
}

function isValidCivilTime(value: string): boolean {
  const parts = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value.trim());
  if (!parts) return false;
  const h = Number(parts[1]);
  const m = Number(parts[2]);
  const s = parts[3] === undefined ? 0 : Number(parts[3]);
  return h >= 0 && h <= 23 && m >= 0 && m <= 59 && s >= 0 && s <= 59;
}

// ---------------------------------------------------------------------------
// Auth Schemas
// ---------------------------------------------------------------------------

export const emailSchema = v.pipe(
  v.string("请输入有效的邮箱地址。"),
  v.trim(),
  v.toLowerCase(),
  v.nonEmpty("请输入有效的邮箱地址。"),
  v.maxLength(254, "邮箱地址过长，请检查后重试。"),
  v.email("请输入有效的邮箱地址。"),
);

export const otpCodeSchema = v.pipe(
  v.string("请输入 6 位验证码。"),
  v.trim(),
  v.regex(/^[0-9]{6}$/, "请输入 6 位验证码。"),
);

export const emailOtpCodeSchema = v.pipe(
  v.string("请输入 6 位邮箱验证码。"),
  v.trim(),
  v.regex(/^[0-9]{6}$/, "请输入 6 位邮箱验证码。"),
);

export const smsOtpCodeSchema = v.pipe(
  v.string("请输入 6 位短信验证码。"),
  v.trim(),
  v.regex(/^[0-9]{6}$/, "请输入 6 位短信验证码。"),
);

export const cnPhoneSchema = v.pipe(
  v.string("请输入有效的 11 位中国大陆手机号。"),
  v.trim(),
  v.regex(/^1[3-9][0-9]{9}$/, "请输入有效的 11 位中国大陆手机号。"),
);

export const usernameSchema = v.pipe(
  v.string("请输入用户名。"),
  v.trim(),
  v.toLowerCase(),
  v.regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{2,23}$/, "用户名需为 3–24 位字母、数字、下划线或连字符，且以字母或数字开头。"),
);

export const displayNameSchema = v.pipe(
  v.string("请输入显示昵称。"),
  v.trim(),
  v.check(
    (value) => runeLength(value) >= 1 && runeLength(value) <= MAX_DISPLAY_NAME_RUNES,
    `昵称长度需在 1 至 ${MAX_DISPLAY_NAME_RUNES} 个字符之间。`,
  ),
  v.check((value) => !hasControlChars(value), "昵称不能包含控制字符。"),
);

export const newPasswordSchema = v.pipe(
  v.string("请输入密码。"),
  v.check((value) => [...value].length >= 8, "密码至少 8 位。"),
  v.check((value) => new TextEncoder().encode(value).length <= 72, "密码过长，请适当缩短后再试。"),
  v.check(isStrongPassword, "密码过于简单，请至少使用 8 位并包含字母与数字或符号中的两种。"),
);

export const displayNameFormSchema = v.object({
  displayName: displayNameSchema,
});

export const emailStepInputSchema = v.object({
  email: emailSchema,
});

export const emailStepVerifySchema = v.object({
  code: emailOtpCodeSchema,
});

export const smsStepInputSchema = v.object({
  phone: cnPhoneSchema,
});

export const smsStepVerifySchema = v.object({
  code: smsOtpCodeSchema,
});

export function createChangeEmailFormSchema(currentEmail: string, hasPassword: boolean) {
  const isBinding = !currentEmail;
  return v.pipe(
    v.object({
      password: v.string(),
      email: v.pipe(
        v.string(isBinding ? "请输入有效的邮箱地址。" : "请输入有效的新邮箱地址。"),
        v.trim(),
        v.toLowerCase(),
        v.nonEmpty(isBinding ? "请输入有效的邮箱地址。" : "请输入有效的新邮箱地址。"),
        v.maxLength(254, "邮箱地址过长，请检查后重试。"),
        v.email(isBinding ? "请输入有效的邮箱地址。" : "请输入有效的新邮箱地址。"),
      ),
      code: emailOtpCodeSchema,
    }),
    v.forward(
      v.check((input) => !currentEmail || input.email !== currentEmail.toLowerCase(), "新邮箱不能与当前绑定邮箱相同。"),
      ["email"],
    ),
    v.forward(
      v.check((input) => !hasPassword || Boolean(input.password), "请先输入当前账号密码。"),
      ["password"],
    ),
  );
}

export function createChangePhoneFormSchema(requirePassword: boolean) {
  return v.pipe(
    v.object({
      password: v.string(),
      phone: cnPhoneSchema,
      code: smsOtpCodeSchema,
    }),
    v.forward(
      v.check((input) => !requirePassword || Boolean(input.password), "请先输入当前账号密码。"),
      ["password"],
    ),
  );
}

export function createUsernameFormSchema(currentUsername: string, needsPassword: boolean) {
  return v.pipe(
    v.object({
      username: usernameSchema,
      currentPassword: v.string(),
    }),
    v.forward(
      v.check(
        (input) => !currentUsername || input.username !== currentUsername.toLowerCase(),
        "新用户名不能与当前用户名相同。",
      ),
      ["username"],
    ),
    v.forward(
      v.check((input) => !needsPassword || Boolean(input.currentPassword), "请输入当前账号密码以确认修改。"),
      ["currentPassword"],
    ),
  );
}

export function createPasswordSecurityFormSchema(hasPassword: boolean) {
  return v.pipe(
    v.object({
      currentPassword: v.string(),
      code: v.string(),
      password: newPasswordSchema,
      confirmation: v.string(),
    }),
    v.forward(
      v.check((input) => !hasPassword || Boolean(input.currentPassword), "请输入当前账号密码。"),
      ["currentPassword"],
    ),
    v.forward(
      v.check((input) => hasPassword || /^[0-9]{6}$/.test(input.code.trim()), "请输入 6 位邮箱验证码。"),
      ["code"],
    ),
    v.forward(
      v.check((input) => input.password === input.confirmation, "两次输入的密码不一致。"),
      ["confirmation"],
    ),
    v.forward(
      v.check((input) => !hasPassword || input.currentPassword !== input.password, "新密码不能与当前密码相同。"),
      ["password"],
    ),
  );
}

// ---------------------------------------------------------------------------
// Civil Calendar, Coordinates & Chart / Birth Profile Schemas
// ---------------------------------------------------------------------------

/** Validates Gregorian/Julian civil dates including negative BCE years and rejects the 1582-10-05..14 Gregorian jump. */
export const civilDateSchema = v.pipe(
  v.string("请填写有效日期（如 1990-01-01，公元前加负号）。"),
  v.trim(),
  v.nonEmpty("请填写出生日期（如 1990-01-01）。"),
  v.check(
    (value) => parseCivilInputDate(value) !== null,
    "日期格式无效或该日期在历法中不存在（1582 年 10 月 5–14 日跳过）。",
  ),
);

export const civilTimeSchema = v.pipe(
  v.string("请填写出生时刻（如 14:30）。"),
  v.trim(),
  v.check(isValidCivilTime, "请填写有效时刻（如 14:30 或 14:30:00）。"),
);

export const utcOffsetSchema = v.pipe(
  v.string("请输入有效的时区偏移，例如 +08:00。"),
  v.trim(),
  v.check(isValidFlexibleUtcOffset, "请输入有效的时区偏移，例如 +08:00。"),
);

export const strictUtcOffsetSchema = v.pipe(
  v.string("时区格式应为 ±HH:MM（如 +08:00）"),
  v.trim(),
  v.check(isValidStrictUtcOffset, "时区格式应为 ±HH:MM（如 +08:00）"),
);

export const latitudeTextSchema = v.pipe(
  v.string("纬度须在 −90～90° 之间。"),
  v.trim(),
  v.check((value) => parseCoordinateDegrees(value, 90, false, true) !== null, "纬度须在 −90～90° 之间。"),
);

export const longitudeTextSchema = v.pipe(
  v.string("经度须在 −180～180° 之间。"),
  v.trim(),
  v.check((value) => parseCoordinateDegrees(value, 180, false, false) !== null, "经度须在 −180～180° 之间。"),
);

export const directionLatitudeSchema = v.pipe(
  v.string("请输入有效纬度（如 39.9 或 39n54）。"),
  v.trim(),
  v.check(
    (value) => parseCoordinateDegrees(value, 90, true, true) !== null,
    "纬度须在 −90～90° 之间（支持 39n54 格式）。",
  ),
);

export const directionLongitudeSchema = v.pipe(
  v.string("请输入有效经度（如 116.4 或 116e24）。"),
  v.trim(),
  v.check(
    (value) => parseCoordinateDegrees(value, 180, true, false) !== null,
    "经度须在 −180～180° 之间（支持 116e24 格式）。",
  ),
);

export const birthProfileSchema = v.object({
  date: civilDateSchema,
  time: civilTimeSchema,
  zone: strictUtcOffsetSchema,
  longitude: v.pipe(
    v.number("经度需在 -180° 至 180° 之间"),
    v.finite("经度需在 -180° 至 180° 之间"),
    v.minValue(-180, "经度需在 -180° 至 180° 之间"),
    v.maxValue(180, "经度需在 -180° 至 180° 之间"),
  ),
  latitude: v.pipe(
    v.number("纬度需在 -90° 至 90° 之间"),
    v.finite("纬度需在 -90° 至 90° 之间"),
    v.minValue(-90, "纬度需在 -90° 至 90° 之间"),
    v.maxValue(90, "纬度需在 -90° 至 90° 之间"),
  ),
});

export const directionRadixSchema = v.pipe(
  v.object({
    date: civilDateSchema,
    time: civilTimeSchema,
    zone: utcOffsetSchema,
    lon: directionLongitudeSchema,
    lat: directionLatitudeSchema,
    zodiacal: v.string(),
    ayanamsa: v.string(),
    ayanT0: v.string(),
    ayanDeg: v.string(),
  }),
  v.forward(
    v.check(
      (input) =>
        !(input.zodiacal === "1" && input.ayanamsa === "user") ||
        (input.ayanT0.trim() !== "" && Number.isFinite(Number(input.ayanT0))),
      "请输入有效的参考历元（儒略日）。",
    ),
    ["ayanT0"],
  ),
  v.forward(
    v.check(
      (input) =>
        !(input.zodiacal === "1" && input.ayanamsa === "user") ||
        (input.ayanDeg.trim() !== "" && Number.isFinite(Number(input.ayanDeg))),
      "请输入有效的基准岁差角（度）。",
    ),
    ["ayanDeg"],
  ),
);

export const techniqueManualCoordsSchema = v.object({
  latitude: latitudeTextSchema,
  longitude: longitudeTextSchema,
  zone: utcOffsetSchema,
});

// ---------------------------------------------------------------------------
// Community Schemas
// ---------------------------------------------------------------------------

export const communityPostSchema = v.pipe(
  v.object({
    postType: v.picklist(["case_study", "blind_test", "qa_help", "daily_resonance"]),
    technique: v.picklist(["astrology", "ziwei", "bazi", "qimen", "liuyao", "tarot", "general"]),
    title: v.pipe(
      v.string("请填写至少 2 个字的帖子标题"),
      v.trim(),
      v.minLength(2, "请填写至少 2 个字的帖子标题"),
      v.maxLength(120, "标题最多 120 个字"),
    ),
    body: v.pipe(
      v.string("请写下至少 4 个字的盘面背景或研习问题"),
      v.trim(),
      v.minLength(4, "请写下至少 4 个字的盘面背景或研习问题"),
    ),
    highlightsInput: v.string(),
    blindAnswer: v.string(),
    privacyMasked: v.boolean(),
    inviteAi: v.boolean(),
  }),
  v.forward(
    v.check(
      (input) => input.postType !== "blind_test" || input.blindAnswer.trim().length > 0,
      "盲测挑战需要填写隐藏答案（仅在你主动点击揭晓后公开）",
    ),
    ["blindAnswer"],
  ),
);
