/**
 * Typed data structures and result-group builders for XuanShiSearch.
 */

import { celestialDateWithCalendar } from "./xuanshiDate";
import { matchesUserQuery } from "../locale/scriptMode";
import type {
  CelestialEventItem,
  CelestialTermItem,
  DynastyItem,
  FigureItem,
  StoryItem,
  TechniqueItem,
  XuanShiCelestialResponse,
  XuanShiEventsResponse,
  XuanShiFiguresResponse,
  XuanxueEventItem,
} from "./dataService";

export interface SearchSelection {
  dynasty: string[];
  technique: string[];
  history: string[];
  evidence: string;
}

export interface SearchPersistState extends SearchSelection {
  q: string;
  tradition: string;
}

export type SearchRefKind = "story" | "technique" | "dynasty" | "celestial_term" | "celestial";

export interface SearchResultItem {
  id?: string;
  slug?: string;
  refKind?: SearchRefKind | "event" | "figure";
  ref?: string;
  title: string;
  sub: string;
  snip?: string;
  snipClassic?: boolean;
  chips?: string[];
}

export interface SearchResultGroup {
  key: string;
  label: string;
  total?: number;
  items: SearchResultItem[];
}

export interface SearchRefItem {
  slug: string;
  name?: string;
  title?: string;
  one_liner?: string;
  summary?: string;
  alt_names?: string;
  category?: string;
}

export interface SearchRefsBundle {
  techniques: SearchRefItem[];
  dynasties: SearchRefItem[];
  terms: SearchRefItem[];
  stories: SearchRefItem[];
}

export const EMPTY_SEL = (): SearchSelection => ({ dynasty: [], technique: [], history: [], evidence: "" });
export const GROUP_SHOW_MAX = (key: string) => (key === "events" ? 24 : 12);

export function extractArray<T>(r: T[] | { items?: T[] } | null | undefined): T[] {
  if (Array.isArray(r)) return r;
  return r && Array.isArray(r.items) ? r.items : [];
}

export function groupHit(g: SearchResultGroup | null | undefined): number {
  if (!g) return 0;
  return g.total !== undefined && Number.isFinite(Number(g.total)) ? Number(g.total) : g.items.length;
}

export function groupShown(g: SearchResultGroup | null | undefined): number {
  if (!g) return 0;
  return Math.min(g.items.length, GROUP_SHOW_MAX(g.key));
}

export function normalizeRefItems(
  input: TechniqueItem[] | DynastyItem[] | CelestialTermItem[] | StoryItem[] | { items?: SearchRefItem[] } | null | undefined,
): SearchRefItem[] {
  return extractArray(input as SearchRefItem[] | { items?: SearchRefItem[] } | null | undefined);
}

export function buildSearchGroups(args: {
  ql: string;
  evRes: Partial<XuanShiEventsResponse> | XuanxueEventItem[];
  cel: Partial<XuanShiCelestialResponse>;
  fig: Partial<XuanShiFiguresResponse>;
  refs: SearchRefsBundle;
}): SearchResultGroup[] {
  const { ql, evRes, cel, fig, refs } = args;

  const filt = (a: SearchRefItem[]) =>
    !ql
      ? []
      : (a || []).filter((x) =>
          matchesUserQuery(
            `${x.name || ""}${x.one_liner || ""}${x.alt_names || ""}${x.title || ""}`,
            ql,
            { anyScript: true },
          ),
        );

  const evItems = extractArray<XuanxueEventItem>(evRes);
  const evTotal = !Array.isArray(evRes) && evRes.total !== undefined ? evRes.total : evItems.length;
  const celList: CelestialEventItem[] = cel.events || cel.items || [];
  const figList: FigureItem[] = fig.items || [];

  const groups: SearchResultGroup[] = [
    {
      key: "events",
      label: "玄学事件",
      total: evTotal || evItems.length,
      items: evItems.map((x) => ({
        id: x.event_id,
        title: x.title,
        sub: `${x.tradition || ""}${x.dynasty ? " · " + x.dynasty : ""}${
          x.history ? " · 《" + x.history + "》" : ""
        }`,
        snip: x.modern_text || x.original_text,
        snipClassic: !x.modern_text && !!x.original_text,
        chips: [
          x.techniques ? `${x.techniques}`.split(/[;,、，]/)[0] : "",
          x.evidence === "高" ? "高证据" : "",
        ].filter(Boolean),
      })),
    },
    {
      key: "celestial",
      label: "天象",
      total: cel.total !== undefined && Number.isFinite(Number(cel.total)) ? Number(cel.total) : undefined,
      items: celList.map((x) => ({
        refKind: "celestial",
        ref: x.event_id,
        title: `${x.omen || "天象"} · ${x.dynasty || ""}`,
        sub: celestialDateWithCalendar(x) || "",
        snip: x.original,
        snipClassic: !!x.original,
      })),
    },
    {
      key: "figures",
      label: "人物列传",
      total: fig.total !== undefined && Number.isFinite(Number(fig.total)) ? Number(fig.total) : undefined,
      items: figList.map((x) => ({
        slug: x.slug,
        refKind: "figure",
        ref: x.slug,
        title: x.name,
        sub: x.dynasty || "",
        snip: x.one_liner,
      })),
    },
    {
      key: "stories",
      label: "故事专题",
      items: filt(refs.stories).map((x) => ({
        refKind: "story",
        ref: x.slug,
        title: x.title || x.name || "",
        sub: "",
        snip: x.one_liner || x.summary,
      })),
    },
    {
      key: "tech",
      label: "术数词条",
      items: filt(refs.techniques).map((x) => ({
        refKind: "technique",
        ref: x.slug,
        title: x.name || "",
        sub: x.category || "",
        snip: x.one_liner,
      })),
    },
    {
      key: "dyn",
      label: "朝代词条",
      items: filt(refs.dynasties).map((x) => ({
        refKind: "dynasty",
        ref: x.slug,
        title: x.name || "",
        sub: "",
        snip: x.one_liner,
      })),
    },
    {
      key: "terms",
      label: "天象词条",
      items: filt(refs.terms).map((x) => ({
        refKind: "celestial_term",
        ref: x.slug,
        title: x.name || "",
        sub: x.alt_names && x.alt_names !== "None" ? x.alt_names : "",
        snip: x.one_liner,
      })),
    },
  ];

  return groups.filter((g) => g.items.length > 0);
}
