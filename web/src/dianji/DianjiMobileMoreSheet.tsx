import { CheckCircle2, ChevronRight, Download, Image as ImageIcon, MoreHorizontal, Scale } from "lucide-react";
import { BottomSheet } from "../components/ui/adaptive-dialog-sheets";
import { Popover, PopoverContent, PopoverTrigger } from "../components/ui/popover";
import { SegmentedControl } from "../components/ui/segmented-control";
import type { DianjiOfflineProgress, DianjiOfflineStatus } from "./dianjiOffline";
import { useDianjiFigurePack } from "./DianjiFigures";
import type { DianjiScriptDisplay } from "./dianjiState";
import { charCountText } from "./dianjiText";
import type { DianjiCatalogResponse } from "./dianjiTypes";
import { DIANJI_SCRIPT_OPTIONS } from "./reader/useDianjiScriptDisplay";

export interface DianjiMobileMoreSheetProps {
  open: boolean;
  onClose: () => void;
  catalog: DianjiCatalogResponse | null;
  scriptDisplay: DianjiScriptDisplay;
  onChangeScriptDisplay?: (mode: DianjiScriptDisplay) => void;
  offlineStatus: DianjiOfflineStatus | null;
  offlineReady: boolean;
  offlineBusy: boolean;
  offlineProgress: DianjiOfflineProgress | null;
  onOpenOffline: () => void;
  onOpenAbout: () => void;
}

/**
 * 移动端典籍书房「更多设置」iOS 原生操作表（对标 Apple Books）：
 * 收纳简/繁/原字切换、离线全库缓存、原书图版扩展包与来源许可，保持首屏清爽通透。
 */
export function DianjiMobileMoreSheet({
  open,
  onClose,
  catalog,
  scriptDisplay,
  onChangeScriptDisplay,
  offlineStatus,
  offlineReady,
  offlineBusy,
  offlineProgress,
  onOpenOffline,
  onOpenAbout,
}: DianjiMobileMoreSheetProps) {
  const figurePack = useDianjiFigurePack();

  const offlineSubtitle = offlineBusy
    ? `正在后台缓存全库 ${offlineProgress?.percent ?? 0}%`
    : offlineReady
      ? offlineStatus?.mode === "bundled"
        ? "内置离线库已就绪"
        : "186 部古籍已缓存，断网可自由精读"
      : offlineStatus && offlineStatus.cachedBookCount > 0
        ? `已缓存 ${offlineStatus.cachedBookCount} 部，空闲自动补全全库`
        : offlineStatus?.autoDownloadEnabled
          ? "空闲时自动后台缓存全库，点击可立即查看"
          : "点击缓存全库，随时离线查阅";

  const figureSubtitle = figurePack.status
    ? `已安装 ${figurePack.status.installed} / ${figurePack.status.total} 幅原书插图`
    : "按需安装古籍原书图版扩展包";

  return (
    <BottomSheet open={open} onClose={onClose} title="书房设置与工具">
      <div className="xy-dj-ios-more-sheet" data-testid="dianji-mobile-more-sheet">
        {onChangeScriptDisplay && (
          <section className="xy-dj-ios-sheet-section">
            <div className="xy-dj-ios-sheet-label">典籍字形显示</div>
            <div className="xy-dj-ios-sheet-group xuanyu-script-keep p-3">
              <SegmentedControl<DianjiScriptDisplay>
                ariaLabel="移动端典籍字形切换"
                size="sm"
                fullWidth
                value={scriptDisplay}
                onValueChange={onChangeScriptDisplay}
                options={DIANJI_SCRIPT_OPTIONS}
              />
            </div>
          </section>
        )}

        <section className="xy-dj-ios-sheet-section">
          <div className="xy-dj-ios-sheet-label">离线与书库资料</div>
          <div className="xy-dj-ios-sheet-group">
            <button
              type="button"
              className="xy-dj-ios-sheet-row"
              data-testid="dianji-offline-btn"
              onClick={() => {
                onClose();
                onOpenOffline();
              }}
            >
              <span className="xy-dj-ios-sheet-icon">
                {offlineReady ? (
                  <CheckCircle2 className="size-4 text-xy-success" aria-hidden="true" />
                ) : (
                  <Download className={`size-4${offlineBusy ? " animate-pulse text-xy-accent" : ""}`} aria-hidden="true" />
                )}
              </span>
              <span className="xy-dj-ios-sheet-copy">
                <span className="xy-dj-ios-sheet-title">离线阅读</span>
                <span className="xy-dj-ios-sheet-sub">{offlineSubtitle}</span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-xy-text-muted" aria-hidden="true" />
            </button>

            {figurePack.available && (
              <button
                type="button"
                className="xy-dj-ios-sheet-row"
                onClick={() => {
                  onClose();
                  figurePack.open();
                }}
              >
                <span className="xy-dj-ios-sheet-icon">
                  <ImageIcon className="size-4" aria-hidden="true" />
                </span>
                <span className="xy-dj-ios-sheet-copy">
                  <span className="xy-dj-ios-sheet-title">原书图版</span>
                  <span className="xy-dj-ios-sheet-sub">{figureSubtitle}</span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-xy-text-muted" aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              className="xy-dj-ios-sheet-row"
              onClick={() => {
                onClose();
                onOpenAbout();
              }}
            >
              <span className="xy-dj-ios-sheet-icon">
                <Scale className="size-4" aria-hidden="true" />
              </span>
              <span className="xy-dj-ios-sheet-copy">
                <span className="xy-dj-ios-sheet-title">来源与许可</span>
                <span className="xy-dj-ios-sheet-sub">查看典籍底本出处与开源授权说明</span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-xy-text-muted" aria-hidden="true" />
            </button>
          </div>
        </section>

        {catalog && (
          <div className="xy-dj-ios-sheet-meta">
            共收录 {catalog.totals.books} 种 · {catalog.totals.chapters.toLocaleString()} 卷 · {charCountText(catalog.totals.chars)} · {catalog.categories.length} 门类
          </div>
        )}
      </div>
    </BottomSheet>
  );
}

/** 桌面端典籍书房「···」液态玻璃选项弹层（收纳离线阅读 / 原书图版 / 来源与许可） */
export function DianjiDesktopMoreMenu({
  open,
  onOpenChange,
  offlineStatus,
  offlineReady,
  offlineBusy,
  offlineProgress,
  onOpenOffline,
  onOpenAbout,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  offlineStatus: DianjiOfflineStatus | null;
  offlineReady: boolean;
  offlineBusy: boolean;
  offlineProgress: DianjiOfflineProgress | null;
  onOpenOffline: () => void;
  onOpenAbout: () => void;
}) {
  const figurePack = useDianjiFigurePack();
  const offlineSubtitle = offlineBusy
    ? `正在后台缓存全库 ${offlineProgress?.percent ?? 0}%`
    : offlineReady
      ? offlineStatus?.mode === "bundled"
        ? "内置离线库已就绪"
        : "186 部古籍已缓存，断网可阅"
      : offlineStatus && offlineStatus.cachedBookCount > 0
        ? `已缓存 ${offlineStatus.cachedBookCount} 部`
        : offlineStatus?.autoDownloadEnabled
          ? "已开启空闲自动后台缓存"
          : "下载全库本地离线精读";

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger
        render={
          <button
            type="button"
            className="xy-dj-desktop-more-orb"
            aria-label="书房选项与离线管理"
            title="离线阅读、原书图版与来源许可"
            data-testid="dianji-desktop-more-btn"
          />
        }
      >
        <MoreHorizontal className="size-[17px]" aria-hidden="true" />
        {offlineReady && <span className="xy-dj-orb-status-dot" aria-hidden="true" />}
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        className="xy-dj-ios-menu-popover w-[284px] p-2"
        data-testid="dianji-desktop-more-menu"
      >
        <div className="xy-dj-ios-menu-group">
          <button
            type="button"
            className="xy-dj-ios-menu-row"
            data-testid="dianji-offline-btn"
            onClick={() => {
              onOpenChange(false);
              onOpenOffline();
            }}
          >
            <span className="xy-dj-ios-menu-icon">
              {offlineReady ? (
                <CheckCircle2 className="size-4 text-xy-success" aria-hidden="true" />
              ) : (
                <Download className={`size-4${offlineBusy ? " animate-pulse text-xy-accent" : ""}`} aria-hidden="true" />
              )}
            </span>
            <span className="xy-dj-ios-menu-copy">
              <span className="xy-dj-ios-menu-title">离线阅读</span>
              <span className="xy-dj-ios-menu-sub">{offlineSubtitle}</span>
            </span>
            <ChevronRight className="size-3.5 shrink-0 text-xy-text-muted" aria-hidden="true" />
          </button>

          {figurePack.available && (
            <button
              type="button"
              className="xy-dj-ios-menu-row"
              onClick={() => {
                onOpenChange(false);
                figurePack.open();
              }}
            >
              <span className="xy-dj-ios-menu-icon">
                <ImageIcon className="size-4" aria-hidden="true" />
              </span>
              <span className="xy-dj-ios-menu-copy">
                <span className="xy-dj-ios-menu-title">原书图版</span>
                <span className="xy-dj-ios-menu-sub">
                  {figurePack.status
                    ? `已装 ${figurePack.status.installed}/${figurePack.status.total} 幅插图`
                    : "按需安装古籍原书插图"}
                </span>
              </span>
              <ChevronRight className="size-3.5 shrink-0 text-xy-text-muted" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            className="xy-dj-ios-menu-row"
            onClick={() => {
              onOpenChange(false);
              onOpenAbout();
            }}
          >
            <span className="xy-dj-ios-menu-icon">
              <Scale className="size-4" aria-hidden="true" />
            </span>
            <span className="xy-dj-ios-menu-copy">
              <span className="xy-dj-ios-menu-title">来源与许可</span>
              <span className="xy-dj-ios-menu-sub">底本出处与开放许可牌记</span>
            </span>
            <ChevronRight className="size-3.5 shrink-0 text-xy-text-muted" aria-hidden="true" />
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
