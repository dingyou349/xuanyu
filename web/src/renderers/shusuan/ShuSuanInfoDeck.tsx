import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import React from "react";
import {
  TECHNIQUE_CONFIG,
  type ShuSuanSchool,
  type ShuSuanInfoTab,
} from "./shusuanConstants";
import { CanpingAnnualNativePanel } from "./CanpingAnnualNativePanel";

export interface ShuSuanInfoDeckProps {
  activeSchool: ShuSuanSchool;
  activeTab: ShuSuanInfoTab;
  setActiveTab: (tab: ShuSuanInfoTab) => void;
  dateStr: string;
  timeStr: string;
  gender: "male" | "female";
  ke: string;
  useKey: boolean;
  pillars: Array<{ key: string; label: string; ganzhi: string }>;
  shaozi: Record<string, any>;
  tieban: Record<string, any>;
  fendjing: Record<string, any>;
  canping: Record<string, any>;
  /** 参评逐岁流年原生 RPC 入参（缺时刻/四柱则面板显式未取数） */
  canpingRequest?: Record<string, unknown>;
  heluo: Record<string, any>;
  /** 四柱来源如实回显（原生/本地历法/手动覆写） */
  pillarSourceLabel?: string;
}

export function ShuSuanInfoDeck({
  activeSchool,
  activeTab,
  setActiveTab,
  dateStr,
  timeStr,
  gender,
  ke,
  useKey,
  pillars,
  shaozi,
  tieban,
  fendjing,
  canping,
  canpingRequest,
  heluo,
  pillarSourceLabel,
}: ShuSuanInfoDeckProps) {
  const cfg = TECHNIQUE_CONFIG[activeSchool] || TECHNIQUE_CONFIG.shaozi;
  const currentTabs = cfg.tabs || [
    { key: "overview", label: "概览" },
    { key: "pillars", label: "四柱" },
    { key: "text", label: "条文" },
  ];

  // 确保当前 activeTab 在当前 tabs 内，否则回退至第一项
  const effectiveTab =
    currentTabs.some((t) => t.key === activeTab) ? activeTab : currentTabs[0]?.key || "overview";

  // 参评：只读原生结果里的真实数组，不在前端重算/补造。
  const canpingDayun: any[] =
    activeSchool === "canping" && Array.isArray(canping.dayun) ? canping.dayun : [];
  const canpingLiunian =
    activeSchool === "canping" && canping.liunian && typeof canping.liunian === "object"
      ? (canping.liunian as Record<string, any>)
      : null;
  const mutedStyle: React.CSSProperties = {
    fontSize: 11,
    color: "var(--xy-text-secondary)",
    lineHeight: 1.6,
  };
  const tableCellStyle: React.CSSProperties = {
    padding: "3px 5px",
    borderBottom: "1px solid rgba(212,175,55,0.12)",
    verticalAlign: "top",
  };

  return (
    <aside className="shusuan-inspector-container" data-workbench-inspector="pane" aria-label="数算信息面板">
      {/* 头部标题与副标题 */}
      <div className="shusuan-inspector-header">
        <div className="shusuan-inspector-title" data-inspector-title>{cfg.infoTitle}</div>
        <div className="shusuan-inspector-sub">{cfg.infoSubTitle}</div>
      </div>

      <Tabs unstyled value={effectiveTab} onValueChange={(value) => {
        if (typeof value === "string") setActiveTab(value);
      }} style={{ display: "flex", flexDirection: "column", gap: 10, flex: 1, minHeight: 0 }}>
      {/* 动态选项卡栏 */}
      <TabsList unstyled fill activateOnFocus className="shusuan-subtab-strip" aria-label="数算信息分栏">
        {currentTabs.map((tab) => {
          const isActive = effectiveTab === tab.key;
          return (
            <TabsTrigger unstyled
              key={tab.key}
              value={tab.key}
              className={`shusuan-subtab-btn ${isActive ? "is-active" : ""}`}
              onClick={() => { if (isActive) setActiveTab(tab.key); }}
            >
              {tab.label}
            </TabsTrigger>
          );
        })}
      </TabsList>

      {/* 保留关联面板壳；业务内容只在当前页挂载，维持原来的切页生命周期。 */}
      {currentTabs.map((tab) => <TabsContent unstyled keepMounted key={tab.key} value={tab.key}
        style={{ flex: 1, overflowY: "auto", display: effectiveTab === tab.key ? "flex" : "none", flexDirection: "column", gap: 8 }}>
        {effectiveTab === tab.key && <>
        {/* 1. 概览 Tab (1:1 图2 结构) */}
        {effectiveTab === "overview" && (
          <>
            {/* 卡片 1: 起盘 */}
            <div className="horosa-huangji-info-card">
              <div className="horosa-huangji-info-heading">起盘</div>
              <div className="horosa-huangji-info-row">
                <span>起盘时间</span>
                <strong style={{ fontFamily: "monospace" }}>{dateStr} {timeStr}</strong>
              </div>
              <div className="horosa-huangji-info-row">
                <span>性别</span>
                <strong>{gender === "male" ? "男" : "女"}</strong>
              </div>
              {activeSchool !== "canping" && <div className="horosa-huangji-info-row">
                <span>刻数</span>
                <strong>{ke}</strong>
              </div>}
              {activeSchool === "shaozi" && <div className="horosa-huangji-info-row">
                <span>64钥匙细调</span>
                <strong style={{ color: useKey ? "var(--starlight-cyan)" : "#94a3b8" }}>{useKey ? "启用" : "关闭"}</strong>
              </div>}
              <div className="horosa-huangji-info-row">
                <span>四柱来源</span>
                <strong>{pillarSourceLabel || "自动换算"}</strong>
              </div>
            </div>

            {/* 卡片 2: 四柱 */}
            <div className="horosa-huangji-info-card">
              <div className="horosa-huangji-info-heading">四柱</div>
              {pillars.map((p) => (
                <div className="horosa-huangji-info-row" key={p.key}>
                  <span>{p.label}</span>
                  <strong style={{ color: "#f5d77f", fontSize: 13 }}>{p.ganzhi || "未取数"}</strong>
                </div>
              ))}
            </div>

            {/* 卡片 3: 四位起数 (邵子时) */}
            {activeSchool === "shaozi" && (
              <div className="horosa-huangji-info-card">
                <div className="horosa-huangji-info-heading">四位起数</div>
                <div className="horosa-huangji-info-row">
                  <span>年位</span>
                  <strong>{shaozi.yearDigit || 1} (坤)</strong>
                </div>
                <div className="horosa-huangji-info-row">
                  <span>月位</span>
                  <strong>{shaozi.monthDigit || 2} (坤)</strong>
                </div>
                <div className="horosa-huangji-info-row">
                  <span>日位</span>
                  <strong>{shaozi.dayDigit || 2} (坤)</strong>
                </div>
                <div className="horosa-huangji-info-row">
                  <span>时位</span>
                  <strong>{shaozi.hourDigit || 1} (乾)</strong>
                </div>
                <div className="horosa-huangji-info-row">
                  <span>条文号</span>
                  <strong style={{ color: "var(--starlight-cyan)", fontSize: 13 }}>{shaozi.tiaowenId || "—"}</strong>
                </div>
                <div className="horosa-huangji-info-row">
                  <span>集</span>
                  <strong>{shaozi.collection || "—"}</strong>
                </div>
                <div className="horosa-huangji-info-row">
                  <span>卦名</span>
                  <strong style={{ color: "#f5d77f" }}>{shaozi.guaName || "—"}</strong>
                </div>
              </div>
            )}

            {/* 卡片 4: 河洛纳音 (邵子时) */}
            {activeSchool === "shaozi" && (
              <div className="horosa-huangji-info-card">
                <div className="horosa-huangji-info-heading">河洛纳音</div>
                <div className="horosa-huangji-info-row">
                  <span>年河洛</span>
                  <strong>{shaozi.heLuoYear || 5}</strong>
                </div>
                <div className="horosa-huangji-info-row">
                  <span>日河洛</span>
                  <strong>{shaozi.heLuoDay || 8}</strong>
                </div>
                <div className="horosa-huangji-info-row">
                  <span>年纳音</span>
                  <strong>{shaozi.nayinYear || "—"}</strong>
                </div>
                <div className="horosa-huangji-info-row">
                  <span>日纳音</span>
                  <strong>{shaozi.nayinDay || "—"}</strong>
                </div>
                <div className="horosa-huangji-info-row">
                  <span>日主五行</span>
                  <strong style={{ color: "var(--aurora-teal)" }}>{shaozi.dayElement || "木"}</strong>
                </div>
              </div>
            )}

            {/* 铁板概览专享条目 */}
            {activeSchool === "tieban" && (
              <div className="horosa-huangji-info-card">
                <div className="horosa-huangji-info-heading">命身刻分</div>
                <div className="horosa-huangji-info-row">
                  <span>命宫</span>
                  <strong>{tieban.kunji?.ming_palace}</strong>
                </div>
                <div className="horosa-huangji-info-row">
                  <span>身宫</span>
                  <strong>{tieban.kunji?.shen_palace}</strong>
                </div>
                <div className="horosa-huangji-info-row">
                  <span>五行局</span>
                  <strong>{tieban.kunji?.wuxing_ju}</strong>
                </div>
              </div>
            )}
          </>
        )}

        {/* 2. 四柱 Tab */}
        {effectiveTab === "pillars" && (
          <div className="horosa-huangji-info-card">
            <div className="horosa-huangji-info-heading">四柱八字详批</div>
            {pillars.map((p) => (
              <div
                key={p.key}
                style={{
                  padding: "8px 10px",
                  background: "var(--xy-surface)",
                  border: "1px solid var(--xy-border-strong)",
                  borderRadius: 6,
                  marginBottom: 6,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
                  <span style={{ color: "#f5d77f", fontWeight: 700 }}>{p.label}</span>
                  <strong style={{ color: "var(--xy-text)", fontSize: 15 }}>{p.ganzhi}</strong>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 3. 条文 / 断语 Tab */}
        {(effectiveTab === "text" || effectiveTab === "verses" || effectiveTab === "queries") && (
          <div className="horosa-huangji-info-card">
            <div className="horosa-huangji-info-heading">神数真经条文</div>
            <div
              style={{
                fontSize: 13,
                lineHeight: 1.6,
                color: "#f5d77f",
                padding: "8px",
                background: "var(--xy-surface)",
                borderRadius: 6,
                border: "1px solid var(--xy-border-strong)",
              }}
            >
              {shaozi.tiaowenText || tieban.kunji?.verse || "待原生计算：本盘尚无条文数据。"}
            </div>
          </div>
        )}

        {/* 4. 起数 Tab */}
        {effectiveTab === "digits" && (
          <div className="horosa-huangji-info-card">
            <div className="horosa-huangji-info-heading">四位起数法则</div>
            <div style={{ fontSize: 11, color: "var(--xy-text-secondary)", lineHeight: 1.6 }}>
              <p>以年柱天干取洛书九宫集数（壬癸取一为坎，己取二为坤，甲取三为震...）；</p>
              <p>月、日、时干各依后天八卦配卦取位（乾一、坤二、震三、巽四、坎五、离六、艮七、兑八）；</p>
              <p>四位并列成四位条文编号，此乃邵夫子易数不传之秘。</p>
            </div>
          </div>
        )}

        {/* 5. 宫位 Tab (铁板) */}
        {effectiveTab === "palaces" && (
          <div className="horosa-huangji-info-card">
            <div className="horosa-huangji-info-heading">十二宫条文全录</div>
            <div style={{ fontSize: 11, color: "var(--xy-text-secondary)" }}>
              在中主舞台点击各宫位卡片可同步高亮查验。
            </div>
          </div>
        )}

        {/* 6. 大运 Tab：参评读原生 dayun 数组；其余门派无大运端点，只显示未取数状态 */}
        {effectiveTab === "dayun" && (
          activeSchool === "canping" ? (
            <div className="horosa-huangji-info-card">
              <div className="horosa-huangji-info-heading">大运（歲運）· 原生实算</div>
              {canpingDayun.length > 0 ? (
                <>
                  <div style={mutedStyle}>
                    排法：
                    {canping.dayunRule === "baziStyle"
                      ? `八字大运法（${canping.dayunForward ? "顺行" : "逆行"}${canping.baziSourced ? "，与八字盘同源" : ""}）`
                      : canping.dayunRule === "mingGongOne"
                        ? "命宫顺行 · 一岁起运"
                        : "命宫顺行 · 生日推起运"}
                    ；起运 {Number.isFinite(canping.qiyunAge) ? `${canping.qiyunAge} 岁` : "未取数"}
                    ；纳音 {canping.element || "未取数"} · {canping.partName || "未取数"}
                  </div>
                  <div style={{ maxHeight: 340, overflowY: "auto", marginTop: 6 }}>
                    <table
                      aria-label="参评原生大运表"
                      style={{ width: "100%", borderCollapse: "collapse", fontSize: 11.5 }}
                    >
                      <thead>
                        <tr>
                          <th style={{ ...tableCellStyle, textAlign: "left" }}>歲段</th>
                          <th style={{ ...tableCellStyle, textAlign: "left" }}>大运</th>
                          <th style={{ ...tableCellStyle, textAlign: "left" }}>顺</th>
                          <th style={{ ...tableCellStyle, textAlign: "left" }}>逆</th>
                        </tr>
                      </thead>
                      <tbody>
                        {canpingDayun.map((d: any, index: number) => {
                          const verses = d?.verses || {};
                          const range = Number.isFinite(d?.ageStart) && Number.isFinite(d?.ageEnd)
                            ? `${d.ageStart}-${d.ageEnd}`
                            : "未取数";
                          return (
                            <tr key={d?.index ?? index}>
                              <td style={tableCellStyle}>{range} 岁</td>
                              <td style={tableCellStyle}>
                                {d?.ganzi || d?.branch || "未取数"}
                                {d?.startYear && d?.endYear ? `（${d.startYear}-${d.endYear}）` : ""}
                              </td>
                              <td style={tableCellStyle}>
                                <b>{Number.isFinite(d?.numShun) ? d.numShun : "未取数"}</b>
                                {verses.textShun ? ` ${verses.textShun}` : "（条文未取数）"}
                              </td>
                              <td style={tableCellStyle}>
                                <b>{Number.isFinite(d?.numNi) ? d.numNi : "未取数"}</b>
                                {verses.textNi ? ` ${verses.textNi}` : "（条文未取数）"}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : (
                <div role="status" style={mutedStyle}>
                  未取数：原生参评盘未返回大运数组（canping.dayun），不以通用文案或示例运程代替。
                </div>
              )}
            </div>
          ) : (
            <div className="horosa-huangji-info-card">
              <div className="horosa-huangji-info-heading">大运流年步数</div>
              <div role="status" style={mutedStyle}>
                未取数：本门暂无原生大运结果（后端未提供该门大运端点）。
              </div>
            </div>
          )
        )}

        {/* 6b. 流年 Tab：参评挂载原生逐岁流年面板（真实 RPC；无参数显式未取数） */}
        {effectiveTab === "liunian" && (
          <div className="horosa-huangji-info-card">
            <div className="horosa-huangji-info-heading">流年（歲運）· 原生逐岁</div>
            {canpingLiunian ? (
              <div style={mutedStyle}>
                本盘单条流年：太岁 {canpingLiunian.taisuiBranch || "未取数"} ·
                大运 {canpingLiunian.dayunBranch || "未取数"} · 顺{" "}
                {Number.isFinite(canpingLiunian.numShun) ? canpingLiunian.numShun : "未取数"}
                {canpingLiunian.verses?.textShun ? ` ${canpingLiunian.verses.textShun}` : ""} · 逆{" "}
                {Number.isFinite(canpingLiunian.numNi) ? canpingLiunian.numNi : "未取数"}
                {canpingLiunian.verses?.textNi ? ` ${canpingLiunian.verses.textNi}` : ""}
              </div>
            ) : (
              <div style={mutedStyle}>本盘未返回单条流年；逐岁序列请在下方按真实原生入参查询。</div>
            )}
            {canpingRequest ? (
              <CanpingAnnualNativePanel request={canpingRequest} />
            ) : (
              <div role="status" style={mutedStyle}>
                未取数：缺少原生参评入参（出生时刻/四柱/性别），无法请求逐岁流年序列。
              </div>
            )}
          </div>
        )}

        {/* 7. 框架 Tab */}
        {effectiveTab === "framework" && (
          <div className="horosa-huangji-info-card">
            <div className="horosa-huangji-info-heading">铁板神数正统架构</div>
            <div style={{ fontSize: 11, color: "var(--xy-text-secondary)", lineHeight: 1.6 }}>
              太玄配数相合干支同数，考刻天干清八刻排定，八卦滚全八卦推荡，九十六局严密分部。
            </div>
          </div>
        )}

        {/* 8. 鬼谷分定经两头钳 / 命格 */}
        {(effectiveTab === "twoGan" || effectiveTab === "fate") && (
          <div className="horosa-huangji-info-card">
            <div className="horosa-huangji-info-heading">鬼谷分定经 · 命格详解</div>
            <div style={{ fontSize: 12, color: "#f5d77f", fontWeight: 700, marginBottom: 4 }}>
              {fendjing.minggeName || "—"}
            </div>
            <p style={{ fontSize: 11, color: "var(--xy-text-secondary)", lineHeight: 1.6 }}>
              {fendjing.judgment}
            </p>
          </div>
        )}

        {/* 9. 河洛理数详情 */}
        {(effectiveTab === "detail" || effectiveTab === "xiantian" || effectiveTab === "houtian") && (
          <div className="horosa-huangji-info-card">
            <div className="horosa-huangji-info-heading">河洛易理精蕴</div>
            <div style={{ fontSize: 11, color: "var(--xy-text-secondary)", lineHeight: 1.6 }}>
              天地之数五十有五，以天数配阳爻，地数配阴爻，元堂发微，吉凶昭然。
            </div>
          </div>
        )}

        {/* 10. 邵子参评数信息 */}
        {effectiveTab === "info" && (
          <div className="horosa-huangji-info-card">
            <div className="horosa-huangji-info-heading">金锁银匙秘决</div>
            <div style={{ fontSize: 11, color: "var(--xy-text-secondary)", lineHeight: 1.6 }}>
              部别：{canping.element} · {canping.partName}，日宫支：{canping.dayPalaceBranch}。
            </div>
          </div>
        )}
        </>}
      </TabsContent>)}
      </Tabs>
    </aside>
  );
}
