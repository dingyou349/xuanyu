import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import React, { useState, useEffect, useRef } from 'react';
import { fetchFacets, formatCount, getFacetsData, type FacetOptionItem } from './dataService';

const TRAD_ZHENGSHI = '正史';
const TRAD_YEZAI = '野载';

export interface FacetSelection {
  tradition: string;
  q: string;
  dynasty: string[];
  technique: string[];
  history: string[];
  evidence: string;
}

const EMPTY_SEL = (): { dynasty: string[]; technique: string[]; history: string[]; evidence: string } => ({
  dynasty: [],
  technique: [],
  history: [],
  evidence: '',
});

const EXAMPLES: { label: string; cfg: Partial<FacetSelection> }[] = [
  { label: '袁天纲', cfg: { q: '袁天纲' } },
  { label: '扶乩', cfg: { q: '扶乩' } },
  { label: '彗孛', cfg: { q: '彗孛' } },
  { label: '唐 × 星占', cfg: { dynasty: ['唐'], technique: ['星占'] } },
  { label: '宋 × 太一', cfg: { dynasty: ['宋'], technique: ['太一'] } },
  { label: '高证据条目', cfg: { evidence: '高' } },
  { label: '野载 · 志怪', cfg: { tradition: TRAD_YEZAI, dynasty: ['志怪笔记'] } },
  { label: '野载 × 冥报', cfg: { tradition: TRAD_YEZAI, technique: ['冥报'] } },
];

export interface XuanShiFacetSearchProps {
  tradition?: string;
  q?: string;
  sel?: Partial<FacetSelection>;
  onSearch?: (sel: FacetSelection) => void;
}

const XuanShiFacetSearch: React.FC<XuanShiFacetSearchProps> = ({
  tradition: initialTradition = TRAD_ZHENGSHI,
  q: initialQ = '',
  sel: initialSel,
  onSearch,
}) => {
  const [tradition, setTraditionState] = useState<string>(initialTradition);
  const [q, setQState] = useState<string>(initialQ);
  const [sel, setSel] = useState({ ...EMPTY_SEL(), ...(initialSel || {}) });

  // 初始不显示固定计数；数据加载后再填真实值（缺失显示「—」）。
  const [traditions, setTraditions] = useState<{ key: string; label: string; count?: number }[]>([
    { key: TRAD_ZHENGSHI, label: '正史玄学' },
    { key: TRAD_YEZAI, label: '野载玄学' },
  ]);
  const [options, setOptions] = useState<{
    dynasty: { name: string; count: number }[];
    technique: { name: string; count: number }[];
    history: { name: string; count: number }[];
    evidence: { name: string; count: number }[];
  }>({
    dynasty: [],
    technique: [],
    history: [],
    evidence: [],
  });
  const [totals, setTotals] = useState<{ xuanxue_events?: number; corpus_paragraphs?: number }>({});
  const [loading, setLoading] = useState<boolean>(true);

  const reqSeq = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isYezai = tradition === TRAD_YEZAI;
  const groupLabel = isYezai ? '语料' : '朝代';
  const bookLabel = isYezai ? '典籍' : '史书';

  const reload = async (curTradition = tradition, curQ = q, curSel = sel) => {
    const seq = ++reqSeq.current;
    setLoading(true);
    try {
      let r = await fetchFacets({
        tradition: curTradition,
        q: curQ && curQ.trim() ? curQ.trim() : undefined,
        dynasty: curSel.dynasty,
        technique: curSel.technique,
        history: curSel.history,
        evidence: curSel.evidence || undefined,
      });
      if (!r || !r.options) {
        r = await getFacetsData();
      }
      if (seq !== reqSeq.current) return;
      if (r) {
        if (r.traditions) setTraditions(r.traditions);
        if (r.options) {
          const norm = (arr?: FacetOptionItem[]) =>
            (arr || []).map((item) => ({
              name: item.name || item.value || '',
              count: typeof item.count === 'number' ? item.count : 0,
            }));
          setOptions({
            dynasty: norm(r.options.dynasty),
            technique: norm(r.options.technique),
            history: norm(r.options.history),
            evidence: norm(r.options.evidence),
          });
        }
        if (r.totals) setTotals(r.totals);
      }
      setLoading(false);
    } catch {
      if (seq === reqSeq.current) setLoading(false);
    }
  };

  useEffect(() => {
    reload();
    return () => {
      reqSeq.current += 1;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    if (initialTradition && initialTradition !== tradition) {
      setTraditionState(initialTradition);
      reload(initialTradition, q, sel);
    }
  }, [initialTradition]);

  const scheduleReload = (nextTrad = tradition, nextQ = q, nextSel = sel) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => reload(nextTrad, nextQ, nextSel), 160);
  };

  const handleSetTradition = (key: string) => {
    if (key === tradition) return;
    const nextSel = EMPTY_SEL();
    setTraditionState(key);
    setSel(nextSel);
    setQState('');
    reload(key, '', nextSel);
  };

  const toggleFacet = (dim: 'dynasty' | 'technique' | 'history', val: string) => {
    const arr = [...sel[dim]];
    const idx = arr.indexOf(val);
    if (idx >= 0) arr.splice(idx, 1);
    else arr.push(val);
    const nextSel = { ...sel, [dim]: arr };
    setSel(nextSel);
    scheduleReload(tradition, q, nextSel);
  };

  const handleSetEvidence = (val: string) => {
    const next = sel.evidence === val ? '' : val;
    const nextSel = { ...sel, evidence: next };
    setSel(nextSel);
    scheduleReload(tradition, q, nextSel);
  };

  const handleSetQ = (val: string) => {
    setQState(val);
    scheduleReload(tradition, val, sel);
  };

  const hasAnyFilter = () => {
    return !!(q.trim() || sel.dynasty.length || sel.technique.length || sel.history.length || sel.evidence);
  };

  const clearAll = () => {
    const nextSel = EMPTY_SEL();
    setQState('');
    setSel(nextSel);
    reload(tradition, '', nextSel);
  };

  const getSelection = (): FacetSelection => ({
    tradition,
    q: q.trim(),
    dynasty: [...sel.dynasty],
    technique: [...sel.technique],
    history: [...sel.history],
    evidence: sel.evidence,
  });

  const submitSearch = (e?: React.FormEvent) => {
    if (e && e.preventDefault) e.preventDefault();
    if (onSearch) onSearch(getSelection());
  };

  const applyPreset = (cfg: Partial<FacetSelection>) => {
    const nextTrad = cfg.tradition || TRAD_ZHENGSHI;
    const nextSel = {
      ...EMPTY_SEL(),
      dynasty: cfg.dynasty ? [...cfg.dynasty] : [],
      technique: cfg.technique ? [...cfg.technique] : [],
      history: cfg.history ? [...cfg.history] : [],
      evidence: cfg.evidence || '',
    };
    const nextQ = cfg.q || '';
    setTraditionState(nextTrad);
    setQState(nextQ);
    setSel(nextSel);
    reload(nextTrad, nextQ, nextSel);
    if (onSearch) {
      onSearch({
        tradition: nextTrad,
        q: nextQ.trim(),
        ...nextSel,
      });
    }
  };

  const renderFacetRow = (
    label: string,
    dim: 'dynasty' | 'technique' | 'history' | 'evidence',
    opts: { name: string; count: number }[],
    isEvidence = false
  ) => {
    const scroll = dim === 'history' && (opts || []).length > 18;
    return (
      <div className="xuanshi-facet-row" key={dim}>
        <span className="xuanshi-facet-key">{label}</span>
        <div className={`xuanshi-facet-chips${scroll ? ' is-scroll' : ''}`}>
          {(opts || []).map((o) => {
            const active =
              dim === 'evidence'
                ? sel.evidence === o.name
                : (sel[dim] || []).indexOf(o.name) >= 0;
            const zero = o.count === 0 && !active;
            const lbl = dim === 'history' ? `《${o.name}》` : isEvidence ? `${o.name}证据` : o.name;
            return (
              <ShadcnButton unstyled
                type="button"
                key={dim + '-' + o.name}
                className={`xuanshi-fchip${active ? ' is-active xy-solid-primary' : ''}${zero ? ' is-zero' : ''}`}
                aria-pressed={active}
                onClick={() => (dim === 'evidence' ? handleSetEvidence(o.name) : toggleFacet(dim, o.name))}
              >
                <span className="xuanshi-fchip-label">{lbl}</span>
                <span className="xuanshi-fchip-n">{o.count}</span>
              </ShadcnButton>
            );
          })}
        </div>
      </div>
    );
  };

  const zs: { count?: number } = traditions.find((t) => t.key === TRAD_ZHENGSHI) || {};
  const ye: { count?: number } = traditions.find((t) => t.key === TRAD_YEZAI) || {};

  return (
    <div className="xuanshi-facet-search">
      <div style={{ marginBottom: 14 }}>
        <h2 className="xuanshi-display is-h2" style={{ margin: 0 }}>检索</h2>
        <div className="xuanshi-stat-sub" style={{ marginTop: 4, fontSize: '12.5px' }}>
          正史玄学 <b>{formatCount(zs.count)}</b> 条 · 野载玄学 <b>{formatCount(ye.count)}</b> 条 · 多维检索 · 典籍原文中钻取。
        </div>
      </div>

      {/* 大搜索框 */}
      <form className="xuanshi-search-box" onSubmit={submitSearch}>
        <ShadcnInput unstyled
          type="text"
          className="xuanshi-search-input"
          placeholder="人物 · 术数 · 原文 · 朝代…" aria-label="玄学史多维检索关键词"
          value={q}
          autoComplete="off"
          onChange={(e) => handleSetQ(e.target.value)}
        />
        <ShadcnButton unstyled type="submit" className="xuanshi-search-go xy-solid-primary">检索</ShadcnButton>
      </form>

      {/* Facet 面板 */}
      <div className="xuanshi-facets">
        {/* 传统 */}
        <div className="xuanshi-facet-row">
          <span className="xuanshi-facet-key">传统</span>
          <div className="xuanshi-facet-chips">
            {traditions.map((t) => (
              <ShadcnButton unstyled
                type="button"
                key={'trad-' + t.key}
                className={`xuanshi-fchip is-trad${tradition === t.key ? ' is-active xy-solid-primary' : ''}`}
                aria-pressed={tradition === t.key}
                onClick={() => handleSetTradition(t.key)}
              >
                <span className="xuanshi-fchip-label">{t.label}</span>
                <span className="xuanshi-fchip-n">{formatCount(t.count)}</span>
              </ShadcnButton>
            ))}
          </div>
        </div>
        {renderFacetRow(groupLabel, 'dynasty', options.dynasty, false)}
        {renderFacetRow('术数', 'technique', options.technique, false)}
        {renderFacetRow(bookLabel, 'history', options.history, false)}
        {renderFacetRow('证据', 'evidence', options.evidence, true)}
      </div>

      {/* 实时计数 + CTA */}
      <div className="xuanshi-search-summary">
        <div className="xuanshi-summary-left">
          {loading ? (
            <span className="xuanshi-summary-loading">检索中…</span>
          ) : (
            <span className="xuanshi-summary-counts">
              匹配 <b>{formatCount(totals.xuanxue_events)}</b> 条玄学事件
            </span>
          )}
          {hasAnyFilter() ? (
            <ShadcnButton unstyled type="button" className="xuanshi-clear-btn" onClick={clearAll}>清空</ShadcnButton>
          ) : null}
        </div>
        <ShadcnButton unstyled type="button" className="xuanshi-btn-ink xy-solid-primary" onClick={() => submitSearch()}>去检索 →</ShadcnButton>
      </div>

      {/* 示例 */}
      <div className="xuanshi-examples">
        <span className="xuanshi-examples-label">示例</span>
        {EXAMPLES.map((ex) => (
          <ShadcnButton unstyled
            type="button"
            key={ex.label}
            className="xuanshi-example"
            onClick={() => applyPreset(ex.cfg)}
          >
            {ex.label}
          </ShadcnButton>
        ))}
      </div>
    </div>
  );
};

export default XuanShiFacetSearch;
