import { useMemo, useState, type ReactNode } from "react";
import { ChevronDown, History, MessageCirclePlus, Settings2, Sparkles, SlidersHorizontal, User, Users, X, Maximize2, ArrowLeft } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  getStoredProfiles,
  isSampleProfile,
  type UserProfile,
} from "../../profile/profileManager";
import { DEFAULT_TECHNIQUE_KEYS } from "../../aiTechniqueContext";
import type { AgentTechniquePolicy } from "../agent/types";
import { WENCE_CHART_PRESETS } from "../wenceTechniquePresets";
import styles from "./agent-hub.module.css";
import "./agent-technique-dialog.css";

const CORE_POLICY_TECHNIQUES: readonly { key: string; label: string }[] = [
  { key: "natal", label: "西洋占星" },
  { key: "bazi", label: "四柱八字" },
  { key: "ziwei", label: "紫微斗数" },
  { key: "qizheng", label: "七政四余" },
  { key: "vedic", label: "印度占星" },
  { key: "dayun", label: "大运流年" },
  { key: "sihua", label: "生年四化" },
  { key: "aspects", label: "相位格局" },
  { key: "qimen", label: "奇门遁甲" },
  { key: "liuyao", label: "周易六爻" },
  { key: "liureng", label: "大六壬" },
  { key: "huangli", label: "黄历择吉" },
  { key: "relative", label: "双人合盘" },
];

export interface AgentContextBarProps {
  modelSelector?: ReactNode;
  selfProfile: UserProfile | null;
  partnerProfile: UserProfile | null;
  techniquePolicy: AgentTechniquePolicy;
  activeTechniqueCount: number;
  hasTurns: boolean;
  busy: boolean;
  embedded?: boolean;
  onSelectSelfProfile: (profile: UserProfile) => void;
  onSelectPartnerProfile: (profile: UserProfile | null) => void;
  onChangeTechniquePolicy: (policy: AgentTechniquePolicy) => void;
  onOpenProfileModal: () => void;
  onOpenHistory: () => void;
  onNewChat: () => void;
  onOpenSettings: () => void;
  onOpenMoreTechniques?: () => void;
  onOpenFullScreen?: () => void;
  onExit?: () => void;
}

export function AgentContextBar({
  modelSelector,
  selfProfile,
  partnerProfile,
  techniquePolicy,
  activeTechniqueCount,
  hasTurns,
  busy,
  embedded = false,
  onSelectSelfProfile,
  onSelectPartnerProfile,
  onChangeTechniquePolicy,
  onOpenProfileModal,
  onOpenHistory,
  onNewChat,
  onOpenSettings,
  onOpenMoreTechniques,
  onOpenFullScreen,
  onExit,
}: AgentContextBarProps) {
  const [subjectOpen, setSubjectOpen] = useState(false);
  const [partnerOpen, setPartnerOpen] = useState(false);
  const [strategyOpen, setStrategyOpen] = useState(false);

  const profiles = useMemo(() => getStoredProfiles(), [subjectOpen, partnerOpen]);
  const isSample = isSampleProfile(selfProfile);
  const partnerCandidates = useMemo(
    () => profiles.filter((p) => !selfProfile || p.id !== selfProfile.id),
    [profiles, selfProfile],
  );

  const toggleCustomTechnique = (key: string, checked: boolean) => {
    const base = techniquePolicy.mode === "custom" ? techniquePolicy.customKeys : [...DEFAULT_TECHNIQUE_KEYS];
    const nextKeys = checked
      ? [...new Set([...base, key])]
      : base.filter((item) => item !== key);
    onChangeTechniquePolicy({
      mode: nextKeys.length > 0 ? "custom" : "auto",
      customKeys: nextKeys,
    });
  };

  const strategyLabel =
    techniquePolicy.mode === "custom" && techniquePolicy.customKeys.length > 0
      ? `固定 ${techniquePolicy.customKeys.length} 项`
      : activeTechniqueCount > 0
        ? `自动合参 · ${activeTechniqueCount} 项`
        : "自动合参";
  const strategyCompactLabel =
    techniquePolicy.mode === "custom" && techniquePolicy.customKeys.length > 0
      ? `固定 ${techniquePolicy.customKeys.length}`
      : activeTechniqueCount > 0
        ? `合参 ${activeTechniqueCount}`
        : "合参";

  return (
    <header className={styles.contextBar} data-agent-context-bar="1" aria-label="灵枢上下文与工具栏">
      <div className={styles.contextGroup}>
        {onExit && !embedded && (
          <Button type="button" variant="ghost" size="icon-sm" aria-label="返回" onClick={onExit}>
            <ArrowLeft className="size-4" aria-hidden="true" />
          </Button>
        )}

        {modelSelector}

        {modelSelector && <span className={styles.headerDivider} aria-hidden="true" />}

        {/* 命主上下文触发器（无边框轻触发） */}
        <Popover open={subjectOpen} onOpenChange={setSubjectOpen}>
          <PopoverTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="xs"
                motionPreset="none"
                className={styles.subjectPill}
                aria-label="切换或编辑命主档案"
              />
            }
          >
            <User className="size-3.5 shrink-0 text-xy-text-muted" aria-hidden="true" />
            <span className="truncate font-medium">
              {selfProfile ? selfProfile.name || "未命名档案" : "未选命主"}
            </span>
            {isSample ? (
              <span className={styles.sampleTag}>示例</span>
            ) : selfProfile ? (
              <span className={`${styles.profileMetaDetail} text-xy-text-muted`}>
                {selfProfile.date}
              </span>
            ) : null}
            <ChevronDown className="size-3 shrink-0 text-xy-text-muted" aria-hidden="true" />
          </PopoverTrigger>
          <PopoverContent align="start" side="bottom" sideOffset={6} collisionPadding={12} className="w-72 max-w-[calc(100vw-24px)] p-2.5">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs font-semibold text-xy-text">当前命主档案</span>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => {
                  setSubjectOpen(false);
                  onOpenProfileModal();
                }}
              >
                编辑 / 新建生辰
              </Button>
            </div>
            <div className="flex max-h-52 flex-col gap-1 overflow-y-auto">
              {profiles.map((p) => {
                const active = selfProfile?.id === p.id;
                return (
                  <Button
                    key={p.id}
                    type="button"
                    variant={active ? "secondary" : "ghost"}
                    size="sm"
                    className="h-auto min-h-9 justify-between px-2.5 py-1.5 text-left"
                    onClick={() => {
                      onSelectSelfProfile(p);
                      setSubjectOpen(false);
                    }}
                  >
                    <span className="min-w-0 truncate">
                      {p.name}
                      {isSampleProfile(p) ? "（示例）" : ""}
                    </span>
                    <span className="shrink-0 text-[11px] text-xy-text-muted">
                      {p.date}
                    </span>
                  </Button>
                );
              })}
            </div>
          </PopoverContent>
        </Popover>

        {/* + 合盘对象 */}
        <Popover open={partnerOpen} onOpenChange={setPartnerOpen}>
          <PopoverTrigger
            render={
              <Button
                type="button"
                variant={partnerProfile ? "secondary" : "ghost"}
                size="xs"
                motionPreset="none"
                className={`${styles.headerGhostTrigger} max-sm:hidden`}
                aria-label="选择合盘对象"
              />
            }
          >
            <Users className="size-3.5 shrink-0" aria-hidden="true" />
            {partnerProfile ? (
              <span className={styles.partnerLabel}>合盘：{partnerProfile.name}</span>
            ) : (
              <span className={styles.partnerFull}>合盘</span>
            )}
          </PopoverTrigger>
          <PopoverContent align="start" side="bottom" sideOffset={6} collisionPadding={12} className="w-64 max-w-[calc(100vw-24px)] p-2.5">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs font-semibold text-xy-text">选择合盘对象</span>
              {partnerProfile && (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => {
                    onSelectPartnerProfile(null);
                    setPartnerOpen(false);
                  }}
                >
                  <X className="size-3" aria-hidden="true" />
                  取消合盘
                </Button>
              )}
            </div>
            <div className="flex max-h-52 flex-col gap-1 overflow-y-auto">
              {partnerCandidates.map((p) => (
                <Button
                  key={p.id}
                  type="button"
                  variant={partnerProfile?.id === p.id ? "secondary" : "ghost"}
                  size="sm"
                  className="justify-between px-2.5"
                  onClick={() => {
                    onSelectPartnerProfile(p);
                    setPartnerOpen(false);
                  }}
                >
                  <span className="truncate">{p.name}</span>
                  <span className="text-[11px] text-xy-text-muted">{p.date}</span>
                </Button>
              ))}
            </div>
          </PopoverContent>
        </Popover>

        {/* 智能术数策略 */}
        <Popover open={strategyOpen} onOpenChange={setStrategyOpen}>
          <PopoverTrigger
            render={
              <Button
                type="button"
                variant={techniquePolicy.mode === "custom" ? "secondary" : "ghost"}
                size="xs"
                motionPreset="none"
                className={`${styles.headerGhostTrigger} max-sm:hidden`}
                aria-label={`术数合参策略：${strategyLabel}`}
              />
            }
          >
            <Sparkles className="size-3.5 shrink-0" aria-hidden="true" />
            <span className={styles.strategyFull}>{strategyLabel}</span>
            <span className={styles.strategyShort} aria-hidden="true">{strategyCompactLabel}</span>
          </PopoverTrigger>
          <PopoverContent align="start" side="bottom" sideOffset={6} collisionPadding={12} className="xy-tech-pop w-[308px] max-w-[calc(100vw-24px)] p-3">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-xy-text">术数合参策略</span>
              <Badge variant={techniquePolicy.mode === "auto" ? "default" : "outline"} size="xs">
                {techniquePolicy.mode === "auto" ? "智能自动" : "手动固定"}
              </Badge>
            </div>
            <p className="mb-2.5 text-xs leading-relaxed text-xy-text-secondary">
              默认合参占星、八字、紫微斗数、七政四余与印度占星，并按问题动态补充；也可一键套用场景或手动固定。
            </p>
            <div className="mb-2.5 flex gap-1.5">
              <Button
                type="button"
                variant={techniquePolicy.mode === "auto" ? "default" : "outline"}
                size="xs"
                className="flex-1"
                onClick={() => onChangeTechniquePolicy({ mode: "auto", customKeys: [] })}
              >
                自动合参（推荐）
              </Button>
              <Button
                type="button"
                variant={techniquePolicy.mode === "custom" ? "default" : "outline"}
                size="xs"
                className="flex-1"
                onClick={() =>
                  onChangeTechniquePolicy({
                    mode: "custom",
                    customKeys: techniquePolicy.customKeys.length ? techniquePolicy.customKeys : [...DEFAULT_TECHNIQUE_KEYS],
                  })
                }
              >
                <SlidersHorizontal className="size-3" aria-hidden="true" />
                固定技法
              </Button>
            </div>
            <div className="xy-tech-dlg-rail mb-2" aria-label="快捷场景预设">
              {WENCE_CHART_PRESETS.slice(0, 4).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className="xy-tech-dlg-preset min-h-[26px] px-2.5 text-[11px]"
                  title={preset.description}
                  onClick={() =>
                    onChangeTechniquePolicy({ mode: "custom", customKeys: [...preset.keys] })
                  }
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <div className="xy-tech-pop-grid border-t border-xy-hairline pt-2">
              {CORE_POLICY_TECHNIQUES.map((tech) => {
                const checked =
                  techniquePolicy.mode === "custom"
                    ? techniquePolicy.customKeys.includes(tech.key)
                    : DEFAULT_TECHNIQUE_KEYS.includes(tech.key);
                return (
                  <label
                    key={tech.key}
                    className={`xy-tech-pop-item${checked ? " is-checked" : ""}`}
                  >
                    <Checkbox
                      checked={checked}
                      onCheckedChange={(val) => toggleCustomTechnique(tech.key, Boolean(val))}
                    />
                    <span className="truncate">{tech.label}</span>
                  </label>
                );
              })}
            </div>
            {onOpenMoreTechniques && (
              <div className="mt-2.5 border-t border-xy-hairline pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  className="w-full"
                  onClick={() => {
                    setStrategyOpen(false);
                    onOpenMoreTechniques();
                  }}
                >
                  更多技法与任务设置
                </Button>
              </div>
            )}
          </PopoverContent>
        </Popover>
      </div>

      <div className={styles.contextActions}>
        {hasTurns && (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            motionPreset="none"
            className={styles.headerIconBtn}
            aria-label="新对话"
            title="开启新对话"
            disabled={busy}
            onClick={onNewChat}
          >
            <MessageCirclePlus className="size-4" aria-hidden="true" />
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          motionPreset="none"
          className={styles.headerIconBtn}
          aria-label="历史卷宗"
          title="搜索历史对话"
          onClick={onOpenHistory}
        >
          <History className="size-4" aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          motionPreset="none"
          className={styles.headerIconBtn}
          aria-label="模型与设置"
          title="模型与设置"
          onClick={onOpenSettings}
        >
          <Settings2 className="size-4" aria-hidden="true" />
        </Button>
        {embedded && hasTurns && onOpenFullScreen && (
          <Button
            type="button"
            variant="outline"
            size="xs"
            className={`${styles.fullScreenAskBtn} max-lg:hidden [.xy-obs-shell.is-oracle-focused_&]:hidden`}
            aria-label="全屏问策"
            title="切换到全屏灵枢问策工作台"
            onClick={onOpenFullScreen}
          >
            <Maximize2 className="size-3" aria-hidden="true" />
            <span>全屏问策</span>
          </Button>
        )}
      </div>
    </header>
  );
}
