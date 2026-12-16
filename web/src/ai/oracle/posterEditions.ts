export type PosterEdition = "obsidian" | "codex" | "vermilion" | "dunhuang" | "celadon";

export interface EditionPalette {
  bg: string;
  surface: string;
  borderOuter: string;
  borderInner: string;
  ink: string;
  inkSecondary: string;
  inkMuted: string;
  accent: string;
  seal: string;
  sealText: string;
  watermark: string;
}

export const EDITION_PALETTES: Record<PosterEdition, EditionPalette> = {
  obsidian: {
    bg: "#0D0C0A",
    surface: "#151310",
    borderOuter: "rgba(213, 184, 134, 0.40)",
    borderInner: "rgba(213, 184, 134, 0.15)",
    ink: "#EDE6DA",
    inkSecondary: "#BDB4A5",
    inkMuted: "#91887A",
    accent: "#D5B886",
    seal: "#D9624D",
    sealText: "#FDF8F0",
    watermark: "rgba(213, 184, 134, 0.08)",
  },
  codex: {
    bg: "#F5F1E8",
    surface: "#FAF8F2",
    borderOuter: "#B7AC98",
    borderInner: "#DDD5C6",
    ink: "#161E1C",
    inkSecondary: "#404E49",
    inkMuted: "#6A7670",
    accent: "#0E4D40",
    seal: "#A63426",
    sealText: "#FDFBF6",
    watermark: "rgba(14, 77, 64, 0.07)",
  },
  vermilion: {
    bg: "#FAF7F0",
    surface: "#FFFFFF",
    borderOuter: "#A63426",
    borderInner: "rgba(166, 52, 38, 0.24)",
    ink: "#171A19",
    inkSecondary: "#444847",
    inkMuted: "#737775",
    accent: "#A63426",
    seal: "#A63426",
    sealText: "#FFFBF5",
    watermark: "rgba(166, 52, 38, 0.06)",
  },
  dunhuang: {
    bg: "#17110B",
    surface: "#211910",
    borderOuter: "rgba(226, 180, 96, 0.62)",
    borderInner: "rgba(226, 180, 96, 0.24)",
    ink: "#F5E9D3",
    inkSecondary: "#CBB89D",
    inkMuted: "#9F8B70",
    accent: "#E3B664",
    seal: "#C84F3B",
    sealText: "#FCF5E8",
    watermark: "rgba(227, 182, 100, 0.10)",
  },
  celadon: {
    bg: "#EAF1EC",
    surface: "#F6FAF7",
    borderOuter: "#5E8B82",
    borderInner: "rgba(54, 101, 95, 0.22)",
    ink: "#162624",
    inkSecondary: "#37504C",
    inkMuted: "#5B746F",
    accent: "#2C6760",
    seal: "#AD3F2F",
    sealText: "#FAFDFB",
    watermark: "rgba(44, 103, 96, 0.08)",
  },
};
