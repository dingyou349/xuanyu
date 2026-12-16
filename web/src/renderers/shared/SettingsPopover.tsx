import type { ReactNode } from "react";
import { Popover, PopoverArrow, PopoverContent, PopoverTrigger } from "../../components/ui/popover";

/** 通用侧栏弹层按钮，供占星、合盘、分盘等工作台侧栏复用，避免跨技法互引。 */
export function SettingsPopover({ name, title = name, children }: { name: string; title?: string; children: ReactNode }) {
  return (
    <Popover>
      <PopoverTrigger render={<button type="button" className="relative-settings-popover-trigger" />}>{name}</PopoverTrigger>
      <PopoverContent
        unstyled
        side="right"
        align="start"
        sideOffset={8}
        collisionPadding={12}
        className="relative-settings-popover"
        aria-label={title}
      >
        <h3>{title}</h3>
        {children}
        <PopoverArrow className="relative-settings-popover-arrow">
          <svg width="10" height="5" viewBox="0 0 10 5" aria-hidden="true">
            <path d="M0 0h10L5 5z" />
          </svg>
        </PopoverArrow>
      </PopoverContent>
    </Popover>
  );
}
