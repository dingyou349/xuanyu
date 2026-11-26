import { Card as SharedCard } from "@/components/ui/card";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { INFO_CARD } from "@/components/shared/surfaces";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useEffect, useMemo, useState } from "react";
import type { LiurenPanels } from "../../platform/liureng/panels";
import SanChuanRelationMini from "../../platform/liureng/LRSanChuanRelationMini.jsx";
import { LIUREN_WIDE_QUERY, useMinWidth } from "./useMinWidth";

/**
 * 大六壬右栏八面板（格局 / 信息 / 毕法 / 参考 / 概览 / 占断 / 取象 / 七政）。
 *
 * 内容全部取自原版：文档正文来自 vendored 文档模块（逐字节复制）与 liurenReference.js（逐字提取段），
 * 命中全部基于当前盘的真实数据（金标见 tests/liureng-panels-golden.test.ts）。无命中/无数据一律如实显示。
 */
const TABS = [
  { key: "dage", label: "格局" },
  { key: "meta", label: "信息" },
  { key: "bifa", label: "毕法" },
  { key: "reference", label: "参考" },
  { key: "overview", label: "概览" },
  { key: "zhanduan", label: "占断" },
  { key: "xiang", label: "取象" },
  { key: "qizheng", label: "七政" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

/** 右栏面板页签键（供工作台受控切换）。 */
export type LiurenDeckTab = TabKey;

export interface LiuRenRightDeckProps {
  panels: LiurenPanels;
  /** 受控页签；不传时由组件内部维护 */
  activeTab?: LiurenDeckTab;
  onTabChange?: (tab: LiurenDeckTab) => void;
  /** 受控占事类型；不传时由组件内部维护 */
  category?: string;
  onCategoryChange?: (category: string) => void;
  /** 取象开关（关时取象页签只作提示） */
  xiangEnabled?: boolean;
  /** 当前选中的取象地支（用于高亮） */
  selectedBranch?: string | null;
}

const MUTED = "var(--xy-text-muted, var(--horosa-text-muted, #94a3b8))";
const SOFT = "var(--xy-text-secondary, var(--horosa-text-secondary, #cbd5e1))";
const TEXT = "var(--xy-text, var(--horosa-text, #e2e8f0))";
const ACCENT = "var(--xy-gold, var(--horosa-gold, #d4a017))";
const WARN = "var(--xy-danger, var(--horosa-danger, #e2574c))";
const CARD_BORDER = "var(--xy-border)";
const title: React.CSSProperties = { fontWeight: 600, color: TEXT, marginBottom: 4 };
const small: React.CSSProperties = { fontSize: 11, color: MUTED };
const bodyText: React.CSSProperties = { fontSize: 12, color: SOFT, lineHeight: "20px", whiteSpace: "pre-wrap", overflowWrap: "anywhere" };

const WX_COLOR: Record<string, string> = {
  木: "var(--horosa-bazi-wood, #3fa45b)",
  火: "var(--horosa-bazi-fire, #e2574c)",
  土: "var(--horosa-bazi-earth, #d4a017)",
  金: "var(--horosa-bazi-metal, #b9b3a3)",
  水: "var(--horosa-bazi-water, #5b8def)",
};

function Card({ heading, badge, children }: { heading?: string; badge?: string; children: React.ReactNode }) {
  return <SharedCard size="sm" className={`${INFO_CARD} xy-liuren-card`}>
    {heading && <SectionHeader title={heading} action={badge ? <span className="xy-status-badge">{badge}</span> : undefined} />}
    {children}
  </SharedCard>;
}

function ReferenceCards({
  items,
  textOf,
  emptyText,
  badge,
}: {
  items: any[];
  textOf: (item: any) => string;
  emptyText: string;
  badge?: string;
}) {
  if (!items.length) {
    return (
      <Card>
        <div style={small}>{emptyText}</div>
      </Card>
    );
  }
  return (
    <>
      {items.map((item) => (
        <Card key={item.key} heading={item.name} badge={badge}>
          <div style={bodyText}>{textOf(item)}</div>
          {item.evidence && item.evidence.length ? (
            <div style={{ ...small, marginTop: 6 }}>依据：{item.evidence.join("；")}</div>
          ) : null}
        </Card>
      ))}
    </>
  );
}

// 原版毕法 tab 的读法心诀条目（断法通则 / 占则，无单课盘面成局条件，仅浏览）。
const XINJUE_NOS = [93, 94, 96, 97, 98, 99, 100];

function BiFaPanel({ panels }: { panels: LiurenPanels }) {
  const [query, setQuery] = useState("");
  const wide = useMinWidth(LIUREN_WIDE_QUERY);
  const [allOpen, setAllOpen] = useState(wide);
  useEffect(() => setAllOpen(wide), [wide]);
  const q = query.trim();
  const all = useMemo(
    () => (q ? panels.bifaAll.filter((b: any) => `${b.no}${b.name}${b.verse}${b.explain}`.indexOf(q) >= 0) : panels.bifaAll),
    [panels.bifaAll, q],
  );
  return (
    <>
      <div style={{ ...title, margin: "2px 0 6px" }}>已命中</div>
      {panels.bifa.length ? (
        panels.bifa.map((item: any) => (
          <Card key={item.no} heading={`${item.no}. ${item.name}`} badge="毕法">
            <div style={bodyText}>{item.explain}</div>
            {item.evidence && item.evidence.length ? (
              <div style={{ ...small, marginTop: 4 }}>依据：{item.evidence.join("；")}</div>
            ) : null}
          </Card>
        ))
      ) : (
        <Card>
          <div style={small}>本盘暂未机械命中可判定之毕法（仅高置信条目自动命中）。</div>
        </Card>
      )}
      <details
        className="xy-liuren-fold"
        data-testid="liuren-bifa-all-fold"
        open={allOpen}
        onToggle={(event) => setAllOpen((event.currentTarget as HTMLDetailsElement).open)}
      >
        <summary>{`全部毕法（${panels.bifaAll.length} 条）`}</summary>
        <ShadcnInput unstyled
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="检索法名 / 关键词"
          aria-label="毕法检索"
          className="xy-liuren-search"
          style={{ width: "100%", padding: "8px 10px", borderRadius: 6, border: `1px solid ${CARD_BORDER}`, background: "var(--xy-surface-sunken, transparent)", color: "inherit", marginBottom: 8, minHeight: 40 }}
        />
        <Card heading="异文校勘" badge="百法">
          <div style={bodyText}>
            {"各本于条数（一百）、次第、绝大多数文字高度一致，惟数处异文：\n· 第 8 法「不正」或作「不专」；\n· 第 37 法「三等论」或作「三等讼」（以「论」为正）；\n· 第 38 法「卦体」或作「课体」；\n· 第 51／52 法各本常误编，正为 51「魁度天门」、52「罡塞鬼户」。"}
          </div>
        </Card>
        <SharedCard role="list" aria-label="全部毕法条目" size="sm" className={`${INFO_CARD} mt-2`}>
          {all.map((item: any) => (
            <div key={item.no} role="listitem" style={{ padding: "6px 0", borderBottom: `1px solid ${CARD_BORDER}` }}>
              <div style={{ fontWeight: 600, color: TEXT }}>
                {`${item.no}. ${item.name}`}
                {XINJUE_NOS.indexOf(item.no) >= 0 ? (
                  <span style={{ ...small, marginInlineStart: 6 }}>（读法心诀·通则）</span>
                ) : item.tier !== "A" ? (
                  <span style={{ ...small, marginInlineStart: 6 }}>（须人工核）</span>
                ) : null}
              </div>
              <div style={{ color: SOFT, lineHeight: "18px", fontSize: 12 }}>{item.explain}</div>
            </div>
          ))}
        </SharedCard>
        <div style={{ ...small, marginTop: 8 }}>断诀烈度须合时令旺衰、年命制化，非定数。</div>
      </details>
    </>
  );
}

function ShenShaSection({ panels }: { panels: LiurenPanels }) {
  const s = panels.shensha;
  const wsColor: Record<string, string> = {
    旺: "var(--xy-success, var(--horosa-jade, #3fa45b))",
    相: "var(--xy-success, var(--horosa-jade, #5fae6f))",
    休: MUTED,
    囚: "var(--xy-warning, var(--horosa-warning, #d08a3a))",
    死: WARN,
  };
  return (
    <>
      {s.jianchuan ? (
        <Card heading={`课体结构 · ${s.jianchuan.name}`} badge={`${s.jianchuan.kind}${s.jianchuan.wuxing ? `·${s.jianchuan.wuxing}` : ""}${s.jianchuan.dir ? `·${s.jianchuan.dir}间` : ""}`}>
          <div style={{ ...bodyText, fontSize: 12 }}>{s.jianchuan.text}</div>
        </Card>
      ) : null}
      {s.wangShuai.length ? (
        <Card heading="三传旺衰" badge="以月令">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6 }}>
            {s.wangShuai.map((w: any) => (
              <div key={w.pos} style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "5px 2px", borderRadius: 8, border: "1px solid rgba(148,163,184,0.2)" }}>
                <span style={small}>{`${w.pos}·${w.zhi}${w.wx}`}</span>
                <strong style={{ fontSize: 16, color: wsColor[w.ws] || TEXT }}>{w.ws}</strong>
              </div>
            ))}
          </div>
          <div style={{ ...small, marginTop: 6 }}>旺相=得令、休囚死=失令；土旺衰按四季月口径。</div>
        </Card>
      ) : null}
      {s.kongZhenJia.length ? (
        <Card heading="空亡真假" badge={`旬空${s.kongZhenJia.map((k: any) => k.zhi).join("")}`}>
          {s.kongZhenJia.map((k: any) => (
            <div key={k.zhi} style={{ lineHeight: "20px" }}>
              <span style={{ color: k.kind === "真空" ? WARN : "#3fa45b", fontWeight: 600 }}>{`${k.zhi}${k.wx}·${k.kind}`}</span>
              <span style={small}>{`（${k.ws}${k.inSanChuan ? "·入传" : ""}）`}</span>
              <span style={{ color: SOFT }}>{`　${k.basis}`}</span>
            </div>
          ))}
          {s.kongLoc.hits.length ? (
            <div style={{ borderTop: "1px dashed rgba(148,163,184,0.25)", marginTop: 6, paddingTop: 6 }}>
              <div style={{ ...small, marginBottom: 2 }}>落空之处（六处）</div>
              {s.kongLoc.hits.map((h: any) => (
                <div key={h.pos} style={{ lineHeight: "20px" }}>
                  <span style={{ color: WARN, fontWeight: 600 }}>{`${h.pos}${h.branch}空`}</span>
                  <span style={{ color: SOFT }}>{`　${h.note}`}</span>
                </div>
              ))}
            </div>
          ) : null}
          {s.kongLoc.xianKong.length ? (
            <div style={{ ...small, marginTop: 4 }}>{`陷空：${s.kongLoc.xianKong.map((x: any) => `${x.god}（临地盘${x.seat}）`).join("、")} 落于空地、虚而不实。`}</div>
          ) : null}
          {s.kongLoc.allSanChuanKong ? <div style={{ fontSize: 12, color: WARN, marginTop: 4 }}>三传全空——守干上旺禄、勿轻动。</div> : null}
        </Card>
      ) : null}
      {s.dun.length ? (
        <Card heading="遁干特殊" badge="暗神">
          {s.dun.map((d: any) => (
            <div key={d.pos} style={{ lineHeight: "22px" }}>
              <span style={{ fontWeight: 600, color: TEXT }}>{`${d.pos}${d.branch}`}</span>
              {d.gan ? <span style={small}>{`　遁${d.gan}${d.liuqin ? `·${d.liuqin}` : ""}`}</span> : null}
              {d.flags.map((f: string) => (
                <span key={f} style={{ marginLeft: 6, fontSize: 11, color: f === "遁鬼" ? WARN : "#d68a2e" }}>{f}</span>
              ))}
              <div style={{ color: SOFT, fontSize: 12 }}>{d.note}</div>
            </div>
          ))}
          <div style={{ ...small, marginTop: 4 }}>遁干藏支下不显（暗）；遁鬼防隐险、遁甲主端绪、遁癸主闭塞、遁丁主动。</div>
        </Card>
      ) : null}
      {s.nianMing.length ? (
        <Card heading="年命上神" badge="行年·本命">
          {s.nianMing.map((n: any) => (
            <div key={n.label} style={{ lineHeight: "22px" }}>
              <span style={{ fontWeight: 600, color: n.isKong ? WARN : TEXT }}>{`${n.label}${n.branch}`}</span>
              <span style={{ color: SOFT }}>{`　${n.note}`}</span>
            </div>
          ))}
        </Card>
      ) : null}
      {s.guiSpecials.length ? (
        <Card heading="贵神特殊态" badge="留意">
          {s.guiSpecials.map((g: any) => (
            <div key={g.type} style={{ lineHeight: "22px" }}>
              <span style={{ color: WARN, fontWeight: 600 }}>{g.type}</span>
              <span style={{ color: SOFT }}>{`　${g.note}`}</span>
            </div>
          ))}
        </Card>
      ) : null}
      {s.list.length ? (
        <Card heading="常用神煞" badge="按日干支">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(76px, 1fr))", gap: 6 }}>
            {s.list.map((item: any) => (
              <div
                key={item.name}
                title={`${item.brief}（起例所临：${item.branch}）`}
                style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "5px 2px", borderRadius: 8, background: item.inCourse ? "rgba(212,160,23,0.12)" : "rgba(148,163,184,0.06)", border: item.inCourse ? `1px solid ${ACCENT}` : "1px solid rgba(148,163,184,0.2)" }}
              >
                <span style={{ fontSize: 12, color: item.color, fontWeight: 600 }}>{item.name}</span>
                <strong style={{ fontSize: 16, color: TEXT }}>{item.branch}</strong>
              </div>
            ))}
          </div>
          <div style={{ ...small, marginTop: 6 }}>金色边框＝该神煞所临之支已入课传。神煞仅供参考，须合盘断之。</div>
        </Card>
      ) : null}
      {s.yearList.length || s.monthList.length ? (
        <Card heading="年月神煞" badge="按年支·月建">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(76px, 1fr))", gap: 6 }}>
            {s.yearList.concat(s.monthList).map((item: any, i: number) => (
              <div
                key={`${item.name}_${i}`}
                title={`${item.brief}（起临：${item.branch}）`}
                style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "5px 2px", borderRadius: 8, background: item.inCourse ? "rgba(212,160,23,0.12)" : "rgba(148,163,184,0.06)", border: item.inCourse ? `1px solid ${ACCENT}` : "1px solid rgba(148,163,184,0.2)" }}
              >
                <span style={{ fontSize: 12, color: item.color, fontWeight: 600 }}>{item.name}</span>
                <strong style={{ fontSize: 16, color: TEXT }}>{item.branch}</strong>
              </div>
            ))}
          </div>
          <div style={{ ...small, marginTop: 6 }}>年神＝四利三元序；月神＝以月建起。天德值或为天干。</div>
        </Card>
      ) : null}
    </>
  );
}

export function LiuRenRightDeck({
  panels,
  activeTab,
  onTabChange,
  category,
  onCategoryChange,
  xiangEnabled = true,
  selectedBranch = null,
}: LiuRenRightDeckProps) {
  const [innerTab, setInnerTab] = useState<TabKey>("dage");
  const [innerCategory, setInnerCategory] = useState<string>(panels.zhanduan?.key || "general");
  const tab = activeTab ?? innerTab;
  const zhanCategory = category ?? innerCategory;
  const setTab = (next: TabKey) => {
    setInnerTab(next);
    onTabChange?.(next);
  };
  const setZhanCategory = (next: string) => {
    setInnerCategory(next);
    onCategoryChange?.(next);
  };
  const wide = useMinWidth(LIUREN_WIDE_QUERY);
  const [shenshaOpen, setShenshaOpen] = useState(wide);
  useEffect(() => setShenshaOpen(wide), [wide]);

  if (!panels.ok) {
    return (
      <section className="technique-sub-panel xy-liuren-deck" aria-label="大六壬右栏">
        <p role="alert" className="xy-liuren-alert">{panels.error || "右栏起课失败"}</p>
      </section>
    );
  }

  const zd = panels.zhanduan.byCategory[zhanCategory] || null;
  const xiangData = panels.sanChuanRelation.facts
    ? {
        branches: panels.context.sanChuanBranches,
        gans: panels.context.sanChuanGans || [],
        dayGan: panels.context.dayGan || "",
        dayZhi: panels.context.dayZhi || "",
        xunKong: panels.context.xunKongBranches || [],
      }
    : null;

  return (
    <Tabs unstyled value={tab} onValueChange={(value) => { if (typeof value === "string") setTab(value as TabKey); }}
      render={<section />} className="technique-sub-panel xy-liuren-deck" aria-label="大六壬右栏">
      <TabsList unstyled fill activateOnFocus aria-label="六壬右栏面板" className="xy-liuren-tabs">
        {TABS.map((item) => (
          <TabsTrigger unstyled
            key={item.key}
            value={item.key}
            className="xy-liuren-tab"
          >
            {item.label}
          </TabsTrigger>
        ))}
      </TabsList>

      {TABS.map((item) => <TabsContent unstyled keepMounted key={item.key} value={item.key}
        className={tab === item.key ? "xy-liuren-tabpanel" : undefined}>
        {tab === item.key && <>
        {tab === "dage" ? (
          <>
            <div style={{ ...small, margin: "2px 0 0" }}>大格按课式/全课克贼机械命中；小局按三传与课体条件命中。</div>
            <div style={{ ...title, margin: "2px 0 0" }}>大格</div>
            <ReferenceCards items={panels.dage} textOf={panels.dageText} emptyText="当前盘暂未命中可判定的大格。" badge="课式命中" />
            <div style={{ ...title, margin: "4px 0 0" }}>小局</div>
            <ReferenceCards items={panels.xiaojuMain} textOf={panels.xiaojuText} emptyText="当前盘暂未命中已收录的小局条件。" badge="小局" />
          </>
        ) : null}

        {tab === "meta" ? (
          <>
            {panels.info.groups.map((group) => (
              <Card key={group.title} heading={group.title}>
                <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                  {group.rows.map((row, i) => (
                    <div key={`${row.key}_${i}`} style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 12 }}>
                      <span style={small}>{row.key}</span>
                      <strong style={{ color: TEXT, textAlign: "right" }}>{row.value}</strong>
                    </div>
                  ))}
                </div>
              </Card>
            ))}
          </>
        ) : null}

        {tab === "bifa" ? <BiFaPanel panels={panels} /> : null}

        {tab === "reference" ? (
          <ReferenceCards items={panels.xiaojuReferences} textOf={panels.xiaojuText} emptyText="当前盘暂无可展示的参考条目。" badge="参考" />
        ) : null}

        {tab === "overview" ? (
          <>
            <details
              className="xy-liuren-fold"
              data-testid="liuren-shensha-fold"
              open={shenshaOpen}
              onToggle={(event) => setShenshaOpen((event.currentTarget as HTMLDetailsElement).open)}
            >
              <summary>神煞与课体结构（辅助）</summary>
              <ShenShaSection panels={panels} />
            </details>
            {panels.overview.length ? (
              panels.overview.map((item: any, i: number) => (
                <Card key={`${item.key}_${i}`} heading={item.name} badge={item.group === "laiyi" ? "天将发用来意诀" : "天将杂主吉凶"}>
                  <div style={bodyText}>{panels.overviewText(item)}</div>
                  {item.evidence && item.evidence.length ? <div style={{ ...small, marginTop: 6 }}>依据：{item.evidence.join("；")}</div> : null}
                </Card>
              ))
            ) : (
              <Card>
                <div style={small}>当前盘未命中“天将发用来意诀/天将杂主吉凶”条目。</div>
              </Card>
            )}
          </>
        ) : null}

        {tab === "zhanduan" ? (
          <>
            <Card heading="占事类型" badge="占断向导">
              <ShadcnNativeSelect unstyled
                aria-label="六壬占事类型"
                value={zhanCategory}
                onChange={(e) => setZhanCategory(e.target.value)}
              >
                {panels.zhanduan.categories.map((c: any) => (
                  <option key={c.key} value={c.key}>{c.name}</option>
                ))}
              </ShadcnNativeSelect>
            </Card>
            {!zd ? (
              <Card>
                <div style={small}>在「占事类型」选择具体占事（婚姻 / 疾病 / 财运 / 官讼…），此处显示该类主用神、关键神将与宜忌。</div>
              </Card>
            ) : (
              <Card heading={zd.name} badge="占断向导">
                <div style={title}>主用神</div>
                <div style={bodyText}>{zd.mainYong.join("　")}</div>
                {zd.yongLuo.length ? (
                  <>
                    <div style={title}>用神落点（本盘）</div>
                    <div style={bodyText}>{zd.yongLuo.join("　")}</div>
                  </>
                ) : null}
                <div style={title}>关键神将</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                  {(zd.keyJiangPresent as string[]).map((j) => (
                    <span key={j} style={{ fontSize: 11, border: "1px solid #3fa45b88", borderRadius: 6, padding: "0 6px", color: "#3fa45b" }}>{`${j} ✓`}</span>
                  ))}
                  {(zd.keyJiangAbsent as string[]).map((j) => (
                    <span key={j} style={{ fontSize: 11, border: "1px solid rgba(148,163,184,0.35)", borderRadius: 6, padding: "0 6px", color: MUTED }}>{j}</span>
                  ))}
                </div>
                <div style={title}>宜见</div>
                {zd.favor.map((f: string, i: number) => (
                  <div key={i} style={bodyText}>· {f}</div>
                ))}
                <div style={title}>忌见</div>
                {zd.avoid.map((f: string, i: number) => (
                  <div key={i} style={bodyText}>· {f}</div>
                ))}
                <div style={title}>三传提示</div>
                <div style={bodyText}>{zd.sanChuanTip}</div>
                {zd.relBifa.length ? (
                  <>
                    <div style={title}>相关毕法</div>
                    {zd.relBifa.map((b: any) => (
                      <div key={b.no} style={{ ...bodyText, marginBottom: 2 }}>
                        <span style={{ fontWeight: 600 }}>{`${b.no}. ${b.name}`}</span>　{b.explain}
                      </div>
                    ))}
                  </>
                ) : null}
              </Card>
            )}
            {panels.yingqi.length ? (
              <Card heading="应期" badge="参考方向，非定论">
                {panels.yingqi.map((m: any) => (
                  <div key={m.method} style={{ lineHeight: "22px" }}>
                    <span style={{ color: ACCENT, fontWeight: 600 }}>{m.method}</span>
                    <span>{`：${m.dirs.join("、")}`}</span>
                    <span style={small}>{`　${m.note}`}</span>
                  </div>
                ))}
                <div style={{ ...small, marginTop: 4 }}>应期为六壬难点，仅供参考，以实际盘综合为准。</div>
              </Card>
            ) : null}
          </>
        ) : null}

        {tab === "xiang" ? (
          <>
            {!xiangEnabled ? (
              <Card>
                <div style={small}>取象未开启：在排盘设置里打开「取象」，此处显示本盘四课三传的类象。</div>
              </Card>
            ) : null}
            {xiangData ? (
              <Card heading={`三传关系　${panels.context.courseName || ""}`.trim()} badge="初→中→末">
                <SanChuanRelationMini data={xiangData} />
              </Card>
            ) : null}
            <div style={{ ...small, margin: "2px 0 0" }}>本盘四课三传在位地支类象（取象数据），供合盘断之。</div>
            {panels.xiang.length ? (
              panels.xiang.map((row) => (
                <div
                  key={row.branch}
                  data-selected-branch={selectedBranch && row.branch === selectedBranch ? "true" : undefined}
                  style={selectedBranch && row.branch === selectedBranch ? { outline: `1px solid ${ACCENT}`, borderRadius: "var(--xy-radius-md, 10px)" } : undefined}
                >
                <Card heading={`${row.xiang.branch}${row.xiang.shenName ? `　${row.xiang.shenName}` : ""}`} badge="取象">
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 10, fontSize: 12, color: SOFT }}>
                    {row.xiang.wuxing ? <span>五行：{row.xiang.wuxing}{row.xiang.wuxingXiang ? `（${row.xiang.wuxingXiang.keyword}）` : ""}</span> : null}
                    {row.xiang.direction ? <span>方位：{row.xiang.direction}</span> : null}
                    {row.xiang.liuqin ? <span>六亲：{row.xiang.liuqin}</span> : null}
                    {row.xiang.zhangsheng ? <span>{`${row.xiang.zhangshengElem}·长生：${row.xiang.zhangsheng}`}</span> : null}
                    {row.xiang.yima ? <span>驿马：{row.xiang.yima}</span> : null}
                  </div>
                  {row.xiang.symbol ? (
                    <>
                      <div style={title}>类象</div>
                      <div style={bodyText}>{row.xiang.symbol}</div>
                    </>
                  ) : null}
                  {row.xiang.relations && row.xiang.relations.length ? (
                    <>
                      <div style={title}>刑冲合害</div>
                      <div style={bodyText}>{row.xiang.relations.join("　")}</div>
                    </>
                  ) : null}
                  {row.xiang.relationNotes && row.xiang.relationNotes.length ? (
                    <>
                      <div style={title}>刑冲破害合·断用</div>
                      <div style={bodyText}>
                        {row.xiang.relationNotes.map((r: any, i: number) => (
                          <div key={i} style={{ lineHeight: "20px" }}>
                            <span style={{ color: r.type === "蜜中砒霜" ? WARN : ACCENT, fontWeight: 600 }}>{r.type}</span>
                            <span>{`：${r.note}`}</span>
                          </div>
                        ))}
                      </div>
                    </>
                  ) : null}
                  {row.xiang.wuxingXiang ? (
                    <>
                      <div style={title}>五行取象</div>
                      <div style={bodyText}>{`人物：${row.xiang.wuxingXiang.person}；身体：${row.xiang.wuxingXiang.body}；事：${row.xiang.wuxingXiang.affair}`}</div>
                    </>
                  ) : null}
                </Card>
                </div>
              ))
            ) : (
              <Card>
                <div style={small}>当前盘暂无可取象的在位地支。</div>
              </Card>
            )}
          </>
        ) : null}

        {tab === "qizheng" ? (
          <Card heading="七政" badge="日月五星">
            {panels.qizheng.length ? (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(74px, 1fr))", gap: 8 }}>
                {panels.qizheng.map((item: any) => (
                  <div
                    key={item.key}
                    style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 1, padding: "9px 4px 7px", borderRadius: 10, background: item.isYue ? "linear-gradient(180deg, rgba(212,160,23,0.18), rgba(212,160,23,0.04))" : "rgba(148,163,184,0.06)", border: item.isYue ? `1px solid ${ACCENT}` : "1px solid rgba(148,163,184,0.2)" }}
                  >
                    <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: 1, color: TEXT }}>
                      {item.name}
                      {item.retro ? <span style={{ color: WARN, marginInlineStart: 2, fontWeight: 800 }}>℞</span> : null}
                    </span>
                    <span style={{ fontSize: 21, fontWeight: 800, lineHeight: "26px", color: WX_COLOR[item.wx] || TEXT }}>{item.branch || "—"}</span>
                    <span style={small}>{`${item.wx || ""}${item.deg != null ? ` ${item.deg.toFixed(0)}°` : ""}`}</span>
                    {item.isYue ? <span style={{ ...small, color: ACCENT }}>月将</span> : null}
                  </div>
                ))}
              </div>
            ) : null}
            <div style={{ ...small, marginTop: 10, lineHeight: "18px" }}>
              七政所临之宫，色按五行。℞ 为逆行；月将即太阳过宫之神。
              本机未接入日月五星星历：除太阳（月将）外的六政为「未取数」，不生成近似星位。
            </div>
          </Card>
        ) : null}
        </>}
      </TabsContent>)}
    </Tabs>
  );
}
