import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import type { ComponentProps } from "react";
import { cn } from "@/design/cn";
import { dropdownOption, dropdownPopup, dropdownSeparator } from "./control-classes";

/** Apple Pro Studio action menu sharing the unified floating surface with Select & Combobox. */
const DropdownMenu = MenuPrimitive.Root;
const DropdownMenuTrigger = MenuPrimitive.Trigger;

function DropdownMenuSeparator({ className, ...props }: MenuPrimitive.Separator.Props) {
  return <MenuPrimitive.Separator data-slot="dropdown-menu-separator" className={cn(dropdownSeparator, className)} {...props} />;
}

function DropdownMenuContent({
  className,
  children,
  container,
  ...props
}: MenuPrimitive.Popup.Props & { container?: ComponentProps<typeof MenuPrimitive.Portal>["container"] }) {
  return (
    <MenuPrimitive.Portal container={container}>
      <MenuPrimitive.Positioner align="end" sideOffset={6} collisionPadding={12} className="isolate z-(--xy-z-modal-menu) outline-none">
        <MenuPrimitive.Popup
          data-slot="dropdown-menu-content"
          className={cn(
            dropdownPopup,
            "w-[calc(100vw-24px)] max-w-[calc(100vw-24px)] md:w-[240px] max-h-[var(--available-height)] space-y-0.5 overflow-y-auto",
            className,
          )}
          {...props}
        >
          {children}
        </MenuPrimitive.Popup>
      </MenuPrimitive.Positioner>
    </MenuPrimitive.Portal>
  );
}

const itemClasses = cn(dropdownOption, "pe-2.5 cursor-pointer");

function DropdownMenuItem({ className, ...props }: MenuPrimitive.Item.Props) {
  return <MenuPrimitive.Item data-slot="dropdown-menu-item" className={cn(itemClasses, className)} {...props} />;
}

export { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger };
