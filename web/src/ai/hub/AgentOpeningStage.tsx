import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Briefcase,
  CalendarCheck2,
  CalendarRange,
  Compass,
  Heart,
  MoreHorizontal,
  Sparkles,
  UserRoundPen,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  streamChatCompletion,
  type AiMode,
  type CustomApiConfig,
} from "../../aiModelService";
import { isSampleProfile, type UserProfile } from "../../profile/profileManager";
import { openingExampleMessages, parseOpeningExamples, type OpeningSource } from "../aiOpeningPrompts";
import { DailyRhythmCard } from "../companion/DailyRhythmCard";
import { InlineQuickBirthCard } from "./InlineQuickBirthCard";
import styles from "./agent-hub.module.css";

interface QuickTopicChip {
  id: string;
  label: string;
  prompt: string;
  icon: typeof Compass;
}

const MORE_TOPIC_CHIPS: readonly QuickTopicChip[] = [
  {
    id: "career",
    label: "事业财运",
    prompt: "从八字与紫微看，我适合跳槽还是深耕现状？正财偏财哪个更强？",
    icon: Briefcase,
  },
  {
    id: "relationship",
    label: "感情合盘",
    prompt: "帮我分析感情与婚姻走势，以及相处中最需留意的磨合点",
    icon: Heart,
  },
  {
    id: "divination",
    label: "即时起课",
    prompt: "起一卦问问近期正在推进的一件事能不能顺利成事？",
    icon: Sparkles,
  },
  {
    id: "election",
    label: "择吉日课",
    prompt: "下周或未来两周哪天适合签约、搬家或开启重要计划？",
    icon: CalendarCheck2,
  },
];

type OpeningDrawerPanel = "birth" | "rhythm" | "more" | null;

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
  onOpenProfileModal?: () => void;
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
  onOpenProfileModal,
}: AgentOpeningStageProps) {
  const hasRealSelf = Boolean(selfProfile && selfProfile.date && selfProfile.time && !isSampleProfile(selfProfile));
  const [openPanel, setOpenPanel] = useState<OpeningDrawerPanel>(null);
  const [aiExamples, setAiExamples] = useState<string[]>([]);
  const [loadingExamples, setLoadingExamples] = useState(false);
  const exampleAbortRef = useRef<AbortController | null>(null);
  const exampleEpochRef = useRef(0);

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
      setOpenPanel(null);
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

  const cleanSelfName = (selfProfile?.name || "").trim();
  const isGenericSelfName =
    !cleanSelfName || ["我", "本人", "我的命盘", "我的本命盘"].includes(cleanSelfName);

  const heading =
    hasRealSelf && !isGenericSelfName
      ? `${cleanSelfName}，想聊点什么？`
      : `${timeGreeting}，想聊点什么？`;

  const togglePanel = (panel: Exclude<OpeningDrawerPanel, null>) => {
    setOpenPanel((curr) => (curr === panel ? null : panel));
  };

  const extraTopics = hasRealSelf
    ? MORE_TOPIC_CHIPS.filter((t) => t.id !== "relationship")
    : MORE_TOPIC_CHIPS;

  return (
    <section className={styles.openingStage} aria-label="灵枢智能体开场引导">
      <div className={styles.openingHeader}>
        <h1 className={styles.openingTitle}>{heading}</h1>
        {partnerProfile ? (
          <p className={styles.openingPartnerHint}>
            已绑定合盘对象「{partnerProfile.name}」
          </p>
        ) : null}
      </div>

      {composerSlot ? <div className={styles.openingComposerHost}>{composerSlot}</div> : null}

      <div
        className={styles.openingPillStrip}
        role="group"
        aria-label="快捷问策入口"
        data-prevent-edge-drawer="true"
      >
        {!hasRealSelf ? (
          <Button
            unstyled
            type="button"
            className={`${styles.openingPill}${openPanel === "birth" ? ` ${styles.openingPillActive}` : ""}`}
            aria-expanded={openPanel === "birth"}
            onClick={() => togglePanel("birth")}
          >
            <UserRoundPen className={`${styles.openingPillIcon} ${styles.pillToneAccent}`} aria-hidden="true" />
            <span>填写生辰</span>
          </Button>
        ) : (
          <Button
            unstyled
            type="button"
            className={styles.openingPill}
            onClick={() => onSelectPrompt("帮我分析感情与婚姻走势，以及相处中最需留意的磨合点")}
          >
            <Heart className={`${styles.openingPillIcon} ${styles.pillToneWarm}`} aria-hidden="true" />
            <span>感情合盘</span>
          </Button>
        )}

        <Button
          unstyled
          type="button"
          className={`${styles.openingPill}${openPanel === "rhythm" ? ` ${styles.openingPillActive}` : ""}`}
          aria-expanded={openPanel === "rhythm"}
          onClick={() => togglePanel("rhythm")}
        >
          <Sparkles className={`${styles.openingPillIcon} ${styles.pillToneAccent}`} aria-hidden="true" />
          <span>今日一签</span>
        </Button>

        <Button
          unstyled
          type="button"
          className={styles.openingPill}
          onClick={() => onSelectPrompt("帮我全面看看性格天赋、事业方向与感情格局")}
        >
          <Compass className={`${styles.openingPillIcon} ${styles.pillToneCool}`} aria-hidden="true" />
          <span>看本命底色</span>
        </Button>

        <Button
          unstyled
          type="button"
          className={styles.openingPill}
          onClick={() => onSelectPrompt("我今年下半年运势如何？什么时候会出现关键转机？")}
        >
          <CalendarRange className={`${styles.openingPillIcon} ${styles.pillToneSage}`} aria-hidden="true" />
          <span>今年流年</span>
        </Button>

        <Button
          unstyled
          type="button"
          className={`${styles.openingPill}${openPanel === "more" ? ` ${styles.openingPillActive}` : ""}`}
          aria-expanded={openPanel === "more"}
          onClick={() => togglePanel("more")}
        >
          <MoreHorizontal className={styles.openingPillIcon} aria-hidden="true" />
          <span>更多</span>
        </Button>
      </div>

      {openPanel === "birth" ? (
        <div className={styles.openingRevealSlot}>
          <div className={styles.openingRevealClose}>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              motionPreset="none"
              aria-label="收起填写生辰"
              onClick={() => setOpenPanel(null)}
            >
              <X className="size-3.5" aria-hidden="true" />
            </Button>
          </div>
          <InlineQuickBirthCard
            selfProfile={selfProfile}
            onOpenFullProfile={onOpenProfileModal}
            onSelectPrompt={onSelectPrompt}
          />
        </div>
      ) : null}

      {openPanel === "rhythm" ? (
        <div className={styles.openingRevealSlot}>
          <div className={styles.openingRevealClose}>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              motionPreset="none"
              aria-label="收起今日一签"
              onClick={() => setOpenPanel(null)}
            >
              <X className="size-3.5" aria-hidden="true" />
            </Button>
          </div>
          <DailyRhythmCard selfProfile={selfProfile} onSelectPrompt={onSelectPrompt} />
        </div>
      ) : null}

      {openPanel === "more" ? (
        <div className={styles.openingMoreTray} role="region" aria-label="更多问策方向">
          <div className={styles.openingPillStrip}>
            {extraTopics.map((item) => {
              const TopicIcon = item.icon;
              return (
                <Button
                  key={item.id}
                  unstyled
                  type="button"
                  className={styles.openingPill}
                  onClick={() => onSelectPrompt(item.prompt)}
                >
                  <TopicIcon className={styles.openingPillIcon} aria-hidden="true" />
                  <span>{item.label}</span>
                </Button>
              );
            })}
            <Button
              unstyled
              type="button"
              className={styles.openingPill}
              onClick={() => onSelectPrompt("先帮我说明问策的用法")}
            >
              <span>问策用法</span>
            </Button>
            {!noModelPreview && !isGuestTrial ? (
              <>
                <Button
                  unstyled
                  type="button"
                  className={styles.openingPill}
                  disabled={loadingExamples}
                  onClick={() => void handleGenerateExamples()}
                >
                  <Sparkles className={`${styles.openingPillIcon} ${styles.pillToneAccent}`} aria-hidden="true" />
                  <span>{loadingExamples ? "正在生成 AI 例题…" : "启用 AI 例题"}</span>
                </Button>
                {aiExamples.length > 0 ? (
                  <Button
                    unstyled
                    type="button"
                    className={styles.openingPill}
                    onClick={() => setAiExamples([])}
                  >
                    <span>关闭 AI 例题</span>
                  </Button>
                ) : null}
              </>
            ) : null}
          </div>

          {!noModelPreview && !isGuestTrial && aiExamples.length > 0 ? (
            <section className={styles.openingPillStrip} aria-label="提问建议">
              {aiExamples.map((example) => (
                <Button
                  key={example}
                  unstyled
                  type="button"
                  className={styles.openingPill}
                  onClick={() => onSelectPrompt(example)}
                >
                  <span>{example}</span>
                </Button>
              ))}
            </section>
          ) : null}
        </div>
      ) : null}

      {noModelPreview ? (
        <div className={styles.openingQuietNotice} role="status">
          <span>
            当前为无模型推演预览模式{offlineReason ? `（${offlineReason}）` : ""}，提问仍会实算真盘
          </span>
          {onOpenSettings ? (
            <Button
              unstyled
              type="button"
              className={styles.openingQuietLink}
              onClick={onOpenSettings}
            >
              连接模型
            </Button>
          ) : null}
          <Button
            unstyled
            type="button"
            className={styles.openingQuietLink}
            onClick={() => onSelectPrompt("先帮我说明问策的用法")}
          >
            先帮我说明问策的用法
          </Button>
        </div>
      ) : null}
    </section>
  );
}
