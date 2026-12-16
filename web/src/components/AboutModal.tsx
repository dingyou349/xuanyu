import { Button as ShadcnButton } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  OPEN_SOURCE_META,
  type AttributionCategoryId,
} from "../../../shared/legal/openSourceNotices";
import { triggerHaptic } from "../platform/tauriBridge";
import { Dialog, DialogOverlay, DialogPopup, DialogPortal, DialogTitle } from "./ui/dialog";
import { useViewportScrimLock } from "../hooks/useBodyScrollLock";
import { AboutCreditsTab } from "./about/AboutCreditsTab";
import { AboutLegalTab } from "./about/AboutLegalTab";

export interface AboutModalProps {
  isOpen: boolean;
  onClose: () => void;
  appVersion?: string;
  defaultTab?: "about" | "legal";
}

export function AboutModal({
  isOpen,
  onClose,
  appVersion = "0.3.0",
  defaultTab = "about",
}: AboutModalProps) {
  const [activeTab, setActiveTab] = useState<"about" | "legal">(defaultTab);
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<"all" | AttributionCategoryId>("all");
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const [visited, setVisited] = useState(isOpen);

  useEffect(() => {
    if (isOpen) {
      setVisited(true);
      setActiveTab(defaultTab);
      setQuery("");
      setActiveCategory("all");
      if (scrollRef.current) scrollRef.current.scrollTop = 0;
    }
  }, [isOpen, defaultTab]);

  useEffect(() => {
    if (isOpen && scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [activeTab, isOpen]);

  useViewportScrimLock(isOpen);

  if (!visited && !isOpen) return null;

  return (
    <Dialog open={isOpen} disablePointerDismissal onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogPortal>
        <DialogOverlay unstyled className="xy-overlay-backdrop" onClick={onClose} />
        <div className="xy-overlay xy-overlay-dialog about-overlay">
          <DialogPopup
            className="xy-dialog about-modal xy-about-modal-shell flex max-h-[min(88dvh,840px)] w-[min(100%,760px)] flex-col overflow-hidden rounded-xl border border-xy-hairline-strong bg-xy-surface-raised text-xy-text"
            aria-labelledby="about-title"
          >
            {/* 顶部卷首眉栏 */}
            <header className="flex shrink-0 items-center gap-3.5 border-b border-xy-hairline bg-xy-surface-raised px-[22px] pt-[18px] pb-3.5 max-md:px-4">
              <div
                className="grid size-[42px] shrink-0 place-items-center rounded-md border border-[color-mix(in_srgb,var(--xy-accent)_34%,var(--xy-hairline-strong))] bg-xy-accent-fill font-serif text-[20px] font-semibold leading-none text-xy-accent-contrast"
                aria-hidden="true"
              >
                玄
              </div>
              <div className="min-w-0 flex-1">
                <span className="block text-[11px] font-semibold tracking-[0.16em] text-xy-accent">
                  关于玄语 · 开源致谢与项目渊源
                </span>
                <div className="mt-0.5 flex items-baseline gap-2">
                  <DialogTitle
                    id="about-title"
                    render={<h2 className="m-0 font-serif text-[21px] font-semibold tracking-[0.08em] text-xy-text" />}
                  >
                    玄语
                  </DialogTitle>
                  <Badge variant="secondary" size="sm">版本 {appVersion}</Badge>
                  <Badge variant="outline" size="xs">{OPEN_SOURCE_META.projectLicense}</Badge>
                </div>
              </div>
              <ShadcnButton
                type="button"
                variant="ghost"
                size="icon-sm"
                className="xy-icon-btn shrink-0 text-xy-text-secondary"
                onClick={() => {
                  triggerHaptic("light");
                  onClose();
                }}
                aria-label="关闭关于对话框"
              >
                <X size={16} aria-hidden="true" />
              </ShadcnButton>
            </header>

            {/* 统一无框下划线 Tab 切换器 */}
            <div className="shrink-0 bg-xy-surface-raised px-[22px] max-md:px-4">
              <Tabs
                value={activeTab}
                onValueChange={(value) => {
                  triggerHaptic("light");
                  setActiveTab(value as "about" | "legal");
                }}
              >
                <TabsList className="w-full" aria-label="关于与合规板块">
                  <TabsTrigger value="about" className="flex-1">开源致谢与源流</TabsTrigger>
                  <TabsTrigger value="legal" className="flex-1">法律声明与隐私政策</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>

            {/* 主阅读区 */}
            <div
              ref={scrollRef}
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-xy-surface px-[22px] pt-[18px] pb-5 max-md:px-4"
            >
              {activeTab === "about" && (
                <AboutCreditsTab
                  query={query}
                  onQueryChange={setQuery}
                  activeCategory={activeCategory}
                  onCategoryChange={setActiveCategory}
                  onSwitchToLegal={() => setActiveTab("legal")}
                />
              )}
              {activeTab === "legal" && <AboutLegalTab />}
            </div>

            {/* 底部固定确认栏 */}
            <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-xy-hairline bg-xy-surface-raised px-[22px] py-3 max-md:flex-wrap max-md:px-4">
              <span className="font-mono text-[11.5px] text-xy-text-muted">
                {OPEN_SOURCE_META.projectLicense} · 更新 {OPEN_SOURCE_META.lastUpdated}
              </span>
              <ShadcnButton
                type="button"
                variant="default"
                size="sm"
                onClick={() => {
                  triggerHaptic("light");
                  onClose();
                }}
              >
                知悉并关闭
              </ShadcnButton>
            </footer>
          </DialogPopup>
        </div>
      </DialogPortal>
    </Dialog>
  );
}
