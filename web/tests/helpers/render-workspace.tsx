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
  if (view.queryByTestId("workspace-test-loading")) await act(() => vi.dynamicImportSettled());
  const fallback = view.queryByTestId("workspace-test-loading");
  if (fallback) await waitForElementToBeRemoved(fallback, { timeout: 10000 });
  return view;
}
