import React, { useState, useEffect } from 'react';
import { Star } from 'lucide-react';
import { Button as ShadcnButton } from '@/components/ui/button';
import { isBookmarked, toggleBookmark, subscribeBookmarks, type BookmarkRecord } from './xuanshiBookmarks';

export interface XuanShiStarProps {
  item?: {
    kind: string;
    ref: string | number;
    title?: string;
    subtitle?: string;
  } | null;
  className?: string;
}

// 收藏星 ☆/★ —— 详情页右上角;点击切换私藏,跨案头实时同步。
const XuanShiStar: React.FC<XuanShiStarProps> = ({ item, className = '' }) => {
  const [on, setOn] = useState<boolean>(() => {
    return item && item.ref ? isBookmarked(item.kind, item.ref) : false;
  });

  useEffect(() => {
    if (!item || !item.ref) {
      setOn(false);
      return;
    }
    const sync = () => {
      setOn(isBookmarked(item.kind, item.ref));
    };
    sync();
    const unsub = subscribeBookmarks(sync);
    return () => {
      unsub();
    };
  }, [item?.kind, item?.ref]);

  if (!item || item.ref == null) {
    return null;
  }

  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    const next = toggleBookmark(item);
    setOn(next);
  };

  return (
    <ShadcnButton variant={on ? 'gold' : 'outline'} size="icon-sm" type="button"
      className={`xuanshi-star${on ? ' is-on' : ''} ${className}`.trim()}
      title={on ? '已收藏 · 点击取消' : '收藏到案头'}
      aria-label={on ? '已收藏 · 点击取消' : '收藏到案头'}
      aria-pressed={on}
      onClick={handleToggle}
    >
      <Star size={15} fill={on ? 'currentColor' : 'none'} strokeWidth={1.75} aria-hidden="true" />
    </ShadcnButton>
  );
};

export default XuanShiStar;
