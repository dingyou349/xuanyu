import { navigateAppPath } from "../routes/router";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { SafeHtml } from "@/components/shared/SafeHtml";
import { MotionContentSwap, MotionSharedPill } from "@/components/motion/MotionPrimitives";
import { BookOpen, ChevronRight, Search, Sparkles, X } from "lucide-react";
import React from "react";
import { findCanonsForTechniqueText } from "../dianshi/data/dianshiBridge";
import type { WorldCanonEntry } from "../dianshi/data/worldCanonsData";
import { requestOpenDianjiAt } from "../verify/verifyNav";
import {
  fetchTechniques,
  fetchDynasties,
  fetchCelestialTerms,
  type CelestialTermItem,
  type DynastyItem,
  type TechniqueItem,
} from "./dataService";
import { XuanShiMasterDetailSplit } from "./XuanShiMasterDetailSplit";
import { useXuanShiMobile, XuanShiMobileActionDock, XuanShiMobileBackBar } from "./XuanShiMobileShell";
import { XuanShiPageHeader } from "./XuanShiPageHeader";
import { XuanShiListSkeleton } from "./XuanShiSkeleton";
import XuanShiStar from "./XuanShiStar";
import { renderMarkdown } from "./xuanshiMarkdown";

const CAT_KIND: Record<string, string> = {
  techniques: "technique",
  dynasties: "dynasty",
  terms: "celestial_term",
};

export function spanDisp(s?: number | null, e?: number | null): string {
  if (s == null) return "";
  const f = (y?: number | null) => (Number(y) < 0 ? `前${-Number(y)}` : `${y}`);
  return `${f(s)}—${f(e)}`;
}

export interface EncyclopediaEntry {
  id?: number | string;
  slug: string;
  name: string;
  category?: string;
  span_start?: number | null;
  span_end?: number | null;
  alt_names?: string;
  one_liner?: string;
  body_html?: string;
  body_md?: string;
}

type EncyclopediaFetchResult =
  | TechniqueItem[]
  | DynastyItem[]
  | CelestialTermItem[]
  | { items?: EncyclopediaEntry[] };

interface CatDef {
  key: string;
  label: string;
  fetch: () => Promise<EncyclopediaFetchResult>;
  sub: (x: EncyclopediaEntry) => string;
}

const CATS: CatDef[] = [
  { key: "techniques", label: "术数词条", fetch: fetchTechniques, sub: (x) => x.category || "" },
  { key: "dynasties", label: "朝代词条", fetch: fetchDynasties, sub: (x) => spanDisp(x.span_start, x.span_end) },
  { key: "terms", label: "天象词条", fetch: fetchCelestialTerms, sub: (x) => x.alt_names || "" },
];

export interface XuanShiEncyclopediaProps {
  ui?: { encyclopedia?: { cat?: string } };
  openEncEntry?: { cat: "techniques" | "dynasties" | "terms" | string; slug: string } | null;
  onHome?: () => void;
  onPersist?: (subpageKey: string, patch: { cat: string }) => void;
  onOpenBook?: (bookId: string) => void;
  onSelectCanon?: (canon: WorldCanonEntry) => void;
  onAskAi?: (label: string, prompt: string) => void;
}

interface XuanShiEncyclopediaState {
  cat: string;
  data: Record<string, EncyclopediaEntry[]>;
  loading: boolean;
  err: string;
  selected: EncyclopediaEntry | null;
  filterQuery: string;
}

class XuanShiEncyclopediaInner extends React.Component<
  XuanShiEncyclopediaProps & { phone?: boolean; compactHeader?: boolean },
  XuanShiEncyclopediaState
> {
  private _loadSeq = 0;

  constructor(props: XuanShiEncyclopediaProps) {
    super(props);
    const f = (props.ui && props.ui.encyclopedia) || {};
    this.state = {
      cat: f.cat || "techniques",
      data: {},
      loading: false,
      err: "",
      selected: null,
      filterQuery: "",
    };
  }

  componentDidMount() {
    const oe = this.props.openEncEntry;
    if (oe && oe.cat) {
      this.setState({ cat: oe.cat }, () => void this.load(oe.cat, oe.slug));
    } else {
      void this.load(this.state.cat);
    }
  }

  componentDidUpdate(prevProps: XuanShiEncyclopediaProps) {
    const oe = this.props.openEncEntry;
    const prev = prevProps.openEncEntry;
    if (oe && oe.cat && (!prev || prev.cat !== oe.cat || prev.slug !== oe.slug)) {
      this.setState({ cat: oe.cat }, () => void this.load(oe.cat, oe.slug));
    }
  }

  persist() {
    this.props.onPersist?.("encyclopedia", { cat: this.state.cat });
  }

  async load(cat: string, openSlug?: string) {
    const seq = (this._loadSeq = (this._loadSeq || 0) + 1);
    let list = this.state.data[cat];
    if (!list) {
      this.setState({ loading: true, err: "" });
      try {
        const def = CATS.find((c) => c.key === cat) || CATS[0];
        const r = await def.fetch();
        if (seq !== this._loadSeq) return;
        list = Array.isArray(r) ? r : r.items || [];
        this.setState({ data: { ...this.state.data, [cat]: list }, loading: false });
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : String(e);
        this.setState({ loading: false, err: msg });
        return;
      }
    }
    if (openSlug && list) {
      const entry = list.find((m) => String(m.slug) === String(openSlug));
      if (entry) this.setState({ selected: entry });
    }
  }

  setCat(cat: string) {
    this.setState({ cat, selected: null, filterQuery: "" }, () => {
      void this.load(cat);
      this.persist();
    });
  }

  renderDetail(d: EncyclopediaEntry) {
    const phone = Boolean(this.props.phone);
    const star = (
      <XuanShiStar
        item={{
          kind: CAT_KIND[this.state.cat] || "technique",
          ref: d.slug,
          title: d.name,
          subtitle: d.category || "",
        }}
      />
    );
    const canons = findCanonsForTechniqueText(`${d.name} ${d.category || ""} ${d.one_liner || ""}`, 3);
    const openCanon = (c: WorldCanonEntry) => {
      if (c.dianjiBookId && this.props.onOpenBook) this.props.onOpenBook(c.dianjiBookId);
      else if (this.props.onSelectCanon) this.props.onSelectCanon(c);
      else if (c.dianjiBookId) {
        requestOpenDianjiAt({ bookId: c.dianjiBookId, chapter: 0 });
        navigateAppPath("/dianji");
      }
    };
    return (
      <MotionContentSwap contentKey={d.slug} offsetY={5} className="xuanshi-enc-detail">
        {phone ? (
          <XuanShiMobileBackBar backLabel="返回词条" title={d.name} onBack={() => this.setState({ selected: null })} action={star} />
        ) : (
          <div className="xuanshi-enc-detail-top">
            <ShadcnButton variant="ghost" size="sm" type="button" data-xuanshi-action className="xuanshi-link h-auto px-0" onClick={() => this.setState({ selected: null })}>
              ← 返回词条
            </ShadcnButton>
            {star}
          </div>
        )}
        <div className="xuanshi-enc-detail-hero">
          <span className="xuanshi-seal xuanshi-enc-seal is-lg" aria-hidden="true">{(d.name || "·")[0]}</span>
          <div className="min-w-0 flex-1">
            <h2 className="xuanshi-display is-h2">{d.name}</h2>
            <div className="xuanshi-enc-detail-chips">
              {d.category ? <span className="xuanshi-chip is-vermilion">{d.category}</span> : null}
              {d.span_start != null ? <span className="xuanshi-chip is-gold">{spanDisp(d.span_start, d.span_end)}</span> : null}
              {d.alt_names && d.alt_names !== "None" ? <span className="xuanshi-chip is-ink">{d.alt_names}</span> : null}
            </div>
          </div>
        </div>
        {d.one_liner ? <p className="xuanshi-enc-detail-lede">{d.one_liner}</p> : null}
        {d.body_html ? (
          <div className="xuanshi-enc-prose-card">
            <SafeHtml className="xuanshi-prose" html={d.body_html} />
          </div>
        ) : d.body_md ? (
          <div className="xuanshi-enc-prose-card">
            <SafeHtml className="xuanshi-prose" html={renderMarkdown(d.body_md)} />
          </div>
        ) : null}
        {(canons.length > 0 || this.props.onAskAi) && (
          <div className="xy-dianshi-linked-strip">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-xy-accent">关联原典 · 延伸研读</span>
              {this.props.onAskAi && !phone && (
                <ShadcnButton type="button" size="xs" variant="outline"
                  onClick={() => this.props.onAskAi?.(`词条深解 · ${d.name}`, `请用浅显白话详细解释术数/史志词条「${d.name}」（${d.one_liner || ""}），梳理它的历史来历、经典代表作与现代学习建议。`)}>
                  <Sparkles className="size-3" aria-hidden="true" /><span>问灵枢深解</span>
                </ShadcnButton>
              )}
            </div>
            {canons.length > 0 && (
              <div className="xy-dianshi-linked-cards">
                {canons.map((c) => (
                  <ShadcnButton key={c.id} variant="ghost" type="button" data-slot="glass-card"
                    className="xy-ios-glass-card xy-dianshi-linked-card h-auto flex-col items-start whitespace-normal text-left font-normal"
                    onClick={() => openCanon(c)}>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-xy-text">
                      <BookOpen className="size-3 text-xy-accent" aria-hidden="true" />《{c.title}》
                    </span>
                    <span className="text-[11.5px] leading-5 text-xy-text-secondary">{c.plainSummary}</span>
                  </ShadcnButton>
                ))}
              </div>
            )}
          </div>
        )}
        {phone && (canons.length > 0 || this.props.onAskAi) && (
          <XuanShiMobileActionDock ariaLabel="词条研读操作">
            {canons[0] && (
              <ShadcnButton type="button" size="sm" variant="outline" onClick={() => openCanon(canons[0])}>
                <BookOpen className="size-3.5" aria-hidden="true" /><span>翻开《{canons[0].title}》</span>
              </ShadcnButton>
            )}
            {this.props.onAskAi && (
              <ShadcnButton type="button" size="sm"
                onClick={() => this.props.onAskAi?.(`词条深解 · ${d.name}`, `请用浅显白话详细解释术数/史志词条「${d.name}」（${d.one_liner || ""}），梳理它的历史来历、经典代表作与现代学习建议。`)}>
                <Sparkles className="size-3.5" aria-hidden="true" /><span>问灵枢深解</span>
              </ShadcnButton>
            )}
          </XuanShiMobileActionDock>
        )}
      </MotionContentSwap>
    );
  }

  render() {
    const { cat, data, loading, err, selected, filterQuery } = this.state;
    const phone = Boolean(this.props.phone);
    const def = CATS.find((c) => c.key === cat) || CATS[0];
    const list = data[cat] || [];
    const q = filterQuery.trim().toLowerCase();
    const filteredList = q
      ? list.filter((m) =>
          [m.name, m.category, m.alt_names, m.one_liner].some((v) => String(v || "").toLowerCase().includes(q)),
        )
      : list;
    const detailView = selected ? this.renderDetail(selected) : null;

    const masterView = (
      <div className="xuanshi-enc-root">
        <XuanShiPageHeader title="词条百科" group="史料" onHome={this.props.onHome}>
          术数 · 朝代 · 天象 词条
        </XuanShiPageHeader>

        {phone ? (
          <div className="xy-xs-m-enc-cats" role="tablist" aria-label="词条分类">
            {CATS.map((c) => {
              const active = cat === c.key;
              return (
                <ShadcnButton key={c.key} variant="ghost" size="xs" type="button" role="tab" aria-selected={active}
                  className={`xy-xs-m-enc-cat-btn h-auto${active ? " is-active" : ""}`} onClick={() => this.setCat(c.key)}>
                  {active && <MotionSharedPill layoutId="xy-xs-m-enc-pill" />}
                  <span className="relative z-[1]">{c.label}</span>
                </ShadcnButton>
              );
            })}
            <span className="ml-auto self-center pr-1 text-xs text-xy-text-muted">{filteredList.length} 条</span>
          </div>
        ) : (
          <section className="xuanshi-enc-toolbar" aria-label="词条分类与检索">
            <div className="xuanshi-enc-seg" role="group" aria-label="词条分类">
              {CATS.map((c) => {
                const active = cat === c.key;
                return (
                  <ShadcnButton
                    variant="ghost"
                    size="sm"
                    motionPreset="none"
                    type="button"
                    data-xuanshi-action
                    key={c.key}
                    className={`xuanshi-enc-seg-btn xuanshi-ios-seg-btn relative isolate h-auto rounded-full border-0 bg-transparent shadow-none aria-pressed:bg-transparent aria-pressed:shadow-none hover:border-transparent ${
                      active
                        ? "is-vermilion is-active font-semibold text-xy-accent hover:bg-transparent hover:text-xy-accent"
                        : "is-ink text-xy-text-secondary hover:bg-xy-text/[0.045] hover:text-xy-text"
                    }`}
                    aria-pressed={active}
                    onClick={() => this.setCat(c.key)}
                  >
                    {active && <MotionSharedPill layoutId="xuanshi-enc-cat-pill" className="xuanshi-ios-seg-thumb" />}
                    {c.label}
                  </ShadcnButton>
                );
              })}
            </div>

            <div className="xuanshi-enc-search-box">
              <Search className="xuanshi-ov-search-ico" aria-hidden="true" />
              <ShadcnInput
                type="text"
                className="xuanshi-ov-search-input h-8 flex-1 border-0 bg-transparent px-0 text-xs shadow-none focus-visible:ring-0"
                placeholder={`快筛${def.label}…`}
                aria-label="快筛词条"
                value={filterQuery}
                onChange={(e) => this.setState({ filterQuery: e.target.value })}
              />
              {filterQuery ? (
                <ShadcnButton variant="ghost" size="icon-xs" type="button" className="size-5 text-xy-text-muted" aria-label="清除快筛" onClick={() => this.setState({ filterQuery: "" })}>
                  <X className="size-3" aria-hidden="true" />
                </ShadcnButton>
              ) : null}
            </div>

            <span className="xuanshi-enc-count">{filteredList.length} 条</span>
          </section>
        )}

        {loading ? (
          <XuanShiListSkeleton rows={6} label="载入词条…" />
        ) : err ? (
          <div className="xuanshi-ov-error">
            <div className="xuanshi-ov-error-text">词条载入失败，请稍后重试</div>
            <ShadcnButton variant="ghost" size="sm" type="button" data-xuanshi-action className="xuanshi-link h-auto p-0" onClick={() => void this.load(cat)}>
              重试
            </ShadcnButton>
          </div>
        ) : !filteredList.length ? (
          <div className="xuanshi-ov-error">
            <div className="xuanshi-ov-empty-text">{q ? `未找到包含「${filterQuery}」的词条` : "无词条"}</div>
          </div>
        ) : (
          <MotionContentSwap contentKey={cat} offsetY={5}>
            <div className={phone ? "xy-xs-m-enc-grid" : "xuanshi-enc-grid"}>
              {filteredList.map((m) => {
                const sub = def.sub(m);
                const isSelected = selected?.slug === m.slug;
                return (
                  <ShadcnButton
                    variant="ghost"
                    motionPreset="press"
                    type="button"
                    data-xuanshi-action
                    data-slot="glass-card"
                    className={`xy-ios-glass-card xuanshi-card is-link xuanshi-action-card xuanshi-enc-card h-auto w-full items-start justify-start whitespace-normal text-left font-normal${isSelected ? " is-selected" : ""}`}
                    key={m.slug || m.id}
                    onClick={() => this.setState({ selected: m })}
                  >
                    <span className="xuanshi-enc-card-inner">
                      <span className="xuanshi-seal xuanshi-enc-seal" aria-hidden="true">{(m.name || "·")[0]}</span>
                      <span className="xuanshi-enc-card-body">
                        <span className="xuanshi-enc-card-head">
                          <span className="xuanshi-display xuanshi-enc-card-name">{m.name}</span>
                          {sub && sub !== "None" ? <span className="xuanshi-chip is-ink">{sub}</span> : null}
                          <ChevronRight className="xuanshi-enc-card-arrow" aria-hidden="true" />
                        </span>
                        {m.one_liner ? <span className="xuanshi-enc-card-desc">{m.one_liner}</span> : null}
                      </span>
                    </span>
                  </ShadcnButton>
                );
              })}
            </div>
          </MotionContentSwap>
        )}
      </div>
    );
    return (
      <XuanShiMasterDetailSplit
        hasDetail={Boolean(selected)}
        master={masterView}
        detail={detailView}
        detailLabel="词条详情"
        detailKey={selected?.slug ?? null}
        onCloseDetail={() => this.setState({ selected: null })}
      />
    );
  }
}

export default function XuanShiEncyclopedia(props: XuanShiEncyclopediaProps) {
  const { phone, compactHeader } = useXuanShiMobile();
  return <XuanShiEncyclopediaInner {...props} phone={phone} compactHeader={compactHeader} />;
}
