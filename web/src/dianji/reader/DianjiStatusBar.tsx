import type { DianjiBookSummary } from "../dianjiTypes";

export interface DianjiReadingLayoutInfo {
  short: string;
  long: string;
}

const READING_LAYOUTS: Record<string, DianjiReadingLayoutInfo> = {
  columns: {
    short: "句读：机器初步",
    long: "按原书行款还原了篇名、段落与双行小注，页边标原书叶码；句读由机器初步插入，只加标点、不改字。",
  },
  segments: {
    short: "句读：来源自带",
    long: "来源自带标点，按来源的分段编排。",
  },
  flow: {
    short: "句读：来源自带",
    long: "来源自带标点，按来源段落编排；歌诀、四柱等按行排。",
  },
  scan: {
    short: "影印本",
    long: "当前为影印本：可翻看原书扫描页，正文尚未录入。",
  },
};

const OTHER_LAYOUT: DianjiReadingLayoutInfo = {
  short: "句读：整理本",
  long: "在底本上整理了句读与分段。",
};

const MINE_LAYOUT: DianjiReadingLayoutInfo = {
  short: "云端自传",
  long: "这本书是你自行导入的个人典籍。",
};

export function readingLayoutOf(
  book: Pick<DianjiBookSummary, "layout"> | null | undefined,
  mine = false,
): DianjiReadingLayoutInfo | null {
  if (mine) return MINE_LAYOUT;
  if (!book) return null;
  return READING_LAYOUTS[book.layout] || OTHER_LAYOUT;
}

export interface DianjiStatusBarProps {
  where?: string;
  page?: string;
  punct?: DianjiReadingLayoutInfo | null;
  source?: string;
  notes?: number;
  claims?: number;
  cites?: number;
  onNotes?: () => void;
  onClaims?: () => void;
  onCites?: () => void;
}

/**
 * Bottom workbench status strip showing current reading location, original leaf,
 * punctuation provenance, base edition/source, and live counters for notes, claims,
 * and chapter AI citations.
 */
export function DianjiStatusBar({
  where,
  page,
  punct,
  source,
  notes = 0,
  claims = 0,
  cites = 0,
  onNotes,
  onClaims,
  onCites,
}: DianjiStatusBarProps) {
  return (
    <footer
      className="xy-dj-statusbar xy-dj-statusbar-folio"
      role="group"
      aria-label="当前位置与出处"
      data-testid="dianji-status-bar"
    >
      <div className="xy-dj-statusbar-left">
        {where && (
          <span className="xy-dj-statusbar-where xuanyu-script-keep" title={where}>
            {where}
          </span>
        )}
        {page && (
          <span className="xy-dj-statusbar-item xy-dj-statusbar-leaf xy-telemetry-num" title={`原书${page}`}>
            {page}
          </span>
        )}
        {punct && (
          <span className="xy-dj-statusbar-item xy-dj-statusbar-subtle" title={punct.long}>
            {punct.short}
          </span>
        )}
        {source && (
          <span className="xy-dj-statusbar-src xy-dj-statusbar-subtle xuanyu-script-keep" title={source}>
            {source}
          </span>
        )}
      </div>

      <div className="xy-dj-statusbar-right">
        {notes > 0 && (
          <button
            type="button"
            className="xy-dj-statusbar-btn"
            onClick={onNotes}
            title="在右侧栏打开「笔记」"
          >
            本书笔记 <span className="xy-telemetry-num">{notes}</span>
          </button>
        )}
        {claims > 0 && (
          <button
            type="button"
            className="xy-dj-statusbar-btn"
            onClick={onClaims}
            title="在右侧栏查看本书起过的断语"
          >
            本书断语 <span className="xy-telemetry-num">{claims}</span>
          </button>
        )}
        {cites > 0 && (
          <button
            type="button"
            className="xy-dj-statusbar-btn"
            onClick={onCites}
            title="在右侧栏打开「引用」"
          >
            本卷被引 <span className="xy-telemetry-num">{cites}</span> 处
          </button>
        )}
      </div>
    </footer>
  );
}
