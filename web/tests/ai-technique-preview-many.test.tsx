import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AiTechniqueContextPreview, type TechniquePreviewLayer } from '../src/ai/AiTechniqueSelector';

const layers = (count: number): TechniquePreviewLayer[] => Array.from({ length: count }, (_, i) => ({
  key: `technique-${i}`, title: `技法 ${i}`, status: 'ready', content: `本盘正文 ${i}`,
}));

describe('多技法预览', () => {
  it('大量技法先显示状态并按需展开正文，结果更新后仍可查看', async () => {
    const props = { techniqueContext: { summary: '', fullText: '' }, currentChart: {} as any,
      selectedTechniques: layers(9).map(layer => layer.key), previewLayers: layers(9) };
    const { rerender } = render(<AiTechniqueContextPreview {...props} />);
    const region = screen.getByRole('region', { name: '本轮挂载上下文预览' });
    expect(within(region).getAllByText('已就绪')).toHaveLength(9);
    expect(within(region).queryByText('本盘正文 0')).not.toBeInTheDocument();

    fireEvent.click(within(region).getByText('技法 0'));
    expect(await within(region).findByText('本盘正文 0')).toBeVisible();
    expect(within(region).queryByText('本盘正文 1')).not.toBeInTheDocument();

    const next = layers(9);
    next[0]!.content = '本盘更新后的正文';
    rerender(<AiTechniqueContextPreview {...props} previewLayers={next} />);
    expect(within(region).getByText('本盘更新后的正文')).toBeVisible();
    fireEvent.click(within(region).getByText('技法 0'));
    await waitFor(() => expect(within(region).queryByText('本盘更新后的正文')).not.toBeInTheDocument());
    fireEvent.click(within(region).getByText('技法 0'));
    expect(await within(region).findByText('本盘更新后的正文')).toBeVisible();
  });

  it('从少量增加到大量技法时收起正文，状态仍可见', async () => {
    const { rerender } = render(<AiTechniqueContextPreview techniqueContext={{ summary: '', fullText: '' }}
      currentChart={{} as any} selectedTechniques={layers(8).map(layer => layer.key)} previewLayers={layers(8)} />);
    expect(screen.getByText('本盘正文 0')).toBeVisible();
    rerender(<AiTechniqueContextPreview techniqueContext={{ summary: '', fullText: '' }}
      currentChart={{} as any} selectedTechniques={layers(9).map(layer => layer.key)} previewLayers={layers(9)} />);
    expect(screen.queryByText('本盘正文 0')).not.toBeInTheDocument();
    expect(screen.getAllByText('已就绪')).toHaveLength(9);
  });

  it('部分结果标明缺失、保留正文并允许重试', () => {
    const retry = vi.fn();
    render(<AiTechniqueContextPreview techniqueContext={{ summary: '', fullText: '' }} currentChart={{} as any}
      selectedTechniques={['astrochart_like']} onRetryPreview={retry}
      previewLayers={[{ key: 'astrochart_like', title: '派生盘汇总', status: 'missing', partial: true,
        content: '已取得 4/5 项。重置盘未提供。' }]} />);
    expect(screen.getByText('部分就绪')).toBeVisible();
    expect(screen.getByText('已取得 4/5 项。重置盘未提供。')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: '重试未完成技法' }));
    expect(retry).toHaveBeenCalledOnce();
  });
});
