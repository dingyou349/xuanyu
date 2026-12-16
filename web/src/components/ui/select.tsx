import { Select as SelectPrimitive } from "@base-ui/react/select";
import type { ComponentProps } from "react";
import { CheckIcon, ChevronDownIcon } from "lucide-react";
import { cn } from "@/design/cn";
import { dropdownLabel, dropdownOption, dropdownPopup, dropdownTrigger } from "./control-classes";

const Select = SelectPrimitive.Root;
const SelectGroup = SelectPrimitive.Group;

function SelectTrigger({ className, children, ...props }: SelectPrimitive.Trigger.Props) {
  return (
    <SelectPrimitive.Trigger
      data-slot="select-trigger"
      className={cn(dropdownTrigger, "tabular-nums", className)}
      {...props}
    >
      {children}
      <SelectPrimitive.Icon data-slot="select-chevron">
        <ChevronDownIcon className="size-3.5" aria-hidden="true" />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  );
}

function SelectContent({
  className,
  children,
  container,
  ...props
}: SelectPrimitive.Popup.Props & { container?: ComponentProps<typeof SelectPrimitive.Portal>["container"] }) {
  return (
    <SelectPrimitive.Portal container={container}>
      <SelectPrimitive.Positioner
        align="start"
        sideOffset={5}
        collisionPadding={8}
        alignItemWithTrigger={false}
        className="isolate z-(--xy-z-modal-menu)"
      >
        <SelectPrimitive.Popup
          data-slot="select-content"
          className={cn(dropdownPopup, "max-h-[min(320px,var(--available-height))] overflow-y-auto", className)}
          {...props}
        >
          <SelectPrimitive.List className="space-y-0.5">{children}</SelectPrimitive.List>
        </SelectPrimitive.Popup>
      </SelectPrimitive.Positioner>
    </SelectPrimitive.Portal>
  );
}

function SelectLabel({ className, ...props }: SelectPrimitive.GroupLabel.Props) {
  return <SelectPrimitive.GroupLabel data-slot="select-label" className={cn(dropdownLabel, className)} {...props} />;
}

function SelectItem({ className, children, ...props }: SelectPrimitive.Item.Props) {
  return (
    <SelectPrimitive.Item data-slot="select-item" className={cn(dropdownOption, className)} {...props}>
      <SelectPrimitive.ItemText className="min-w-0 [overflow-wrap:anywhere]">{children}</SelectPrimitive.ItemText>
      <SelectPrimitive.ItemIndicator data-slot="select-indicator" className="absolute end-2.5">
        <CheckIcon className="size-3.5 stroke-[2.4]" aria-hidden="true" />
      </SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  );
}

export { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger };
