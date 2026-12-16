import { InspectorSection } from "@/components/workbench/InspectorSection";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { LiuYaoAnalysis, LiuYaoYao } from "./liuyaoTypes";
import {
  CHISHI_JUE,
  FADONG_JUE,
  GU_FU,
  LIUSHEN_FADONG,
  MANGPAI_SHIKAN,
  MINGJIA_TABLE,
  YAOGUA_GUIJU,
  YAOWEI_XIANG,
  ZHANLEI_GANGYAO,
} from "../../platform/liuyao/liuyaoReference.js";

/**
 * 六爻「参考」页：原版 `components/gua/liuyaoReference.js` 的五表 + 三附表只读呈现。
 *
 * 数据源即随包的原版参考常量文件（`platform/liuyao/liuyaoReference.js` 为原版逐字副本），
 * 本组件不含任何新增/改写文案：表里没有的条目不会出现。唯一随盘的动态信息是
 * 「当前持世六亲」的一行高亮（取自原版引擎的 analysis.yaos）。
 */

type ChiShi = Record<string, string>;
type FaDong = Record<string, { ke: string; sheng: string }>;
type LiuShen = Record<string, string>;
type YaoWei = { pos: number; body: string; home: string; person: string; far: string };
type GuFu = { name: string; tag: string; text: string; note?: string };
type MingJia = { name: string; focus: string; note: string };
type ZhanLei = { key: string; name: string; yong: string; ji: string; xiong: string };
type YaoGui = { rule: string; chuan: string; xin: string; mang: string };
type ShiKan = { n: number; k: string; hint: string; hit: string };

const chiShiTable = CHISHI_JUE as ChiShi;
const faDongTable = FADONG_JUE as FaDong;
const liuShenTable = LIUSHEN_FADONG as LiuShen;
const yaoWeiRows = YAOWEI_XIANG as YaoWei[];
const guFuRows = GU_FU as GuFu[];
const mingJiaRows = MINGJIA_TABLE as MingJia[];
const zhanLeiRows = ZHANLEI_GANGYAO as ZhanLei[];
const yaoGuiRows = YAOGUA_GUIJU as YaoGui[];
const shiKanRows = MANGPAI_SHIKAN as ShiKan[];

const LIUQIN = ["父母", "兄弟", "子孙", "妻财", "官鬼"];
const LIUSHEN = ["青龙", "朱雀", "勾陈", "螣蛇", "白虎", "玄武"];
const POS_NAME = ["初", "二", "三", "四", "五", "上"];

function Block({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <InspectorSection title={title} description={hint}>
      <div className="min-w-0 divide-y divide-xy-border">{children}</div>
    </InspectorSection>
  );
}

function Row({ k, v, hi }: { k: string; v: React.ReactNode; hi?: boolean }) {
  return (
    <div className="grid grid-cols-[minmax(5em,31%)_minmax(0,1fr)] gap-x-2 px-2 py-2.5 data-[highlight]:rounded-md data-[highlight]:bg-xy-accent-soft"
      data-highlight={hi || undefined}>
      <div className="font-semibold text-xy-text">
        {k}
        {hi ? <span className="block text-xs text-xy-text-secondary"> ◀持世</span> : null}
      </div>
      <div className="min-w-0 [overflow-wrap:anywhere]">{v}</div>
    </div>
  );
}

function ReferenceTable({ label, columns, rows }: { label: string; columns: string[]; rows: string[][] }) {
  return (
    <Table aria-label={`${label}对照表`} density="compact" wrap className="min-w-96 text-sm"
      containerProps={{ className: "xy-liuyao-table-wrap" }}>
      <TableHeader className="bg-xy-surface-sunken">
        <TableRow>{columns.map(column => <TableHead key={column} scope="col">{column}</TableHead>)}</TableRow>
      </TableHeader>
      <TableBody>{rows.map(([name, ...values]) => (
        <TableRow key={name}>
          <th scope="row" className="px-2 py-2 text-left font-semibold text-xy-text">{name}</th>
          {values.map((value, index) => <TableCell key={columns[index + 1]}>{value}</TableCell>)}
        </TableRow>
      ))}</TableBody>
    </Table>
  );
}

export function LiuYaoReferencePanel({ analysis }: { analysis?: LiuYaoAnalysis | null }) {
  // 当前持世六亲（原版引擎装卦结果）；未起卦时为空 → 不点亮任何一行。
  const yaos: LiuYaoYao[] = Array.isArray(analysis?.yaos) ? analysis.yaos : [];
  const shiYao = yaos.find((y) => y?.shiYing === "世");
  const chiShiLiuqin = typeof shiYao?.liuqin === "string" ? shiYao.liuqin : "";

  return (
    <div data-testid="liuyao-reference" className="xy-liuyao-stack">
      <Block title="诸爻持世诀" hint="（世临六亲定基调）">
        {LIUQIN.map(lq => (
          <Row
            key={lq}
            k={`${lq}持世`}
            v={chiShiTable[lq] ?? "（该表未收此条）"}
            hi={chiShiLiuqin === lq}
          />
        ))}
      </Block>

      <Block title="六亲发动诀" hint="（发动必生一亲克一亲）">
        {LIUQIN.map(lq => {
          const item = faDongTable[lq];
          return (
            <Row
              key={lq}
              k={`${lq}动`}
              v={
                item ? (
                  <span>
                    <span className="text-xy-danger">{item.ke}</span>
                    <span className="mx-1.5 text-xy-text-muted">·</span>
                    <span className="text-xy-success">{item.sheng}</span>
                  </span>
                ) : (
                  "（该表未收此条）"
                )
              }
            />
          );
        })}
      </Block>

      <Block title="六神发动歌" hint="（取象）">
        {LIUSHEN.map(sn => (
          <Row key={sn} k={`${sn}动`} v={liuShenTable[sn] ?? "（该表未收此条）"} />
        ))}
      </Block>

      <Block title="爻位象" hint="（身 / 宅 / 人事 / 远近）">
        <ReferenceTable label="爻位象" columns={["爻位", "身", "宅", "人事", "远近"]}
          rows={yaoWeiRows.toReversed().map(y => [`${POS_NAME[y.pos - 1] ?? y.pos}爻`, y.body, y.home, y.person, y.far])} />
      </Block>

      <Block title="常见占类断法纲要">
        <div className="grid gap-2">
          {zhanLeiRows.map((z) => (
            <div
              key={z.key}
              className="rounded-lg border border-xy-border bg-xy-surface-sunken px-3 py-2"
            >
              <div className="mb-1 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <strong className="text-xy-text">{z.name}</strong>
                <span className="text-xs text-xy-text-secondary">用神 {z.yong}</span>
              </div>
              <div className="grid gap-0.5">
                <span><b className="text-xy-success">吉</b> {z.ji}</span>
                <span><b className="text-xy-danger">凶</b> {z.xiong}</span>
              </div>
            </div>
          ))}
        </div>
      </Block>

      <Block title="断卦总纲·古赋">
        <div className="grid gap-2">
          {guFuRows.map((g) => (
            <details key={g.name} className="xy-liuyao-reading-disclosure">
              <summary className="font-semibold">
                {g.name}
                <span className="ml-2 font-normal text-xy-text-muted">{g.tag}</span>
              </summary>
              <div className="grid gap-2 px-3 py-2.5 leading-relaxed">
                <p>{g.text}</p>
                {g.note ? <p className="text-xy-text-muted">{g.note}</p> : null}
              </div>
            </details>
          ))}
        </div>
      </Block>

      <Block title="名家支系" hint="（断法侧重 · 起盘同一）">
        <ReferenceTable label="名家支系" columns={["名家/支系", "侧重", "备注"]}
          rows={mingJiaRows.map(m => [m.name, m.focus, m.note])} />
      </Block>

      <Block title="盲派十看诀" hint="（断卦次第）">
        {shiKanRows.map(s => (
          <Row key={s.n} k={s.k} v={s.hint} />
        ))}
      </Block>

      <Block title="摇卦规则与禁忌" hint="（各派态度）">
        <ReferenceTable label="摇卦规则与禁忌" columns={["规则", "传统", "新派", "盲派"]}
          rows={yaoGuiRows.map(g => [g.rule, g.chuan, g.xin, g.mang])} />
      </Block>
    </div>
  );
}
