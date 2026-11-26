/**
 * 选中态类名钩子。
 *
 * 适用场景：任何「有选中/激活态」的胶囊、页签、分段项。`is-active` 供
 * `web/src/styles/**` 里的页面级后代选择器命中（如 `.xy-profile .xy-tabs button.is-active`），
 * `active` 作为通用语义钩子留用。此前 XQChip / XQFilterPill / XQSegmentedControl /
 * 等控件各写一遍字符串，改一处容易漏另一处。
 */
export const ACTIVE_STATE = "is-active active";

/** 布尔值转选中态类名；未选中返回空串，可直接交给 `cn`。 */
export function activeState(active: boolean | undefined): string {
  return active ? ACTIVE_STATE : "";
}
