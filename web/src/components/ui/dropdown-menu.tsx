import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import { cn } from "@/design/cn";

// shadcn/Base UI menu, styled with the workbench's paper and ink tokens.
const DropdownMenu = MenuPrimitive.Root;
const DropdownMenuTrigger = MenuPrimitive.Trigger;
const DropdownMenuRadioGroup = MenuPrimitive.RadioGroup;
const DropdownMenuSeparator = MenuPrimitive.Separator;

function DropdownMenuContent({ className, children, container, ...props }: MenuPrimitive.Popup.Props & { container?: import("react").ComponentProps<typeof MenuPrimitive.Portal>["container"] }) {
  return (
    <MenuPrimitive.Portal container={container}>
      <MenuPrimitive.Positioner data-glassy-float="" align="end" sideOffset={6} collisionPadding={12} className="isolate z-[var(--xy-z-modal-menu)] outline-none">
        <MenuPrimitive.Popup
          data-slot="dropdown-menu-content"
          className={cn(
            "w-[calc(100vw-24px)] max-w-[calc(100vw-24px)] md:w-[236px] max-h-[var(--available-height)] overflow-y-auto",
            "rounded-lg border border-xy-border bg-xy-surface-raised p-1 text-xy-text shadow-[var(--xy-shadow-sheet)] outline-none",
            className,
          )}
          {...props}
        >{children}</MenuPrimitive.Popup>
      </MenuPrimitive.Positioner>
    </MenuPrimitive.Portal>
  );
}

const itemClasses = "relative flex w-full items-center gap-2 rounded-md border-0 bg-transparent px-2.5 py-2 text-left text-xy-text outline-none select-none data-highlighted:bg-xy-surface-sunken data-highlighted:text-xy-text data-disabled:cursor-not-allowed data-disabled:opacity-45";

function DropdownMenuItem({ className, ...props }: MenuPrimitive.Item.Props) {
  return <MenuPrimitive.Item data-slot="dropdown-menu-item" className={cn(itemClasses, className)} {...props} />;
}

function DropdownMenuRadioItem({ className, ...props }: MenuPrimitive.RadioItem.Props) {
  return <MenuPrimitive.RadioItem data-slot="dropdown-menu-radio-item" className={cn(itemClasses, className)} {...props} />;
}

export { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger };
