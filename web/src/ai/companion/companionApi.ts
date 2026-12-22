import { apiV2, getSession, getSessionGeneration, isSessionCurrent } from "../../api";
import { cloudAccountEnabled, cloudArchivesEnabled } from "../../cloudCapabilities";
import { savePersonalStyle } from "../personalStyle";

export interface PersonaPreset {
  id: string;
  name: string;
  schoolTag: string;
  summary: string;
  systemPrompt: string;
  voiceSku: string;
}

export interface PersonaSlot {
  id: string;
  name: string;
  schoolTag: string;
  systemPrompt: string;
  voiceSku: string;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface PersonasPayload {
  activeTier: string;
  maxSlots: number;
  presets: PersonaPreset[];
  slots: PersonaSlot[];
}

export interface CloudDriveSnippet {
  fileId: string;
  bookTitle: string;
  author: string;
  chapterIndex: number;
  chapterTitle: string;
  snippet: string;
  score: number;
}

export interface CloudDriveSearchResult {
  query: string;
  scannedBooks: number;
  items: CloudDriveSnippet[];
}

export interface DailyBriefingSection {
  key: string;
  label: string;
  content: string;
}

export interface DailyBriefingPayload {
  date: string;
  profileSig: string;
  title: string;
  summaryText: string;
  sections: DailyBriefingSection[];
}

const LOCAL_PERSONAS_KEY_PREFIX = "xuanyu.companion.personas.v2.";
const ACTIVE_PERSONA_KEY_PREFIX = "xuanyu.companion.activePersona.v2.";
const LEGACY_LOCAL_PERSONAS_KEY = "xuanyu.companion.personas.v1";
const LEGACY_ACTIVE_PERSONA_KEY = "xuanyu.companion.activePersona.v1";

function personaScopeSuffix(ownerOverride?: string | null): string {
  const owner = ownerOverride !== undefined ? (ownerOverride || "").trim() : (getSession()?.user?.id || "").trim();
  return owner ? `account.${encodeURIComponent(owner)}` : "anonymous";
}

function localPersonasKey(ownerOverride?: string | null): string {
  return `${LOCAL_PERSONAS_KEY_PREFIX}${personaScopeSuffix(ownerOverride)}`;
}

function activePersonaKey(ownerOverride?: string | null): string {
  return `${ACTIVE_PERSONA_KEY_PREFIX}${personaScopeSuffix(ownerOverride)}`;
}

export const BUILTIN_PERSONA_PRESETS: PersonaPreset[] = [
  {
    id: "preset-classical-scholar",
    name: "子平经注导师",
    schoolTag: "古籍校勘 · 克制严谨",
    summary: "先定格局与喜忌，重经典条文依据，措辞克制清晰。",
    systemPrompt:
      "请以古典命理学者口径解盘：先交代原局五行强弱与月令纲领，再结合大运流年分条推演，援引《子平真诠》《滴天髓》等常见法则时标明出处，语言克制、客观、不夸大吉凶。",
    voiceSku: "voice-classical-scholar",
  },
  {
    id: "preset-warm-companion",
    name: "温润陪伴型星象师",
    schoolTag: "心理占星 · 温柔共情",
    summary: "侧重情绪觉察、成长视角与可执行小步建议。",
    systemPrompt:
      "请以温和、共情且有建设性的心理占星师口径沟通：先接住提问者当下的真实处境，把盘面结构转化为性格优势与觉察提醒，每段结尾给出 1–2 条温和可落地的行动建议，避免宿命论恐吓。",
    voiceSku: "voice-warm-counselor",
  },
  {
    id: "preset-modern-strategist",
    name: "现代策士型研判",
    schoolTag: "奇门择时 · 决策直给",
    summary: "结论先行，直接拆分利弊窗口与时间节点。",
    systemPrompt:
      "请以现代商业与时间策略顾问的口径研判：第一句先给明确结论与风险等级，随后按「核心依据 / 顺势窗口 / 避坑边界」三段输出，简洁利落、逻辑紧凑。",
    voiceSku: "voice-standard-clear",
  },
  {
    id: "preset-ziwei-mentor",
    name: "三合四化研习导师",
    schoolTag: "紫微斗数 · 宫位脉络",
    summary: "善用三方四正与飞星四化，边解盘边讲清原理。",
    systemPrompt:
      "请以紫微斗数研习导师口径解盘：先点出命身主星与三方四正结构，再顺着生年四化与大限流年四化讲清因果脉络，把专业术语顺手翻译成通俗生活场景，方便学习对照。",
    voiceSku: "voice-classical-scholar",
  },
];

export const CURATED_CLASSICAL_EXCERPTS: CloudDriveSnippet[] = [
  {
    fileId: "classic_ziping_1",
    bookTitle: "《子平真诠》精选注",
    author: "沈孝瞻",
    chapterIndex: 0,
    chapterTitle: "论用神",
    snippet: "八字用神，专求月令，以日干配月令地支，而生克不同，格局分焉。财官印食，此用神之善而顺用之者也；煞伤劫刃，用神之不善而逆用之者也。",
    score: 9.5,
  },
  {
    fileId: "classic_ditiansui_1",
    bookTitle: "《滴天髓阐微》精选注",
    author: "任铁樵",
    chapterIndex: 0,
    chapterTitle: "论天干 · 甲木",
    snippet: "甲木参天，脱胎要火。春不容金，秋不容土。火炽乘龙，水宕骑虎。地润天和，植立千古。",
    score: 9.2,
  },
  {
    fileId: "classic_ziwei_1",
    bookTitle: "《紫微斗数全书》精选注",
    author: "古籍校注",
    chapterIndex: 0,
    chapterTitle: "诸星问答 · 紫微七杀",
    snippet: "紫微为帝座，七杀为将星，同度于巳亥宫，化杀为权，主果断有魄力，喜逢禄存与左右辅弼相扶。",
    score: 8.9,
  },
  {
    fileId: "classic_astro_1",
    bookTitle: "《古典占星宫位札记》",
    author: "星历编译",
    chapterIndex: 0,
    chapterTitle: "第九宫与第十宫",
    snippet: "第九宫象征远见、哲学与高等学识，第十宫为中天事业与公众声望；若两宫主星互容或吉相，多见思想成果转化为社会建树。",
    score: 8.6,
  },
];

function readLocalSlots(ownerOverride?: string | null): PersonaSlot[] {
  try {
    const key = localPersonasKey(ownerOverride);
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as PersonaSlot[]) : [];
    }
    if (key.endsWith(".anonymous")) {
      const legacy = localStorage.getItem(LEGACY_LOCAL_PERSONAS_KEY);
      if (legacy) {
        const parsed = JSON.parse(legacy);
        return Array.isArray(parsed) ? (parsed as PersonaSlot[]) : [];
      }
    }
    return [];
  } catch {
    return [];
  }
}

function writeLocalSlots(slots: PersonaSlot[], ownerOverride?: string | null): void {
  try {
    const key = localPersonasKey(ownerOverride);
    localStorage.setItem(key, JSON.stringify(slots));
    if (key.endsWith(".anonymous")) {
      localStorage.removeItem(LEGACY_LOCAL_PERSONAS_KEY);
    }
  } catch {
    /* ignore storage limits */
  }
}

export function loadActivePersonaMeta(ownerOverride?: string | null): { id: string; name: string } | null {
  try {
    const key = activePersonaKey(ownerOverride);
    const raw =
      localStorage.getItem(key) ??
      (key.endsWith(".anonymous") ? localStorage.getItem(LEGACY_ACTIVE_PERSONA_KEY) : null);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.id === "string" && typeof parsed.name === "string") {
      return { id: parsed.id, name: parsed.name };
    }
  } catch {
    /* ignore */
  }
  return null;
}

export function applyActivePersona(id: string, name: string, systemPrompt: string): void {
  try {
    localStorage.setItem(activePersonaKey(), JSON.stringify({ id, name }));
  } catch {
    /* ignore */
  }
  savePersonalStyle({ text: systemPrompt, enabled: Boolean(systemPrompt.trim()) });
}

export function clearActivePersona(): void {
  try {
    localStorage.removeItem(activePersonaKey());
    localStorage.removeItem(LEGACY_ACTIVE_PERSONA_KEY);
  } catch {
    /* ignore */
  }
  savePersonalStyle({ text: "", enabled: false });
}

/** Clear volatile active persona & legacy un-scoped caches on logout or account switch. */
export function resetCompanionCachesOnAccountSwitch(): void {
  try {
    localStorage.removeItem(LEGACY_LOCAL_PERSONAS_KEY);
    localStorage.removeItem(LEGACY_ACTIVE_PERSONA_KEY);
  } catch {
    /* ignore */
  }
  savePersonalStyle({ text: "", enabled: false });
}

export async function fetchPersonas(): Promise<PersonasPayload> {
  const session = getSession();
  const owner = session?.user?.id?.trim() || "";
  if (!session?.accessToken || !owner || !cloudAccountEnabled()) {
    return {
      activeTier: "free",
      maxSlots: 1,
      presets: BUILTIN_PERSONA_PRESETS,
      slots: readLocalSlots(owner || null),
    };
  }
  const generation = getSessionGeneration();
  try {
    const data = await apiV2<PersonasPayload>("/me/personas");
    if (isSessionCurrent(generation) && (getSession()?.user?.id?.trim() || "") === owner) {
      writeLocalSlots(data.slots || [], owner);
    }
    return {
      ...data,
      presets: data.presets?.length ? data.presets : BUILTIN_PERSONA_PRESETS,
      slots: data.slots || [],
    };
  } catch {
    return {
      activeTier: "free",
      maxSlots: 1,
      presets: BUILTIN_PERSONA_PRESETS,
      slots: readLocalSlots(owner),
    };
  }
}

export async function savePersonaSlot(
  slot: Omit<PersonaSlot, "id"> & { id?: string },
): Promise<PersonaSlot> {
  const session = getSession();
  const owner = session?.user?.id?.trim() || "";
  if (session?.accessToken && owner && cloudAccountEnabled()) {
    const generation = getSessionGeneration();
    try {
      const saved = await apiV2<PersonaSlot>("/me/personas", "POST", slot);
      if (isSessionCurrent(generation) && (getSession()?.user?.id?.trim() || "") === owner) {
        const next = [saved, ...readLocalSlots(owner).filter((item) => item.id !== saved.id)];
        writeLocalSlots(next, owner);
      }
      return saved;
    } catch (err) {
      if (err instanceof Error && /套餐|上限|PERSONA_SLOT_LIMIT/.test(err.message)) {
        throw err;
      }
    }
  }
  const existing = readLocalSlots(owner || null);
  const saved: PersonaSlot = {
    id: slot.id || `local_${Date.now().toString(36)}`,
    name: slot.name,
    schoolTag: slot.schoolTag,
    systemPrompt: slot.systemPrompt,
    voiceSku: slot.voiceSku,
    isActive: slot.isActive,
    updatedAt: new Date().toISOString(),
  };
  const next = [
    saved,
    ...existing.filter((item) => item.id !== saved.id).map((item) => ({
      ...item,
      isActive: saved.isActive ? false : item.isActive,
    })),
  ];
  writeLocalSlots(next, owner || null);
  return saved;
}

export async function deletePersonaSlot(id: string): Promise<void> {
  const session = getSession();
  const owner = session?.user?.id?.trim() || "";
  if (session?.accessToken && owner && cloudAccountEnabled() && !id.startsWith("local_")) {
    try {
      await apiV2<{ deleted: boolean }>(`/me/personas/${encodeURIComponent(id)}`, "DELETE");
    } catch {
      /* fallback to local delete */
    }
  }
  writeLocalSlots(readLocalSlots(owner || null).filter((item) => item.id !== id), owner || null);
}

export async function searchCloudDriveBooks(
  query: string,
  limit = 6,
): Promise<{ result: CloudDriveSearchResult; fromPrivateCloud: boolean }> {
  const clean = query.trim();
  const session = getSession();
  if (session?.accessToken && clean && cloudAccountEnabled() && cloudArchivesEnabled()) {
    try {
      const res = await apiV2<CloudDriveSearchResult>(
        `/cloud-drive/search?q=${encodeURIComponent(clean)}&limit=${limit}`,
      );
      return { result: res, fromPrivateCloud: true };
    } catch {
      /* gracefully fall back to curated classical passages */
    }
  }
  const lower = clean.toLowerCase();
  const matched = !lower
    ? CURATED_CLASSICAL_EXCERPTS
    : CURATED_CLASSICAL_EXCERPTS.filter(
        (item) =>
          item.bookTitle.toLowerCase().includes(lower) ||
          item.chapterTitle.toLowerCase().includes(lower) ||
          item.snippet.toLowerCase().includes(lower),
      );
  return {
    result: {
      query: clean,
      scannedBooks: CURATED_CLASSICAL_EXCERPTS.length,
      items: (matched.length ? matched : CURATED_CLASSICAL_EXCERPTS).slice(0, limit),
    },
    fromPrivateCloud: false,
  };
}

export async function persistDailyBriefing(payload: DailyBriefingPayload): Promise<void> {
  const session = getSession();
  if (!session?.accessToken || !cloudAccountEnabled()) return;
  try {
    await apiV2("/me/daily-briefing", "POST", payload);
  } catch {
    /* silent background cache sync */
  }
}
