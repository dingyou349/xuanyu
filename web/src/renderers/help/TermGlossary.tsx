import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import TERMS from "../../locale/scriptConvert/en/terms.json";
import {
  EN_KEEP_CLASS,
  matchesUserQuery,
  scriptOriginalNodeText,
  toDisplayScript,
} from "../../locale/scriptMode.js";

const TERMS_MAP = TERMS as Record<string, string[]>;
const CJK = /[\u3400-\u9fff]/;
const WORD = /^[\u3400-\u9fff]{2,6}$/;
const UI_WORDS = new Set<string>(TERMS_MAP._ui || []);
const UI_TAIL = /(?:设置|选项|信息|时间|方式|盘面要素|基准|年号)$/;
const CONTROLS = "button,label,input,.xy-cgpt-seg-group,[role='tablist'],.xy-section-header";

const KIND_TO_TERMS_TAB: Record<string, string> = {
  astrology: "astrochart",
  astrochart: "astrochart",
  bazi: "bazi",
  ziwei: "ziwei",
  india: "indiachart",
  vedic: "indiachart",
  jyotish: "indiachart",
  indiachart: "indiachart",
  qizhengkin: "guolao",
  guolao: "guolao",
  "liureng-gods": "liureng",
  liureng: "liureng",
  qimen: "dunjia",
  dunjia: "dunjia",
  taiyi: "taiyi",
  sanshi: "sanshiunited",
  sanshiunited: "sanshiunited",
  guazhan: "guazhan",
  tarot: "tarot",
  fengshui: "fengshui",
  planetarium: "planetarium",
  cnyibu: "cnyibu",
  shusuan: "shusuan",
  dongya: "dongya",
  mingother: "mingother",
  yizhangjing: "yizhangjing",
  zeri: "zeri",
  calendar: "calendar",
  lidian: "calendar",
  direction: "direction",
  relative: "relativechart",
  relativechart: "relativechart",
  auxchart: "auxchart",
  jieqichart: "jieqichart",
};

export function resolveTermsTab(kind: string | null | undefined): string {
  if (!kind) return "";
  return KIND_TO_TERMS_TAB[kind] ?? kind;
}

export function hasTerms(kind: string | null | undefined): boolean {
  const tab = resolveTermsTab(kind);
  return Boolean(tab && Array.isArray(TERMS_MAP[tab]) && TERMS_MAP[tab]!.length > 0);
}

const FALLBACK_GLOSSARY_TABS = ["bazi", "ziwei", "guolao", "dunjia", "liureng", "taiyi", "calendar", "fengshui"] as const;

function collectTabTerms(tab: string): Array<[string, string]> {
  const direct = TERMS_MAP[tab];
  if (Array.isArray(direct) && direct.length > 0) {
    return direct.map((zh) => [zh, toDisplayScript(zh, tab)]);
  }
  const seenZh = new Set<string>();
  const out: Array<[string, string]> = [];
  for (const fallbackTab of FALLBACK_GLOSSARY_TABS) {
    const list = TERMS_MAP[fallbackTab];
    if (!Array.isArray(list)) continue;
    for (const zh of list) {
      if (seenZh.has(zh)) continue;
      seenZh.add(zh);
      out.push([zh, toDisplayScript(zh, fallbackTab)]);
      if (out.length >= 240) return out;
    }
  }
  return out;
}

export interface GlossaryRow {
  en: string;
  zh: string[];
}

export function mergeTerms(pairs: Array<[string, string]>): GlossaryRow[] {
  const byEn = new Map<string, string[]>();
  for (const [zh, en] of pairs) {
    const clean = `${en || ""}`.trim();
    if (!clean || CJK.test(clean) || !/[A-Za-z]/.test(clean)) continue;
    let list = byEn.get(clean);
    if (!list) {
      list = [];
      byEn.set(clean, list);
    }
    if (!list.includes(zh)) list.push(zh);
  }
  return Array.from(byEn, ([en, zh]) => ({ en, zh })).sort((a, b) => a.en.localeCompare(b.en, "en"));
}

export function termsOnPage(): Array<[string, string]> {
  if (typeof document === "undefined") return [];
  const root =
    document.querySelector<HTMLElement>("[data-home-stage-root]") ??
    document.getElementById("xy-main") ??
    document.querySelector<HTMLElement>("main");
  if (!root) return [];
  const out: Array<[string, string]> = [];
  const laidOut = root.offsetHeight > 0;
  const hidden = (el: HTMLElement) =>
    Boolean(el.closest('[aria-hidden="true"], [hidden], [data-state="closed"]')) ||
    (laidOut && el.getClientRects().length === 0);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const zh = scriptOriginalNodeText(node).trim();
    if (!WORD.test(zh) || UI_WORDS.has(zh) || UI_TAIL.test(zh)) continue;
    const en = (node.nodeValue || "").trim();
    const next = node.nextSibling;
    if (
      en === zh ||
      /\u2060/.test(en) ||
      (next && next.nodeType === 3 && /^\u2060/.test(next.nodeValue || ""))
    ) {
      continue;
    }
    const parent = node.parentElement;
    if (!parent || parent.closest(CONTROLS) || hidden(parent)) continue;
    out.push([zh, en]);
  }
  return out;
}

function TermList({ rows }: { rows: GlossaryRow[] }) {
  return (
    <dl className="xy-term-list">
      {rows.map((row) => (
        <div key={row.en} className="xy-term-row">
          <dt className={EN_KEEP_CLASS}>{row.en}</dt>
          <dd className={EN_KEEP_CLASS} lang="zh-Hans">
            {row.zh.slice(0, 3).join(" / ")}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export interface TermGlossaryProps {
  kind: string | null | undefined;
}

export default function TermGlossary({ kind }: TermGlossaryProps) {
  const tab = resolveTermsTab(kind);
  const [query, setQuery] = useState("");
  const { here, rest } = useMemo(() => {
    const h = mergeTerms(termsOnPage());
    const seen = new Set(h.map((r) => r.en));
    const r = mergeTerms(collectTabTerms(tab)).filter((item) => !seen.has(item.en));
    return { here: h, rest: r };
  }, [tab]);

  const q = query.trim();
  const pick = (rows: GlossaryRow[]) =>
    q
      ? rows.filter(
          (r) =>
            matchesUserQuery(r.en, q) ||
            r.zh.some((z) => matchesUserQuery(z, q, { anyScript: true })),
        )
      : rows;
  const visibleHere = pick(here);
  const visibleRest = pick(rest);

  return (
    <section className="xy-term-glossary" aria-label="术语中英对照">
      <Input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="按英文或中文搜索"
        aria-label="搜索术语"
      />
      {visibleHere.length > 0 ? (
        <>
          <h3 className="xy-term-glossary-heading">本页正在显示的词</h3>
          <TermList rows={visibleHere} />
        </>
      ) : null}
      {visibleRest.length > 0 ? (
        <>
          <h3 className="xy-term-glossary-heading">这一页的其余名词</h3>
          <TermList rows={visibleRest} />
        </>
      ) : null}
      {visibleHere.length === 0 && visibleRest.length === 0 ? (
        <p className="text-xs text-xy-text-muted">没有找到这个词。</p>
      ) : null}
    </section>
  );
}
