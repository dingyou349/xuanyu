import { useId, useState, type CSSProperties, type ReactElement, type ReactNode } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../components/ui/dropdown-menu";
import { Icon, type IconName } from "../design/icons";

export type TopBarMenuId = "new" | "export" | "settings";

const hintStyle: CSSProperties = {
  fontSize: "var(--xy-text-xs)",
  color: "var(--xy-text-muted)",
};

const labelStyle: CSSProperties = { fontSize: "var(--xy-text-sm)" };

interface TopBarMenuItemProps {
  icon?: IconName;
  label: string;
  hint?: string;
  disabled?: boolean;
  onClick: () => void;
}

export function TopBarMenuItem({ icon, label, hint, disabled, onClick }: TopBarMenuItemProps) {
  return (
    <DropdownMenuItem disabled={disabled} label={label} onClick={onClick}>
      {icon ? <Icon name={icon} size={16} /> : null}
      <span style={{ display: "grid", gap: 1, minWidth: 0 }}>
        <span style={labelStyle}>{label}</span>
        {hint ? <span style={hintStyle}>{hint}</span> : null}
      </span>
    </DropdownMenuItem>
  );
}

export function TopBarDropdown({
  id,
  open,
  onOpenChange,
  trigger,
  alternateTrigger,
  children,
}: {
  id: TopBarMenuId;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger: ReactElement;
  alternateTrigger?: ReactElement;
  children: ReactNode;
}) {
  const uniqueId = useId();
  const primaryId = `${uniqueId}-${id}-trigger`;
  const alternateId = `${uniqueId}-${id}-alternate-trigger`;
  const [activeTrigger, setActiveTrigger] = useState(primaryId);
  return (
    <DropdownMenu open={open} onOpenChange={onOpenChange} triggerId={activeTrigger} modal={false}>
      <div style={{ position: "relative", display: "inline-flex" }} data-dropdown={id}>
        {alternateTrigger ? (
          <DropdownMenuTrigger
            id={alternateId}
            render={alternateTrigger}
            onClick={() => setActiveTrigger(alternateId)}
            onKeyDown={() => setActiveTrigger(alternateId)}
          />
        ) : null}
        <DropdownMenuTrigger
          id={primaryId}
          render={trigger}
          onClick={() => setActiveTrigger(primaryId)}
          onKeyDown={() => setActiveTrigger(primaryId)}
        />
      </div>
      <DropdownMenuContent>{children}</DropdownMenuContent>
    </DropdownMenu>
  );
}
