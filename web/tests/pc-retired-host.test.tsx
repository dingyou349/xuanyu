import { createRef } from 'react';
import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import fixture from '../../pc-contract/fixtures/complete-natal.json';
import type { PcHostHandle, PcHostInit } from '../../pc-contract/messages';
import { PcDirectHost } from '../src/pc/PcDirectHost';

it('explains that an old natal archive is unavailable without saving or changing it', async () => {
  const chart = structuredClone(fixture);
  const before = structuredClone(chart);
  const ref = createRef<PcHostHandle>();
  const onSave = vi.fn();
  render(<PcDirectHost ref={ref} init={{ mode: 'restore', chart } as unknown as PcHostInit}
    onSave={onSave} onView={vi.fn()} onError={vi.fn()} onNavigate={vi.fn()}/>);

  expect(screen.getByRole('status')).toHaveTextContent('旧格式本命档案暂不可查看');
  await expect(ref.current!.snapshotForSave(1)).rejects.toThrow('旧格式本命档案暂不可查看');
  expect(onSave).not.toHaveBeenCalled();
  expect(chart).toEqual(before);
});
