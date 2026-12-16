import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { TabsContent } from "@/components/ui/tabs";
import type { LiurenPanels } from "../../platform/liureng/panels";
import SanChuanRelationMini from "../../platform/liureng/LRSanChuanRelationMini.jsx";
import { zhangShengKeyShort } from "../../platform/liureng/LRZhangSheng.js";
import type {
  LiurenBiFaItem,
  LiurenOverviewItem,
  LiurenQiZhengItem,
  LiurenReferenceItem,
  LiurenSanChuanRelationData,
  LiurenXiangRow,
  LiurenYingQiItem,
  LiurenZhanCategory,
  LiurenZhanDuanEntry,
} from "./liurenTypes";
import { BiFaBrowseBlock, DeckSection } from "./LiuRenDeckPrimitives";
import { ShenShaProView } from "./LiuRenShenShaProView";

export interface LiuRenDualProTabsProps {
  panels: LiurenPanels;
  category: string;
  onCategoryChange: (category: string) => void;
  selectedBranch: string;
  onSelectBranch: (branch: string) => void;
  jiangToBranch: Record<string, string>;
  zd: LiurenZhanDuanEntry | null;
  xiangData: LiurenSanChuanRelationData | null;
}

export function LiuRenDualProTabs({
  panels,
  category,
  onCategoryChange,
  selectedBranch,
  onSelectBranch,
  jiangToBranch,
  zd,
  xiangData,
}: LiuRenDualProTabsProps) {
  const dageItems = panels.dage as LiurenReferenceItem[];
  const xiaojuMainItems = panels.xiaojuMain as LiurenReferenceItem[];
  const xiaojuRefItems = panels.xiaojuReferences as LiurenReferenceItem[];
  const bifaItems = panels.bifa as LiurenBiFaItem[];
  const categories = panels.zhanduan.categories as LiurenZhanCategory[];
  const yingqi = panels.yingqi as LiurenYingQiItem[];
  const overviewItems = panels.overview as LiurenOverviewItem[];
  const xiangRows = panels.xiang as LiurenXiangRow[];
  const qizhengItems = panels.qizheng as LiurenQiZhengItem[];

  return (
    <>
      {/* 1. 课格·毕法 */}
      <TabsContent value="pro-geju" className="liuren-deck-panel">
        <p className="liuren-hint-text">大格按课式/全课克贼机械命中；小局按三传与课体条件命中；毕法仅高置信条目自动命中。</p>

        <div className="liuren-section-divider-label">大格命中</div>
        {dageItems.length > 0 ? (
          dageItems.map((item) => (
            <DeckSection key={item.key} title={item.name} badge="课式命中">
              <p className="liuren-body-text">{panels.dageText(item)}</p>
              {item.evidence && item.evidence.length > 0 && (
                <p className="liuren-hint-text">依据：{item.evidence.join("；")}</p>
              )}
            </DeckSection>
          ))
        ) : (
          <DeckSection>
            <p className="liuren-hint-text">当前盘暂未命中可判定的大格。</p>
          </DeckSection>
        )}

        <div className="liuren-section-divider-label">小局命中</div>
        {xiaojuMainItems.length > 0 ? (
          xiaojuMainItems.map((item) => (
            <DeckSection key={item.key} title={item.name} badge="小局">
              <p className="liuren-body-text">{panels.xiaojuText(item)}</p>
              {item.evidence && item.evidence.length > 0 && (
                <p className="liuren-hint-text">依据：{item.evidence.join("；")}</p>
              )}
            </DeckSection>
          ))
        ) : (
          <DeckSection>
            <p className="liuren-hint-text">当前盘暂未命中已收录的小局条件。</p>
          </DeckSection>
        )}

        <div className="liuren-section-divider-label">毕法命中</div>
        {bifaItems.length > 0 ? (
          bifaItems.map((item) => (
            <DeckSection key={item.no} title={`${item.no}. ${item.name}`} badge="毕法">
              <p className="liuren-body-text">{item.explain}</p>
              {item.evidence && item.evidence.length > 0 && (
                <p className="liuren-hint-text">依据：{item.evidence.join("；")}</p>
              )}
            </DeckSection>
          ))
        ) : (
          <DeckSection>
            <p className="liuren-hint-text">本盘暂未机械命中可判定之毕法（仅高置信条目自动命中）。</p>
          </DeckSection>
        )}

        <BiFaBrowseBlock panels={panels} />

        {xiaojuRefItems.length > 0 && (
          <details className="liuren-deck-fold">
            <summary>{`常驻参考条目（${xiaojuRefItems.length} 条）`}</summary>
            <div className="liuren-deck-fold-body">
              {xiaojuRefItems.map((item) => (
                <DeckSection key={item.key} title={item.name} badge="参考">
                  <p className="liuren-body-text">{panels.xiaojuText(item)}</p>
                </DeckSection>
              ))}
            </div>
          </details>
        )}
      </TabsContent>

      {/* 2. 占断·应期 */}
      <TabsContent value="pro-zhanduan" className="liuren-deck-panel">
        <DeckSection title="占事类型" badge="占断向导">
          <ShadcnNativeSelect
            aria-label="六壬占事类型"
            value={category}
            onChange={(e) => onCategoryChange(e.target.value)}
          >
            {categories.map((c) => (
              <option key={c.key} value={c.key}>
                {c.name}
              </option>
            ))}
          </ShadcnNativeSelect>
        </DeckSection>

        {!zd ? (
          <DeckSection>
            <p className="liuren-hint-text">选择具体占事（婚姻 / 疾病 / 财运 / 官讼…），显示主用神、本盘落点、关键神将与宜忌。</p>
          </DeckSection>
        ) : (
          <DeckSection title={zd.name} badge="占断向导">
            <div className="liuren-mini-heading">主用神</div>
            <p className="liuren-body-text">{zd.mainYong.join("　")}</p>

            {zd.yongLuo.length > 0 && (
              <>
                <div className="liuren-mini-heading">用神落点（本盘）</div>
                <div className="liuren-pill-row">
                  {zd.yongLuo.map((line) => {
                    const branchMatch = line.match(/[子丑寅卯辰巳午未申酉戌亥]/);
                    return (
                      <button
                        key={line}
                        type="button"
                        className="liuren-branch-pill"
                        onClick={() => branchMatch && onSelectBranch(branchMatch[0])}
                      >
                        {line}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            <div className="liuren-mini-heading">关键神将</div>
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
              {zd.keyJiangAbsent.map((j) => (
                <span key={j} className="liuren-jiang-miss-pill">
                  {j}
                </span>
              ))}
            </div>

            <div className="liuren-favor-avoid-grid">
              <div className="liuren-favor-box">
                <div className="liuren-mini-heading is-safe">宜见</div>
                {zd.favor.map((f, i) => (
                  <p key={i} className="liuren-body-text">· {f}</p>
                ))}
              </div>
              <div className="liuren-avoid-box">
                <div className="liuren-mini-heading is-danger">忌见</div>
                {zd.avoid.map((f, i) => (
                  <p key={i} className="liuren-body-text">· {f}</p>
                ))}
              </div>
            </div>

            <div className="liuren-mini-heading">三传提示</div>
            <p className="liuren-body-text">{zd.sanChuanTip}</p>

            {zd.relBifa.length > 0 && (
              <>
                <div className="liuren-mini-heading">相关毕法</div>
                {zd.relBifa.map((b) => (
                  <p key={b.no} className="liuren-body-text">
                    <strong>{`${b.no}. ${b.name}`}</strong>　{b.explain}
                  </p>
                ))}
              </>
            )}
          </DeckSection>
        )}

        {yingqi.length > 0 && (
          <DeckSection title="应期" badge="参考方向，非定论">
            {yingqi.map((m) => (
              <div key={m.method} className="liuren-line-item">
                <strong className="liuren-accent-inline">{m.method}：</strong>
                <span>{m.dirs.join("、")}</span>
                <span className="liuren-hint-inline">　{m.note}</span>
              </div>
            ))}
            <p className="liuren-hint-text">应期为六壬难点，仅供参考，以实际盘综合为准。</p>
          </DeckSection>
        )}
      </TabsContent>

      {/* 3. 神煞·空遁 */}
      <TabsContent value="pro-shensha" className="liuren-deck-panel">
        <ShenShaProView
          panels={panels}
          selectedBranch={selectedBranch}
          onSelectBranch={onSelectBranch}
        />
      </TabsContent>

      {/* 4. 取象·传系 */}
      <TabsContent value="pro-xiang" className="liuren-deck-panel">
        {xiangData && (
          <DeckSection title={`三传关系 · ${panels.context.courseName || ""}`} badge="初→中→末">
            <SanChuanRelationMini data={xiangData} />
          </DeckSection>
        )}

        {overviewItems.length > 0 && (
          <>
            <div className="liuren-section-divider-label">天将发用来意与杂主</div>
            {overviewItems.map((item, i) => (
              <DeckSection
                key={`${item.key}_${i}`}
                title={item.name}
                badge={item.group === "laiyi" ? "天将发用来意诀" : "天将杂主吉凶"}
              >
                <p className="liuren-body-text">{panels.overviewText(item)}</p>
                {item.evidence && item.evidence.length > 0 && (
                  <p className="liuren-hint-text">依据：{item.evidence.join("；")}</p>
                )}
              </DeckSection>
            ))}
          </>
        )}

        <div className="liuren-section-divider-label">四课三传在位地支类象</div>
        {xiangRows.length > 0 ? (
          xiangRows.map((row) => (
            <div
              key={row.branch}
              data-liuren-xiang-branch={row.branch}
              data-selected-branch={selectedBranch === row.branch ? "true" : undefined}
              className={`liuren-xiang-card-wrap${selectedBranch === row.branch ? " is-selected" : ""}`}
            >
              <DeckSection
                title={`${row.xiang.branch}${row.xiang.shenName ? `　${row.xiang.shenName}` : ""}`}
                badge="取象"
              >
                <button
                  type="button"
                  className="liuren-xiang-locate-btn"
                  onClick={() => onSelectBranch(row.branch)}
                >
                  在式盘高亮「{row.branch}」
                </button>
                <div className="liuren-meta-strip">
                  {row.xiang.wuxing && (
                    <span>
                      五行：{row.xiang.wuxing}
                      {row.xiang.wuxingXiang ? `（${row.xiang.wuxingXiang.keyword}）` : ""}
                    </span>
                  )}
                  {row.xiang.direction && <span>方位：{row.xiang.direction}</span>}
                  {row.xiang.liuqin && <span>六亲：{row.xiang.liuqin}</span>}
                  {row.xiang.zhangsheng && (
                    <span>{`${zhangShengKeyShort(row.xiang.zhangshengElem)}·长生：${row.xiang.zhangsheng}`}</span>
                  )}
                  {row.xiang.yima && <span>驿马：{row.xiang.yima}</span>}
                </div>
                {row.xiang.symbol && (
                  <>
                    <div className="liuren-mini-heading">类象</div>
                    <p className="liuren-body-text">{row.xiang.symbol}</p>
                  </>
                )}
                {row.xiang.relations && row.xiang.relations.length > 0 && (
                  <>
                    <div className="liuren-mini-heading">刑冲合害</div>
                    <p className="liuren-body-text">{row.xiang.relations.join("　")}</p>
                  </>
                )}
                {row.xiang.relationNotes && row.xiang.relationNotes.length > 0 && (
                  <>
                    <div className="liuren-mini-heading">刑冲破害合·断用</div>
                    {row.xiang.relationNotes.map((r, i) => (
                      <p key={i} className="liuren-body-text">
                        <strong className={r.type === "蜜中砒霜" ? "liuren-warn-inline" : "liuren-accent-inline"}>
                          {r.type}
                        </strong>
                        {`：${r.note}`}
                      </p>
                    ))}
                  </>
                )}
                {row.xiang.wuxingXiang && (
                  <>
                    <div className="liuren-mini-heading">五行取象</div>
                    <p className="liuren-body-text">
                      {`人物：${row.xiang.wuxingXiang.person}；身体：${row.xiang.wuxingXiang.body}；事：${row.xiang.wuxingXiang.affair}`}
                    </p>
                  </>
                )}
              </DeckSection>
            </div>
          ))
        ) : (
          <DeckSection>
            <p className="liuren-hint-text">当前盘暂无可取象的在位地支。</p>
          </DeckSection>
        )}
      </TabsContent>

      {/* 5. 详参·七政 */}
      <TabsContent value="pro-info" className="liuren-deck-panel">
        <DeckSection title="七政" badge="同课日月五星">
          {qizhengItems.length > 0 && (
            <div className="liuren-qizheng-grid">
              {qizhengItems.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className={`liuren-qizheng-tile${item.isYue ? " is-yue" : ""}${selectedBranch === item.branch ? " is-selected" : ""}`}
                  onClick={() => item.branch && onSelectBranch(item.branch)}
                >
                  <span className="liuren-qz-name">
                    {item.name}
                    {item.retro ? <span className="liuren-qz-retro">℞</span> : null}
                  </span>
                  <strong className="liuren-qz-branch" data-wx={item.wx || undefined}>
                    {item.branch || "—"}
                  </strong>
                  <span className="liuren-qz-deg xy-telemetry-num">
                    {`${item.wx || ""}${item.deg != null ? ` ${item.deg.toFixed(0)}°` : ""}`}
                  </span>
                  {item.isYue ? <span className="liuren-qz-yue-tag">月将</span> : null}
                </button>
              ))}
            </div>
          )}
          <div className="liuren-hint-text">
            本课月将 {panels.context.yueGeneralBranch || "暂无数据"}。℞ 表示逆行。
            {panels.qizhengMissing.length > 0 && (
              <div>星历暂无数据（{panels.qizhengMissing.join("、")}）</div>
            )}
          </div>
        </DeckSection>

        {panels.info.groups.map((group) => (
          <DeckSection key={group.title} title={group.title}>
            <div className="liuren-kv-list">
              {group.rows.map((row, i) => (
                <div key={`${row.key}_${i}`} className="liuren-kv-row">
                  <span className="liuren-kv-key">{row.key}</span>
                  <strong className="liuren-kv-val">{row.value}</strong>
                </div>
              ))}
            </div>
          </DeckSection>
        ))}
      </TabsContent>
    </>
  );
}
