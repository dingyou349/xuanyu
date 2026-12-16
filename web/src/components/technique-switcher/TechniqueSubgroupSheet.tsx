import { useId, useMemo, useState, type KeyboardEvent } from "react";
import { SearchField } from "@/components/ui/search-field";
import { cn } from "../../design/cn";
import { Icon } from "../../design/icons";
import "./technique-switcher-shared.css";
import "./technique-switcher-sheet.css";

export interface SubgroupSheetItem<T extends string = string> {
  value: T;
  label: string;
  group?: string;
  plainGuide?: string;
  title?: string;
  disabled?: boolean;
}

export interface TechniqueSubgroupSheetProps<T extends string = string> {
  items: readonly SubgroupSheetItem<T>[];
  currentValue?: T;
  twoColumn?: boolean;
  /** Render all items in one flat grid without category section headers. */
  flat?: boolean;
  searchable?: boolean;
  searchLabel?: string;
  onSelect: (value: T) => void;
  itemClassName?: string;
  bodyClassName?: string;
  showGuide?: boolean;
}

interface ItemGroup<T extends string> {
  name: string;
  items: SubgroupSheetItem<T>[];
}

function buildItemGroups<T extends string>(items: readonly SubgroupSheetItem<T>[]): ItemGroup<T>[] {
  const groups: ItemGroup<T>[] = [];
  const idxMap = new Map<string, number>();
  for (const item of items) {
    const name = item.group || "全部子技法";
    const idx = idxMap.get(name);
    if (idx !== undefined) {
      groups[idx].items.push(item);
    } else {
      idxMap.set(name, groups.length);
      groups.push({ name, items: [item] });
    }
  }
  return groups;
}

/**
 * Shared grouped sub-technique browser used inside:
 * 1) Launchpad TechniquePicker's floating/mobile family subgroup view
 * 2) Large-family TechniqueRail Popover (desktop) and BottomSheet (mobile)
 */
export function TechniqueSubgroupSheet<T extends string = string>({
  items,
  currentValue,
  twoColumn = false,
  flat = false,
  searchable = false,
  searchLabel = "筛选子技法",
  onSelect,
  itemClassName,
  bodyClassName,
  showGuide = true,
}: TechniqueSubgroupSheetProps<T>) {
  const [filter, setFilter] = useState("");
  const uid = useId();
  const needle = filter.trim().toLowerCase();

  const filtered = useMemo(() => {
    if (!needle) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(needle) ||
        item.group?.toLowerCase().includes(needle) ||
        item.plainGuide?.toLowerCase().includes(needle) ||
        item.title?.toLowerCase().includes(needle),
    );
  }, [items, needle]);

  const groups = useMemo(
    () => (flat ? (filtered.length > 0 ? [{ name: "全部子技法", items: [...filtered] }] : []) : buildItemGroups(filtered)),
    [filtered, flat],
  );
  const showGroupHeadings = !flat && (groups.length > 1 || (groups.length === 1 && groups[0].name !== "全部子技法"));

  function handleListKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const buttons = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>("button.xy-ts-subgroup-item:not(:disabled)"),
    );
    const index = buttons.indexOf(event.target as HTMLButtonElement);
    if (index < 0) return;
    event.preventDefault();
    const next = index + (event.key === "ArrowDown" ? 1 : -1);
    if (next >= 0 && next < buttons.length) {
      buttons[next].focus();
    }
  }

  return (
    <>
      {searchable && items.length >= 10 ? (
        <div className="xy-ts-subgroup-filter">
          <SearchField
            size="sm"
            aria-label={searchLabel}
            placeholder="筛选当前族内子技法…"
            clearLabel="清空筛选"
            value={filter}
            onValueChange={setFilter}
            leadingIcon={<Icon name="search" size={14} />}
          />
        </div>
      ) : null}

      <div className={cn("xy-ts-subgroup-body", bodyClassName)} onKeyDown={handleListKeyDown}>
        {groups.length === 0 ? (
          <p role="status" className="xy-picker-empty">
            没有找到匹配的子技法
          </p>
        ) : (
          groups.map((section) => (
            <div key={section.name} className="xy-ts-subgroup-section">
              {showGroupHeadings ? (
                <div className="xy-ts-subgroup-header">
                  <h4 className="xy-ts-subgroup-title">{section.name}</h4>
                  <span className="xy-ts-subgroup-line" aria-hidden="true" />
                  <span className="xy-ts-subgroup-count" aria-hidden="true">
                    {section.items.length}
                  </span>
                </div>
              ) : null}
              <div className={cn("xy-ts-subgroup-grid", twoColumn && "is-two-col")}>
                {section.items.map((item) => {
                  const isCurrent = item.value === currentValue;
                  const labelId = `${uid}-lbl-${item.value}`;
                  const guideId = `${uid}-desc-${item.value}`;
                  const hasGuide = Boolean(showGuide && item.plainGuide);
                  return (
                    <button
                      key={item.value}
                      type="button"
                      disabled={item.disabled}
                      className={cn("xy-ts-subgroup-item", itemClassName)}
                      aria-labelledby={labelId}
                      aria-describedby={hasGuide ? guideId : undefined}
                      aria-current={isCurrent ? "page" : undefined}
                      title={item.title ?? item.plainGuide}
                      onClick={() => onSelect(item.value)}
                    >
                      <span className="xy-ts-subgroup-item-copy">
                        <span id={labelId} className="xy-ts-subgroup-item-label">{item.label}</span>
                        {hasGuide ? (
                          <span id={guideId} className="xy-ts-subgroup-item-guide">{item.plainGuide}</span>
                        ) : null}
                      </span>
                      <span className="xy-ts-subgroup-item-trail" aria-hidden="true">
                        {isCurrent ? <Icon name="check" size={14} className="text-xy-accent" /> : null}
                        <Icon name="chevron" size={13} />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>
    </>
  );
}
