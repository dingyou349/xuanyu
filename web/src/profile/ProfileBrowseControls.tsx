import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import type { UserProfile } from "./profileManager";
import "./profile-browse-controls.css";

export const PROFILE_CATEGORIES = ["自己", "朋友", "家人", "客户", "案例", "长辈"];
export const ALL_PROFILES = "全部";

export function profileCategories(profiles: UserProfile[], additional: string[] = []) {
  const saved = profiles.flatMap(({ category }) => category && category !== ALL_PROFILES ? [category] : []);
  return [...new Set([...PROFILE_CATEGORIES, ...saved, ...additional])];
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
}

export function ProfileBrowseControls({ search, category, categories, onSearchChange, onCategoryChange, categoryLabel = "档案分类" }: ProfileBrowseControlsProps) {
  return (
    <div className="profile-browse-controls grid min-w-0 gap-2">
      <div className="relative flex min-w-0 items-center">
        <Search aria-hidden="true" className="pointer-events-none absolute start-3 size-4 text-xy-text-secondary" />
        <Input
          type="search"
          aria-label="搜索档案"
          placeholder="搜索姓名、城市、生辰或备注"
          autoCapitalize="off"
          autoComplete="off"
          enterKeyHint="search"
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          className="profile-browse-search ps-9 pe-11"
        />
        {search && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="清除搜索"
            className="absolute end-0 top-0 size-(--xy-touch) min-w-0"
            onClick={(event) => {
              event.currentTarget.parentElement?.querySelector("input")?.focus();
              onSearchChange("");
            }}
          >
            <X aria-hidden="true" className="size-4" />
          </Button>
        )}
      </div>
      <RadioGroup className="profile-browse-categories flex min-w-0 gap-1.5 overflow-x-auto" aria-label={categoryLabel}
        value={category} onValueChange={onCategoryChange}>
        {[ALL_PROFILES, ...categories].map((value) => (
          <RadioGroupItem
            key={value}
            value={value}
            variant="segment"
            nativeButton
            render={<button type="button" />}
            className="profile-browse-category shrink-0 whitespace-nowrap rounded-full px-3 text-sm"
          >
            {value === "先贤案例" ? "先贤" : value}
          </RadioGroupItem>
        ))}
      </RadioGroup>
    </div>
  );
}
