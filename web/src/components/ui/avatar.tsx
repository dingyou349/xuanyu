import { Avatar as AvatarPrimitive } from "@base-ui/react/avatar";
import type { ReactNode } from "react";
import { cn } from "@/design/cn";

export function Avatar({ src, fallback, className }: { src?: string | null; fallback: ReactNode; className?: string }) {
  return (
    <AvatarPrimitive.Root
      aria-hidden="true"
      data-slot="avatar"
      className={cn("relative inline-flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-xy-accent-soft text-xy-accent", className)}
    >
      {src && (
        <AvatarPrimitive.Image
          key={src}
          keepMounted
          src={src}
          alt=""
          referrerPolicy="no-referrer"
          className="absolute inset-0 size-full object-cover data-loading:invisible data-error:invisible"
        />
      )}
      <AvatarPrimitive.Fallback>{fallback}</AvatarPrimitive.Fallback>
    </AvatarPrimitive.Root>
  );
}
