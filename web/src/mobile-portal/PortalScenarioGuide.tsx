import { Button as ShadcnButton } from "@/components/ui/button";
import { launchNoviceAiMentor } from "./cosmicSnapshot";

interface ScenarioCardItem {
  tag: string;
  methodPill: string;
  title: string;
  desc: string;
  primaryKind: string;
  primaryLabel: string;
  secondaryKind: string;
  secondaryLabel: string;
}

const SCENARIO_CARDS: readonly ScenarioCardItem[] = [
  {
    tag: "认识自己",
    methodPill: "八字 / 本命星盘",
    title: "探知天生格局与性格天赋",
    desc: "解读五行喜忌、日主强弱与太阳月亮上升星座底色",
    primaryKind: "bazi",
    primaryLabel: "排四柱八字 ❯",
    secondaryKind: "astrology",
    secondaryLabel: "看西洋星盘",
  },
  {
    tag: "情感正缘",
    methodPill: "塔罗 / 双人合盘",
    title: "测算感情走向与双人缘分",
    desc: "占问对方心意、正缘桃花何时出现或两人星盘契合度",
    primaryKind: "tarot",
    primaryLabel: "抽塔罗牌阵 ❯",
    secondaryKind: "synastry",
    secondaryLabel: "双人星盘合盘",
  },
  {
    tag: "事业搞钱",
    methodPill: "紫微 / 星运推运",
    title: "推演2026流年机运与财富",
    desc: "洞察十二宫官禄财帛格局、流年四化与未来运势起伏",
    primaryKind: "ziwei",
    primaryLabel: "起紫微斗数 ❯",
    secondaryKind: "direction",
    secondaryLabel: "查星运流年",
  },
  {
    tag: "急事决疑",
    methodPill: "六爻 / 奇门遁甲",
    title: "眼前一事犹豫？即刻起卦",
    desc: "无需复杂生辰，心中默念所问之事，一卦断吉凶成败",
    primaryKind: "guazhan",
    primaryLabel: "摇周易六爻 ❯",
    secondaryKind: "qimen",
    secondaryLabel: "起奇门遁甲",
  },
];

interface PortalScenarioGuideProps {
  onSelectTechnique: (chosenKind: string) => void;
  onNavigateToAi?: () => void;
}

export function PortalScenarioGuide({
  onSelectTechnique,
  onNavigateToAi,
}: PortalScenarioGuideProps) {
  return (
    <section
      id="portal-scenario-guide"
      className="portal-scenario-guide-section"
      aria-label="问事寻津场景导览"
    >
      <div className="scenario-section-header">
        <div className="scenario-title-group">
          <h3 className="scenario-heading">你今天想探索什么？</h3>
        </div>
        <span className="scenario-sub-hint">点选场景自动匹配最佳术数并排盘</span>
      </div>

      <div className="portal-scenario-cards-grid">
        {SCENARIO_CARDS.map((card) => (
          <div
            key={card.primaryKind}
            className="portal-scenario-card"
            onClick={() => onSelectTechnique(card.primaryKind)}
          >
            <div className="scenario-card-top">
              <span className="scenario-tag">{card.tag}</span>
              <span className="scenario-method-pill">{card.methodPill}</span>
            </div>
            <strong className="scenario-card-title">{card.title}</strong>
            <p className="scenario-card-desc">{card.desc}</p>
            <div className="scenario-card-actions" onClick={(e) => e.stopPropagation()}>
              <ShadcnButton
                variant="default"
                size="compact"
                type="button"
                className="scenario-act-btn primary"
                onClick={() => onSelectTechnique(card.primaryKind)}
              >
                {card.primaryLabel}
              </ShadcnButton>
              <ShadcnButton
                variant="outline"
                size="compact"
                type="button"
                className="scenario-act-btn"
                onClick={() => onSelectTechnique(card.secondaryKind)}
              >
                {card.secondaryLabel}
              </ShadcnButton>
            </div>
          </div>
        ))}
      </div>

      {/* AI 玄语导师直通横幅 */}
      <div
        className="portal-ai-mentor-cta-banner"
        role="button"
        tabIndex={0}
        onClick={() => launchNoviceAiMentor(onNavigateToAi)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            launchNoviceAiMentor(onNavigateToAi);
          }
        }}
      >
        <div className="ai-cta-left">
          <span className="ai-cta-orb" aria-hidden="true">✦</span>
          <div className="ai-cta-text">
            <div className="ai-cta-title-row">
              <strong>看不懂专业盘面？召唤「玄语 · AI 命理导师」</strong>
              <span className="ai-cta-free-badge">一键详批</span>
            </div>
            <span>自动汇聚八字 + 星盘 + 紫微三相合参，快速生成清晰易懂的专属命书</span>
          </div>
        </div>
        <span className="ai-cta-btn-pill">立即详批 ❯</span>
      </div>
    </section>
  );
}
