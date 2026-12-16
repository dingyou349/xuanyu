import { fireEvent, screen, within } from '@testing-library/react';

const TAB_TO_GROUP: Record<string, string> = {
  分盘: '星盘总览',
  五支: '星盘总览',
  星曜: '星盘总览',
  大运: '大运时序',
  行运: '大运时序',
  年度: '大运时序',
  Yoga: '格局力量',
  八分: '格局力量',
  映象: '格局力量',
  敌友: '星性化解',
  副星: '星性化解',
  化解: '星性化解',
  'KP/详时': '专项工具',
  问事: '专项工具',
  校时: '专项工具',
  纳迪: '专项工具',
  补充表: '专项工具',
};

/** Navigate the two-tier Pro deck (5 primary groups + sub-tab pills). */
export function openVedicDeckTab(tabName: string, container?: HTMLElement): HTMLElement {
  const scope = container ? within(container) : screen;
  const existing = scope.queryByRole('tab', { name: tabName });
  if (existing) {
    fireEvent.click(existing);
    return existing;
  }
  const groupName = TAB_TO_GROUP[tabName];
  if (groupName) {
    const groupBtn = scope.queryByRole('button', { name: groupName });
    if (groupBtn) fireEvent.click(groupBtn);
  }
  const tab = scope.getByRole('tab', { name: tabName });
  fireEvent.click(tab);
  return tab;
}

/** Switch VedicStudio into Pro mode and optionally pin/open the settings sidebar. */
export function enterVedicProMode(openSettings = true): void {
  const proRadio =
    screen.queryByRole('radio', { name: '专业研盘' }) ??
    screen.queryByRole('radio', { name: '专业' });
  if (proRadio && proRadio.getAttribute('aria-checked') !== 'true') {
    fireEvent.click(proRadio);
  }
  if (openSettings && !screen.queryByRole('combobox', { name: '流派' })) {
    const pinBtn = screen.queryByRole('button', { name: '固定参数栏' });
    if (pinBtn) {
      fireEvent.click(pinBtn);
      return;
    }
    const settingsBtn =
      screen.queryByRole('button', { name: '印占参数设置' }) ??
      screen.queryByRole('button', { name: '参数' }) ??
      screen.queryByRole('button', { name: '设置' });
    if (settingsBtn) fireEvent.click(settingsBtn);
  }
}

/** Collect every reachable tab label across all visible Pro deck groups. */
export function collectReachableVedicDeckTabs(container?: HTMLElement): string[] {
  const scope = container ? within(container) : screen;
  const groupBar = scope.getByRole('group', { name: '印占分析分组' });
  const groupButtons = within(groupBar).getAllByRole('button');
  const labels: string[] = [];
  for (const btn of groupButtons) {
    fireEvent.click(btn);
    const tablist = scope.getByRole('tablist', { name: '印占分析页' });
    for (const tab of within(tablist).getAllByRole('tab')) {
      const text = tab.textContent?.trim();
      if (text && !labels.includes(text)) labels.push(text);
    }
  }
  return labels;
}
