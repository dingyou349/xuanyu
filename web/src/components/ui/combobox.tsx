import { Combobox as ComboboxPrimitive } from "@base-ui/react/combobox";
import type { ComponentProps } from "react";
import { CheckIcon, ChevronDownIcon } from "lucide-react";
import { cn } from "@/design/cn";
import { dropdownLabel, dropdownOption, dropdownPopup, dropdownTrigger } from "./control-classes";

const Combobox = ComboboxPrimitive.Root;
const ComboboxGroup = ComboboxPrimitive.Group;
const ComboboxCollection = ComboboxPrimitive.Collection;

function ComboboxTrigger({ className, children, ...props }: ComboboxPrimitive.Trigger.Props) {
  return <ComboboxPrimitive.Trigger data-slot="combobox-trigger" className={cn(
    dropdownTrigger,
    className,
  )} {...props}>
    {children}<ComboboxPrimitive.Icon data-slot="select-chevron"><ChevronDownIcon className="size-3.5" aria-hidden="true" /></ComboboxPrimitive.Icon>
  </ComboboxPrimitive.Trigger>;
}

function ComboboxContent({ className, children, container, ...props }: ComboboxPrimitive.Popup.Props & { container?: ComponentProps<typeof ComboboxPrimitive.Portal>["container"] }) {
  return <ComboboxPrimitive.Portal container={container}><ComboboxPrimitive.Positioner data-glassy-float="" align="start" sideOffset={4} collisionPadding={8} className="isolate z-(--xy-z-modal-menu)">
    <ComboboxPrimitive.Popup data-slot="combobox-content" className={cn(
      dropdownPopup, "overflow-hidden",
      className,
    )} {...props}>{children}</ComboboxPrimitive.Popup>
  </ComboboxPrimitive.Positioner></ComboboxPrimitive.Portal>;
}

function ComboboxInput({ className, unstyled = false, ...props }: ComboboxPrimitive.Input.Props & { unstyled?: boolean }) {
  return <ComboboxPrimitive.Input data-slot="combobox-input" data-solid-glass={unstyled ? undefined : "field"} className={cn(!unstyled && "w-full rounded-md border border-xy-border bg-xy-surface px-2 py-1 text-xs text-xy-text outline-none focus:border-xy-accent aria-invalid:border-xy-danger aria-invalid:ring-3 aria-invalid:ring-xy-danger/20 data-invalid:border-xy-danger data-invalid:ring-3 data-invalid:ring-xy-danger/20", className)} {...props} />;
}

function ComboboxList({ className, unstyled = false, ...props }: ComboboxPrimitive.List.Props & { unstyled?: boolean }) {
  return <ComboboxPrimitive.List data-slot="combobox-list" className={cn(!unstyled && "max-h-[min(276px,calc(var(--available-height)-44px))] overflow-y-auto p-1", className)} {...props} />;
}

function ComboboxLabel({ className, ...props }: ComboboxPrimitive.GroupLabel.Props) {
  return <ComboboxPrimitive.GroupLabel data-slot="combobox-label" className={cn(dropdownLabel, className)} {...props} />;
}

function ComboboxItem({ className, children, unstyled = false, ...props }: ComboboxPrimitive.Item.Props & { unstyled?: boolean }) {
  return <ComboboxPrimitive.Item data-slot="combobox-item" data-solid-glass={unstyled ? undefined : "option"} className={cn(
    !unstyled && dropdownOption,
    className,
  )} {...props}>
    {unstyled ? children : <><span className="min-w-0 [overflow-wrap:anywhere]">{children}</span>
      <ComboboxPrimitive.ItemIndicator data-slot="select-indicator" className="absolute end-3"><CheckIcon className="size-3.5" aria-hidden="true" /></ComboboxPrimitive.ItemIndicator></>}
  </ComboboxPrimitive.Item>;
}

function ComboboxEmpty({ className, ...props }: ComboboxPrimitive.Empty.Props) {
  return <ComboboxPrimitive.Empty data-slot="combobox-empty" className={cn("px-3 py-2 text-xs text-xy-text-muted", className)} {...props} />;
}

export { Combobox, ComboboxCollection, ComboboxContent, ComboboxEmpty, ComboboxGroup, ComboboxInput, ComboboxItem, ComboboxLabel, ComboboxList, ComboboxTrigger };
