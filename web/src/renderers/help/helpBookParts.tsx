import { cloneElement, isValidElement, type Key, type ReactElement, type ReactNode } from 'react';
import { Table } from '@/components/ui/table';
import { MUTED, h, p, pm, mutedText, ul, li, card, ct, body, title } from './helpDocStyle';
export { MUTED, h, p, pm, mutedText, ul, li, card, ct, body, title };
import './help-book.css';

export function kv(label: ReactNode, value: ReactNode, key?: Key) {
  return <div key={key} className="help-book-kv"><span>{label}</span><span>{value}</span></div>;
}
export function Lead({ children }: { children: ReactNode }) {
  return <p className="help-book-lead">{children}</p>;
}
export function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="help-book-section"><h3>{title}</h3>{children}</section>;
}
export function Tip({ tone = 'tip', label, children }: { tone?: 'tip' | 'note' | 'warn'; label?: string; children: ReactNode }) {
  return <aside className={`help-book-tip is-${tone}`}><strong>{label ?? (tone === 'warn' ? '注意' : tone === 'note' ? '说明' : '提示')}</strong> {children}</aside>;
}
export function Steps({ items }: { items: ReactNode[] }) {
  return <ol className="help-book-steps">{items.map((text, index) => <li key={index}>{text}</li>)}</ol>;
}
export function OptionTable({
  rows,
  columns = [{ key: 'name', title: '选项' }, { key: 'values', title: '取值' }, { key: 'def', title: '缺省' }, { key: 'effect', title: '作用' }],
}: {
  rows: Record<string, ReactNode>[];
  columns?: { key: string; title: string }[];
}) {
  return (
    <Table
      density="compact"
      containerProps={{ className: "help-book-options", role: "region", "aria-label": "选项说明，可横向滚动", tabIndex: 0 }}
    >
      <thead><tr>{columns.map((column) => <th key={column.key} scope="col">{column.title}</th>)}</tr></thead>
      <tbody>{rows.map((row, index) => <tr key={index}>{columns.map((column) => <td key={column.key}>{row[column.key]}</td>)}</tr>)}</tbody>
    </Table>
  );
}

// Explicit allowlist: these display components have no hooks or side effects.
[Lead, Section, Tip, Steps, OptionTable].forEach((component) => Object.assign(component, { __helpPure: true }));

export type HelpText = ReactNode;
export type HelpKvTuple = readonly [label: HelpText, value: HelpText];
export type HelpOptTuple = readonly HelpText[];
export type HelpNode =
  | string
  | ReactElement
  | HelpKvTuple
  | { readonly k: 'lead'; readonly c: HelpText }
  | { readonly k: 'sec'; readonly title: string; readonly items: readonly HelpNode[] }
  | { readonly k: 'card'; readonly title: HelpText; readonly items: readonly HelpNode[] }
  | { readonly k: 'ul'; readonly items: readonly HelpText[] }
  | { readonly k: 'tip'; readonly tone: 'tip' | 'note' | 'warn'; readonly label?: string; readonly c: HelpText }
  | { readonly k: 'steps'; readonly items: readonly HelpText[] }
  | { readonly k: 'opts'; readonly rows: readonly (HelpOptTuple | Record<string, HelpText>)[]; readonly cols?: { key: string; title: string }[] }
  | { readonly k: 'p'; readonly c: HelpText; readonly muted?: boolean }
  | { readonly k: 'h'; readonly c: HelpText }
  | { readonly k: 'sub'; readonly c: HelpText }
  | { readonly k: 'body'; readonly items: readonly HelpNode[] }
  | { readonly k: 'raw'; readonly node: ReactNode };

export function rich(value: HelpText): ReactNode {
  if (typeof value !== 'string' || !value.includes('<b>')) return value;
  return value.split(/(<b>[\s\S]*?<\/b>)/g).filter(Boolean).map((seg, idx) =>
    seg.startsWith('<b>') && seg.endsWith('</b>') ? <b key={idx}>{seg.slice(3, -4)}</b> : seg,
  );
}

const DEFAULT_OPT_KEYS = ['name', 'values', 'def', 'effect'] as const;

export function renderHelpNode(node: HelpNode, key: number): ReactNode {
  if (typeof node === 'string') return <p key={key} style={p}>{rich(node)}</p>;
  if (Array.isArray(node)) return kv(rich(node[0]), rich(node[1]), key);
  if (isValidElement(node)) return node.key == null ? cloneElement(node, { key }) : node;
  if (typeof node !== 'object' || node === null || !('k' in node)) return null;
  switch (node.k) {
    case 'lead': return <Lead key={key}>{rich(node.c)}</Lead>;
    case 'sec': return <Section key={key} title={node.title}>{node.items.map(renderHelpNode)}</Section>;
    case 'card': return <div key={key} style={card}><div style={ct}>{rich(node.title)}</div>{node.items.map(renderHelpNode)}</div>;
    case 'ul': return <ul key={key} style={ul}>{node.items.map((item, idx) => <li key={idx} style={li}>{rich(item)}</li>)}</ul>;
    case 'tip': return <Tip key={key} tone={node.tone} label={node.label}>{rich(node.c)}</Tip>;
    case 'steps': return <Steps key={key} items={node.items.map(rich)} />;
    case 'opts': {
      const colKeys = node.cols ? node.cols.map((c) => c.key) : DEFAULT_OPT_KEYS;
      const rows = node.rows.map((row) =>
        Array.isArray(row)
          ? Object.fromEntries(colKeys.map((colKey, idx) => [colKey, rich(row[idx])]))
          : Object.fromEntries(Object.entries(row).map(([colKey, cell]) => [colKey, rich(cell)])),
      );
      return <OptionTable key={key} rows={rows} columns={node.cols} />;
    }
    case 'p': return <p key={key} style={node.muted ? pm : p}>{rich(node.c)}</p>;
    case 'h': return <div key={key} style={h}>{rich(node.c)}</div>;
    case 'sub': return <div key={key} style={title}>{rich(node.c)}</div>;
    case 'body': return <div key={key} style={body}>{node.items.map(renderHelpNode)}</div>;
    case 'raw': return isValidElement(node.node) && node.node.key == null ? cloneElement(node.node, { key }) : node.node;
  }
}

export const renderHelpDoc = (items: readonly HelpNode[]) => <div>{items.map(renderHelpNode)}</div>;
export const lead = (c: HelpText): HelpNode => ({ k: 'lead', c });
export const sec = (titleText: string, ...items: HelpNode[]): HelpNode => ({ k: 'sec', title: titleText, items });
export const box = (titleText: HelpText, ...items: HelpNode[]): HelpNode => ({ k: 'card', title: titleText, items });
export const list = (...items: HelpText[]): HelpNode => ({ k: 'ul', items });
export const tip = (c: HelpText, tone: 'tip' | 'note' | 'warn' = 'tip', label?: string): HelpNode => ({ k: 'tip', tone, label, c });
export const steps = (items: readonly HelpText[]): HelpNode => ({ k: 'steps', items });
export const opts = (rows: readonly (HelpOptTuple | Record<string, HelpText>)[], cols?: { key: string; title: string }[]): HelpNode => ({ k: 'opts', rows, cols });
export const muted = (c: HelpText): HelpNode => ({ k: 'p', c, muted: true });
export const hd = (c: HelpText): HelpNode => ({ k: 'h', c });
export const sub = (c: HelpText): HelpNode => ({ k: 'sub', c });
export const bodyBox = (...items: HelpNode[]): HelpNode => ({ k: 'body', items });
export const raw = (node: ReactNode): HelpNode => ({ k: 'raw', node });
export const m = (c: HelpText): ReactNode => <span style={mutedText}>{rich(c)}</span>;
export const ch = (key: string, label: string, items: readonly HelpNode[], aliases?: string[]) => ({
  key,
  label,
  ...(aliases ? { aliases } : {}),
  render: () => renderHelpDoc(items),
});
