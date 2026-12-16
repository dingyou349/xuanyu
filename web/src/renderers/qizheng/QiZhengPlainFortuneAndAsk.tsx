import React, { useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  CalendarRange,
  ChevronDown,
  Coins,
  Compass,
  Heart,
  ShieldAlert,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { TabsContent } from "@/components/ui/tabs";
import type { buildGuolaoMoiraInfoFacts } from "./qizhengMoiraTables";
import {
  QIZHENG_MINI_GLOSSARY,
  QIZHENG_PALACE_GUIDE,
  QIZHENG_PLAIN_ASK_TOPICS,
  type FourRoleCard,
} from "./qizhengPlainGuide";

function renderTopicIcon(id: string) {
  switch (id) {
    case "career":
      return <Briefcase size={14} aria-hidden="true" />;
    case "wealth":
      return <Coins size={14} aria-hidden="true" />;
    case "relationship":
      return <Heart size={14} aria-hidden="true" />;
    case "annual":
      return <CalendarRange size={14} aria-hidden="true" />;
    case "portrait":
      return <Compass size={14} aria-hidden="true" />;
    default:
      return <Sparkles size={14} aria-hidden="true" />;
  }
}

export interface QiZhengPlainFortuneTabProps {
  facts: ReturnType<typeof buildGuolaoMoiraInfoFacts>;
  activeRunRow: { palace: string; fromAge: number; toAge: number } | null;
  transitYear: number;
  fourRoles: FourRoleCard[];
  onAlignToday: () => void;
  onOpenProLimits: () => void;
  selectPlanetByLabel: (label: string) => void;
}

export const QiZhengPlainFortuneTab: React.FC<QiZhengPlainFortuneTabProps> = ({
  facts,
  activeRunRow,
  transitYear,
  fourRoles,
  onAlignToday,
  onOpenProLimits,
  selectPlanetByLabel,
}) => (
  <TabsContent value="fortune" className="qizheng-plain-pane">
    <article className="qizheng-plain-luck-card">
      <div className="qizheng-plain-luck-head">
        <CalendarRange size={15} aria-hidden="true" />
        <strong>
          {activeRunRow
            ? `当前大限：${activeRunRow.palace}（${activeRunRow.fromAge}–${activeRunRow.toAge}岁）`
            : "大限行运总览"}
        </strong>
      </div>
      <p className="qizheng-plain-luck-desc">
        {activeRunRow
          ? `这一阶段的人生大舞台行至【${activeRunRow.palace}】（${
              QIZHENG_PALACE_GUIDE[activeRunRow.palace]?.domain || activeRunRow.palace
            }），相关领域事务会成为未来数年的主旋律。`
          : "可点击下方一键对齐今年流年，或切入专业面板查看完整洞微/百六大限表。"}
      </p>

      <div className="qizheng-plain-luck-divider" />

      <div className="qizheng-plain-luck-head">
        <strong>
          {transitYear}年（{facts.transitYearText || "流年"}
          {facts.age !== null ? ` · ${facts.age}岁` : ""}）
        </strong>
      </div>
      {facts.limits?.items.length ? (
        <div className="qizheng-plain-limit-pills">
          {facts.limits.items.slice(0, 4).map((it) => (
            <span key={it.label} className="qizheng-plain-limit-chip">
              <b>{it.label}</b>
              <em>{it.value}</em>
            </span>
          ))}
        </div>
      ) : (
        <p className="qizheng-plain-luck-desc">缺真实命度或生年时暂不推算小限与飞限。</p>
      )}

      <div className="qizheng-plain-luck-actions">
        <button type="button" className="qizheng-plain-primary-btn" onClick={onAlignToday}>
          一键对齐今年流年
        </button>
        <button type="button" className="qizheng-plain-ghost-btn" onClick={onOpenProLimits}>
          查看完整大限与流时
          <ArrowRight size={13} aria-hidden="true" />
        </button>
      </div>
    </article>

    {fourRoles.length > 0 && (
      <>
        <section className="qizheng-plain-action-group is-opportunity">
          <div className="qizheng-plain-action-head">
            <TrendingUp size={13} aria-hidden="true" />
            <h5>顺势发力方向（恩星 / 用星）</h5>
            <span>点击聚焦圆盘主星</span>
          </div>
          <div className="qizheng-plain-action-list">
            {fourRoles
              .filter((r) => r.roleKey === "en" || r.roleKey === "yong")
              .map((role) => (
                <button
                  key={role.roleKey}
                  type="button"
                  className="qizheng-plain-action-card"
                  onClick={() => selectPlanetByLabel(role.planetLabel)}
                >
                  <div className="qizheng-plain-action-top">
                    <span className={`qizheng-role-seal is-role-${role.roleKey}`}>{role.badge}</span>
                    <strong>{role.planetFullName}</strong>
                    <span className="loc">{role.branch ? `${role.branch}宫` : ""}</span>
                    <ArrowRight size={11} className="arrow" aria-hidden="true" />
                  </div>
                  <p>{role.summary}</p>
                </button>
              ))}
          </div>
        </section>

        <section className="qizheng-plain-action-group is-caution">
          <div className="qizheng-plain-action-head">
            <ShieldAlert size={13} aria-hidden="true" />
            <h5>稳妥留心领域（难星 / 仇星）</h5>
            <span>提前做好边界风控</span>
          </div>
          <div className="qizheng-plain-action-list">
            {fourRoles
              .filter((r) => r.roleKey === "nan" || r.roleKey === "chou")
              .map((role) => (
                <button
                  key={role.roleKey}
                  type="button"
                  className="qizheng-plain-action-card"
                  onClick={() => selectPlanetByLabel(role.planetLabel)}
                >
                  <div className="qizheng-plain-action-top">
                    <span className={`qizheng-role-seal is-role-${role.roleKey}`}>{role.badge}</span>
                    <strong>{role.planetFullName}</strong>
                    <span className="loc">{role.branch ? `${role.branch}宫` : ""}</span>
                    <ArrowRight size={11} className="arrow" aria-hidden="true" />
                  </div>
                  <p>{role.summary}</p>
                </button>
              ))}
          </div>
        </section>
      </>
    )}
  </TabsContent>
);

export interface QiZhengPlainAskTabProps {
  lifeSummaryText: string;
  lifeMasterDisplay: string;
  transitContext: string;
  onAskAi: (prompt: string) => void;
}

export const QiZhengPlainAskTab: React.FC<QiZhengPlainAskTabProps> = ({
  lifeSummaryText,
  lifeMasterDisplay,
  transitContext,
  onAskAi,
}) => {
  const [glossaryOpen, setGlossaryOpen] = useState(false);

  return (
    <TabsContent value="ask" className="qizheng-plain-pane">
      <p className="qizheng-plain-ask-intro">
        选一个你当下最关心的问题，系统会自动附带完整七政四余命盘与当前流年交由 AI 深度拆解：
      </p>
      <div className="qizheng-plain-ask-grid">
        {QIZHENG_PLAIN_ASK_TOPICS.map((topic) => (
          <button
            key={topic.id}
            type="button"
            className="qizheng-plain-ask-card"
            onClick={() =>
              onAskAi(
                topic.prompt({
                  lifeText: lifeSummaryText,
                  lifeMaster: lifeMasterDisplay,
                  transitSummary: transitContext,
                }),
              )
            }
          >
            <div className="qizheng-plain-ask-top">
              <span className="qizheng-plain-ask-icon">{renderTopicIcon(topic.id)}</span>
              <strong>{topic.title}</strong>
              <span className="tag">{topic.tag}</span>
            </div>
            <p className="desc">{topic.desc}</p>
            <span className="cta">
              <Sparkles size={12} aria-hidden="true" />
              一键问策
            </span>
          </button>
        ))}
      </div>

      <section className="qizheng-plain-glossary" data-testid="qizheng-plain-glossary">
        <button
          type="button"
          className="qizheng-plain-glossary-toggle"
          aria-expanded={glossaryOpen}
          onClick={() => setGlossaryOpen((prev) => !prev)}
        >
          <span className="qizheng-plain-glossary-title">
            <BookOpen size={13} aria-hidden="true" />
            1 分钟看懂七政四余（{QIZHENG_MINI_GLOSSARY.length} 条）
          </span>
          <ChevronDown size={14} aria-hidden="true" className={glossaryOpen ? "is-open" : ""} />
        </button>
        {glossaryOpen && (
          <div className="qizheng-plain-glossary-list">
            {QIZHENG_MINI_GLOSSARY.map((item) => (
              <div key={item.term} className="qizheng-plain-glossary-item">
                <div className="qizheng-plain-glossary-head">
                  <strong>{item.term}</strong>
                  <span>{item.short}</span>
                </div>
                <p>{item.detail}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </TabsContent>
  );
};
