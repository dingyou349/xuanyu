import { UPSTREAM_REPO, XUANYU_REPO } from "./config";
import { DOWNLOADS, FEATURES } from "./content/data";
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
      title: "玄语：免费开源的本机星图、传统术数与古籍观象台",
      description:
        `玄语是一座完全免费、本地离线运行的开源观象工作台：覆盖 ${FEATURES.counts.menus} 门中西技法与 ${FEATURES.counts.subtabs} 项推演视角、186 部离线古籍、三千年中国玄学史、59,199 份名人星盘验证与 19 项本地 AI MCP 工具。浏览器免安装即用，提供 Windows 与 Android 全离线安装包。`,
    },
    en: {
      title: "Xuanyu: Free, Open-Source Offline Observatory for Astrology, Divination & Classics",
      description:
        `Xuanyu unites ${FEATURES.counts.menus} Eastern & Western arts, ${FEATURES.counts.subtabs} study views, 186 offline classical texts, 3,000 years of Chinese Metaphysics History, 59,199 statistical verification charts and 19 local AI MCP tools—100% free, open-source and offline across Web, Windows and Android.`,
    },
  },
  features: {
    zh: {
      title: "功能与 29 门技法 | 玄语",
      description:
        `按命理、占卜与工具浏览玄语全部 ${FEATURES.counts.menus} 门中西技法与 ${FEATURES.counts.subtabs} 项细分推演视角，逐项标明离线支持与真实边界。`,
    },
    en: {
      title: "Features & 29 Arts | Xuanyu",
      description:
        `Browse all ${FEATURES.counts.menus} arts and ${FEATURES.counts.subtabs} study views across Natal, Divination and Tools with transparent offline availability.`,
    },
  },
  guide: {
    zh: {
      title: "使用指南 | 玄语",
      description:
        "从第一次离线排盘、生辰档案、186 部典籍书房与中国玄学史，到本地 AI MCP 接入、命题统计验证与备份迁移，快速上手玄语。",
    },
    en: {
      title: "Guide | Xuanyu",
      description:
        "Get started with Xuanyu: offline charting, birth profiles, 186-work Classical Codex, Chinese Metaphysics History, local AI MCP integration and statistical verification.",
    },
  },
  download: {
    zh: {
      title: "下载 v0.3.0 离线版 | 玄语",
      description:
        "免费获取玄语 v0.3.0 全离线安装包（Windows、Android、独立本地 AI MCP 包）与 SHA-256 校验码，或免安装直接打开浏览器网页版。",
    },
    en: {
      title: "Download v0.3.0 Offline | Xuanyu",
      description:
        "Download free, full-offline Xuanyu v0.3.0 installers for Windows, Android and standalone local AI MCP with SHA-256 checksums, or launch the zero-install Web edition.",
    },
  },
  changelog: {
    zh: {
      title: "更新日志 | 玄语",
      description:
        "查看玄语各版本演进记录：v0.3.0 免费开源全离线发布、Windows/Android/MCP 安装包、中国玄学史、186 部古籍书房与增量更新。",
    },
    en: {
      title: "Changelog | Xuanyu",
      description:
        "Read Xuanyu release milestones: v0.3.0 free open-source offline release, Windows/Android/MCP installers, Chinese Metaphysics History, Classical Codex and delta updates.",
    },
  },
  about: {
    zh: {
      title: "关于 | 玄语",
      description:
        "了解玄语的造物准则、免费开源承诺、技术架构，以及对星阙（XingQue）、Swiss Ephemeris 与全部开源社区的致谢。",
    },
    en: {
      title: "About | Xuanyu",
      description:
        "Learn about Xuanyu's craft principles, free open-source commitment, local-first architecture and credits to XingQue, Swiss Ephemeris and upstream scholarship.",
    },
  },
  legal: {
    zh: {
      title: "法律与隐私 | 玄语",
      description:
        "玄语 AGPL-3.0-only 开源许可、零追踪本地隐私说明、安全校验承诺及完整第三方开源致谢。",
    },
    en: {
      title: "Legal & privacy | Xuanyu",
      description:
        "AGPL-3.0-only open-source licence, zero-tracking local privacy boundaries, download integrity notes and third-party attributions for Xuanyu.",
    },
  },
  "not-found": {
    zh: {
      title: "页面未找到 | 玄语",
      description: "这个地址没有对应的页面。返回玄语首页，继续查看功能、下载离线版或打开在线网页版。",
      noindex: true,
    },
    en: {
      title: "Page not found | Xuanyu",
      description: "No page exists at this address. Return to Xuanyu's home page to browse features, download offline installers or launch the web app.",
      noindex: true,
    },
  },
};

function normalizeOrigin(origin: string): string {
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
    name: locale === "zh" ? "玄语" : "Xuanyu",
    alternateName: locale === "zh" ? "Xuanyu" : "玄语",
    url: `${base}${PAGE_PATHS.home[locale]}`,
    downloadUrl: `${base}${PAGE_PATHS.download[locale]}`,
    description: PAGE_SEO.home[locale].description,
    applicationCategory: "LifestyleApplication",
    applicationSubCategory: locale === "zh" ? "星图、传统术数、古籍与玄学史观象台" : "Astrology, classical divination, texts & history observatory",
    operatingSystem: "Web, Windows 10, Windows 11, Android, Docker",
    softwareVersion: DOWNLOADS.version,
    inLanguage: language,
    isAccessibleForFree: true,
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "CNY",
      availability: "https://schema.org/InStock",
    },
    license: "https://www.gnu.org/licenses/agpl-3.0.html",
    sameAs: [XUANYU_REPO, UPSTREAM_REPO],
  };
}
