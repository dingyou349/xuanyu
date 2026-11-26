import { UPSTREAM_REPO } from "./config";
import { DOWNLOADS, FEATURES } from "./content";
import type { Locale, PageId } from "./content/types";
import { PAGE_PATHS } from "./routes";

export interface PageSeo {
  title: string;
  description: string;
  noindex?: boolean;
}

export const PAGE_SEO: Record<PageId, Record<Locale, PageSeo>> = {
  home: {
    zh: {
      title: "玄语 Horosa · 观星识己 | 本地优先的星图与术数工作台",
      description:
        `玄语 Horosa 把占星、八字、紫微、六壬、奇门、六爻、太乙、风水与塔罗收进同一套本地优先的工作台。${FEATURES.counts.menus} 个主菜单，明确标注已可用与需后端能力。`,
    },
    en: {
      title: "Xuanyu Horosa · Read the sky | Local-first astrology & divination",
      description:
        `Xuanyu Horosa brings astrology, Four Pillars, Zi Wei, Liu Ren, Qi Men, Six Lines, Tai Yi, Feng Shui and Tarot into one local-first workbench. ${FEATURES.counts.menus} menus with explicit availability.`,
    },
  },
  features: {
    zh: {
      title: "功能总览 | 玄语 Horosa",
      description:
        `按命、卜和工具查看玄语 Horosa 的 ${FEATURES.counts.menus} 个主菜单和 ${FEATURES.counts.subtabs} 个子页签，并逐项标注已可用、部分可用、需后端或即将上线。`,
    },
    en: {
      title: "Feature index | Xuanyu Horosa",
      description:
        `Browse ${FEATURES.counts.menus} menus and ${FEATURES.counts.subtabs} subpanels across Natal, Divination and Tools, with availability, partial and server-required states marked.`,
    },
  },
  guide: {
    zh: {
      title: "使用指南 | 玄语 Horosa",
      description:
        "从第一次录入生辰、选择技法，到保存档案、JSON 备份、AI 事实预览、离线回看与移动操作，按当前客户端真实路径了解玄语。",
    },
    en: {
      title: "Guide | Xuanyu Horosa",
      description:
        "Learn the current client paths: entering birth data, choosing a technique, saving archives, JSON backups, AI fact previews, offline review and mobile controls.",
    },
  },
  download: {
    zh: {
      title: "下载 | 玄语 Horosa",
      description:
        "查看 Windows、Android 与 HarmonyOS 版本状态。当前尚无公开发布产物，因此不显示下载链接、大小或 SHA256。",
    },
    en: {
      title: "Download | Xuanyu Horosa",
      description:
        "Check Windows, Android and HarmonyOS availability. No public release artifacts exist yet, so no download links, sizes or SHA256 values are shown.",
    },
  },
  changelog: {
    zh: {
      title: "更新日志 | 玄语 Horosa",
      description:
        "按开发批次查看玄语 Horosa 的实际完成内容、本机验收日期与已知问题，包括匿名排盘、本地档案、云端 AI 工作流。",
    },
    en: {
      title: "Changelog | Xuanyu Horosa",
      description:
        "Read the actual development batches, local acceptance dates and known issues for Xuanyu Horosa, including anonymous charts, local archives and the cloud AI workflow.",
    },
  },
  about: {
    zh: {
      title: "关于与开源致谢 | 玄语 Horosa",
      description:
        "了解玄语 Horosa 的独立工程定位、设计与计算原则、技术构成，以及对星阙、Swiss Ephemeris 与上游数据来源的致谢。",
    },
    en: {
      title: "About & credits | Xuanyu Horosa",
      description:
        "Learn about Xuanyu Horosa's independent scope, design and computation principles, technical shape, and credit to XingQue, Swiss Ephemeris and upstream data.",
    },
  },
  legal: {
    zh: {
      title: "法律与隐私 | 玄语 Horosa",
      description:
        "玄语官网、在线版与客户端的许可、隐私、网络传输、安全与第三方组件说明。本地优先，不含第三方统计或广告脚本。",
    },
    en: {
      title: "Legal & privacy | Xuanyu Horosa",
      description:
        "Licence, privacy, network transfer, security and third-party notices for the Xuanyu site, web edition and clients. Local-first, without analytics or ad scripts.",
    },
  },
  "not-found": {
    zh: {
      title: "页面未找到 | 玄语 Horosa",
      description: "这个地址没有对应的页面。返回玄语首页，继续查看功能、指南与下载状态。",
      noindex: true,
    },
    en: {
      title: "Page not found | Xuanyu Horosa",
      description: "No page exists at this address. Return to Xuanyu's home page for features, the guide and download status.",
      noindex: true,
    },
  },
};

export function normalizeOrigin(origin: string): string {
  return origin.replace(/\/+$/, "");
}

export function canonicalUrl(origin: string, page: PageId, locale: Locale): string {
  return `${normalizeOrigin(origin)}${PAGE_PATHS[page][locale]}`;
}

export function softwareApplicationJsonLd(origin: string, locale: Locale): Record<string, unknown> {
  const base = normalizeOrigin(origin);
  const language = locale === "zh" ? "zh-CN" : "en";
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: locale === "zh" ? "玄语 Horosa" : "Xuanyu Horosa",
    alternateName: locale === "zh" ? "Horosa" : "玄语 Horosa",
    url: `${base}${PAGE_PATHS.home[locale]}`,
    description: PAGE_SEO.home[locale].description,
    applicationCategory: "LifestyleApplication",
    applicationSubCategory: locale === "zh" ? "星图与传统文化术数" : "Astrology and classical divination",
    operatingSystem: "Windows 10, Windows 11, Android, HarmonyOS",
    softwareVersion: DOWNLOADS.version,
    inLanguage: language,
    isAccessibleForFree: true,
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "CNY",
      availability: "https://schema.org/OnlineOnly",
    },
    license: "https://www.gnu.org/licenses/agpl-3.0.html",
    sameAs: UPSTREAM_REPO,
  };
}
