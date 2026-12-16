import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Solar } from "lunar-javascript";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  streamChatCompletion,
  type AiMode,
  type CustomApiConfig,
} from "../../aiModelService";
import { readEffectiveSolarTerm, readSolarTermPref } from "../../design/solarTerms";
import { isSampleProfile, type UserProfile } from "../../profile/profileManager";
import { openingExampleMessages, parseOpeningExamples, type OpeningSource } from "../aiOpeningPrompts";
import { DailyBriefingBar } from "../companion/DailyBriefingBar";
import styles from "./agent-hub.module.css";

interface QuickServiceItem {
  id: string;
  question: string;
  title: string;
  prompt: string;
}

const MULTIDIM_SERVICE_ITEMS: readonly QuickServiceItem[] = [
  {
    id: "comprehensive",
    question: "聊聊我的性格底色、天赋优势和盲区",
    title: "全景命盘",
    prompt: "帮我全面看看性格天赋、事业方向与感情格局",
  },
  {
    id: "annual",
    question: "今年整体节奏怎样，哪些节点值得留意？",
    title: "流年运势",
    prompt: "我今年下半年运势如何？什么时候会出现关键转机？",
  },
  {
    id: "career",
    question: "现阶段适合稳守深耕，还是看新机会？",
    title: "事业财运",
    prompt: "从八字与紫微看，我适合跳槽还是深耕现状？正财偏财哪个更强？",
  },
  {
    id: "relationship",
    question: "我在感情里最看重什么，相处怎么磨合？",
    title: "感情合盘",
    prompt: "帮我分析感情与婚姻走势，以及相处中最需留意的磨合点",
  },
  {
    id: "divination",
    question: "眼前有件小事拿不准，帮我起一卦理思路",
    title: "即时起课",
    prompt: "起一卦问问近期正在推进的一件事能不能顺利成事？",
  },
  {
    id: "election",
    question: "未来两周哪几天适合签约、搬家或启程？",
    title: "择吉日课",
    prompt: "下周或未来两周哪天适合签约、搬家或开启重要计划？",
  },
];

export interface AgentOpeningStageProps {
  selfProfile: UserProfile | null;
  partnerProfile: UserProfile | null;
  noModelPreview?: boolean;
  offlineReason?: string;
  isGuestTrial?: boolean;
  aiMode?: AiMode;
  activeModelId?: string;
  serverModel?: string;
  customConfig?: CustomApiConfig;
  turnCount?: number;
  busy?: boolean;
  composerSlot?: ReactNode;
  onSelectPrompt: (prompt: string) => void;
  onOpenSettings?: () => void;
}

export function AgentOpeningStage({
  selfProfile,
  partnerProfile,
  noModelPreview = false,
  offlineReason = "",
  isGuestTrial = false,
  aiMode = "server",
  activeModelId = "",
  serverModel = "",
  customConfig,
  turnCount = 0,
  busy = false,
  composerSlot,
  onSelectPrompt,
  onOpenSettings,
}: AgentOpeningStageProps) {
  const hasRealSelf = Boolean(selfProfile && selfProfile.date && selfProfile.time && !isSampleProfile(selfProfile));
  const [aiExamples, setAiExamples] = useState<string[]>([]);
  const [loadingExamples, setLoadingExamples] = useState(false);
  const exampleAbortRef = useRef<AbortController | null>(null);
  const exampleEpochRef = useRef(0);

  const seasonalTag = useMemo(() => {
    const now = new Date();
    const term = readEffectiveSolarTerm(now, readSolarTermPref());
    let lunarDay = "";
    try {
      const lunar = Solar.fromYmd(now.getFullYear(), now.getMonth() + 1, now.getDate()).getLunar();
      lunarDay = `${lunar.getMonthInChinese()}月${lunar.getDayInChinese()}`;
    } catch {
      /* fallback */
    }
    return [term.current.name, lunarDay].filter(Boolean).join(" · ");
  }, []);

  const abortExamples = () => {
    exampleEpochRef.current += 1;
    exampleAbortRef.current?.abort();
    exampleAbortRef.current = null;
    setLoadingExamples(false);
  };

  useEffect(() => {
    abortExamples();
    setAiExamples([]);
  }, [aiMode, activeModelId, serverModel, selfProfile?.id, selfProfile?.date]);

  useEffect(() => {
    if (turnCount > 0 || busy) {
      abortExamples();
      setAiExamples([]);
    }
  }, [busy, turnCount]);

  useEffect(() => () => abortExamples(), []);

  const handleGenerateExamples = async () => {
    abortExamples();
    const ticket = ++exampleEpochRef.current;
    const controller = new AbortController();
    exampleAbortRef.current = controller;
    setLoadingExamples(true);
    const source: OpeningSource = hasRealSelf ? "chart" : "general";
    try {
      const raw = await streamChatCompletion({
        mode: aiMode === "custom" ? "custom" : "server",
        serverModel: aiMode === "server" ? serverModel || undefined : undefined,
        customConfig: aiMode === "custom" ? customConfig : undefined,
        task: "utility",
        messages: openingExampleMessages(source),
        signal: controller.signal,
        onChunk: () => {},
      });
      if (ticket !== exampleEpochRef.current || controller.signal.aborted) return;
      const parsed = parseOpeningExamples(raw);
      if (parsed.length) setAiExamples(parsed);
    } catch {
      /* ignore aborted or failed example generation */
    } finally {
      if (ticket === exampleEpochRef.current) {
        exampleAbortRef.current = null;
        setLoadingExamples(false);
      }
    }
  };

  const timeGreeting = (() => {
    const h = new Date().getHours();
    if (h < 6) return "夜深了";
    if (h < 11) return "早安";
    if (h < 14) return "午安";
    if (h < 18) return "下午好";
    return "晚上好";
  })();

  const heading = hasRealSelf
    ? `${selfProfile?.name || timeGreeting}，最近有什么想聊聊的事？`
    : `${timeGreeting}，最近有什么想聊聊的事？`;

  const subtitle = partnerProfile
    ? `已绑定合盘对象「${partnerProfile.name}」，直接聊单人或双人相处都可以。`
    : "直接用日常的话提问，我会结合盘面用大白话为你讲清。";

  return (
    <section className={styles.openingStage} aria-label="灵枢智能体开场引导">
      <div className={styles.openingHeader}>
        <span className={styles.openingEyebrow}>{seasonalTag || "静水书房"}</span>
        <h1 className={styles.openingTitle}>{heading}</h1>
        <p className={styles.openingSubtitle}>{subtitle}</p>
      </div>

      {composerSlot ? <div className={styles.openingComposerHost}>{composerSlot}</div> : null}

      {noModelPreview && (
        <div className={styles.openingNotice} role="status">
          <span>
            当前为无模型推演预览模式{offlineReason ? `（${offlineReason}）` : ""}：提问仍会实算真盘、生成结构化摘要与后续问题。
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="xs"
              motionPreset="none"
              onClick={() => onSelectPrompt("先帮我说明问策的用法")}
            >
              先帮我说明问策的用法
            </Button>
            {onOpenSettings && (
              <Button type="button" variant="outline" size="xs" motionPreset="none" onClick={onOpenSettings}>
                连接模型
              </Button>
            )}
          </div>
        </div>
      )}

      <div className={styles.openingSectionHead}>
        <span className={styles.openingSectionLabel}>也可以从这些话题开始</span>
        <div className={styles.openingAuxBar}>
          {!noModelPreview && !isGuestTrial && (
            <>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                motionPreset="none"
                disabled={loadingExamples}
                onClick={() => void handleGenerateExamples()}
              >
                <Sparkles className="size-3.5" aria-hidden="true" />
                <span>{loadingExamples ? "正在生成 AI 例题…" : "启用 AI 例题"}</span>
              </Button>
              {aiExamples.length > 0 && (
                <Button type="button" variant="ghost" size="xs" motionPreset="none" onClick={() => setAiExamples([])}>
                  关闭 AI 例题
                </Button>
              )}
            </>
          )}
          {!noModelPreview && isGuestTrial && (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              motionPreset="none"
              onClick={() => onSelectPrompt("先帮我说明问策的用法")}
            >
              先帮我说明问策的用法
            </Button>
          )}
        </div>
      </div>

      {!noModelPreview && !isGuestTrial && aiExamples.length > 0 && (
        <section className="flex flex-wrap gap-1.5" aria-label="提问建议">
          {aiExamples.map((example) => (
            <Button
              key={example}
              type="button"
              variant="outline"
              size="xs"
              motionPreset="none"
              onClick={() => onSelectPrompt(example)}
            >
              {example}
            </Button>
          ))}
        </section>
      )}

      <div className={styles.openingList} role="group" aria-label="六大多维命理服务入口">
        {MULTIDIM_SERVICE_ITEMS.map((item) => (
          <Button
            key={item.id}
            unstyled
            type="button"
            className={styles.openingRow}
            onClick={() => onSelectPrompt(item.prompt)}
          >
            <span className={styles.openingRowQuestion}>{item.question}</span>
            <span className={styles.openingRowTag}>
              <span>{item.title}</span>
              <span aria-hidden="true">→</span>
            </span>
          </Button>
        ))}
      </div>

      <div className={styles.openingBriefingDock}>
        <DailyBriefingBar selfProfile={selfProfile} onSelectPrompt={onSelectPrompt} />
      </div>
    </section>
  );
}
