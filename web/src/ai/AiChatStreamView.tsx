import { preferredScrollBehavior } from "@/design/motion";
import { Button as ShadcnButton } from "@/components/ui/button";
import React, { useEffect, useRef, useState, useMemo } from "react";
import { ArrowDown, Check, ChevronDown, Copy, GitBranch, Image, RotateCcw, ShieldCheck } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import type { ChatMessage } from "../aiModelService";
import { PROMPT_INSPIRATIONS } from "./aiConstants";
import { renderMarkdown } from "../xuanshi/xuanshiMarkdown";
import { normalizeMarkdown as normalizeReportMarkdown, closeStreamingInlineMd } from "./reportMarkdownNormalize";
import { AiPosterModal } from "./AiPosterModal";
import { triggerHaptic } from "../platform/tauriBridge";
import { AiComparisonCards } from './AiComparisonCards';
import { AiReviewNotes } from './AiReviewNotes';
import { AiOrchestrationPanel } from './AiOrchestrationPanel';
import { originalTechniqueLabel } from './originalTechniqueRegistry';
import { AiAgentRun, type AiAgentStep } from "./AiAgentRun";
import {
  AiPromptShortcut,
  SolarTermEpoch,
  SolarTermOpening,
  useSolarTerm,
  type TermPromptCard,
} from "./AiSolarTermChrome";

export const TECHNIQUE_LABELS: Record<string, string> = {
  natal: "本命星盘坐标",
  aspects: "相位格局",
  dignities: "古典尊贵力量",
  firdaria: "法达星限",
  profection: "小限年法",
  solarreturn: "太阳返照",
  zodiacalrelease: "黄道释放",
  bazi: "四柱八字神煞",
  dayun: "大运流年",
  ziwei: "紫微斗数命身格局",
  sihua: "生年与流运四化",
  qizheng: "七政四余",
  vedic: "印度吠陀九曜",
  nakshatra: "吠陀二十七月宿",
  dasha: "达夏运限",
  liuyao: "周易六爻纳甲",
  qimen: "奇门遁甲格局",
  taiyi: "太乙神数",
  jinkou: "大六壬金口诀",
};

export function getDynamicSubtitle(selectedTechniques: string[] = []): string {
  if (!selectedTechniques || selectedTechniques.length === 0) {
    return "尚未选择技法。可以先挂载命盘并选择技法，或直接输入问题。";
  }

  const orderedKnownKeys = Object.keys(TECHNIQUE_LABELS).filter((k) =>
    selectedTechniques.includes(k)
  );
  const customKeys = selectedTechniques.filter((k) => !TECHNIQUE_LABELS[k]);
  const matchedKeys = [...orderedKnownKeys, ...customKeys];

  const labels = matchedKeys.map((k) => TECHNIQUE_LABELS[k] || originalTechniqueLabel(k));

  let techniqueClause = "";
  if (labels.length === 1) {
    techniqueClause = labels[0];
  } else if (labels.length === 2) {
    techniqueClause = `${labels[0]}与${labels[1]}`;
  } else if (labels.length === 3) {
    techniqueClause = `${labels[0]}、${labels[1]}与${labels[2]}`;
  } else if (labels.length === 4) {
    techniqueClause = `${labels[0]}、${labels[1]}、${labels[2]}与${labels[3]}`;
  } else {
    techniqueClause = `${labels.slice(0, 3).join("、")}等 ${labels.length} 门学术技法`;
  }

  return `已选择${techniqueClause}。发送前可查看实际取得的结果，未提供的内容不会作为盘面事实。`;
}

export const NOVICE_MASTER_PROMPT =
  "请结合我已载入的生辰命盘（八字、星盘与紫微斗数），用最通俗易懂的大白话为我撰写一份人生命盘全景大总览。重点涵盖5个维度：\n1. 【性格底色与隐藏天赋】：我最核心的优势与特质是什么？\n2. 【搞钱事业发力点】：我更适合走稳健路线还是自由/创业？靠什么方式最聚财？\n3. 【命中正缘与婚恋】：我未来伴侣的大致特征、相遇时机与相处建议；\n4. 【核心避坑雷区】：我这辈子在心态、人际或财务上最需警惕的短板是什么？\n5. 【日常开运锦囊】：适合我的穿搭色彩、方位与身心调理建议。\n请不用堆砌晦涩玄学术语，用温暖、有条理、有实操指导意义的语言娓娓道来。";

export interface AiChatStreamViewProps {
  chatMessages: ChatMessage[];
  isStreaming: boolean;
  streamingText: string;
  streamingReasoning: string;
  agentActivity?: React.ReactNode;
  fontSizeMode?: "normal" | "large";
  awaitingToolDecision?: boolean;
  onPromptSelect?: (prompt: string) => void;
  onDirectAsk?: (prompt: string) => void;
  selectedTechniques?: string[];
  hasSource?: boolean;
  sourceEnabled?: boolean;
  chartName?: string;
  chartDate?: string;
  comparisonRunning?: boolean;
  onComparisonAdopt?: (messageId:string,candidateId:string)=>void;
  onComparisonJudge?: (messageId:string)=>void;
  onComparisonMerge?: (messageId:string)=>void;
  onBranch?: (messageId: string) => void;
  onRewind?: (messageId: string) => void;
  onReview?: (messageId: string) => void;
  onRewrite?: (messageId: string) => void;
  reviewingId?: string | null;
}

const SCENARIO_PROMPT_GROUPS: Record<
  "destiny" | "career" | "love" | "annual",
  { label: string; badge: string; items: { title: string; prompt: string }[] }
> = {
  destiny: {
    label: "天赋命格",
    badge: "认识自己",
    items: [
      {
        title: "用大白话解读我的性格底色与天赋优势",
        prompt: "请结合我的八字日主、五行喜忌与星盘日月升落座，用通俗易懂的大白话帮我解读我的核心性格优势、潜在盲点以及最适合发挥的人生舞台。",
      },
      {
        title: "我一生的大运起伏关键转折点在哪几年？",
        prompt: "请综合我的八字十年大运、紫微斗数命身格局与占星推运，梳理我人生中最重要的几个黄金上升期与需要注意沉淀的转折年份。",
      },
      {
        title: "我的五行能量缺什么？日常如何开运调理？",
        prompt: "请分析我命盘中的五行寒暖燥湿与能量分布，告诉我喜用神是什么，并在穿搭颜色、方位、作息与心态上给出具体的日常调理建议。",
      },
    ],
  },
  career: {
    label: "事业搞钱",
    badge: "财富官禄",
    items: [
      {
        title: "我适合体制内稳健发展，还是创业/自由职业？",
        prompt: "请结合我命盘中的官禄宫、财帛宫、十神格局与第十宫天顶星象，分析我更适合体制内/大平台深耕，还是适合技术专精、创业或副业搞钱？",
      },
      {
        title: "我的正财与偏财运势如何？靠什么方式最聚财？",
        prompt: "请帮我看看命盘里的正财与偏财格局，我赚钱的核心驱动力是什么？哪些行业属性最旺我的财运，投资理财上需要注意什么漏财风险？",
      },
      {
        title: "近期工作遇到瓶颈，下一步该如何破局晋升？",
        prompt: "结合我当前所行的大运流年与近期星象，分析我目前事业发展面临的核心卡点，并给出接下来半年内求职、跳槽或争取晋升的具体行动建议。",
      },
    ],
  },
  love: {
    label: "感情正缘",
    badge: "婚恋桃花",
    items: [
      {
        title: "我的正缘长什么样？性格、职业与相遇特征",
        prompt: "请结合我的八字日支夫妻宫、紫微夫妻宫及星盘第七宫/金星配置，详细描绘我命中正缘伴侣的外貌气质、性格特征、可能从事的领域及相识场景。",
      },
      {
        title: "我什么时候桃花最旺、最容易遇到对的人或结婚？",
        prompt: "请帮我推演近期及未来几年内的桃花流年与婚恋窗口期，哪一年最容易遇到优质正缘或推进婚姻大事？",
      },
      {
        title: "我在亲密关系中容易踩什么坑？如何修成正果？",
        prompt: "请剖析我在恋爱与婚姻关系中的情感需求模式与潜在相处雷区，告诉我如何与伴侣良性沟通、化解感情波折。",
      },
    ],
  },
  annual: {
    label: "丙午流年",
    badge: "丙午岁运",
    items: [
      {
        title: "2026丙午火旺之年，我的全年运势吉凶总评",
        prompt: "请针对2026丙午流年，结合我的八字喜用神、流年四化与推运星象，全面评估我2026年在事业、财运、感情与健康四个维度的吉凶趋势与关键月份。",
      },
      {
        title: "接下来3个月内，我最该抓住什么机遇、避开什么坑？",
        prompt: "请聚焦接下来3个月的流月运势，告诉我近期最值得全力推进的一件事是什么，最需要谨慎规避的人际或财务风险是什么？",
      },
      {
        title: "用中西方「星平合参」为我做一份年度行动指南",
        prompt: "请运用古典占星、四柱八字、紫微斗数与印度占星四相合参，提取共性结论，为我制定一份条理清晰的年度破局与行动指南。",
      },
    ],
  },
};

const FOLLOWUP_SUGGESTIONS: string[] = [
  "请用通俗大白话总结 3 条我马上能执行的具体建议",
  "结合八字流月与星盘行运，看接下来3个月关键节点",
  "在这件事上，我命盘中最需注意防范的短板或雷区",
  "从日常穿搭与生活方式上，如何调理我的五行喜忌？",
];

export function AiChatStreamView({
  chatMessages,
  isStreaming,
  streamingText,
  streamingReasoning,
  agentActivity,
  fontSizeMode = "normal",
  awaitingToolDecision = false,
  onPromptSelect,
  onDirectAsk,
  selectedTechniques = [],
  hasSource = false,
  sourceEnabled = true,
  chartName = "命主",
  chartDate = "命盘档案",
  comparisonRunning = false,
  onComparisonAdopt,
  onComparisonJudge,
  onComparisonMerge,
  onBranch,
  onRewind,
  onReview,
  onRewrite,
  reviewingId,
}: AiChatStreamViewProps) {
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const followingLatestRef = useRef(true);
  const firstMessageRef = useRef<string | undefined>(undefined);
  const lastUserMessageRef = useRef<string | undefined>(undefined);
  const [showJumpToLatest, setShowJumpToLatest] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const solarTerm = useSolarTerm();

  // 空态四张问句卡：节令之外，取事业 / 感情 / 命格各一问，都是真实可发送的句子。
  const openingCards = useMemo<TermPromptCard[]>(() => {
    const pick = (key: keyof typeof SCENARIO_PROMPT_GROUPS, index: number) => {
      const group = SCENARIO_PROMPT_GROUPS[key];
      const item = group.items[Math.min(index, group.items.length - 1)];
      return { title: item.title, prompt: item.prompt, badge: group.badge };
    };
    const career = pick("career", 0);
    const love = pick("love", 0);
    const destiny = pick("destiny", 0);
    return [
      {
        key: "season",
        tag: "节令",
        title: `眼下这个节气，我该把力气用在哪`,
        prompt: `请结合当前节气（${solarTerm.current.name}，${solarTerm.current.month}）的当令之气，以及我命盘中的喜用神与近期行运，说明这段时间我该把主要力气放在哪里、又该避开什么。`,
      },
      {
        key: "career",
        tag: "事业",
        title: career.title,
        prompt: career.prompt,
      },
      {
        key: "love",
        tag: "感情",
        title: love.title,
        prompt: love.prompt,
      },
      {
        key: "destiny",
        tag: "命格",
        title: destiny.title,
        prompt: destiny.prompt,
      },
    ];
  }, [solarTerm.current.name, solarTerm.current.month]);

  // 本轮对话的起算时刻：作为消息流的节气分界标注。
  const firstMessageAt = chatMessages[0]?.createdAt
    ? new Date(chatMessages[0].createdAt)
    : undefined;

  // 海报弹窗状态
  const [posterData, setPosterData] = useState<{
    content: string;
    prompt?: string;
  } | null>(null);

  // Follow new output only while the reader is already near the bottom.
  useEffect(() => {
    const area = scrollEndRef.current?.closest(".ai-messages-scroll-area");
    if (area instanceof HTMLElement) {
      const hasConversation = chatMessages.length > 0 || isStreaming;
      const firstId = chatMessages[0]?.id;
      const lastUserId = [...chatMessages].reverse().find((message) => message.role === "user")?.id;
      if (firstMessageRef.current !== firstId || lastUserMessageRef.current !== lastUserId) {
        followingLatestRef.current = true;
        setShowJumpToLatest(false);
      }
      firstMessageRef.current = firstId;
      lastUserMessageRef.current = lastUserId;
      if (!hasConversation) {
        followingLatestRef.current = true;
        setShowJumpToLatest(false);
      }
      if (hasConversation && !followingLatestRef.current) return;
      const top = hasConversation ? area.scrollHeight : 0;
      if (typeof area.scrollTo === "function") {
        area.scrollTo({ top, behavior: hasConversation && !awaitingToolDecision ? preferredScrollBehavior() : "auto" });
      } else {
        area.scrollTop = top;
      }
    }
  }, [chatMessages, isStreaming, streamingText, streamingReasoning, agentActivity, awaitingToolDecision]);

  const handleScroll = (event: React.UIEvent<HTMLDivElement>) => {
    const area = event.currentTarget;
    const nearBottom = area.scrollHeight - area.clientHeight - area.scrollTop <= 96;
    followingLatestRef.current = nearBottom;
    setShowJumpToLatest(!nearBottom);
  };

  const jumpToLatest = () => {
    const area = scrollEndRef.current?.closest(".ai-messages-scroll-area");
    if (!(area instanceof HTMLElement)) return;
    followingLatestRef.current = true;
    setShowJumpToLatest(false);
    if (typeof area.scrollTo === "function") area.scrollTo({ top: area.scrollHeight, behavior: preferredScrollBehavior() });
    else area.scrollTop = area.scrollHeight;
  };

  const handleCopy = (id: string, text: string) => {
    triggerHaptic("selection");
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleOpenPoster = (content: string, msgIndex: number) => {
    triggerHaptic("selection");
    // 尝试寻找上一个 user prompt
    let userPrompt = "";
    for (let i = msgIndex - 1; i >= 0; i--) {
      if (chatMessages[i]?.role === "user") {
        userPrompt = chatMessages[i].content;
        break;
      }
    }
    setPosterData({ content, prompt: userPrompt });
  };

  const hasMessages = chatMessages.length > 0 || isStreaming;

  return (
    <div className="ai-chat-stream-container">
    <div className={`ai-messages-scroll-area font-size-${fontSizeMode}`} onScroll={handleScroll}>

      {!hasMessages && (
        <SolarTermOpening
          cards={openingCards}
          season={solarTerm}
          description={!hasSource
            ? "当前为通用问答。选择案例后可结合盘面研判。"
            : sourceEnabled
              ? "输入一个具体问题，或选一条建议开始。"
              : "命盘上下文已关闭。可在技法与排盘设置中开启。"}
          onAsk={(prompt) => {
            triggerHaptic("selection");
            onPromptSelect?.(prompt);
          }}
          onBook={() => {
            triggerHaptic("selection");
            onPromptSelect?.(NOVICE_MASTER_PROMPT);
          }}
          footer={
            <details className="ai-more-prompts">
              <summary>更多提问灵感</summary>
              <div className="ai-hero-prompts-grid ai-extra-prompts">
                {PROMPT_INSPIRATIONS.map((prompt) => (
                  <AiPromptShortcut
                    key={prompt}
                    className="ai-prompt-hero-chip"
                    onClick={() => onPromptSelect?.(prompt)}
                  >
                    {prompt}
                  </AiPromptShortcut>
                ))}
              </div>
            </details>
          }
        />
      )}

      {/* 消息气泡流 */}
      <div className="ai-thread-inner">
      {hasMessages && <SolarTermEpoch state={solarTerm} at={firstMessageAt} />}
      {chatMessages.map((msg, index) => {
        const isUser = msg.role === "user";
        const agentSteps: AiAgentStep[] = Array.isArray(msg.agentSteps) ? msg.agentSteps.slice(0, 16).flatMap((step, index) =>
          step && typeof step.label === "string" && (step.state === "sent" || step.state === "approved" || step.state === "denied" || step.state === "error")
            ? [{ id: `${msg.id}-${index}`, label: step.label.slice(0, 160), state: step.state }]
            : []) : [];
        return (
          <div
            key={msg.id}
            className={`ai-message-row ${isUser ? "is-user" : "is-assistant"}`}
          >
            {isUser ? (
              <>
                <div className="ai-bubble-user">
                  {msg.mountedSources && <small className="ai-workspace-field-hint">{`本轮挂载：本人 ${msg.mountedSources.self}${msg.mountedSources.partner ? ` · 对方 ${msg.mountedSources.partner}` : ""}`}</small>}
                  <div>{msg.content}</div>
                </div>
                {(onBranch || onRewind) && <div className="ai-user-actions">
                  {onRewind && <ShadcnButton unstyled type="button" className="ai-bubble-btn" aria-label="回退到此消息"
                    disabled={isStreaming} onClick={() => onRewind(msg.id)}><RotateCcw size={15} aria-hidden="true" />回退</ShadcnButton>}
                  {onBranch && <ShadcnButton unstyled type="button" className="ai-bubble-btn ai-fork-btn" aria-label="从此消息创建分支"
                    disabled={isStreaming} onClick={() => onBranch(msg.id)}><GitBranch size={15} aria-hidden="true" />分支</ShadcnButton>}
                </div>}
              </>
            ) : (
              <div className={`ai-bubble-assistant${agentSteps.length ? " has-steps" : ""}`}>
                {agentSteps.length > 0 && <Collapsible className="ai-agent-run-receipt">
                  <CollapsibleTrigger render={<ShadcnButton type="button" size="sm" variant="ghost" className="ai-agent-run__disclosure" />}>
                    <ChevronDown aria-hidden="true" /> 工具步骤 · {agentSteps.length}
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <AiAgentRun activity={{ phase: msg.partial ? "error" : "complete", steps: agentSteps }} />
                  </CollapsibleContent>
                </Collapsible>}
                {msg.reasoning && (
                  <details className="ai-reasoning-disclosure">
                    <summary className="ai-reasoning-summary">
                      <span>推理过程</span>
                    </summary>
                    <div className="ai-reasoning-content">{msg.reasoning}</div>
                  </details>
                )}

                {/* Markdown 格式化优雅排版 */}
                {msg.orchestration && <AiOrchestrationPanel data={msg.orchestration} />}
                {!msg.comparison && <div
                  className="ai-markdown-body"
                  dangerouslySetInnerHTML={{ __html: renderMarkdown(normalizeReportMarkdown(msg.content)) }}
                />}
                {msg.partial && <p className="ai-review-link" role="status">回答中断，内容不完整；后续对话会注明这一点。</p>}
                {msg.comparison && <AiComparisonCards comparison={msg.comparison} busy={isStreaming}
                  onAdopt={id=>onComparisonAdopt?.(msg.id,id)} onJudge={()=>onComparisonJudge?.(msg.id)} onMerge={()=>onComparisonMerge?.(msg.id)} />}
                {msg.rewriteOf && <p className="ai-review-link">按审阅重写稿</p>}
                {msg.supersededBy && chatMessages.some(item => item.id === msg.supersededBy) && <p className="ai-review-link">已按审阅重写；后续对话使用新稿</p>}
                {reviewingId === msg.id && <p className="ai-review-link" role="status">正在审阅…</p>}
                {msg.review && <AiReviewNotes review={msg.review} replaced={Boolean(msg.supersededBy && chatMessages.some(item => item.id === msg.supersededBy))}
                  busy={isStreaming} onRerun={() => onReview?.(msg.id)} onRewrite={() => onRewrite?.(msg.id)} />}

                {(Boolean(msg.content) || onBranch) && <div className="ai-bubble-actions">
                  {Boolean(msg.content) && <><ShadcnButton unstyled
                    type="button"
                    className="ai-bubble-btn"
                    onClick={() => handleCopy(msg.id, msg.content)}
                    aria-label={copiedId === msg.id ? "已复制" : "复制全文"}
                    title={copiedId === msg.id ? "已复制" : "复制全文"}
                  >
                    {copiedId === msg.id ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                    {copiedId === msg.id ? "已复制" : "复制"}
                  </ShadcnButton>
                  <ShadcnButton unstyled
                    type="button"
                    className="ai-bubble-btn highlight"
                    onClick={() => handleOpenPoster(msg.content, index)}
                    title="生成带有专属金句的高颜值命理分享海报"
                    aria-label="生成运势卡片"
                  >
                    <Image size={15} aria-hidden="true" />卡片
                  </ShadcnButton>
                  {onReview && <ShadcnButton unstyled type="button" className="ai-bubble-btn" aria-label="审阅本条回答"
                    disabled={isStreaming} onClick={() => onReview(msg.id)}><ShieldCheck size={15} aria-hidden="true" />审阅</ShadcnButton>}</>}
                  {onBranch && <ShadcnButton unstyled type="button" className="ai-bubble-btn ai-fork-btn" aria-label="从此消息创建分支"
                    disabled={isStreaming} onClick={() => onBranch(msg.id)}><GitBranch size={15} aria-hidden="true" />分支</ShadcnButton>}
                  <small className="ai-bubble-time-stamp">
                    {new Date(msg.createdAt).toLocaleTimeString("zh-CN", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </small>
                </div>}

                {/* 仅在最后一条 AI 回复气泡底部展示「猜你想继续深挖」启发式追问胶囊 */}
                {!isStreaming && msg.id === chatMessages[chatMessages.length - 1]?.id && (
                  <details className="ai-followup-suggestions-bar" aria-label="猜你想继续追问">
                    <summary className="followup-label">继续追问</summary>
                    {FOLLOWUP_SUGGESTIONS.map((sug, sIdx) => (
                      <ShadcnButton unstyled
                        key={sIdx}
                        type="button"
                        className="ai-followup-chip"
                        onClick={() => {
                          triggerHaptic("selection");
                          if (onDirectAsk) onDirectAsk(sug);
                          else onPromptSelect?.(sug);
                        }}
                      >
                        {sug}
                      </ShadcnButton>
                    ))}
                  </details>
                )}
              </div>
            )}
          </div>
        );
      })}

      {/* 实时流式响应气泡 */}
      {agentActivity}
      {isStreaming && (streamingText || streamingReasoning) && !comparisonRunning && !reviewingId && (
        <div className="ai-message-row is-assistant">
          <div className="ai-bubble-assistant">
            {streamingReasoning && (
              <details className="ai-reasoning-disclosure" open>
                <summary className="ai-reasoning-summary">
                  <span>推理过程</span>
                </summary>
                <div className="ai-reasoning-content">
                  {streamingReasoning}
                  <span className="ai-streaming-cursor" />
                </div>
              </details>
            )}

            {streamingText && (
              <div className="ai-markdown-body streaming">
                <div dangerouslySetInnerHTML={{ __html: renderMarkdown(normalizeReportMarkdown(closeStreamingInlineMd(streamingText))) }} />
                <span className="ai-streaming-cursor" />
              </div>
            )}
          </div>
        </div>
      )}

      <div ref={scrollEndRef} />
      </div>

      {/* 专属海报弹窗 */}
      <AiPosterModal
        isOpen={Boolean(posterData)}
        onClose={() => setPosterData(null)}
        chartName={chartName}
        zodiacText={chartDate}
        messageContent={posterData?.content || ""}
        userPrompt={posterData?.prompt}
      />
    </div>
    {showJumpToLatest && <ShadcnButton unstyled type="button" className="ai-jump-latest" aria-label="跳到最新消息" onClick={jumpToLatest}>
      <ArrowDown size={18} aria-hidden="true" />
    </ShadcnButton>}
    </div>
  );
}
