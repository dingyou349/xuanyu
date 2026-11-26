import { Button } from "@/components/ui/button";
import { HolographicLayers, useHolographicMotion } from "@/components/ui/holographic-surface";
import { useRef, useState } from "react";
import { CustomizeShortcutsModal } from "../../components/moduleForm/CustomizeShortcutsModal";
import { TechniqueGlyph } from "../../components/TechniqueGlyph";
import { XQSection } from "../../components/xq-ui";
import { Icon } from "../../design/icons";
import { menuById, techniqueLabelForKind, techniqueShortcutTarget } from "../../design/workbench";
import type { ModuleDefinition } from "../../types";

export function QuickTechniques({
  modules,
  shortcuts,
  theme,
  onSelectTechnique,
  onNavigatePage,
  onSave,
}: {
  modules: readonly ModuleDefinition[];
  shortcuts: string[];
  theme?: string;
  onSelectTechnique: (kind: string, menu?: string, subtab?: string) => void;
  onNavigatePage: (page: string) => void;
  onSave: (kinds: string[]) => void;
}) {
  const section = useRef<HTMLElement>(null);
  const editorButton = useRef<HTMLButtonElement>(null);
  useHolographicMotion(section);
  const [editing, setEditing] = useState<string[] | null>(null);
  const choices = new Map(
    modules.map(({ kind, label }) => [kind, { kind, label: techniqueLabelForKind(kind) ?? label }]),
  );
  // 星运复用占星的引擎 kind，但用户可以单独把它设为常用。
  const direction = menuById("direction");
  if (direction) choices.set(direction.id, { kind: direction.id, label: direction.label });
  const favorites = shortcuts.flatMap(kind => choices.get(kind) ?? []);

  function open(kind: string) {
    const target = techniqueShortcutTarget(kind);
    const page = target?.tab?.page ?? target?.menu.page;
    const engineKind = kind === target?.menu.id ? target.menu.kind ?? kind : kind;
    if (page) onNavigatePage(page);
    else if (target?.tab) onSelectTechnique(engineKind, target.menu.id, target.tab.id);
    else onSelectTechnique(engineKind, target?.menu.id);
  }

  return (
    <XQSection
      title="我的常用"
      ariaLabel="我的常用"
      className="xy-home-quick"
      sectionRef={section}
      action={
        <Button variant="ghost" size="sm" type="button" ref={editorButton}
          className="min-h-(--xy-touch) whitespace-nowrap"
          onClick={() => setEditing(shortcuts)}>
          <Icon name="edit" size={15} /> 编辑快捷
        </Button>
      }
    >
      {favorites.length ? <div className="xy-home-favorites">
        {favorites.map(({ kind, label }) => (
          <div key={kind} className="xy-holographic-slot grid">
            <Button variant="ghost" size="sm" type="button" data-solid-glass="card"
              className="xy-home-favorite xy-technique-card xy-holographic-card" onClick={() => open(kind)}>
              <HolographicLayers />
              <span className="xy-technique-card-icon">
                <TechniqueGlyph kind={kind} theme={theme} size={18} className="size-[18px]" style={{ color: "currentColor" }} />
              </span>
              <span className="min-w-0 wrap-anywhere">{label}</span>
            </Button>
          </div>
        ))}
      </div> : <p className="text-sm text-xy-text-muted">通过「编辑快捷」添加常用技法。</p>}
      <CustomizeShortcutsModal
        isOpen={editing !== null}
        modules={[...choices.values()]}
        editingShortcuts={editing ?? []}
        setEditingShortcuts={change => setEditing(current =>
          typeof change === "function" ? change(current ?? []) : change)}
        theme={theme}
        onSave={onSave}
        onClose={() => setEditing(null)}
        title="编辑常用技法"
        description="保存后在观象首页显示快捷入口"
        finalFocus={editorButton}
      />
    </XQSection>
  );
}
