import { useEffect, useRef, type ReactNode } from 'react';
import { TabsList, TabsTrigger } from '../ui/tabs';
import { cn } from '../../design/cn';
import { revealWorkbenchTab } from './revealWorkbenchTab';

export interface TechniqueTabItem<T extends string> {
  value: T;
  label: ReactNode;
  accessibleLabel?: string;
  title?: string;
  disabled?: boolean;
}

interface TechniqueTabListProps<T extends string> {
  value: T;
  items: readonly TechniqueTabItem<T>[];
  label: string;
  className?: string;
  tabClassName?: string;
  activeClassName?: string;
  density?: 'compact' | 'default' | 'comfortable';
  /** Some calculation workspaces allow clicking the current technique again. */
  onReselect?: (value: T) => void;
  onPrepare?: (value: T, phase: 'hover' | 'press' | 'leave') => void;
}

/** Shared workbench navigation; selection, roving focus and panel IDs belong to shadcn Tabs. */
export function TechniqueTabList<T extends string>({
  value, items, label, className, tabClassName, activeClassName, density = 'default', onReselect, onPrepare,
}: TechniqueTabListProps<T>) {
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const tabs = list.current;
    const active = tabs?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
    if (!tabs || !active) return;
    const vertical = tabs.dataset.orientation === 'vertical';
    revealWorkbenchTab(active, tabs, vertical);
  }, [value, items.length]);

  return <TabsList unstyled fill activateOnFocus ref={list} aria-label={label}
    className={cn('xy-technique-tab-list', className)} data-density={density}>
    {items.map(item => <TabsTrigger unstyled key={item.value} value={item.value} disabled={item.disabled}
      aria-label={item.accessibleLabel} title={item.title}
      className={cn('xy-technique-tab', tabClassName, value === item.value && activeClassName)}
      onPointerEnter={onPrepare && (event => {
        if (!item.disabled && event.pointerType === 'mouse') onPrepare(item.value, 'hover');
      })}
      onPointerLeave={onPrepare && (() => onPrepare(item.value, 'leave'))}
      onPointerDown={onPrepare && (() => {
        if (!item.disabled) onPrepare(item.value, 'press');
      })}
      onClick={() => { if (value === item.value) onReselect?.(item.value); }}>
      {item.label}
    </TabsTrigger>)}
  </TabsList>;
}
