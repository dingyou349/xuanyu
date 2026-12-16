import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { AiMaterialsPanel } from '../src/ai/AiMaterialsPanel';
import { createMaterialRecord, loadMaterials, saveMaterials } from '../src/ai/aiWorkspaceStore';

const { extractMaterialFile } = vi.hoisted(() => ({ extractMaterialFile: vi.fn() }));
vi.mock('../src/ai/aiMaterialFileImport', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/ai/aiMaterialFileImport')>()),
  extractMaterialFile,
}));
beforeEach(() => { localStorage.clear(); vi.resetAllMocks(); });

it('导入解析期间另一窗口修改资料时，不覆盖新资料', async () => {
  let complete!: (text: string) => void;
  extractMaterialFile.mockReturnValue(new Promise<string>(resolve => { complete = resolve; }));
  const onChangeMaterials = vi.fn();
  render(<AiMaterialsPanel materials={[]} folders={[]} onChangeMaterials={onChangeMaterials} onChangeFolders={vi.fn()} />);
  fireEvent.change(screen.getByLabelText('选择资料文件'), { target: { files: [new File(['x'], '导入.txt')] } });
  expect(extractMaterialFile).toHaveBeenCalled();
  expect(saveMaterials([createMaterialRecord({ name: '另一窗口', content: '保留的资料' })])).toBe(true);
  await act(async () => complete('导入的内容'));
  expect(onChangeMaterials).not.toHaveBeenCalled();
  expect(loadMaterials()).toMatchObject([{ name: '另一窗口', content: '保留的资料' }]);
  expect(screen.getByRole('alert')).toHaveTextContent(/资料.*变化|资料.*过期/);
});
