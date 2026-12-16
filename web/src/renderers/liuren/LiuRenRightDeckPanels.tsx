import { useEffect, useMemo, useState } from "react";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { Input as ShadcnInput } from "@/components/ui/input";
import type { LiurenPanels } from "../../platform/liureng/panels";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { RESPONSIVE_QUERIES } from "../../design/breakpoints";
import {
  BIFA_XINJUE_NOS,
  type LiurenBiFaItem,
  type LiurenShenShaData,
} from "./liurenTypes";
import {
  RIGHT_DECK_COLORS,
  RightDeckCard,
  rightDeckBodyStyle,
  rightDeckSmallStyle,
  rightDeckTitleStyle,
} from "./LiuRenRightDeckPrimitives";

const { MUTED, SOFT, TEXT, ACCENT, WARN, CARD_BORDER } = RIGHT_DECK_COLORS;

export function BiFaPanel({ panels }: { panels: LiurenPanels }) {
  const [query, setQuery] = useState("");
  const wide = useMediaQuery(RESPONSIVE_QUERIES.liurenWide, true);
  const [allOpen, setAllOpen] = useState(wide);
  useEffect(() => setAllOpen(wide), [wide]);
  const q = query.trim();
  const bifaHits = panels.bifa as LiurenBiFaItem[];
  const bifaAll = panels.bifaAll as LiurenBiFaItem[];
  const all = useMemo(
    () =>
      q
        ? bifaAll.filter((b) => `${b.no}${b.name}${b.verse || ""}${b.explain}`.indexOf(q) >= 0)
        : bifaAll,
    [bifaAll, q],
  );
  return (
    <>
      <div style={{ ...rightDeckTitleStyle, margin: "2px 0 6px" }}>已命中</div>
      {bifaHits.length ? (
        bifaHits.map((item) => (
          <RightDeckCard key={item.no} heading={`${item.no}. ${item.name}`} badge="毕法">
            <div style={rightDeckBodyStyle}>{item.explain}</div>
            {item.evidence && item.evidence.length ? (
              <div style={{ ...rightDeckSmallStyle, marginTop: 4 }}>
                依据：{item.evidence.join("；")}
              </div>
            ) : null}
          </RightDeckCard>
        ))
      ) : (
        <RightDeckCard>
          <div style={rightDeckSmallStyle}>
            本盘暂未机械命中可判定之毕法（仅高置信条目自动命中）。
          </div>
        </RightDeckCard>
      )}
      <details
        className="xy-liuren-fold"
        data-testid="liuren-bifa-all-fold"
        open={allOpen}
        onToggle={(event) => setAllOpen((event.currentTarget as HTMLDetailsElement).open)}
      >
        <summary>{`全部毕法（${bifaAll.length} 条）`}</summary>
        <ShadcnInput
          unstyled
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="检索法名 / 关键词"
          aria-label="毕法检索"
          className="xy-liuren-search"
          style={{
            width: "100%",
            padding: "8px 10px",
            borderRadius: 6,
            border: `1px solid ${CARD_BORDER}`,
            background: "var(--xy-surface-sunken, transparent)",
            color: "inherit",
            marginBottom: 8,
            minHeight: 40,
          }}
        />
        <RightDeckCard heading="异文校勘" badge="百法">
          <div style={rightDeckBodyStyle}>
            {"各本于条数（一百）、次第、绝大多数文字高度一致，惟数处异文：\n· 第 8 法「不正」或作「不专」；\n· 第 37 法「三等论」或作「三等讼」（以「论」为正）；\n· 第 38 法「卦体」或作「课体」；\n· 第 51／52 法各本常误编，正为 51「魁度天门」、52「罡塞鬼户」。"}
          </div>
        </RightDeckCard>
        <SharedCard role="list" aria-label="全部毕法条目" size="sm" className={`${INFO_CARD} mt-2`}>
          {all.map((item) => (
            <div
              key={item.no}
              role="listitem"
              style={{ padding: "6px 0", borderBottom: `1px solid ${CARD_BORDER}` }}
            >
              <div style={{ fontWeight: 600, color: TEXT }}>
                {`${item.no}. ${item.name}`}
                {BIFA_XINJUE_NOS.indexOf(item.no) >= 0 ? (
                  <span style={{ ...rightDeckSmallStyle, marginInlineStart: 6 }}>
                    （读法心诀·通则）
                  </span>
                ) : item.tier !== "A" ? (
                  <span style={{ ...rightDeckSmallStyle, marginInlineStart: 6 }}>（须人工核）</span>
                ) : null}
              </div>
              <div style={{ color: SOFT, lineHeight: "18px", fontSize: 12 }}>{item.explain}</div>
            </div>
          ))}
        </SharedCard>
        <div style={{ ...rightDeckSmallStyle, marginTop: 8 }}>
          断诀烈度须合时令旺衰、年命制化，非定数。
        </div>
      </details>
    </>
  );
}

export function ShenShaSection({ panels }: { panels: LiurenPanels }) {
  const s = panels.shensha as LiurenShenShaData;
  const wsColor: Record<string, string> = {
    旺: "var(--xy-success)",
    相: "var(--xy-success)",
    休: MUTED,
    囚: "var(--xy-warning)",
    死: WARN,
  };
  return (
    <>
      {s.jianchuan ? (
        <RightDeckCard
          heading={`课体结构 · ${s.jianchuan.name}`}
          badge={`${s.jianchuan.kind}${s.jianchuan.wuxing ? `·${s.jianchuan.wuxing}` : ""}${s.jianchuan.dir ? `·${s.jianchuan.dir}间` : ""}`}
        >
          <div style={{ ...rightDeckBodyStyle, fontSize: 12 }}>{s.jianchuan.text}</div>
        </RightDeckCard>
      ) : null}
      {s.wangShuai.length ? (
        <RightDeckCard heading="三传旺衰" badge="以月令">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6 }}>
            {s.wangShuai.map((w) => (
              <div
                key={w.pos}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  padding: "5px 2px",
                  borderRadius: 8,
                  border: "1px solid var(--xy-border)",
                }}
              >
                <span style={rightDeckSmallStyle}>{`${w.pos}·${w.zhi}${w.wx}`}</span>
                <strong style={{ fontSize: 16, color: wsColor[w.ws] || TEXT }}>{w.ws}</strong>
              </div>
            ))}
          </div>
          <div style={{ ...rightDeckSmallStyle, marginTop: 6 }}>
            旺相=得令、休囚死=失令；土旺衰按四季月口径。
          </div>
        </RightDeckCard>
      ) : null}
      {s.kongZhenJia.length ? (
        <RightDeckCard heading="空亡真假" badge={`旬空${s.kongZhenJia.map((k) => k.zhi).join("")}`}>
          {s.kongZhenJia.map((k) => (
            <div key={k.zhi} style={{ lineHeight: "20px" }}>
              <span
                style={{
                  color: k.kind === "真空" ? WARN : "var(--xy-success)",
                  fontWeight: 600,
                }}
              >
                {`${k.zhi}${k.wx}·${k.kind}`}
              </span>
              <span style={rightDeckSmallStyle}>{`（${k.ws}${k.inSanChuan ? "·入传" : ""}）`}</span>
              <span style={{ color: SOFT }}>{`　${k.basis}`}</span>
            </div>
          ))}
          {s.kongLoc.hits.length ? (
            <div style={{ borderTop: "1px dashed var(--xy-border)", marginTop: 6, paddingTop: 6 }}>
              <div style={{ ...rightDeckSmallStyle, marginBottom: 2 }}>落空之处（六处）</div>
              {s.kongLoc.hits.map((h) => (
                <div key={h.pos} style={{ lineHeight: "20px" }}>
                  <span style={{ color: WARN, fontWeight: 600 }}>{`${h.pos}${h.branch}空`}</span>
                  <span style={{ color: SOFT }}>{`　${h.note}`}</span>
                </div>
              ))}
            </div>
          ) : null}
          {s.kongLoc.xianKong.length ? (
            <div style={{ ...rightDeckSmallStyle, marginTop: 4 }}>
              {`陷空：${s.kongLoc.xianKong.map((x) => `${x.god}（临地盘${x.seat}）`).join("、")} 落于空地、虚而不实。`}
            </div>
          ) : null}
          {s.kongLoc.allSanChuanKong ? (
            <div style={{ fontSize: 12, color: WARN, marginTop: 4 }}>
              三传全空——守干上旺禄、勿轻动。
            </div>
          ) : null}
        </RightDeckCard>
      ) : null}
      {s.dun.length ? (
        <RightDeckCard heading="遁干特殊" badge="暗神">
          {s.dun.map((d) => (
            <div key={d.pos} style={{ lineHeight: "22px" }}>
              <span style={{ fontWeight: 600, color: TEXT }}>{`${d.pos}${d.branch}`}</span>
              {d.gan ? (
                <span style={rightDeckSmallStyle}>{`　遁${d.gan}${d.liuqin ? `·${d.liuqin}` : ""}`}</span>
              ) : null}
              {d.flags.map((f) => (
                <span
                  key={f}
                  style={{
                    marginLeft: 6,
                    fontSize: 11,
                    color: f === "遁鬼" ? WARN : "var(--xy-warning)",
                  }}
                >
                  {f}
                </span>
              ))}
              <div style={{ color: SOFT, fontSize: 12 }}>{d.note}</div>
            </div>
          ))}
          <div style={{ ...rightDeckSmallStyle, marginTop: 4 }}>
            遁干藏支下不显（暗）；遁鬼防隐险、遁甲主端绪、遁癸主闭塞、遁丁主动。
          </div>
        </RightDeckCard>
      ) : null}
      {s.nianMing.length ? (
        <RightDeckCard heading="年命上神" badge="行年·本命">
          {s.nianMing.map((n) => (
            <div key={n.label} style={{ lineHeight: "22px" }}>
              <span style={{ fontWeight: 600, color: n.isKong ? WARN : TEXT }}>
                {`${n.label}${n.branch}`}
              </span>
              <span style={{ color: SOFT }}>{`　${n.note}`}</span>
            </div>
          ))}
        </RightDeckCard>
      ) : null}
      {s.guiSpecials.length ? (
        <RightDeckCard heading="贵神特殊态" badge="留意">
          {s.guiSpecials.map((g) => (
            <div key={g.type} style={{ lineHeight: "22px" }}>
              <span style={{ color: WARN, fontWeight: 600 }}>{g.type}</span>
              <span style={{ color: SOFT }}>{`　${g.note}`}</span>
            </div>
          ))}
        </RightDeckCard>
      ) : null}
      {s.list.length ? (
        <RightDeckCard heading="常用神煞" badge="按日干支">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(76px, 1fr))", gap: 6 }}>
            {s.list.map((item) => (
              <div
                key={item.name}
                title={`${item.brief}（起例所临：${item.branch}）`}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  padding: "5px 2px",
                  borderRadius: 8,
                  background: item.inCourse ? "rgba(212,160,23,0.12)" : "rgba(148,163,184,0.06)",
                  border: item.inCourse ? `1px solid ${ACCENT}` : "1px solid rgba(148,163,184,0.2)",
                }}
              >
                <span style={{ fontSize: 12, color: item.color, fontWeight: 600 }}>{item.name}</span>
                <strong style={{ fontSize: 16, color: TEXT }}>{item.branch}</strong>
              </div>
            ))}
          </div>
          <div style={{ ...rightDeckSmallStyle, marginTop: 6 }}>
            金色边框＝该神煞所临之支已入课传。神煞仅供参考，须合盘断之。
          </div>
        </RightDeckCard>
      ) : null}
      {s.yearList.length || s.monthList.length ? (
        <RightDeckCard heading="年月神煞" badge="按年支·月建">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(76px, 1fr))", gap: 6 }}>
            {s.yearList.concat(s.monthList).map((item, i) => (
              <div
                key={`${item.name}_${i}`}
                title={`${item.brief}（起临：${item.branch}）`}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  padding: "5px 2px",
                  borderRadius: 8,
                  background: item.inCourse ? "rgba(212,160,23,0.12)" : "rgba(148,163,184,0.06)",
                  border: item.inCourse ? `1px solid ${ACCENT}` : "1px solid rgba(148,163,184,0.2)",
                }}
              >
                <span style={{ fontSize: 12, color: item.color, fontWeight: 600 }}>{item.name}</span>
                <strong style={{ fontSize: 16, color: TEXT }}>{item.branch}</strong>
              </div>
            ))}
          </div>
          <div style={{ ...rightDeckSmallStyle, marginTop: 6 }}>
            年神＝四利三元序；月神＝以月建起。天德值或为天干。
          </div>
        </RightDeckCard>
      ) : null}
    </>
  );
}
