export interface DianjiSourceInfo {
  provider: string | null;
  name: string;
  url: string | null;
  license: string | null;
  licenseUrl: string;
  retrieved: string | null;
}

export interface DianjiScanVolume {
  file: string;
  pages: number;
  title?: string;
}

export interface DianjiBookSummary {
  id: string;
  title: string;
  author: string | null;
  dynasty: string | null;
  era: string;
  category: string;
  completeness: string | null;
  completenessLabel: string;
  charCount: number;
  chapterCount: number;
  provider: string | null;
  source: DianjiSourceInfo;
  edition: string | null;
  editionNote: string | null;
  caveats: string[];
  readingStatus: string | null;
  punctuationStatus: string | null;
  figureCount: number;
  missingFigureCount: number;
  layout: string;
  headCount: number;
  scanPages: number;
  scans?: DianjiScanVolume[];
}

export interface DianjiCategoryStat {
  name: string;
  count: number;
}

export interface DianjiCatalogResponse {
  categories: DianjiCategoryStat[];
  books: DianjiBookSummary[];
  totals: { books: number; chapters: number; chars: number };
  generated: string;
}

export interface DianjiOutlineHeading {
  t: string;
  para: number;
  lv: number;
}

export interface DianjiChapterMeta {
  idx: number;
  title: string;
  charCount: number;
  heads?: DianjiOutlineHeading[];
}

export interface DianjiBookDetail extends DianjiBookSummary {
  chapters: DianjiChapterMeta[];
}

export interface DianjiBlock {
  k: "p" | "h" | "by" | "n" | "v" | "f" | "fig" | "tbl" | string;
  t?: string;
  lv?: number;
  ind?: number | boolean;
  missing?: boolean;
  lines?: string[];
  rows?: string[][];
  pb?: Array<[number, string]>;
  img?: string;
}

export interface DianjiBasePage {
  id: string;
  lines: string[];
}

export type DianjiLayer = "reading" | "base" | "both";
export type DianjiShelfSort = "cat" | "recent" | "title" | "author" | "comp" | "chars" | "vol";
export type DianjiShelfSortDir = "asc" | "desc";
export type DianjiInspectorTab = "entities" | "connections" | "notes" | "cite" | "find" | "book";

export interface DianjiNoteAiLink {
  materialId: string;
  question: string;
  excerpt: string;
  at: number;
}

export interface DianjiChapterResponse {
  bookId: string;
  idx: number;
  title: string;
  charCount: number;
  layer: DianjiLayer;
  firstPage: string;
  outline: DianjiOutlineHeading[];
  blocks?: DianjiBlock[];
  reading?: string[];
  base?: string[];
  basePages?: DianjiBasePage[];
}

export interface DianjiSearchHit {
  bookId: string;
  bookTitle: string;
  category: string;
  era: string;
  dynasty: string | null;
  author: string | null;
  chapter: number;
  chapterTitle: string;
  paragraph: number;
  head: string;
  page: string;
  inNote: boolean;
  inHeading: boolean;
  before: string;
  match: string;
  after: string;
  count: number;
}

export interface DianjiSearchBookGroup {
  id: string;
  title: string;
  category: string;
  era: string;
  dynasty: string | null;
  author: string | null;
  hits: number;
  items: Array<{
    chapter: number;
    chapterTitle: string;
    paragraph: number;
    page: string;
    head: string;
    inNote: boolean;
    before: string;
    match: string;
    after: string;
  }>;
}

export interface DianjiParaText {
  bookId: string;
  chapter: number;
  chapterTitle: string;
  paragraph: number;
  no: number;
  kind: string;
  head: string;
  text: string;
}

export interface DianjiSearchResponse {
  queries: string[];
  totalHits: number;
  totalParas?: number;
  bookHits: number;
  offset: number;
  sort?: "relevance" | "era" | "book";
  bodyOnly?: boolean;
  hits: DianjiSearchHit[];
  books: DianjiSearchBookGroup[];
  facets: {
    category: Array<{ name: string; count: number }>;
    era: Array<{ name: string; count: number }>;
    book: Array<{ id: string; title: string; count: number }>;
  };
  titleHits: Array<{
    id: string;
    title: string;
    author: string | null;
    dynasty: string | null;
    category: string;
  }>;
  also?: string[][];
  paraTexts?: DianjiParaText[];
  textsTruncated?: boolean;
  truncated: boolean;
  elapsedMs: number;
}

export interface DianjiAboutProvider {
  key: string;
  name: string;
  url: string;
  license: string;
  note: string;
  books: number;
}

export interface DianjiAboutResponse {
  license: string;
  licenseUrl: string;
  statement: string;
  providers: DianjiAboutProvider[];
  readingLayerNote: string;
  totals: { books: number; chapters: number; chars: number };
  generated: string;
}

export interface DianjiSearchOptions {
  q: string;
  category?: string;
  book?: string;
  books?: string[];
  categories?: string[];
  eras?: string[];
  sort?: "relevance" | "era" | "book";
  bodyOnly?: boolean;
  exact?: boolean;
  offset?: number;
  limit?: number;
  perBook?: number;
  also?: string[];
  texts?: number;
}
