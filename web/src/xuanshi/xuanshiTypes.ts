/**
 * RPC response models for XuanShi backend handlers, plus re-exports of core domain entity types.
 */

import type {
  CelestialEventItem,
  DailyPickItem,
  FacetOptionItem,
  FigureItem,
  FigureLinkItem,
  FigureStoryRef,
  StoryItem,
  StorySourceItem,
  XuanShiCounts,
  XuanShiEventFacets,
  XuanShiSummary,
  XuanxueEventItem,
} from "./xuanshiEntityTypes";

export * from "./xuanshiEntityTypes";

export interface XuanShiSummaryResponse extends XuanShiSummary {
  editorial: Record<string, number | null>;
  event_facets: XuanShiEventFacets;
  health: {
    public_data_exists: boolean;
    editorial_exists: boolean;
  };
  source?: string;
}

export interface StoryDetailResponse extends StoryItem {
  sources: StorySourceItem[];
  story?: StoryItem;
}

export interface FigureDetailResponse extends FigureItem {
  figure?: FigureItem;
  related_events?: XuanxueEventItem[];
  links?: FigureLinkItem[];
  stories?: FigureStoryRef[];
}

export interface DailyPickResponse extends DailyPickItem {
  date: string;
  daily_picks: DailyPickItem[];
  figure: FigureItem | null;
  story: StoryItem | null;
  event: XuanxueEventItem | null;
  celestial: CelestialEventItem | null;
  err?: unknown;
}

export interface CelestialSummaryResult {
  total: number;
  with_year: number;
  has_crosswalk: number;
  in_chapter: number;
  by_source: [string, number][];
  by_history: [string, number][];
  by_dynasty: [string, number][];
  by_omen: [string, number][];
  by_decade: [number, number][];
  matrix_rows: Array<{
    macro: string;
    total: number;
    cells: Array<{ omen: string; n: number }>;
  }>;
  matrix_omens: string[];
  max_decade_n: number;
  max_cell: number;
}

export interface XuanShiEventsResponse {
  items: XuanxueEventItem[];
  total: number;
  page: number;
  page_size: number;
  pages: number;
  total_pages?: number;
}

export interface XuanShiEventsMetaDynasty {
  name: string;
  icon: string;
  count: number;
  histories: Array<{ name: string; count: number }>;
}

export interface XuanShiEventsMetaResponse {
  tradition: string;
  stats: {
    total: number;
    translated: number;
    dynasties: number;
    histories: number;
  };
  all_dynasties: XuanShiEventsMetaDynasty[];
  tradition_tabs?: Array<{ key: string; label: string; count: number }>;
  counts?: XuanShiCounts;
  dynasty_cards?: FacetOptionItem[];
  traditions?: Array<{ key: string; label: string; count: number }>;
}

export interface XuanShiCelestialResponse {
  events: CelestialEventItem[];
  items: CelestialEventItem[];
  total: number;
  page: number;
  page_size: number;
  pages: number;
  total_pages?: number;
  global_summary: CelestialSummaryResult;
  filtered_summary: CelestialSummaryResult | null;
  omen_labels: string[];
}

export interface MicrochronologyEventItem {
  event_id: string;
  history: string;
  volume_no: string;
  paragraph_no?: string | number;
  period: string;
  title: string;
  original: string;
  year: number | null;
  date_phrase: string;
  era: string;
  omen: string;
  omen_raw?: string;
  interpretation: string;
  routing_theme?: string;
  subject?: string;
  target?: string;
  modern_date_disp: string;
  julian_date?: string;
  modern_precision?: string;
}

export interface MicrochronologySummary {
  by_history: Array<[string, number] | Array<string | number>>;
  by_omen: Array<[string, number] | Array<string | number>>;
  by_decade: Array<[number, number] | number[]>;
  decade_omens: Record<string, Record<string, number>>;
  total: number;
  with_year: number;
}

export interface MicrochronologyResponse {
  events: MicrochronologyEventItem[];
  items?: Array<MicrochronologyEventItem | Record<string, unknown>>;
  summary: MicrochronologySummary;
  count?: number;
  history?: string;
}

export interface CelestialTermProfileResponse {
  omen: string;
  count: number;
  dynasty_distribution: Record<string, number>;
  samples: CelestialEventItem[];
}

export interface XuanShiFiguresResponse {
  items: FigureItem[];
  figures?: FigureItem[];
  total: number;
  limit?: number;
  offset?: number;
  dynasties: Array<[string, number] | Array<string | number> | { name: string; count: number }>;
}

export interface XuanShiStoriesResponse {
  items: StoryItem[];
  total: number;
  limit?: number;
  offset?: number;
}

export interface XuanShiChannelItem {
  id: number;
  slug: string;
  name?: string;
  title?: string;
  description?: string;
  sort_order?: number;
  story_count: number;
  [key: string]: unknown;
}

export interface XuanShiSearchHit {
  _kind: "event" | "celestial" | "figure";
  [key: string]: unknown;
}

export interface XuanShiSearchResponse {
  items: XuanShiSearchHit[];
  total: number;
}
