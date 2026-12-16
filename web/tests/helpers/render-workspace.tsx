import { Suspense, type ReactElement } from "react";
import { act, render, waitForElementToBeRemoved, type RenderOptions } from "@testing-library/react";
import { vi } from "vitest";

/** Render a standalone workspace and wait for its on-demand renderer. */
export async function renderWorkspace(ui: ReactElement, options?: RenderOptions) {
  const view = render(
    <Suspense fallback={<span data-testid="workspace-test-loading" />}>{ui}</Suspense>,
    options,
  );
  // Cold module transforms under Vitest are setup time, not UI latency.
  // Also settle inner WorkspaceChunk Suspense boundaries (e.g. ZeriBoard subtabs).
  for (let i = 0; i < 6; i += 1) {
    await act(() => vi.dynamicImportSettled());
    const outer = view.queryByTestId("workspace-test-loading");
    const inner = view.queryByText(/^正在加载.+…$/);
    if (!outer && !inner) break;
  }
  const fallback = view.queryByTestId("workspace-test-loading");
  if (fallback) await waitForElementToBeRemoved(fallback, { timeout: 10000 });
  const innerLoading = view.queryByText(/^正在加载.+…$/);
  if (innerLoading) await waitForElementToBeRemoved(innerLoading, { timeout: 10000 });
  return view;
}
