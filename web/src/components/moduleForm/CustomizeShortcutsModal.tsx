import { Button as ShadcnButton } from "@/components/ui/button";
import { Dialog, DialogOverlay, DialogPopup, DialogPortal, DialogTitle } from "@/components/ui/dialog";
import React from "react";
import type { ModuleDefinition } from "../../types";
import { TechniqueGlyph, type ThemeType } from "../TechniqueGlyph";
import { DEFAULT_SHORTCUT_KINDS } from "./moduleConstants";
import { XQCheckbox } from "../xq-ui";

export interface CustomizeShortcutsModalProps {
  isOpen: boolean;
  modules: readonly Pick<ModuleDefinition, "kind" | "label">[];
  editingShortcuts: string[];
  setEditingShortcuts: React.Dispatch<React.SetStateAction<string[]>>;
  theme?: ThemeType | string;
  onClose: () => void;
  onSave: (shortcuts: string[]) => void;
  title?: string;
  description?: string;
  finalFocus?: React.RefObject<HTMLButtonElement | null>;
}

export function CustomizeShortcutsModal({
  isOpen,
  modules,
  editingShortcuts,
  setEditingShortcuts,
  theme = "ink",
  onClose,
  onSave,
  title = "自定义常用门派快捷栏",
  description = "勾选常用技法，保存后更新快捷栏",
  finalFocus,
}: CustomizeShortcutsModalProps) {
  return <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
    <DialogPortal>
    <div className="xy-overlay xy-overlay-dialog customize-shortcuts-overlay">
      <DialogOverlay unstyled className="xy-overlay-backdrop" />
      <DialogPopup className="xy-dialog customize-shortcuts-modal" aria-label={title} aria-labelledby={undefined} finalFocus={finalFocus}>
        <div className="modal-top xy-overlay-head" style={{ display: "block" }}>
          <DialogTitle unstyled render={<h3 />}>{title}</DialogTitle>
          <p className="modal-sub">
            {description}（已选 {editingShortcuts.length} 项）
          </p>
        </div>

        <div className="xy-overlay-body"><div className="modal-choices-grid">
          {modules.map((m) => {
            const checked = editingShortcuts.includes(m.kind);
            return (
              <XQCheckbox
                key={m.kind}
                checked={checked}
                tone="gold"
                icon={<TechniqueGlyph kind={m.kind} theme={theme} size={16} className="choice-icon" />}
                label={m.label}
                className={`shortcut-choice-tile ${checked ? "checked" : ""}`}
                onChange={() => {
                  setEditingShortcuts((prev) =>
                    prev.includes(m.kind)
                      ? prev.filter((k) => k !== m.kind)
                      : [...prev, m.kind]
                  );
                }}
              />
            );
          })}
        </div></div>

        <div className="xy-overlay-foot"><div className="modal-bottom-actions">
          <ShadcnButton unstyled
            type="button"
            className="quiet btn-reset"
            onClick={() => {
              const defaults = DEFAULT_SHORTCUT_KINDS;
              setEditingShortcuts(defaults);
              onSave(defaults);
              onClose();
            }}
          >
            恢复默认
          </ShadcnButton>
          <div className="action-right">
            <ShadcnButton unstyled
              type="button"
              className="quiet btn-cancel"
              onClick={onClose}
            >
              取消
            </ShadcnButton>
            <ShadcnButton unstyled
              type="button"
              className="primary btn-save"
              onClick={() => {
                onSave(editingShortcuts);
                onClose();
              }}
            >
              完成保存
            </ShadcnButton>
          </div>
        </div></div>
      </DialogPopup>
    </div>
    </DialogPortal>
  </Dialog>;
}
