import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { AiModelRoutesPanel } from '../src/ai/AiModelRoutesPanel';
import { readModelRouting } from '../src/ai/modelRouting';
import { chooseSelectValue } from './helpers/select';

beforeEach(() => localStorage.clear());

describe('模型方案设置', () => {
  it('按槽设置并另存方案，切换与退出标记不会丢失路由', () => {
    render(<AiModelRoutesPanel mode="custom" disabled={false} />);
    fireEvent.change(screen.getByLabelText('终稿路由模型'), { target: { value: 'model-final' } });
    fireEvent.change(screen.getByLabelText('审阅路由模型'), { target: { value: 'model-review' } });
    chooseSelectValue('终稿路由思考档', 'xhigh');
    fireEvent.change(screen.getByLabelText('方案名'), { target: { value: '审慎' } });
    fireEvent.click(screen.getByRole('button', { name: '另存方案' }));
    expect(readModelRouting().state.active).toBe('审慎');
    fireEvent.change(screen.getByLabelText('终稿路由模型'), { target: { value: 'model-changed' } });
    expect(screen.getByText(/已改动/)).toBeVisible();
    chooseSelectValue('模型方案', '__current__');
    chooseSelectValue('模型方案', '审慎');
    expect(screen.getByLabelText('终稿路由模型')).toHaveValue('model-final');
    expect(readModelRouting().state.routes.final?.thinkingLevel).toBe('xhigh');
    chooseSelectValue('模型方案', '__current__');
    expect(readModelRouting().state.routes.final?.model).toBe('model-final');
    fireEvent.click(screen.getAllByRole('button', { name: '恢复跟随' })[0]);
    expect(readModelRouting().state.routes.final).toBeUndefined();
  });
  it('明确服务端模型不可由本机方案覆盖', () => {
    render(<AiModelRoutesPanel mode="server" disabled={false} />);
    expect(screen.getByText(/当前模式不会应用自定义模型路由/)).toBeVisible();
  });
});
