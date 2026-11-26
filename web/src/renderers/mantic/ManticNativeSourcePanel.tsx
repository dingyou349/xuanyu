import { useEffect, useMemo } from "react";
import { invalidateTechniqueSnapshot, saveTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { sourceSignature } from "../../ai/sourceIdentity";
import { buildManticPanelResultSnapshot } from "../../ai/original/mantic/panelResultSnapshots";
import { ResultShell } from "../result-shell/ResultShell";

type Kind = "taixuan" | "jingjue" | "shenyishu";
type ChartProps = { params?: unknown; result?: unknown };

const META: Record<Kind, { label: string; title: string; note: string }> = {
  taixuan: {
    label: "太玄",
    title: "太玄 · 八十一首与四重",
    note: "起筮时空、四重、星宿、所选首与八十一首全文均为本次实算结果。",
  },
  jingjue: {
    label: "荆诀",
    title: "荆诀 · 三十算与卦象",
    note: "分三取余、分组、上下卦与全部卦均由本次实算得出，不使用固定卦。",
  },
  shenyishu: {
    label: "神易数",
    title: "神易数 · 四柱角色与吉凶",
    note: "四柱、十神角色、连山/归藏、五行神煞与吉凶由本次实算得出。",
  },
};

function asRecord(value: unknown): Record<string, any> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, any>)
    : {};
}

function primitive(value: unknown): value is string | number | boolean {
  return typeof value === "string" || typeof value === "number" || typeof value === "boolean";
}

function text(value: unknown): string {
  if (value === null || value === undefined || value === "") return "未取数";
  if (primitive(value)) return String(value);
  if (Array.isArray(value)) {
    return value.length ? value.map((item) => primitive(item) ? String(item) : JSON.stringify(item)).join("、") : "未取数";
  }
  return JSON.stringify(value);
}

function DataTable({ title, rows, limit = 30 }: { title: string; rows: unknown; limit?: number }) {
  const list = Array.isArray(rows)
    ? rows.filter((row): row is Record<string, any> => row !== null && typeof row === "object" && !Array.isArray(row))
    : [];
  const columns: string[] = [];
  for (const row of list.slice(0, 3)) {
    for (const [key, value] of Object.entries(row)) {
      if (key === "raw" || columns.includes(key) || columns.length >= 7) continue;
      if (primitive(value) || Array.isArray(value)) columns.push(key);
    }
  }
  if (!list.length || !columns.length) return null;
  return (
    <section className="kinastro-native-block" aria-label={title}>
      <div className="kinastro-native-block-head">
        <h4>{title}</h4>
        <span>共 {list.length} 条{list.length > limit ? ` · 显示前 ${limit} 条` : ""}</span>
      </div>
      <div className="kinastro-native-table-wrap">
        <table className="kinastro-native-table">
          <thead><tr>{columns.map((column) => <th key={column}>{column}</th>)}</tr></thead>
          <tbody>
            {list.slice(0, limit).map((row, index) => (
              <tr key={index}>
                {columns.map((column) => <td key={column}>{text(row[column])}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Sections({ sections }: { sections: unknown }) {
  const list = Array.isArray(sections)
    ? sections.filter((section): section is Record<string, any> =>
        section !== null && typeof section === "object" && !Array.isArray(section))
    : [];
  if (!list.length) return null;
  return (
    <section className="kinastro-native-block" aria-label="分段">
      <div className="kinastro-native-block-head"><h4>分段</h4><span>{list.length} 段</span></div>
      <div className="kinastro-native-section-grid">
        {list.map((section, index) => {
          const rows = Array.isArray(section.rows) ? section.rows : [];
          return (
            <article className="kinastro-native-section-card" key={index}>
              <h5>{text(section.title)}</h5>
              {rows.length ? (
                <dl>
                  {rows.map((row: any, rowIndex: number) => (
                    <div key={rowIndex}><dt>{text(row?.label)}</dt><dd>{text(row?.value)}</dd></div>
                  ))}
                </dl>
              ) : <p>{text(section.text ?? section.value)}</p>}
            </article>
          );
        })}
      </div>
    </section>
  );
}

function PayloadSummary({ payload }: { payload: Record<string, any> }) {
  const rows = Object.entries(payload)
    .filter(([key, value]) => key !== "raw" && key !== "allLines" && !Array.isArray(value) && !(value && typeof value === "object"))
    .slice(0, 18);
  const objects = Object.entries(payload)
    .filter(([key, value]) => key !== "raw" && value && typeof value === "object" && !Array.isArray(value))
    .slice(0, 6);
  if (!rows.length && !objects.length) return null;
  return (
    <section className="kinastro-native-block" aria-label="核心字段">
      <div className="kinastro-native-block-head"><h4>核心字段</h4></div>
      <div className="horosa-kinastro-meta-grid">
        {rows.map(([key, value]) => (
          <div key={key}><span>{key}</span><strong>{text(value)}</strong></div>
        ))}
      </div>
      {objects.length > 0 && (
        <div className="kinastro-native-text-grid">
          {objects.map(([key, value]) => (
            <article className="kinastro-native-text-card" key={key}>
              <span>{key}</span>
              <p>{Object.entries(asRecord(value)).slice(0, 12).map(([k, v]) => `${k}：${text(v)}`).join("；") || "未取数"}</p>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}


function Conclusion({ kind, payload, result }: { kind: Kind; payload: Record<string, any>; result: Record<string, any> }) {
  const rows: Array<[string, string]> = [];
  if (kind === "taixuan") {
    const gua = asRecord(payload.gua);
    const xuanHead = asRecord(payload.xuanHead);
    const starLodge = asRecord(payload.starLodge);
    const ganzhi = asRecord(result.ganzhi);
    rows.push(["太玄数", text(payload.guaNumber)]);
    rows.push(["首", `${text(gua.name)}　${text(gua.text)}`]);
    rows.push(["玄首", `第 ${text(xuanHead.number)} 首 · ${text(xuanHead.judgment)}`]);
    rows.push(["星宿", text(starLodge.text)]);
    rows.push(["年干支", text(ganzhi.year)]);
  }
  if (kind === "jingjue") {
    const gua = asRecord(payload.gua);
    const groups = Array.isArray(payload.groups) ? payload.groups : [];
    rows.push(["起算方式", text(payload.method)]);
    rows.push(["算钥", text(payload.key)]);
    rows.push(["除数", text(payload.divider)]);
    rows.push(["分组", groups.length ? text(asRecord(groups[0]).label) : "未取数"]);
    rows.push(["得卦", `${text(gua.name)} · ${text(gua.verdict)} · ${text(gua.keyword)}`]);
  }
  if (kind === "shenyishu") {
    const jixiong = asRecord(payload.jixiong);
    const zhuke = asRecord(payload.zhuke);
    const reasons = Array.isArray(zhuke["分析"]) ? text(zhuke["分析"]) : "";
    rows.push(["总合", text(payload.total)]);
    rows.push(["算式", text(payload.totalFormula)]);
    rows.push(["连山", text(payload.lianshan)]);
    rows.push(["归藏", text(payload.guicang)]);
    rows.push(["吉凶", `${text(jixiong.level)} · ${text(jixiong.score)} 分 · ${text(jixiong.detail)}`]);
    rows.push(["主客", reasons ? `${text(zhuke["結論"])}（${reasons}）` : text(zhuke["結論"])]);
  }
  return (
    <section className="kinastro-native-block" aria-label="盘面结论" data-testid={`${kind}-conclusion`}>
      <h4>盘面结论</h4>
      <dl className="kinastro-native-kv">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function ManticNativeSourcePanel({ kind, chart }: { kind: Kind; chart: ChartProps }) {
  const result = asRecord(chart.result);
  const payload = asRecord(result[kind]);
  const meta = META[kind];
  const hasPayload = Object.keys(payload).length > 0;
  const sourceKey = sourceSignature(chart);
  const conclusionText = useMemo(() => {
    if (!hasPayload) return "";
    const snapshot = buildManticPanelResultSnapshot(kind, result);
    if (snapshot) return snapshot;
    // 旧回包没有排版快照时，导出同一次实算的结构字段，不读取历史盘。
    try {
      const date = [result.dateStr, result.timeStr, result.timezoneText]
        .filter(value => typeof value === "string" && value.trim()).join(" ");
      return [`【${meta.label} · 本次结果】`, ...(date ? [date] : []), JSON.stringify(payload, null, 2)].join("\n");
    } catch { return ""; }
  }, [kind, chart.result]);

  useEffect(() => {
    invalidateTechniqueSnapshot(kind);
    if (conclusionText) saveTechniqueSnapshot(kind, conclusionText, {
      tab: "pan",
      source: "ModuleResults",
      builder: `build${kind.charAt(0).toUpperCase()}${kind.slice(1)}SnapshotText`,
      sourceSignature: sourceKey,
    });
  }, [kind, conclusionText, sourceKey]);

  if (!hasPayload) {
    return (
      <ResultShell
        kind={kind}
        as="main"
        rootClassName="horosa-kinastro-board"
        ariaLabel={`${meta.label}数据状态`}
        tools={{ kind }}
      >
        <p role="status">
          {meta.label}暂未生成结果。请用本门技法重新起盘；不会显示示例卦象或固定断语。
        </p>
      </ResultShell>
    );
  }

  return (
    <ResultShell
      kind={kind}
      as="main"
      rootClassName="horosa-kinastro-board kinastro-native-board"
      ariaLabel={`${meta.label}排盘结果`}
      description={meta.note}
      tools={{ kind, conclusionText }}
    >
      <header className="kinastro-native-head">
        <div>
          <span>{meta.label}</span>
          <strong>{text(result.title) === "未取数" ? meta.title : text(result.title)}</strong>
        </div>
        <div className="kinastro-native-head-meta">
          <strong>{text(result.dateStr)} {text(result.timeStr)}</strong>
          <span>{text(result.timezoneText)}</span>
        </div>
      </header>

      <Sections sections={result.sections} />
      <Conclusion kind={kind} payload={payload} result={result} />
      <PayloadSummary payload={payload} />

      {kind === "taixuan" && (
        <>
          <DataTable title="所选首" rows={payload.selectedLines} />
          <DataTable title="八十一首全文" rows={payload.allLines} limit={81} />
        </>
      )}
      {kind === "jingjue" && (
        <>
          <DataTable title="分组" rows={payload.groups} />
          <DataTable title="全部卦" rows={payload.allGua} />
        </>
      )}
      {kind === "shenyishu" && (
        <>
          <DataTable title="十神角色" rows={payload.roles} />
          <DataTable title="神煞" rows={payload.shensha} />
          <DataTable title="五行规则" rows={payload.wuxingRules} />
        </>
      )}
    </ResultShell>
  );
}
