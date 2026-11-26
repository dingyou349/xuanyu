import { createContext, useContext, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import "./TechniqueQuickFunctions.css";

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
};

/** Astrology and the other techniques share the same markup and presentation. */
export function TechniqueQuickFunctionsBar({ label, actions, className = "", buttonClassName = "" }: {
  label: string;
  actions: TechniqueQuickAction[];
  className?: string;
  buttonClassName?: string;
}) {
  const phone = useMediaQuery(RESPONSIVE_QUERIES.workbenchPhone);
  const visibleActions = phone ? actions.filter(action => !action.desktopOnly) : actions;
  if (visibleActions.length < 2) return null;
  return <div className={`technique-quick-functions ${className}`.trim()} role="group" aria-label={`${label}快捷功能`}>
    {visibleActions.map(action => <Button key={action.id ?? action.label} type="button" variant="ghost" size="sm"
      className={`technique-quick-function ${buttonClassName}`.trim()} disabled={action.disabled} onClick={action.onClick}
      aria-pressed={action.active} aria-haspopup={action.dialog ? "dialog" : undefined}
      aria-expanded={action.expanded}>{action.label}</Button>)}
  </div>;
}

/** The owning board supplies its real handlers and current result readiness. */
export function TechniqueQuickFunctions({ kind, label, actions = [], save = false, hasResult = true, onSave, ai = true }: {
  kind: string | readonly string[];
  label: string;
  actions?: TechniqueQuickAction[];
  save?: boolean;
  hasResult?: boolean;
  onSave?: () => void;
  ai?: boolean;
}) {
  const workspace = useContext(WorkspaceActionsContext);
  // Embedded boards (择日、三式合一等) keep their enclosing workspace's actions.
  if (!workspace || !(Array.isArray(kind) ? kind.includes(workspace.kind) : kind === workspace.kind)) return null;
  const saveAction = onSave ?? workspace.onSave;
  const items: TechniqueQuickAction[] = [...actions];
  if (save) items.push(
    { label: "保存", disabled: !hasResult || workspace.calculating || !saveAction, onClick: () => saveAction?.() },
    { label: "载入", disabled: !workspace.onLoad, onClick: () => workspace.onLoad?.() },
  );
  if (ai) items.push({ label: "AI助手", disabled: !workspace.onOpenAi, onClick: () => workspace.onOpenAi?.() });
  return <TechniqueQuickFunctionsBar label={label} actions={items} />;
}
