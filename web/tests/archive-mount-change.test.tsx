import { act, renderHook } from '@testing-library/react';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pairComputationSignature } from '../src/ai/pairContext';
import { useProgressionDateRevision } from '../src/ai/useProgressionDateRevision';
import { saveUranianDisplay } from '../src/ai/original/astro/UranianDialStyle';

vi.mock('../src/storage/serviceStorage', () => ({
  getLocalStorageIdentity: () => 'test', getLocalStorageMode: () => 'indexeddb', probeLocalStorage: vi.fn(async () => false),
}));

const source = { id: 'synthetic', params: { date: '2000-01-01', time: '12:34:56', zone: '+08:00', lat: '26n04', lon: '119e19' } };
beforeEach(() => { localStorage.clear(); vi.stubGlobal('indexedDB', new IDBFactory()); });
afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); });

describe('量化盘叠盘档案变更', () => {
  it('成功保存、更新、删除或恢复档案后使预览重算，失败不发送变更', async () => {
    saveUranianDisplay({ showComposite: true, synastryPeople: ['lib:synthetic-partner'] });
    const { result: revision, unmount } = renderHook(() => useProgressionDateRevision(source, null, ['germany']));
    const { archiveRepository } = await import('../src/archive/repository');
    const initial = pairComputationSignature(source, null, ['germany']);
    let record: any;
    await act(async () => { record = await archiveRepository.saveLocal({ kind: 'bazi', name: '合成档案',
      params: { ...source.params, lat: 26, lon: 119, latitude: 26, longitude: 119, gender: 'male' }, result: { seed: 17 },
      coreVersion: 'fixture', calculatedAt: '2026-01-01T00:00:00Z' }); });
    expect(revision.current).toBeGreaterThan(0);
    expect(pairComputationSignature(source, null, ['germany'])).not.toBe(initial);
    const afterSave = pairComputationSignature(source, null, ['germany']);
    await act(async () => { await archiveRepository.updateLocal(record.id, { notes: '已修改' }); });
    expect(pairComputationSignature(source, null, ['germany'])).not.toBe(afterSave);
    await act(async () => { await archiveRepository.deleteLocal(record.id); });
    const afterDelete = pairComputationSignature(source, null, ['germany']);
    await act(async () => { await archiveRepository.restoreLocal(record.id); });
    expect(pairComputationSignature(source, null, ['germany'])).not.toBe(afterDelete);
    const beforeFailure = pairComputationSignature(source, null, ['germany']);
    await expect(archiveRepository.deleteLocal('invalid')).rejects.toThrow();
    expect(pairComputationSignature(source, null, ['germany'])).toBe(beforeFailure);
    unmount();
  });

  it('其他标签页的档案变更与返回页面都会使叠盘上下文失效', () => {
    saveUranianDisplay({ showDavison: true, synastryPeople: ['lib:synthetic-partner'] });
    const { result: revision, unmount } = renderHook(() => useProgressionDateRevision(source, null, ['germany']));
    const initial = pairComputationSignature(source, null, ['germany']);
    act(() => {
      localStorage.setItem('horosa.archive.revision.v1', 'remote-edit');
      window.dispatchEvent(new StorageEvent('storage', { key: 'horosa.archive.revision.v1', newValue: 'remote-edit' }));
    });
    expect(revision.current).toBeGreaterThan(0);
    expect(pairComputationSignature(source, null, ['germany'])).not.toBe(initial);
    const afterStorage = pairComputationSignature(source, null, ['germany']);
    act(() => window.dispatchEvent(new Event('focus')));
    expect(pairComputationSignature(source, null, ['germany'])).not.toBe(afterStorage);
    unmount();
  });
});
