import { BookPlus, Check, Copy, Trash2 } from "lucide-react";
import { Button } from "../../components/ui/button";
import { SegmentedControl } from "../../components/ui/segmented-control";
import {
  DIANJI_CITE_FORMAT_LABELS,
  DIANJI_CITE_FORMATS,
  type DianjiChapterCiteItem,
} from "../dianjiCite";
import type { CiteFormatKey } from "../dianjiText";

export interface DianjiChapterCitationRow {
  id: string;
  key: string;
  from: number;
  to: number;
  fromNo: number;
  toNo: number;
  name: string;
  citeNo: number;
  active: boolean;
}

/**
 * Merges per-paragraph citation backlinks (`listChapterCiteRecs().byPara`) into one row
 * per cited AI material with display paragraph number ranges.
 */
export function chapterCitationList(
  citeRecs: Record<number, DianjiChapterCiteItem[]> | null | undefined,
  nums?: readonly number[],
): DianjiChapterCitationRow[] {
  const byId = new Map<string, Omit<DianjiChapterCitationRow, "fromNo" | "toNo">>();
  Object.keys(citeRecs || {})
    .map(Number)
    .filter((p) => Number.isInteger(p))
    .sort((a, b) => a - b)
    .forEach((p) => {
      (citeRecs?.[p] || []).forEach((r) => {
        const existing = byId.get(r.materialId);
        if (existing) {
          existing.to = Math.max(existing.to, p);
          if (r.active) existing.active = true;
          return;
        }
        byId.set(r.materialId, {
          id: r.materialId,
          key: r.key,
          from: p,
          to: p,
          name: r.name || "",
          citeNo: r.citeNo,
          active: Boolean(r.active),
        });
      });
    });
  const noOf = (p: number) => (nums && nums[p]) || p + 1;
  return Array.from(byId.values())
    .sort((a, b) => a.from - b.from || a.to - b.to)
    .map((x) => ({ ...x, fromNo: noOf(x.from), toNo: noOf(x.to) }));
}

export interface DianjiCitePanelProps {
  whole: boolean;
  wholeCited: boolean;
  citeDisabled?: boolean;
  onCiteWhole: () => void;
  citations: readonly DianjiChapterCitationRow[];
  onOpenPara: (paraIdx: number) => void;
  onUncite?: (citeKey: string) => void;
  citeFormat: CiteFormatKey;
  onCiteFormat: (fmt: CiteFormatKey) => void;
  preview?: string;
  onCopyPreview?: () => void;
}

export function DianjiCitePanel({
  whole,
  wholeCited,
  citeDisabled = false,
  onCiteWhole,
  citations,
  onOpenPara,
  onUncite,
  citeFormat,
  onCiteFormat,
  preview,
  onCopyPreview,
}: DianjiCitePanelProps) {
  return (
    <div className="xy-dj-cites" data-testid="dianji-cite-panel">
      {whole && (
        <section className="xy-dj-cites-sec">
          <h4 className="xy-dj-cites-h">整卷参考</h4>
          <Button
            size="xs"
            variant={wholeCited ? "secondary" : "default"}
            disabled={citeDisabled}
            aria-pressed={wholeCited}
            onClick={onCiteWhole}
            className="w-full justify-center"
          >
            {wholeCited ? (
              <>
                <Check className="size-3.5" /> 整卷已在参考里 · 移出
              </>
            ) : (
              <>
                <BookPlus className="size-3.5" /> 整卷加入 AI 分析的参考
              </>
            )}
          </Button>
          <p className="xy-dj-side-hint">
            加入后去「AI 分析」提问，模型会依据这一卷原文作答并标注出处。若只需引用单段，可在段落操作栏点击加入参考。
          </p>
        </section>
      )}

      <section className="xy-dj-cites-sec" aria-label="本卷引进 AI 分析的原文">
        <h4 className="xy-dj-cites-h">
          <span>本卷引进 AI 分析的原文</span>
          <span className="xy-telemetry-num" aria-hidden="true">
            {citations.length}
          </span>
          <span className="sr-only">，{citations.length} 处</span>
        </h4>
        {citations.length > 0 ? (
          <ul className="xy-dj-cites-list">
            {citations.map((x) => (
              <li key={x.id} className="xy-dj-cites-item">
                <button
                  type="button"
                  className="xy-dj-cites-jump"
                  onClick={() => onOpenPara(x.from)}
                  title="跳到被引用的这一段"
                >
                  <div className="xy-dj-cites-meta">
                    <span className="xy-dj-cites-no xy-telemetry-num">
                      {x.fromNo === x.toNo ? `第 ${x.fromNo} 段` : `第 ${x.fromNo}–${x.toNo} 段`}
                    </span>
                    {x.active && <span className="xy-dj-cites-live">现在在参考里</span>}
                  </div>
                  <div className="xy-dj-cites-name xuanyu-script-keep">
                    {x.citeNo ? `〔典${x.citeNo}〕` : ""}
                    {x.name}
                  </div>
                </button>
                {x.active && onUncite && (
                  <button
                    type="button"
                    className="xy-dj-cites-uncite"
                    aria-label={`移出引文 ${x.name}`}
                    title="从 AI 分析参考中移出"
                    onClick={() => onUncite(x.key)}
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="xy-dj-side-hint">这一卷还没有原文引进 AI 分析。</p>
        )}
      </section>

      <section className="xy-dj-cites-sec" aria-label="复制出处的写法">
        <h4 className="xy-dj-cites-h">复制出处的写法</h4>
        <SegmentedControl<CiteFormatKey>
          ariaLabel="复制出处的写法"
          fullWidth
          value={citeFormat}
          onValueChange={onCiteFormat}
          options={DIANJI_CITE_FORMATS.map((k) => ({
            value: k,
            label: DIANJI_CITE_FORMAT_LABELS[k],
          }))}
        />
        {preview && (
          <figure className="xy-dj-cites-sample">
            <figcaption className="sr-only">按当前读到的段落生成的引文示例</figcaption>
            <pre className="xy-dj-cites-preview xuanyu-script-keep">{preview}</pre>
            {onCopyPreview && (
              <div className="mt-1.5 flex justify-end">
                <Button size="xs" variant="ghost" onClick={onCopyPreview}>
                  <Copy className="size-3" /> 复制示例
                </Button>
              </div>
            )}
          </figure>
        )}
        <p className="xy-dj-side-hint">
          划词或段落复制引文时按此格式生成，与排版工坊中的引文格式保持同步。
        </p>
      </section>
    </div>
  );
}
