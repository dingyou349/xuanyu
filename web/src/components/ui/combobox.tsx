import { Combobox as ComboboxPrimitive } from "@base-ui/react/combobox";
import type { ComponentProps } from "react";
import { CheckIcon, ChevronDownIcon } from "lucide-react";
import { cn } from "@/design/cn";
import { controlFocus, controlInvalid, controlWell, dropdownLabel, dropdownOption, dropdownPopup, dropdownTrigger } from "./control-classes";

const Combobox = ComboboxPrimitive.Root;
const ComboboxGroup = ComboboxPrimitive.Group;
const ComboboxCollection = ComboboxPrimitive.Collection;

function ComboboxTrigger({ className, children, ...props }: ComboboxPrimitive.Trigger.Props) {
  return (
    <ComboboxPrimitive.Trigger data-slot="combobox-trigger" className={cn(dropdownTrigger, "tabular-nums", className)} {...props}>
      {children}
      <ComboboxPrimitive.Icon data-slot="select-chevron">
        <ChevronDownIcon className="size-3.5" aria-hidden="true" />
      </ComboboxPrimitive.Icon>
    </ComboboxPrimitive.Trigger>
  );
}

function ComboboxContent({
  className,
  children,
  container,
  ...props
}: ComboboxPrimitive.Popup.Props & { container?: ComponentProps<typeof ComboboxPrimitive.Portal>["container"] }) {
  return (
    <ComboboxPrimitive.Portal container={container}>
      <ComboboxPrimitive.Positioner align="start" sideOffset={5} collisionPadding={8} className="isolate z-(--xy-z-modal-menu)">
        <ComboboxPrimitive.Popup
          data-slot="combobox-content"
          className={cn(dropdownPopup, "overflow-hidden p-0", className)}
          {...props}
        >
          {children}
        </ComboboxPrimitive.Popup>
      </ComboboxPrimitive.Positioner>
    </ComboboxPrimitive.Portal>
  );
}

function ComboboxInput({ className, unstyled = false, ...props }: ComboboxPrimitive.Input.Props & { unstyled?: boolean }) {
  return (
    <ComboboxPrimitive.Input
      data-slot="combobox-input"
      data-solid-glass={unstyled ? undefined : "field"}
      className={cn(
        !unstyled && [
          "h-8 w-full rounded-sm px-2.5 text-[12.5px] outline-none placeholder:text-xy-text-muted max-md:min-h-(--xy-touch) max-md:text-base",
          controlWell,
          controlFocus,
          controlInvalid,
        ],
        className,
      )}
      {...props}
    />
  );
}

function ComboboxList({ className, unstyled = false, ...props }: ComboboxPrimitive.List.Props & { unstyled?: boolean }) {
  return (
    <ComboboxPrimitive.List
      data-slot="combobox-list"
      className={cn(!unstyled && "max-h-[min(276px,calc(var(--available-height)-48px))] space-y-0.5 overflow-y-auto p-[5px]", className)}
      {...props}
    />
  );
}

function ComboboxLabel({ className, ...props }: ComboboxPrimitive.GroupLabel.Props) {
  return <ComboboxPrimitive.GroupLabel data-slot="combobox-label" className={cn(dropdownLabel, className)} {...props} />;
}

function ComboboxItem({ className, children, unstyled = false, ...props }: ComboboxPrimitive.Item.Props & { unstyled?: boolean }) {
  return (
    <ComboboxPrimitive.Item
      data-slot="combobox-item"
      data-solid-glass={unstyled ? undefined : "option"}
      className={cn(!unstyled && dropdownOption, className)}
      {...props}
    >
      {unstyled ? children : (
        <>
          <span className="min-w-0 [overflow-wrap:anywhere]">{children}</span>
          <ComboboxPrimitive.ItemIndicator data-slot="select-indicator" className="absolute end-2.5">
            <CheckIcon className="size-3.5 stroke-[2.4]" aria-hidden="true" />
          </ComboboxPrimitive.ItemIndicator>
        </>
      )}
    </ComboboxPrimitive.Item>
  );
}

function ComboboxEmpty({ className, ...props }: ComboboxPrimitive.Empty.Props) {
  return <ComboboxPrimitive.Empty data-slot="combobox-empty" className={cn("px-3 py-2.5 text-center text-xs text-xy-text-muted", className)} {...props} />;
}

export { Combobox, ComboboxCollection, ComboboxContent, ComboboxEmpty, ComboboxGroup, ComboboxInput, ComboboxItem, ComboboxLabel, ComboboxList, ComboboxTrigger };
