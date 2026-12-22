import { Button } from "@/components/ui/button";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { Icon } from "@/design/icons";
import { formatKeyCaps, isApplePlatform } from "./commandShortcuts";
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

/**
 * OS-adaptive keyboard shortcuts reference modal (⌘/⌥ on macOS, Ctrl/Alt on Windows/Linux).
 */
export function KeyboardShortcutsModal({ open, onClose }: KeyboardShortcutsModalProps) {
  const isApple = isApplePlatform();
  const caps = (spec: string) => formatKeyCaps(spec, isApple);

  const groups: readonly ShortcutGroup[] = [
    {
      title: "灵枢与全局速达",
      items: [
        { label: "唤起灵枢指令盘（含 ?术语）", keys: caps("Mod+K") },
        { label: "打开快捷键速查表", keys: caps("Mod+/") },
        { label: "返回上一页", keys: caps("Mod+[") },
        { label: "前进下一页", keys: caps("Mod+]") },
        { label: "切换下一套外观纸色", keys: caps("Mod+Shift+L") },
        { label: "打开技法全览切换台", keys: caps("Alt+T") },
        { label: "切换至问策星台", keys: caps("Alt+1") },
        { label: "切换至排盘工作台 / 技法库", keys: caps("Alt+2") },
        { label: "切换至历典通书", keys: caps("Alt+3") },
        { label: "切换至生辰档案中心", keys: caps("Alt+4") },
        { label: "快速切换生辰档案", keys: caps("Alt+P") },
      ],
    },
    {
      title: "研盘与效率控制",
      items: [
        { label: "切换简明解读 / 专业研盘", keys: caps("Alt+M") },
        { label: "上一步 / 上一子技法或页签", keys: ["["] },
        { label: "下一步 / 下一子技法或页签", keys: ["]"] },
        { label: "重置 / 触发当前盘面重算", keys: caps("Shift+R") },
        { label: "非输入区快速打开快捷键速查", keys: ["?"] },
        { label: "关闭当前弹窗或抽屉", keys: ["Esc"] },
      ],
    },
    {
      title: "页面与画布快捷操作",
      items: [
        { label: "3D 天文馆：播放 / 暂停时间流", keys: ["Space"] },
        { label: "3D 天文馆：重置视角 / 沉浸模式", keys: ["R", "H"] },
        { label: "风水画布：平移与微调视角（按住 Shift 精调）", keys: ["↑↓←→"] },
        { label: "典籍书库：页内检索 / 切换上下卷", keys: ["/", "←→"] },
        { label: "六爻手动起卦：按数字键依次定爻", keys: ["1–6"] },
      ],
    },
  ];

  const modLabel = isApple ? "⌘" : "Ctrl";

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
          {modLabel}+K 与 {modLabel}+/ 在输入框与 AI 问策框内也可直接唤起；单键快捷键在输入文本时会自动安全放行。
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
