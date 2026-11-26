import type { ReactNode } from "react";
import { KeyValueRow } from "@/components/shared/KeyValueRow";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { InspectorSection } from "@/components/workbench/InspectorSection";
import { isDocxTableSep, splitDocxTableRow } from "../../platform/aiExportReference/mdTableParse.js";

type Fact = { label: string; value: string };

function readFacts(body: string): Fact[] {
  return body.split("\n").map(line => {
    const separator = line.indexOf("：");
    return separator > 0
      ? { label: line.slice(0, separator).trim(), value: line.slice(separator + 1).trim() }
      : { label: "", value: line.trim() };
  }).filter(row => row.label || row.value);
}

function FactRows({ facts, stacked = false }: { facts: Fact[]; stacked?: boolean }) {
  return facts.map(({ label, value }, index) => label
    ? <KeyValueRow key={index} label={label} value={value || "—"} layout={stacked ? "stacked" : "inline"} />
    : <p key={index} className="sanshi-reading-text">{value}</p>);
}

const TAIYI_CAST = ["局式", "太乙", "盘式", "纪元", "积数", "古法公式", "古法出处", "流派覆盖", "纳音", "五子元"];
const COUNTS = ["主算", "客算", "定算"];
const JUDGMENT = ["主客胜负", "格局", "数理(主/客/定算)", "分野占", "值使门", "厄会", "限运"];
const LESSONS = ["一课", "二课", "三课", "四课"];
const TRANSMISSIONS = ["初传", "中传", "末传"];

function TaiyiOverview({ body }: { body: string }) {
  // Compound lines in the existing snapshot contain several short facts.
  const rows = readFacts(body);
  const facts = rows.flatMap(row => {
    if (!["主算", "文昌", "太岁", "主大/主参"].includes(row.label)) return [row];
    return readFacts(`${row.label}：${row.value}`.replace(/ +(?=(?:客算|定算|始击|定目|合神|计神|客大\/客参)：)/g, "\n"));
  });
  const cast = TAIYI_CAST.flatMap(label => facts.filter(row => row.label === label));
  const counts = facts.filter(row => COUNTS.includes(row.label));
  const judgment = JUDGMENT.flatMap(label => facts.filter(row => row.label === label));
  const other = facts.filter(row => ![...TAIYI_CAST, ...COUNTS, ...JUDGMENT].includes(row.label));

  return <>
    {counts.length > 0 && <section aria-label="主客定算" className="sanshi-info-grid sanshi-count-grid">
      {counts.map(row => <KeyValueRow key={row.label} {...row} layout="stacked" />)}
    </section>}
    {cast.length > 0 && <FactRows facts={cast} />}
    {judgment.length > 0 && <InspectorSection title="格局与胜负"><FactRows facts={judgment} stacked /></InspectorSection>}
    {other.length > 0 && <InspectorSection title="神将与落宫"><FactRows facts={other} /></InspectorSection>}
  </>;
}

function LiurengOverview({ body }: { body: string }) {
  const facts = readFacts(body);
  const other = facts.filter(row => ![...LESSONS, ...TRANSMISSIONS].includes(row.label));
  return <>
    {[
      { title: "四课", labels: LESSONS, columns: "sanshi-four-column-info" },
      { title: "三传", labels: TRANSMISSIONS, columns: "" },
    ].map(({ title, labels, columns }) => {
      const rows = facts.filter(row => labels.includes(row.label));
      return rows.length > 0 && <section aria-label={title} key={title} className="grid gap-1.5">
        <h6 className="m-0 text-xs font-semibold text-xy-text-secondary">{title}</h6>
        <div className={`sanshi-info-grid ${columns}`}>
          {rows.map(row => <KeyValueRow key={row.label} {...row} layout="stacked" />)}
        </div>
      </section>;
    })}
    <FactRows facts={other} />
  </>;
}

function ReadingText({ text }: { text: string }) {
  const lines = text.split(/\r?\n/);
  const heading = /^\d+\.\s+/.test(lines[0]) ? lines.shift() : undefined;
  return <div className="grid gap-1 border-b border-xy-border pb-2 last:border-0 last:pb-0">
    {heading && <h6 className="m-0 text-sm font-semibold text-xy-accent">{heading}</h6>}
    {lines.length > 0 && <p className="sanshi-reading-text">{lines.join("\n")}</p>}
  </div>;
}

function ReadingBlock({ text, name }: { text: string; name: string }) {
  const lines = text.split(/\r?\n/);
  if (lines.length < 3 || !lines[0].trim().startsWith("|") || !isDocxTableSep(lines[1])) return <ReadingText text={text} />;
  const columns: string[] = splitDocxTableRow(lines[0]);
  const rows: string[][] = lines.slice(2).map(line => splitDocxTableRow(line));
  if (rows.some(row => row.length !== columns.length)) return <ReadingText text={text} />;

  if (name === "奇门化解方案") {
    return rows.map(([palace, ...values], index) => <section key={index} aria-label={palace} className="grid gap-1.5 border-b border-xy-border pb-2 last:border-0 last:pb-0">
      <h6 className="m-0 text-sm font-semibold text-xy-accent">{palace}</h6>
      {values.map((value, i) => <KeyValueRow key={i} label={columns[i + 1]} value={value} layout={i === values.length - 1 ? "stacked" : "inline"} />)}
    </section>);
  }
  return <Table aria-label={name} density="compact" wrap stickyFirstColumn>
    <TableHeader><TableRow>{columns.map((label, index) => <TableHead key={index} scope="col">{label}</TableHead>)}</TableRow></TableHeader>
    <TableBody>{rows.map((row, index) => <TableRow key={index}>
      {row.map((value, column) => column === 0
        ? <TableHead key={column} scope="row" className="h-auto">{value}</TableHead>
        : <TableCell key={column}>{value}</TableCell>)}
    </TableRow>)}</TableBody>
  </Table>;
}

export function SanshiReadingSection({ name, body, palace = false, notice }: { name: string; body: string; palace?: boolean; notice?: ReactNode }) {
  let content: ReactNode;
  if (name === "太乙") content = <TaiyiOverview body={body} />;
  else if (name === "太乙十六宫") content = <div className="sanshi-info-grid sanshi-pair-grid">
    {readFacts(body).map((row, index) => <KeyValueRow key={index} label={row.label || "宫位"} value={row.value} layout="stacked" />)}
  </div>;
  else if (name === "大六壬") content = <LiurengOverview body={body} />;
  else if (palace) {
    content = <FactRows stacked facts={body.split(/\n(?=[^\s-][^：\n]+：)/)
      .flatMap(block => {
        const separator = block.indexOf("：");
        return separator > 0 ? [{ label: block.slice(0, separator), value: block.slice(separator + 1).trim() }] : readFacts(block);
      })} />;
  } else {
    // Preserve prose before and after an inline source table.
    const blocks = body.split(/((?:^[ \t]*\|[^\r\n]*\|[ \t]*(?:\r?\n|$)){2,})/m)
      .flatMap(part => part.trim().split(/\r?\n(?:[ \t]*\r?\n)+/)).filter(Boolean);
    content = <>{blocks.map((text, index) => <ReadingBlock key={index} text={text} name={name} />)}</>;
  }
  return <InspectorSection title={name} label={`三式分论·${name}`}>
    {body ? content : <p className="sanshi-reading-text">—</p>}
    {notice}
  </InspectorSection>;
}
