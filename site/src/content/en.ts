import type { SiteCopy } from "./types";

export const en: SiteCopy = {
  meta: {
    siteName: "Xuanyu Horosa",
    brandSub: "Read the sky, read yourself",
    tagline: "A quiet workbench for astrology and classical divination.",
    defaultDescription:
      "Xuanyu Horosa is a local-first workbench for astrology, Four Pillars, Zi Wei, Da Liu Ren, Qi Men, Six Lines, Tai Yi, Feng Shui and Tarot.",
    localeLabel: "English",
    htmlLang: "en",
  },
  nav: {
    features: "Features",
    guide: "Guide",
    download: "Download",
    changelog: "Changelog",
    about: "About",
    online: "Open app",
    github: "GitHub",
    menu: "Menu",
    close: "Close",
    primaryNavLabel: "Primary navigation",
    footerNavLabel: "Footer navigation",
    skipToContent: "Skip to main content",
  },
  actions: {
    download: "Download",
    downloadShort: "Download",
    online: "Open app",
    theme: "Theme",
    themeSystem: "Follow system",
    themeSystemShort: "System",
    themeInk: "Ink Night",
    themePaper: "Rice Paper",
    language: "Language",
    switchLanguage: "Switch to Chinese",
    github: "GitHub upstream repository",
    external: "opens in a new tab",
    openMenu: "Open navigation menu",
    closeMenu: "Close navigation menu",
  },
  common: {
    comingSoon: "Coming soon",
    screenshotPending: "Screenshot pending",
    screenshotPendingNote:
      "New client screenshots will be added after visual acceptance. No screenshots from the earlier project are used here.",
    status: "Status",
    learnMore: "View features",
    backHome: "Back to home",
    notFoundTitle: "No chart on this page",
    notFoundText:
      "The address may have changed, or this page does not exist yet. Return home, or continue through Features and the Guide.",
    all: "All",
  },
  status: {
    ready: "Available",
    partial: "Partly available",
    "needs-backend": "Server required",
    upcoming: "Coming soon",
  },
  statusDescription: {
    ready: "The main entry and listed capabilities are connected in the current client.",
    partial: "The main entry works, while some subpanels or result fields are still being completed.",
    "needs-backend": "Requires a server or external calculation service that is not bundled. No mock result is produced when it is missing.",
    upcoming: "An entry or shell exists, but it has not reached a usable state.",
  },
  groups: {
    命: { name: "Natal", tagline: "Natal charts and predictive work anchored to a birth moment.", index: "I" },
    卜: { name: "Divination", tagline: "Casting and interpretation anchored to a question and the present moment.", index: "II" },
    工具: { name: "Tools", tagline: "Calendars, sky maps, references and daily instruments.", index: "III" },
  },
  home: {
    heroEyebrow: "HOROSA · READ THE SKY",
    heroTitle: ["The sky and the arts of time,", "in one quiet workbench."],
    heroLead:
      "Xuanyu brings Western astrology, Chinese classical divination and historical references into one composed workspace. Restrained on the surface, accountable underneath, local by default.",
    heroBadges: ["Local-first", "No sign-up", "Offline archives"],
    primaryCta: "Download for desktop",
    secondaryCta: "Open the web app",
    platformLine: "Windows · Android · HarmonyOS",
    heroArtLabel: "Decorative fine-line astrolabe, not a UI screenshot",
    heroArtVertical: "EPHEMERIS · DIVINATION · HISTORY",
    heroScreenshotTitle: "The workbench",
    heroScreenshotCaption:
      "A new client screenshot is pending. Visual and functional acceptance is still in progress.",
    commitmentsEyebrow: "Four commitments",
    commitmentsTitle: "Get the foundations right before the style.",
    commitmentsLead:
      "Every chart comes from a real calculation. When there is no result, the interface says so.",
    commitments: [
      {
        title: "Local-first",
        text: "Connected core calculations run on your device. The online edition and server-dependent panels are labelled separately.",
      },
      {
        title: "Real computation",
        text: "Charts come from an ephemeris, a bundled engine or a configured local service, never from sample data.",
      },
      {
        title: "One workbench",
        text: "Natal arts, divination, tools and references share one navigation, without moving input between windows.",
      },
      {
        title: "Your data",
        text: "Archives stay on your device by default. Export JSON, import backups, and sign in without automatic upload.",
      },
    ],
    capabilityEyebrow: "Three domains",
    capabilityTitle: "A workbench meant for return visits, not a one-off demo.",
    capabilityLead:
      "The menu is generated from the client source. Each entry carries its real state: available, partly available, server required or coming soon.",
    capabilityViewAll: "View all features",
    capabilityCountTemplate: "{menus} menus · {subtabs} subpanels",
    galleryEyebrow: "The workbench",
    galleryTitle: "Real screens, once acceptance is complete.",
    galleryLead:
      "These are reserved frames for the new client. We do not substitute old XingQue screenshots or fabricated interfaces.",
    galleryNote:
      "Screenshots pending. Real new-client screenshots, dimensions and captions will replace these frames before launch.",
    gallery: [
      { title: "Astrology workbench", caption: "Natal chart, houses and classical side panels" },
      { title: "Four Pillars scroll", caption: "Pillars, luck cycles and hourly periods" },
      { title: "Qi Men nine palaces", caption: "Five plate layers and Shen Sha" },
      { title: "3D chart", caption: "Celestial sphere, bodies and orbits" },
    ],
    localEyebrow: "Local-first",
    localTitle: "Compute quietly. Save explicitly.",
    localLead:
      "Signing in is not a prerequisite, and uploading is not the default. Anything that leaves your device must be stated plainly in the interface.",
    localPoints: [
      { title: "Offline core", text: "Connected local engines work without a network; the online edition states when a server is required." },
      { title: "Explicit saving", text: "Results remain temporary until you choose to save them to the device or the cloud." },
      { title: "Portable backups", text: "Local archives support JSON export and import; mobile builds use the system file picker." },
      { title: "Preview before AI", text: "Selected facts reach a configured provider only after you confirm the preview and question." },
    ],
    localOnlineTitle: "Web and desktop",
    localOnlineText:
      "The web edition shares the same interface and API contract. Connected capabilities work without an account. Signing in unlocks cloud archives and never uploads local records automatically.",
    localOnlineCta: "Open the web app",
    downloadEyebrow: "Get Xuanyu",
    downloadTitle: "No public installer yet.",
    downloadLead:
      "This repository is still a development build. Windows, Android and HarmonyOS artifacts are not listed for download. Without a real file, we show no size, checksum or download button.",
    downloadStatus: "Build artifacts in preparation",
    downloadPageCta: "View platform status",
    downloadOnlineCta: "Use it online first",
    faqEyebrow: "FAQ",
    faqTitle: "The boundaries worth knowing.",
    faq: [
      {
        question: "Do I need an account?",
        answer:
          "No. Connected calculations work without signing in. An account is for capabilities that explicitly need cross-device access, and signing in never auto-uploads local records.",
      },
      {
        question: "Does it really work offline?",
        answer:
          "Connected local computations work in the client without a network, and local archives can be reviewed offline. The web edition needs a network and server. Some panels also need a local native service or an unported backend; the Features page labels each case.",
      },
      {
        question: "Where is my data stored?",
        answer:
          "By default, in local storage on the current device or browser. Data leaves the device only when you explicitly save a cloud copy or confirm an AI request. Mobile builds can export JSON backups with the system file picker.",
      },
      {
        question: "How is this related to XingQue?",
        answer:
          "Xuanyu is an independent cross-platform project built on the architecture, mathematical models and some data from the open-source XingQue project. The product you see is Xuanyu; XingQue appears only as a source and acknowledgement.",
      },
      {
        question: "Why is there no installer today?",
        answer:
          "The current version is still in local acceptance, and production signing, a public domain and release operations are incomplete. The Download page will show buttons only after real artifacts, checksums and release records exist.",
      },
      {
        question: "What is the difference between the web app and the client?",
        answer:
          "They share one interface and API contract, not two charting implementations. The client emphasizes local computation and offline archives. The web app opens the workbench directly and depends on the site's server configuration.",
      },
    ],
    closingEyebrow: "Start here",
    closingTitle: "See what it does, then decide whether to install.",
    closingText:
      "The feature list states completion honestly. The web app is available without signing up first.",
  },
  features: {
    eyebrow: "Feature index",
    title: "Every feature and its boundaries.",
    lead:
      "Browse client features by technique and availability. Some require a calculation service; the current client shows the actual results available.",
    noteTitle: "About this index",
    noteText:
      "Features draw on the original XingQue project. Descriptions follow the current client, with some entries reviewed; their status will change as work progresses.",
    sourceNote:
      "The feature index follows the client menu; availability notes include manually maintained boundaries.",
    searchLabel: "Search features",
    searchPlaceholder: "Search techniques, subpanels or capabilities…",
    clearSearch: "Clear search",
    filterLabel: "Filter by group",
    noResultsTitle: "No matching features",
    noResultsText: "Try another keyword, or switch the filter back to All.",
    subtabsLabel: "Subpanels",
    capabilitiesLabel: "Connected representative capabilities",
    statusNoteLabel: "Status note",
    countTemplate: "{menus} menus · {subtabs} subpanels",
    reviewedLabel: "Some availability notes reviewed",
    countsLabel: "Status distribution",
    statusLegendTitle: "Status legend",
    itemBackendNote:
      "This entry still depends on an unported backend and is not described as available.",
    filterStatusLabel: "Filter by status",
  },
  download: {
    eyebrow: "Download",
    title: "Download Xuanyu.",
    lead:
      "This page lists real release artifacts only. There are no public installers yet, so no download button, file size or SHA256 is shown.",
    statusBannerTitle: "Build artifacts in preparation",
    statusBannerText:
      "Windows, Android and HarmonyOS have not been released. A development build is not a public release; downloads open only after signing, notes and checksums exist.",
    currentVersionLabel: "Repository version",
    unpublishedLabel: "Not publicly released",
    publishedLabel: "Released",
    releaseDateLabel: "Release date",
    requirementsLabel: "System requirements",
    installLabel: "Installation",
    notesLabel: "Release notes",
    fileLabel: "File",
    sizeLabel: "Size",
    shaLabel: "SHA256",
    downloadButton: "Download installer",
    mirrorButton: "Mirror download",
    pendingButton: "Build artifacts in preparation",
    pendingNote: "This button stays disabled until a real file exists.",
    noArtifact: "No build artifact is registered.",
    onlineEyebrow: "Prefer not to install?",
    onlineTitle: "Open the workbench in your browser.",
    onlineText:
      "The web edition is anonymous and uses the same interface and API contract. Computation depends on the site's server configuration and states clearly when it is not ready.",
    onlineCta: "Open the web app",
    verifyTitle: "Verification and release rules",
    verifyText:
      "A release entry must contain a real file, size, SHA256 and at least one HTTPS download location. Unreleased platforms show no placeholder links.",
    verifyBullets: [
      "GitHub Releases is the primary host; the site mirror is a fallback.",
      "The displayed SHA256 must be the full lowercase digest of the published file.",
      "Download buttons are enabled only for available releases; validation rejects incomplete records.",
      "No artifact is available today, so there is no checksum to verify.",
    ],
    historyTitle: "Previous versions",
    historyEmpty: "No released versions yet.",
    historyUnsafeNote:
      "Older versions would be shown only as a fallback and clearly marked not recommended.",
    notesTitle: "Release notes",
  },
  guide: {
    eyebrow: "Guide",
    title: "From a first chart to a daily reference.",
    lead:
      "This page describes paths that exist in the current client. When a capability needs a server or is not connected, the interface says so instead of showing a simulated result.",
    tocLabel: "On this page",
    tocMobile: "Expand contents",
    screenshotLabel: "Screenshot pending",
    sections: [
      {
        id: "first-use",
        title: "First use",
        paragraphs: [
          "Xuanyu separates input, calculation and saving. Connected charts work without signing in; results remain temporary until you explicitly save them.",
        ],
        steps: [
          "Open the client, or enter the web app.",
          "Enter the birth date, time and place; check longitude and latitude when needed.",
          "Choose a technique from Natal, Divination or Tools, then verify the input preview.",
          "Calculate and read the chart and information panels. Missing values are marked as unavailable.",
          "Save to this device when you want to keep the record; saving can also wait.",
        ],
        note:
          "If a technique says Server required, the current environment lacks that service. It will not silently fall back to an estimated chart.",
        screenshot: "The first input and technique-selection screen is pending.",
      },
      {
        id: "profiles",
        title: "Birth profiles",
        paragraphs: [
          "A birth profile stores the input needed for calculation, not a platform account. You can keep several profiles, switch quickly and edit or delete each one.",
          "Before deleting a profile, check whether it contains something you need to export. Local archives exist on mobile and desktop; the host environment determines where they live.",
        ],
        bullets: [
          "Create: add a label, date, time and place, then verify timezone and coordinates.",
          "Switch: select an existing profile in the input area instead of re-entering it.",
          "Edit: a new input triggers a new calculation; old results are not silently rewritten.",
          "Delete: remove it from profile management, exporting a backup first if needed.",
        ],
      },
      {
        id: "technique",
        title: "Choosing a technique",
        paragraphs: [
          "The main menu is divided into Natal, Divination and Tools. Techniques with subpanels show tabs in the workbench, such as relationship modes or electional workbooks.",
          "Feature status is generated from the same truth table as the client. Available means the main entry is connected; Partly available means fields or panels are still being completed; Server required means the current environment lacks a service.",
        ],
        bullets: [
          "Natal: astrology, Four Pillars, Zi Wei, Seven Luminaries, Vedic, relationship charts and numerology.",
          "Divination: Three Styles, Liu Ren, Qi Men, Six Lines, Tai Yi, Feng Shui and Tarot.",
          "Tools: almanac, planetarium, 3D chart, astro database and electional astrology.",
        ],
      },
      {
        id: "workbench",
        title: "Reading the workbench",
        paragraphs: [
          "A workbench usually combines an input area, a chart, information panels and settings. On a phone these may appear step by step; on desktop they open side by side.",
          "Blank spaces, dashes and Unavailable labels are meaningful states. They mean the corresponding field has no real result, not that the page failed to load.",
        ],
        bullets: [
          "Input: profile, time, place and technique-specific parameters.",
          "Chart: bodies, houses, hexagrams, palaces or other structural results.",
          "Information panels: text, tables and interpretation entry points derived from the chart.",
          "Help and settings: the technique's instructions and display options.",
        ],
        screenshot: "The input and result areas of the workbench are pending a screenshot.",
      },
      {
        id: "save",
        title: "Saving and revisiting",
        paragraphs: [
          "A save keeps the input, complete result, core version, calculation time, technique type and notes. Local archives can later be searched, filtered and reopened.",
          "JSON backups contain local records and settings. Verify the source before importing; mobile builds use the system file picker, and size or path limits still depend on the system and browser.",
        ],
        bullets: [
          "Local archive: opens offline and can be searched by technique, time or keyword.",
          "Recycle bin: deleted records follow the recovery behavior provided by the client.",
          "Notes and tags: help organise long-term records without changing the calculation.",
          "Backup and import: export before a major update or a change of device.",
        ],
      },
      {
        id: "ai",
        title: "AI analysis",
        paragraphs: [
          "AI analysis is optional and requires a real server-side provider. Without configuration, the interface says it is unavailable; it produces no mock answer or fake history.",
          "Before sending, Xuanyu shows the fact summary and the question. Check whether it contains anything you do not want to leave the device, then decide whether to confirm.",
        ],
        bullets: [
          "Choose a source: the current chart or a saved archive.",
          "Review facts: check the chart summary, question and selected technique.",
          "Confirm: submission happens only after confirmation.",
          "Tasks and follow-ups: read history, ask a follow-up or cancel an active task.",
        ],
        note:
          "AI output can be wrong or hallucinated. It is for traditional-culture study and textual reference, not professional advice.",
      },
      {
        id: "offline",
        title: "Offline and online",
        paragraphs: [
          "Connected local computations in the client do not need a network, and local archives can be reviewed offline. The web edition uses the site's server computation and therefore needs a network and a working backend.",
          "The same technique may differ between environments. The Features page and workbench show the current state; follow the actual interface.",
        ],
        bullets: [
          "Client: local engines first; some panels call a local native service.",
          "Web edition: anonymous use, computed through the site server.",
          "Signing in: only for cloud archives and similar capabilities; no automatic local upload.",
          "Service not ready: an explicit message, never a fabricated result.",
        ],
      },
      {
        id: "privacy",
        title: "Data and privacy",
        paragraphs: [
          "Xuanyu does not ship telemetry, advertising SDKs or third-party behavioural analytics. Birth data, places, archives and notes stay local unless you save a cloud copy or confirm an AI request.",
          "You can delete local archives, clear browser storage or export your own backup. Whether a deleted record can be recovered depends on host storage and recycle-bin settings.",
        ],
        bullets: [
          "Inspect: check the current save location and record source in the archive page.",
          "Export: use a JSON backup for portable data.",
          "Delete: remove from archive management, then clear the recycle bin if needed.",
          "AI: review the scope and recipient in the fact preview first.",
        ],
      },
      {
        id: "faq",
        title: "Common questions",
        paragraphs: [
          "Installers are not publicly released. The Download page shows real release records only, so there is currently no file, size or checksum.",
          "If desktop security software raises a warning, first verify the file source and the SHA256 on the release page. There is currently no signed installer for public distribution.",
        ],
        bullets: [
          "A subpanel is missing: it may be unfinished, or need a service absent from this environment.",
          "A result says Unavailable: the field has no real data; it is not a display error.",
          "Changing devices: export a JSON backup, then import it on the new device.",
          "Updates: follow actual release notes; this page makes no promise of automatic updates.",
        ],
      },
      {
        id: "shortcuts",
        title: "Keyboard and mobile controls",
        paragraphs: [
          "Desktop uses standard keyboard focus and Tab navigation; dialogs can be closed with Escape. Individual techniques may have their own shortcuts in their help panel.",
          "Mobile uses a bottom navigation, a top back control and collapsible drawers. Controls respect safe areas and aim for touch targets of at least 44px.",
        ],
        bullets: [
          "Keyboard: Tab moves focus; Enter or Space activates a control.",
          "Dialogs: prefer the close button; Escape support depends on the host.",
          "Mobile: use the bottom navigation for Natal, Divination, Tools and Profile.",
          "Long lists: scroll the page rather than dragging a chart sideways.",
        ],
      },
    ],
  },
  changelog: {
    eyebrow: "Changelog",
    title: "Delivered in batches, not marketing cycles.",
    lead:
      "Entries list work actually completed and verified locally. No version has been publicly released; dates describe acceptance stages, not store availability.",
    currentLabel: "Current development version",
    unpublishedLabel: "Not publicly released",
    publishedLabel: "Released",
    knownIssuesTitle: "Known issues",
    releaseNoteTitle: "Release status",
    releaseNoteText:
      "This page is not a download record. Download buttons appear only after real artifacts, signing status and checksums all exist.",
    backToTop: "Back to top",
  },
  about: {
    eyebrow: "About",
    title: "An independent continuation, not a rename.",
    lead:
      "Xuanyu continues the algorithms and references accumulated by the open-source XingQue project while rebuilding for mobile, the modern web and desktop delivery. The brand and engineering are independent; the sources are credited clearly.",
    intro: [
      "Xuanyu Horosa is a local-first workbench for multiple divination systems. It places Western astrology, Chinese classical arts, calendars and historical references in one interface while preserving the source and boundary of each calculation path.",
      "The project has grown from three core comparisons into structured modules, anonymous local archives, offline review and multi-platform delivery. We fix capabilities that look present but cannot calculate before adding new entries.",
      "The current build is still in development. There is no public installer, and unfinished backend capabilities are not described as launched.",
    ],
    quote: "When there is no result, the interface should say so.",
    quoteSource: "Xuanyu design and acceptance principle",
    principlesEyebrow: "Design principles",
    principlesTitle: "Restrained, checkable, portable.",
    principles: [
      {
        title: "Truth before completeness",
        text: "A missing field is shown as unavailable and a missing service as server required. We do not fill the screen with sample charts, random output or front-end estimates.",
      },
      {
        title: "Local before cloud",
        text: "Calculations and archives stay on the device by default. Cloud features require an explicit action; signing in is not automatic sync.",
      },
      {
        title: "Reading before decoration",
        text: "Hairlines, whitespace and serif display type support long reading. The site reuses the client's Ink Night and Rice Paper palettes rather than inventing a separate marketing look.",
      },
    ],
    stackEyebrow: "Technical shape",
    stackTitle: "One contract across several hosts.",
    stackText:
      "Core, interface and data layers evolve separately. This site is a standalone static build and does not copy the charting logic; the web app is still served by the client build.",
    stack: [
      { label: "Core", value: "Rust ephemeris and divination engines, plus an independent fixed-core service" },
      { label: "Interface", value: "React 19 + TypeScript, hosted by Tauri, Android and HarmonyOS" },
      { label: "References", value: "Bundled history, astro database and calendar data for offline reading" },
      { label: "Site", value: "Vite static prerender reusing design tokens, not client code" },
    ],
    creditsEyebrow: "Open-source credits",
    creditsTitle: "Standing on public work.",
    creditsText:
      "The open-source XingQue project, its upstream algorithms, data and maintainers are essential foundations of this work. These credits do not alter the effect of any upstream licence.",
    credits: [
      {
        name: "XingQue Horosa",
        text: "Source of architecture, mathematical models, some code and historical data. Created by Zheng Dage, with design help from Xunshuang-Herakleios and improvements to the Windows workstation by Horace-Maxwell.",
        license: "AGPL-3.0-only",
      },
      {
        name: "kentang2017",
        text: "A long-running public Python library for traditional divination, underpinning Liu Ren, Qi Men, Zi Wei and related calculations.",
        license: "Per upstream notices",
      },
      {
        name: "Swiss Ephemeris",
        text: "High-precision positions for planets, the Moon, fictitious points and stars, forming the foundation of the ephemeris layer.",
        license: "AGPL-3.0-only",
      },
      {
        name: "d3-celestial / flatlib",
        text: "Celestial coordinates, constellation boundaries and classical astrology concepts; notices are retained under their respective licences.",
        license: "BSD-3-Clause / MIT",
      },
      {
        name: "Astro-Databank",
        text: "Birth data and source fields such as Rodden ratings, used for non-commercial astrological research.",
        license: "Academic / non-commercial",
      },
    ],
    statusEyebrow: "Current status",
    statusTitle: "In development, not publicly released.",
    statusText:
      "0.3.0 completed local acceptance for anonymous charts, local archives and Android / HarmonyOS emulator paths. Production signing, public downloads, a public domain and full desktop parity are still in progress.",
    upstreamNote:
      "The GitHub link in this site points to the upstream XingQue repository because Xuanyu does not yet have a separate public repository. That repository is not an official Xuanyu download page.",
  },
  legal: {
    eyebrow: "Legal & privacy",
    title: "Boundaries written in the open.",
    lead:
      "This is a concise statement for the Xuanyu site, web edition and clients. It does not replace the full licences or legal advice for your jurisdiction. The project maintainers should review it before launch.",
    updatedLabel: "Last updated",
    tocLabel: "On this page",
    tocMobile: "Expand contents",
    sections: [
      {
        id: "terms",
        title: "Licence and use",
        paragraphs: [
          "Xuanyu software is licensed under the GNU Affero General Public License, version 3 (AGPL-3.0-only). You may run, study, modify and redistribute the source under that licence, retaining upstream copyright, licence and third-party notices.",
          "Site copy, graphics and trademarks do not become available for commercial use merely because the software is open source. The Xuanyu name or a confusingly similar mark may not be used for paid endorsement, fake releases or misleading promotion without permission.",
          "The project has no public installer today. Any third-party crack, paid bundle or top-up channel is not an authorised distribution channel.",
        ],
        bullets: [
          "Core charting and traditional-culture content are for study, historical research and recreational discussion.",
          "Charts and AI text do not constitute medical, psychological, legal, investment or life advice.",
          "Upstream components remain governed by their own licences; where a conflict exists, those licences control.",
        ],
      },
      {
        id: "privacy",
        title: "Privacy policy",
        paragraphs: [
          "Xuanyu is local-first. Birth data, places, archives, notes and settings are stored on the current device or in browser storage by default. There is no default upload, behavioural profile or advertising tracking.",
          "Data leaves the device only when you explicitly save a cloud copy, sign in for cloud archives, or confirm an AI submission. Signing in does not automatically upload local records.",
          "When you choose Google sign-in or linking, Xuanyu's account service uses your Google account identifier, verified email and name to create or identify an account. The server retains the link between the two accounts. Google tokens are processed for the current identity check. You can see the linked account status in your profile.",
          "When you sign in with or link QQ, Xuanyu uses the app-specific OpenID, nickname and avatar address that QQ supplies. For LINUX DO, Xuanyu uses the forum account ID, display name and avatar address. You can sign in after authorization. If you choose to register with your email address, Xuanyu sends a verification code to that address. Provider tokens are used only for the current identity check.",
          "When you link an existing email account, Xuanyu verifies both accounts and shows a preview. After you confirm, your third-party sign-in methods and cloud archives move to the existing email account.",
          "This site uses browser localStorage only to remember theme and language preferences. It sets no analytics cookies and loads no third-party analytics, advertising or font scripts.",
          "AI analysis may send a selected chart summary and question to the server or a configured model provider. A fact preview is shown before sending; check the recipient and scope before confirming.",
        ],
      },
      {
        id: "data-flow",
        title: "Network and data transfer",
        paragraphs: [
          "The static site requests only its own HTML, CSS, JavaScript, icons and OG image. It does not contact a third-party CDN or embed third-party scripts.",
          "The web app calls a same-origin API for computation. Connected local paths in the client do not need the public internet; panels that need a local native service or a backend are labelled in the interface.",
          "External links such as GitHub and upstream project pages open only after you click them and are governed by their own privacy policies. All new-window external links use rel=\"noopener noreferrer\".",
          "Browsers and host systems may record ordinary network requests. Production deployment should use HTTPS and restrict API and admin endpoints according to the deployment notes.",
        ],
        bullets: [
          "Computation: same-origin API or a local loopback service, depending on the environment.",
          "AI: only the previewed facts and question, and only after confirmation.",
          "Downloads: published files should provide SHA256 and a real source; none are public today.",
          "Security reports: use the upstream GitHub repository's Security Advisories channel.",
        ],
      },
      {
        id: "security",
        title: "Security",
        paragraphs: [
          "This is a static site. It collects no account credentials and executes no user-uploaded code. Theme preference is written only to localStorage and is not used to identify anyone.",
          "Production deployments of the web app and clients should use HTTPS, strict cross-origin rules and least privilege. This repository includes a Caddy routing example; no public gateway is currently deployed.",
          "When no public artifact exists, we do not offer an alternative offline installer. After release, obtain files only from the real sources listed on the Download page and verify SHA256.",
        ],
        bullets: [
          "Do not save a JSON backup containing birth data on a shared computer.",
          "Do not put provider keys in the browser, site source or public configuration.",
          "Report vulnerabilities privately first; do not paste sensitive data into a public issue.",
        ],
      },
      {
        id: "open-source",
        title: "Open source and third parties",
        paragraphs: [
          "Xuanyu draws deeply on and ports architecture, mathematical models and some data from the open-source XingQue project. The full credits and upstream information are on the About page and in OPEN_SOURCE_NOTICES.md.",
          "Swiss Ephemeris is licensed under AGPL-3.0, a key reason this project uses the same licence. d3-celestial, flatlib, Astro-Databank and other data or components remain subject to their own licences and use limits.",
          "React, Three.js and other front-end components are used under licences such as MIT. This site bundles only React and Vite; it does not ship the client's charting or 3D dependencies.",
        ],
      },
      {
        id: "changes",
        title: "Changes and contact",
        paragraphs: [
          "This page was last updated on 2026-10-21. Material changes to terms, data flows or product boundaries will be reflected on the site and in the repository.",
          "There is currently no separate public Xuanyu repository or support email. For security disclosure or upstream project questions, use the XingQue GitHub repository's Security Advisories or issue channels. Do not send real birth data, keys or account credentials.",
          "If this page conflicts with a full licence, AGPL-3.0 and the applicable third-party licences control.",
        ],
      },
    ],
    upstreamTitle: "Upstream licence and full notices",
    upstreamText:
      "The full XingQue attribution, AGPL boundary and third-party list live in OPEN_SOURCE_NOTICES.md and docs/legal/ in the repository. The link below points to the upstream XingQue repository; it does not imply that Xuanyu has its own public repository.",
    upstreamLinkLabel: "View the upstream XingQue repository",
  },
  footer: {
    blurb:
      "A local-first workbench for astrology and classical divination. Real computation, explicit boundaries, portable data.",
    productTitle: "Product",
    resourcesTitle: "Resources",
    legalTitle: "Legal & privacy",
    productLinks: [
      { label: "Feature index", href: "/en/features/" },
      { label: "Guide", href: "/en/guide/" },
      { label: "Download", href: "/en/download/" },
      { label: "Changelog", href: "/en/changelog/" },
    ],
    resourceLinks: [
      { label: "Open web app", href: "/app/" },
      { label: "About & credits", href: "/en/about/" },
      { label: "GitHub upstream", href: "https://github.com/Horace-Maxwell/Horosa-Web-App-comprehensively-improved-Windows", external: true },
      { label: "Security", href: "/en/legal/#security" },
    ],
    legalLinks: [
      { label: "Terms", href: "/en/legal/#terms" },
      { label: "Privacy", href: "/en/legal/#privacy" },
      { label: "Network & data", href: "/en/legal/#data-flow" },
      { label: "Open-source notices", href: "/en/legal/#open-source" },
    ],
    versionState: "Development build · not publicly released",
    rights: "© 2026 Xuanyu Horosa",
    disclaimer: "For traditional-culture study and recreation. Not professional advice.",
    languageLabel: "Language",
    themeLabel: "Theme",
  },
};
