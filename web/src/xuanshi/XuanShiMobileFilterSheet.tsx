import React, { useState, type ReactNode } from "react";
import { SlidersHorizontal } from "lucide-react";
import { BottomSheet } from "@/components/ui/adaptive-dialog";
import { Button } from "@/components/ui/button";
import { haptic } from "../mobile/mobileHaptics";

export interface XuanShiMobileFilterSheetProps {
  title: string;
  triggerLabel?: string;
  activeCount: number;
  summaryText?: string;
  onReset?: () => void;
  children: (close: () => void) => ReactNode;
}

/**
 * 移动端玄学史统一筛选触发按钮 + 底部抽屉封装，
 * 将多行朝代、史书、天象等桌面筛选收纳为单行操作入口。
 */
export function XuanShiMobileFilterSheet({
  title,
  triggerLabel = "筛选",
  activeCount,
  summaryText,
  onReset,
  children,
}: XuanShiMobileFilterSheetProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant={activeCount > 0 ? "default" : "outline"}
        className="min-h-10 shrink-0 rounded-full px-3"
        data-testid="xuanshi-mobile-filter-trigger"
        onClick={() => {
          haptic("selection");
          setOpen(true);
        }}
      >
        <SlidersHorizontal className="size-3.5" aria-hidden="true" />
        <span>
          {triggerLabel}
          {activeCount > 0 ? ` (${activeCount})` : ""}
        </span>
      </Button>

      <BottomSheet
        open={open}
        title={title}
        onClose={() => setOpen(false)}
        footer={
          <div className="flex w-full items-center gap-2.5">
            {onReset && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="min-h-10 flex-1 rounded-full"
                onClick={() => {
                  onReset();
                  setOpen(false);
                }}
              >
                清空筛选
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              className="min-h-10 flex-[1.5] rounded-full"
              onClick={() => setOpen(false)}
            >
              {summaryText || "查看结果"}
            </Button>
          </div>
        }
      >
        <div className="flex max-h-[64dvh] flex-col gap-4 overflow-y-auto px-4 pb-5">
          {children(() => setOpen(false))}
        </div>
      </BottomSheet>
    </>
  );
}
