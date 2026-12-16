import { createContext, useContext, useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { cn } from "../../design/cn";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { useDualPersonaFrameContext } from "./DualPersonaStudioFrame";
import { useIsEmbeddedPreview } from "./WorkbenchChromeContext";
import "./technique-quick-functions.css";

type WorkspaceActions = {
  kind: string;
  onSave?: () => void;
  onLoad?: () => void;
  onOpenAi?: () => void;
  calculating?: boolean;
};

const WorkspaceActionsContext = createContext<WorkspaceActions | null>(null);

/** Keep navigation and archive actions scoped to the displayed result. */
export function TechniqueQuickFunctionsProvider({ children, ...actions }: WorkspaceActions & { children: ReactNode }) {
  return <WorkspaceActionsContext.Provider value={actions}>{children}</WorkspaceActionsContext.Provider>;
}

export type TechniqueQuickAction = {
  id?: string;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
  dialog?: boolean;
  expanded?: boolean;
  desktopOnly?: boolean;
  mobileOnly?: boolean;
};

export type TechniqueQuickFunctionsVariant = "standalone" | "inline";

/** Shared quick-function strip supporting standalone pill row and borderless inline command-bar mode. */
export function TechniqueQuickFunctionsBar({
  label,
  actions,
  variant = "standalone",
  className = "",
  buttonClassName = "",
}: {
  label: string;
  actions: TechniqueQuickAction[];
  variant?: TechniqueQuickFunctionsVariant;
  className?: string;
  buttonClassName?: string;
}) {
  const phone = useMediaQuery(RESPONSIVE_QUERIES.workbenchPhone);
  const visibleActions = actions.filter((action) => (phone ? !action.desktopOnly : !action.mobileOnly));
  if (visibleActions.length === 0) return null;
  return (
    <div
      className={cn("technique-quick-functions", variant === "inline" && "is-inline", className)}
      role="group"
      aria-label={`${label}快捷功能`}
    >
      {visibleActions.map((action) => (
        <Button
          key={action.id ?? action.label}
          type="button"
          variant="ghost"
          size="sm"
          className={cn("technique-quick-function", buttonClassName)}
          data-quick-action={action.id}
          disabled={action.disabled}
          onClick={action.onClick}
          aria-pressed={action.active}
          aria-haspopup={action.dialog ? "dialog" : undefined}
          aria-expanded={action.expanded}
        >
          {action.label}
        </Button>
      ))}
    </div>
  );
}

/** The owning board supplies its real handlers and current result readiness. */
export function TechniqueQuickFunctions({
  kind,
  label,
  actions = [],
  save = false,
  hasResult = true,
  onSave,
  ai = true,
  variant = "standalone",
  className = "",
}: {
  kind: string | readonly string[];
  label: string;
  actions?: TechniqueQuickAction[];
  save?: boolean;
  hasResult?: boolean;
  onSave?: () => void;
  ai?: boolean;
  variant?: TechniqueQuickFunctionsVariant;
  className?: string;
}) {
  const workspace = useContext(WorkspaceActionsContext);
  const dualFrame = useDualPersonaFrameContext();
  const isEmbeddedPreview = useIsEmbeddedPreview();
  const regId = useId();
  // Embedded boards (择日、三式合一等) keep their enclosing workspace's actions.
  const matched = Boolean(workspace && (Array.isArray(kind) ? kind.includes(workspace.kind) : kind === workspace.kind));
  const saveAction = onSave ?? workspace?.onSave;
  const items: TechniqueQuickAction[] = matched ? [...actions] : [];
  if (matched && workspace) {
    if (save) {
      items.push(
        { label: "保存", disabled: !hasResult || workspace.calculating || !saveAction, onClick: () => saveAction?.() },
        { label: "载入", disabled: !workspace.onLoad, onClick: () => workspace.onLoad?.() },
      );
    }
    if (ai && !isEmbeddedPreview && items.length > 0) {
      items.push({ id: "__quick_ai", label: "AI助手", disabled: !workspace.onOpenAi, onClick: () => workspace.onOpenAi?.() });
    }
  }

  const specRef = useRef({ label, items, className });
  specRef.current = { label, items, className };
  const sig = matched
    ? `${label}|${className}|${items.map((a) => `${a.id ?? ""}:${a.label}:${Number(!!a.disabled)}:${Number(!!a.active)}:${Number(!!a.expanded)}:${Number(!!a.desktopOnly)}:${Number(!!a.mobileOnly)}`).join(",")}`
    : "";

  useLayoutEffect(() => {
    if (!dualFrame) return;
    if (!matched) {
      dualFrame.registerQuickFunctions(regId, null);
      return;
    }
    const cur = specRef.current;
    dualFrame.registerQuickFunctions(regId, {
      label: cur.label,
      className: cur.className,
      actions: cur.items.map((item, idx) => ({
        ...item,
        onClick: () => specRef.current.items[idx]?.onClick(),
      })),
    });
  }, [dualFrame, regId, matched, sig]);

  useLayoutEffect(() => {
    if (!dualFrame) return;
    return () => dualFrame.registerQuickFunctions(regId, null);
  }, [dualFrame, regId]);

  if (!matched) return null;
  if (dualFrame) return null;
  return <TechniqueQuickFunctionsBar label={label} actions={items} variant={variant} className={className} />;
}
