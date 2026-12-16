import type { Ref } from "react";
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { cn } from "@/design/cn";
import type { UserProfile } from "./profileManager";
import { readProfileCategories } from "./profileCategoryStore";
import "./quick-profile-drawer.css";

export const ALL_PROFILES = "全部";
export const UNCATEGORIZED_PROFILES = "未分类";

export function profileCategories(profiles: UserProfile[], additional: string[] = []) {
  const configured = readProfileCategories();
  const saved = profiles.flatMap(({ category }) =>
    category && category !== ALL_PROFILES && category !== UNCATEGORIZED_PROFILES ? [category] : [],
  );
  return [...new Set([...configured, ...saved, ...additional])];
}

export function filterProfiles(profiles: UserProfile[], search: string, category: string, activeId: string) {
  const terms = search.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const matches = profiles.filter((profile) => {
    if (category !== ALL_PROFILES && profile.category !== category) return false;
    const text = [profile.name, profile.cityName, profile.date, profile.time, profile.category, profile.notes].join(" ").toLowerCase();
    return terms.every((term) => text.includes(term));
  });
  const activeIndex = matches.findIndex((profile) => profile.id === activeId);
  if (activeIndex > 0) matches.unshift(...matches.splice(activeIndex, 1));
  return matches;
}

interface ProfileBrowseControlsProps {
  search: string;
  category: string;
  categories: string[];
  onSearchChange: (search: string) => void;
  onCategoryChange: (category: string) => void;
  categoryLabel?: string;
  className?: string;
  searchInputRef?: Ref<HTMLInputElement>;
}

export function ProfileBrowseControls({
  search,
  category,
  categories,
  onSearchChange,
  onCategoryChange,
  categoryLabel = "档案分类",
  className,
  searchInputRef,
}: ProfileBrowseControlsProps) {
  return (
    <div className={cn("profile-browse-controls", className)}>
      <div className="profile-browse-search-box">
        <Search aria-hidden="true" className="profile-browse-search-icon size-4" />
        <Input
          ref={searchInputRef}
          type="search"
          aria-label="搜索档案"
          placeholder="搜索姓名、城市、生辰或备注"
          autoCapitalize="off"
          autoComplete="off"
          enterKeyHint="search"
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          className="profile-browse-search h-9 min-h-9 max-md:min-h-(--xy-touch) p-0 border-0 rounded-none bg-transparent shadow-none outline-none focus-visible:outline-none focus-visible:shadow-none focus-visible:ring-0 [&::-webkit-search-cancel-button]:hidden"
        />
        {search && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="清除搜索"
            className="profile-browse-clear-btn md:size-[26px] md:min-w-[26px] md:min-h-[26px] p-0"
            onClick={(event) => {
              event.currentTarget.parentElement?.querySelector("input")?.focus();
              onSearchChange("");
            }}
          >
            <X aria-hidden="true" className="size-3.5" />
          </Button>
        )}
      </div>
      <RadioGroup
        className="profile-browse-categories"
        aria-label={categoryLabel}
        value={category}
        onValueChange={onCategoryChange}
      >
        {[ALL_PROFILES, ...categories].map((value) => (
          <RadioGroupItem
            key={value}
            value={value}
            variant="segment"
            nativeButton
            render={<button type="button" />}
            className="profile-browse-category md:h-7 md:min-h-7"
          >
            {value === "先贤案例" ? "先贤" : value}
          </RadioGroupItem>
        ))}
      </RadioGroup>
    </div>
  );
}
