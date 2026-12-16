import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import type { LiurenPanels } from "../../platform/liureng/panels";
import SanChuanRelationMini from "../../platform/liureng/LRSanChuanRelationMini.jsx";
import { zhangShengKeyShort } from "../../platform/liureng/LRZhangSheng.js";
import type {
  LiurenQiZhengItem,
  LiurenSanChuanRelationData,
  LiurenXiangRow,
  LiurenYingQiItem,
  LiurenZhanCategory,
  LiurenZhanDuanEntry,
} from "./liurenTypes";
import {
  RIGHT_DECK_COLORS,
  RIGHT_DECK_WX_COLOR,
  RightDeckCard,
  rightDeckBodyStyle,
  rightDeckSmallStyle,
  rightDeckTitleStyle,
} from "./LiuRenRightDeckPrimitives";

const { MUTED, SOFT, TEXT, ACCENT, WARN } = RIGHT_DECK_COLORS;

export function ZhanDuanRightTab({
  panels,
  zhanCategory,
  onZhanCategoryChange,
}: {
  panels: LiurenPanels;
  zhanCategory: string;
  onZhanCategoryChange: (category: string) => void;
}) {
  const categories = panels.zhanduan.categories as LiurenZhanCategory[];
  const zd = (panels.zhanduan.byCategory[zhanCategory] as LiurenZhanDuanEntry | null) || null;
  const yingqi = panels.yingqi as LiurenYingQiItem[];

  return (
    <>
      <RightDeckCard heading="占事类型" badge="占断向导">
        <ShadcnNativeSelect
          unstyled
          aria-label="六壬占事类型"
          value={zhanCategory}
          onChange={(e) => onZhanCategoryChange(e.target.value)}
        >
          {categories.map((c) => (
            <option key={c.key} value={c.key}>
              {c.name}
            </option>
          ))}
        </ShadcnNativeSelect>
      </RightDeckCard>
      {!zd ? (
        <RightDeckCard>
          <div style={rightDeckSmallStyle}>
            在「占事类型」选择具体占事（婚姻 / 疾病 / 财运 / 官讼…），此处显示该类主用神、关键神将与宜忌。
          </div>
        </RightDeckCard>
      ) : (
        <RightDeckCard heading={zd.name} badge="占断向导">
          <div style={rightDeckTitleStyle}>主用神</div>
          <div style={rightDeckBodyStyle}>{zd.mainYong.join("　")}</div>
          {zd.yongLuo.length ? (
            <>
              <div style={rightDeckTitleStyle}>用神落点（本盘）</div>
              <div style={rightDeckBodyStyle}>{zd.yongLuo.join("　")}</div>
            </>
          ) : null}
          <div style={rightDeckTitleStyle}>关键神将</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
            {zd.keyJiangPresent.map((j) => (
              <span
                key={j}
                style={{
                  fontSize: 11,
                  border: "1px solid color-mix(in srgb, var(--xy-success) 52%, transparent)",
                  borderRadius: 6,
                  padding: "0 6px",
                  color: "var(--xy-success)",
                }}
              >
                {`${j} ✓`}
              </span>
            ))}
            {zd.keyJiangAbsent.map((j) => (
              <span
                key={j}
                style={{
                  fontSize: 11,
                  border: "1px solid var(--xy-border)",
                  borderRadius: 6,
                  padding: "0 6px",
                  color: MUTED,
                }}
              >
                {j}
              </span>
            ))}
          </div>
          <div style={rightDeckTitleStyle}>宜见</div>
          {zd.favor.map((f, i) => (
            <div key={i} style={rightDeckBodyStyle}>
              · {f}
            </div>
          ))}
          <div style={rightDeckTitleStyle}>忌见</div>
          {zd.avoid.map((f, i) => (
            <div key={i} style={rightDeckBodyStyle}>
              · {f}
            </div>
          ))}
          <div style={rightDeckTitleStyle}>三传提示</div>
          <div style={rightDeckBodyStyle}>{zd.sanChuanTip}</div>
          {zd.relBifa.length ? (
            <>
              <div style={rightDeckTitleStyle}>相关毕法</div>
              {zd.relBifa.map((b) => (
                <div key={b.no} style={{ ...rightDeckBodyStyle, marginBottom: 2 }}>
                  <span style={{ fontWeight: 600 }}>{`${b.no}. ${b.name}`}</span>　{b.explain}
                </div>
              ))}
            </>
          ) : null}
        </RightDeckCard>
      )}
      {yingqi.length ? (
        <RightDeckCard heading="应期" badge="参考方向，非定论">
          {yingqi.map((m) => (
            <div key={m.method} style={{ lineHeight: "22px" }}>
              <span style={{ color: ACCENT, fontWeight: 600 }}>{m.method}</span>
              <span>{`：${m.dirs.join("、")}`}</span>
              <span style={rightDeckSmallStyle}>{`　${m.note}`}</span>
            </div>
          ))}
          <div style={{ ...rightDeckSmallStyle, marginTop: 4 }}>
            应期为六壬难点，仅供参考，以实际盘综合为准。
          </div>
        </RightDeckCard>
      ) : null}
    </>
  );
}

export function XiangRightTab({
  panels,
  xiangEnabled,
  xiangData,
  selectedBranch,
}: {
  panels: LiurenPanels;
  xiangEnabled: boolean;
  xiangData: LiurenSanChuanRelationData | null;
  selectedBranch: string | null;
}) {
  const xiangRows = panels.xiang as LiurenXiangRow[];
  return (
    <>
      {!xiangEnabled ? (
        <RightDeckCard>
          <div style={rightDeckSmallStyle}>
            取象未开启：在排盘设置里打开「取象」，此处显示本盘四课三传的类象。
          </div>
        </RightDeckCard>
      ) : null}
      {xiangData ? (
        <RightDeckCard heading={`三传关系　${panels.context.courseName || ""}`.trim()} badge="初→中→末">
          <SanChuanRelationMini data={xiangData} />
        </RightDeckCard>
      ) : null}
      <div style={{ ...rightDeckSmallStyle, margin: "2px 0 0" }}>
        本盘四课三传在位地支类象（取象数据），供合盘断之。
      </div>
      {xiangRows.length ? (
        xiangRows.map((row) => (
          <div
            key={row.branch}
            data-selected-branch={selectedBranch && row.branch === selectedBranch ? "true" : undefined}
            style={
              selectedBranch && row.branch === selectedBranch
                ? { outline: `1px solid ${ACCENT}`, borderRadius: "var(--xy-radius-md, 10px)" }
                : undefined
            }
          >
            <RightDeckCard
              heading={`${row.xiang.branch}${row.xiang.shenName ? `　${row.xiang.shenName}` : ""}`}
              badge="取象"
            >
              <div style={{ display: "flex", flexWrap: "wrap", gap: 10, fontSize: 12, color: SOFT }}>
                {row.xiang.wuxing ? (
                  <span>
                    五行：{row.xiang.wuxing}
                    {row.xiang.wuxingXiang ? `（${row.xiang.wuxingXiang.keyword}）` : ""}
                  </span>
                ) : null}
                {row.xiang.direction ? <span>方位：{row.xiang.direction}</span> : null}
                {row.xiang.liuqin ? <span>六亲：{row.xiang.liuqin}</span> : null}
                {row.xiang.zhangsheng ? (
                  <span>{`${zhangShengKeyShort(row.xiang.zhangshengElem)}·长生：${row.xiang.zhangsheng}`}</span>
                ) : null}
                {row.xiang.yima ? <span>驿马：{row.xiang.yima}</span> : null}
              </div>
              {row.xiang.symbol ? (
                <>
                  <div style={rightDeckTitleStyle}>类象</div>
                  <div style={rightDeckBodyStyle}>{row.xiang.symbol}</div>
                </>
              ) : null}
              {row.xiang.relations && row.xiang.relations.length ? (
                <>
                  <div style={rightDeckTitleStyle}>刑冲合害</div>
                  <div style={rightDeckBodyStyle}>{row.xiang.relations.join("　")}</div>
                </>
              ) : null}
              {row.xiang.relationNotes && row.xiang.relationNotes.length ? (
                <>
                  <div style={rightDeckTitleStyle}>刑冲破害合·断用</div>
                  <div style={rightDeckBodyStyle}>
                    {row.xiang.relationNotes.map((r, i) => (
                      <div key={i} style={{ lineHeight: "20px" }}>
                        <span style={{ color: r.type === "蜜中砒霜" ? WARN : ACCENT, fontWeight: 600 }}>
                          {r.type}
                        </span>
                        <span>{`：${r.note}`}</span>
                      </div>
                    ))}
                  </div>
                </>
              ) : null}
              {row.xiang.wuxingXiang ? (
                <>
                  <div style={rightDeckTitleStyle}>五行取象</div>
                  <div style={rightDeckBodyStyle}>
                    {`人物：${row.xiang.wuxingXiang.person}；身体：${row.xiang.wuxingXiang.body}；事：${row.xiang.wuxingXiang.affair}`}
                  </div>
                </>
              ) : null}
            </RightDeckCard>
          </div>
        ))
      ) : (
        <RightDeckCard>
          <div style={rightDeckSmallStyle}>当前盘暂无可取象的在位地支。</div>
        </RightDeckCard>
      )}
    </>
  );
}

export function QiZhengRightTab({ panels }: { panels: LiurenPanels }) {
  const qizheng = panels.qizheng as LiurenQiZhengItem[];
  return (
    <RightDeckCard heading="七政" badge="日月五星">
      {qizheng.length ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(74px, 1fr))", gap: 8 }}>
          {qizheng.map((item) => (
            <div
              key={item.key}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 1,
                padding: "9px 4px 7px",
                borderRadius: 10,
                background: item.isYue
                  ? "linear-gradient(180deg, rgba(212,160,23,0.18), rgba(212,160,23,0.04))"
                  : "rgba(148,163,184,0.06)",
                border: item.isYue ? `1px solid ${ACCENT}` : "1px solid rgba(148,163,184,0.2)",
              }}
            >
              <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: 1, color: TEXT }}>
                {item.name}
                {item.retro ? (
                  <span style={{ color: WARN, marginInlineStart: 2, fontWeight: 800 }}>℞</span>
                ) : null}
              </span>
              <span
                style={{
                  fontSize: 21,
                  fontWeight: 800,
                  lineHeight: "26px",
                  color: (item.wx && RIGHT_DECK_WX_COLOR[item.wx]) || TEXT,
                }}
              >
                {item.branch || "—"}
              </span>
              <span style={rightDeckSmallStyle}>
                {`${item.wx || ""}${item.deg != null ? ` ${item.deg.toFixed(0)}°` : ""}`}
              </span>
              {item.isYue ? (
                <span style={{ ...rightDeckSmallStyle, color: ACCENT }}>月将</span>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
      <div style={{ ...rightDeckSmallStyle, marginTop: 10, lineHeight: "18px" }}>
        本课月将 {panels.context.yueGeneralBranch || "暂无数据"}。℞ 表示逆行。
        {panels.qizhengMissing.length > 0 && (
          <div>星历暂无数据（{panels.qizhengMissing.join("、")}）</div>
        )}
      </div>
    </RightDeckCard>
  );
}
