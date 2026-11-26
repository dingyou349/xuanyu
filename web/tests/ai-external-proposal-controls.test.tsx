import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { AiExternalProposalPanel } from '../src/ai/AiExternalProposalPanel';

const { send } = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock('../src/platform/apiTransport', () => ({ sendApiRequest: send }));

afterEach(() => { send.mockReset(); });

it('only submits proposal fields explicitly checked by the user', async () => {
  const proposal = { id: 'p1', status: 'pending', recordId: 'r1', recordName: '示例档案', reason: '示例', createdAt: '', beforeRevision: 1,
    acceptedFields: [], fields: [
      { key: 'name', label: '姓名', before: '旧名', after: '新名', accepted: false },
      { key: 'notes', label: '备注', before: '旧备注', after: '新备注', accepted: false },
    ] };
  send.mockImplementation(async (url: string) => ({ ok: true, json: async () => ({ ok: true, data:
    url.endsWith('/proposals') ? { proposals: [proposal] } : url.endsWith('/actions') ? { actions: [] } : {} }) }));
  render(<AiExternalProposalPanel endpoint="http://127.0.0.1:1234" token="fixture-token" />);
  fireEvent.change(screen.getByLabelText('本机审批凭据'), { target: { value: 'fixture-admin' } });
  fireEvent.click(screen.getByRole('button', { name: '读取提案与操作记录' }));
  const article = await screen.findByRole('article', { name: '示例档案的变更提案' });
  const name = within(article).getByRole('checkbox', { name: '采纳姓名' });
  const notes = within(article).getByRole('checkbox', { name: '采纳备注' });
  const submit = within(article).getByRole('button', { name: '采纳所选字段' });
  expect(submit).toBeDisabled();
  fireEvent.click(within(article).getByText('姓名'));
  fireEvent.click(notes);
  fireEvent.click(name);
  expect(name).not.toBeChecked();
  expect(notes).toBeChecked();
  fireEvent.click(submit);
  await waitFor(() => expect(send).toHaveBeenCalledWith(expect.stringContaining('/proposals/p1/accept'),
    expect.objectContaining({ method: 'POST', body: JSON.stringify({ fields: ['notes'] }) })));
});