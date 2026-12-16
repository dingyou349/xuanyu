export type LidianTab = "tongshu" | "xuanshi" | "astrodata" | "planetarium" | "dianji" | "verify";

const LIDIAN_TABS: readonly { value: LidianTab; label: string }[] = [
  { value: "tongshu", label: "节气通书" },
  { value: "xuanshi", label: "玄学史略" },
  { value: "astrodata", label: "名人星盘" },
  { value: "planetarium", label: "浑天星象" },
  { value: "dianji", label: "典籍" },
  { value: "verify", label: "验证" },
];

export function normalizeLidianTab(value?: string | null): LidianTab {
  const found = LIDIAN_TABS.find((tab) => tab.value === value);
  return found ? found.value : "tongshu";
}
