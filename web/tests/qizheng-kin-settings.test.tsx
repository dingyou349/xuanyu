import React, { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { chooseSelectValue } from './helpers/select';
import { sanitizeCalculateBody } from '../src/platform/calculateContractParams';
import { QiZhengKinSettings, resolveQizhengKinSettings, qizhengKinContractOptions } from '../src/renderers/qizheng/QiZhengKinSettings';

const now = new Date(2026, 10, 20, 13, 27, 0);

afterEach(() => cleanup());

function SettingsHarness({ initial = {}, onPatch = vi.fn() }: { initial?: Record<string, unknown>; onPatch?: (patch: Record<string, unknown>) => void }) {
  const [values, setValues] = useState(initial);
  return <QiZhengKinSettings values={values} birthDate="1988-05-20" zone="+08:00" now={now} onChange={patch => {
    onPatch(patch);
    setValues(previous => ({ ...previous, ...patch }));
  }} />;
}

describe('坚七政设置', () => {
  it('以参考端默认值显示选项，关闭流时时不出现自定时间', () => {
    render(<SettingsHarness />);
    expect(screen.getByRole('combobox', { name: '流时' })).toHaveTextContent('关闭');
    expect(screen.queryByRole('button', { name: '流时日期时间' })).toBeNull();
    expect(screen.getByRole('spinbutton', { name: '推运年份' })).toHaveValue(2026);
    expect(screen.getByRole('button', { name: '择日起日' })).toHaveTextContent('1988-05-20');
    expect(screen.getByRole('combobox', { name: '择日用途' })).toHaveTextContent('通用');
    expect(screen.getByRole('spinbutton', { name: '择日天数' })).toHaveValue(30);
    for (const label of ['古籍断语', '神煞', '命宫解读']) {
      expect(screen.getByRole('combobox', { name: label })).toHaveTextContent('显示');
    }
  });

  it('选择自定流时后发送当前日期和分钟，并允许修改日期时间', async () => {
    const onPatch = vi.fn();
    render(<SettingsHarness onPatch={onPatch} />);
    chooseSelectValue('流时', 'custom');
    expect(onPatch).toHaveBeenLastCalledWith({
      qizhengKinTransitMode: 'custom', qizhengKinTransitDate: '2026-11-20', qizhengKinTransitTime: '13:27:00',
    });
    fireEvent.click(screen.getByRole('button', { name: '流时日期时间' }));
    const editor = within(screen.getByRole('dialog', { name: '流时日期时间时间编辑器' }));
    const year = editor.getByRole('spinbutton', { name: '年份' });
    fireEvent.change(year, { target: { value: '2005' } });
    fireEvent.blur(year);
    fireEvent.click(editor.getByRole('button', { name: '确定' }));
    expect(onPatch).toHaveBeenLastCalledWith({ qizhengKinTransitDate: '2005-11-20', qizhengKinTransitTime: '13:27:00' });
    chooseSelectValue('流时', 'same');
    expect(onPatch).toHaveBeenLastCalledWith({ qizhengKinTransitMode: 'same' });
    expect(screen.queryByRole('button', { name: '流时日期时间' })).toBeNull();
  });

  it('只提交有效整数，显示选项独立于排盘选项', () => {
    const onPatch = vi.fn();
    render(<SettingsHarness onPatch={onPatch} />);
    const year = screen.getByRole('spinbutton', { name: '推运年份' });
    fireEvent.change(year, { target: { value: '10000' } });
    fireEvent.blur(year);
    expect(screen.getByText('请输入 1–9999 的整数')).toBeVisible();
    expect(onPatch).not.toHaveBeenCalled();
    fireEvent.change(year, { target: { value: '2004' } });
    fireEvent.blur(year);
    expect(onPatch).toHaveBeenLastCalledWith({ qizhengKinCurrentYear: 2004 });
    fireEvent.change(year, { target: { value: '' } });
    fireEvent.blur(year);
    expect(onPatch).toHaveBeenLastCalledWith({ qizhengKinCurrentYear: 2026 });
    expect(year).toHaveValue(2026);
    const days = screen.getByRole('spinbutton', { name: '择日天数' });
    fireEvent.change(days, { target: { value: '61' } });
    fireEvent.blur(days);
    expect(screen.getByText('请输入 1–60 的整数')).toBeVisible();
    fireEvent.change(days, { target: { value: '45' } });
    fireEvent.blur(days);
    expect(onPatch).toHaveBeenLastCalledWith({ qizhengKinElectionalDays: 45 });
    chooseSelectValue('古籍断语', 'off');
    expect(onPatch).toHaveBeenLastCalledWith({ showZhangguo: false });
  });

  it('恢复旧流时键并构造严格契约可接受的全部七项参数', () => {
    const values = {
      transitMode: 'custom', transitDate: '2005-12-11', qizhengKinTransitTime: '07:45',
      qizhengKinCurrentYear: '2004', qizhengKinElectionalStartDate: '2021-12-15',
      qizhengKinElectionalCriteria: 'business', qizhengKinElectionalDays: '45', showShensha: false,
    };
    const options = qizhengKinContractOptions(values, '1988-05-20', now);
    expect(options).toEqual({
      qizhengKinCurrentYear: 2004, qizhengKinTransitMode: 'custom',
      qizhengKinTransitDate: '2005-12-11', qizhengKinTransitTime: '07:45:00',
      qizhengKinElectionalStartDate: '2021-12-15', qizhengKinElectionalCriteria: 'business', qizhengKinElectionalDays: 45,
    });
    const body: any = sanitizeCalculateBody({ kind: 'qizhengkin', name: '对照', params: {
      date: '1988-05-20', time: '23:30:00', zone: '+08:00', latitude: 31.2, longitude: 121.5, gender: 'female', options,
    } });
    expect(body.params.options).toEqual({ ...options, qizhengkinSex: 'female' });
    for (const [gender, expected] of [[0, 'female'], [1, 'male']] as const) {
      const numericBody: any = sanitizeCalculateBody({ kind: 'qizhengkin', name: '对照', params: {
        date: '1988-05-20', time: '23:30:00', zone: '+08:00', latitude: 31.2, longitude: 121.5, gender, options,
      } });
      expect(numericBody.params.options.qizhengkinSex).toBe(expected);
    }
    expect(resolveQizhengKinSettings({}, '1988-05-20', now).qizhengKinCurrentYear).toBe(2026);
    expect(qizhengKinContractOptions({}, '1988-05-20', now)).not.toHaveProperty('qizhengKinElectionalStartDate');
    expect(resolveQizhengKinSettings({}, '2000-01-01', now).qizhengKinElectionalStartDate).toBe('2000-01-01');
    expect(qizhengKinContractOptions({ ...values, qizhengKinTransitMode: 'none' }, '1988-05-20', now))
      .toMatchObject({ qizhengKinTransitMode: 'none', qizhengKinTransitDate: '2005-12-11', qizhengKinTransitTime: '07:45:00' });
  });

  it('恢复越界、空值和旧字符串数字时不会导致设置面板崩溃', () => {
    const clamped = resolveQizhengKinSettings({ qizhengKinCurrentYear: '10000', qizhengKinElectionalDays: '-4' }, '1988-05-20', now);
    expect(clamped.qizhengKinCurrentYear).toBe(9999);
    expect(clamped.qizhengKinElectionalDays).toBe(1);
    const fallback = resolveQizhengKinSettings({ qizhengKinCurrentYear: 'bad', qizhengKinElectionalDays: 0 }, '1988-05-20', now);
    expect(fallback.qizhengKinCurrentYear).toBe(2026);
    expect(fallback.qizhengKinElectionalDays).toBe(30);
    render(<SettingsHarness initial={{ qizhengKinCurrentYear: '10000', qizhengKinElectionalDays: '-4' }} />);
    expect(screen.getByRole('spinbutton', { name: '推运年份' })).toHaveValue(9999);
    expect(screen.getByRole('spinbutton', { name: '择日天数' })).toHaveValue(1);
  });
});
