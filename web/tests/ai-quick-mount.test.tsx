import { useState } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AiPairMountPanel } from '../src/ai/AiPairMountPanel';
import { buildQuickMountSource, newQuickMountDraft } from '../src/ai/quickMount';
import { pairSourceOptions } from '../src/ai/pairSources';

const { getLocal } = vi.hoisted(() => ({ getLocal: vi.fn() }));
vi.mock('../src/archive/repository', () => ({ archiveRepository: { getLocal } }));
const current: any = { id: 'existing', name: '原命盘', kind: 'astrology', params: {
  date: '1990-01-01', time: '12:00:00', zone: '+08:00', latitude: 39.9, longitude: 116.4, gender: 'male', cityName: '北京',
}, result: {} };
const partner: any = { id: 'other', name: '对方', kind: 'astrology', params: current.params, result: {} };

function Harness() {
  const [self, setSelf] = useState<any>(current), [other, setOther] = useState<any>(partner);
  return <><AiPairMountPanel currentChart={current} activeChart={self} partnerChart={other} choices={pairSourceOptions(current, [], [])}
    disabled={false} onSelf={setSelf} onPartner={setOther} onRefresh={() => {}} />
    <output data-testid="mounted">{JSON.stringify({ self, other })}</output></>;
}

beforeEach(() => vi.clearAllMocks());

describe('AI 即时命盘与起课时间', () => {
  it('此刻按所选时区计算，构造临时来源并拒绝无效日期或地点', () => {
    const draft = newQuickMountDraft(current, new Date('2026-10-17T01:02:03Z'));
    expect(draft).toMatchObject({ date: '2026-10-17', time: '09:02:03', zone: '+08:00', latitude: 39.9, longitude: 116.4 });
    const source = buildQuickMountSource('natal', { ...draft, name: '即时甲', date: '2001-02-03', time: '04:05:06', gender: 'female' }, 'fresh-id');
    expect(source).toMatchObject({ id: 'fresh-id', name: '即时甲', recordType: 'chart', kind: 'astrology',
      aiSource: { namespace: 'quick', id: 'fresh-id' }, params: { date: '2001-02-03', time: '04:05:06', gender: 'female' } });
    expect(buildQuickMountSource('natal', { ...draft, zone: '+0800' }, 'id').params.zone).toBe('+08:00');
    expect(() => buildQuickMountSource('natal', { ...draft, date: '2026-02-30' }, 'id')).toThrow();
    expect(() => buildQuickMountSource('event', { ...draft, latitude: '' }, 'id')).toThrow();
  });

  it('自定义命盘仅在确认后挂载，刷新不把临时来源当作档案读取', async () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: '命盘时间' }));
    expect(screen.getByTestId('mounted')).toHaveTextContent('原命盘');
    const form = screen.getByRole('region', { name: '命盘时间' });
    fireEvent.change(within(form).getByLabelText('日期'), { target: { value: '2001-02-03' } });
    fireEvent.change(within(form).getByLabelText('时间'), { target: { value: '04:05:06' } });
    fireEvent.change(within(form).getByLabelText('姓名'), { target: { value: '即时甲' } });
    fireEvent.change(within(form).getByLabelText('性别'), { target: { value: 'female' } });
    fireEvent.click(within(form).getByRole('button', { name: '挂载此时间' }));
    await waitFor(() => expect(screen.getByLabelText('本人命盘')).toHaveDisplayValue(/即时甲/));
    expect(screen.getByTestId('mounted')).toHaveTextContent('2001-02-03');
    expect(screen.getByTestId('mounted')).toHaveTextContent('"gender":"female"');
    fireEvent.click(screen.getByRole('button', { name: '刷新档案' }));
    await waitFor(() => expect(screen.getByLabelText('本人命盘')).toHaveDisplayValue(/即时甲/));
    expect(getLocal).not.toHaveBeenCalled();
  });

  it('起课时间会卸载合盘对方；资料不完整时不会改变主体', async () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: '起课时间' }));
    const form = screen.getByRole('region', { name: '起课时间' });
    fireEvent.change(within(form).getByLabelText('纬度'), { target: { value: '' } });
    fireEvent.click(within(form).getByRole('button', { name: '挂载此时间' }));
    expect(within(form).getByRole('alert')).toHaveTextContent('完整、有效');
    expect(screen.getByTestId('mounted')).toHaveTextContent('原命盘');
    fireEvent.change(within(form).getByLabelText('纬度'), { target: { value: '39n54' } });
    fireEvent.click(within(form).getByRole('button', { name: '挂载此时间' }));
    await waitFor(() => expect(screen.getByLabelText('本人命盘')).toHaveDisplayValue(/即时起课/));
    expect(screen.getByTestId('mounted')).toHaveTextContent('"recordType":"case"');
    expect(screen.getByTestId('mounted')).toHaveTextContent('"other":null');
    expect(screen.getByLabelText('合盘对方')).toBeDisabled();
  });
});
