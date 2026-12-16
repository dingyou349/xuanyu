import type { CSSProperties, ReactNode } from "react";
import { KeyValueRow } from "@/components/shared/KeyValueRow";
import { Table as SharedTable } from "@/components/ui/table";
import { InspectorSection } from "@/components/workbench/InspectorSection";
import { WorkbenchInfoTabs } from "../../components/workbench/WorkbenchInfoTabs";
import {
  BU_JU_TEXT,
  DI_PAN,
  GONG_ZHU,
  GUA8,
  HUI_LIN_TEXT,
  KLINE_YONG_GONG_TEXT,
  PANG_TUI_TEXT,
  PANG_TUI_ZONG_TEXT,
  PI_KOUJING_LABEL,
  QIGUA_FA_OPTIONS,
  QI_GUA_TIANDI_TEXT,
  QU_BI_TEXT,
  SHENG_JIANG_TEXT,
  SI_XIANG_BASE,
  SI_XIANG_DEF_TEXT,
  STOCK_QI_GUA_TEXT,
  TIAN_DI_SHU_GAN,
  TIAN_DI_SHU_GUA,
  TUI_XUN_TEXT,
  WU_DONG_YAO_TEXT,
  XIAN_TIAN_GUA,
  YAN_PAN_RULES,
  ZHANG_DIE_NOTE,
  ZHENG_TUI_TEXT,
  ZHONG_GONG_NOTE,
  ZHU_YAO_TEXT,
  siXiangOf,
  zhengTuiText,
  type KlineForm,
  type XiaoChengTuQi,
  type buildXiaoChengTuView,
  type klineYongGong,
} from "../../platform/xiaochengtu/adapter";

const muted: CSSProperties = { color: "var(--xy-text-secondary)", fontSize: 12, lineHeight: 1.6 };

const TAB_LABEL: Record<string, string> = {
  tuidao: "推导",
  sixiang: "四象",
  yingqi: "应期",
  gongyi: "宫义",
  stock: "股市",
  qigua: "起卦",
};

function Row({ k, v }: { k: string; v: ReactNode }) {
  return <KeyValueRow label={k} value={v} />;
}

export interface XiaoChengTuDetailsProps {
  qi: XiaoChengTuQi | null;
  view: ReturnType<typeof buildXiaoChengTuView> | null;
  tabs: string[];
  activeTab: string;
  g0: number;
  kline: KlineForm;
  klineHit: ReturnType<typeof klineYongGong>;
  onTabChange: (tab: string) => void;
}

export function XiaoChengTuDetails({
  qi,
  view,
  tabs,
  activeTab,
  g0,
  kline,
  klineHit,
  onTabChange,
}: XiaoChengTuDetailsProps) {
  return (
    <aside data-workbench-inspector="pane" className="min-w-0 rounded-xl border border-xy-border p-2" aria-label="推演判读">
      <h3 data-inspector-title className="mb-2">推演判读</h3>
      <WorkbenchInfoTabs
        label="推演判读分目"
        panelClassName="mt-2 min-w-0"
        items={tabs.map((value) => ({ value, label: TAB_LABEL[value] }))}
        value={activeTab}
        onChange={onTabChange}
      >
        {qi && view ? (
          <InspectorSection title={TAB_LABEL[activeTab]}>
            {activeTab === "tuidao" ? (
              <div>
                {view.gongInfo ? (
                  <Row k="用宫所主" v={`${g0}宫${view.gongInfo.gua}(${view.gongInfo.fangwei}·${view.gongInfo.yue}) · 宫主${view.gongInfo.zhu}`} />
                ) : null}
                <Row k={`用宫 ${g0}${DI_PAN[g0]}`} v={view.tui.fuWei ? "天地盘同卦,伏位不动" : (view.tuiText || "暂无数据")} />
                {view.pang ? <Row k="旁推" v={zhengTuiText(view.pang) || "暂无数据"} /> : null}
                {!view.tui.fuWei
                  ? (view.tui.steps || []).map((s, i) => (
                      <Row key={`${s.gong}-${i}`} k={`第${i + 1}步`} v={`${s.diGua}宫见天盘${s.tianGua}(宫数${s.shu})`} />
                    ))
                  : null}
                <div style={{ ...muted, marginTop: 6 }}>{PANG_TUI_ZONG_TEXT}</div>
                <div style={{ ...muted, marginTop: 4 }}>{ZHENG_TUI_TEXT}{TUI_XUN_TEXT}{PANG_TUI_TEXT}</div>
                <div style={{ ...muted, marginTop: 4 }}>{BU_JU_TEXT}{WU_DONG_YAO_TEXT}</div>
              </div>
            ) : null}

            {activeTab === "sixiang" ? (
              <div>
                {view.siXiang.ben ? (
                  <Row
                    k={`本卦${qi.ben.name}`}
                    v={`${view.siXiang.ben.type}(${SI_XIANG_BASE[view.siXiang.ben.type] || ""}) · ${view.siXiang.ben.yi} · 上${view.siXiang.ben.up}${view.siXiang.ben.sheng.up === "升" ? "↑" : "↓"}下${view.siXiang.ben.lo}${view.siXiang.ben.sheng.lo === "升" ? "↑" : "↓"} · ${view.siXiang.ben.dePei ? "得配" : "失配"}为${view.siXiang.ben.qingWei}:${view.siXiang.ben.ci}`}
                  />
                ) : null}
                {view.siXiang.zhi ? (
                  <Row
                    k={`之卦${qi.zhi.name}`}
                    v={`${view.siXiang.zhi.type}(${SI_XIANG_BASE[view.siXiang.zhi.type] || ""}) · ${view.siXiang.zhi.yi} · 上${view.siXiang.zhi.up}${view.siXiang.zhi.sheng.up === "升" ? "↑" : "↓"}下${view.siXiang.zhi.lo}${view.siXiang.zhi.sheng.lo === "升" ? "↑" : "↓"} · ${view.siXiang.zhi.dePei ? "得配" : "失配"}为${view.siXiang.zhi.qingWei}:${view.siXiang.zhi.ci}`}
                  />
                ) : null}
                <Row k="细判口径" v={PI_KOUJING_LABEL[view.siXiang.koujing]} />
                <details style={{ marginTop: 6 }}>
                  <summary style={{ fontSize: 12.5, cursor: "pointer" }}>六十四式总表（上卦 × 下卦）</summary>
                  <SharedTable density="compact" aria-label="六十四式总表" containerProps={{ style: { marginTop: 6 } }} style={{ borderCollapse: "collapse", fontSize: 11.5 }}>
                    <thead>
                      <tr>
                        <th scope="col" style={{ padding: "2px 6px" }}>上＼下</th>
                        {GUA8.map((g) => <th key={g} scope="col" style={{ padding: "2px 6px" }}>{g}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {GUA8.map((up) => (
                        <tr key={up}>
                          <th scope="row" style={{ padding: "2px 6px" }}>{up}</th>
                          {GUA8.map((lo) => {
                            const s = siXiangOf(up, lo, view.siXiang.koujing);
                            const cur = view.siXiang.ben && view.siXiang.ben.up === up && view.siXiang.ben.lo === lo;
                            return (
                              <td
                                key={lo}
                                style={{
                                  padding: "2px 6px",
                                  border: "1px solid var(--xy-border)",
                                  background: cur ? "var(--xy-accent-soft)" : "transparent",
                                }}
                              >
                                {s ? s.type : "暂无数据"}
                                <em className="not-italic text-xy-text-secondary">{s ? s.ci : ""}</em>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </SharedTable>
                </details>
                <div style={{ ...muted, marginTop: 6 }}>
                  <div>阖辟往来:阖吉、辟凶、往悔、來吝(四象配断之纲)。</div>
                  <div style={{ marginTop: 4 }}>{SI_XIANG_DEF_TEXT}</div>
                  <div style={{ marginTop: 4 }}>{HUI_LIN_TEXT}</div>
                  <div style={{ marginTop: 4 }}>{QU_BI_TEXT}</div>
                </div>
              </div>
            ) : null}

            {activeTab === "yingqi" ? (
              <div>
                <Row
                  k="数占"
                  v={view.shuZhan && view.shuZhan.sum != null
                    ? `正推链宫数相加 = ${view.shuZhan.sum}(问数以数应)`
                    : view.shuZhan && view.shuZhan.fuWei ? "伏位无链和,参旁推" : "暂无数据"}
                />
                <Row k="三分·旬" v={view.sanFen ? `用宫得 ${view.sanFen.gua} 卦 → ${view.sanFen.xun}旬(上/中/下旬)` : "暂无数据"} />
                <Row k="两分·半月(升降)" v={view.liangFen ? `用宫得 ${view.liangFen.gua} 卦 → ${view.liangFen.ban}月(${view.liangFen.yy})` : "暂无数据"} />
                <Row k="两分·阴阳(定支)" v={view.liangFenZhi ? `用宫得 ${view.liangFenZhi.gua} 卦 → 属${view.liangFenZhi.yy}支` : "暂无数据"} />
                {view.yingQi && view.yingQi.summary ? (
                  <div style={{ marginTop: 8 }}>
                    <Row k="应期推演" v={<strong>{view.yingQi.summary}</strong>} />
                    <ol style={{ margin: "6px 0 0", paddingLeft: 18, fontSize: 12, lineHeight: 1.75 }}>
                      {(view.yingQi.steps || []).map((s, i) => (
                        <li key={i}><b style={{ fontWeight: 600 }}>{s.label}</b>:{s.text}</li>
                      ))}
                    </ol>
                    <div style={{ ...muted, marginTop: 4 }}>(系载例归纳:非书中另立之明文总则,仅供推寻参照)</div>
                  </div>
                ) : (
                  <Row k="应期推演" v="暂无数据(本局正推链未归纳出日/月)" />
                )}
                <div style={{ ...muted, marginTop: 8 }}>
                  三分法定上/中/下旬,两分法有二用:定前/后半月(升降)与定月建之支(阴阳);应期卦取用宫天盘卦(与股市幅度/涨跌分治)。
                </div>
              </div>
            ) : null}

            {activeTab === "gongyi" ? (
              <div>
                <div style={{ fontSize: 12, lineHeight: 1.85 }}>
                  {[9, 8, 7, 6, 4, 3, 2, 1].map((g) => (
                    <div
                      key={g}
                      style={{
                        padding: "3px 6px",
                        borderRadius: 6,
                        background: g === g0 ? "var(--xy-accent-soft)" : "transparent",
                      }}
                    >
                      <b style={{ fontWeight: 600 }}>{`${g}宫`}</b> {GONG_ZHU[g]}
                      {g === g0 ? " ← 用宫" : ""}
                    </div>
                  ))}
                </div>
                <div style={{ ...muted, marginTop: 8 }}>
                  <div>{SHENG_JIANG_TEXT}</div>
                  <div style={{ marginTop: 4 }}>{ZHU_YAO_TEXT}</div>
                  <div style={{ marginTop: 4 }}>{ZHONG_GONG_NOTE}</div>
                </div>
              </div>
            ) : null}

            {activeTab === "stock" && view.stock ? (
              <div>
                <Row
                  k="幅度三分"
                  v={view.stock.benUpFuDu
                    ? `${view.stock.benUpFuDu.gua} 主爻位 ${view.stock.benUpFuDu.zhuYao} · 幅度${view.stock.benUpFuDu.fudu}`
                    : "暂无数据"}
                />
                <Row k="涨跌两分" v={view.stock.benUpZhangDie ? `上卦${qi.ben.up} → ${view.stock.benUpZhangDie}` : "暂无数据"} />
                <Row
                  k="K线定用宫"
                  v={klineHit
                    ? `${klineHit.key} → ${klineHit.gua}宫(${klineHit.gong})${klineHit.inferred ? "·推补" : ""}`
                    : kline.body === "doji" ? "十字星阴阳莫辨,须手动择用宫 → 暂无数据" : "暂无数据：K线形态未选"}
                />
                <Row
                  k="研判·开盘"
                  v={view.stock.openGua
                    ? `用宫天盘${view.stock.openGua} → ${view.stock.openZhangDie || "暂无数据"}(幅度${view.stock.openFuDu || "暂无数据"})`
                    : "暂无数据"}
                />
                <Row
                  k="研判·收盘"
                  v={view.stock.closeGua
                    ? `正推末卦${view.stock.closeGua} → ${view.stock.closeZhangDie || "暂无数据"}(幅度${view.stock.closeFuDu || "暂无数据"})`
                    : "暂无数据"}
                />
                <div style={{ ...muted, marginTop: 8 }}>{YAN_PAN_RULES.slice(0, 4).join(" ")}</div>
                <div style={{ ...muted, marginTop: 4 }}>{ZHANG_DIE_NOTE}{KLINE_YONG_GONG_TEXT}</div>
                <div style={{ ...muted, marginTop: 4, whiteSpace: "pre-wrap" }}>{STOCK_QI_GUA_TEXT}</div>
              </div>
            ) : null}

            {activeTab === "qigua" ? (
              <div>
                {(qi.steps || []).map((s, i) => (
                  <Row key={`${s.label}-${i}`} k={s.label} v={`${s.detail} → ${String(s.value)}`} />
                ))}
                {!(qi.steps || []).length ? (
                  <Row k="起卦" v={`手动:${qi.ben.name} 动 ${(qi.dongYaos || []).join("、") || "无"}`} />
                ) : null}
                {qi.mode === "number" ? (
                  <div style={{ ...muted, marginTop: 8 }}>
                    <div>
                      天地数:{TIAN_DI_SHU_GAN.map((gan, i) => `${gan}${i + 1}${TIAN_DI_SHU_GUA[i]}`).join(" ")}
                      (十为模,奇阳偶阴;乾坤二卦重出)
                    </div>
                    <div>先天数:{XIAN_TIAN_GUA.map((g, i) => `${i + 1}${g}`).join(" ")} (八为模)</div>
                    <div style={{ marginTop: 4 }}>{QI_GUA_TIANDI_TEXT}</div>
                  </div>
                ) : null}
                <div style={{ ...muted, marginTop: 8 }}>
                  {`起卦法:${QIGUA_FA_OPTIONS.find((o) => o.value === qi.mode)?.label || qi.mode}`}
                  {qi.mode === "dayan" || qi.mode === "yaoqian" ? ` · 六爻数 ${(qi.counts || []).join("、")}` : ""}
                  {qi.qiguaShu ? ` · 配数:${qi.qiguaShu === "xiantian" ? "先天数" : "天地数"}` : ""}
                </div>
              </div>
            ) : null}
          </InspectorSection>
        ) : (
          <p data-inspector-status>起卦后显示推演判读。</p>
        )}
      </WorkbenchInfoTabs>
      <details className="mt-3">
        <summary style={{ fontSize: 12.5, cursor: "pointer" }}>小成图理法(古籍原文)</summary>
        <div style={{ ...muted, marginTop: 6 }}>{SI_XIANG_DEF_TEXT}</div>
      </details>
    </aside>
  );
}
