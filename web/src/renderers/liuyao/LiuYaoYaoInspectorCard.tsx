import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import {
  StudioInspectorCard,
  type InspectorBadgeItem,
  type InspectorMetricItem,
} from "@/components/workbench/StudioInspectorCard";
import type { StudioViewMode } from "@/hooks/useStudioPreferences";
import { readRiYue } from "../../platform/liuyao/riYueResult";
import { guaScriptureKey, loadGuaScripture, type GuaScripture } from "../../platform/liuyao/guaScripture";
import { visibleChangsheng } from "./liuyaoChangsheng";
import {
  buildLiuyaoSingleYaoAiPrompt,
  buildLiuyaoYaoRoleMap,
  describeMoveBadges,
  describeYaoStatePlain,
  LIUQIN_PLAIN_ROLE,
  LIUSHEN_PLAIN_MEANING,
  POS_LABEL_CN,
  WANGSHUAI_PLAIN_HINT,
  yaoLineTitle,
} from "./liuyaoPlainCopy";
import type {
  LiuYaoAnalysis,
  LiuYaoRiYueData,
  LiuYaoSettings,
  LiuYaoYao,
} from "./liuyaoTypes";

export interface LiuYaoYaoInspectorCardProps {
  analysis: LiuYaoAnalysis | null | undefined;
  context?: Record<string, unknown>;
  settings?: LiuYaoSettings | null;
  selectedPos: number;
  viewMode: StudioViewMode;
  question?: string;
  compact?: boolean;
  onSelectPos: (pos: number) => void;
  onAskAi?: (prompt: string) => void;
  onOpenDetails?: () => void;
}

/**
 * 六爻单爻精判卡（复用共享 StudioInspectorCard）：
 * - 桌面常驻于右栏顶部，点盘面任意一爻即时同步该爻日月生克、用神角色、动变链、伏神、神煞与本爻爻辞；
 * - 移动端传入 `compact` 时渲染为贴合四盘下方的轻量速览条（无突兀弹窗）。
 */
export function LiuYaoYaoInspectorCard({
  analysis,
  context,
  settings,
  selectedPos,
  viewMode,
  question = "",
  compact = false,
  onSelectPos,
  onAskAi,
  onOpenDetails,
}: LiuYaoYaoInspectorCardProps) {
  const yaos: LiuYaoYao[] = Array.isArray(analysis?.yaos) ? analysis.yaos : [];
  const yao = yaos.find((item) => Number(item?.pos) === selectedPos) || yaos[0];

  const [scripture, setScripture] = useState<GuaScripture | null>(null);
  const guaKey = useMemo(() => guaScriptureKey(analysis?.gua?.value), [analysis?.gua?.value]);

  useEffect(() => {
    let alive = true;
    if (!guaKey) {
      setScripture(null);
      return;
    }
    loadGuaScripture(guaKey)
      .then((data) => {
        if (alive) setScripture(data || null);
      })
      .catch(() => {
        if (alive) setScripture(null);
      });
    return () => {
      alive = false;
    };
  }, [guaKey]);

  const roleMap = useMemo(() => buildLiuyaoYaoRoleMap(analysis), [analysis]);
  const riYueCheck = useMemo(() => readRiYue(analysis, context), [analysis, context]);

  if (!yao) return null;

  const pos = Number(yao.pos);
  const yin = Boolean(yao.yin);
  const gan = Array.isArray(analysis?.gans) ? analysis.gans[pos - 1] || "" : "";
  const liushen = (Array.isArray(analysis?.liuShen) ? analysis.liuShen : []).find(
    (item) => Number(item?.pos) === pos,
  )?.liushen;
  const move = (Array.isArray(analysis?.dongBian?.moves) ? analysis.dongBian.moves : []).find(
    (item) => Number(item?.pos) === pos,
  );
  const fu =
    yao.fushen ||
    (Array.isArray(analysis?.fushenAll) ? analysis.fushenAll : []).find(
      (item) => Number(item?.pos) === pos,
    );
  const riYueValue = riYueCheck.status === "valid"
    ? (riYueCheck.value.riYue as unknown as LiuYaoRiYueData)
    : null;
  const ryPerYao = Array.isArray(riYueValue?.perYao)
    ? riYueValue.perYao.find((item) => Number(item?.pos) === pos) ?? null
    : null;
  const shaList: string[] =
    (Array.isArray(analysis?.shenSha?.perYao) ? analysis.shenSha.perYao : []).find(
      (item) => Number(item?.pos) === pos,
    )?.shensha || [];

  const roles = roleMap.get(pos) || [];
  const moveBadges = describeMoveBadges(move);
  const changsheng = visibleChangsheng(yao.changsheng, settings);
  const titleText = yaoLineTitle(pos, yin);
  const ganzhiText = `${gan}${yao.zhi || ""}${yao.wuxing || ""}`;
  const yaoCiLine = Array.isArray(scripture?.爻辞) ? scripture.爻辞[pos - 1] : undefined;
  const yaoXiangLine = Array.isArray(scripture?.爻象) ? scripture.爻象[pos - 1] : undefined;
  const wsInfo = yao.wangShuai ? WANGSHUAI_PLAIN_HINT[yao.wangShuai] : undefined;
  const plainSummary = describeYaoStatePlain(yao, move, roles);
  const liuqinInfo = yao.liuqin ? LIUQIN_PLAIN_ROLE[yao.liuqin] : undefined;

  const stepYao = (delta: number) => {
    const next = ((pos - 1 + delta + 6) % 6) + 1;
    onSelectPos(next);
  };

  const handleAskThisYao = () => {
    if (!onAskAi) return;
    onAskAi(buildLiuyaoSingleYaoAiPrompt(analysis, yao, move, roles, question));
  };

  // 移动端盘下内联轻量速览条（零突兀弹窗，点爻即见）
  if (compact) {
    return (
      <section
        className="liuyao-mobile-yao-strip"
        data-testid="liuyao-mobile-yao-strip"
        aria-label="当前选中爻速览"
      >
        <div className="liuyao-mobile-yao-head">
          <div className="liuyao-mobile-yao-ident">
            <span className={`liuyao-mini-bar${yin ? " is-yin" : " is-yang"}${move ? " is-moving" : ""}`} aria-hidden="true">
              <i />
              <i />
            </span>
            <strong>{`${POS_LABEL_CN[pos - 1]} · ${titleText}`}</strong>
            <span className="liuyao-mobile-yao-ganzhi">{`${ganzhiText} ${yao.liuqin || ""}`}</span>
            {yao.shiYing ? (
              <span className={`liuyao-role-pill${yao.shiYing === "世" ? " is-accent" : ""}`}>{yao.shiYing}</span>
            ) : null}
            {roles.slice(0, 1).map((r) => (
              <span key={r.kind} className={`liuyao-role-pill is-${r.tone}`}>{r.label}</span>
            ))}
            {move ? <span className="liuyao-role-pill is-cinnabar">动</span> : null}
          </div>
          <div className="liuyao-mobile-yao-nav">
            <button type="button" className="liuyao-step-icon-btn" onClick={() => stepYao(-1)} aria-label="上一爻">
              <ChevronLeft size={14} aria-hidden="true" />
            </button>
            <button type="button" className="liuyao-step-icon-btn" onClick={() => stepYao(1)} aria-label="下一爻">
              <ChevronRight size={14} aria-hidden="true" />
            </button>
          </div>
        </div>
        <p className="liuyao-mobile-yao-summary">{plainSummary}</p>
        <div className="liuyao-mobile-yao-actions">
          {onOpenDetails ? (
            <ShadcnButton type="button" size="xs" variant="outline" onClick={onOpenDetails}>
              展开完整判读
            </ShadcnButton>
          ) : null}
          {onAskAi ? (
            <ShadcnButton type="button" size="xs" variant="outline" onClick={handleAskThisYao}>
              <Sparkles size={12} aria-hidden="true" />
              <span>问 AI 此爻</span>
            </ShadcnButton>
          ) : null}
        </div>
      </section>
    );
  }

  const badges: InspectorBadgeItem[] = [];
  for (const r of roles) {
    badges.push({ key: `role-${r.kind}`, label: r.primary ? `${r.label}·主取` : r.label, tone: r.tone });
  }
  if (yao.shiYing) {
    badges.push({ key: "shiying", label: `${yao.shiYing}爻`, tone: yao.shiYing === "世" ? "accent" : "neutral" });
  }
  if (move) {
    badges.push({ key: "moving", label: yin ? "老阴发动 ✕" : "老阳发动 ○", tone: "cinnabar" });
  }
  if (yao.wangShuai) {
    badges.push({
      key: "ws",
      label: `月令${yao.wangShuai}`,
      tone: wsInfo?.tone || "neutral",
    });
  }
  if (liushen) {
    badges.push({ key: "liushen", label: liushen, tone: "neutral" });
  }
  if (yao.xunKong) badges.push({ key: "kong", label: yao.voidKind || "旬空", tone: "warn" });
  if (yao.yuePo) badges.push({ key: "po", label: "月破", tone: "cinnabar" });
  if (yao.anDong === "暗动") badges.push({ key: "andong", label: "暗动", tone: "safe" });
  if (yao.ruMu) badges.push({ key: "mu", label: "入墓", tone: "warn" });
  if (changsheng) badges.push({ key: "cs", label: `长生·${changsheng}`, tone: "neutral" });

  const dayTags = Array.isArray(ryPerYao?.day?.tags) ? ryPerYao.day.tags : [];
  const monthTags = Array.isArray(ryPerYao?.month?.tags) ? ryPerYao.month.tags : [];

  const metrics: InspectorMetricItem[] = [
    {
      key: "month",
      label: "月建作用",
      value: monthTags.length ? monthTags.map((t) => t.t).join(" · ") : "平",
    },
    {
      key: "day",
      label: "日辰作用",
      value: dayTags.length ? dayTags.map((t) => t.t).join(" · ") : "平",
    },
    ...(move?.bian
      ? [
          {
            key: "bian",
            label: "动化变爻",
            value: `${move.bian.liuqin || ""}${move.bian.zhi || ""}${move.bian.wuxing || ""}`,
          },
        ]
      : fu
        ? [
            {
              key: "fu",
              label: "伏神所藏",
              value: `${fu.liuqin || ""}${fu.zhi || ""}${fu.wuxing || ""}`,
            },
          ]
        : []),
  ];

  return (
    <StudioInspectorCard
      testId="liuyao-yao-inspector"
      ariaLabel="当前选中单爻精判卡"
      className="liuyao-yao-inspector"
      eyebrow={`第 ${pos}/6 爻 · ${POS_LABEL_CN[pos - 1]}${Number(analysis?.shiShen?.pos) === pos ? " · 世身" : ""}`}
      leading={
        <div className="liuyao-inspector-glyph" aria-hidden="true">
          <span className={`xy-ly-bar xy-ly-bar--${yin ? "yin" : "yang"}${move ? " is-moving-bar" : ""}`}>
            <i />
            <i />
          </span>
          <span className="liuyao-inspector-glyph-code">{titleText}</span>
        </div>
      }
      title={`${yao.liuqin || "—"} ${ganzhiText || "—"}`}
      subtitle={titleText}
      badges={badges}
      metrics={metrics}
      actions={
        <div className="liuyao-inspector-step-group" role="group" aria-label="切换选中爻位">
          <ShadcnButton type="button" size="xs" variant="outline" onClick={() => stepYao(-1)} aria-label="查看上一爻">
            <ChevronLeft size={12} aria-hidden="true" />
            <span>上一爻</span>
          </ShadcnButton>
          <ShadcnButton type="button" size="xs" variant="outline" onClick={() => stepYao(1)} aria-label="查看下一爻">
            <span>下一爻</span>
            <ChevronRight size={12} aria-hidden="true" />
          </ShadcnButton>
        </div>
      }
      askAi={
        onAskAi
          ? {
              label: "问 AI 此爻",
              onClick: handleAskThisYao,
            }
          : undefined
      }
    >
      <p className="liuyao-inspector-plain-text">{plainSummary}</p>

      {viewMode === "plain" && (liuqinInfo || (liushen && LIUSHEN_PLAIN_MEANING[liushen])) ? (
        <div className="liuyao-inspector-hints">
          {liuqinInfo ? (
            <div>
              <strong>{yao.liuqin}</strong>：{liuqinInfo.summary}（{liuqinInfo.themes}）
            </div>
          ) : null}
          {liushen && LIUSHEN_PLAIN_MEANING[liushen] ? (
            <div>
              <strong>{liushen}</strong>：{LIUSHEN_PLAIN_MEANING[liushen]}
            </div>
          ) : null}
        </div>
      ) : null}

      {moveBadges.length > 0 ? (
        <div className="liuyao-inspector-block">
          <span className="liuyao-inspector-block-label">动变细断</span>
          <div className="liuyao-inspector-chip-list">
            {moveBadges.map((item) => (
              <span key={item.label} className={`liuyao-role-pill is-${item.tone}`} title={item.plain}>
                {item.label}
              </span>
            ))}
          </div>
          {viewMode === "plain" ? (
            <p className="liuyao-inspector-subnote">{moveBadges.map((item) => `${item.label}：${item.plain}`).join("；")}</p>
          ) : null}
        </div>
      ) : null}

      {shaList.length > 0 && settings?.shensha?.on ? (
        <div className="liuyao-inspector-block">
          <span className="liuyao-inspector-block-label">本爻神煞</span>
          <div className="liuyao-inspector-chip-list">
            {shaList.map((name) => (
              <span key={name} className="liuyao-role-pill is-neutral">{name}</span>
            ))}
          </div>
        </div>
      ) : null}

      {yaoCiLine ? (
        <div className="liuyao-inspector-scripture">
          <span className="liuyao-inspector-block-label">周易本爻爻辞</span>
          <p className="liuyao-inspector-scripture-text">{yaoCiLine}</p>
          {yaoXiangLine && viewMode === "pro" ? (
            <p className="liuyao-inspector-subnote">象曰：{yaoXiangLine}</p>
          ) : null}
        </div>
      ) : null}
    </StudioInspectorCard>
  );
}
