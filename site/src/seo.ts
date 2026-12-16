import { UPSTREAM_REPO } from "./config";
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
      title: "玄语：本机星图与传统术数工作台",
      description:
        `玄语把占星、八字、紫微、六壬、奇门、六爻、186 部传世古籍与命题验证收进同一座本地优先的观象工作台：覆盖 ${FEATURES.counts.menus} 门技法与 ${FEATURES.counts.subtabs} 项推演视角，打开即可本地离线排盘，数据不上传服务器，并由「问策 · 灵枢」把盘面读成清晰的判断。`,
    },
    en: {
      title: "Xuanyu: Local star charts, classical divination & texts workbench",
      description:
        `Xuanyu brings astrology, Four Pillars, Zi Wei, Liu Ren, Qi Men, Liu Yao, 186 classical texts and statistical verification into one local-first workbench: ${FEATURES.counts.menus} arts and ${FEATURES.counts.subtabs} study views with fast, private offline charting in your browser.`,
    },
  },
  features: {
    zh: {
      title: "功能 | 玄语",
      description:
        `按命理、占卜与工具浏览玄语全部 ${FEATURES.counts.menus} 门技法与 ${FEATURES.counts.subtabs} 项细分功能，清晰标明每项的使用状态。`,
    },
    en: {
      title: "Features | Xuanyu",
      description:
        `Browse ${FEATURES.counts.menus} arts and ${FEATURES.counts.subtabs} study views across Natal, Divination and Tools, with clear availability status for every item.`,
    },
  },
  guide: {
    zh: {
      title: "使用指南 | 玄语",
      description:
        "从第一次排盘、生辰档案、典籍书房与命题验证，到本地备份、AI 问策隐私预览、离线使用与可选账号，快速上手玄语。",
    },
    en: {
      title: "Guide | Xuanyu",
      description:
        "Get started with Xuanyu: first chart, birth profiles, Classical Codex, statistical verification, local backups, AI privacy preview, offline mode and optional accounts.",
    },
  },
  download: {
    zh: {
      title: "下载 | 玄语",
      description:
        "免安装，打开浏览器即可离线使用玄语完整版，并查看 Windows、Android 与鸿蒙客户端上线进度。",
    },
    en: {
      title: "Download | Xuanyu",
      description:
        "Use the complete Xuanyu web edition offline in your browser with no installation, and check release progress for Windows, Android and HarmonyOS apps.",
    },
  },
  changelog: {
    zh: {
      title: "更新日志 | 玄语",
      description:
        "查看玄语各版本更新记录：网页版正式上线、本地离线排盘、186 部古籍书房、统计验证与全新明暗主题界面。",
    },
    en: {
      title: "Changelog | Xuanyu",
      description:
        "Read Xuanyu release updates: the live web workbench, private offline charting, 186-text Classical Codex, statistical verification and refreshed light/dark themes.",
    },
  },
  about: {
    zh: {
      title: "关于 | 玄语",
      description:
        "了解玄语的创作理念、设计原则、技术特色，以及对星阙（XingQue）、Swiss Ephemeris 等开源项目的致谢。",
    },
    en: {
      title: "About | Xuanyu",
      description:
        "Learn about Xuanyu's craft principles, cross-platform design, and open-source credits to XingQue, Swiss Ephemeris and upstream scholarship.",
    },
  },
  legal: {
    zh: {
      title: "法律与隐私 | 玄语",
      description:
        "玄语官网、网页版与客户端的使用许可、隐私说明、本地计算与加密传输范围、安全承诺及开源致谢。",
    },
    en: {
      title: "Legal & privacy | Xuanyu",
      description:
        "Licence, privacy policy, local computation and encrypted transfer scope, security notes and third-party notices for the Xuanyu site, web app and clients.",
    },
  },
  "not-found": {
    zh: {
      title: "页面未找到 | 玄语",
      description: "这个地址没有对应的页面。返回玄语首页，继续查看功能、指南或打开在线网页版。",
      noindex: true,
    },
    en: {
      title: "Page not found | Xuanyu",
      description: "No page exists at this address. Return to Xuanyu's home page to browse features, read the guide or launch the web app.",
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
    description: PAGE_SEO.home[locale].description,
    applicationCategory: "LifestyleApplication",
    applicationSubCategory: locale === "zh" ? "星图、传统术数与古籍研习" : "Astrology, classical divination and texts",
    operatingSystem: "Web, Windows 10, Windows 11, Android, HarmonyOS",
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
