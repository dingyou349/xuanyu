/** React control islands for the standalone offline Astrodata document.
 * The document retains ownership of SQL, localization, and the host bridge.
 * These islands expose explicit callbacks rather than intercepting DOM events.
 */
import { createRoot, type Root } from "react-dom/client";
import { flushSync } from "react-dom";
import { Toggle } from "@base-ui/react/toggle";
import { ToggleGroup } from "@base-ui/react/toggle-group";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { SafeHtml } from "@/components/shared/SafeHtml";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger } from "@/components/ui/select";
import { Dialog, DialogClose, DialogOverlay, DialogPopup, DialogPortal, DialogTitle } from "@/components/ui/dialog";
import { OverlayShell } from "@/components/ui/overlay-chrome";
import { OVERLAY_PANEL } from "@/components/shared/surfaces";
import { ToastNotice, type AppToastTone } from "@/components/shared/ToastHost";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { preferredScrollBehavior } from "@/design/motion";
import { ZODIAC_SIGNS } from "@/renderers/astro/astroConstants";
import { ZodiacIcon } from "@/components/shared/ZodiacIcon";
import { XIcon } from "lucide-react";
import "@/styles/modules/astrodata/astrodata-frame.css";
import { astrodataSnowCss } from "./astrodataAppearance";

const toneStyle = document.createElement("style");
const zodiacColors = new Map(ZODIAC_SIGNS.map(({ element, color }) => [element, color]));
const zodiacDeclarations = [...zodiacColors].map(([element, color]) => `--astro-zodiac-${element}-base: ${color};`);
toneStyle.textContent = `${astrodataSnowCss}\n:root { ${zodiacDeclarations.join(" ")} }`;
document.head.append(toneStyle);

type Option = { value: string; label: string };
type SelectConfig = { id: string; value: string; options: Option[]; labelId: string; onChange: (value: string) => void };
type Facet = { value: string; label: string; count: string; selected: boolean };
type PersonCard = { id: number; label: string; html: string };
type Sign = { value: string; label: string; glyph: string; color: string };
type Detail = { title: string; subtitle: string; wheel: string; body: string; importLabel: string; closeLabel: string; links: { href: string; label: string }[]; onImport: () => void };
type Pager = { page: number; pages: number; total: number; prev: string; next: string; first: string; last: string; jump: string; pageLabel: string; onPage: (page: number) => void };

const roots = new Map<string, Root>();
function root(id: string): Root {
  let value = roots.get(id);
  if (!value) {
    const host = document.getElementById(id);
    if (!host) throw new Error(`Astrodata control host missing: ${id}`);
    value = createRoot(host);
    roots.set(id, value);
  }
  return value;
}
function paint(id: string, node: React.ReactNode, sync = false) {
  if (sync) flushSync(() => root(id).render(node));
  else root(id).render(node);
}

function SelectControl({ id, value, options, labelId, onChange }: SelectConfig) {
  return <Select value={value} modal={false} onValueChange={(next) => { if (next !== null) onChange(next); }}>
    <SelectTrigger id={id} className="astro-select-trigger" aria-labelledby={labelId}>
      {options.find((option) => option.value === value)?.label}
    </SelectTrigger>
    <SelectContent><SelectGroup>
      {options.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
    </SelectGroup></SelectContent>
  </Select>;
}

let detail: Detail | null = null;
let detailOpen = false;
let importPending = false;
let previousFocus: HTMLElement | null = null;
function drawDetail(sync = false) {
  paint("detail-control", <Dialog open={detailOpen} onOpenChange={(open) => { if (!open) closeDetail(); }}>
    <DialogPortal>
      <DialogOverlay className="bg-black/40" />
      {detail && <DialogPopup id="drawer" className={`drawer fixed inset-y-0 end-0 z-(--xy-z-modal) flex flex-col border-s outline-none ${OVERLAY_PANEL}`}
        data-solid-glass="pane" data-xy-motion="side-right" finalFocus={() => previousFocus}>
        <OverlayShell variant="plain" headClassName="detail-heading" bodyClassName="detail-body" title={
          <div className="min-w-0">
            <DialogTitle id="d-name">{detail.title}</DialogTitle>
            <SafeHtml className="sub" id="d-sub" html={detail.subtitle} />
          </div>
        } close={<DialogClose render={<Button variant="ghost" size="icon" id="dclose" aria-label={detail.closeLabel} />}><XIcon aria-hidden="true" /></DialogClose>}>
          <SafeHtml html={detail.wheel} allowSvg />
          <div className="btns">
            <Button id="impbtn" loading={importPending} onClick={detail.onImport}>{detail.importLabel}</Button>
            {detail.links.map((link) => <a key={link.href} className={buttonVariants({ variant: "outline" })}
              href={link.href} target="_blank" rel="noopener">{link.label} ↗</a>)}
          </div>
          <SafeHtml html={detail.body} />
        </OverlayShell>
      </DialogPopup>}
    </DialogPortal>
  </Dialog>, sync);
}
function closeDetail() { if (!detailOpen) return; detailOpen = false; drawDetail(); }

function showNotice(message: string, tone: AppToastTone = "info") {
  paint("notice-control", <ToastNotice message={message} tone={tone} onConsumed={() => showNotice("")} />);
}

function pageWindow(current: number, count: number): (number | string)[] {
  if (count <= 7) return Array.from({ length: count }, (_, i) => i);
  const values: (number | string)[] = [0];
  const left = Math.max(1, current - 1), right = Math.min(count - 2, current + 1);
  if (left > 1) values.push("…");
  for (let i = left; i <= right; i++) values.push(i);
  if (right < count - 2) values.push("…");
  values.push(count - 1);
  return values;
}
function pageButton(label: string, page: number, config: Pager, title: string, disabled = false, active = false) {
  return <Button variant={active ? "default" : "outline"} size="icon-sm" key={`${label}-${page}`} type="button" className="min-w-9 px-2 tabular-nums"
    disabled={disabled} aria-label={title} aria-current={active ? "page" : undefined} onClick={() => config.onPage(page)}>{label}</Button>;
}

const api = {
  signs: ZODIAC_SIGNS,
  compactQuery: RESPONSIVE_QUERIES.astrodataCompact,
  showNotice,
  setImportPending(pending: boolean) {
    importPending = pending;
    if (detailOpen) drawDetail(true);
  },
  scrollToResults() { document.getElementById("results")?.scrollIntoView({ behavior: preferredScrollBehavior(), block: "start" }); },
  mountInputs() {
    flushSync(() => {
      root("fileinput-control").render(<Input type="file" id="fileinput" accept=".sqlite,.gz,.db" aria-label="选择数据文件 / Choose data file" />);
      root("q-control").render(<Input id="q" aria-labelledby="l-kw" placeholder="姓名 / 职业 / 出生地…" />);
      root("year-control").render(<Input id="year" aria-labelledby="l-year" placeholder="1879" inputMode="numeric" />);
      root("catq-control").render(<Input id="catq" aria-labelledby="l-cat" placeholder="Nobel / 出生地 / 1946 births…" />);
      root("theme-control").render(<Button variant="outline" size="icon" id="themebtn" title="主题 / Theme" aria-label="Toggle theme">◑</Button>);
      root("reset-control").render(<Button variant="outline" size="sm" className="w-full" id="reset">清空全部筛选</Button>);
    });
  },
  renderSelect(config: SelectConfig) { paint(`${config.id}-control`, <SelectControl {...config} />); },
  renderLanguage(value: string, onChange: (value: string) => void) {
    paint("langseg", <RadioGroup className="xy-segmented astro-language" aria-label="Language / 语言" value={value} onValueChange={(next) => { if (next) onChange(next); }}>
      <RadioGroupItem variant="segment" nativeButton render={<button type="button" />} value="zh">中文</RadioGroupItem>
      <RadioGroupItem variant="segment" nativeButton render={<button type="button" />} value="en">EN</RadioGroupItem>
    </RadioGroup>);
  },
  renderSigns(signs: Sign[], value: string, labelId: string, onChange: (value: string) => void) {
    paint("sunpick", <ToggleGroup className="astro-sign-group" aria-labelledby={labelId} value={value ? [value] : []} onValueChange={(next) => onChange(next[0] || "")}>
      {signs.map((sign) => <Toggle key={sign.value} value={sign.value} data-sun={sign.value} title={sign.label} aria-label={sign.label}
        render={<Button variant="outline" size="field" />}><ZodiacIcon sign={sign.value} tone="element" size={16} /></Toggle>)}
    </ToggleGroup>);
  },
  renderFacets(facets: Facet[], selected: { value: string; label: string }[], onToggle: (value: string) => void) {
    paint("facet", facets.length ? <div className="grid gap-1">{facets.map((facet) => <Button variant="outline" size="field" type="button" key={facet.value} className="cat"
      aria-pressed={facet.selected} onClick={() => onToggle(facet.value)}><span>{facet.label}</span><span className="cnt">{facet.count}</span></Button>)}</div> : <Empty className="text-xy-text-muted">—</Empty>);
    paint("selcats", <>{selected.map((item) => <Button variant="ghost" size="sm" type="button" className="chip xy-chip" key={item.value} aria-label={`${item.label} ×`} onClick={() => onToggle(item.value)}>{item.label} ✕</Button>)}</>);
  },
  renderCards(cards: PersonCard[], onOpen: (id: number) => void, empty: { title: string; hint: string }) {
    paint("results", cards.length ? <>{cards.map((card) => <Card as="article" className="astro-record" data-id={card.id} key={card.id}>
      <CardContent><SafeHtml html={card.html} className="contents" /></CardContent>
      <Button variant="ghost" type="button" className="card__open absolute inset-0 size-full cursor-pointer hover:bg-transparent dark:hover:bg-transparent" aria-label={card.label} onClick={() => onOpen(card.id)} />
    </Card>)}</> : <Empty role="status" className="col-span-full"><EmptyHeader><EmptyTitle>{empty.title}</EmptyTitle><EmptyDescription>{empty.hint}</EmptyDescription></EmptyHeader></Empty>);
  },
  renderPagers(config: Pager) {
    if (!config.total) { paint("pagerTop", null); paint("pagerBottom", null); return; }
    const { page, pages } = config;
    paint("pagerTop", <>{pageButton("‹", page - 1, config, config.prev, page <= 0)}<span className="pgind">{config.pageLabel}</span>{pageButton("›", page + 1, config, config.next, page >= pages - 1)}</>);
    paint("pagerBottom", <>
      {pageButton("«", 0, config, config.first, page <= 0)}{pageButton("‹", page - 1, config, config.prev, page <= 0)}
      {pageWindow(page, pages).map((item, index) => typeof item === "string" ? <span className="pgdots" key={`dots-${index}`}>{item}</span> : pageButton((item + 1).toLocaleString(), item, config, `${config.jump} ${item + 1}`, false, item === page))}
      {pageButton("›", page + 1, config, config.next, page >= pages - 1)}{pageButton("»", pages - 1, config, config.last, page >= pages - 1)}
      <label className="pgjump">{config.jump} <Input key={page} id="pgjumpinput" type="text" inputMode="numeric" defaultValue={page + 1} onKeyDown={(event) => {
        if (event.key !== "Enter") return;
        const value = parseInt(event.currentTarget.value.replace(/[^0-9]/g, ""), 10);
        if (value >= 1 && value <= pages) config.onPage(value - 1); else event.currentTarget.value = String(page + 1);
      }} /> / {pages.toLocaleString()}</label>
    </>);
  },
  openDetail(value: Detail) { previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null; detail = value; detailOpen = true; drawDetail(true); },
  closeDetail,
  isDetailOpen() { return detailOpen; },
};

declare global { interface Window { AstrodataUI: typeof api } }
window.AstrodataUI = api;
api.mountInputs();
