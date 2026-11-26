import { Button as ShadcnButton } from "@/components/ui/button";
import { useEffect, useMemo, useState } from "react";
import { saveShusuanSnapshot } from "../../ai/original/shusuan";
import { XQToastNotice } from "../../components/xq-ui/XQToast";

type KinastroSchool = "fendjing" | "beiji" | "nanji" | "chunzi";
type ChartProps = { params?: unknown; result?: unknown };

const SCHOOL_META: Record<KinastroSchool, { label: string; title: string; note: string }> = {
  fendjing: {
    label: "鬼谷分定经",
    title: "两头钳 · 命格与六部古歌",
    note: "两头钳、命格、判断与六部古歌来自本次实算，取干来源见盘面。",
  },
  beiji: {
    label: "北极神数",
    title: "年时 · 九项条文与八步大运",
    note: "年干支、时辰与刻法由真实出生数据推算，条文与八步大运来自随包北极神数库。",
  },
  nanji: {
    label: "南极神数",
    title: "宫部 · 条目、大运与密码",
    note: "四柱、宫部、建除十二辰与二十八宿由本次实算得出；条目与密码均取自南极神数手稿库。",
  },
  chunzi: {
    label: "蠢子数",
    title: "二十八宿 · 刻度配诗与六亲分析",
    note: "宿度、七政、度数、地支组成代码，再按出生时辰、刻数、农历月日与关键词检索诗词库。",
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
    const parts = value.map((item) => primitive(item) ? String(item) : JSON.stringify(item));
    return parts.length ? parts.join("、") : "未取数";
  }
  return JSON.stringify(value);
}

const COLUMN_LABELS: Record<string, string> = {
  type: "类别", label: "项目", palaceCode: "宫码", palaceName: "宫位",
  code: "条文号", rawCode: "原码", verse: "条文", surname: "姓氏", extra: "备注",
  index: "序", stemBranch: "干支", ganzhi: "干支", direction: "顺逆",
  startAge: "起岁", endAge: "止岁", palace: "宫位", section: "宫部",
  rawSection: "原宫部", comment: "注释", meaning: "含义", divine: "神数",
  category: "类别", star: "星曜", degree: "度数", branch: "地支",
  mansion28: "二十八宿", sevenGovernors: "七政", explain: "解释",
  text: "文本", confidence: "置信度", count: "数量",
};

function columnsOf(rows: Record<string, any>[]): string[] {
  const columns: string[] = [];
  for (const row of rows.slice(0, 5)) {
    for (const [key, value] of Object.entries(row)) {
      if (key === "raw" || columns.includes(key) || columns.length >= 8) continue;
      if (primitive(value) || Array.isArray(value)) columns.push(key);
    }
  }
  return columns;
}

function DataTable({ title, rows, limit = 30 }: {
  title: string;
  rows: unknown;
  limit?: number;
}) {
  const list = Array.isArray(rows)
    ? rows.filter((row): row is Record<string, any> => row !== null && typeof row === "object" && !Array.isArray(row))
    : [];
  const columns = useMemo(() => columnsOf(list), [list]);
  if (!list.length || !columns.length) return null;
  return (
    <section className="kinastro-native-block" aria-label={title}>
      <div className="kinastro-native-block-head">
        <h4>{title}</h4>
        <span>共 {list.length} 条{list.length > limit ? ` · 显示前 ${limit} 条` : ""}</span>
      </div>
      <div className="kinastro-native-table-wrap">
        <table className="kinastro-native-table">
          <thead>
            <tr>{columns.map((column) => <th key={column}>{COLUMN_LABELS[column] || column}</th>)}</tr>
          </thead>
          <tbody>
            {list.slice(0, limit).map((row, index) => (
              <tr key={index}>
                {columns.map((column) => (
                  <td key={column} className={column === "verse" || column === "text" ? "is-long" : undefined}>
                    {text(row[column])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function SectionCards({ sections }: { sections: unknown }) {
  const list = Array.isArray(sections)
    ? sections.filter((section): section is Record<string, any> =>
        section !== null && typeof section === "object" && !Array.isArray(section))
    : [];
  if (!list.length) return null;
  return (
    <section className="kinastro-native-block" aria-label="分段">
      <div className="kinastro-native-block-head">
        <h4>分段</h4>
        <span>{list.length} 段</span>
      </div>
      <div className="kinastro-native-section-grid">
        {list.map((section, index) => {
          const rows = Array.isArray(section.rows) ? section.rows : [];
          return (
            <article key={`${section.title || "section"}-${index}`} className="kinastro-native-section-card">
              <h5>{text(section.title)}</h5>
              {rows.length ? (
                <dl>
                  {rows.map((row: any, rowIndex: number) => (
                    <div key={rowIndex}>
                      <dt>{text(row?.label)}</dt>
                      <dd>{text(row?.value)}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p>{text(section.text ?? section.value ?? "未取数")}</p>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}

function TextCards({ entries, labels }: { entries: Record<string, any>; labels: Record<string, string> }) {
  const items = Object.entries(entries).filter(([key, value]) => key !== "raw" && value !== undefined);
  if (!items.length) return null;
  return (
    <section className="kinastro-native-block" aria-label="断语">
      <div className="kinastro-native-block-head"><h4>断语</h4></div>
      <div className="kinastro-native-text-grid">
        {items.map(([key, value]) => (
          <article key={key} className="kinastro-native-text-card">
            <span>{labels[key] || key}</span>
            <p>{text(value)}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

function Chips({ values, label }: { values: unknown; label: string }) {
  if (!Array.isArray(values) || !values.length) return null;
  return (
    <div className="kinastro-native-chips" aria-label={label}>
      <span>{label}</span>
      {values.map((value, index) => <code key={index}>{text(value)}</code>)}
    </div>
  );
}

export function KinastroNativePanel({ chart, school }: {
  chart: ChartProps;
  school: KinastroSchool;
}) {
  const result = asRecord(chart.result);
  const payload = asRecord(result[school]);
  const params = asRecord(chart.params);
  const meta = SCHOOL_META[school];
  const [copied, setCopied] = useState("");
  const [expanded, setExpanded] = useState(false);

  const pillars = useMemo(() => {
    const source = Array.isArray(payload.pillars)
      ? payload.pillars
      : Array.isArray(result.pillars)
        ? result.pillars
        : [];
    return source
      .filter((item): item is Record<string, any> => item !== null && typeof item === "object")
      .map((item) => ({
        label: text(item.label ?? item.key),
        ganzhi: text(item.ganzhi ?? item.value),
      }));
  }, [payload.pillars, result.pillars]);

  const snapshot = typeof result.snapshot === "string" ? result.snapshot : "";
  // The native snapshot is the source-verbatim report; only a non-empty one is
  // written, so AI context never gets placeholder text.
  useEffect(() => {
    if (snapshot) saveShusuanSnapshot(school, () => snapshot);
  }, [school, snapshot]);
  const classics = asRecord(result.classics);
  const classicMeta = Array.isArray(classics.meta) ? classics.meta.filter((m: any) => m && typeof m === "object") : [];

  if (!Object.keys(payload).length) {
    return (
      <main className="horosa-kinastro-board" aria-label={`${meta.label}原生后端状态`}>
        <h3>{meta.label}原生结果未取数</h3>
        <p role="status">
          当前盘结果没有 `{school}` 段。请用本门技法重新起盘；不会显示示例命盘或固定条文。
        </p>
      </main>
    );
  }

  const copySnapshot = async () => {
    if (!snapshot) return;
    try {
      if (!globalThis.navigator?.clipboard?.writeText) throw new Error("clipboard unavailable");
      await globalThis.navigator.clipboard.writeText(snapshot);
      setCopied("原生快照已复制");
    } catch {
      setCopied("复制失败，请使用“显示全文”手动选择");
    }
  };

  return (
    <main className="horosa-kinastro-board kinastro-native-board" aria-label={`${meta.label}原生实算结果`}>
      <XQToastNotice message={copied} tone={copied.startsWith("复制失败") ? "danger" : "success"} onConsumed={() => setCopied("")} />
      <header className="kinastro-native-head">
        <div>
          <span>{meta.label} · Rust 原生</span>
          <h2>{text(result.title) === "未取数" ? meta.title : text(result.title)}</h2>
          <p>{meta.note}</p>
        </div>
        <div className="kinastro-native-head-meta">
          <strong>{text(result.dateStr)} {text(result.timeStr)}</strong>
          <span>{text(result.timezoneText)} · {text(result.gender)}</span>
          <span>{text(result.engine)}</span>
        </div>
      </header>

      {pillars.length > 0 && (
        <div className="horosa-kinastro-pillar-grid" aria-label="四柱">
          {pillars.map((pillar, index) => (
            <div className="horosa-shenyishu-pillar-card" key={index}>
              <span>{pillar.label}</span>
              <strong>{pillar.ganzhi}</strong>
            </div>
          ))}
        </div>
      )}

      <SectionCards sections={result.sections} />

      {school === "fendjing" && (
        <>
          <div className="horosa-kinastro-meta-grid">
            <div><span>两头钳</span><strong>{text(payload.twoGanKey)}</strong></div>
            <div><span>命格</span><strong>{text(payload.minggeName)}</strong></div>
            <div><span>条文规模</span><strong>{text(payload.dataSize)}</strong></div>
          </div>
          <div className="horosa-kinastro-text-card">
            <span>命格诗</span><p>{text(payload.minggeText)}</p>
          </div>
          <div className="horosa-kinastro-text-card">
            <span>判断</span><p>{text(payload.judgment)}</p>
          </div>
          <div className="horosa-kinastro-fendjing-verse-grid">
            {Object.entries(asRecord(payload.sections)).map(([key, value]) => (
              <div key={key}>
                <span>{({
                  foundation: "基业", siblings: "兄弟", conduct: "行藏",
                  marriage: "婚姻", children: "子息", harvest: "收成",
                } as Record<string, string>)[key] || key}</span>
                <p>{text(value)}</p>
              </div>
            ))}
          </div>
        </>
      )}

      {school === "beiji" && (
        <>
          <div className="horosa-kinastro-meta-grid">
            <div><span>年干支</span><strong>{text(payload.yearStem)}{text(payload.yearBranch)}</strong></div>
            <div><span>生肖 · 时辰</span><strong>{text(payload.yearShengxiao)} · {text(payload.hourBranch)}</strong></div>
            <div><span>刻</span><strong>{text(payload.keLabel)}（{text(payload.keModeLabel)}）</strong></div>
            <div><span>列</span><strong>{text(payload.colIndex)}</strong></div>
            <div><span>条文库</span><strong>{text(payload.verseCount)} 条</strong></div>
            <div><span>查询组</span><strong>{Object.keys(asRecord(payload.queryGroups)).length || "未取数"}</strong></div>
          </div>
          <DataTable title="九项条文查询" rows={payload.queries} />
          <DataTable title="八步大运" rows={payload.dayun} />
        </>
      )}

      {school === "nanji" && (
        <>
          <div className="horosa-kinastro-meta-grid">
            <div><span>起盘方式</span><strong>{text(payload.modeLabel)}</strong></div>
            <div><span>宫部</span><strong>{text(payload.palaceSection)}</strong></div>
            <div><span>宫部条目</span><strong>{text(payload.palaceEntryCount)}</strong></div>
            <div><span>手稿条目</span><strong>{text(payload.verseCount)}</strong></div>
          </div>
          <DataTable title="大运" rows={payload.daYun} />
          <DataTable title="宫部条目" rows={payload.palaceEntries} />
          <DataTable title="查询条目" rows={payload.query?.entries} />
          <TextCards
            entries={{ password: payload.password, divine: payload.divine, query: payload.query }}
            labels={{ password: "密码", divine: "神数", query: "查询条件" }}
          />
        </>
      )}

      {school === "chunzi" && (
        <>
          <div className="horosa-kinastro-meta-grid">
            <div><span>性别代码</span><strong>{text(payload.genderLabel)}</strong></div>
            <div><span>八字</span><strong>{text(payload.bazi)}</strong></div>
            <div><span>刻</span><strong>{text(payload.keValueLabel)}（{text(payload.keModeLabel)}）</strong></div>
            <div><span>农历月日</span><strong>{text(payload.lunarText)}（{text(payload.lunarModeLabel)}）</strong></div>
            <div><span>显示条数</span><strong>{text(payload.resultLimit)}</strong></div>
            <div><span>诗词库</span><strong>{text(payload.verseCount)} 条</strong></div>
          </div>
          <Chips label="起数代码" values={payload.codes} />
          <Chips label="时辰代码" values={payload.hourCodes} />
          <DataTable title="匹配诗词" rows={payload.verses} limit={50} />
          <TextCards entries={asRecord(payload.analysis)} labels={{
            parents: "父母", spouse: "妻宫", children: "子息", career: "事业",
            conflicts: "刑冲", flags: "特记", verses: "判词", longevity: "寿元",
          }} />
        </>
      )}

      {classicMeta.length > 0 && (
        <section className="kinastro-native-block" aria-label="资料来源">
          <div className="kinastro-native-block-head"><h4>资料来源</h4></div>
          {classicMeta.map((item: any, index: number) => (
            <p className="kinastro-native-source" key={index}>
              <strong>{text(item.title)}</strong> · {text(item.author)}
              {item.description ? ` — ${text(item.description)}` : ""}
            </p>
          ))}
        </section>
      )}

      {snapshot && (
        <section className="kinastro-native-block" aria-label="原生快照">
          <div className="kinastro-native-block-head">
            <h4>原生快照</h4>
            <div className="kinastro-native-actions">
              <ShadcnButton unstyled type="button" onClick={() => setExpanded((value) => !value)}>
                {expanded ? "收起全文" : "显示全文"}
              </ShadcnButton>
              <ShadcnButton unstyled type="button" onClick={() => void copySnapshot()}>复制快照</ShadcnButton>
            </div>
          </div>
          {expanded && <pre className="kinastro-native-snapshot">{snapshot}</pre>}
        </section>
      )}
    </main>
  );
}
