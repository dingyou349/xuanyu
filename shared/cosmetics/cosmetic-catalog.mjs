/**
 * Single source of truth for Xuanyu non-technique aesthetic cosmetics,
 * permanent buy-out items, member-included perks, and voice packs.
 *
 * Core commitment: all metaphysics techniques and base themes (松墨 / 宣纸 / 素白)
 * remain 100% permanently free. Cosmetics are purely visual/auditory personalization
 * with instant live try-on on real charts and permanent ownership once purchased.
 */

export const COSMETIC_MEMBER_DISCOUNT_BPS = 8000; // 8 折（Go / Plus / Pro 订阅会员专享）

export const COSMETIC_CATEGORIES = Object.freeze([
  Object.freeze({
    id: "global_theme",
    label: "典藏外观",
    shortLabel: "外观",
    description: "为全站覆盖独特东方矿物材质与光影令牌，保留松墨 / 宣纸 / 素白永久免费。",
  }),
  Object.freeze({
    id: "tarot_bundle",
    label: "塔罗仪式套组",
    shortLabel: "塔罗",
    description: "典藏占卜桌布、金线牌背与专属疗愈洗牌拟音。",
  }),
  Object.freeze({
    id: "astro_wheel",
    label: "占星盘面",
    shortLabel: "占星",
    description: "精密浑天仪与中世纪手抄本风格星盘调色与刻度。",
  }),
  Object.freeze({
    id: "eastern_board",
    label: "紫微 · 八字盘面",
    shortLabel: "紫微/八字",
    description: "东方典籍雕版与青玉鎏金盘面视觉皮肤，同步适配紫微与八字工作台。",
  }),
  Object.freeze({
    id: "poster_seal",
    label: "命书海报与印章",
    shortLabel: "海报/印章",
    description: "高定长卷分享版式、专属朱文落款印章与无水印高清导出。",
  }),
  Object.freeze({
    id: "voice_pack",
    label: "灵枢播报音色",
    shortLabel: "音色",
    description: "用于灵枢解盘朗读与个人天象播报的典藏拟真声线。",
  }),
]);

export const COSMETIC_CATALOG = Object.freeze([
  // 1. 全局典藏外观主题
  Object.freeze({
    sku: "theme-dunhuang-gilt",
    category: "global_theme",
    tokenValue: "dunhuang-gilt",
    baseAppearance: "dark",
    title: "敦煌金箔 · 暗金暖砂",
    subtitle: "莫高窟矿彩岩金与温润砂岩深底，静谧而不失华贵",
    priceFen: 1500,
    memberDiscountBps: COSMETIC_MEMBER_DISCOUNT_BPS,
    includedInTiers: Object.freeze(["plus", "pro"]),
    badge: "会员畅用",
    swatches: Object.freeze(["#1A1511", "#D4A359", "#B84A39", "#F2E6D0"]),
    tryOnTarget: "current",
    sortOrder: 10,
  }),
  Object.freeze({
    sku: "theme-song-celadon",
    category: "global_theme",
    tokenValue: "song-celadon",
    baseAppearance: "light",
    title: "宋瓷天青 · 汝窑温润",
    subtitle: "雨过天青云破处，配淡茶冰裂底纹与黛青雅墨",
    priceFen: 1500,
    memberDiscountBps: COSMETIC_MEMBER_DISCOUNT_BPS,
    includedInTiers: Object.freeze(["plus", "pro"]),
    badge: "会员畅用",
    swatches: Object.freeze(["#EEF3F0", "#3D6E68", "#8B6C42", "#1B2E2B"]),
    tryOnTarget: "current",
    sortOrder: 20,
  }),
  Object.freeze({
    sku: "theme-mother-of-pearl",
    category: "global_theme",
    tokenValue: "mother-of-pearl",
    baseAppearance: "dark",
    title: "螺钿墨漆 · 璇玑夜色",
    subtitle: "黑漆螺钿微光折射，幽青贝母晕彩衬托星盘刻度",
    priceFen: 1800,
    memberDiscountBps: COSMETIC_MEMBER_DISCOUNT_BPS,
    includedInTiers: Object.freeze([]),
    badge: "典藏买断",
    swatches: Object.freeze(["#10151C", "#7AC7C4", "#A48CE0", "#E8F0F4"]),
    tryOnTarget: "current",
    sortOrder: 30,
  }),

  // 2. 塔罗仪式套组（桌布 + 牌背 + 拟音）
  Object.freeze({
    sku: "tarot-starlit-velvet",
    category: "tarot_bundle",
    tokenValue: "starlit-velvet",
    baseAppearance: "dark",
    title: "星绒金线 · 典藏仪式套组",
    subtitle: "深空丝绒桌布、鎏金星轨牌背与柔和竖琴翻牌拟音",
    priceFen: 1800,
    memberDiscountBps: COSMETIC_MEMBER_DISCOUNT_BPS,
    includedInTiers: Object.freeze(["plus", "pro"]),
    badge: "会员畅用",
    swatches: Object.freeze(["#131728", "#DFC07D", "#4F6AA8", "#F4EFE6"]),
    tryOnTarget: "tarot",
    sortOrder: 40,
  }),
  Object.freeze({
    sku: "tarot-gilded-botanical",
    category: "tarot_bundle",
    tokenValue: "gilded-botanical",
    baseAppearance: "dark",
    title: "鎏金草本 · 秘境花室套组",
    subtitle: "祖母绿丝缎桌布、烫金月桂牌背与温润木铃洗牌声效",
    priceFen: 2400,
    memberDiscountBps: COSMETIC_MEMBER_DISCOUNT_BPS,
    includedInTiers: Object.freeze([]),
    badge: "典藏买断",
    swatches: Object.freeze(["#12201B", "#D8B36A", "#4F8F77", "#EEF2EA"]),
    tryOnTarget: "tarot",
    sortOrder: 50,
  }),

  // 3. 占星盘面皮肤
  Object.freeze({
    sku: "astro-brass-armillary",
    category: "astro_wheel",
    tokenValue: "brass-armillary",
    baseAppearance: "dark",
    title: "黄铜浑天仪 · 精密星盘",
    subtitle: "古天文台拉丝黄铜刻环、暖琥珀子午轴与宝石四象色",
    priceFen: 1800,
    memberDiscountBps: COSMETIC_MEMBER_DISCOUNT_BPS,
    includedInTiers: Object.freeze(["plus", "pro"]),
    badge: "会员畅用",
    swatches: Object.freeze(["#16120D", "#D6A756", "#C75A44", "#59A39A"]),
    tryOnTarget: "astrology",
    sortOrder: 60,
  }),
  Object.freeze({
    sku: "astro-illuminated-codex",
    category: "astro_wheel",
    tokenValue: "illuminated-codex",
    baseAppearance: "light",
    title: "中世纪金箔星历 · 手抄本",
    subtitle: "羊皮纸暖白盘底、青金石与朱砂古典占星相位弦线",
    priceFen: 2200,
    memberDiscountBps: COSMETIC_MEMBER_DISCOUNT_BPS,
    includedInTiers: Object.freeze([]),
    badge: "典藏买断",
    swatches: Object.freeze(["#F7F0DF", "#20477A", "#B23626", "#B78A32"]),
    tryOnTarget: "astrology",
    sortOrder: 70,
  }),

  // 4. 紫微 · 八字东方盘面皮肤
  Object.freeze({
    sku: "eastern-vermilion-woodblock",
    category: "eastern_board",
    tokenValue: "vermilion-woodblock",
    baseAppearance: "light",
    title: "朱砂雕版 · 古籍星命盘",
    subtitle: "明清刻本朱丝栏宫格、松烟浓墨干支与朱砂四化徽印",
    priceFen: 1800,
    memberDiscountBps: COSMETIC_MEMBER_DISCOUNT_BPS,
    includedInTiers: Object.freeze(["plus", "pro"]),
    badge: "会员畅用",
    swatches: Object.freeze(["#F9F4E8", "#A83226", "#231E1B", "#B88438"]),
    tryOnTarget: "ziwei",
    sortOrder: 80,
  }),
  Object.freeze({
    sku: "eastern-jade-gilt",
    category: "eastern_board",
    tokenValue: "jade-gilt",
    baseAppearance: "dark",
    title: "青玉鎏金阁 · 夜览星命盘",
    subtitle: "玄青玉底描金宫框、翡翠禄权科忌色标，久看护眼",
    priceFen: 1800,
    memberDiscountBps: COSMETIC_MEMBER_DISCOUNT_BPS,
    includedInTiers: Object.freeze([]),
    badge: "典藏买断",
    swatches: Object.freeze(["#101918", "#CFAE68", "#45A38A", "#DF6B57"]),
    tryOnTarget: "ziwei",
    sortOrder: 90,
  }),

  // 5. 高定命书海报与印章
  Object.freeze({
    sku: "poster-dunhuang-scroll",
    category: "poster_seal",
    tokenValue: "dunhuang-scroll",
    baseAppearance: "dark",
    title: "敦煌金箔长卷 · 典藏海报",
    subtitle: "长卷描金边框与壁画流云题头，适合分享个人命盘与流年总结",
    priceFen: 1200,
    memberDiscountBps: COSMETIC_MEMBER_DISCOUNT_BPS,
    includedInTiers: Object.freeze(["plus", "pro"]),
    badge: "会员畅用",
    swatches: Object.freeze(["#1B150E", "#D6A85A", "#A84130", "#F3E8D2"]),
    tryOnTarget: "export",
    sortOrder: 100,
  }),
  Object.freeze({
    sku: "poster-celadon-folio",
    category: "poster_seal",
    tokenValue: "celadon-folio",
    baseAppearance: "light",
    title: "宋刻天青手卷 · 雅集海报",
    subtitle: "淡天青雅致留白、直排眉题与藏书票式精致版心",
    priceFen: 1200,
    memberDiscountBps: COSMETIC_MEMBER_DISCOUNT_BPS,
    includedInTiers: Object.freeze([]),
    badge: "典藏买断",
    swatches: Object.freeze(["#EDF2EE", "#36655F", "#7E623B", "#1F2E2C"]),
    tryOnTarget: "export",
    sortOrder: 110,
  }),
  Object.freeze({
    sku: "seal-custom-vermilion",
    category: "poster_seal",
    tokenValue: "custom-vermilion-seal",
    baseAppearance: "light",
    title: "专属落款朱文印章 · 无水印精装",
    subtitle: "可在导出长图与命书中刻入 2–6 字个人名号或斋号朱文印，移除默认落款水印",
    priceFen: 1500,
    memberDiscountBps: COSMETIC_MEMBER_DISCOUNT_BPS,
    includedInTiers: Object.freeze(["pro"]),
    badge: "Pro 专享/买断",
    swatches: Object.freeze(["#A83226", "#FBF7EE", "#2B221E", "#D4A359"]),
    tryOnTarget: "export",
    sortOrder: 120,
  }),

  // 6. 灵枢播报音色包
  Object.freeze({
    sku: "voice-standard-clear",
    category: "voice_pack",
    tokenValue: "standard-clear",
    baseAppearance: "light",
    title: "清朗书声 · 标准免费音色",
    subtitle: "自然清晰的中性普通话播报声线，全员免费可用",
    priceFen: 0,
    memberDiscountBps: 10000,
    includedInTiers: Object.freeze(["free", "go", "plus", "pro"]),
    badge: "永久免费",
    swatches: Object.freeze(["#4A7C75", "#D7E6E3"]),
    tryOnTarget: "voice",
    sortOrder: 130,
  }),
  Object.freeze({
    sku: "voice-scholar-warm",
    category: "voice_pack",
    tokenValue: "scholar-warm",
    baseAppearance: "dark",
    title: "古韵清谈 · 温润先生音色",
    subtitle: "从容沉稳的书斋先生语调，适合深度命盘拆解与古籍共读",
    priceFen: 1500,
    memberDiscountBps: COSMETIC_MEMBER_DISCOUNT_BPS,
    includedInTiers: Object.freeze(["plus", "pro"]),
    badge: "会员畅用",
    swatches: Object.freeze(["#8A653A", "#2C241E"]),
    tryOnTarget: "voice",
    sortOrder: 140,
  }),
  Object.freeze({
    sku: "voice-starlight-soothe",
    category: "voice_pack",
    tokenValue: "starlight-soothe",
    baseAppearance: "dark",
    title: "星阁知音 · 柔和疗愈女声",
    subtitle: "温暖细腻的陪伴式女声，适合塔罗疗愈解读与晚间天象回顾",
    priceFen: 1800,
    memberDiscountBps: COSMETIC_MEMBER_DISCOUNT_BPS,
    includedInTiers: Object.freeze(["pro"]),
    badge: "Pro 专享/买断",
    swatches: Object.freeze(["#6B5B95", "#201B2E"]),
    tryOnTarget: "voice",
    sortOrder: 150,
  }),
]);

export function findCosmeticBySku(sku) {
  const key = String(sku || "").trim();
  return COSMETIC_CATALOG.find((item) => item.sku === key) ?? null;
}

export function findCosmeticByToken(category, tokenValue) {
  const token = String(tokenValue || "").trim();
  return COSMETIC_CATALOG.find((item) => item.category === category && item.tokenValue === token) ?? null;
}

export function computeMemberPriceFen(priceFen, memberDiscountBps = COSMETIC_MEMBER_DISCOUNT_BPS) {
  const base = Math.max(0, Math.round(Number(priceFen) || 0));
  const bps = Math.max(0, Math.min(10000, Math.round(Number(memberDiscountBps) || 10000)));
  if (base === 0 || bps >= 10000) return base;
  return Math.max(100, Math.round((base * bps) / 10000));
}

export function formatYuanFromFen(fen) {
  const n = Math.max(0, Math.round(Number(fen) || 0));
  if (n === 0) return "免费";
  const yuan = n / 100;
  return Number.isInteger(yuan) ? `¥${yuan}` : `¥${yuan.toFixed(1)}`;
}
