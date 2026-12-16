import { TabsContent } from "@/components/ui/tabs";
import type { LiurenPanels } from "../../platform/liureng/panels";
import { DA_GE_META } from "../../platform/zeri/liurengMainCore.js";
import SanChuanRelationMini from "../../platform/liureng/LRSanChuanRelationMini.jsx";
import { zhangShengKeyShort } from "../../platform/liureng/LRZhangSheng.js";
import {
  LIUREN_QUICK_GUIDE,
  PAN_STYLE_PLAIN,
  plainLinkLabel,
  plainStageRole,
  plainWangShuaiHint,
  TIAN_JIANG_GLOSSARY,
} from "./liurenPlainCopy";
import type {
  LiurenBiFaItem,
  LiurenDaGeMetaEntry,
  LiurenReferenceItem,
  LiurenSanChuanRelationData,
  LiurenWangShuaiItem,
  LiurenXiangRow,
  LiurenYingQiItem,
  LiurenZhanCategory,
  LiurenZhanDuanEntry,
} from "./liurenTypes";
import { DeckSection } from "./LiuRenDeckPrimitives";

export interface LiuRenDualPlainTabsProps {
  panels: LiurenPanels;
  category: string;
  onCategoryChange: (category: string) => void;
  selectedBranch: string;
  onSelectBranch: (branch: string) => void;
  jiangToBranch: Record<string, string>;
  zd: LiurenZhanDuanEntry | null;
  xiangData: LiurenSanChuanRelationData | null;
  panStyleName: string;
  dageLeadMeta?: LiurenDaGeMetaEntry;
}

export function LiuRenDualPlainTabs({
  panels,
  category,
  onCategoryChange,
  selectedBranch,
  onSelectBranch,
  jiangToBranch,
  zd,
  xiangData,
  panStyleName,
  dageLeadMeta,
}: LiuRenDualPlainTabsProps) {
  const categories = panels.zhanduan.categories as LiurenZhanCategory[];
  const wangShuai = (panels.shensha.wangShuai || []) as LiurenWangShuaiItem[];
  const yingqi = panels.yingqi as LiurenYingQiItem[];
  const xiangRows = panels.xiang as LiurenXiangRow[];
  const dageItems = panels.dage as LiurenReferenceItem[];
  const xiaojuMainItems = panels.xiaojuMain as LiurenReferenceItem[];
  const bifaItems = panels.bifa as LiurenBiFaItem[];
  const dageMetaMap = DA_GE_META as Record<string, LiurenDaGeMetaEntry>;

  return (
    <>
      {/* 1. 白话断势 */}
      <TabsContent value="plain-trend" className="liuren-deck-panel">
        <DeckSection title="你想问什么事？" badge="按占事看用神">
          <div className="liuren-category-chips" role="group" aria-label="快捷选择占事类型">
            {categories.map((c) => (
              <button
                key={c.key}
                type="button"
                aria-pressed={category === c.key}
                className={`liuren-cat-chip${category === c.key ? " is-active" : ""}`}
                onClick={() => onCategoryChange(c.key)}
              >
                {c.name}
              </button>
            ))}
          </div>
        </DeckSection>

        {/* 课局定调 + 三阶段白话走势 */}
        <DeckSection
          title={`总势速览 · ${panels.context.courseName || "六壬课"}`}
          badge={panStyleName || "九宗门"}
        >
          {dageLeadMeta && (
            <div className="liuren-plain-lead">
              <strong>{dageLeadMeta.highlight}</strong>
              <p>{dageLeadMeta.summary}</p>
            </div>
          )}
          {panStyleName && PAN_STYLE_PLAIN[panStyleName] && (
            <p className="liuren-body-text">
              <strong>{panStyleName}：</strong>
              {PAN_STYLE_PLAIN[panStyleName]}
            </p>
          )}

          <div className="liuren-stage-timeline">
            {wangShuai.map((w, idx) => {
              const role = plainStageRole(idx);
              const jiang = panels.engine?.sanChuan?.tianJiang?.[idx] || "";
              const qin = panels.engine?.sanChuan?.liuQin?.[idx] || "";
              const link = panels.sanChuanRelation.facts?.links?.[idx];
              const isKong = (panels.context.xunKongBranches || []).includes(w.zhi);
              return (
                <div key={w.pos} className="liuren-timeline-item">
                  <button
                    type="button"
                    className={`liuren-timeline-btn${selectedBranch === w.zhi ? " is-selected" : ""}`}
                    onClick={() => onSelectBranch(w.zhi)}
                  >
                    <span className="liuren-timeline-stage">{role.tag}</span>
                    <strong className="liuren-timeline-core">
                      {w.zhi} · {jiang || "—"} {qin ? `(${qin})` : ""}
                    </strong>
                    <span className={`liuren-ws-tag is-ws-${w.ws}`}>{w.ws}</span>
                    {isKong && <span className="liuren-chip is-kong">旬空</span>}
                  </button>
                  <p className="liuren-timeline-desc">
                    {role.plain} — {plainWangShuaiHint(w.ws)}
                    {isKong ? "（逢旬空，此阶段多有虚浮、延迟或待出空落实）" : ""}。
                  </p>
                  {link && (
                    <div className="liuren-timeline-link">
                      ↓ {plainLinkLabel(link.rel)}（{link.rel}）
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </DeckSection>

        {/* 占事专属用神与宜忌 */}
        {zd ? (
          <DeckSection title={`${zd.name} · 断事要点`} badge="占断向导">
            <div className="liuren-mini-heading">重点看哪里（主用神）</div>
            <p className="liuren-body-text">{zd.mainYong.join("；")}</p>

            {zd.keyJiangPresent.length > 0 && (
              <>
                <div className="liuren-mini-heading">本盘已在位的关键神将</div>
                <div className="liuren-pill-row">
                  {zd.keyJiangPresent.map((j) => (
                    <button
                      key={j}
                      type="button"
                      className="liuren-jiang-hit-pill"
                      onClick={() => jiangToBranch[j] && onSelectBranch(jiangToBranch[j])}
                    >
                      {`${j} ✓`}
                    </button>
                  ))}
                </div>
              </>
            )}

            <div className="liuren-favor-avoid-grid">
              <div className="liuren-favor-box">
                <div className="liuren-mini-heading is-safe">宜见（顺象）</div>
                {zd.favor.map((f, i) => (
                  <p key={i} className="liuren-body-text">· {f}</p>
                ))}
              </div>
              <div className="liuren-avoid-box">
                <div className="liuren-mini-heading is-danger">忌见（防阻）</div>
                {zd.avoid.map((f, i) => (
                  <p key={i} className="liuren-body-text">· {f}</p>
                ))}
              </div>
            </div>

            {zd.sanChuanTip && (
              <>
                <div className="liuren-mini-heading">三传走势提醒</div>
                <p className="liuren-body-text">{zd.sanChuanTip}</p>
              </>
            )}
          </DeckSection>
        ) : null}

        {yingqi.length > 0 && (
          <DeckSection title="应期参考（事情何时见分晓）" badge="参考方向">
            {yingqi.map((m) => (
              <div key={m.method} className="liuren-line-item">
                <strong className="liuren-accent-inline">{m.method}：</strong>
                <span>{m.dirs.join("、")}</span>
                <span className="liuren-hint-inline">（{m.note}）</span>
              </div>
            ))}
          </DeckSection>
        )}
      </TabsContent>

      {/* 2. 神将取象 */}
      <TabsContent value="plain-xiang" className="liuren-deck-panel">
        {xiangData && (
          <DeckSection title={`三传递生递克 · ${panels.context.courseName || ""}`} badge="初→中→末">
            <SanChuanRelationMini data={xiangData} />
          </DeckSection>
        )}
        <p className="liuren-hint-text">点击下方任意在位地支卡，即可在式盘上同步高亮对应宫位。</p>
        {xiangRows.length > 0 ? (
          xiangRows.map((row) => (
            <div
              key={row.branch}
              data-liuren-xiang-branch={row.branch}
              data-selected-branch={selectedBranch === row.branch ? "true" : undefined}
              className={`liuren-xiang-card-wrap${selectedBranch === row.branch ? " is-selected" : ""}`}
            >
              <DeckSection
                title={`${row.xiang.branch}${row.xiang.shenName ? ` · ${row.xiang.shenName}` : ""}`}
                badge={row.xiang.liuqin || "取象"}
              >
                <button
                  type="button"
                  className="liuren-xiang-locate-btn"
                  onClick={() => onSelectBranch(row.branch)}
                >
                  在盘面定位「{row.branch}」
                </button>
                <div className="liuren-meta-strip">
                  {row.xiang.wuxing && <span>五行：{row.xiang.wuxing}</span>}
                  {row.xiang.direction && <span>方位：{row.xiang.direction}</span>}
                  {row.xiang.zhangsheng && (
                    <span>{`${zhangShengKeyShort(row.xiang.zhangshengElem)}长生：${row.xiang.zhangsheng}`}</span>
                  )}
                </div>
                {row.xiang.wuxingXiang && (
                  <p className="liuren-body-text">
                    <strong>人/身/事：</strong>
                    {`${row.xiang.wuxingXiang.person} ｜ ${row.xiang.wuxingXiang.body} ｜ ${row.xiang.wuxingXiang.affair}`}
                  </p>
                )}
                {row.xiang.symbol && <p className="liuren-body-text liuren-is-muted">类象：{row.xiang.symbol}</p>}
              </DeckSection>
            </div>
          ))
        ) : (
          <DeckSection>
            <p className="liuren-hint-text">当前盘暂无可取象的在位地支。</p>
          </DeckSection>
        )}
      </TabsContent>

      {/* 3. 课格精华 */}
      <TabsContent value="plain-dage" className="liuren-deck-panel">
        {dageItems.length > 0 ? (
          dageItems.map((item) => {
            const meta = dageMetaMap[item.key];
            return (
              <DeckSection key={item.key} title={item.name} badge="本盘大格">
                {meta?.highlight && (
                  <div className="liuren-plain-lead">
                    <strong>{meta.highlight}</strong>
                    {meta.summary && <p>{meta.summary}</p>}
                  </div>
                )}
                <p className="liuren-body-text">{panels.dageText(item)}</p>
              </DeckSection>
            );
          })
        ) : (
          <DeckSection title="本盘大格">
            <p className="liuren-hint-text">当前盘暂未命中可判定的大格。</p>
          </DeckSection>
        )}

        {xiaojuMainItems.length > 0 && (
          <>
            <div className="liuren-section-divider-label">命中课体小局（{xiaojuMainItems.length}）</div>
            {xiaojuMainItems.map((item) => (
              <DeckSection key={item.key} title={item.name} badge="小局">
                <p className="liuren-body-text">{panels.xiaojuText(item)}</p>
                {item.evidence && item.evidence.length > 0 && (
                  <p className="liuren-hint-text">依据：{item.evidence.join("；")}</p>
                )}
              </DeckSection>
            ))}
          </>
        )}

        {bifaItems.length > 0 && (
          <>
            <div className="liuren-section-divider-label">命中《毕法赋》（{bifaItems.length}）</div>
            {bifaItems.map((item) => (
              <DeckSection key={item.no} title={`${item.no}. ${item.name}`} badge="毕法">
                <p className="liuren-body-text">{item.explain}</p>
                {item.evidence && item.evidence.length > 0 && (
                  <p className="liuren-hint-text">依据：{item.evidence.join("；")}</p>
                )}
              </DeckSection>
            ))}
          </>
        )}
      </TabsContent>

      {/* 4. 六壬速识 */}
      <TabsContent value="plain-guide" className="liuren-deck-panel">
        <DeckSection title="一分钟看懂大六壬" badge="新手导读">
          <div className="liuren-guide-list">
            {LIUREN_QUICK_GUIDE.map((g) => (
              <div key={g.title} className="liuren-guide-item">
                <strong>{g.title}</strong>
                <p>{g.summary}</p>
              </div>
            ))}
          </div>
        </DeckSection>

        <DeckSection title="十二天将速查" badge="点将定位盘面">
          <div className="liuren-jiang-glossary">
            {TIAN_JIANG_GLOSSARY.map((item) => {
              const landed = jiangToBranch[item.name] || "";
              const isSelected = Boolean(landed) && selectedBranch === landed;
              return (
                <button
                  key={item.name}
                  type="button"
                  className={`liuren-glossary-tile${isSelected ? " is-selected" : ""}`}
                  onClick={() => landed && onSelectBranch(landed)}
                >
                  <div className="liuren-glossary-head">
                    <span className={`liuren-polarity-dot is-${item.polarity}`}>{item.polarity}</span>
                    <strong>{item.name}</strong>
                    {landed && <span className="liuren-glossary-pos">临{landed}</span>}
                  </div>
                  <div className="liuren-glossary-kw">{item.keywords}</div>
                  <p className="liuren-glossary-plain">{item.plain}</p>
                </button>
              );
            })}
          </div>
        </DeckSection>
      </TabsContent>
    </>
  );
}
