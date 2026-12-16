export type Locale = "zh" | "en";

export type PageId =
  | "home"
  | "features"
  | "guide"
  | "download"
  | "changelog"
  | "about"
  | "legal"
  | "not-found";

export type FeatureStatus = "ready" | "partial" | "needs-backend" | "upcoming";

export interface FeatureSubtab {
  id: string;
  label: string;
  labelEn: string;
  kind: string | null;
  status: FeatureStatus;
  note: string;
  noteEn: string;
}

export interface FeatureItem {
  id: string;
  name: string;
  nameEn: string;
  group: string;
  kind: string | null;
  summary: string;
  summaryEn: string;
  capabilities: string[];
  capabilitiesEn: string[];
  status: FeatureStatus;
  statusNote: string;
  statusNoteEn: string;
  sourceCapability: string;
  subtabs: FeatureSubtab[];
}

export interface FeatureGroup {
  id: string;
  menuCount: number;
  subtabCount: number;
}

export interface FeaturesData {
  reviewedOn: string;
  source: {
    menu: string;
    menuSha256: string;
    capabilities: string;
    capabilitiesSha256: string;
    meta: string;
  };
  counts: {
    menus: number;
    subtabs: number;
    groups: number;
    byStatus: Record<FeatureStatus, number>;
  };
  groups: FeatureGroup[];
  items: FeatureItem[];
}

export interface DownloadPlatform {
  id: string;
  labelZh: string;
  labelEn: string;
  status: "pending" | "available";
  requirementsZh: string;
  requirementsEn: string;
  installZh: string;
  installEn: string;
  notesZh: string;
  notesEn: string;
  file?: string;
  url?: string;
  mirror?: string;
  size?: number;
  sha256?: string;
  version?: string;
  publishedAt?: string;
}

export interface DownloadsData {
  schemaVersion: number;
  releaseState: "unpublished" | "published";
  version: string;
  publishedAt: string | null;
  platforms: DownloadPlatform[];
  history: Array<Record<string, unknown>>;
  notesZh: string;
  notesEn: string;
}

export interface ChangelogSection {
  kind: "added" | "improved" | "fixed" | "known";
  titleZh: string;
  titleEn: string;
  itemsZh: string[];
  itemsEn: string[];
}

export interface ChangelogEntry {
  version: string;
  date: string | null;
  dateLabelZh: string;
  dateLabelEn: string;
  state: "unpublished" | "published";
  titleZh: string;
  titleEn: string;
  summaryZh: string;
  summaryEn: string;
  sections: ChangelogSection[];
}

export interface ChangelogData {
  currentVersion: string;
  releaseState: "unpublished" | "published";
  entries: ChangelogEntry[];
}

export interface GuideFigure {
  srcInk: string;
  srcPaper: string;
  width: number;
  height: number;
  alt: string;
  caption: string;
}

export interface GuideSection {
  id: string;
  title: string;
  paragraphs: string[];
  steps?: string[];
  bullets?: string[];
  note?: string;
  figure?: GuideFigure;
}

export interface LegalSection {
  id: string;
  title: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface ShowcaseSlide {
  id: string;
  tabLabel: string;
  title: string;
  summary: string;
  srcInk: string;
  srcPaper: string;
  width: number;
  height: number;
  alt: string;
  appHash: string;
  ctaLabel: string;
}

export interface BentoTile {
  id: "arts" | "privacy" | "ai" | "codex" | "verify" | "platforms";
  layout: "wide" | "compact";
  tone?: "default" | "emerald" | "gold";
  metricValue?: number;
  metricUnit?: string;
  metricDisplay?: string;
  title: string;
  subtitle: string;
  text: string;
  chips?: string[];
  href?: string;
  ctaLabel?: string;
  shot?: {
    srcInk: string;
    srcPaper: string;
    width: number;
    height: number;
    alt: string;
  };
}

export interface SiteCopy {
  meta: {
    siteName: string;
    brandSub: string;
    tagline: string;
    defaultDescription: string;
    localeLabel: string;
    htmlLang: string;
  };
  nav: {
    features: string;
    guide: string;
    download: string;
    changelog: string;
    about: string;
    online: string;
    github: string;
    menu: string;
    close: string;
    primaryNavLabel: string;
    footerNavLabel: string;
    skipToContent: string;
  };
  actions: {
    download: string;
    downloadShort: string;
    online: string;
    onlineShort: string;
    theme: string;
    themeSystem: string;
    themeSystemShort: string;
    themeInk: string;
    themePaper: string;
    themeSnow: string;
    language: string;
    switchLanguage: string;
    github: string;
    external: string;
    viewStatus: string;
    openMenu: string;
    closeMenu: string;
  };
  common: {
    comingSoon: string;
    screenshotPending: string;
    screenshotPendingNote: string;
    figureScrollHint: string;
    status: string;
    learnMore: string;
    backHome: string;
    notFoundTitle: string;
    notFoundText: string;
    all: string;
  };
  status: Record<FeatureStatus, string>;
  statusDescription: Record<FeatureStatus, string>;
  groups: Record<string, { name: string; tagline: string; index: string }>;
  home: {
    hero: {
      title: string[];
      lead: string;
      primaryCta: string;
      secondaryCta: string;
      momentLabel: string;
      momentHint: string;
      pauseSky: string;
      resumeSky: string;
      chaptersLabel: string;
      chapters: Array<{ id: string; name: string }>;
    };
    showcase: {
      label: string;
      previewSwitchLabel: string;
      inkLabel: string;
      paperLabel: string;
      liveStartLabel: string;
      liveOverlayLabel: string;
      liveOverlayHint: string;
      liveStopLabel: string;
      liveBadgeLabel: string;
      liveLoadingLabel: string;
      expandLabel: string;
      collapseLabel: string;
      closeSheetLabel: string;
      openFullLabel: string;
      unavailableTitle: string;
      unavailableText: string;
      slides: ShowcaseSlide[];
    };
    bento: {
      title: string;
      lead: string;
      tiles: BentoTile[];
    };
    techniques: {
      title: string;
      lead: string;
      countsTemplate: string;
      filterAll: string;
      filterLabel: string;
      hint: string;
      viewAllCta: string;
    };
    ask: {
      title: string;
      lead: string;
      steps: Array<{ title: string; text: string }>;
      note: string;
      sendTitle: string;
      sendItems: string[];
      holdTitle: string;
      holdItems: string[];
    };
    verify: {
      title: string;
      lead: string;
      figureLabel: string;
      figureCaption: string;
      figureAlt: string;
      points: Array<{ title: string; text: string }>;
    };
    access: {
      title: string;
      lead: string;
      entries: Array<{
        label: string;
        statusTag: string;
        title: string;
        text: string;
        lines: string[];
        cta?: { label: string; href: string; external?: boolean };
      }>;
      note: string;
    };
    faqTitle: string;
    faqLead: string;
    faq: Array<{ question: string; answer: string }>;
    closingTitle: string;
    closingText: string;
    closingPrimary: string;
    closingSecondary: string;
  };
  features: {
    eyebrow: string;
    title: string;
    lead: string;
    noteTitle: string;
    noteText: string;
    sourceNote: string;
    searchLabel: string;
    searchPlaceholder: string;
    clearSearch: string;
    filterLabel: string;
    noResultsTitle: string;
    noResultsText: string;
    subtabsLabel: string;
    capabilitiesLabel: string;
    statusNoteLabel: string;
    countTemplate: string;
    reviewedLabel: string;
    countsLabel: string;
    statusLegendTitle: string;
    itemBackendNote: string;
    filterStatusLabel: string;
  };
  download: {
    eyebrow: string;
    title: string;
    lead: string;
    statusBannerTitle: string;
    statusBannerText: string;
    currentVersionLabel: string;
    unpublishedLabel: string;
    publishedLabel: string;
    releaseDateLabel: string;
    requirementsLabel: string;
    installLabel: string;
    notesLabel: string;
    fileLabel: string;
    sizeLabel: string;
    shaLabel: string;
    downloadButton: string;
    mirrorButton: string;
    pendingButton: string;
    pendingNote: string;
    noArtifact: string;
    onlineEyebrow: string;
    onlineTitle: string;
    onlineText: string;
    onlineBullets: string[];
    onlineCta: string;
    verifyTitle: string;
    verifyText: string;
    verifyBullets: string[];
    historyTitle: string;
    historyEmpty: string;
    historyUnsafeNote: string;
    notesTitle: string;
  };
  guide: {
    eyebrow: string;
    title: string;
    lead: string;
    tocLabel: string;
    tocMobile: string;
    screenshotLabel: string;
    sections: GuideSection[];
  };
  changelog: {
    eyebrow: string;
    title: string;
    lead: string;
    currentLabel: string;
    unpublishedLabel: string;
    publishedLabel: string;
    knownIssuesTitle: string;
    releaseNoteTitle: string;
    releaseNoteText: string;
    backToTop: string;
  };
  about: {
    eyebrow: string;
    title: string;
    lead: string;
    intro: string[];
    quote: string;
    quoteSource: string;
    principlesEyebrow: string;
    principlesTitle: string;
    principles: Array<{ title: string; text: string }>;
    stackEyebrow: string;
    stackTitle: string;
    stackText: string;
    stack: Array<{ label: string; value: string }>;
    creditsEyebrow: string;
    creditsTitle: string;
    creditsText: string;
    credits: Array<{ name: string; text: string; license: string; url?: string }>;
    statusEyebrow: string;
    statusTitle: string;
    statusText: string;
    upstreamNote: string;
  };
  legal: {
    eyebrow: string;
    title: string;
    lead: string;
    updatedLabel: string;
    tocLabel: string;
    tocMobile: string;
    sections: LegalSection[];
    upstreamTitle: string;
    upstreamText: string;
    upstreamLinkLabel: string;
  };
  footer: {
    blurb: string;
    productTitle: string;
    resourcesTitle: string;
    legalTitle: string;
    productLinks: Array<{ label: string; href: string }>;
    resourceLinks: Array<{ label: string; href: string; external?: boolean }>;
    legalLinks: Array<{ label: string; href: string }>;
    versionState: string;
    rights: string;
    disclaimer: string;
    languageLabel: string;
    themeLabel: string;
  };
}
