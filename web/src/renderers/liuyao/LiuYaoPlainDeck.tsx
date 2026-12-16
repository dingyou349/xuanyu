import { useMemo } from "react";
import { ArrowUpRight, Compass, Sparkles } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { readDuanJue } from "../../platform/liuyao/duanJueResult";
import { guaLoreOf } from "../../platform/liuyao/data/tianjiGuaLore.js";
import { LiuYaoGuaCiPanel, type GuaCiEntry } from "./LiuYaoGuaCiPanel";
import { LiuYaoZhanLeiPanel } from "./LiuYaoZhanLeiPanel";
import {
  buildLiuyaoQuickAiPrompts,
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
  LiuYaoCastSummary,
  LiuYaoDuanJueData,
  LiuYaoMove,
  LiuYaoSettings,
  LiuYaoYao,
  LiuYaoYingQiRule,
} from "./liuyaoTypes";

export type LiuYaoPlainTab = "summary" | "yaos" | "guaci" | "zhanlei";

const PLAIN_TABS: ReadonlyArray<{ key: LiuYaoPlainTab; label: string }> = [
  { key: "summary", label: "直断总览" },
  { key: "yaos", label: "逐爻详析" },
  { key: "guaci", label: "卦辞占例" },
  { key: "zhanlei", label: "占类指引" },
];

export interface LiuYaoPlainDeckProps {
  ok: boolean;
  error?: string;
  analysis: LiuYaoAnalysis | null | undefined;
  context?: Record<string, unknown>;
  settings?: LiuYaoSettings | null;
  cast?: LiuYaoCastSummary | null;
  guaCiEntries: GuaCiEntry[];
  activeTab: LiuYaoPlainTab;
  onTabChange: (tab: LiuYaoPlainTab) => void;
  selectedPos: number;
  onSelectYao: (pos: number) => void;
  question: string;
  onAskAi?: (prompt: string) => void;
  onSwitchToPro?: () => void;
}

/**
 * 六爻「简明问卦」四页签白话解读甲板：
 * - 直断总览：用神旺衰态势卡 + 局势与动变白话 + 应期速览 + 4 枚一键 AI 深度追问；
 * - 逐爻白话：6 爻结构化白话卡片，点击反亮主盘对应爻位；
 * - 卦辞占例：古占例 + 本/互/之经传原文；
 * - 占类指引：对应事项取用口诀、寻物方位、鬼谷辨爻法与《断易天机》断语。
 */
export function LiuYaoPlainDeck({
  ok,
  error,
  analysis,
  context,
  settings,
  cast,
  guaCiEntries,
  activeTab,
  onTabChange,
  selectedPos,
  onSelectYao,
  question,
  onAskAi,
  onSwitchToPro,
}: LiuYaoPlainDeckProps) {
  const roleMap = useMemo(() => buildLiuyaoYaoRoleMap(analysis), [analysis]);
  const duanJue = useMemo(
    () => (ok && analysis ? readDuanJue(analysis, context, settings, cast) : null),
    [ok, analysis, context, settings, cast],
  );
  const quickPrompts = useMemo(
    () => (ok && analysis ? buildLiuyaoQuickAiPrompts(analysis, cast, question) : []),
    [ok, analysis, cast, question],
  );

  if (!ok || !analysis) {
    return (
      <div className="liuyao-plain-empty" role="status">
        {error || "请先完成起卦（可点顶栏「✦ 诚心摇卦」或「时间卦」），即可查看简明解读。"}
      </div>
    );
  }

  const yaos: LiuYaoYao[] = Array.isArray(analysis.yaos) ? analysis.yaos : [];
  const movesMap = new Map<number, LiuYaoMove>(
    (Array.isArray(analysis.dongBian?.moves) ? analysis.dongBian.moves : []).map((m) => [Number(m.pos), m]),
  );
  const liushenMap = new Map<number, string>(
    (Array.isArray(analysis.liuShen) ? analysis.liuShen : []).map((l) => [Number(l.pos), l.liushen || ""]),
  );
  const movingCount = Number(analysis.dongBian?.movingCount ?? cast?.moving?.length ?? 0);
  const benName = analysis.gua?.name || cast?.guaName || "本卦";
  const bianName = analysis.dongBian?.bianGua?.name || analysis.related?.bian?.name || "";
  const yongShen = analysis.yongShen;
  const yongPrimaryPos = Number(yongShen?.located?.yong?.primary);
  const yongYao = Number.isInteger(yongPrimaryPos)
    ? yaos.find((y) => Number(y.pos) === yongPrimaryPos)
    : null;
  const yongWs = yongYao?.wangShuai ? WANGSHUAI_PLAIN_HINT[yongYao.wangShuai] : null;
  const djValue = duanJue?.status === "valid" ? (duanJue.value as unknown as LiuYaoDuanJueData) : null;
  const xinpaiYong = djValue?.xinpaiYong ?? null;
  const xinpaiShi = djValue?.xinpaiShi ?? null;
  const yingqiRules: LiuYaoYingQiRule[] = Array.isArray(analysis.yingqi?.rules) ? analysis.yingqi.rules : [];
  const lore = guaLoreOf(benName);
  const direction = settings?.writeDir === "topDown" ? 1 : -1;

  const sortedYaos = yaos.toSorted((a, b) => direction * (Number(a.pos) - Number(b.pos)));

  return (
    <Tabs
      value={activeTab}
      onValueChange={(value) => {
        if (typeof value === "string") onTabChange(value as LiuYaoPlainTab);
      }}
      className="liuyao-plain-deck flex-col"
      data-testid="liuyao-plain-deck"
    >
      <div className="xy-liuyao-deck-nav">
        <TabsList variant="segmented" shape="rounded" fill activateOnFocus className="xy-liuyao-tabs liuyao-plain-tabs w-full" aria-label="六爻简明页签">
          {PLAIN_TABS.map((t) => (
            <TabsTrigger key={t.key} value={t.key} className="xy-liuyao-tab">
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>

      <div className="liuyao-plain-body">
        <TabsContent value="summary" className="liuyao-plain-panel">
          {/* 1. 用神旺衰态势卡 */}
          <section className="liuyao-plain-card is-featured" aria-label="用神旺衰态势">
            <header className="liuyao-plain-card-head">
              <div>
                <span className="liuyao-plain-eyebrow">核心焦点 · {yongShen?.label || "自身运势"}</span>
                <h4 className="liuyao-plain-card-title">
                  用神取「{yongShen?.yong || "世"}」
                  {yongYao ? ` · 落第 ${yongPrimaryPos} 爻（${yongYao.zhi || ""}${yongYao.wuxing || ""}）` : " · 本卦未显"}
                </h4>
              </div>
              {yongWs && yongYao ? (
                <span className={`liuyao-role-pill is-${yongWs.tone}`}>月令{yongYao.wangShuai} · {yongWs.label}</span>
              ) : null}
            </header>

            <p className="liuyao-plain-lead">
              {yongYao
                ? describeYaoStatePlain(yongYao, movesMap.get(yongPrimaryPos), roleMap.get(yongPrimaryPos))
                : yongShen?.note || "本卦未见明现用神，可留意伏神与日月扶助。"}
            </p>

            {(xinpaiYong || xinpaiShi) ? (
              <div className="liuyao-score-row">
                {xinpaiShi ? (
                  <div className="liuyao-score-tile">
                    <span className="liuyao-score-label">世爻量化</span>
                    <strong className="xy-telemetry-num">{xinpaiShi.score} 分</strong>
                    <span className="liuyao-score-grade">{xinpaiShi.grade}</span>
                  </div>
                ) : null}
                {xinpaiYong ? (
                  <div className="liuyao-score-tile">
                    <span className="liuyao-score-label">用神量化</span>
                    <strong className="xy-telemetry-num">{xinpaiYong.score} 分</strong>
                    <span className="liuyao-score-grade">{xinpaiYong.grade}</span>
                  </div>
                ) : null}
              </div>
            ) : null}

            {yongShen?.located ? (
              <div className="liuyao-role-strip">
                {([
                  ["yuan", "原神（生助）", "safe"],
                  ["ji", "忌神（阻碍）", "cinnabar"],
                  ["chou", "仇神（助忌）", "neutral"],
                ] as const).map(([key, label, tone]) => {
                  const role = yongShen.located?.[key];
                  if (!role) return null;
                  const posNum = Number(role.primary);
                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={!Number.isInteger(posNum)}
                      className={`liuyao-role-chip is-${tone}`}
                      onClick={() => Number.isInteger(posNum) && onSelectYao(posNum)}
                    >
                      <span>{label}</span>
                      <strong>{role.target}{Number.isInteger(posNum) ? ` · ${posNum}爻` : " · 伏"}</strong>
                    </button>
                  );
                })}
              </div>
            ) : null}
          </section>

          {/* 2. 局势与动变简明摘要 */}
          <section className="liuyao-plain-card" aria-label="局势与动变摘要">
            <header className="liuyao-plain-card-head">
              <h4 className="liuyao-plain-card-title">
                {movingCount > 0 && bianName ? `${benName} → ${bianName}` : `${benName}（六爻静卦）`}
              </h4>
              <span className="liuyao-plain-meta">
                {analysis.palaceType?.palace || "—"}宫 · {analysis.palaceType?.type || "—"}
              </span>
            </header>
            <ul className="liuyao-plain-bullet-list">
              <li>
                <strong>动静节奏</strong>：
                {movingCount === 0
                  ? "全卦安静无动爻，走势偏向延续现状，重看世爻、用神与日月旺衰。"
                  : movingCount === 1
                    ? `全卦仅第 ${cast?.moving?.[0]} 爻独发，事体焦点集中，变化脉络清晰。`
                    : `共 ${movingCount} 爻发动（第 ${cast?.moving?.join("、")} 爻），变动因素较多，宜紧扣主用神与世应走势。`}
              </li>
              {(analysis.guaXing?.ben || analysis.guaXing?.bian) ? (
                <li>
                  <strong>卦象特征</strong>：
                  {[
                    analysis.guaXing?.ben ? `本卦「${analysis.guaXing.ben}」` : "",
                    analysis.guaXing?.bian ? `之卦「${analysis.guaXing.bian}」` : "",
                  ]
                    .filter(Boolean)
                    .join(" → ")}
                </li>
              ) : null}
              {(analysis.kongPair || analysis.monthKong) ? (
                <li>
                  <strong>空亡提示</strong>：旬空 {analysis.kongPair || "—"}
                  {analysis.monthKong ? `，月空 ${analysis.monthKong}` : ""}（落空之爻当下暂虚，待出空或冲实应事）。
                </li>
              ) : null}
            </ul>
          </section>

          {/* 3. 应期参考速览 */}
          {yingqiRules.length > 0 ? (
            <section className="liuyao-plain-card" aria-label="应期参考">
              <header className="liuyao-plain-card-head">
                <h4 className="liuyao-plain-card-title">关键应期线索</h4>
                <span className="liuyao-plain-meta">取前 {Math.min(4, yingqiRules.length)} 项</span>
              </header>
              <ul className="liuyao-plain-bullet-list">
                {yingqiRules.slice(0, 4).map((rule, idx) => (
                  <li key={idx}>
                    <strong>{rule.rule}</strong>
                    {rule.targets?.length ? `（${rule.targets.join("、")}）` : ""}
                    {rule.hint || rule.scope ? `：${rule.hint || rule.scope}` : ""}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {/* 4. 一键 AI 深度解卦 */}
          {onAskAi && quickPrompts.length > 0 ? (
            <section className="liuyao-plain-card liuyao-ai-card" aria-label="AI 深度解卦">
              <header className="liuyao-plain-card-head">
                <h4 className="liuyao-plain-card-title">
                  <Sparkles size={14} aria-hidden="true" />
                  <span>AI 深度解卦</span>
                </h4>
                <span className="liuyao-plain-meta">自动携带完整真实卦盘</span>
              </header>
              <div className="liuyao-ai-prompt-grid">
                {quickPrompts.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="liuyao-ai-prompt-btn"
                    onClick={() => onAskAi(item.prompt)}
                  >
                    <Sparkles size={12} aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </section>
          ) : null}
        </TabsContent>

        <TabsContent value="yaos" className="liuyao-plain-panel">
          <p className="liuyao-plain-hint">点击下方任意一爻，可同步高亮左侧四盘对应爻位与顶部精判卡。</p>
          <div className="liuyao-plain-yao-list">
            {sortedYaos.map((yao) => {
              const pos = Number(yao.pos);
              const move = movesMap.get(pos);
              const roles = roleMap.get(pos) || [];
              const liushen = liushenMap.get(pos);
              const selected = pos === selectedPos;
              const moveBadges = describeMoveBadges(move);
              const qin = yao.liuqin ? LIUQIN_PLAIN_ROLE[yao.liuqin] : undefined;
              return (
                <button
                  key={pos}
                  type="button"
                  className={`liuyao-plain-yao-item${selected ? " is-selected" : ""}${move ? " is-moving" : ""}`}
                  aria-pressed={selected}
                  onClick={() => onSelectYao(pos)}
                >
                  <div className="liuyao-plain-yao-top">
                    <span className="liuyao-plain-yao-name">
                      {POS_LABEL_CN[pos - 1]} · {yaoLineTitle(pos, Boolean(yao.yin))}
                    </span>
                    <span className="liuyao-plain-yao-ganzhi">
                      {yao.liuqin} {yao.zhi}{yao.wuxing}
                    </span>
                    <div className="liuyao-plain-yao-tags">
                      {roles.map((r) => (
                        <span key={r.kind} className={`liuyao-role-pill is-${r.tone}`}>{r.label}</span>
                      ))}
                      {yao.shiYing ? (
                        <span className={`liuyao-role-pill${yao.shiYing === "世" ? " is-accent" : ""}`}>{yao.shiYing}</span>
                      ) : null}
                      {move ? <span className="liuyao-role-pill is-cinnabar">动</span> : null}
                      {yao.wangShuai ? <span className="liuyao-role-pill is-neutral">{yao.wangShuai}</span> : null}
                    </div>
                  </div>
                  <p className="liuyao-plain-yao-desc">
                    {describeYaoStatePlain(yao, move, roles)}
                  </p>
                  <div className="liuyao-plain-yao-foot">
                    {liushen ? <span>{liushen}：{LIUSHEN_PLAIN_MEANING[liushen] || ""}</span> : null}
                    {!liushen && qin ? <span>{qin.summary}</span> : null}
                    {moveBadges.length > 0 ? (
                      <span className="liuyao-plain-yao-move-tag">
                        {moveBadges.map((b) => b.label).join(" · ")}
                      </span>
                    ) : null}
                  </div>
                </button>
              );
            })}
          </div>
        </TabsContent>

        <TabsContent value="guaci" className="liuyao-plain-panel">
          {lore ? (
            <section className="liuyao-plain-card" aria-label="本卦古占例">
              <header className="liuyao-plain-card-head">
                <h4 className="liuyao-plain-card-title">本卦历史占例 · {lore.who}</h4>
              </header>
              <p className="liuyao-plain-lead">{lore.event}，{lore.result}</p>
              {lore.note ? <p className="liuyao-plain-hint">勘注：{lore.note}</p> : null}
            </section>
          ) : null}
          <LiuYaoGuaCiPanel entries={guaCiEntries} />
        </TabsContent>

        <TabsContent value="zhanlei" className="liuyao-plain-panel">
          {yongShen ? (
            <section className="liuyao-plain-card" aria-label="占类取用口诀">
              <header className="liuyao-plain-card-head">
                <h4 className="liuyao-plain-card-title">
                  <Compass size={14} aria-hidden="true" />
                  <span>{yongShen.label} · 取用指引</span>
                </h4>
              </header>
              <p className="liuyao-plain-lead">
                主用神取 <strong>{yongShen.yong}</strong>
                {yongShen.secondary ? `（兼看 ${yongShen.secondary}）` : ""}。{yongShen.note || ""}
              </p>
            </section>
          ) : null}
          <LiuYaoZhanLeiPanel
            analysis={analysis}
            currentGuaName={benName}
            castLines={cast?.lines}
          />
          {onSwitchToPro ? (
            <div className="liuyao-pro-handoff">
              <span>需要查看 28 项精细规则、41 神煞与全表装卦？</span>
              <ShadcnButton type="button" size="xs" variant="outline" onClick={onSwitchToPro}>
                <span>切至专业研卦</span>
                <ArrowUpRight size={12} aria-hidden="true" />
              </ShadcnButton>
            </div>
          ) : null}
        </TabsContent>
      </div>
    </Tabs>
  );
}
