/**
 * Core domain entity types for XuanShi datasets and user state.
 */

export interface XuanShiCounts {
  xuanxue_events: number;
  celestial_events: number;
  map_points: number;
  figures_total: number;
  stories_count: number;
  techniques_count: number;
  dynasties_count: number;
  celestial_terms_count: number;
  histories_count: number;
}

export interface XuanShiEventFacets {
  dynasties: Array<[string, number]>;
  histories: Array<[string, number]>;
  techniques: Array<[string, number]>;
  traditions: Array<[string, number]>;
  [key: string]: Array<[string, number]> | undefined;
}

export interface XuanShiSummary {
  counts: XuanShiCounts;
  events_by_tradition: Record<string, number>;
  histories: string[];
  editorial?: Record<string, number | null>;
  event_facets?: XuanShiEventFacets;
  health?: {
    public_data_exists: boolean;
    editorial_exists: boolean;
  };
}

export interface TechniqueItem {
  id: number;
  slug: string;
  name: string;
  pinyin: string;
  alt_names?: string;
  category: string;
  one_liner: string;
  body_md: string;
  cover_icon: string;
  accent_color: string;
}

export interface CelestialTermItem {
  id: number;
  slug: string;
  name: string;
  alt_names?: string;
  one_liner: string;
  body_md: string;
  cover_icon: string;
  accent_color: string;
  catalog_omen_canonical: string;
}

export interface DynastyItem {
  id: number;
  slug: string;
  name: string;
  span_start: number;
  span_end: number;
  one_liner: string;
  body_md: string;
  cover_icon: string;
  accent_color: string;
  catalog_macro: string;
}

export interface StorySourceItem {
  citation_label?: string;
  source_kind?: string;
  source_ref?: string;
  note?: string;
  [key: string]: unknown;
}

export interface StoryItem {
  id: number;
  slug: string;
  title: string;
  subtitle?: string;
  summary: string;
  body_md: string;
  cover_icon: string;
  accent_color: string;
  channel_id: number;
  channel_name?: string;
  difficulty?: string;
  status?: string;
  primary_figure_slug?: string;
  primary_technique_slug?: string;
  dynasty?: string;
  period_label?: string;
  reading_minutes?: number;
  sources?: StorySourceItem[];
}

export interface FigureLinkItem {
  target_kind?: string;
  target_ref?: string;
  relation?: string;
  note?: string;
  [key: string]: unknown;
}

export interface FigureStoryRef {
  slug: string;
  title?: string;
  name?: string;
  subtitle?: string;
  dynasty?: string;
}

export interface FigureItem {
  id: number;
  slug: string;
  name: string;
  pinyin?: string;
  alt_names?: string;
  dynasty?: string;
  birth_year?: number | null;
  death_year?: number | null;
  one_liner?: string;
  biography_md?: string;
  biography_html?: string;
  cover_icon?: string;
  accent_color?: string;
  catalog_tag_value?: string;
  status?: string;
  has_bio?: boolean;
  related_events?: XuanxueEventItem[];
  links?: FigureLinkItem[];
  stories?: FigureStoryRef[];
  _err?: string;
}

export interface XuanxueEventRef {
  event_id: string;
  tradition?: string;
  history?: string;
  volume_no?: string;
  volume?: string;
  title?: string;
  period?: string;
  dynasty?: string;
  evidence?: string;
  techniques?: string;
}

export interface XuanxueEventItem {
  event_id: string;
  tradition: string;
  history?: string;
  volume_no?: string;
  volume?: string;
  citation?: string;
  title: string;
  period?: string;
  region?: string;
  dynasty?: string;
  operators?: string;
  consultants?: string;
  targets?: string;
  techniques?: string;
  trigger?: string;
  procedure?: string;
  outcome?: string;
  evidence?: string;
  original_text?: string;
  modern_text?: string;
  dianjing?: string;
  mifa?: string;
  reading?: string;
  version_risk?: string;
  reliability_note?: string;
  cross_ref?: string;
  corpus?: string;
  genre?: string;
  paragraph_no?: number | null;
  modern_date?: string | null;
  modern_date_disp?: string | null;
  modern_precision?: string | null;
  julian_date?: string | null;
  year?: number | string | null;
  same_dyn?: XuanxueEventRef[];
  same_hist?: XuanxueEventRef[];
  related?: XuanxueEventRef[];
}

export interface CelestialEventItem {
  event_id: string;
  history?: string;
  volume_no?: string;
  paragraph_no?: string | number | null;
  row_index?: number;
  citation?: string;
  date_phrase?: string;
  era?: string;
  year?: number | string | null;
  dynasty?: string;
  omen?: string;
  omen_raw?: string;
  subject?: string;
  action?: string;
  target?: string;
  original?: string;
  modern?: string;
  modern_date?: string;
  modern_date_disp?: string;
  modern_precision?: string;
  interpretation?: string;
  has_crosswalk?: boolean | number | string;
  in_chapter?: boolean | number;
  source?: string;
  source_label?: string;
  julian_date?: string;
}

export interface DailyPickItem {
  date_key: string;
  pick_kind: string;
  pick_ref: string;
  title: string;
  blurb?: string;
  note?: string;
}

export interface CoreBundle {
  summary: XuanShiSummary;
  techniques: TechniqueItem[];
  celestial_terms: CelestialTermItem[];
  dynasty_terms: DynastyItem[];
  stories: StoryItem[];
  daily_picks: DailyPickItem[];
  daily_pick?: DailyPickItem;
  top_figures: FigureItem[];
  featured_events: XuanxueEventItem[];
  featured_celestial: CelestialEventItem[];
}

export interface BookmarkItem {
  kind: "figure" | "event" | "celestial" | "story" | "technique" | "dynasty";
  ref: string;
  title: string;
  subtitle?: string;
  ts: number;
}

export interface SearchHistorySelection {
  tradition?: string;
  q?: string;
  dynasty?: string[];
  technique?: string[];
  history?: string[];
  evidence?: string;
}

export interface SearchHistoryEntry {
  q: string;
  tradition?: string;
  dynasty?: string;
  ts: number;
  sel?: SearchHistorySelection;
}

export interface MapPointItem {
  modern: string;
  lng: number;
  lat: number;
  lon?: number;
  count: number;
  events_count?: number;
  count_all?: number;
  ancient_names: string[];
  dynasties?: string[];
  by_period: Record<string, number>;
  by_history: Record<string, number>;
}

export interface MapData {
  points: MapPointItem[];
  total: number;
  /** Offline metadata. Null means only a bundled excerpt was available. */
  all_total?: number | null;
}

export interface PersonNodeItem {
  id: string;
  weight: number;
  name?: string;
  dynasty?: string;
  count?: number;
}

export interface PersonEdgeItem {
  source: string;
  target: string;
  weight: number;
}

export interface PersonsGraphData {
  nodes: PersonNodeItem[];
  edges: PersonEdgeItem[];
  count: number;
  edgeCount: number;
  partial?: true;
}

export interface TimelineSeriesItem {
  macro: string;
  sort_order?: number;
  span_start: number;
  span_end: number;
  total: number;
}

export type TimelineMatrixRow = Record<string, string | number | undefined>;

export interface TimelineData {
  total: number;
  classified: number;
  unclassified: number;
  series: TimelineSeriesItem[];
  matrix: TimelineMatrixRow[];
  top_techs: string[];
  drilldown?: XuanxueEventItem[];
}

export interface DecadeOmensData {
  decades: number[];
  series: { omen: string; name: string; data: number[] }[];
  top_omens: string[];
  omens?: string[];
}

export interface FacetOptionItem {
  value?: string;
  name?: string;
  count: number;
}

export interface FacetsData {
  tradition?: string;
  total_matched?: number;
  traditions: { key: string; label: string; count: number }[];
  options: {
    dynasty: FacetOptionItem[];
    technique: FacetOptionItem[];
    history: FacetOptionItem[];
    evidence: FacetOptionItem[];
  };
  totals: { xuanxue_events: number; corpus_paragraphs: number };
}
