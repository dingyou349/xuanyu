import { Button as ShadcnButton } from "@/components/ui/button";
import { Star } from "lucide-react";
import React from 'react';
import {
  fetchDaily,
  clearSearchHistory,
  getSearchHistory,
  searchHistoryFacetHint,
  type DailyPickResponse,
  type SearchHistoryEntry,
} from './dataService';
import { listBookmarks, removeBookmark, subscribeBookmarks, type BookmarkRecord } from './xuanshiBookmarks';
import { useXuanShiMobile } from './XuanShiMobileShell';

// 案头(我的)—— 对齐标准版 参考案头页：今日精选 + 私藏(收藏)+ 近探(搜索历史)+ 门径(快捷入口)+ 小贴士。
// 私藏走 xuanshiBookmarks(localStorage/in-memory, 各详情页 ☆ 写入)、近探走 localStorage 搜索历史。
const HIST_KEY = 'horosa.xuanshi.history.v1';
export const KIND_LABEL: Record<string, string> = {
  story: '故事',
  figure: '人物',
  technique: '术数',
  celestial_term: '天象',
  celestial: '天象事件',
  dynasty: '朝代',
  artifact: '研究',
  corpus: '原文',
  event: '事件',
};

function readHistoryJSON(): SearchHistoryEntry[] {
  try {
    return getSearchHistory();
  } catch {
    return [];
  }
}

// 供搜索页调用：把一次检索写入近探历史(去重 + 限 20 条)
// 连同那次检索的完整选择(传统 + 朝代/术数/史书/证据)一起存；旧条目没有 sel，重放时按老口径兜底。
export { pushSearchHistory, searchHistoryFacetHint } from './dataService';

const QUICKLINKS = [
  { label: '今日', key: 'overview' },
  { label: '玄学万象', key: 'events' },
  { label: '名家', key: 'figures' },
  { label: '术数', key: 'encyclopedia' },
  { label: '探索', key: 'search' },
];

const DESK_CHIP_PICKED =
  'is-picked border-transparent bg-transparent text-xy-accent-contrast shadow-none aria-pressed:border-transparent aria-pressed:bg-transparent aria-pressed:font-medium aria-pressed:text-xy-accent-contrast hover:border-transparent hover:bg-transparent hover:text-xy-accent-contrast';

export interface XuanShiDeskProps {
  onHome?: () => void;
  onNav?: (key: string) => void;
  onOpen?: (kind: string, ref: string | number) => void;
  onSearchHistory?: (h: SearchHistoryEntry) => void;
}

type DailyPickDisplay = DailyPickResponse & { err?: unknown };

interface XuanShiDeskState {
  bookmarks: BookmarkRecord[];
  history: SearchHistoryEntry[];
  daily: DailyPickDisplay | null;
  filter: string;
}

class XuanShiDeskInner extends React.Component<
  XuanShiDeskProps & { phone?: boolean; compactHeader?: boolean },
  XuanShiDeskState
> {
  private _unsub?: () => void;

  constructor(props: XuanShiDeskProps) {
    super(props);
    this.state = {
      bookmarks: listBookmarks(),
      history: readHistoryJSON(),
      daily: null,
      filter: 'all',
    };
  }

  componentDidMount() {
    this._unsub = subscribeBookmarks(() => {
      this.setState({ bookmarks: listBookmarks() });
    });
    fetchDaily()
      .then((d: DailyPickDisplay) => {
        if (d && !d.err && (d.title || d.blurb)) {
          this.setState({ daily: d });
        }
      })
      .catch(() => {});
  }

  componentWillUnmount() {
    if (this._unsub) {
      this._unsub();
    }
  }

  openBookmark(b: BookmarkRecord) {
    if (this.props.onOpen) {
      this.props.onOpen(b.kind, b.ref);
    }
  }

  removeBM(e: React.MouseEvent, b: BookmarkRecord) {
    if (e) {
      e.stopPropagation();
    }
    removeBookmark(b.kind, b.ref);
  }

  clearHistory() {
    clearSearchHistory();
    this.setState({ history: [] });
  }

  nav(k: string) {
    if (this.props.onNav) {
      this.props.onNav(k);
    }
  }

  render() {
    const { bookmarks, history, daily, filter } = this.state;
    // 收藏分类计数
    const counts: Record<string, number> = {};
    bookmarks.forEach((b) => {
      counts[b.kind] = (counts[b.kind] || 0) + 1;
    });
    const shown = bookmarks.filter((b) => filter === 'all' || b.kind === filter);

    const phone = Boolean(this.props.phone);
    const compactHeader = Boolean(this.props.compactHeader);

    return (
      <div>
        {!compactHeader && (
          <>
            <div className="xuanshi-crumbs">
              <ShadcnButton variant="ghost" size="compact" type="button" data-xuanshi-action className="xuanshi-crumb h-auto p-0" onClick={() => this.props.onHome && this.props.onHome()}>
                首页
              </ShadcnButton>
              <span className="xuanshi-crumb-sep">/</span>
              <span>我的</span>
            </div>
            <h1
              className="xuanshi-display is-hero"
              style={{ fontSize: 'clamp(26px, 3.4vw, 38px)' }}
            >
              案头
            </h1>
            <div className="xuanshi-section-sub" style={{ margin: '8px 0 0' }}>
              私藏 · 检索 · 今日所遇。
            </div>
          </>
        )}

        {/* 今日精选 */}
        {daily && (daily.title || daily.blurb) ? (
          <ShadcnButton variant="ghost" type="button" data-xuanshi-action
            data-slot="glass-card"
            className="xy-ios-glass-card xuanshi-card is-link xuanshi-action-card xuanshi-desk-daily h-auto w-full flex-col items-start text-left"
            style={{ margin: '20px 0 8px' }}
            onClick={() => {
              const kind = daily.pick_kind;
              const ref = daily.pick_ref;
              if (kind && ref && typeof this.props.onOpen === 'function') {
                // 原版 pick_kind/pick_ref 深链；dynasty_term 与案头书签的 dynasty 同义。
                this.props.onOpen(kind === 'dynasty_term' ? 'dynasty' : kind, ref);
                return;
              }
              this.nav('overview');
            }}
          >
            <div className="xuanshi-eyebrow" style={{ marginBottom: 4 }}>
              今日精选
            </div>
            <div className="xuanshi-display is-h2" style={{ fontSize: 18 }}>
              {daily.title}
            </div>
            {daily.blurb ? (
              <div className="xuanshi-stat-sub mt-1.5 text-[13px] leading-relaxed">
                {daily.blurb.replace('李袁天纲', '李淳风、袁天纲')}
              </div>
            ) : null}
          </ShadcnButton>
        ) : null}

        <div className="xuanshi-desk-grid">
          {/* 私藏 */}
          <section>
            <div
              style={{
                display: 'flex',
                alignItems: 'baseline',
                justifyContent: 'space-between',
                marginBottom: 14,
              }}
            >
              <h2 className="xuanshi-display is-h2" style={{ margin: 0 }}>
                私藏
              </h2>
              <span className="xuanshi-stat-sub">共 {bookmarks.length} 条</span>
            </div>
            {bookmarks.length ? (
              <>
                <div className="xuanshi-facet-chips mb-3.5">
                  <ShadcnButton variant="pill" size="xs" motionPreset="press" type="button" data-xuanshi-action
                    className={`xuanshi-fchip xuanshi-ios-chip relative isolate rounded-full${filter === 'all' ? ` is-active ${DESK_CHIP_PICKED}` : ''}`}
                    aria-pressed={filter === 'all'}
                    onClick={() => this.setState({ filter: 'all' })}
                  >
                    <span className="xuanshi-fchip-label">全部</span>
                    <span className="xuanshi-fchip-n">{bookmarks.length}</span>
                  </ShadcnButton>
                  {Object.entries(counts).map(([k, n]) => (
                    <ShadcnButton variant="pill" size="xs" motionPreset="press" type="button" data-xuanshi-action
                      key={k}
                      className={`xuanshi-fchip xuanshi-ios-chip relative isolate rounded-full${filter === k ? ` is-active ${DESK_CHIP_PICKED}` : ''}`}
                      aria-pressed={filter === k}
                      onClick={() => this.setState({ filter: k })}
                    >
                      <span className="xuanshi-fchip-label">{KIND_LABEL[k] || k}</span>
                      <span className="xuanshi-fchip-n">{n}</span>
                    </ShadcnButton>
                  ))}
                </div>
                <div
                  className={phone ? "xy-xs-m-desk-grid" : undefined}
                  style={phone ? undefined : {
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))',
                    gap: 12,
                  }}
                >
                  {shown.map((b, i) => (
                    <div
                      className="xy-ios-glass-card xuanshi-card is-link xuanshi-desk-bm-card"
                      data-slot="glass-card"
                      key={i}
                      tabIndex={0}
                      style={{ position: 'relative' }}
                      onClick={() => this.openBookmark(b)}
                      onKeyDown={(e) => {
                        if (e.target !== e.currentTarget) return;
                        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.openBookmark(b); }
                      }}
                    >
                      <span className="xuanshi-chip is-ink">{KIND_LABEL[b.kind] || b.kind}</span>
                      <ShadcnButton variant="ghost" size="icon-xs" type="button" data-xuanshi-action data-xuanshi-plain
                        title="移除收藏"
                        aria-label={`移除收藏 ${b.title || b.ref}`}
                        onClick={(e) => this.removeBM(e, b)}
                        style={{
                          position: 'absolute',
                          top: 8,
                          right: 10,
                          fontSize: 14,
                          color: 'var(--ink-muted)',
                          cursor: 'pointer',
                          lineHeight: 1,
                        }}
                      >
                        ×
                      </ShadcnButton>
                      <ShadcnButton variant="ghost" size="compact" type="button" data-xuanshi-action
                        className="xuanshi-display xuanshi-event-title-action h-auto p-0 text-left"
                        style={{ fontSize: 14, marginTop: 6, color: 'var(--ink)', lineHeight: 1.4 }}
                        onClick={(e) => { e.stopPropagation(); this.openBookmark(b); }}
                      >
                        {b.title || b.ref}
                      </ShadcnButton>
                      {b.subtitle ? (
                        <div className="xuanshi-stat-sub" style={{ fontSize: 11, marginTop: 2 }}>
                          {b.subtitle}
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div
                className="xuanshi-card"
                style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--ink-muted)' }}
              >
                <div className="mb-2.5 flex justify-center opacity-40" aria-hidden="true"><Star size={30} strokeWidth={1.5} /></div>
                <div>
                  还没有任何收藏。逛{' '}
                  <ShadcnButton variant="ghost" size="compact" type="button" data-xuanshi-action className="xuanshi-link h-auto p-0" onClick={() => this.nav('figures')}>
                    名家
                  </ShadcnButton>{' '}
                  或{' '}
                  <ShadcnButton variant="ghost" size="compact" type="button" data-xuanshi-action className="xuanshi-link h-auto p-0" onClick={() => this.nav('stories')}>
                    秘录
                  </ShadcnButton>
                  ，遇到喜欢的点 ☆ 即可收下。
                </div>
              </div>
            )}
          </section>

          {/* 右栏:近探 + 门径 + 小贴士 */}
          <aside style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div className="xy-ios-glass-card xuanshi-card" data-slot="glass-card">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'baseline',
                  justifyContent: 'space-between',
                  marginBottom: 10,
                }}
              >
                <h3 className="xuanshi-display is-h2" style={{ fontSize: 16, margin: 0 }}>
                  近探
                </h3>
                {history.length ? (
                  <ShadcnButton variant="ghost" size="compact" type="button" data-xuanshi-action className="xuanshi-link h-auto p-0" style={{ fontSize: 11 }} onClick={() => this.clearHistory()}>
                    清空
                  </ShadcnButton>
                ) : null}
              </div>
              {history.length ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {history.map((h, i) => (
                    <ShadcnButton variant="ghost" size="compact" type="button" data-xuanshi-action
                      key={i}
                      className="xuanshi-cityrow h-auto justify-start"
                      style={{ borderBottom: 'none', padding: '4px 8px', cursor: 'pointer' }}
                      onClick={() =>
                        this.props.onSearchHistory ? this.props.onSearchHistory(h) : this.nav('search')
                      }
                    >
                      <span className="xuanshi-stat-sub" style={{ fontSize: 13, color: 'var(--ink-soft)' }}>
                        {h.q}
                      </span>
                      {searchHistoryFacetHint(h) ? (
                        <span className="xuanshi-chip is-ink" style={{ marginLeft: 6 }}>
                          {searchHistoryFacetHint(h)}
                        </span>
                      ) : null}
                    </ShadcnButton>
                  ))}
                </div>
              ) : (
                <div className="xuanshi-stat-sub" style={{ fontSize: 12 }}>
                  尚无搜索历史。用左栏「
                  <ShadcnButton variant="ghost" size="compact" type="button" data-xuanshi-action className="xuanshi-link h-auto p-0" onClick={() => this.nav('search')}>
                    统一搜索
                  </ShadcnButton>
                  」全库检索。
                </div>
              )}
            </div>

            {!compactHeader && (
              <div className="xy-ios-glass-card xuanshi-card" data-slot="glass-card">
                <h3 className="xuanshi-display is-h2" style={{ fontSize: 16, margin: '0 0 12px' }}>
                  门径
                </h3>
                <div className="xuanshi-quicklinks grid grid-cols-2 gap-2">
                  {QUICKLINKS.map((l, idx) => (
                    <ShadcnButton
                      variant="outline"
                      size="sm"
                      motionPreset="press"
                      type="button"
                      data-xuanshi-action
                      key={l.key}
                      className={`xuanshi-quicklink${idx === QUICKLINKS.length - 1 && QUICKLINKS.length % 2 === 1 ? ' col-span-2' : ''}`}
                      onClick={() => this.nav(l.key)}
                    >
                      {l.label}
                    </ShadcnButton>
                  ))}
                </div>
              </div>
            )}

            <div className="xuanshi-card" style={{ background: 'var(--paper-soft)' }}>
              <span className="xuanshi-chip is-gold" style={{ marginRight: 6 }}>
                小贴士
              </span>
              <span className="xuanshi-stat-sub" style={{ fontSize: 12.5, lineHeight: 1.7 }}>
                {phone
                  ? "在故事、人物、术数或天象详情页点 ☆ 即可收藏，随时可在顶部搜索栏全库检索。"
                  : "在故事 / 人物 / 术数 / 天象 / 朝代页点 ☆ 即可收藏，用左栏「统一搜索」全库检索。"}
              </span>
            </div>
          </aside>
        </div>
      </div>
    );
  }
}

export default function XuanShiDesk(props: XuanShiDeskProps) {
  const { phone, compactHeader } = useXuanShiMobile();
  return <XuanShiDeskInner {...props} phone={phone} compactHeader={compactHeader} />;
}
