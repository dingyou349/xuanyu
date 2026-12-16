import { Button } from "@/components/ui/button";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { Icon } from "@/design/icons";
import "./keyboard-shortcuts-modal.css";

export interface KeyboardShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

interface ShortcutEntry {
  label: string;
  keys: readonly string[];
}

interface ShortcutGroup {
  title: string;
  items: readonly ShortcutEntry[];
}

function detectApplePlatform(): boolean {
  if (typeof navigator === "undefined") return false;
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
  const platform = nav.userAgentData?.platform || navigator.platform || navigator.userAgent || "";
  return /Mac|iPhone|iPad|iPod/i.test(platform);
}

/**
 * OS-adaptive keyboard shortcuts reference modal (⌘/⌥ on macOS, Ctrl/Alt on Windows/Linux).
 */
export function KeyboardShortcutsModal({ open, onClose }: KeyboardShortcutsModalProps) {
  const isApple = detectApplePlatform();
  const modKey = isApple ? "⌘" : "Ctrl";
  const altKey = isApple ? "⌥" : "Alt";
  const shiftKey = isApple ? "⇧" : "Shift";

  const groups: readonly ShortcutGroup[] = [
    {
      title: "灵枢与全局速达",
      items: [
        { label: "唤起灵枢指令盘（含 ?术语）", keys: [modKey, "K"] },
        { label: "打开技法全览切换台", keys: [altKey, "T"] },
        { label: "切换至星台主舞台", keys: [altKey, "1"] },
        { label: "切换至排盘工作台 / 技法库", keys: [altKey, "2"] },
        { label: "切换至历典通书", keys: [altKey, "3"] },
        { label: "切换至生辰档案中心", keys: [altKey, "4"] },
        { label: "快速切换生辰档案", keys: [altKey, "P"] },
      ],
    },
    {
      title: "研盘与效率控制",
      items: [
        { label: "切换简明解读 / 专业研盘", keys: [altKey, "M"] },
        { label: "上一步 / 上一子技法或页签", keys: ["["] },
        { label: "下一步 / 下一子技法或页签", keys: ["]"] },
        { label: "重置 / 触发当前盘面重算", keys: [shiftKey, "R"] },
        { label: "打开快捷键速查表", keys: ["?"] },
        { label: "关闭当前弹窗或抽屉", keys: ["Esc"] },
      ],
    },
  ];

  return (
    <ResponsiveDialog
      open={open}
      label="键盘快捷键速查"
      onClose={onClose}
      className="xy-shortcuts-dialog"
    >
      <div className="p-4">
        <div className="mb-3 flex items-center justify-between gap-2 border-b border-xy-hairline pb-2.5">
          <h2 className="m-0 font-sans text-base font-semibold text-xy-text">
            键盘快捷键速查
          </h2>
          <div className="flex items-center gap-2">
            <span className="xy-kbd">{isApple ? "macOS" : "Windows / Linux"}</span>
            <Button type="button" variant="ghost" size="icon-sm" aria-label="关闭快捷键速查" onClick={onClose}>
              <Icon name="close" size={16} />
            </Button>
          </div>
        </div>

        <p className="xy-shortcuts-intro">
          {modKey}+K 在输入框与 AI 问策框内也可直接唤起灵枢指令盘；单键快捷键在输入文本时会自动安全放行。
        </p>

        <div className="xy-shortcuts-groups">
          {groups.map((group) => (
            <section key={group.title} className="xy-shortcuts-group" aria-label={group.title}>
              <h3 className="xy-shortcuts-group-title">
                <span className="xy-shortcuts-group-dash" aria-hidden="true" />
                <span>{group.title}</span>
              </h3>
              <div className="xy-shortcuts-list">
                {group.items.map((item) => (
                  <div key={item.label} className="xy-shortcuts-row">
                    <span className="xy-shortcuts-label">{item.label}</span>
                    <span className="xy-shortcuts-keys">
                      {item.keys.map((keyCap, idx) => (
                        <span key={`${item.label}-${keyCap}`} className="inline-flex items-center gap-1">
                          {idx > 0 ? <span className="xy-shortcuts-plus">+</span> : null}
                          <kbd className="xy-kbd">{keyCap}</kbd>
                        </span>
                      ))}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </ResponsiveDialog>
  );
}
